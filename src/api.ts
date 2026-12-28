import { check, exact } from "./card.ts";
import { load } from "./storage.ts";
import { delivery } from "./event.ts";
import { rate, body, hash, cookie } from "./security.ts";
import { session, submit } from "./post.ts";
import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { event, type State } from "./event.ts";
export type Env = {
  DB: D1Database;
  CARDS: R2Bucket;
  key: string;
  mode: string;
  origin: string;
  japan?: boolean;
  batchReview?: (
    rows: { id: string; digest: string }[],
  ) => Promise<("approved" | "rejected" | "timeout" | "error")[]>;
};
export function json(data: unknown, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}
export default {
  async fetch(req: Request, e: Env) {
    try {
      if (
        e.mode !== "synthetic" ||
        !/^http:\/\/127\.0\.0\.1:\d+$/.test(e.origin) ||
        !e.key
      )
        return json({ error: "DISABLED" }, 503);
      const path = new URL(req.url).pathname;
      const db = e.DB,
        s = (await db.prepare("select * from state").first<State>())!,
        info = event(s);
      if (req.method === "GET" && path === "/api/event") return json(info);
      if (info.phase === "CLOSED") return json({ error: "CLOSED" }, 410);
      if (req.method === "GET" && path === "/api/stats")
        return json({
          approved: s.approved,
          buckets: (await db.prepare("select * from stats order by hour").all())
            .results,
        });
      const raw =
          req.headers
            .get("cookie")
            ?.match(/(?:^|; )__Host-nenga=([a-f0-9-]{72})(?:;|$)/)?.[1] ?? "",
        sid = await hash(raw);
      const mine = () =>
        db
          .prepare("SELECT id,status FROM cards WHERE sid=?")
          .bind(sid)
          .first<{ id: string; status: string }>();
      if (req.method === "GET" && path === "/api/me") {
        const c = await mine();
        return json({
          submitted: !!c,
          pending: !!c && c.status === "pending" && !s.sealed,
        });
      }
      const token = req.headers
        .get("cookie")
        ?.match(/(?:^|; )__Host-claim=([a-f0-9-]{72})(?:;|$)/)?.[1];
      const owner = async () =>
        token
          ? db
              .prepare("SELECT id FROM claims WHERE token=?")
              .bind(await hash(token))
              .first<string>("id")
          : (await mine())?.id;
      const assigned = async () =>
        db
          .prepare(
            `SELECT c.id,c.digest FROM assignments a JOIN cards c ON a.sender=c.id JOIN sealed z ON c.id=z.id AND c.digest=z.digest WHERE a.receiver=? AND c.status='approved' AND c.blocked=0`,
          )
          .bind((await owner()) ?? "")
          .first<{ id: string; digest: string }>();
      const gallery = ["ARCHIVE", "RESULTS"].includes(info.phase);
      if (path === "/api/archive" && gallery && req.method === "GET") {
        const cursor = new URL(req.url).searchParams.get("cursor") ?? "";
        check(/^[a-f0-9-]{0,36}$/.test(cursor));
        const { results } = await db
          .prepare(
            "select id,digest,publicId from cards where archive=1 and blocked=0 and status='approved' and publicId>? order by publicId limit 6",
          )
          .bind(cursor)
          .all<{ id: string; digest: string; publicId: string }>();
        const entries = await Promise.all(
          results.map(async (m) => ({ id: m.publicId, ...(await load(e, m)) })),
        );
        return json({
          entries,
          cursor: entries.length === 6 ? entries.at(-1)?.id : null,
        });
      }
      const available = info.now >= delivery && s.ready && !s.paused;
      if (req.method === "GET" && path === "/api/receive") {
        if (!available)
          return json(
            { error: info.now >= delivery ? "DELAYED" : "WAIT" },
            409,
          );
        const m = await assigned();
        if (!m) return json({ error: "UNAVAILABLE" }, 404);
        try {
          return json(await load(e, m));
        } catch {
          return json({ error: "UNAVAILABLE" }, 503);
        }
      }
      if (req.method === "POST") {
        if (req.headers.get("Origin") !== e.origin)
          return json({ error: "ORIGIN" }, 403);
        if (
          !(await rate(
            e,
            "loopback",
            sid,
            [
              "/api/session",
              "/api/submit",
              "/api/claim",
              "/api/report",
              "/api/withdraw",
            ].includes(path)
              ? path
              : "other",
          ))
        )
          return json({ error: "RATE" }, 429);
        const data = await body(req);
        if (path === "/api/claim") {
          exact(data, "code");
          if (typeof data.code !== "string" || data.code.length > 64)
            return json({ error: "UNAVAILABLE" }, 403);
          const id = await db
            .prepare("select id from cards where receipt=?")
            .bind(await hash(data.code.trim().toUpperCase()))
            .first("id");
          if (!id) return json({ error: "UNAVAILABLE" }, 403);
          const rawClaim = crypto.randomUUID() + crypto.randomUUID();
          await db
            .prepare("insert into claims values(?,?)")
            .bind(await hash(rawClaim), id)
            .run();
          return json({ ok: true }, 200, {
            "Set-Cookie": cookie(rawClaim, info.now)["Set-Cookie"].replace(
              "__Host-nenga",
              "__Host-claim",
            ),
          });
        }
        if (path === "/api/withdraw") {
          exact(data, "");
          const r = await db
            .prepare(
              "update cards set archive=0,ranking=0,publicId=NULL where id=?",
            )
            .bind((await owner()) ?? "")
            .run();
          return r.meta.changes
            ? json({ ok: true })
            : json({ error: "UNAVAILABLE" }, 403);
        }
        if (path === "/api/report") {
          exact(data, data.id ? "reason id" : "reason");
          check(
            available && ["privacy", "abuse", "other"].includes(data.reason),
          );
          if (data.id) check(gallery && typeof data.id === "string");
          const card = data.id
            ? await db
                .prepare(
                  "select id from cards where publicId=? and archive=1 and blocked=0",
                )
                .bind(data.id)
                .first<{ id: string }>()
            : await assigned();
          if (!card) return json({ error: "UNAVAILABLE" }, 403);
          await db.batch([
            db
              .prepare("insert or ignore into reports values(?,?)")
              .bind(card.id, data.reason),
            db.prepare("update cards set blocked=1 where id=?").bind(card.id),
          ]);
          return json({ ok: true });
        }
        if (path === "/api/session")
          return await session(e, raw, sid, info.now);
        if (path === "/api/submit") {
          if (
            !raw ||
            (e.japan &&
              (req as Request & { cf?: { country: string } }).cf?.country !==
                "JP")
          )
            return json({ error: "FORBIDDEN" }, 403);
          return await submit(e, sid, data, info.open);
        }
      }
      return json({ error: "NOT_FOUND" }, 404);
    } catch (err) {
      if (err instanceof Error && ["INVALID", "OVERFLOW"].includes(err.message))
        return json({ error: "INVALID" }, 400);
      return json({ error: "UNAVAILABLE" }, 503);
    }
  },
};
