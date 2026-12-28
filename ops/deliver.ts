import { randomInt } from "node:crypto";
import { check } from "../src/card.ts";
import { cutoff, event, type State } from "../src/event.ts";
import { hash } from "../src/security.ts";
import type { Env } from "../src/api.ts";
import { load } from "./review.ts";
export function cycle(ids: string[]) {
  const a = ids.slice();
  for (let j = a.length - 1; j > 0; j--) {
    const i = randomInt(j + 1);
    [a[j], a[i]] = [a[i], a[j]];
  }
  return a.length < 2 ? [] : a.map((id, i) => [id, a[(i + 1) % a.length]]);
}
export function verify(ids: string[], pairs: string[][]) {
  const valid = new Set(ids),
    senders = new Set(),
    receivers = new Set();
  check(
    valid.size === ids.length &&
      pairs.length === (ids.length < 2 ? 0 : ids.length),
  );
  for (const [a, b] of pairs) {
    check(
      a !== b &&
        valid.has(a) &&
        valid.has(b) &&
        !senders.has(b) &&
        !receivers.has(a),
    );
    senders.add(b);
    receivers.add(a);
  }
}
export async function assign(e: Env, commit: boolean, interrupt = false) {
  const db = e.DB,
    s = (await db.prepare("select * from state").first<State>())!;
  check(event(s).now >= cutoff + 1200000);
  if (s.ready) return { ready: true, unchanged: true };
  if (!commit)
    return {
      eligible: await db
        .prepare(
          "select count(*) n from cards where status='approved' and blocked=0",
        )
        .first("n"),
      sealed: s.sealed,
    };
  if (!s.sealed)
    await db.batch([
      db.prepare(
        "insert into sealed select id,digest,receipt from cards where status='approved' and blocked=0 and (select sealed from state)=0",
      ),
      db.prepare("update state set sealed=1,stopped=1"),
    ]);
  const { results: rows } = await db
    .prepare("select id,digest from sealed order by id")
    .all<{ id: string; digest: string }>();
  const ids = rows.map((m) => m.id);
  const pairs = cycle(ids);
  verify(ids, pairs);
  if (
    !(await db.prepare("select count(*) n from assignments").first("n")) &&
    pairs.length
  ) {
    await db.batch(
      Array.from({ length: Math.ceil(pairs.length / 300) }, (_, i) =>
        db
          .prepare(
            "INSERT INTO assignments SELECT value->>0,value->>1 FROM json_each(?)",
          )
          .bind(JSON.stringify(pairs.slice(i * 300, i * 300 + 300))),
      ),
    );
  }
  if (interrupt) throw Error("INTERRUPTED");
  const staged = await db
    .prepare("select * from assignments")
    .all<{ receiver: string; sender: string }>();
  verify(
    ids,
    staged.results.map((r) => [r.receiver, r.sender]),
  );
  if (e.batchReview) {
    for (let i = 0; i < rows.length; i += 100) {
      const group = rows.slice(i, i + 100),
        out = await e.batchReview(group);
      check(out.length === group.length && out.every((v) => v === "approved"));
    }
  } else
    for (let i = 0; i < rows.length; i += 16)
      await Promise.all(rows.slice(i, i + 16).map((m) => load(e, m)));
  const digest = await hash(JSON.stringify(rows));
  const [r] = await db.batch([
    db.prepare(`update state set ready=1 where sealed=1 and ready=0 and not exists(
select 1 from sealed s left join cards c on s.id=c.id where c.id is null or c.status!='approved' or c.blocked or c.digest!=s.digest or c.receipt!=s.receipt)`),
    db
      .prepare("insert into audit select ?,'ready',?,? where changes()=1")
      .bind(Date.now(), ids.length, digest),
  ]);
  check(r.meta.changes === 1);
  return { ready: true, count: pairs.length };
}
