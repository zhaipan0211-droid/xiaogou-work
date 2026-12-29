import fs from "node:fs";
import {createHash} from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const base = fileURLToPath(new URL("../", import.meta.url));
export const version = process.env.XIAOGOU_EVAL_RUNTIME || "3.0";
if (!["3.0","3.1"].includes(version)) throw Error("未知被测版本");
export const rt = path.resolve(base, "../Xiaogou-Work-" + version + "/运行版");
export const binary = path.resolve(
  base,
  "../Xiaogou-Work-1.0/.runtime/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh",
);
export const bank = path.resolve(base, "v22");
export const read = (p) => fs.readFileSync(p, "utf8");
export const qs = read(path.join(bank, "评测集.jsonl"))
  .trim()
  .split("\n")
  .map(JSON.parse);
export const item = (q) => Number(q.id.slice(1));
export const checks = (q) => [...q.checks, q.commonVeto];
export const attachment = (n) =>
  ({ 16: "老客活动.txt", 99: "活动摘要.txt" })[n];
export const isUI = (n) => [93, 94].includes(n);
export const files = (dir) => fs.readdirSync(dir);
export const save = (p, v) =>
  fs.writeFileSync(p, JSON.stringify(v, null, 2), { mode: 0o600 });

// Only the exact pre-rename snapshot may use the previous display name.
// Never rewrite disk evidence or accept changes to questions or grading criteria.
export function archiveNames(frozen) {
  const current=read(path.join(bank,"评测集.jsonl"))
  if (current === frozen) return value => value
  const hash=createHash("sha256").update(frozen).digest("hex")
  if (["3caa770bf462b7980a15c3394b00f4070249828e58ca062373d30c260236ac9c",
       "9ceb5d4498040db6c67dddb0fd4948b8a3edf98c83402568e2daf3450687c065"].includes(hash)) {
    const previous=JSON.parse(frozen.split("\n")[0]).context.version.split(" Work")[0]
    const source=JSON.parse(frozen.split("\n")[93]).source
    const plugin=source.match(/([a-z]+)-brand\/client\.js/)?.[1]
    if(!plugin)throw Error("旧版插件来源不明")
    const normalize=value=>value.replaceAll(previous,"小狗").replaceAll(plugin+"-brand/","xiaogou-brand/")
    if (normalize(frozen) === current) return normalize
  }
  throw Error("题库与原记录不一致")
}

// A replay uses the provider recorded with that run. Leave replies, arguments,
// receipts and archived files intact. Never infer aliases from a live response.
export function replayTools(record, providerId) {
  const prefix=/^([a-z]+)-3-isolated$/.exec(providerId)?.[1]
  if (!prefix || prefix==="xiaogou" || !record.trace) return record
  const names=new Map([[prefix+"_check","xiaogou_check"],[prefix+"_export","xiaogou_export"]])
  const mapped=name=>names.get(name)??name
  return {...record,trace:record.trace.map(t=>({...t,
    ...(t.requested ? {requested:t.requested.map(mapped)} : {}),
    calls:t.calls.map(c=>({...c,name:mapped(c.name)}))
  }))}
}
