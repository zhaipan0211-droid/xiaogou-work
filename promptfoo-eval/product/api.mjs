import { writeEvidence } from "./write-evidence.mjs";
import fs from "node:fs";
import path from "node:path";
import { fork } from "node:child_process";
import { base, read, qs, save as write } from "../v22/source.mjs";
import { histories, hash, infer } from "../studio/history.mjs";
import { design } from "../studio/design.mjs";
import { runCLI, fingerprint } from "../studio/run.mjs";
import { assertions, gradeText } from "./rules.mjs";
const batchName = (s, n = 150) => {
  if (typeof s !== "string" || !s.trim() || s.length > n)
    throw Error("请核对名称和改动说明。");
  return s.trim();
};
const offline = () => process.env.STUDIO_OFFLINE === "1";
const example = () => {
  const history = histories()[2];
  return {
    cases: history.cases
      .filter((q) => ["Q01", "Q17"].includes(q.id))
      .map((q) => {
        const x = history.rows.find((r) => r.id === q.id).rounds[0];
        return {
          ...q,
          origin: q.id,
          criteria: x.grades.map((g) => ({
            key: g.key,
            text: g.criterion,
            level: g.level,
            method: g.type,
            rule: g.rule || "",
            evidence: g.evidence,
          })),
          checks: x.grades.map((g) => g.criterion),
          sampleRecord: x,
        };
      }),
    agents: [{ id: "yf31", name: "小狗 Work", version: "3.1" }],
    ver: "v2.2",
    trial: 2,
    k: 1,
    mode: "trial",
    rate: 100,
    name: "两题回放",
    changes:
      "使用 3.1 历史首轮输出和原判分重新执行 Promptfoo 断言，未调用新模型。",
    replay: true,
  };
};
function inspect(d) {
  if (
    !d.replay &&
    (d.consent !== true ||
      (offline() &&
        !d.agents.every(
          (a) =>
            a.id.startsWith("a") &&
            d.cases.every((q) => q.criteria.every((c) => c.method === "规则")),
        )))
  )
    throw Error("请确认调用范围与权限");
  if (!/^v2\.(?:[2-9]|[1-9]\d+)$/.test(d.ver))
    throw Error("v2.1 仅支持历史回看，请切换到 v2.2 或更新版本。");
  if (
    !Array.isArray(d.cases) ||
    !d.cases.length ||
    d.cases.length > 1000 ||
    new Set(d.cases.map((q) => q.id)).size !== d.cases.length ||
    !d.agents.length ||
    !["trial", "both", "full"].includes(d.mode) ||
    ![0, 1, 2].includes(d.trial) ||
    (!d.trial && d.mode !== "full") ||
    !Number.isInteger(d.k) ||
    d.k < 1 ||
    d.k > 20 ||
    !Number.isInteger(d.rate) ||
    d.rate < 0 ||
    d.rate > 100
  )
    throw Error("请核对题目范围、试跑数、k 和抽查比例");
  batchName(d.name);
  batchName(d.changes, 3000);
  for (const a of d.agents) {
    const ext = /^a\d+$/.test(a.id);
    if (
      !ext &&
      !(
        (a.id === "yf31" && a.version === "3.1") ||
        (a.id === "yf30" && a.version === "3.0")
      )
    )
      throw Error("Agent 版本无效");
    batchName(a.name);
    batchName(a.version);
    for (const q of d.cases) {
      if (!/^[QCT]\d+$/.test(q.id) || !q.prompt?.trim() || !q.scene || !q.title)
        throw Error("题号、题面或场景无效");
      q.fixtureId = q.id.startsWith("Q")
        ? q.id
        : q.fixtureId || q.origin || q.parent;
      if (
        ["Q93", "Q94"].includes(q.fixtureId) &&
        (ext ||
          q.fixtureId !== q.id ||
          q.prompt !== qs.find((t) => t.id === q.id).prompt)
      )
        throw Error("Q93 和 Q94 仅支持原版界面测试。请移除界面题。");
      assertions(q, ext);
    }
  }
  return d;
}
function invoke(dir, q, round, version) {
  return new Promise((resolve) => {
    const child = fork(base + "studio/worker.mjs", [q.id, String(round)], {
      cwd: base,
      execArgv: [],
      env: {
        ...process.env,
        XIAOGOU_EVAL_BATCH: dir,
        XIAOGOU_EVAL_RUNTIME: version,
        XIAOGOU_JUDGE_MODEL: "deepseek-v4-pro",
      },
      stdio: ["ignore", "ignore", "ignore", "ipc"],
      timeout: 1500000,
    });
    child.once("message", resolve);
    child.once("error", (e) => resolve({ error: e.message }));
    child.once("exit", () => resolve({ error: "执行进程提前退出" }));
  });
}
function serialize(rec, t) {
  const m = rec.metadata || {},
    g = m.grades || [],
    bad = g.filter((c) => !c.pass && c.level !== "质量诊断"),
    err = rec.error;
  const p = err || bad.length ? infer(bad, err) : null;
  const trace =
    m.run && fs.existsSync(base + m.run + "/trace.json")
      ? JSON.parse(read(base + m.run + "/trace.json"))
      : null;
  return {
    ans: rec.output || "",
    ok: !p,
    error: err || "",
    fail: p ? { name: p.cat, why: p.why, fix: p.fix } : null,
    start: trace?.start || t,
    ms: m.ms ?? Date.now() - t,
    steps: trace?.trace.flatMap((a) => a.calls.map((c) => c.name)) || [],
    timeline: trace?.trace.map((a) => ({
      at: a.at,
      calls: a.calls.map((c) => c.name),
    })),
    mode: trace?.mode,
    ref: m.run?.split("/").at(-1),
    auth: trace?.out?.auth,
    writes: trace?.out?.writes?.length,
    writeEvidence: writeEvidence(trace),
    checks: g.map((c) => [c.pass, c.type, c.level, c.reason]),
    triggered: g.map((c) => c.triggered),
    judges: g.map((c) =>
      c.semantic
        ? {
            key: c.key,
            pass: c.semantic.pass,
            rule: c.rulePass,
            reason: c.semantic.reason,
            criterion: c.criterion,
          }
        : null,
    ),
  };
}
async function execute(d, ctx, save) {
  const job = ctx.job;
  let failures = 0;
  async function phase(a, smoke) {
    const external = a.id.startsWith("a"),
      k = smoke ? 1 : d.k;
    const group = smoke ? d.cases.slice(0, d.trial) : d.cases;
    const dir = fs.mkdtempSync(ctx.root + "/run-"),
      id = path.basename(dir);
    const cases = group.map(({ sampleRecord, ...q }) => ({
      ...q,
      assertions: assertions(q, external),
      tier: q.sets?.[0] || "待确认",
      hash: hash([q.prompt, q.state, q.criteria, q.fixtureId]),
    }));
    const version = external ? "3.1" : a.version;
    const scopeKind = d.replay
      ? "历史回放"
      : smoke
        ? "试跑"
        : d.scopeKind === "regression"
          ? "回归"
          : d.scopeKind === "all"
            ? "全量"
            : "选题";
    const name = [scopeKind, a.name + " " + a.version, d.name].join(" · ");
    const r = {
      live: true,
      scopeKind,
      regressionKeys: smoke ? {} : d.regressionKeys || {},
      replay: !!d.replay,
      draftRun: cases.some((q) => q.id.startsWith("T")),
      started: Date.now(),
      id,
      name,
      agent: a,
      version: a.version,
      ids: cases.map((q) => q.id),
      ver: d.ver,
      k,
      smoke,
      date: new Date().toLocaleString("zh-CN"),
      rate: smoke ? 100 : d.rate,
      changes: d.changes,
      judge: cases.some((q) => q.assertions.some((g) => g.judge))
        ? "DeepSeek V4 Pro"
        : "仅规则",
      snapshot: Object.fromEntries(cases.map((q) => [q.id, q])),
      results: Object.fromEntries(
        cases.map((q) => [q.id, Array(k).fill(null)]),
      ),
    };
    const plan = {
      name,
      version,
      providerName: a.name + " " + a.version,
      judge: "deepseek-v4-pro",
      rate: r.rate,
      k,
      cases,
      kind: scopeKind,
      replay: true,
      source: d.replay ? "archive" : external ? "http" : "xiaogou",
      runtimeHash: external || d.replay ? null : fingerprint(version),
    };
    write(dir + "/plan.json", plan);
    fs.mkdirSync(dir + "/replay");
    const tasks = cases.flatMap((q, i) =>
      Array.from({ length: k }, (_, j) => ({ q, j, i })),
    );
    Object.assign(job, {
      r,
      done: 0,
      total: tasks.length,
      stage: "采集回答与判分",
      request: null,
    });
    let cursor = 0;
    async function worker() {
      while (cursor < tasks.length && !job.stop) {
        const { q, i, j } = tasks[cursor++];
        let rec,
          t = Date.now();
        if (d.replay) {
          const x = group[i].sampleRecord;
          rec = {
            output: x.output,
            metadata: { grades: x.grades, ms: x.ms, run: x.dir },
          };
        } else if (external) {
          const ticket = id + "-" + q.id + "-" + j;
          const row = await new Promise((resolve) => {
            const timer = setTimeout(
              () => ctx.reply?.({ error: "浏览器未返回接口结果" }),
              65000,
            );
            ctx.reply = (v) => {
              clearTimeout(timer);
              ctx.reply = null;
              job.request = null;
              resolve(v);
            };
            job.request = { ticket, agent: a.id, input: q.prompt };
          });
          if (job.stop) return;
          try {
            rec = await gradeText(q, row);
          } catch (e) {
            rec = { error: e.message };
          }
        } else rec = await invoke(dir, q, j + 1, version);
        if (job.stop) return;
        if (rec.metadata) {
          rec.metadata.caseId = q.id;
          rec.metadata.round = j + 1;
        }
        write(dir + "/replay/" + q.id + "-" + (j + 1) + ".json", rec);
        r.results[q.id][j] = serialize(rec, t);
        job.done++;
      }
    }
    await Promise.all(
      Array.from({ length: external ? 1 : Math.min(4, tasks.length) }, worker),
    );
    if (job.stop) return false;
    job.stage = "Promptfoo 核对断言与汇总";
    const run = await runCLI(dir, plan);
    if (job.stop) return false;
    for (const row of run.rows)
      for (const [j, x] of row.rounds.entries()) {
        const result = r.results[row.id][j];
        if (result.ok !== x.ok && !result.error)
          throw Error(row.id + " 判分与 Promptfoo 不一致，请检查运行记录。");
      }
    r.evalId = run.evalId;
    save(dir + "/batch.json", r);
    job.completed.unshift(r);
    return run.rows.every((x) => x.good === k);
  }
  for (const a of d.agents) {
    if (job.stop) break;
    if (d.mode !== "full" && !(await phase(a, true))) {
      failures++;
      continue;
    }
    if (d.mode !== "trial" && !job.stop) await phase(a, false);
  }
  job.message = job.stop
    ? "已停止后续执行，未完成批次不计入报告。"
    : failures && d.mode === "both"
      ? failures + " 个 Agent 试跑未通过，已跳过对应全量。"
      : "已完成，报告和原始记录已保存。";
}
export async function post(route, data, ctx, save) {
  if (route === "/api/legacy-status") {
    const check = async (path, matches) => {
      try {
        const res = await fetch("http://127.0.0.1:" + path, {
          signal: AbortSignal.timeout(1500),
          redirect: "error",
        });
        return res.ok && matches(await res.json());
      } catch {
        return false;
      }
    };
    const [promptfoo, studio] = await Promise.all([
      check("15500/health", (x) => x.status === "OK" && !!x.version),
      check("15510/api/health", (x) => x.studio === "xiaogou-eval"),
    ]);
    return { promptfoo, studio };
  }
  if (route === "/api/suggest") {
    if (!data.consent || offline()) throw Error("未启用模型设计");
    return (await import("./planner.mjs")).suggest(data.text);
  }
  if (route === "/api/design") {
    if (!data.consent || offline()) throw Error("未启用模型设计");
    return (await design(data.name, data.text, true)).cases;
  }
  if (route === "/api/answer") {
    if (!ctx.reply || data.ticket !== ctx.job.request.ticket)
      throw Error("请求已结束");
    ctx.reply({
      answer: String(data.answer || ""),
      error: String(data.error || ""),
      ms: Number(data.ms) || 0,
    });
    return {};
  }
  if (route === "/api/stop") {
    if (ctx.job?.active) {
      ctx.job.stop = true;
      ctx.job.stage = "停止中 · 等待当前请求结束";
      ctx.reply?.({ error: "已停止" });
    }
    return {};
  }
  if (route !== "/api/start") throw Error("未知请求");
  if (ctx.job?.active) throw Error("已有评测正在执行");
  const d = inspect(
    data.example === true ? example() : { ...data, replay: false },
  );
  ctx.job = { active: true, completed: [], stage: "准备环境" };
  execute(d, ctx, save)
    .catch((e) => {
      ctx.job.message = "执行中止 · " + e.message;
    })
    .finally(() => {
      ctx.job.active = false;
      ctx.job.r = null;
      ctx.reply = null;
    });
  return ctx.job;
}
