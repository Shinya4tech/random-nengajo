import test from "node:test";
import assert from "node:assert/strict";
import { storage } from "../ops/local.ts";
import { client } from "./helper.ts";
import { cutoff } from "../src/event.ts";
test("投稿と競合", async (t) => {
  const { env, close } = await storage();
  t.after(close);
  const { request, form } = client(env),
    d = await form();
  for (const ch of [
    { card: {} },
    { nickname: "花".repeat(21) },
    { texts: ["a".repeat(301)] },
    { archive: false, ranking: true },
    { v: 2 },
    { consent: { ...d.consent, terms: false } },
    { consent: { ...d.consent, version: "old" } },
    { texts: ["a".repeat(99000)] },
    { writing: [2, 1] },
  ])
    assert.equal((await request("submit", { ...d, ...ch })).status, 400);
  assert.equal(
    (await request("submit", d, "https://example.invalid")).status,
    403,
  );
  assert.equal(
    (await request("submit", { ...d, challenge: "wrong" })).status,
    403,
  );
  const rs = await Promise.all(
    Array.from({ length: 10 }, () =>
      request("submit", { ...d, idem: crypto.randomUUID() }),
    ),
  );
  assert.equal(rs.filter((r) => r.ok).length, 1);
  const b = client(env),
    f = await b.form();
  const saved = await (await b.request("submit", f)).json();
  assert(saved.code);
  assert((await (await b.request("submit", f)).json()).code === saved.code);
  const a = client(env),
    x = await a.form();
  await env.DB.prepare("update state set clock=?").bind(cutoff).run();
  assert.equal((await a.request("submit", x)).status, 409);
  assert.equal(
    (await env.DB.prepare("select total from state").first())?.total,
    2,
  );
});
