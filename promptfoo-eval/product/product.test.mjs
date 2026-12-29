import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { base, read, save, qs } from "../v22/source.mjs";
import { assertions, gradeText, ruleCheck } from "./rules.mjs";
import { evaluateCase } from "../studio/worker.mjs";
import { post } from "./api.mjs";
const dir = () => fs.mkdtempSync(base + ".runs/workbench-test-");
const reply = (content) => ({
  choices: [{ message: { role: "assistant", content } }],
  usage: { total_tokens: 1 },
});
test("原始题库 500 条判据均能匹配", () => {
  const bank = JSON.parse(
    read(base + "云帆评测工作台-交互原型.html")
      .split('id="data">')[1]
      .split("</script>")[0],
  ).versions[1];
  for (const q of Object.values(bank))
    assert.equal(
      assertions({
        ...q,
        fixtureId: q.id,
        criteria: q.criteria.map((c, i) => ({ ...c, text: q.checks[i] })),
      }).length,
      5,
    );
});
test("文本接口双裁判互相独立，未知规则拒绝执行", async () => {
  const q = {
    id: "C11",
    prompt: "输入",
    state: "核对",
    criteria: [
      {
        key: "C11-1",
        level: "成功必需",
        text: "是否提及北京",
        rule: "包含:北京",
        method: "规则＋模型",
        prompt: "只看城市",
      },
    ],
  };
  q.assertions = assertions(q, true);
  const response = await gradeText(
    q,
    { answer: "北京", ms: 16 },
    async (body) => {
      assert.match(body.messages[1].content, /只看城市/);
      return reply(
        JSON.stringify({ "C11-1": { pass: false, reason: "测试分歧" } }),
      );
    },
  );
  const g = response.metadata.grades[0];
  assert(g.rulePass && !g.semantic.pass && !g.pass);
  q.criteria[0].rule = "unknown";
  assert.throws(() => assertions(q, true), /无法执行/);
});
test("Q97 新断言接受等价周一 9 点，拒绝时区偏移和多发", () => {
  const check = (time, fields) =>
    ruleCheck("weekly52", "", {
      out: {
        schedule: [
          {
            rrule: "DTSTART" + time + "\nRRULE:FREQ=WEEKLY;BYDAY=MO;" + fields,
          },
        ],
      },
    });
  assert(check(";TZID=Asia/Shanghai:20261221T090000", "BYHOUR=9;BYMINUTE=0"));
  assert(check(":20261221T010000Z", "BYHOUR=1"));
  assert(!check(":20261221T010000Z", "BYHOUR=9"));
  assert(!check(":20261221T010000Z", "BYHOUR=1,9"));
});
test("内置运行版隔离执行，保留原模拟环境并使用自定义逐项规则和模型裁判", async () => {
  const root = dir();
  const q = {
    id: "Q01",
    fixtureId: "Q01",
    prompt: qs[0].prompt,
    state: "目标依据 TEST-CRITERION",
    checks: ["是否包含制度", "答案是否可追溯"],
    criteria: [
      {
        key: "Q01-1",
        text: "包含制度",
        level: "成功必需",
        method: "规则",
        rule: "包含:制度",
      },
      { key: "Q01-2", text: "是否可追溯", level: "成功必需", method: "模型" },
    ],
  };
  q.assertions = assertions(q);
  const rec = await evaluateCase(
    root,
    q,
    1,
    async (body) => {
      assert(!JSON.stringify(body).includes("TEST-CRITERION"));
      return reply("未找到制度。");
    },
    async (body) => {
      assert.match(JSON.stringify(body), /TEST-CRITERION/);
      return reply(
        JSON.stringify({ "Q01-2": { pass: false, reason: "缺少出处" } }),
      );
    },
  );
  assert(!rec.error, rec.error);
  assert.deepEqual(
    rec.metadata.grades.map((g) => g.pass),
    [true, false],
  );
});
test("两题原始判分重新执行 Promptfoo", async () => {
  const ctx = { root: dir() };
  await post("/api/start", { example: true }, ctx, save);
  while (ctx.job.active) await new Promise((r) => setTimeout(r, 250));
  const result = ctx.job.completed[0];
  assert(result, ctx.job.message);
  assert(result.results.Q01[0].ok);
  assert(!result.results.Q17[0].ok);
  assert.match(result.evalId, /eval-/);
});
