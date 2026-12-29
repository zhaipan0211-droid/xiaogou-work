import { chromium } from "../../Xiaogou-Work-3.0/运行版/node_modules/playwright-core/index.mjs";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
const folder = path.resolve(process.argv[2]);
const summary = JSON.parse(readFileSync(path.join(folder, "批次摘要.json")));
const file = pathToFileURL(path.join(folder, "小狗三轮评测.html"));
const b = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
try {
  const page = await b.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.goto(file.href);
  assert.equal(await page.locator("#scenes button").count(), 7);
  assert((await page.textContent("#caption")).includes("300 / 300"));
  assert((await page.textContent("#footer")).includes(summary.evalId));
  for (const link of await page
    .locator("a")
    .evaluateAll((nodes) => nodes.map((n) => n.href))) {
    assert(link.startsWith("file:") && existsSync(new URL(link)));
  }
  for (const width of [1300, 390]) {
    await page.setViewportSize({ width, height: 860 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    for (const [name, num] of [
      ["调整题", 35],
      ["红线题", 21],
      ["端到端", 16],
      ["全部", 100],
    ]) {
      await page.locator("#filters button").filter({ hasText: name }).click();
      assert.equal(await page.locator("#list tr").count(), num);
    }
    await page.fill("#search", "Q38");
    assert.equal(await page.locator("#list tr").count(), 1);
    await page.locator("#list button").first().click();
    assert.equal(await page.locator("dialog[open] .check").count(), 5);
    await page.locator("dialog .tray button").last().click();
    assert.equal(await page.locator("dialog .tray .active").count(), 1);
    await page.keyboard.press("Escape");
    await page.locator("#reset").click();
  }
  assert.deepEqual(errors, []);
  console.log(
    "报告已通过桌面与手机宽度、分组、搜索、轮次切换和本地文件链接校验。",
  );
} finally {
  await b.close();
}
