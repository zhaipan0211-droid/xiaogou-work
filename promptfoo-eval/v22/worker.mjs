import { base, qs, item, save, isUI } from "./source.mjs";
import { capture } from "./bridge.mjs";
import { grade } from "./grade.mjs";
import { visible } from "./rules.mjs";
import fs from "node:fs";
process.umask(0o077);
const q = qs.find((t) => t.id === process.argv[2]);
if (!q) throw Error("无题号");
const parent = process.env.XIAOGOU_EVAL_BATCH || base + ".runs";
const run = fs.mkdtempSync(parent + "/" + q.id + "-");
const round = Number(process.argv[3]);
save(run + "/identity.json", { id: q.id, round, start: Date.now() });
let phase = "执行";
try {
  const rec = await capture(q, run);
  phase = "判分";
  const result = await grade(q, rec);
  save(run + "/grades.json", result);
  const output = isUI(item(q)) ? JSON.stringify(rec.ui) : visible(rec);
  const metadata = {
    caseId: q.id,
    round,
    run: run.slice(base.length),
    ms: rec.ms,
    grades: result.results,
    usage: rec.usage,
    judgeModel: result.model,
    judgeUsage: result.usage,
  };
  process.send({ output: output || "（未返回可见答复）", metadata }, () =>
    process.exit(0),
  );
} catch (e) {
  const msg = String(e.message)
    .replace(/token=\S+|sk-[a-zA-Z0-9_-]+/g, "***")
    .slice(0, 350);
  save(run + "/error.json", { phase, msg });
  process.send({
    error:
      q.id +
      " " +
      phase +
      "异常，未判定。" +
      msg +
      " " +
      run.slice(base.length),
  });
}
