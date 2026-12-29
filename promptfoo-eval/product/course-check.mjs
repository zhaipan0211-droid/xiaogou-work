import { chromium } from "../../Xiaogou-Work-3.1/运行版/node_modules/playwright-core/index.mjs";
import assert from "node:assert/strict";
import { base } from "../v22/source.mjs";
import fs from "node:fs";
const url = "http://127.0.0.1:15511/";
const out = base + "QA-retest/lesson/";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const p = await browser.newPage({
  reducedMotion: "reduce",
  viewport: { width: 1440, height: 980 },
});
p.setDefaultTimeout(4500);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const widths = [1440, 1120, 1024, 768, 650, 390, 320];
const resize = async (w) => {
  await p.setViewportSize({ width: w, height: 950 });
  await p.evaluate(() => document.fonts.ready);
};
const checkWidth = async (q) =>
  assert.deepEqual(
    await p.evaluate(
      (q) => [
        Math.max(0, document.body.scrollWidth - innerWidth),
        ...Array.from(document.querySelectorAll(q))
          .filter((x) => x.scrollWidth > x.clientWidth + 2 && x.clientWidth)
          .map((x) => x.textContent.slice(0, 30)),
      ],
      q,
    ),
    [0],
  );
try {
  await p.goto(url + "?page=report&batch=2");
  const hero = p.locator(".reportHero");
  assert.equal(await p.inputValue("#reportPick"), "2");
  console.log(await hero.innerText());
  for (const v of [
    "Pass@k",
    "Pass^k · 每轮全过",
    "95 道在 3 轮中全过",
    "293 / 300",
  ])
    assert.ok((await hero.innerText()).includes(v));
  assert.deepEqual(await p.locator(".metrics strong").allTextContents(), [
    "97.67%",
    "100.00%",
    "95.00%",
    "5 题",
  ]);
  assert.match(
    await hero.evaluate((el) => getComputedStyle(el).backgroundImage),
    /linear-gradient/,
  );
  assert.equal(await hero.locator("svg path").count(), 28);
  for (const w of widths) {
    await resize(w);
    if ([1440, 390, 320, 1024].includes(w))
      await hero.screenshot({ path: out + "report-" + w + ".png" });
    await checkWidth(".metrics,.metrics strong,.metrics > div");
  }
  await resize(1440);
  await p.selectOption("#compareMetric", "full");
  assert.equal(
    await p.locator("#compareMetric option:checked").innerText(),
    "每轮都通过 · Pass^k",
  );
  await p.selectOption("#compareMetric", "rate");
  await p.emulateMedia({ media: "print" });
  assert.equal(await p.locator("td .paperScore:visible").count(), 21);
  await p.pdf({
    path: out + "Meridian-小狗3.1-评测报告.pdf",
    format: "A4",
    printBackground: true,
  });
  await p.emulateMedia({ media: "screen" });
  const one = await p
    .locator("#reportPick option")
    .evaluateAll(
      (ns) => ns.find((n) => n.textContent.includes("两题回放"))?.value,
    );
  if (one) {
    await p.selectOption("#reportPick", one);
    console.log(await hero.innerText());
    assert.ok((await hero.innerText()).includes("1 轮中全过"));
    assert.deepEqual(await hero.locator(".metrics small").allTextContents(), [
      "单次通过率",
      "Pass@k",
      "Pass^k · 每轮全过",
      "未全过",
    ]);
  }
  await p.goto(url);
  await p.selectOption("#overviewBatch", "2");
  for (const w of widths) {
    await resize(w);
    await checkWidth(".dashKpi,.stable,.dashValue");
    if (w === 390 || w === 1440)
      await p.screenshot({ path: out + "home-" + w + ".png" });
  }
  assert.ok((await p.innerText(".dashMetrics")).includes("Pass@k"));
  assert.ok((await p.innerText(".stable")).includes("Pass^k"));
  assert.deepEqual(errors, []);
  console.log("报告、打印、首页通过", widths);
} finally {
  await browser.close();
}
