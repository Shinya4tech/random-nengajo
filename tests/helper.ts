import api, { type Env } from "../src/api.ts";
import { initial } from "../src/card.ts";
export function client(e: Env) {
  let cookie = "";
  async function request(path: string, data?: unknown, origin = e.origin) {
    const r = await api.fetch(
      new Request(e.origin + "/api/" + path, {
        headers: { cookie, origin, "content-type": "application/json" },
        method: data ? "POST" : "GET",
        body: JSON.stringify(data),
      }),
      e,
    );
    cookie = r.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return r;
  }
  const form = async () => ({
    ...initial,
    v: 1,
    nickname: "",
    consent: { version: "2027-01", privacy: true, terms: true, safety: true },
    archive: true,
    ranking: false,
    challenge: (await (await request("session", {})).json()).challenge,
    idem: crypto.randomUUID(),
  });
  return { request, form };
}
