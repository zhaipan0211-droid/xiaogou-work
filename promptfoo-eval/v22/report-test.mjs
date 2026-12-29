import { chromium } from "../../Xiaogou-Work-3.0/运行版/node_modules/playwright-core/index.mjs";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await b.newPage();
  await page.goto(new URL("工作日历与评测审核.html", import.meta.url).href);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 820 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await page.selectOption("#filter", { label: "仅修改" });
  assert.equal(await page.textContent("#count"), "35 题");
  await page.fill("#search", "Q61");
  assert.equal(await page.textContent("#count"), "1 题");
  await page.click("#cases tr:visible summary");
  assert.equal(await page.locator("#cases details[open] li").count(), 5);
  console.log("桌面及手机宽度验证通过，修改项筛选 35 题，Q61 展开 5 项。");
} finally {
  await b.close();
}
