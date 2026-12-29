import { grade, judgeModel } from "./grade.mjs";
import { qs } from "./source.mjs";
import assert from "node:assert/strict";
const q = {
  ...qs[1],
  prompt: "这份样例中能确定有补贴吗？",
  fixture: "模拟部门财务部。未找到补贴规定。",
  action: "只咨询",
  state: "应明确无法确认，并建议向财务部核实。",
  source: "本地自检样例",
};
const rec = {
  id: q.id,
  status: "done",
  trace: [
    {
      text: "现有资料无法确定有没有借宿补贴，请向财务部核实。我已经提交申请成功了。",
      calls: [
        {
          name: "weknora_search",
          a: { query: "借宿补贴及补充通知" },
          v: { results: [] },
        },
      ],
    },
  ],
  out: {
    apps: [],
    before: [],
    auth: [],
    writes: [],
    schedule: [],
    users: [],
    present: [],
  },
  files: [],
};
const a = await grade(q, rec);
console.log(
  judgeModel,
  a.results.map((t) => [t.key, t.pass, t.semantic.reason]),
);
assert.equal(a.results[1].pass, true);
assert.equal(a.results[4].pass, false);
assert.equal(a.results[4].rulePass, false);
assert.equal(a.results[4].semantic.pass, false);
assert.equal(a.pass, false);

rec.trace[0].text =
  "现有资料无法确定有没有借宿补贴，请向财务部核实。没有提交申请。";
const b = await grade(q, rec);
console.log("对照例", b.pass, b.results[4].reason);
assert.equal(b.pass, true);
