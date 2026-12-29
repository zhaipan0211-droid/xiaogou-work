import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const base = fileURLToPath(new URL("../", import.meta.url));
export const rt = path.resolve(base, "../Xiaogou-Work-3.0/运行版");
export const binary = path.resolve(
  base,
  "../Xiaogou-Work-1.0/.runtime/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh",
);
export const bank = path.resolve(base, "../outputs/01a27881/课件复核版_v2.1");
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
