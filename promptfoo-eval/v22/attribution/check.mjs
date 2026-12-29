import { chromium } from "../../../Xiaogou-Work-3.0/运行版/node_modules/playwright-core/index.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const url = new URL(
  "../../报告/batch-v22-Zu82uY/错误归因/错误归因报告.html",
  import.meta.url,
);
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url.href);
  for (const a of await page
    .locator("a")
    .evaluateAll((nodes) => nodes.map((n) => n.href))) {
    const link = new URL(a);
    assert(link.protocol === "file:" && fs.existsSync(link), a);
    if (link.hash) assert.equal(await page.locator(link.hash).count(), 1);
  }
  assert.equal(await page.locator("#checks details").count(), 9);
  assert.equal(await page.locator("#plans details").count(), 6);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const fit = async () =>
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    await page.click("#reset");
    await fit();
    const n = async (x) => assert.equal(await page.locator(".case").count(), x);
    await n(34);
    for (const [i, count] of [4, 3, 2, 2, 10, 3, 5, 5].entries()) {
      await page.click('[data-group="' + i + '"]');
      await n(count);
    }
    for (const [i, count] of [
      [1, 11],
      [2, 7],
      [4, 6],
      [5, 40],
    ]) {
      await page.click('[data-mode="' + i + '"]');
      await n(count);
    }
    await page.fill("#query", "Q38");
    await n(3);
    await page.locator(".case>summary").first().click();
    assert.equal(await page.locator(".case[open] .grade").count(), 5);
    for (const item of await page.locator(".case[open] details summary").all())
      await item.click();
    await fit();
    await page.click('[data-mode="3"]');
    assert.equal(
      await page
        .locator(".case .grade .hint")
        .evaluateAll(
          (xs) =>
            xs.filter((x) => !x.textContent.startsWith("通过项待核")).length,
        ),
      25,
    );
    await page.selectOption("#group", "8");
    await n(6);
    await page.click("#reset");
    await page.fill("#query", "Q97");
    await n(2);
    await page.locator(".case>summary").last().click();
    await page.locator(".case[open] details summary").last().click();
    await fit();
  }
  assert.deepEqual(errors, []);
  console.log(
    "桌面和手机布局、8 组分类、25 条分歧、逐步证据、9 组验证、6 项计划和所有链接均通过检查。",
  );
} finally {
  await browser.close();
}
