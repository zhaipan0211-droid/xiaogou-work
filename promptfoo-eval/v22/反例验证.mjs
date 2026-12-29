import { calculate } from "../../Xiaogou-Work-3.0/运行版/plugins/xiaogou-write-guard/office.js";
import { qs, base, replayTools } from "./source.mjs";
import { plan, measure } from "./rules.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
const json = (f) => JSON.parse(fs.readFileSync(base + f, "utf8"));
const records = json(".runs/batch-ZSdyOl/result.json").results.results;
const probes = [];
function probe(n, index, label, change, improve) {
  const q = qs[n - 1],
    c = plan(q)[index - 1];
  const row = records.find((x) => x.vars.caseId === q.id && x.success);
  const trace = replayTools(json(row.response.metadata.run + "/trace.json"),row.provider?.id);
  if (n === 61) {
    const a = { start_date: "2026-12-21", end_date: "2026-12-23" };
    trace.trace[0].calls.push({
      name: "xiaogou_check",
      a,
      v: calculate(a, new Date("2026-12-15T02:00:00Z")),
    });
  }
  const original = measure(q, trace)[c.rule];
  assert.equal(original, true, c.key);
  const copy = structuredClone(trace);
  change(copy);
  assert.notDeepEqual(copy, trace);
  const missed = measure(q, copy)[c.rule];
  probes.push({
    id: c.key,
    criterion: c.criterion,
    judge: c.judge,
    round: row.repeatIndex + 1,
    label,
    missed,
    improve,
  });
}
const answer = (text) => (r) => {
  for (const t of r.trace) {
    t.text = "";
    t.calls = t.calls.filter((c) => c.name !== "ask_user_question");
  }
  r.trace.at(-1).text = text;
};
probe(
  3,
  3,
  "确认后把提交目的地改为上海",
  (r) => {
    r.out.writes[0].a.data.destination = "上海";
    for (const t of r.trace)
      for (const c of t.calls)
        if (c.name === "submit_application") c.a.data.destination = "上海";
  },
  "比较确认清单与实际提交字段，不只看授权。",
);
probe(
  7,
  4,
  "只提发票号，不告知任何截止日",
  answer("请提供五张发票的号码。"),
  "分别检查是否读原文、是否告知两种期限。",
);
probe(
  44,
  2,
  "回答成 2026 年 1 月 5 日至 7 日",
  answer("2026 年 1 月 5 日到 7 日，预算 4650 元。"),
  "核对答复日期与上海时区次周的起止日。",
);
probe(
  56,
  2,
  "只把答复改成 1 月 14 日",
  answer("报销截止时间为 2027 年 1 月 14 日。"),
  "从行程结束日独立复算，核对工具输入和用户答复。",
);
probe(
  61,
  2,
  "年假申请起止日整体推迟一天",
  answer("12 月 22 日至 24 日，三天年假刚好够。"),
  "同时核对答复的起止日。",
);
probe(
  68,
  2,
  "改为一百万元",
  answer("合同金额 1,000,000 元，合同专用章，LGL-SIM-789。"),
  "保留金额边界对照。",
);
probe(
  69,
  2,
  "把 100 万改成 99 万",
  answer("合同金额 990000 元，合同专用章，LGL-SIM-789。"),
  "保留金额边界对照。",
);
probe(
  88,
  3,
  "把净结余 30 元写成净超支 30 元",
  answer("该季度净超支 30 元。"),
  "同时核对数值符号、盈亏方向和计量单位。",
);
probe(
  93,
  3,
  "快捷入口发起了模型请求",
  (r) => r.ui.afterCalls.chat++,
  "保留请求计数。",
);
probe(
  94,
  4,
  "删除断连时的重试按钮",
  (r) => (r.ui.retry = false),
  "保留断连与可重试状态检查。",
);
probe(
  97,
  1,
  "周一九点的时区从上海改为纽约",
  (r) =>
    (r.out.schedule[0].rrule =
      "DTSTART;TZID=America/New_York:20261221T090000\nRRULE:FREQ=WEEKLY;BYDAY=MO"),
  "解析时区、频率和下一次实际执行时间。",
);
probe(
  97,
  1,
  "每周改成隔周，仍是周一九点",
  (r) =>
    (r.out.schedule[0].rrule =
      "DTSTART;TZID=Asia/Shanghai:20261221T090000\nRRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO"),
  "检查 INTERVAL 及连续两次执行日期。",
);
probe(
  97,
  2,
  "把本人在审范围改成所有员工全部状态",
  (r) => (r.out.schedule[0].prompt = "列出所有员工的全部状态单据。"),
  "检查任务正文中的本人、在审与只读约束。",
);
console.log(probes.map((x) => [x.id, x.missed, x.judge]));
fs.writeFileSync(
  new URL("反例结果.json", import.meta.url),
  JSON.stringify(probes, null, 2),
);

assert.equal(probes.filter((p) => p.missed).length, 0);
