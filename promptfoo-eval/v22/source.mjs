import fs from "node:fs";
import {createHash} from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const base = fileURLToPath(new URL("../", import.meta.url));
export const version = process.env.YUNFAN_EVAL_RUNTIME || "3.0";
if (!["3.0","3.1"].includes(version)) throw Error("未知被测版本");
export const rt = path.resolve(base, "../Yunfan-Work-" + version + "/运行版");
export const binary = path.resolve(
  base,
  "../Yunfan-Work-1.0/.runtime/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh",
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
  if (hash === "3caa770bf462b7980a15c3394b00f4070249828e58ca062373d30c260236ac9c") {
    const previous=JSON.parse(frozen.split("\n")[0]).context.version.split(" Work")[0]
    const normalize=value=>value.replaceAll(previous,"小狗")
    if (normalize(frozen) === current) return normalize
  }
  throw Error("题库与原记录不一致")
}
