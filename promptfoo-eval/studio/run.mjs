import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { base, read, save } from "../v22/source.mjs";
import { hash, summarize } from "./history.mjs";
import { plan as checks } from "../v22/rules.mjs";

export function fingerprint(version) {
  const root = path.resolve(base, "../Xiaogou-Work-" + version + "/运行版");
  const files = ["system-prompt.md"];
  for (const sub of ["home/skills", "plugins/xiaogou-write-guard"]) {
    for (const f of fs.readdirSync(root + "/" + sub, { recursive: true }))
      if (/\.(md|js|json|mjs)$/.test(f)) files.push(sub + "/" + f);
  }
  return hash(files.sort().map((f) => [f, hash(read(root + "/" + f))]));
}
export function config(plan, dir) {
  const provider = path.relative(dir, base + "studio/provider.mjs");
  return {
    description: plan.name,
    sharing: false,
    prompts: ["{{caseId}}"],
    providers: [
      {
        id: "file://" + provider,
        label: plan.providerName || "小狗 Work " + plan.version,
      },
    ],
    tests: plan.cases.map((q) => {
      const tests =
        q.assertions ??
        (q.fixtureId
          ? [...q.checks, q.commonVeto].map((g, i) => ({
              ...g,
              key: q.id + "-" + (i + 1),
            }))
          : checks(q));
      return {
        description: [q.id, q.scene, q.title].join(" · "),
        vars: { caseId: q.id },
        metadata: { scene: q.scene, tier: q.tier, hash: q.hash },
        assert: tests.map((g, i) => ({
          type: "javascript",
          metric: "检查" + (i + 1),
          weight: g.level === "质量诊断" ? 0 : 1,
          config: { key: g.key, criterion: g.criterion, level: g.level },
          value:
            "const g=context.providerResponse.metadata.grades[" +
            i +
            '];\nif(!g || typeof g.pass!=="boolean" || g.key!==' +
            JSON.stringify(g.key) +
            ')throw Error("检查项缺失");\nreturn {pass:' +
            (g.level === "质量诊断" ? "true" : "g.pass") +
            ",score:Number(g.pass),reason:g.reason};",
        })),
      };
    }),
  };
}
export async function runCLI(dir, p) {
  const plan = {
    ...p,
    id: path.basename(dir),
    date: new Date().toISOString(),
    fingerprint: p.replay ? null : fingerprint(p.version),
  };
  save(dir + "/plan.json", plan);
  save(dir + "/config.json", config(plan, dir));
  const env = {
    ...process.env,
    XIAOGOU_EVAL_BATCH: dir,
    XIAOGOU_EVAL_RUNTIME: plan.version,
    XIAOGOU_JUDGE_MODEL: plan.judge,
    PROMPTFOO_CONFIG_DIR: dir + "/store",
    PROMPTFOO_DISABLE_TELEMETRY: "1",
    PROMPTFOO_DISABLE_UPDATE: "1",
    PROMPTFOO_DISABLE_SHARING: "1",
    PROMPTFOO_DISABLE_REMOTE_GENERATION: "1",
  };
  const log = fs.openSync(dir + "/promptfoo.log", "wx", 0o600);
  try {
    const proc = spawn(
      process.execPath,
      [
        base + "node_modules/.bin/promptfoo",
        "eval",
        "-c",
        dir + "/config.json",
        "--repeat",
        String(plan.k),
        "--no-cache",
        "--no-progress-bar",
        "--max-concurrency",
        "4",
        "-o",
        dir + "/result.json",
      ],
      { cwd: base, env, stdio: ["ignore", log, log] },
    );
    const [status, signal] = await once(proc, "close");
    save(dir + "/exit.json", { status, signal, end: new Date().toISOString() });
    if (!fs.existsSync(dir + "/result.json"))
      throw Error("未产出完整结果，请检查 " + plan.id + "/promptfoo.log");
    return summarize(dir, plan);
  } finally {
    fs.closeSync(log);
  }
}
