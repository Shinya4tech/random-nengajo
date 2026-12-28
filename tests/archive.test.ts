import test from "node:test";
import assert from "node:assert/strict";
import { storage } from "../ops/local.ts";
import { client } from "./helper.ts";
import { control } from "../ops/control.ts";
import { apply, snapshot, decisions } from "../ops/review.ts";
test("statistics, consent, public review, withdraw and closure", async (t) => {
  const { env: e, close } = await storage();
  t.after(close);
  const run = (...a: string[]) => control(e, ["local", ...a, "--apply"]);
  const a = client(e),
    b = client(e);
  for (const x of [a, b])
    assert(
      (await x.request("submit", { ...(await x.form()), archive: x === a })).ok,
    );
  await apply(e, await decisions(e, await snapshot(e)), true);
  const s = await (await b.request("stats")).json();
  assert.equal(s.approved, 2);
  assert.equal(s.buckets[0].n, 2);
  await run("clock", "seal");
  await run("assign");
  assert(!(await b.request("archive")).ok);
  await run("clock", "archive");
  const gallery = async () =>
    (await (await b.request("archive")).json()).entries;
  assert.equal((await gallery()).length, 0);
  await run("exhibit");
  assert.equal((await gallery()).length, 1);
  assert((await a.request("withdraw", {})).ok);
  assert.equal((await gallery()).length, 0);
  assert(!(await b.request("vote", {})).ok);
  await run("clock", "end");
  assert.equal((await b.request("archive")).status, 410);
});
