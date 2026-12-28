import type { Env } from "./api.ts";
import { check, exact, nick, template, type Layout } from "./card.ts";
import { end } from "./event.ts";
const enc = new TextEncoder();
function hex(b: ArrayBuffer) {
  return Array.from(new Uint8Array(b), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function hash(s: string) {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}
export async function mac(key: string, s: string) {
  const k = await crypto.subtle.importKey(
    "raw",
    enc.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(s)));
}
export async function body(req: Request) {
  check(req.headers.get("content-type") === "application/json" && req.body);
  const reader = req.body.getReader(),
    buf = new Uint8Array(98304);
  let n = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (n + value.length > buf.length) {
      void reader.cancel();
      throw Error("INVALID");
    }
    buf.set(value, n);
    n += value.length;
  }
  try {
    return JSON.parse(
      new TextDecoder("utf8", { fatal: true }).decode(buf.subarray(0, n)),
    );
  } catch {
    throw Error("INVALID");
  }
}
export const version = "2027-01";
export type Submit = Layout & {
  v: number;
  nickname: string;
  consent: {
    version: string;
    terms: boolean;
    privacy: boolean;
    safety: boolean;
  };
  archive: boolean;
  ranking: boolean;
  idem: string;
  challenge: string;
};
export async function canonical(d: Submit) {
  exact(
    d,
    "v template texts writing nickname consent archive ranking idem challenge",
  );
  exact(d.consent, "version terms privacy safety");
  check(
    d.v === 1 &&
      d.consent.version === version &&
      d.consent.terms === true &&
      d.consent.safety === true &&
      d.consent.privacy === true &&
      typeof d.archive === "boolean" &&
      typeof d.ranking === "boolean" &&
      (!d.ranking || d.archive),
  );
  check(
    typeof d.idem === "string" &&
      /^[a-f0-9-]{36}$/.test(d.idem) &&
      typeof d.challenge === "string" &&
      d.challenge.length <= 2048 &&
      d.challenge.length > 0,
  );
  const card = template(d);
  check(d.texts.some((t) => t.trim()));
  const payload = JSON.stringify({ card, nickname: nick(d.nickname) });
  check(enc.encode(payload).length <= 98304);
  return { payload, digest: await hash(payload) };
}
export function cookie(id: string, now: number) {
  return {
    "Set-Cookie":
      "__Host-nenga=" +
      id +
      "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" +
      Math.max(0, Math.floor((end - now) / 1000)),
  };
}
export async function siteverify(
  token: string,
  secret: string,
  hostname: string,
  send = fetch,
) {
  check(token && secret && hostname);
  const r = await send(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(5000),
    },
  );
  const v = await r.json(),
    age = Date.now() - Date.parse(v.challenge_ts);
  return (
    r.ok &&
    v.success === true &&
    v.hostname === hostname &&
    v.action === "submit" &&
    age >= 0 &&
    age < 300000
  );
}
export async function rate(e: Env, addr: string, sid: string, path: string) {
  const minute = Math.floor(Date.now() / 60000);
  const ip = await mac(e.key, "ip:" + minute + addr);
  const keys = ["global", ip + path, sid + path + ip];
  await e.DB.prepare("DELETE FROM limits WHERE until<=?").bind(minute).run();
  const rs = await e.DB.batch(
    keys.map((k) =>
      e.DB.prepare(
        "INSERT INTO limits VALUES(?,?,1) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n",
      ).bind(minute + k, minute + 1),
    ),
  );
  return rs.every(
    (r, i) => Number((r.results[0] as { n: number }).n) <= [3000, 120, 30][i],
  );
}
