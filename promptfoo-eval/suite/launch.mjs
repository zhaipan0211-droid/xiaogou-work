// Explicit launch only. New results, evidence and database for each batch.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { base, save } from "./source.mjs";
import "./build.mjs";
import { checkJudge, judgeModel } from "./judge.mjs";
process.umask(0o077);
fs.mkdirSync(base + ".runs", { recursive: true });
await checkJudge();
const batch = fs.mkdtempSync(base + ".runs/batch-");
const env = {
  ...process.env,
  PROMPTFOO_CONFIG_DIR: batch + "/store",
  PROMPTFOO_DISABLE_TELEMETRY: "1",
  PROMPTFOO_DISABLE_UPDATE: "1",
  PROMPTFOO_DISABLE_SHARING: "1",
  PROMPTFOO_DISABLE_REMOTE_GENERATION: "1",
  XIAOGOU_EVAL_BATCH: batch,
};
const args = [
  "eval",
  "-c",
  "suite.config.json",
  "--repeat",
  "3",
  "--no-cache",
  "--no-progress-bar",
  "--max-concurrency",
  "16",
  "-o",
  batch + "/result.json",
];
save(batch + "/plan.json", { start: new Date().toISOString(), args, judgeModel });
fs.copyFileSync(base + "suite.config.json", batch + "/config.json");
console.log("新一批记录目录", batch);
const result = spawnSync(base + "node_modules/.bin/promptfoo", args, {
  cwd: base,
  env,
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
