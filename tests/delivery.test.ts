import test from "node:test";
import assert from "node:assert/strict";
import { assign, cycle, verify } from "../ops/deliver.ts";
import { storage } from "../ops/local.ts";
import { client } from "./helper.ts";
import { snapshot, decisions, apply } from "../ops/review.ts";
import { delivery, end } from "../src/event.ts";
test("cycle", () => {
  for (const n of [0, 1, 2, 3, 100, 10000]) {
    const ids = Array.from({ length: n }, (_, k) => String(k));
    verify(ids, cycle(ids));
  }
  assert.throws(() =>
    verify(
      ["a", "b"],
      [
        ["a", "a"],
        ["b", "b"],
      ],
    ),
  );
});
test("sealed restart, private receive, claim, block", async (t) => {
  const { env, close } = await storage();
  t.after(close);
  const clock = (n: number) =>
    env.DB.prepare("update state set clock=?").bind(n).run();
  const [a, b, c] = [client(env), client(env), client(env)];
  let code = "";
  for (const x of [a, b]) {
    const d = await x.form();
    const r = await (
      await x.request("submit", { ...d, nickname: x === a ? "梅" : "桜" })
    ).json();
    assert(r.code);
    if (x === a) code = r.code;
  }
  await apply(env, await decisions(env, await snapshot(env)), true);
  await clock(delivery - 1);
  await assert.rejects(assign(env, true, true), /INTERRUPTED/);
  const before = await env.DB.prepare("select * from assignments").all();
  assert.equal((await assign(env, true)).count, 2);
  assert((await assign(env, true)).unchanged);
  assert.deepEqual(
    before.results,
    (await env.DB.prepare("select * from assignments").all()).results,
  );
  assert.equal((await a.request("receive")).status, 409);
  await clock(delivery);
  assert.equal((await c.request("receive")).status, 404);
  assert.equal((await c.request("claim", { code: "no" })).status, 403);
  assert((await c.request("claim", { code })).ok);
  for (const x of [a, c, c]) {
    const r = await x.request("receive");
    assert.match(r.headers.get("cache-control")!, /no-store/);
    const v = await r.json();
    assert.deepEqual(Object.keys(v), ["card", "nickname"]);
    assert.equal(v.nickname, "桜");
  }
  assert((await c.request("report", { reason: "privacy" })).ok);
  assert.equal((await a.request("receive")).status, 404);
  assert((await b.request("receive")).ok);
  const id = await env.DB.prepare(
    "select id from cards where blocked=0",
  ).first<string>("id");
  await env.CARDS.put(id!, "{}");
  assert.equal((await b.request("receive")).status, 503);
  await clock(end);
  assert.equal((await b.request("receive")).status, 410);
});
