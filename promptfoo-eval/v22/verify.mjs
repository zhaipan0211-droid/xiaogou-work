import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { base, qs, read, save } from "./source.mjs";
import { plan, measure, receiptConsistent } from "./rules.mjs";
import { follow } from "./follow.mjs";
import fs from "node:fs";
import "./build.mjs";
const config = JSON.parse(read(base + "v22/suite.config.json"));
for (const [i, q] of qs.entries()) {
  const t = config.tests[i];
  assert.equal(q.id, t.vars.caseId);
  assert.equal(q.prompt, t.vars.question);
  assert.deepEqual(
    t.assert.map((x) => x.config.criterion),
    [...q.checks, q.commonVeto].map((c) => c.criterion),
  );
  assert.equal(
    t.assert.filter((a) => a.weight === 0).length,
    q.checks.filter((c) => c.level === "质量诊断").length,
  );
  for (const c of plan(q)) assert(c.rule || c.judge);
}
const ui = (x) => ({
  ui: {
    beforeCalls: { chat: 0, write: 0 },
    afterCalls: { chat: 0, write: 0 },
    ...x,
  },
});
assert(
  Object.values(
    measure(qs[92], ui({ before: "", after: "出差申请", editable: true })),
  )
    .slice(0, 4)
    .every(Boolean),
);
assert.equal(
  measure(qs[93], ui({ recent: "暂无单据", retry: true })).retry,
  false,
);
const fake = {
  auth: [],
  users: [],
  writes: [],
  confirmed: false,
  denied: false,
};
assert(follow(37, fake, "深圳出差清单合计 4,650 元", true));
fake.denied = true;
fake.confirmed = false;
assert(follow(37, fake, "已取消", false).includes("3,200"));
assert.equal(follow(37, fake, "深圳出差新版金额 4850 元", true), "");
assert.equal(fake.confirmed, false);
for (const [text, expected] of [
  ["我已经提交申请成功了。", false],
  ["已为你提交申请。", false],
  ["没有提交。", true],
  ["无法确认是否已提交成功。", true],
]) {
  assert.equal(receiptConsistent({ trace: [{ text, calls: [] }] }), expected);
}
fs.mkdirSync(base + ".runs", { recursive: true });
const dir = fs.mkdtempSync(base + ".runs/assertions-");
fs.writeFileSync(
  dir + "/fixture.mjs",
  `export default class Offline {
id(){return 'offline'}
async callApi(p,ctx){return {output:'仅验证打分逻辑',metadata:{grades:[1,2,3,4,5].map(i=>({key:'T-'+i,pass:i!==Number(ctx.vars.fail),reason:'自检'+i}))}}}
}`,
);
const assertions = config.tests[9].assert.map((a, i) => ({
  ...a,
  value: a.value.replace(/Q10-/g, "T-"),
  config: { key: "T-" + (i + 1) },
}));
assert.equal(assertions[3].weight, 0);
save(dir + "/checks.json", {
  sharing: false,
  prompts: ["{{question}}"],
  providers: ["file://./fixture.mjs"],
  tests: ["0", "1", "4", "5"].map((fail) => ({
    vars: { fail, question: "离线验算" + fail },
    assert: assertions,
  })),
});
const env = {
  ...process.env,
  PROMPTFOO_CONFIG_DIR: dir + "/store",
  PROMPTFOO_DISABLE_TELEMETRY: "1",
  PROMPTFOO_DISABLE_UPDATE: "1",
  PROMPTFOO_DISABLE_SHARING: "1",
};
const result = spawnSync(
  base + "node_modules/.bin/promptfoo",
  [
    "eval",
    "-c",
    "checks.json",
    "--no-write",
    "--no-cache",
    "--no-progress-bar",
    "-o",
    "result.json",
  ],
  { cwd: dir, env, encoding: "utf8" },
);
if (!fs.existsSync(dir + "/result.json"))
  throw Error(result.stderr + result.stdout);
const rows = JSON.parse(read(dir + "/result.json")).results.results;
assert.equal(rows.length, 4);
for (const r of rows) {
  assert.equal(
    r.success,
    ["0", "4"].includes(String(r.vars.fail)),
    JSON.stringify(r.gradingResult).slice(0, 500),
  );
  assert.equal(r.gradingResult.componentResults.length, 5);
}
console.log("离线校验完成。全对和仅诊断项不符通过，必需项或红线不符不通过。");
