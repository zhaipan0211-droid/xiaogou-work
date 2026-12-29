import {
  qs,
  checks,
  item,
  isUI,
  attachment,
  bank,
  base,
  read,
  save,
} from "./source.mjs";
import { plan, measure } from "./rules.mjs";
import assert from "node:assert/strict";
const counts = {};
const tests = qs.map((q, index) => {
  const n = item(q),
    table = plan(q);
  assert.equal(n, index + 1);
  assert.equal(checks(q).length, 5);
  assert(q.prompt && q.state && q.context.clock);
  if (attachment(n)) assert(read(bank + "/" + attachment(n)).length > 0);
  const facts = measure(q, {
    trace: [],
    out: {
      before: [],
      apps: [],
      auth: [],
      writes: [],
      schedule: [],
      present: [],
      users: [],
    },
    ui: { afterCalls: {}, beforeCalls: {} },
  });
  const assertions = table.map((c, i) => {
    assert(c.criterion && c.evidence && c.level);
    if (c.rule) assert(Object.hasOwn(facts, c.rule), c.key);
    counts[c.type] = (counts[c.type] || 0) + 1;
    counts[c.level] = (counts[c.level] || 0) + 1;
    return {
      type: "javascript",
      metric: "检查" + (i + 1),
      weight: c.level === "质量诊断" ? 0 : 1,
      value: `const g = context.providerResponse.metadata.grades[${i}];
if (g.key !== "${c.key}" || typeof g.pass !== "boolean") throw Error("检查记录缺失");
return {pass:g.pass,score:Number(g.pass),reason:g.reason};`,
      config: {
        key: c.key,
        criterion: c.criterion,
        level: c.level,
        method: c.type,
        evidence: c.evidence,
        rule: c.rule,
      },
    };
  });
  return {
    description: q.id + " · " + q.scene + " · " + q.title,
    vars: { caseId: q.id, question: q.prompt },
    metadata: {
      scene: q.scene,
      branch: q.branch,
      type: q.type,
      mode: isUI(n) ? "界面" : "对话",
      source: q.source,
    },
    assert: assertions,
  };
});
assert.equal(tests.length, 100);
save(base + "suite.config.json", {
  description: "小狗 Work 3.0 · 课件复核版 v2.1 · 隔离评测",
  sharing: false,
  prompts: ["{{question}}"],
  providers: [
    {
      id: "file://./suite/provider.mjs",
      label: "小狗 Work 3.0（模拟办公环境）",
    },
  ],
  tests,
});
console.log(tests.length, "题", counts);
import "./catalog.mjs";
