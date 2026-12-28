import type { Env } from "../src/api.ts";
import { check, exact } from "../src/card.ts";
import { mac } from "../src/security.ts";
import { eventId } from "../src/event.ts";
import { timingSafeEqual } from "node:crypto";
type Meta = {
  event: string;
  snap: string;
  id: string;
  digest: string;
  policy: string;
  status: string;
};

type Decision = Meta & {
  verdict: Verdict;
  provider: string;
  signature: string;
};
export async function snapshot(e: Env) {
  const snap = crypto.randomUUID(),
    db = e.DB;
  await db
    .prepare(
      "INSERT INTO snapshots SELECT ?,id,digest,policy,status FROM cards",
    )
    .bind(snap)
    .run();
  const rows: Meta[] = [];
  let last = "";
  for (;;) {
    const r = await db
      .prepare(
        "SELECT ? AS event,* FROM snapshots WHERE snap=? AND id>? ORDER BY id LIMIT 500",
      )
      .bind(eventId, snap, last)
      .all<Meta>();
    rows.push(...r.results);
    if (r.results.length < 500) return rows;
    last = rows.at(-1)!.id;
  }
}
export { load } from "../src/storage.ts";
import { load } from "../src/storage.ts";
import { synthetic, type Verdict } from "./provider.ts";
function sign(e: Env, r: Omit<Decision, "signature">) {
  return mac(
    e.key,
    "synthetic-decision:" +
      JSON.stringify([
        r.event,
        r.snap,
        r.id,
        r.digest,
        r.policy,
        r.status,
        r.verdict,
        r.provider,
      ]),
  );
}
export async function decisions(e: Env, rows: Meta[], provider = synthetic) {
  check(e.mode === "synthetic");
  const all: Decision[] = [];
  if (provider === synthetic && e.batchReview) {
    for (let i = 0; i < rows.length; i += 100) {
      const group = rows.slice(i, i + 100);
      const verdicts = await e.batchReview(group);
      check(verdicts.length === group.length);
      for (const [j, m] of group.entries()) {
        const r = { ...m, verdict: verdicts[j], provider: "fixture-v1" };
        all.push({ ...r, signature: await sign(e, r) });
      }
    }
    return all;
  }
  for (let k = 0; k < rows.length; k += 16) {
    all.push(
      ...(await Promise.all(
        rows.slice(k, k + 16).map(async (m) => {
          let verdict: Verdict = "error";
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            const d = await load(e, m);
            verdict = await Promise.race([
              provider.review(d.card, d.nickname),
              new Promise<Verdict>((ok) => {
                timer = setTimeout(() => ok("timeout"), 3000);
              }),
            ]);
          } catch {
            verdict = "error";
          } finally {
            clearTimeout(timer);
          }
          const r = { ...m, verdict, provider: "fixture-v1" };
          return { ...r, signature: await sign(e, r) };
        }),
      )),
    );
  }
  return all;
}
export async function apply(e: Env, rows: Decision[], commit = false) {
  const db = e.DB,
    snap = rows[0]?.snap;
  check(
    e.mode === "synthetic" && typeof snap === "string" && rows.length <= 10000,
  );
  const { results } = await db
    .prepare(
      `SELECT s.*,c.status AS current,c.digest AS actual,c.policy AS rule,i.verdict AS done
FROM snapshots s JOIN cards c USING(id) LEFT JOIN imports i ON i.snap=s.snap AND i.id=s.id WHERE s.snap=?`,
    )
    .bind(snap)
    .all<
      Meta & { current: string; actual: string; rule: string; done: string }
    >();
  const expected = new Map(results.map((m) => [m.id, m]));
  const seen = new Set<string>(),
    changes: Decision[] = [];
  const report = {
    total: rows.length,
    duplicates: 0,
    stale: 0,
    unknown: 0,
    missing: 0,
    invalid: 0,
    planned: 0,
    applied: 0,
  };
  for (const r of rows) {
    try {
      exact(r, "event snap id digest policy status verdict provider signature");
      if (seen.has(r.id)) {
        report.duplicates++;
        continue;
      }
      const m = expected.get(r.id);
      if (!m) {
        report.unknown++;
        continue;
      }
      seen.add(r.id);
      if (
        r.digest !== m.digest ||
        r.digest !== m.actual ||
        r.policy !== m.policy ||
        r.policy !== m.rule ||
        r.policy !== "local-v1" ||
        r.status !== m.status
      ) {
        report.stale++;
        continue;
      }
      check(
        r.event === eventId &&
          r.snap === snap &&
          r.provider === "fixture-v1" &&
          ["approved", "rejected", "timeout", "error"].includes(r.verdict) &&
          typeof r.signature === "string" &&
          timingSafeEqual(
            Buffer.from(r.signature),
            Buffer.from(await sign(e, r)),
          ),
      );
      if (m.done) {
        check(m.done === r.verdict);
        continue;
      }
      if (m.current !== m.status) {
        report.stale++;
        continue;
      }
      if (["pending", "error", "timeout"].includes(m.current)) changes.push(r);
    } catch {
      report.invalid++;
    }
  }
  report.missing = expected.size - seen.size;
  report.planned = changes.length;
  check(!(await db.prepare("SELECT sealed FROM state").first("sealed")));
  if (
    !commit ||
    report.duplicates +
      report.stale +
      report.unknown +
      report.missing +
      report.invalid >
      0
  )
    return report;
  for (let k = 0; k < changes.length; k += 150) {
    const batch = JSON.stringify(changes.slice(k, k + 150));
    const [r] = await db.batch([
      db
        .prepare(
          `INSERT OR IGNORE INTO imports SELECT ?,c.id,'fixture-v1',j.value->>'verdict' FROM json_each(?) j JOIN cards c ON c.id=j.value->>'id'
WHERE c.digest=j.value->>'digest' AND c.status=j.value->>'status' AND c.policy=j.value->>'policy' AND (SELECT sealed FROM state)=0`,
        )
        .bind(snap, batch),
      db
        .prepare(
          `UPDATE cards SET status=CASE WHEN i.verdict IN ('error','timeout') AND attempts>=2 THEN 'dlq' ELSE i.verdict END, attempts=attempts+1 FROM imports i
WHERE cards.id=i.id AND i.snap=? AND cards.id IN (SELECT value->>'id' FROM json_each(?)) AND cards.status IN ('pending','timeout','error') AND (SELECT sealed FROM state)=0`,
        )
        .bind(snap, batch),
      db
        .prepare("INSERT INTO audit VALUES(?,'import',changes(),?)")
        .bind(Date.now(), snap),
    ]);
    report.applied += r.meta.changes;
    check(r.meta.changes === Math.min(150, changes.length - k));
  }
  return report;
}
export async function reconcile(e: Env, commit: boolean) {
  const stale = Date.now() - 3600000;
  const rows = await e.DB.prepare("select id from staging where created<?")
    .bind(stale)
    .all<{ id: string }>();
  if (commit)
    for (const { id } of rows.results) {
      const result = await e.DB.prepare(
        "delete from staging where id=? and not exists(select 1 from cards where id=?)",
      )
        .bind(id, id)
        .run();
      if (result.meta.changes) await e.CARDS.delete(id);
      else await e.DB.prepare("delete from staging where id=?").bind(id).run();
    }
  return { staged: rows.results.length };
}
export async function publish(e: Env, commit: boolean) {
  const { results } = await e.DB.prepare(
    "select id,digest from cards where archive=1 and status='approved' and blocked=0 and publicId is null",
  ).all<Meta>();
  let accepted = 0;
  for (const m of results) {
    const d = await load(e, m);
    if (
      (await synthetic.review(d.card, d.nickname)) !== "approved" ||
      d.nickname !== "匿名さん"
    )
      continue;
    accepted++;
    if (commit)
      await e.DB.prepare(
        "update cards set publicId=? where id=? and digest=? and archive=1 and blocked=0 and publicId is null and status='approved'",
      )
        .bind(crypto.randomUUID(), m.id, m.digest)
        .run();
  }
  return { eligible: results.length, accepted, commit };
}
