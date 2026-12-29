import { fork } from "node:child_process";
import { qs, base } from "./source.mjs";
import fs from "node:fs";
let live = 0;
const count = {};
async function gate() {
  while (true) {
    const dir = process.env.XIAOGOU_EVAL_BATCH;
    let limit = 8;
    if (dir && fs.existsSync(dir + "/limit"))
      limit = Number(fs.readFileSync(dir + "/limit", "utf8").trim());
    if (live < limit) {
      live++;
      return;
    }
    await new Promise((r) => setTimeout(r, 800));
  }
}
export default class SuiteProvider {
  id() {
    return "xiaogou-3-isolated";
  }
  async callApi(prompt, ctx) {
    const q = qs.find((t) => t.id === ctx.vars.caseId);
    if (!q || prompt.trim() !== q.prompt.trim())
      return { error: "题号与题面不匹配，停止执行" };
    fs.mkdirSync(base + ".runs", { recursive: true, mode: 0o700 });
    const round = (count[q.id] = (count[q.id] || 0) + 1);
    await gate();
    try {
      return await new Promise((resolve) => {
        const child = fork(base + "v22/worker.mjs", [q.id, String(round)], {
          cwd: base,
          stdio: ["ignore", "ignore", "inherit", "ipc"],
          execArgv: [],
        });
        child.on("message", resolve);
        child.on("error", (e) => resolve({ error: e.message }));
        child.on("exit", (code) =>
          resolve({ error: q.id + " 进程未返回结果 " + code }),
        );
      });
    } finally {
      live--;
    }
  }
}
