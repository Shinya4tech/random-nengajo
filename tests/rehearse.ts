import { mkdirSync } from "node:fs";
mkdirSync(".local/rehearsal", { recursive: true });
import { chromium } from "playwright-core";
import { storage, serve } from "../ops/local.ts";
import { control } from "../ops/control.ts";
import assert from "node:assert/strict";
const { env, close } = await storage();
const server = await serve(env, 0);
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const pages = [];
  for (const width of [390, 1280]) {
    const page = await browser.newPage({
      viewport: { width, height: 860 },
      timezoneId: "America/New_York",
    });
    pages.push(page);
    page.setDefaultTimeout(10000);
    page.on("pageerror", () => console.error("browser error"));
    page.on("response", (r) => {
      if (r.status() >= 400) console.log(new URL(r.url()).pathname, r.status());
    });
    await page.goto(env.origin + "/#edit");
    await page.getByText("投稿内容を確認").click();
    const send = page.getByText("一通を投稿する");
    assert(await send.isDisabled());
    if (width === 1280) await page.getByLabel("差出人の仮名").fill("雪");
    for (const checkbox of await page.getByRole("checkbox").all())
      await checkbox.check();
    await send.click();
    await page.getByText("審査待ちです").waitFor();
    assert(
      (await page.context().cookies()).some(
        (c) => c.name === "__Host-nenga" && c.httpOnly && c.secure,
      ),
    );
    assert(!(await page.evaluate(() => document.cookie)));
    await page.getByText("受取画面へ").click();
    await page.getByText("郵便を開く").click();
    await page.getByText("元旦の配達まで").waitFor();
  }
  for (const command of [
    "clock cutoff --apply",
    "export",
    "fixture",
    "import",
    "import --apply",
    "clock seal --apply",
    "assign",
    "assign --apply",
    "clock delivery --apply",
    "pause --apply",
    "resume --apply",
  ]) {
    const result = await control(
      env,
      ["local", ...command.split(" ")],
      ".local/rehearsal",
    );
    console.log(command, result);
  }
  for (const [i, page] of pages.entries()) {
    await page.getByText("郵便を開く").click();
    await page.getByText("差出人　" + (i === 0 ? "雪" : "匿名さん")).waitFor();
    await page.getByText("PNGを保存").waitFor();
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  const run = (...args: string[]) =>
    control(env, ["local", ...args, "--apply"]);
  await run("clock", "archive");
  await run("exhibit");
  const [page] = pages;
  await page.reload();
  await page.getByText("年賀状展").click();
  await page.getByText("作品を見る").click();
  await page.getByText("匿名さん", { exact: true }).waitFor();
  await run("clock", "results");
  await run("clock", "end");
  await page.reload();
  await page.getByText("交換は終了").waitFor();
  console.log(await run("deletion-plan"));
} finally {
  await browser.close();
  server.close();
  await close();
}
