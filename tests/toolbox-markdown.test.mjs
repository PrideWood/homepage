import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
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
      type: "file", encoding: "base64", content: Buffer.from(template).toString("base64")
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
