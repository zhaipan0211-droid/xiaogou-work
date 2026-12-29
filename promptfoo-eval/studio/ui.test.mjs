import { chromium } from "../../Xiaogou-Work-3.1/运行版/node_modules/playwright-core/index.mjs";
import { fork } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { base } from "../v22/source.mjs";
test("隔离工作台：报告、流程、题库、抽查、补题与移动端", async () => {
  const root = fs.mkdtempSync(base + ".runs/studio-ui-");
  console.log(root);
  const server = fork(base + "studio/server.mjs", [], {
    env: {
      ...process.env,
      STUDIO_PORT: "0",
      STUDIO_DATA: root,
      STUDIO_OFFLINE: "1",
    },
    silent: true,
  });
  let b;
  try {
    const url = await new Promise((resolve, reject) => {
      server.stdout.once("data", (d) =>
        resolve(String(d).trim().split(" ").at(-1)),
      );
      server.stderr.once("data", (d) => reject(Error(String(d))));
    });
    b = await chromium.launch({ channel: "chrome", headless: true });
    const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
    p.setDefaultTimeout(4500);
    const errors = [];
    p.on("pageerror", (e) => {
      console.error(e);
      errors.push(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text());
    });
    const act = (name, val) =>
      p
        .locator(
          '[data-act="' +
            name +
            '"]' +
            (val ? '[data-value="' + val + '"]' : ""),
        )
        .first()
        .click();
    const go = (v) => p.click('nav [data-value="' + v + '"]');
    const shot = async (name) =>
      p.screenshot({ path: path.join(root, name + ".png") });
    const fit = async () =>
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "页面溢出",
      );
    await p.goto(url);
    await p.waitForSelector(".matrix");
    assert.equal(await p.innerText(".big"), "97.67%");
    assert.equal(await p.locator(".matrix button").count(), 100);
    await shot("desktop");
    for (const width of [390, 320, 1040, 768, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      await fit();
      if (width === 390) await shot("mobile");
    }
    await p.locator(".matrix button").nth(16).click();
    await p.waitForSelector("dialog[open]");
    assert.match(await p.innerText("dialog"), /未等确认/);
    await act("close");
    await go("sample");
    await p.fill("[name=rate]", "20");
    await p.click("#rate button");
    await p.waitForSelector("text=已复核 0 / 20 题");
    await act("detail");
    await p.fill("[name=note]", "离线抽查测试");
    await p.click("#review .primary");
    await p.waitForSelector("text=已复核 1 / 20 题");
    await go("issues");
    await act("scope", "all");
    await p.waitForSelector("text=已归因 75 轮", { state: "attached" });
    await act("past");
    assert.match(await p.innerText("#estimate"), /全量 96 轮/);
    await go("report");
    const download = p.waitForEvent("download");
    await p.click('a[href^="/report"]');
    const saved = await download;
    assert.match(fs.readFileSync(await saved.path(), "utf8"), /同题稳定性变化/);
    await act("expandAll");
    await p.waitForSelector("#cases");
    assert.equal(await p.locator("#cases tr").count(), 20);
    await go("design");
    await act("example");
    await p.click("#design .primary");
    await p.waitForSelector("#doc");
    await p.waitForSelector("text=相同任务或模拟环境曾失败", {
      state: "attached",
    });
    await shot("design");
    await act("docLibrary");
    assert.equal(await p.locator("#cases tr").count(), 12);
    await act("edit");
    await p.selectOption("[name=status]", "启用");
    await p.click("#edit .primary");
    await p.waitForSelector("dialog", { state: "hidden" });
    await act("selected");
    await p.selectOption("[name=mode]", "both");
    assert.match(await p.innerText("#estimate"), /全量 3 轮/);
    await shot("run");
    await p.reload();
    await p.waitForSelector(".matrix");
    await go("sample");
    await p.waitForSelector("text=已复核 1 / 20 题");
    await p.setViewportSize({ width: 360, height: 790 });
    for (const route of [
      "bank",
      "design",
      "issues",
      "sample",
      "start",
      "history",
      "report",
    ]) {
      await go(route);
      await fit();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b?.close();
    server.kill();
  }
});
