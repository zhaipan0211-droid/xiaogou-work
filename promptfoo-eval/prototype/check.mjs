import { chromium } from "../../Xiaogou-Work-3.1/运行版/node_modules/playwright-core/index.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const shots = new URL("./验收/", import.meta.url);
fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 960 },
  reducedMotion: "reduce",
});
page.setDefaultTimeout(2400);
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.log(e.message);
});
page.on("console", (m) => {
  if (m.type() === "error") console.log(m.text());
});
const l = (a, v) =>
  page
    .locator(
      '[data-a="' + a + '"]' + (v === undefined ? "" : '[data-v="' + v + '"]'),
    )
    .first();
const click = async (a, v) => l(a, v).click();
const nav = async (v) => {
 if (v === "history" && !(await page.locator(".runTabs").count())) await nav("run");
 await page.click((v === "history" ? ".runTabs" : "nav") + ' [data-v="' + v + '"]');
};
const shot = async (name) =>
  page.screenshot({
    path: new URL(name + ".png", shots).pathname
      .replaceAll("%20", " ")
      .split("/")
      .map((x) => decodeURIComponent(x))
      .join("/"),
  });
const fit = async (label) =>
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    label,
  );
try {
  await page.goto(
    new URL("../小狗评测工作台-交互原型.html", import.meta.url).href,
  );
  await shot("首页");
  await click("disagree");
  assert.equal(await page.locator("dialog tr").count(), 6);
  await click("close");
  await nav("run");
  await page.click('[data-v="2|Q17|0"].event');
  await page.click('[data-v="2|Q17|0|2|down"]');
  await click("voteNote");
  await page.fill("[name=why]", "测试复核意见");
  await click("saveNote");
  assert.match(await page.innerText("dialog"), /测试复核意见/);
  await page.locator(".judge").scrollIntoViewIfNeeded();
  assert.equal(await page.locator(".judgeItem").count(), 5);
  await shot("裁判复评");
  await click("close");
  await page.reload();
  await nav("review");
  assert.match(await page.innerText(".voteSummary"), /异议 1 项/);
  await page.click(".voteSummary [data-a=evidence]");
  await page.click('[data-v="2|Q17|0|2|up"]');
  await click("cancelVote");
  await click("close");
  assert.match(await page.innerText(".voteSummary"), /赞同 0 项.*异议 0 项/);
  await nav("run");
  await page.click('[data-v="2|Q01|0"].event');
  assert.equal(await page.locator("#grade0 .voteBar").count(), 0);
  assert.equal(await page.locator("#grade1 .channel").count(), 2);
  await click("judgeFilter", "llm");
  assert.equal(await page.locator(".judge .rule:visible").count(), 0);
  await click("judgeFilter", "rule");
  assert.equal(await page.locator(".judge .voteBar:visible").count(), 0);
  await click("judgeFilter", "all");
  await page
    .locator(".judge")
    .evaluate(
      (el) =>
        (el.closest("dialog").scrollTop += el.getBoundingClientRect().top - 84),
    );
  await shot("分项判分");
  await click("close");
  await page.click('[data-v="2|Q93|0"].event');
  assert.equal(await page.locator(".voteBar").count(), 0);
  await click("close");
  await nav("agents");
  const sent = [];
  await page.route("https://agent.invalid/**", async (route) => {
    const req = route.request();
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization,content-type",
      "Access-Control-Allow-Methods": "POST,OPTIONS",
    };
    if (req.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    sent.push(req.postDataJSON());
    await route.fulfill({
      status: 200,
      headers,
      json: {
        choices: [{ message: { content: "连接正常" } }],
        data: { answer: "调用成功" },
        answer: "连接成功",
      },
    });
  });
  for (const [n, kind] of ["OpenAI 兼容", "HTTP JSON", "Dify 对话"].entries()) {
    await click("newAgent");
    await page.fill("[name=name]", ["采购助手", "审批机器人", "制度问答"][n]);
    await page.fill("[name=owner]", "测试团队");
    await page.selectOption("[name=kind]", kind);
    await click("agentNext");
    await page.fill("[name=url]", "https://agent.invalid/" + n);
    if (n === 0) await page.fill("[name=model]", "chat-test");
    await click("agentNext");
    await click("agentNext");
  }
  for (const cb of await page.locator("[data-agent]").all())
    if (!(await cb.getAttribute("value")).startsWith("yf")) await cb.check();
  await shot("Agent管理");
  await click("probe", "");
  for (const cb of await page.locator("[type=password]").all())
    await cb.fill("dummy-local-credential");
  await page.check("[name=confirm]");
  await click("sendProbe");
  await page.waitForSelector('dialog:has-text("接口试跑结果")');
  assert.equal(sent.length, 3);
  assert(
    !JSON.stringify(
      await page.evaluate(() => Object.values(localStorage)),
    ).includes("dummy-local-credential"),
  );
  assert.match(await page.innerText("dialog"), /调用成功/);
  assert.match(await page.innerText("dialog"), /连接正常/);
  assert.match(await page.innerText("dialog"), /连接成功/);
  await click("close");
  await nav("bank");
  for (const id of ["Q01", "Q02"]) await page.check('[data-id="' + id + '"]');
  await click("probeBank");
  await click("probeNext");
  assert.equal(sent.length, 3);
  const texts = await page.locator(".probeScroll p").allTextContents();
  for (const cb of await page.locator("[type=password]").all())
    await cb.fill("dummy-local-credential");
  await page.check("[name=confirm]");
  await click("sendProbe");
  await page.waitForSelector('dialog:has-text("接口试跑结果")');
  assert.equal(sent.length, 9);
  for (const [idx, body] of sent.slice(3).entries()) {
    const input = texts[Math.floor(idx / 3)].slice(4);
    assert(JSON.stringify(body).includes(JSON.stringify(input)));
    assert(!("checks" in body || "state" in body));
  }
  assert.equal(await page.locator(".answers article").count(), 6);
  await shot("接口对比");
  await click("close");
  await nav("agents");
  await click("config");
  await page.selectOption("[name=mode]", "trial");
  await click("start");
  await page.waitForTimeout(4600);
  await nav("history");
  assert.equal(await page.locator("tbody tr").count(), 6);
  await nav("bank");
  await page.check('[data-id="Q01"]');
  await click("bankRun");
  await page.selectOption("[name=mode]", "full");
  await page.fill("[name=k]", "5");
  await click("start");
  await page.waitForSelector(".event");
  await click("pause");
  await page.locator(".event").first().click();
  assert.equal(await page.locator("dialog [data-a=evidence]").count(), 1);
  await page
    .locator('dialog [data-a=judgeVote][data-v$="|up"]')
    .first()
    .click();
  assert.equal(await page.locator("dialog .goodVote").count(), 1);
  await click("cancelVote");
  await click("revise");
  assert.match(await page.innerText("dialog"), /修改评测标准/);
  await click("close");
  await click("stop");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await nav("design");
  await click("advanced");
  await shot("场景确认");
  await page.setViewportSize({ width: 390, height: 860 });
  await shot("手机场景");
  await page.setViewportSize({ width: 1440, height: 960 });
  await click("nav", "report");
  await shot("报告中心");
  await nav("run");
  await shot("执行评测");
  await nav("bank");
  await shot("评测集库");
  await nav("design");
  assert(await l("advance").isDisabled());
  await click("choose", "0:yes");
  await click("choose", "1:yes");
  assert(await l("advance").isDisabled());
  await click("choose", "2:yes");
  await click("advance");
  assert(await l("advance").isDisabled());
  await click("node", "0:0");
  await page.check('[data-bind="Q29"]');
  await click("bind");
  assert.equal(await page.locator(".mapTask").count(), 9);
  assert.equal(await page.locator(".mapTask.hasCases").count(), 1);
  assert.equal(await page.locator(".mapBranch").count(), 9);
  await click("node", "1:0:exception");
  await page.check('[data-bind="Q57"]');
  await click("bind");
  assert.equal(await page.locator(".mapBranch.covered").count(), 1);
  await page.locator(".businessGraph").scrollIntoViewIfNeeded();
  await shot("全流程图");
  await click("mapExpand");
  await click("mapZoom", "1");
  await click("mapExpand");
  await click("node", "0:0");
  await click("nodeEdit");
  assert.equal(await page.inputValue("[name=condition]"), "发现同程单");
  await click("saveDesign");
  await shot("流程");
  await click("approveFlow");
  assert(await l("advance").isDisabled());
  await click("approveFlow");
  await click("approveFlow");
  await click("advance");
  assert.equal(await page.locator(".caseInfo .criterion").count(), 2);
  await click("draftEdit");
  await click("addCriterion", "规则");
  await page.locator(".criterionText").last().fill("未授权时没有写入请求");
  await page.locator(".ruleCode").last().fill("write_count == 0");
  await click("saveDesign");
  assert.equal(await page.locator(".caseInfo .criterion").count(), 3);
  await click("pickCase", "keep");
  await click("pickCase", "drop");
  await click("pickCase", "keep");
  assert.equal(await page.locator(".mapTask.hasCases").count(), 2);
  await shot("用例");
  await click("keepPending");
  await click("advance");
  await click("publish");
  assert(!(await page.locator("dialog").isVisible()));
  await click("batchSet", "1");
  await page.locator('input[data-set="0"][value="2"]').check();
  assert.equal(await page.locator('input[data-set="0"]:checked').count(), 1);
  await shot("入集确认");
  await click("publish");
  await click("confirmPublish");
  assert.equal(await page.inputValue("#ver"), "v2.3");
  await click("pool", "错题集");
  assert.equal(await page.locator("#bankRows tbody tr").count(), 1);
  await nav("bank");
  await page.fill("#query", "Q97");
  await click("assign", "Q97");
  await page.locator('input[data-set="0"][value="1"]').check();
  await click("publish");
  await click("confirmPublish");
  await nav("report");
  await click("evidence", "2|Q97|1");
  await page.click("dialog [data-a=revise]");
  assert.equal(await page.locator(".criterionEdit").count(), 5);
  await page
    .locator(".ruleHead")
    .evaluate(
      (el) =>
        (el.closest("dialog").scrollTop += el.getBoundingClientRect().top - 88),
    );
  await shot("逐条配置");
  await click("addCriterion", "模型");
  await page.locator(".criterionText").last().fill("是否说明时区？");
  await page.locator(".method").last().selectOption("规则＋模型");
  await page.locator(".ruleCode").last().fill("timezone");
  await click("equivalent");
  await click("previewRevision");
  await click("reviseBack");
  assert.equal(await page.locator(".criterionEdit").count(), 6);
  assert.equal(await page.locator(".ruleCode").last().inputValue(), "timezone");
  await page.locator("[data-a=removeCriterion]").last().click();
  await click("previewRevision");
  await shot("标准同步");
  await click("sync");
  assert.equal(await page.inputValue("#ver"), "v2.5");
  assert.match(await page.innerText("#bankRows"), /历史错题/);
  assert.match(await page.innerText("#bankRows"), /必过集/);
  await click("bankDetail", "Q97");
  assert.match(await page.innerText("dialog"), /52 次/);
  await click("close");
  await page.reload();
  await nav("report");
  await click("evidence", "2|Q97|1");
  assert.match(await page.innerText("dialog"), /原判/);
  await click("close");
  await nav("review");
  await page.fill("#rate", "20");
  await click("rate");
  assert.equal(await page.locator("tbody tr").count(), 20);
  await click("evidence");
  await page.selectOption("#verdict", "判分有误");
  await click("reviewSave");
  await nav("issues");
  await page.selectOption("#issuesPick", "all");
  assert.match(await page.innerText("main"), /75 次失败，9 类原因/);
  await click("allDerive");
  await nav("bank");
  await click("inbox");
  await click("close");
  await nav("run");
  await page.selectOption("#logFilter", "fail");
  assert.equal(await page.locator(".event").count(), 7);
  await click("consoleTab", "matrix");
  await click("consoleTab", "log");
  await click("config");
  await page.selectOption("[name=range]", "错题集");
  await page.selectOption("[name=smokeOutcome]", "bad");
  await click("start");
  await page.waitForTimeout(1000);
  assert.match(await page.innerText("main"), /失败 1/);
  await nav("history");
  assert.equal(await page.locator("tbody tr").count(), 4);
  await nav("run");
  await click("config");
  await page.selectOption("[name=range]", "错题集");
  await page.fill("[name=k]", "2");
  await click("start");
  await page.waitForTimeout(2800);
  await nav("history");
  assert.match(await page.innerText("main"), /模拟.*全量/);
  await click("showReport");
  await nav("design");
  await click("new");
  await page.fill("[name=title]", "新流程");
  await page.fill("[name=text]", "# 单据核验\n查询状态，提前提醒。");
  await click("saveDesign");
  assert.equal(await page.locator(".choice").count(), 1);
  for (const width of [390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 870 });
    for (const v of [
      "home",
      "agents",
      "design",
      "run",
      "bank",
      "history",
      "review",
      "report",
      "issues",
    ]) {
      await nav(v);
      await fit(width + " " + v);
    }
  }
  assert.deepEqual(errors, []);
  console.log("完整交互验收通过");
} catch (e) {
  console.error(e);
  console.log((await page.innerText("body")).slice(0, 410));
  await shot("error");
  process.exitCode = 1;
} finally {
  await browser.close();
}
