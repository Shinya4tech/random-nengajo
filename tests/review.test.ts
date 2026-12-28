import test from "node:test";
import assert from "node:assert/strict";
import { storage } from "../ops/local.ts";
import { client } from "./helper.ts";
import { snapshot, decisions, apply, reconcile } from "../ops/review.ts";
test("metadata, retry, reject, approval", async (t) => {
  const { env: e, close } = await storage();
  t.after(close);
  for (const name of ["梅", "連"]) {
    const a = client(e);
    assert(
      (
        await a.request("submit", {
          ...(await a.form()),
          nickname: name,
          texts: ["絡先"],
          writing: [1],
        })
      ).ok,
    );
  }
  const s = await snapshot(e);
  assert.equal(s.length, 2);
  assert(!JSON.stringify(s).match(/梅|絡先|receipt|sid/));
  const r = await decisions(e, s);
  for (const rows of [
    [r[0]],
    [...r, r[1]],
    ...[
      { id: "unknown" },
      { digest: "x" },
      { event: "x" },
      { signature: "x" },
      { policy: "x" },
    ].map((ch) => [{ ...r[0], ...ch }, r[1]]),
  ]) {
    assert.equal((await apply(e, rows, true)).applied, 0);
  }
  assert.equal((await apply(e, r)).planned, 2);
  assert.equal((await apply(e, r, true)).applied, 2);
  assert.equal((await apply(e, r, true)).applied, 0);
  assert.equal(
    await e.DB.prepare("select approved from state").first("approved"),
    1,
  );
  const b = client(e);
  await b.request("submit", await b.form());
  for (let k = 0; k < 3; k++)
    await apply(
      e,
      await decisions(e, await snapshot(e), { review: async () => "timeout" }),
      true,
    );
  assert.equal(
    await e.DB.prepare("select count(*) n from cards where status='dlq'").first(
      "n",
    ),
    1,
  );
  await e.CARDS.put("orphan", "{}");
  await e.DB.exec("insert into staging values('orphan',0)");
  await reconcile(e, true);
  assert.equal(await e.CARDS.get("orphan"), null);
  await e.DB.exec("update state set sealed=1");
  await assert.rejects(apply(e, r, true));
});
