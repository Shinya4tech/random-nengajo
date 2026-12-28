import { adminSocket } from "./control.ts";
import { buildSync } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { createServer } from "node:http";
import {
  readFileSync,
  lstatSync,
  unlinkSync,
  mkdirSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { type Env } from "../src/api.ts";
const backends = new WeakMap<Env, { mf: Miniflare; bridge: string }>();
export async function storage(persist = false) {
  const key = () => randomBytes(32).toString("hex");
  if (persist && !existsSync(".local/key"))
    writeFileSync(".local/key", key(), { mode: 0o600, flag: "wx" });
  const bridge = key(),
    secret = persist ? readFileSync(".local/key", "utf8") : key();
  const bundle = (path: string) =>
    buildSync({
      entryPoints: [path],
      write: false,
      bundle: true,
      format: "esm",
    }).outputFiles[0].text;
  const reviewKey = key();
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: "api",
          modules: true,
          script: bundle("ops/worker.ts"),
          bindings: { key: secret, bridge, mode: "synthetic" },
          compatibilityDate: "2026-12-01",
          d1Databases: ["DB"],
          r2Buckets: ["CARDS"],
        },
        {
          name: "review",
          modules: true,
          script: bundle("ops/review-worker.ts"),
          bindings: { reviewKey },
          compatibilityDate: "2026-12-01",
          r2Buckets: ["CARDS"],
        },
      ],
      d1Persist: persist ? ".local/db" : false,
      r2Persist: persist ? ".local/cards" : false,
    }),
  );
  const db = await mf.getD1Database("DB");
  await db.exec(readFileSync("migrations/001.sql", "utf8").trim());
  const env: Env = {
    DB: db as unknown as Env["DB"],
    CARDS: (await mf.getR2Bucket("CARDS")) as unknown as Env["CARDS"],
    key: secret,
    mode: "synthetic",
    origin: "http://127.0.0.1:3000",
  };
  const reviewer = await mf.getWorker("review");
  env.batchReview = async (rows) => {
    const r = await reviewer.fetch("http://review.local/", {
      method: "POST",
      headers: { "x-review": reviewKey },
      body: JSON.stringify(rows),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw Error("REVIEW_UNAVAILABLE");
    return (await r.json()) as import("./provider.ts").Verdict[];
  };
  backends.set(env, { mf, bridge });
  return { env, close: () => mf.dispose() };
}
export async function serve(env: Env, port = 3000) {
  const server = createServer(async (req, res) => {
    try {
      if ("http://" + req.headers.host !== env.origin) {
        res.writeHead(403).end();
        return;
      }
      const url = new URL(req.url!, env.origin),
        p = url.pathname;
      if (url.origin !== env.origin) {
        res.writeHead(403).end();
        return;
      }
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      );
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader(
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=()",
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
      if (p === "/api" || p.startsWith("/api/")) {
        const { mf, bridge } = backends.get(env)!;
        const headers: Record<string, string> = { "x-local-bridge": bridge };
        for (const k of ["cookie", "content-type", "origin"])
          if (typeof req.headers[k] === "string") headers[k] = req.headers[k];
        const r = await mf.dispatchFetch(url.href, {
          headers,
          method: req.method,
          ...(req.method === "POST"
            ? {
                body: Readable.toWeb(req) as ReadableStream<Uint8Array>,
                duplex: "half" as const,
              }
            : {}),
        });
        res
          .writeHead(r.status, Object.fromEntries(r.headers))
          .end(Buffer.from(await r.arrayBuffer()));
        return;
      }
      const file = /^\/assets\/[\w.-]+\.(js|css|woff2?)$/.test(p)
        ? p
        : p === "/"
          ? "/index.html"
          : p === "/licenses.txt"
            ? p
            : null;
      if (file) {
        const data = await readFile("dist" + file);
        res.setHeader(
          "Content-Type",
          (
            {
              html: "text/html",
              css: "text/css",
              js: "text/javascript",
              woff2: "font/woff2",
              woff: "font/woff",
            } as Record<string, string>
          )[file.split(".").pop()!] ?? "text/plain",
        );
        res.end(data);
        return;
      }
    } catch {
      res
        .writeHead(503, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        })
        .end('{"error":"UNAVAILABLE"}');
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve, reject) =>
    server.once("error", reject).listen(port, "127.0.0.1", resolve),
  );
  env.origin =
    "http://127.0.0.1:" + (server.address() as { port: number }).port;
  return server;
}
if (import.meta.main) {
  process.umask(0o077);
  mkdirSync(".local", { recursive: true, mode: 0o700 });
  const { env, close } = await storage(true);
  const web = await serve(env);
  // Only this process has bound the exclusive local web port.
  if (lstatSync(".local/admin.sock", { throwIfNoEntry: false })?.isSocket())
    unlinkSync(".local/admin.sock");
  const admin = adminSocket(env);
  async function stop() {
    admin.close();
    web.close();
    await close();
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  console.log("合成データ専用・ローカル起動 3000");
}
