import type { Env } from "../src/api.ts";
import { load } from "../src/storage.ts";
import { synthetic } from "./provider.ts";
export default {
  async fetch(req: Request, e: Env & { reviewKey: string }) {
    if (!e.reviewKey || req.headers.get("x-review") !== e.reviewKey)
      return new Response(null, { status: 403 });
    const rows: { id: string; digest: string }[] = await req.json();
    const verdicts = [];
    for (let k = 0; k < rows.length; k += 8) {
      verdicts.push(
        ...(await Promise.all(
          rows.slice(k, k + 8).map(async (m) => {
            try {
              const d = await load(e, m);
              return await synthetic.review(d.card, d.nickname);
            } catch {
              return "error";
            }
          }),
        )),
      );
    }
    return Response.json(verdicts);
  },
};
