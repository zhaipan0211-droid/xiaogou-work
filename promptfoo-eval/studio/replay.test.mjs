import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { base, save } from "../v22/source.mjs";
import { runCLI } from "./run.mjs";
import { histories } from "./history.mjs";
import { stats } from "./metrics.mjs";
test("用历史答复和判分离线复跑 Promptfoo，核对断言、k、抽查和问题统计", async () => {
  const h = histories()[2];
  for (const [ids, k] of [
    [["Q01", "Q17"], 1],
    [["Q01", "Q17", "Q57", "Q63", "Q97"], 3],
  ]) {
    const dir = fs.mkdtempSync(base + ".runs/studio-test-");
    const cases = h.cases.filter((q) => ids.includes(q.id));
    fs.mkdirSync(dir + "/replay");
    for (const r of h.rows.filter((r) => ids.includes(r.id)))
      r.rounds.forEach((x, i) =>
        save(dir + "/replay/" + r.id + "-" + (i + 1) + ".json", {
          output: x.output,
          metadata: { caseId: r.id, round: i + 1, grades: x.grades },
        }),
      );
    console.log(dir);
    const run = await runCLI(dir, {
      name: "离线回放",
      version: "3.1",
      k,
      kind: k === 1 ? "试跑" : "全量",
      rate: 20,
      judge: h.judge,
      replay: true,
      cases,
    });
    const s = stats(run.rows);
    assert.equal(s.errors, 0);
    assert.equal(s.good, k === 1 ? 1 : 9);
    assert.equal(run.sample.length, 1);
    assert.equal(run.issues.length, k === 1 ? 1 : 6);
  }
});
