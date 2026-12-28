import { storage, serve } from "../ops/local.ts";
import { apply, snapshot, decisions } from "../ops/review.ts";
import { assign } from "../ops/deliver.ts";
import { initial, template } from "../src/card.ts";
import { delivery } from "../src/event.ts";
import { hash } from "../src/security.ts";
import assert from "node:assert/strict";
const now = () => Math.round(performance.now());
for (const n of [100, 1000, 10000]) {
  const { env: e, close } = await storage();
  const server = await serve(e, 0);
  try {
    const cpu = process.cpuUsage(),
      t = now(),
      payload = JSON.stringify({
        card: template(initial),
        nickname: "匿名さん",
      }),
      digest = await hash(payload);
    const tokens = Array.from(
      { length: n },
      () => crypto.randomUUID() + crypto.randomUUID(),
    );
    let written = 0;
    for (let i = 0; i < n; i += 100) {
      const rows = await Promise.all(
        tokens
          .slice(i, i + 100)
          .map(async (token) => [
            crypto.randomUUID(),
            await hash(token),
            crypto.randomUUID(),
          ]),
      );
      for (let j = 0; j < rows.length; j += 16)
        await Promise.all(
          rows.slice(j, j + 16).map(([id]) => e.CARDS.put(id, payload)),
        );
      const r = await e.DB.prepare(
        "INSERT INTO cards(id,sid,receipt,idem,digest,created,consent,archive,ranking) SELECT value->>0,value->>1,value->>2,'fixture',?,1798671600000,'2027-01',0,0 FROM json_each(?)",
      )
        .bind(digest, JSON.stringify(rows))
        .run();
      written += r.meta.rows_written;
      if ((i + 100) % 1000 === 0) console.log("seed", i + 100, now() - t);
    }
    const start = now(),
      s = await snapshot(e);
    assert.equal(s.length, n);
    const exported = now(),
      r = await decisions(e, s),
      reviewed = now();
    assert.equal((await apply(e, r)).planned, n);
    assert.equal((await apply(e, r, true)).applied, n);
    assert.equal((await apply(e, r, true)).planned, 0);
    const imported = now();
    await e.DB.prepare("update state set clock=?").bind(delivery).run();
    assert.equal((await assign(e, true)).count, n);
    const ready = now();
    let failed = 0;
    const latency: number[] = [];
    for (let i = 0; i < Math.min(n, 400); i += 16)
      await Promise.all(
        tokens.slice(i, i + 16).map(async (token) => {
          const start = now();
          const r = await fetch(e.origin + "/api/receive", {
            headers: { cookie: "__Host-nenga=" + token },
          });
          if (!r.ok || !(await r.json()).card) failed++;
          latency.push(now() - start);
        }),
      );
    const elapsed = now() - ready;
    latency.sort((a, b) => a - b);
    const usage = process.cpuUsage(cpu);
    console.log(
      JSON.stringify({
        n,
        seedMs: start - t,
        exportMs: exported - start,
        reviewMs: reviewed - exported,
        importWithRetryMs: imported - reviewed,
        assignMs: ready - imported,
        bytes: n * Buffer.byteLength(payload),
        written,
        requests: latency.length,
        rps: Math.round((latency.length * 1000) / elapsed),
        failed,
        percentiles: [0.5, 0.95, 0.99].map(
          (p) => latency[Math.floor(latency.length * p)],
        ),
        cpuMs: Math.round((usage.user + usage.system) / 1000),
        peakKB: process.resourceUsage().maxRSS,
      }),
    );
    assert.equal(failed, 0);
  } finally {
    server.close();
    await close();
  }
}
