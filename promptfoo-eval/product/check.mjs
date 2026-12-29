import { chromium } from "../../Xiaogou-Work-3.1/运行版/node_modules/playwright-core/index.mjs";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import fs from "node:fs";
import { base } from "../v22/source.mjs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
page.on("pageerror", (e) => {
  console.log(e.message);
  errors.push(e.message);
});
page.on("console", (m) => {
  if (m.type() === "error") console.log(m.text().slice(0, 200));
});
page.setDefaultTimeout(6000);
const click = (a) =>
  page
    .locator('[data-a="' + a + '"]')
    .first()
    .click();
let child;
try {
  const url = "http://127.0.0.1:15511/";
  await page.goto(url);
  await page.waitForSelector("[data-a=help]");
  await click("help");
  assert.match(await page.title(),/^Meridian/)
  assert.equal(await page.innerText(".brand"),"Meridian")
  console.log("首页正常");
  await click("experience");
  assert.match(await page.innerText("dialog"), /历史输出/);
  for (const [id,selector] of [["design","[data-v=design].on"],["report",".comparePanel"]]){
   await page.goto(url+"?page="+id)
   await page.waitForSelector(selector,{state:"attached"})
   assert.equal(await page.innerText(".brand"),"Meridian")
  }
  console.log("Meridian 直达页面正常")
  if (!process.argv.includes("--home")) {
    const root = fs.mkdtempSync(base + ".runs/workbench-ui-");
    console.log(root);
    child = fork(base + "product/server.mjs", {
      env: {
        ...process.env,
        YF_PRODUCT_DATA: root,
        YF_PRODUCT_PORT: 15518,
        STUDIO_OFFLINE: "1",
      },
    });
    await new Promise((r) =>
      child.stdout ? child.stdout.once("data", r) : setTimeout(r, 900),
    );
    await page.goto("http://127.0.0.1:15518/");
    await page.screenshot({path:base+"prototype/验收/品牌首页.png"})
    await click("experience");
    await click("example");
    await page.waitForSelector("#console [data-a=showReport]", {
      timeout: 18000,
    });
    assert.equal(await page.locator(".event").count(), 2);
    await page.locator(".event.error").first().click();
    await page.locator("[data-a=judgeVote]").first().click();
    await click("close");
    await click("showReport");
    assert.match(await page.innerText("main"), /50.00%/);
    await page.reload();
    await page.click("nav [data-v=run]");
    assert.equal(await page.locator(".event").count(), 2);
    await click("config");
    assert.equal(await page.locator("#consent").count(), 1);
    console.log("回放、复评、报告和重载成功");
    await click("close");
    await page.click("nav [data-v=agents]");
    await click("newAgent");
    await page.fill("[name=name]", "接口验收");
    await page.fill("[name=owner]", "本机测试");
    await page.selectOption("[name=kind]", "HTTP JSON");
    await click("agentNext");
    await page.fill("[name=url]", "https://agent.invalid/test");
    await click("agentNext");
    await click("agentNext");
    await page.click("nav [data-v=bank]");
    await page.locator("[data-a=bankDetail][data-v=Q01]").first().click();
    await click("revise");
    for (let i = 0; i < 4; i++)
      await page.locator("[data-a=removeCriterion]").last().click();
    await page.fill(".criterionText", "是否包含深圳");
    await page.fill(".ruleCode", "包含:深圳");
    await page.fill("[name=reason]", "离线测试接口判定");
    await click("previewRevision");
    await click("sync");
    await page.check("[data-id=Q01]");
    await click("bankRun");
    let requests = 0;
    await page.route("https://agent.invalid/test", async (route) => {
      const req = route.request();
      const headers = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization,content-type",
        "Access-Control-Allow-Methods": "POST,OPTIONS",
      };
      if (req.method() === "OPTIONS")
        return route.fulfill({ status: 204, headers });
      requests++;
      assert.match(req.postDataJSON().query, /深圳/);
      return route.fulfill({
        headers,
        status: 200,
        json: { data: { answer: requests < 3 ? "深圳" : "未说明" } },
      });
    });
    await page.fill("input[data-secret]", "fake-workbench-secret");
    await page.fill("[name=changes]", "验证试跑和全量");
    await page.fill("[name=k]", "2");
    await page.check("#consent");
    await click("start");
    await page.waitForSelector("#console [data-a=showReport]", {
      timeout: 22000,
    });
    assert.equal(requests, 3);
    assert.equal(await page.locator(".event.error").count(), 1);
    await page.locator(".event.error").first().click();
    assert.equal(await page.locator(".voteBar").count(), 0);
    await click("close");
    await click("showReport");
    assert.match(await page.innerText("main"), /50.00%/);
    assert.equal(
      fs
        .readFileSync(root + "/workspace.json", "utf8")
        .includes("fake-workbench-secret"),
      false,
    );
    assert.equal(
      fs.readdirSync(root).filter((n) => n.startsWith("run-")).length,
      3,
    );
    console.log("自定义 Agent 试跑、全量、k=2、纯规则复测通过");
    await page.click("nav [data-v=bank]");
    await click("manualCase");
    for (const [name, val] of Object.entries({
      title: "手工题",
      prompt: "你是谁",
      state: "正常应答",
      scene: "问答",
    }))
      await page.fill("#manualCase [name=" + name + "]", val);
    await click("suggestRules");
    assert((await page.locator(".criterionEdit").count()) >= 2);
    assert.equal(await page.locator(".ruleCode").first().inputValue(), "非空");
    await click("manualSave");
    await page.locator('input[data-set="0"][value="1"]').check();
    await click("publish");
    await click("confirmPublish");
    assert.equal(await page.inputValue("#ver"), "v2.4");
    console.log("手工新增、单项归属和版本更新通过");
    const shot = async (name) =>
      page.screenshot({ path: base + "prototype/验收/" + name + ".png" });
    assert.equal(await page.innerText(".brand"), "Meridian");
    await page.click("nav [data-v=design]");
    await click("fillNeed");
    await shot("需求生成");
    await click("generateNeed");
    assert.equal(await page.locator("dialog[open]").count(), 0);
    await click("easyFlow");
    assert.equal(await page.locator(".mapTask").count(), 3);
    await shot("建议流程");
    await click("easyCases");
    assert((await page.locator(".easyRow").count()) >= 6);
    await shot("用例建议");
    await click("inlineRule");
    await page
      .locator(".criterionText")
      .first()
      .fill("是否回答了本人的退款进度？");
    await click("saveInline");
    await page.selectOption('[data-proposal="0"]', "黄金集");
    await click("easyPublish");
    await page.waitForSelector("[data-a=trialNew]");
    await page.click("nav [data-v=bank]");
    assert.equal(await page.inputValue("#ver"), "v2.5");
    await page.click("nav [data-v=report]");
    await page.selectOption("#reportPick", "2");
    await page
      .locator(".comparePanel")
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot("版本比较");
    assert((await page.locator(".versionRow").count()) >= 3);
    await page.selectOption("#compareMetric", "full");
    await page.selectOption("#compareBase", "1");
    await page.locator('[data-compare="0"]').uncheck();
    assert.match(await page.innerText(".versionBars"), /百分点/);
    for (const width of [390, 768, 1280]) {
      await page.setViewportSize({ width, height: 880 });
      for (const v of ["bank", "report", "design"]) {
        await page.click('nav [data-v="' + v + '"]');
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          v + " " + width,
        );
      }
    }
    console.log("需求生成、流程确认、判据编辑、入库和多版本对比通过");
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.log((await page.innerText("body")).slice(-500));
  throw e;
} finally {
  child?.kill();
  await browser.close();
}
