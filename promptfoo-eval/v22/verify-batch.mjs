// Offline verification only. Replay deterministic checks using saved semantic judgments.
import assert from "node:assert/strict";
import path from "node:path";
import { read, base, bank, item, isUI, archiveNames, replayTools } from "./source.mjs";
import { grade } from "./grade.mjs";
import { visible } from "./rules.mjs";
const folder = path.resolve(process.argv[2]);
assert.equal(path.dirname(folder), path.resolve(base, ".runs"));
const load = (file) => JSON.parse(read(path.join(folder, file)));
const config = load("config.json");
const original=JSON.parse(read(bank+"/suite.config.json"));
if(load("plan.json").version==="3.1"){
 original.description=original.description.replace("3.0","3.1");
 original.providers[0].label=original.providers[0].label.replace("3.0","3.1");
 original.providers[0].id="file://../../v22/provider.mjs";
 assert.equal(read(folder+"/system-prompt.md"),read(base+"../Xiaogou-Work-3.1/运行版/system-prompt.md"));
}
const normalize=archiveNames(read(folder + "/评测集.jsonl"));
assert.deepEqual(JSON.parse(normalize(JSON.stringify(config))),original);
const questions = read(folder + "/评测集.jsonl")
  .trim()
  .split("\n")
  .map(JSON.parse);
const raw = load("result.json").results.results;
assert.equal(questions.length, 100);
assert.equal(raw.length, 300);
const seen = new Set(),
  evidence = new Set();
let checks = 0,
  errors = 0,
  rules = 0;
for (const row of raw) {
  const i = row.testIdx;
  assert(!seen.has(i) && Number.isInteger(i) && i >= 0 && i < 300);
  seen.add(i);
  const q = questions[Math.floor(i / 3)];
  assert.equal(row.repeatIndex, i % 3);
  assert.equal(q.id, row.vars.caseId);
  assert.equal(q.prompt, row.vars.question);
  assert.deepEqual(config.tests[Math.floor(i / 3)].vars, row.vars);
  if (!row.response?.metadata?.grades) {
    assert(!row.success);
    errors++;
    continue;
  }
  const meta = row.response.metadata;
  const dir = path.resolve(base, meta.run);
  assert.equal(path.dirname(dir), folder);
  assert(!evidence.has(dir));
  evidence.add(dir);
  const readRecord = (name) => load(path.basename(dir) + "/" + name + ".json");
  const trace = readRecord("trace"),
    grades = readRecord("grades"),
    identity = readRecord("identity");
  assert.equal(identity.id, q.id);
  assert.equal(identity.round, (i % 3) + 1);
  assert.equal(meta.round, identity.round);
  assert.equal(trace.mode, isUI(item(q)) ? "web" : "headless");
  assert.equal(
    row.response.output,
    isUI(item(q))
      ? JSON.stringify(trace.ui)
      : visible(trace) || "（未返回可见答复）",
  );
  assert.deepEqual(grades.results, meta.grades);
  const judgments = Object.fromEntries(
    grades.results.filter((g) => g.judge).map((g) => [g.key, g.semantic]),
  );
  const replay = await grade(q, replayTools(trace, row.provider?.id), async () => ({
    choices: [{ message: { content: JSON.stringify(judgments) } }],
    usage: grades.usage,
  }));
  assert.deepEqual(replay.results, grades.results);
  assert.equal(replay.pass, row.success);
  assert.equal(grades.results.length, 5);
  checks += grades.results.length;
  rules += grades.results.filter((c) => c.rule).length;
}
console.log({
  uniqueRuns: seen.size,
  verifiedRecords: evidence.size,
  checks,
  ruleChecks: rules,
  errors,
});
