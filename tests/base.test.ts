import test from "node:test";
import assert from "node:assert/strict";
import { storage, serve } from "../ops/local.ts";
import { event, cutoff, delivery, end } from "../src/event.ts";
import api from "../src/api.ts";
test("JST", () => {
  const s = {
    clock: null,
    sealed: 0,
    ready: 0,
    stopped: 0,
    paused: 0,
    total: 0,
    approved: 0,
  };
  assert.equal(cutoff, Date.parse("2026-12-31T14:00Z"));
  assert(event(s, cutoff - 1).open);
  assert(!event(s, cutoff).open);
  assert.equal(event(s, delivery).phase, "DELAYED");
  assert.equal(event(s, end).phase, "CLOSED");
});
test("local only", async (t) => {
  const { env, close } = await storage();
  t.after(close);
  const server = await serve(env, 0);
  t.after(() => {
    server.close();
  });
  const get = (path: string) => fetch(env.origin + path);
  assert.match(await (await get("/")).text(), /ひつじ/);
  assert.equal((await (await get("/api/event")).json()).phase, "OPEN");
  assert.equal((await (await get("/api/stats")).json()).approved, 0);
  assert.equal((await (await get("/api")).json()).error, "NOT_FOUND");
  assert.equal(
    (
      await api.fetch(new Request(env.origin + "/api/event"), {
        ...env,
        mode: "production",
      })
    ).status,
    503,
  );
});
