import { type Env, json } from "./api.ts";
import { canonical, cookie, hash, mac, type Submit } from "./security.ts";
import { cutoff } from "./event.ts";
export async function submit(e: Env, sid: string, d: Submit, open: boolean) {
  const { payload, digest } = await canonical(d),
    db = e.DB;
  const idem = await hash([digest, d.idem, d.archive, d.ranking].join(":"));
  const code = (await mac(e.key, "receipt:v1:" + sid + idem))
    .slice(0, 32)
    .toUpperCase()
    .match(/.{4}/g)!
    .join("-");
  const existing = await db
    .prepare("SELECT idem FROM cards WHERE sid=?")
    .bind(sid)
    .first();
  if (existing)
    return existing.idem === idem
      ? json({ code })
      : json({ error: "SUBMITTED" }, 409);
  if (!open) return json({ error: "CLOSED" }, 409);
  const valid = await db
    .prepare(
      "UPDATE sessions SET challenge=NULL WHERE sid=? AND challenge=? AND expires>?",
    )
    .bind(sid, await hash(d.challenge), Date.now())
    .run();
  if (!valid.meta.changes) return json({ error: "CHALLENGE" }, 403);
  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO staging VALUES(?,?)")
    .bind(id, Date.now())
    .run();
  await e.CARDS.put(id, payload);
  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO cards(id,sid,idem,receipt,digest,created,consent,archive,ranking)
SELECT ?,?,?,?,?,coalesce(clock,unixepoch('subsec')*1000),?,?,? FROM state
WHERE stopped=0 AND sealed=0 AND total<10000 AND coalesce(clock,unixepoch('subsec')*1000)<? AND EXISTS(SELECT 1 FROM staging WHERE id=?)`,
    )
    .bind(
      id,
      sid,
      idem,
      await hash(code),
      digest,
      d.consent.version,
      +d.archive,
      +d.ranking,
      cutoff,
      id,
    )
    .run();
  if (!result.meta.changes) await e.CARDS.delete(id);
  await db.prepare("DELETE FROM staging WHERE id=?").bind(id).run();
  return result.meta.changes
    ? json({ code })
    : json({ error: "CONFLICT" }, 409);
}
export async function session(e: Env, raw: string, sid: string, now: number) {
  const known =
    raw &&
    (await e.DB.prepare("SELECT 1 FROM sessions WHERE sid=?")
      .bind(sid)
      .first());
  const token = known ? raw : crypto.randomUUID() + crypto.randomUUID(),
    challenge = crypto.randomUUID();
  await e.DB.prepare(
    "INSERT INTO sessions VALUES(?,?,?) ON CONFLICT(sid) DO UPDATE SET challenge=excluded.challenge,expires=excluded.expires",
  )
    .bind(await hash(token), await hash(challenge), Date.now() + 300000)
    .run();
  return json({ challenge }, 200, cookie(token, now));
}
