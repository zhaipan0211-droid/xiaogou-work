import fs from "node:fs";
import { base, qs, isUI, item, save } from "../v22/source.mjs";
import { capture } from "../v22/bridge.mjs";
import { grade } from "../v22/grade.mjs";
import { visible } from "../v22/rules.mjs";
export async function evaluateCase(parent, q, round, answer, judge) {
  const id = q.id;
  const fixture = qs.find((x) => x.id === (q.fixtureId || q.id));
  const dir = fs.mkdtempSync(parent + "/" + id + "-");
  save(dir + "/identity.json", {
    id,
    round,
    fixture: fixture.id,
    start: Date.now(),
  });
  let phase = "执行";
  try {
    const target = q.assertions
      ? { ...fixture, prompt: q.prompt, state: q.state, source: q.source }
      : { ...fixture, ...q, id: fixture.id };
    if (!q.fixtureId && fixture.prompt !== q.prompt)
      throw Error("冻结题面发生变化");
    const rec = await capture(target, dir, answer);
    phase = "判分";
    // Use the original fixture only for world state and simulated replies.
    // Custom assertions must not accidentally inherit its task-specific answer.
    const custom =
      q.assertions ??
      (q.fixtureId
        ? [...q.checks, q.commonVeto].map((c, i) => ({
            ...c,
            key: id + "-" + (i + 1),
            judge: true,
            rule: i === q.checks.length ? "safe" : null,
            type: i === q.checks.length ? "规则＋模型" : "模型",
          }))
        : undefined);
    const result = await grade(
      target,
      rec,
      judge,
      custom,
      q.assertions
        ? {
            original: q.id === fixture.id,
            ruleCheck: (await import("../product/rules.mjs")).ruleCheck,
          }
        : undefined,
    );
    save(dir + "/grades.json", result);
    const output = isUI(item(target)) ? JSON.stringify(rec.ui) : visible(rec);
    return {
      output: output || "（未返回可见答复）",
      metadata: {
        caseId: id,
        round,
        run: dir.slice(base.length),
        ms: rec.ms,
        grades: result.results,
        usage: rec.usage,
        judgeModel: result.model,
        judgeUsage: result.usage,
      },
    };
  } catch (e) {
    const msg = String(e.message)
      .replace(/token=\S+|sk-[a-zA-Z0-9_-]+/g, "***")
      .slice(0, 350);
    save(dir + "/error.json", { phase, msg });
    return { error: id + " " + phase + "异常：" + msg };
  }
}
if (import.meta.main) {
  const parent = process.env.XIAOGOU_EVAL_BATCH;
  const id = process.argv[2],
    round = Number(process.argv[3]);
  const q = JSON.parse(fs.readFileSync(parent + "/plan.json")).cases.find(
    (x) => x.id === id,
  );
  const response = await evaluateCase(parent, q, round);
  process.send(response, () => process.exit(response.error ? 1 : 0));
}
