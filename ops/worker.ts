import api, { type Env } from "../src/api.ts";
export default {
  fetch(req: Request, env: Env & { bridge: string }) {
    if (!env.bridge || req.headers.get("x-local-bridge") !== env.bridge)
      return new Response(null, { status: 403 });
    return api.fetch(req, { ...env, origin: new URL(req.url).origin });
  },
};
