import fs from "node:fs";
import { fork } from "node:child_process";
import { base } from "../v22/source.mjs";
const dir = process.env.XIAOGOU_EVAL_BATCH;
const plan = JSON.parse(fs.readFileSync(dir + "/plan.json"));
const roster = new Map(plan.cases.map((q) => [q.id, q]));
const count = new Map();
export default class Provider {
  id() {
    return "xiaogou-studio-" + plan.version;
  }
  async callApi(id, ctx) {
    const q = roster.get(ctx.vars.caseId);
    if (!q || q.id !== id.trim()) return { error: "题号不匹配" };
    const round = (count.get(q.id) || 0) + 1;
    count.set(q.id, round);
    try {
      if (plan.replay) {
        const record = JSON.parse(
          fs.readFileSync(dir + "/replay/" + q.id + "-" + round + ".json"),
        );
        return record;
      }
      return await new Promise((resolve) => {
        const child = fork(base + "studio/worker.mjs", [q.id, String(round)], {
          cwd: base,
          execArgv: [],
          stdio: ["ignore", "ignore", "inherit", "ipc"],
          timeout: 1500000,
        });
        child.once("message", resolve);
        child.once("error", (e) => resolve({ error: e.message }));
        child.once("exit", (code) =>
          resolve({ error: "执行器异常退出 " + code }),
        );
      });
    } finally {
      fs.appendFileSync(dir + "/progress", q.id + " " + round + "\n");
    }
  }
}
