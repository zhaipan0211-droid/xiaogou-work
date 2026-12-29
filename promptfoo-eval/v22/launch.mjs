import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { base, bank, save, rt, version, archiveNames } from "./source.mjs";

import { checkJudge, judgeModel } from "../suite/judge.mjs";
process.umask(0o077);
const config = JSON.parse(fs.readFileSync(bank + "/suite.config.json", "utf8"));
if (
  config.tests.length !== 100 ||
  config.providers[0].id !== "file://./provider.mjs" ||
  !config.description.includes("v2.2")
)
  throw Error("请先核对 v2.2 配置");
fs.mkdirSync(base + ".runs", { recursive: true });
const candidate = version==="3.1";
if(candidate){
 const normalize=archiveNames(fs.readFileSync(base+".runs/batch-v22-Zu82uY/评测集.jsonl","utf8"));
 const baseline=JSON.parse(normalize(fs.readFileSync(base+".runs/batch-v22-Zu82uY/config.json","utf8")));
 if(JSON.stringify(baseline.tests)!==JSON.stringify(config.tests))
    throw Error("未使用冻结的 v2.2 题库与判据");
 const check = spawnSync(process.execPath,["scripts/sync-prompt.mjs","--check"],{cwd:rt});
 if(check.status!==0)throw Error("配置与系统提示不一致");
}
await checkJudge();
const batch = fs.mkdtempSync(base + (candidate?".runs/batch-v22-v31-":".runs/batch-v22-"));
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
  candidate ? batch+"/config.json" : "suite.config.json",
  "--repeat",
  "3",
  "--no-cache",
  "--no-progress-bar",
  "--max-concurrency",
  "16",
  "-o",
  batch + "/result.json",
];
fs.writeFileSync(batch + "/limit", "16\n");
save(batch + "/plan.json", {
  start: new Date().toISOString(),
  cwd: bank,
  args,
  judgeModel,
  version,
  runtime:rt,
});
if(candidate){
  config.description=config.description.replace("3.0","3.1");
  config.providers[0].label=config.providers[0].label.replace("3.0","3.1");
  config.providers[0].id="file://../../v22/provider.mjs";
  save(batch+"/config.json",config);
  fs.copyFileSync(rt+"/system-prompt.md",batch+"/system-prompt.md");
  fs.cpSync(rt+"/home/skills",batch+"/skills",{recursive:true});
}else fs.copyFileSync(bank + "/suite.config.json", batch + "/config.json");
fs.copyFileSync(bank + "/评测集.jsonl", batch + "/评测集.jsonl");
console.log("新一批记录目录", batch);
const log = fs.openSync(batch + "/promptfoo.log", "wx");
const result = spawnSync(base + "node_modules/.bin/promptfoo", args, {
  cwd: bank,
  env,
  stdio: ["ignore", log, log],
});
fs.closeSync(log);
save(batch + "/exit.json", {
  end: new Date().toISOString(),
  status: result.status,
  signal: result.signal,
});
if (result.error) throw result.error;
console.log(
  "Promptfoo 退出码",
  result.status,
  "结果文件",
  fs.existsSync(batch + "/result.json"),
);
process.exitCode = result.status ?? 1;
