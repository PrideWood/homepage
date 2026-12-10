import assert from "node:assert/strict";
import test from "node:test";

test("entries POST and PATCH send a finite, nonnegative sort order to Baserow", async (t) => {
  const fakeEnv = {
    BASEROW_ENTRIES_TABLE_ID: "123",
    BASEROW_TOKEN: "test-token",
    BASEROW_API_BASE_URL: "https://baserow.example.test/api",
    BASEROW_FIELD_SORT_ORDER: "sort_order",
    OWNER_SESSION_SECRET: "test-session-secret"
  };
  const oldEnv = Object.fromEntries(Object.keys(fakeEnv).map((key) => [key, process.env[key]]));
  Object.assign(process.env, fakeEnv);
  t.after(() => {
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const { default: handleEntries } = await import("../api/entries.js");
  const { createOwnerSessionCookie } = await import("../api/_auth.js");
  const cookie = createOwnerSessionCookie().split(";")[0];
  let upstream;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(new URL(url).hostname, "baserow.example.test");
    upstream = JSON.parse(init.body);
    return { ok: true, json: async () => ({ id: 7, ...upstream }) };
  });

  const cases = [
    [{ sortOrder: -1 }, 0],
    [{ sortOrder: 0, sort_order: 99 }, 0],
    [{ sortOrder: 15 }, 15],
    [{ sortOrder: "12" }, 12],
    [{ sort_order: 40 }, 40],
    [{ sortOrder: null, sort_order: 30 }, 30],
    [{ sortOrder: Infinity }, 0],
    [{ sortOrder: "invalid" }, 0],
    [{}, 0]
  ];
  for (const method of ["POST", "PATCH"]) {
    for (const [body, expected] of cases) {
      const response = {
        status(code) { this.code = code; return this; },
        json(value) { this.payload = value; return this; }
      };
      await handleEntries({ method, headers: { cookie }, query: { id: 7 }, body }, response);
      assert.equal(response.code, method === "POST" ? 201 : 200);
      assert.equal(upstream.sort_order, expected, JSON.stringify(body));
      assert.equal(response.payload.sortOrder, expected);
    }
  }
});
