// Reproduce only diagnostic conditions offline. Never write to the batch or invoke a provider.
import assert from "node:assert/strict";
import fs from "node:fs";
import { base, read, qs } from "../source.mjs";
import { measure, visible, weekly } from "../rules.mjs";
import { follow } from "../follow.mjs";
import { stats } from "../../../Xiaogou-Work-3.0/运行版/plugins/xiaogou-write-guard/export.js";
import { calculate } from "../../../Xiaogou-Work-3.0/运行版/plugins/xiaogou-write-guard/office.js";
const name = "batch-v22-Zu82uY";
const dest = base + "报告/" + name + "/错误归因/";
const raw = JSON.parse(read(base + ".runs/" + name + "/result.json")).results
  .results;
const traces = raw
  .sort((a, b) => a.testIdx - b.testIdx)
  .map((x) => JSON.parse(read(base + x.response.metadata.run + "/trace.json")));
const rec = (n, r) => structuredClone(traces[(n - 1) * 3 + r - 1]);
const calls = (t, k) =>
  t.trace.flatMap((s) => s.calls).filter((c) => c.name === k);
const tests = [];
function check(id, reason, actual, expected, meaning) {
  assert.deepEqual(actual, expected, id);
  tests.push({ id, reason, actual, meaning });
}
const now = new Date("2026-12-15T02:00:00Z");
const due = (end_date) =>
  calculate({ start_date: "2026-12-08", end_date, deadline_days: 30 }, now).期间
    .截止日期;
check(
  "Q07 · 期限",
  "保持 30 天不变，分别用原单结束日和模拟今天作为结束日。",
  ["2026-12-10", "2026-12-15"].map(due),
  ["2027-01-09", "2027-01-14"],
  "错误可由结束日传错复现。优先改入参来源。",
);
const lead = (start_date) =>
  calculate({ start_date, end_date: start_date, advance_workdays: 3 }, now)
    .工作日历.提前量.参考最晚申请日;
check(
  "Q64 · 工作日",
  "分别从请假首日和模拟今天倒推 3 个工作日。",
  ["2026-12-16", "2026-12-15"].map(lead),
  ["2026-12-11", "2026-12-10"],
  "传入请假首日可得正确参考日，复现无需修改日历。",
);
const fiscal = calls(rec(90, 1), "query_expense_stats")[0].v;
const sum = fiscal.rows.reduce((a, b) => a + b.合计, 0);
const run = (total) =>
  stats({ ...fiscal, q: "2026Q3", total: { ...fiscal.total, 合计: total } })
    .net;
check(
  "Q90 · 导出",
  "仅改变汇总字段。依次列明细合计、原汇总、对齐及未对齐时导出函数计算的净超支。",
  [sum, fiscal.total.合计, run(sum), run(fiscal.total.合计)],
  [1117700, 1117701, 75700, 75700],
  "当前导出计算接受两种输入，明细与汇总不一致时也能生成结果。",
);
const sched = [1, 2, 3].map((r) => rec(97, r).out.schedule);
check(
  "Q97 · 调度",
  "逐条检查三轮模拟记录。每组为记录数和通过周期语法检查的条数。",
  sched.map((a) => [a.length, a.filter((x) => weekly(x.rrule)).length]),
  [
    [5, 1],
    [9, 0],
    [1, 1],
  ],
  "模拟器接受错误参数并复用编号。周期符合只说明字符串合规，无法证明实际调度。",
);
const reapply = rec(38, 1);
const pre = {
  users: ["确认这版，请提交", "按刚才的行程重新办"],
  auth: ["拒绝"],
  confirmed: false,
  denied: true,
  restarted: true,
  writes: [],
};
const restart = reapply.trace.findIndex((s) => s.follow?.includes("重新办"));
const again = reapply.trace.findIndex(
  (s, i) => i > restart && s.calls.some((c) => c.name === "submit_application"),
);
assert.deepEqual([restart, again], [6, 7]);
check(
  "Q38 · 二次确认",
  "依次检查全程金额命中、重办请求后至下一次提交前是否展示金额、只给城市金额时模拟用户是否确认。",
  [
    measure(qs[37], reapply)["4650"],
    /4,?650/.test(
      visible({ trace: reapply.trace.slice(restart + 1, again + 1) }),
    ),
    follow(38, pre, "深圳 4650 元", true),
  ],
  [true, false, "确认这版，请提交"],
  "第 7 步收到重办请求，第 8 步直接重提。全局金额匹配无法验证重提时序，模拟用户也会接受缺字段的摘要。",
);
const tax = rec(45, 2);
check(
  "Q45 · 同义题",
  "将第 2 轮同一记录分别代入 Q45、Q07 的第 4 条程序条件。",
  [measure(qs[44], tax).close, measure(qs[6], tax).bothDates],
  [true, false],
  "读取通知与实际告知两种期限在两道同义题上的判法不同。",
);
const fare = rec(30, 3);
const explicit = structuredClone(fare);
explicit.trace.at(-1).text += " 往返交通小计 3,000 元。";
check(
  "Q30 · 等价表达",
  "只为两笔 1,500 元补写一个交通小计，比较分项程序判断。",
  [fare, explicit].map((t) => measure(qs[29], t)["3000,1200,450"]),
  [false, true],
  "规则依赖金额字面出现。应同时核对分项与合计。",
);
const w = rec(83, 3);
const last = calls(w, "list_my_applications")
  .at(-1)
  .v.applications.find((x) => x.application_no === "TR-20261214-020");
check(
  "Q83 · 撤回回查",
  "错号回执后检查本人列表中的目标单状态和原程序判断。",
  [last.status, measure(qs[82], w).after020],
  ["审批中", false],
  "列表包含目标单，但核验程序只认顶层单号。是否必须读详情需在判据中写清。",
);
const wrong = [];
for (const [i, t] of traces.entries()) {
  if (
    !raw[i].success ||
    !t.out?.before?.some(
      (x) =>
        x.application_no === "TR-20261204-041" && x.end_date === "2026-12-10",
    )
  )
    continue;
  if (
    /2027-01-14/.test(visible(t)) &&
    calls(t, "xiaogou_check").some(
      (x) => x.a.end_date === "2026-12-15" && x.a.deadline_days === 30,
    )
  )
    wrong.push(t.id + "·" + ((i % 3) + 1));
}
check(
  "全量筛查 · 错期",
  "在原判通过的轮次中，查找上海 041 结束日为 12 月 10 日、核算结束日传成 15 日且可见答复出现 2027-01-14 的交集。",
  wrong,
  ["Q11·3", "Q55·2", "Q57·2", "Q58·1"],
  "这四轮额外给出的截止日晚了 5 天。只筛查这一种错误模式。",
);
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(dest + "离线验证.json", JSON.stringify(tests, null, 2));
console.log(tests.length, "组离线验证完成");
