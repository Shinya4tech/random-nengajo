import { chromium } from "playwright-core";
import { storage, serve } from "../ops/local.ts";
import assert from "node:assert/strict";
const { env, close } = await storage();
const server = await serve(env, 0);
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    page.setDefaultTimeout(12000);
    let posts = 0;
    page.on("request", (r) => {
      if (r.method() === "POST") posts++;
    });
    await page.goto(env.origin);
    await page.getByText("ひつじ郵便局", { exact: true }).first().waitFor();
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    await page.screenshot({ path: ".local/home" + width + ".png" });
    await page.getByText("つくる", { exact: true }).click();
    await page.getByText("自由制作", { exact: true }).click();
    for (let k = 0; k < 5; k++)
      await page.getByText("＋文章", { exact: true }).click();
    await page.getByText("＋文章", { exact: true }).click();
    await page.getByText("追加できる上限です。").waitFor();
    await page.getByText("戻す", { exact: true }).click();
    assert.equal(await page.getByText("5文", { exact: true }).count(), 0);
    await page.getByText("やり直す", { exact: true }).click();
    await page.getByText("5文", { exact: true }).click();
    await page.getByText("5文", { exact: true }).press("ArrowDown");
    await page.getByText("背面へ").click();
    await page.locator("input[type=range]").last().fill("9000");
    await page.getByLabel("方向").selectOption("1");
    await page
      .locator("input[type=file]")
      .setInputFiles(".local/home" + width + ".png");
    await page.getByText("6絵").waitFor();
    await page.getByText("端末に保存済み").waitFor();
    await page.reload();
    await page.getByText("端末に保存済み").waitFor();
    await page.getByText("自由制作", { exact: true }).click();
    await page.getByText("6絵").waitFor();
    assert.equal(posts, 0);
    const photo = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((ok) => {
        const r = indexedDB.open("nenga");
        r.onsuccess = () => ok(r.result);
      });
      const b = await new Promise<Blob>((ok) => {
        const r = db.transaction("draft").objectStore("draft").get(1);
        r.onsuccess = () => ok(r.result.photo);
      });
      const image = await createImageBitmap(b);
      return {
        size: b.size,
        type: b.type,
        max: Math.max(image.width, image.height),
      };
    });
    assert(
      photo.size <= 204800 && photo.type === "image/jpeg" && photo.max <= 1200,
    );
    await page.screenshot({ path: ".local/edit" + width + ".png" });
    if (width > 500) await page.getByText("縦横切替").click();
    const download = page.waitForEvent("download");
    await page.getByText("PNGを保存").click();
    const png = await import("node:fs").then(async (fs) =>
      fs.readFileSync(await (await download).path()),
    );
    await page.waitForFunction(
      (w) => document.querySelector("canvas")?.width === w,
      width > 500 ? 1480 : 1000,
    );
    const display = await page
      .locator("canvas")
      .evaluate((c) => (c as HTMLCanvasElement).toDataURL().split(",")[1]);
    assert(png.equals(Buffer.from(display, "base64")));
    assert.equal(png.readUInt32BE(16), width > 500 ? 1480 : 1000);
    assert.equal(png.readUInt32BE(20), width > 500 ? 1000 : 1480);
  }
} finally {
  await browser.close();
  server.close();
  await close();
}
