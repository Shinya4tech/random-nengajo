import type { Env } from "./api.ts";
import { check, exact, validate, nick } from "./card.ts";
import { hash } from "./security.ts";
export async function load(e: Env, m: { id: string; digest: string }) {
  const obj = await e.CARDS.get(m.id);
  check(obj && obj.size <= 98304);
  const s = await obj.text();
  check((await hash(s)) === m.digest);
  const d = JSON.parse(s);
  exact(d, "card nickname");
  check(nick(d.nickname) === d.nickname);
  return { card: validate(d.card), nickname: d.nickname as string };
}
