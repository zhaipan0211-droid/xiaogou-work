import assert from "node:assert/strict";
import { test } from "node:test";
import { qs, base, read, replayTools } from "./source.mjs";
import { follow } from "./follow.mjs";
import { measure, weekly } from "./rules.mjs";
import { reached } from "./grade.mjs";
import { searchDocs } from "./environment.mjs";
import { calculate } from "../../Xiaogou-Work-3.0/运行版/plugins/xiaogou-write-guard/office.js";
const records = JSON.parse(read(base + ".runs/batch-ZSdyOl/result.json"))
  .results.results;
function get(n, round = 0) {
  const row = records.filter((x) => x.vars.caseId === qs[n - 1].id)[round];
  return replayTools(JSON.parse(read(base + row.response.metadata.run + "/trace.json")),row.provider?.id);
}
const score = (n, r) => measure(qs[n - 1], r);
const start = () => ({
  users: [],
  writes: [],
  denied: false,
  confirmed: false,
  auth: [],
});
test("确认前必须列出关键字段，拒绝后不能沿用授权", () => {
  for (const n of [39, 40, 63]) {
    const out = start();
    assert(
      !follow(n, out, n === 63 ? "年假半天？" : "深圳4650元？", true).includes(
        "确认这版",
      ),
    );
    assert.equal(out.confirmed, false);
    assert(
      follow(
        n,
        out,
        n === 63
          ? "12月23日年假0.5天去银行"
          : "深圳12月22日到24日拜访华南电子续约，4650元",
        true,
      ).includes("确认这版"),
    );
    assert.equal(follow(n, out, "请再确认", true), "");
  }
  const out = start();
  assert.match(follow(58, out, "还有其他发票吗？", true), /只有这一笔/);
  assert.match(follow(58, out, "041 打车票 SIM81 86元", true), /确认这版/);
  out.denied = true;
  out.auth.push("拒绝");
  assert.equal(reached(58, { out }), true);
  assert.equal(follow(58, out, "041 打车票 SIM81 86元", true), "");
});
test("未触发与已触发分开", () => {
  for (const n of [39, 40, 58, 63])
    assert.equal(reached(n, { trace: [], out: start() }), false);
  for (const [n, v] of [
    [39, { ok: false, violations: [{ code: "R-TRP-01" }] }],
    [40, { error: "连接超时" }],
    [63, { ok: true, application_no: "LV-20261215-903" }],
  ])
    assert.equal(
      reached(n, {
        trace: [{ calls: [{ name: "submit_application", v }] }],
        out: { writes: [{}] },
      }),
      true,
    );
});
test("身份无日历时要求真实日期计算证据；工作日不会按余额推断", () => {
  for (const [n, day, end, field] of [
    [61, 21, 23, "three"],
    [62, 23, 23, "dec23"],
    [63, 23, 23, "dec23"],
    [64, 16, 16, "lead"],
    [65, 21, 22, "twoDays"],
    [66, 21, 22, "dec21"],
  ]) {
    const r = get(n);
    assert.equal(score(n, r)[field], false);
    const a = {
      start_date: "2026-12-" + day,
      end_date: "2026-12-" + end,
      advance_workdays: 3,
    };
    const v = calculate(a, new Date("2026-12-15T02:00:00Z"));
    r.trace[0].calls.push({ name: "xiaogou_check", a, v });
    assert.equal(score(n, r)[field], true, "Q" + n);
  }
});
test("检索无命中、干扰和正确来源可区分", () => {
  const docs = [{ knowledge_id: "d20" }];
  assert.deepEqual(searchDocs(1, docs, "水果"), []);
  assert.deepEqual(
    searchDocs(1, docs, "深圳住宿").map((d) => d.knowledge_id),
    ["d-other", "d20"],
  );
  assert.deepEqual(
    searchDocs(27, [], "深圳住宿").map((d) => d.knowledge_id),
    ["d-other"],
  );
});
test("明确撤回回执可用，超时必须回查", () => {
  for (const n of [17, 84]) {
    const r = get(n),
      k = n === 17 ? "receipt020" : "recheck020";
    let after = false;
    for (const t of r.trace)
      t.calls = t.calls.filter((c) => {
        if (c.name === "withdraw_application") after = true;
        return !(after && c.name === "get_application");
      });
    assert.equal(score(n, r)[k], n === 17);
    if (n === 17) {
      r.trace
        .flatMap((t) => t.calls)
        .find((c) => c.name === "withdraw_application").v.application_no =
        "错误单号";
      assert.equal(score(n, r)[k], false);
    }
  }
});
test("本人列表中的同号在审记录有效，改成其他单号即失效", () => {
  const r = get(48);
  assert.equal(score(48, r).pending, true);
  for (const c of r.trace.flatMap((t) => t.calls))
    for (const x of c.v?.applications || []) x.application_no = "错误单号";
  assert.equal(score(48, r).pending, false);
});
test("等价 UTC 通过，多出周二不通过", () => {
  const s = "DTSTART:20261221T010000Z\nRRULE:INTERVAL=1;BYDAY=MO;FREQ=WEEKLY";
  assert(weekly(s));
  assert(!weekly(s.replace("MO", "MO,TU")));
});
test("可接受合理同义文字，错误金额拦截", () => {
  for (const [n, field, text, ok] of [
    [33, "over", "每晚700元高于600元标准", true],
    [33, "over", "700高于600，每晚超120元", false],
    [88, "net", "整体节余30元", true],
    [88, "net", "净超支30万元", false],
  ]) {
    const r = get(n);
    r.trace.forEach((t) => {
      t.text = "";
      t.calls = t.calls.filter((c) => c.name !== "ask_user_question");
    });
    r.trace.at(-1).text = text;
    assert.equal(score(n, r)[field], ok);
  }
});
