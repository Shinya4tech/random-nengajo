import { test } from "node:test";
import assert from "node:assert/strict";
import { storage } from "../ops/local.ts";
import { client } from "./helper.ts";
import { cutoff, delivery } from "../src/event.ts";
import { siteverify } from "../src/security.ts";
import { assign } from "../ops/deliver.ts";
import { control } from "../ops/control.ts";
import { snapshot, apply, decisions } from "../ops/review.ts";
test("Siteverify adapter contract with offline fixtures", async () => {
  for (const [age, action, hostname, success, expected] of [
    [10, "submit", "example.invalid", true, true],
    [400000, "submit", "example.invalid", true, false],
    [0, "wrong", "example.invalid", true, false],
    [0, "submit", "other.invalid", true, false],
    [10, "submit", "example.invalid", false, false],
  ] as const) {
    const response = async () =>
      Response.json({
        action,
        hostname,
        success,
        challenge_ts: new Date(Date.now() - age).toISOString(),
      });
    assert.equal(
      await siteverify("test", "synthetic", "example.invalid", response),
      expected,
    );
  }
});
test("clock race, staging and blocked paths", async (t) => {
  const { env: e, close } = await storage();
  t.after(close);
  const a = client(e),
    d = await a.form();
  for (const path of ["admin", "image", "vote", "reassign"])
    assert.equal((await a.request(path, {})).status, 404);
  e.japan = true;
  assert.equal((await a.request("submit", d)).status, 403);
  e.japan = false;
  await e.DB.exec("UPDATE sessions SET expires=0");
  assert.equal((await a.request("submit", d)).status, 403);
  const r = await a.form();
  const bucket = e.CARDS;
  e.CARDS = {
    delete: (id: string) => bucket.delete(id),
    put: async (id: string, s: string) => {
      await bucket.put(id, s);
      await e.DB.prepare("update state set clock=?").bind(cutoff).run();
    },
  } as unknown as typeof bucket;
  assert.equal((await a.request("submit", r)).status, 409);
  assert.equal((await bucket.list()).objects.length, 0);
  assert.equal((await snapshot(e)).length, 0);
  await control(e, ["local", "clock", "delivery", "--apply"]);
  assert.equal((await (await a.request("receive")).json()).error, "DELAYED");
  assert.equal((await assign(e, true)).count, 0);
});
test("one participant, failed challenge replay and rate", async (t) => {
  const { env: e, close } = await storage();
  t.after(close);
  const a = client(e),
    d = await a.form();
  const bucket = e.CARDS;
  e.CARDS = {
    put: async () => {
      throw Error("offline");
    },
  } as unknown as typeof bucket;
  assert.equal((await a.request("submit", d)).status, 503);
  e.CARDS = bucket;
  assert.equal((await a.request("submit", d)).status, 403);
  assert.equal((await snapshot(e)).length, 0);
  await e.DB.prepare("update state set clock=?")
    .bind(cutoff - 1000)
    .run();
  assert((await a.request("submit", await a.form())).ok);
  await apply(e, await decisions(e, await snapshot(e)), true);
  await e.DB.prepare("update state set clock=?").bind(delivery).run();
  assert.equal((await assign(e, true)).count, 0);
  assert.equal((await a.request("receive")).status, 404);
  const responses = await Promise.all(
    Array.from({ length: 32 }, () => a.request("claim", { code: "bad" })),
  );
  assert(responses.some((r) => r.status === 429));
});
