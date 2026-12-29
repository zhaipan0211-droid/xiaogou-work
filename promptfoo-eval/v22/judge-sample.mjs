// Score a single saved answer. Never invoke the Agent or modify the source batch.
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import { base, archiveNames, read, save, replayTools } from "./source.mjs";
import { grade, judgeModel } from "./grade.mjs";
import { plan } from "./rules.mjs";

export async function sample(batch, id, round, ask) {
  const dir = path.resolve(base, batch);
  assert.equal(path.dirname(dir), path.resolve(base, ".runs"));
  const frozen = read(dir + "/评测集.jsonl");
  archiveNames(frozen);
  const q = frozen.trim().split("\n").map(JSON.parse).find(q => q.id === id);
  assert(q && plan(q).some(c => c.judge), "请选择需要语义评审的题目");
  const rows = JSON.parse(read(dir + "/result.json")).results.results;
  const row = rows.find(r => r.vars.caseId === id && r.repeatIndex === round - 1);
  const source = path.resolve(base, row.response.metadata.run);
  assert.equal(path.dirname(source), dir);
  const identity = JSON.parse(read(source + "/identity.json"));
  assert.equal(identity.id, id);
  assert.equal(identity.round, round);
  const previous = JSON.parse(read(source + "/grades.json"));
  const trace = JSON.parse(read(source + "/trace.json"));
  const current = await grade(q, replayTools(trace, row.provider?.id), ask);
  return {batch, id, round, previous, current};
}

if (import.meta.main) {
  process.umask(0o077);
  const [batch = ".runs/batch-v22-v31-6cHdK1", id = "Q17", round = "1"] = process.argv.slice(2);
  try {
    const result = await sample(batch, id, Number(round));
    const out = fs.mkdtempSync(base + ".runs/review-");
    save(out + "/comparison.json", result);
    console.log(id, round, judgeModel, result.current.pass ? "通过" : "未通过", out);
  } catch (e) {
    console.error(judgeModel, e.message);
    process.exitCode = 1;
  }
}
