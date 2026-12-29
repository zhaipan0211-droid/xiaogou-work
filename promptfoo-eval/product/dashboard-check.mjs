import { chromium } from "../../Xiaogou-Work-3.1/运行版/node_modules/playwright-core/index.mjs";
import assert from "node:assert/strict";
import { base } from "../v22/source.mjs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
p.setDefaultTimeout(4500);
try {
  await p.goto("http://127.0.0.1:15511/");
  await p.waitForSelector(".dashboard");
  const home = () => p.click("nav [data-v=home]");
  const shot = async (name) =>
    p.screenshot({
      path: base + "prototype/验收/" + name + ".png",
      fullPage: true,
    });
  await shot("评测总览");
  for (const width of [320, 390, 768, 840, 1024, 1130, 1280, 1440]) {
    await p.setViewportSize({ width, height: 950 });
    const sizes = await p.evaluate(() => [
      document.body.scrollWidth,
      document.querySelector(".plotWindow").scrollWidth -
        document.querySelector(".plotWindow").clientWidth,
      Array.from(document.querySelectorAll(".dashValue>span")).map((x) =>
        Math.round(x.getBoundingClientRect().height),
      ),
    ]);
    console.log(width, sizes);
    assert.ok(sizes[0] <= width);
    if ((await p.locator(".dashPoint").count()) <= 7) assert.equal(sizes[1], 0);
    if (width === 390) await shot("手机总览");
    if (width === 1024)
      await p.screenshot({ path: base + "prototype/验收/平板总览.png" });
  }
  await p.selectOption("#overviewBatch", "2");
  assert.equal(await p.innerText(".gauge strong"), "95.00%");
  assert.equal(await p.innerText(".dashValue strong"), "97.67%");
  assert.equal(await p.locator(".dashPoint").count(), 7);
  await p.selectOption("#overviewBatch", "1");
  assert.equal(await p.innerText(".dashValue strong"), "88.67%");
  assert.equal(await p.locator(".oldLegend").count(), 0);
  await p.selectOption("#overviewBatch", "2");
  await p.click(".dashPoint[data-task=差旅报销]");
  assert.equal(await p.inputValue("#reportSearch"), "差旅报销");
  assert.equal(await p.locator("#resultRows tbody tr").count(), 22);
  await home();
  await p.click(".dashKpi[data-a=issueBatch]");
  await p.waitForSelector("nav .on[data-v=issues]");
  await home();
  await p.fill("#omniInput", "Q97");
  await p.press("#omniInput", "Enter");
  assert.match(await p.innerText("dialog"), /Q97/);
  await p.waitForSelector("dialog[open]");
  await p.click("dialog[open] [data-a=close]");
  await home();
  await p.fill("#omniInput", "小狗");
  await p.locator("[data-a=dashAgent]").first().click();
  assert.equal(await p.locator(".foundAgent").count(), 1);
  await home();
  await p.click(".dashControl [data-a=config]");
  await p.waitForSelector("#cfg");
  await p.click("[data-a=close]");
  await p.click(".dashBanner button");
  await p.waitForSelector("nav .on[data-v=design]");
  assert.deepEqual(errors, []);
  console.log("总览、批次、逐题结果、搜索、创建入口通过");
} finally {
  await browser.close();
}
