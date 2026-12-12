import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import handleEntries from "../api/entries.js";
import handleSession from "../api/session.js";
import { createOwnerSessionCookie } from "../api/_auth.js";
import { parseToolboxMarkdown } from "../lib/toolbox-markdown.mjs";

const template = await readFile(new URL("../toolbox.example.md", import.meta.url), "utf8");

test("toolbox Markdown maps headings and fields into display entries", () => {
  const markdown = template.replace("## 在做", "## 在做\n\n### 第二个工具\n\n- 简介: 第一行\n  第二行");
  const entries = parseToolboxMarkdown("\uFEFF" + markdown.replaceAll("\n", "\r\n"));
  assert.deepEqual(entries.map(({ id, ...entry }) => entry), [
    { section: "done", title: "工具名称", description: "一句话说明它能做什么。",
      link: "https://example.com/", tags: ["工具", "写作"], date: "2026-12-12", sortOrder: 1 },
    { section: "doing", title: "第二个工具", description: "第一行\n第二行",
      link: "", tags: [], date: "", sortOrder: 2 }
  ]);
  assert.throws(() => parseToolboxMarkdown(template.replace("2026-12-12", "2026-02-30")), /日期/);
  assert.throws(() => parseToolboxMarkdown(template.replace("https://example.com/", "javascript:alert(0)")), /链接/);
  assert.throws(() => parseToolboxMarkdown(template.replace("## 想做", "")), /三个分区/);
  assert.throws(() => parseToolboxMarkdown(template.replace("## 在做", "### 工具名称\n\n## 在做")), /重名/);
});

test("Markdown mode reads the configured note, disables edits and does not cache upstream errors", async (t) => {
  const env = {
    TOOLBOX_GITHUB_REPOSITORY: "PrideWood/quartz-content",
    TOOLBOX_GITHUB_PATH: "01_Project/我的工具箱.md",
    TOOLBOX_GITHUB_REF: "main",
    TOOLBOX_GITHUB_TOKEN: "test-token",
    OWNER_SESSION_SECRET: "test-session-secret"
  };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  let available = true;
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, { headers }) => {
    assert.equal(url.hostname, "api.github.com");
    assert.equal(decodeURIComponent(url.pathname), "/repos/PrideWood/quartz-content/contents/01_Project/我的工具箱.md");
    assert.equal(url.searchParams.get("ref"), "main");
    assert.equal(headers.Authorization, "Bearer test-token");
    if (!available) return { ok: false, status: 404 };
    return { ok: true, json: async () => ({
      type: "file", encoding: "base64", sha: "a".repeat(40), content: Buffer.from(template).toString("base64")
    }) };
  });
  t.mock.method(console, "error", () => {});

  const ownerHeaders = { cookie: createOwnerSessionCookie().split(";")[0] };
  const request = async (handler, method, headers = {}) => {
    const response = {
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.code = code; return this; },
      json(value) { this.payload = value; }
    };
    await handler({ method, headers }, response);
    return response;
  };

  const list = await request(handleEntries, "GET");
  assert.equal(list.code, 200);
  assert.equal(list.payload[0].title, "工具名称");
  assert.equal(list.headers["Vercel-CDN-Cache-Control"], "public, s-maxage=300");
  assert.equal((await request(handleSession, "GET", ownerHeaders)).payload.entriesReadOnly, true);
  assert.equal((await request(handleEntries, "POST")).code, 401);
  for (const method of ["POST", "PATCH", "DELETE"]) {
    assert.equal((await request(handleEntries, method, ownerHeaders)).code, 409);
  }
  assert.equal(fetchMock.mock.callCount(), 1);

  available = false;
  const failed = await request(handleEntries, "GET");
  assert.equal(failed.code, 502);
  assert.deepEqual(failed.headers, {});
  assert.doesNotMatch(JSON.stringify(failed.payload), /PrideWood|test-token|404/);
});

test("owner writes change only the configured note and reject outdated versions", async (t) => {
  const env = {
    TOOLBOX_GITHUB_REPOSITORY: "PrideWood/quartz-content",
    TOOLBOX_GITHUB_PATH: "01_Project/我的工具箱.md",
    TOOLBOX_GITHUB_REF: "main",
    TOOLBOX_GITHUB_TOKEN: "test-read-token",
    TOOLBOX_GITHUB_WRITE_TOKEN: "test-write-token",
    OWNER_SESSION_SECRET: "test-session-secret"
  };
  const previous = { ...process.env };
  Object.assign(process.env, env);
  t.after(() => {
    for (const key of Object.keys(env)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
  const original = template.replace("title: 我的工具箱", "title: 我的工具箱\ntags: [工具]").replace("## 做过", "## 已完成");
  let markdown = original;
  let sha = "a".repeat(40);
  let writes = 0;
  let raceOnSave = false;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url.hostname, "api.github.com");
    assert.equal(decodeURIComponent(url.pathname), "/repos/PrideWood/quartz-content/contents/01_Project/我的工具箱.md");
    if (init.method !== "PUT") {
      assert.equal(init.headers.Authorization, "Bearer test-read-token");
      assert.equal(url.searchParams.get("ref"), "main");
      return { ok: true, json: async () => ({
        type: "file", encoding: "base64", sha, content: Buffer.from(markdown).toString("base64")
      }) };
    }
    assert.equal(init.headers.Authorization, "Bearer test-write-token");
    const body = JSON.parse(init.body);
    assert.equal(body.branch, "main");
    assert.equal(body.sha, sha);
    if (raceOnSave) return { ok: false, status: 409 };
    writes += 1;
    markdown = Buffer.from(body.content, "base64").toString("utf8");
    sha = writes.toString(16).padStart(40, "0");
    return { ok: true, json: async () => ({ content: { sha } }) };
  });

  const cookie = createOwnerSessionCookie().split(";")[0];
  const request = async (method, body, { owner = true, revision = sha, query } = {}) => {
    const response = {
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.code = code; return this; },
      json(value) { this.payload = value; }
    };
    const headers = owner ? { cookie } : {};
    if (revision) headers["if-match"] = `"${revision}"`;
    await handleEntries({ method, body, headers, query }, response);
    return response;
  };
  const added = { title: "新工具", section: "doing", description: "第一行\n\n第二行", tags: ["测试"] };
  assert.equal((await request("POST", added, { owner: false })).code, 401);
  assert.equal((await request("POST", added, { revision: "" })).code, 428);
  const listing = await request("GET");
  assert.equal(listing.headers["Cache-Control"], "no-store");
  assert.equal(listing.headers["X-Toolbox-Revision"], sha);
  const initialSha = sha;
  const created = await request("POST", { ...added, path: "other.md" });
  assert.equal(created.code, 201);
  assert.equal(created.payload[1].description, added.description);
  assert.equal(created.headers["X-Toolbox-Revision"], sha);
  assert.ok(markdown.includes("tags: [工具]"));
  assert.ok(markdown.includes("## 已完成"));
  assert.ok(markdown.includes("- 简介：一句话说明它能做什么。"));
  assert.equal((await request("POST", added, { revision: initialSha })).code, 409);
  assert.equal(writes, 1);

  const moved = await request("PATCH", { ...added, id: created.payload[1].id, title: "新名称", section: "done" });
  assert.equal(moved.code, 200);
  const order = moved.payload.map((entry) => entry.id).reverse();
  const reordered = await request("PATCH", { order });
  assert.deepEqual(reordered.payload.map((entry) => entry.id), order);
  assert.equal((await request("PATCH", { order: [order[0], order[0]] })).code, 400);
  assert.equal((await request("POST", { ...added, link: "javascript:alert(0)" })).code, 400);
  raceOnSave = true;
  assert.equal((await request("DELETE", null, { query: { id: order[0] } })).code, 409);
  raceOnSave = false;
  const removed = await request("DELETE", null, { query: { id: order[0] } });
  assert.equal(removed.code, 200);
  assert.equal(removed.payload.length, 1);
  assert.equal(markdown, original);
});

test("the browser sends the loaded revision and renders the list from each save", async () => {
  const context = {
    window: { HomepageApiConfig: { dataSource: "api", apiBasePath: "/api" } }
  };
  const a = "a".repeat(40);
  const b = "b".repeat(40);
  const c = "c".repeat(40);
  const entry = { id: "md-tool", title: "工具", section: "done" };
  const headers = (sha) => ({ get: () => sha });
  const requests = [
    { method: undefined, revision: undefined, sha: a, entries: [] },
    { method: "POST", revision: a, sha: b, entries: [entry] },
    { method: "PATCH", revision: b, sha: c, entries: [entry], order: [entry.id] },
    { method: "DELETE", revision: c, sha: a, entries: [] }
  ];
  context.fetch = async (_url, options) => {
    const expected = requests.shift();
    assert.ok(expected, "successful writes should not trigger a second read");
    assert.equal(options.method, expected.method);
    assert.equal(options.headers?.["If-Match"], expected.revision ? `"${expected.revision}"` : undefined);
    if (expected.order) assert.deepEqual(JSON.parse(options.body).order, expected.order);
    return { ok: true, headers: headers(expected.sha), json: async () => expected.entries };
  };
  for (const path of ["../assets/js/api/localApi.js", "../assets/js/store.js"]) {
    runInNewContext(await readFile(new URL(path, import.meta.url), "utf8"), context);
  }
  await context.window.HomepageLocalApi.listEntries();
  const store = context.window.HomepageStore;
  assert.equal((await store.createEntry(entry))[0].id, entry.id);
  assert.equal((await store.saveEntries([entry]))[0].id, entry.id);
  assert.equal((await store.deleteEntry(entry.id)).length, 0);
  assert.equal(requests.length, 0);
});
