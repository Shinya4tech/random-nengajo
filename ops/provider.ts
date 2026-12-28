import type { Card } from "../src/card.ts";
export type Verdict = "approved" | "rejected" | "timeout" | "error";
export interface Provider {
  review: (card: Card, name: string) => Promise<Verdict>;
}
export const synthetic: Provider = {
  async review(card, name) {
    const fields = [
      name,
      ...card.objs.flatMap((l) => (l[0] === "t" ? [l[11]] : [])),
    ];
    const flags = [...fields, fields.join("")].map((s) =>
      /[@＠]|\d{5}|住所|学校|連絡|出会|電話|SNS|拒否|https|勧誘/i.test(
        s.normalize("NFKC").replace(/\s/g, ""),
      ),
    );
    return flags.some(Boolean) ? "rejected" : "approved";
  },
};
