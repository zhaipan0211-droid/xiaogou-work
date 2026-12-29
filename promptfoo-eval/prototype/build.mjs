import { writeEvidence } from "../product/write-evidence.mjs";
import fs from "node:fs";
import { histories } from "../studio/history.mjs";
import { base, read } from "../v22/source.mjs";
const report = read(base + "报告/小狗Work版本演进与评测复盘.html");
const data = JSON.parse(
  report.match(
    /<script id="dataset" type="application\/json">([\s\S]*?)<\/script>/,
  )[1],
);
const h = histories();
let rounds = 0,
  checks = 0,
  modelGrades = 0;
data.versions = h.slice(0, 2).map((r) =>
  Object.fromEntries(
    r.cases.map((q) => [
      q.id,
      {
        id: q.id,
        title: q.title,
        scene: q.scene,
        prompt: q.prompt,
        state: q.state,
        type: q.type,
        fixture: q.fixture,
        action: q.action,
        source: q.source,
        path: q.path,
        pool: q.pool,
        checks: [...q.checks, q.commonVeto].map((g) => g.criterion),
      },
    ]),
  ),
);
for (const [i, b] of h.entries())
  for (const row of b.rows) {
    const batch = data.qs.find((q) => q.id === row.id).b[i];
    row.rounds.forEach((round, j) => {
      const trace = JSON.parse(read(base + round.dir + "/trace.json"));
      const r = batch.runs[j];
      const question = data.versions[i === 0 ? 0 : 1][row.id];
      const rules = round.grades.map((g) => ({
        key: g.key,
        method: g.type,
        rule: g.rule || "",
        level: g.level,
        evidence: g.evidence,
      }));
      if (
        round.grades.some((g, n) => g.criterion !== question.checks[n]) ||
        (question.criteria &&
          JSON.stringify(rules) !== JSON.stringify(question.criteria))
      )
        throw Error("判据版本不一致 " + row.id);
      question.criteria = rules;
      r.steps = trace.trace.flatMap((t) => t.calls.map((c) => c.name));
      if (
        trace.id !== row.id ||
        r.ok !== round.ok ||
        trace.ms !== round.ms ||
        trace.status !== "done" ||
        (r.ans !== round.output && r.ans.trim() !== String(round.output).trim())
      )
        throw Error("记录不一致 " + row.id + " " + j);
      rounds++;
      checks += round.grades.length;
      r.triggered = round.grades.map((g) => g.triggered);
      r.start = trace.start;
      r.mode = trace.mode;
      r.ref = round.dir.split("/").at(-1);
      r.timeline = trace.trace.map((step) => ({
        at: step.at,
        calls: step.calls.map((c) => c.name),
      }));
      r.auth = trace.out?.auth;
      r.writeEvidence = writeEvidence(trace);
      r.writes = trace.out?.writes?.length;
      r.judges = round.grades.map((g) => {
        if (!g.semantic) return null;
        modelGrades++;
        return {
          key: g.key,
          rule: g.rulePass,
          pass: g.semantic.pass,
          reason: g.semantic.reason,
          criterion: g.criterion,
        };
      });
      r.ms = round.ms;
      r.checks = round.grades.map((g) => [g.pass, g.type, g.level, g.reason]);
      r.tokens = trace.usage.reduce((s, u) => s + (u?.total_tokens || 0), 0);
    });
  }
if (rounds !== 900 || checks !== 4500 || modelGrades !== 3312)
  throw Error("历史评测记录不完整");
console.log({ rounds, checks, modelGrades });
const src = (p) => read(base + "prototype/" + p);
const safe = JSON.stringify(data).replaceAll("<", "\\u003c");
if (
  /\/Users\/|Bearer [a-zA-Z0-9]{8}|sk-[a-zA-Z0-9_-]{10,}|token=[a-zA-Z0-9_-]{10,}/.test(
    safe,
  )
)
  throw Error("需脱敏");
const html = src("index.html")
  .replace(
    "/*CSS*/",
    () =>
      src("style.css") +
      src("blue.css") +
      src("dashboard.css") +
      src("repair.css"),
  )
  .replace("/*APP*/", () =>
    [
      "base",
      "design",
      "bank",
      "run",
      "report",
      "agents",
      "votes",
      "assist",
      "compare",
      "map",
      "criteria",
      "coverage",
      "events",
      "dashboard",
      "quality",
      "requirements",
      "actions",
    ]
      .map((n) => src(n + ".js"))
      .join("\n"),
  )
  .replace("/*DATA*/", () => safe);
fs.writeFileSync(base + "小狗评测工作台-交互原型.html", html, { mode: 0o600 });
console.log("已构建离线原型", html.length);
