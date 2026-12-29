import { createHash } from "node:crypto";
import { base, qs, read } from "../v22/source.mjs";
import { qs as original } from "../suite/source.mjs";
import { sample } from "./metrics.mjs";
export const hash = (data) =>
  createHash("sha256").update(JSON.stringify(data)).digest("hex").slice(0, 20);
export const history = [
  "batch-ZSdyOl",
  "batch-v22-Zu82uY",
  "batch-v22-v31-6cHdK1",
];
export const changes31 =
  "报销期限改按原单起止日计算，列出制度截止日与关账时间。重办和撤回须重新核对清单，拦截同会话相同拒单请求。导出前按分核对预算和汇总。定时任务增加查重及时区校验。来源为 3.1 版本说明，不能据此推断单项改动的因果效果。";
const report = JSON.parse(
  read(base + "报告/三次错题归因/三次错题归因与占比.html").match(
    /id="source">([\s\S]*?)<\/script>/,
  )[1],
);
const known = new Map(
  report.rows.map((r) => [
    history[r.i] + r.id + "-" + r.j,
    { cat: report.cats[r.cat][0], why: r.why, fix: r.fix, tools: r.tools },
  ]),
);
export const enrich = (q, suite = "v2.2") => ({
  ...q,
  tier: q.pool.replace("候选", "级").replace("错题集", "错题级"),
  status: "启用",
  hash: hash([suite, q]),
  rev: 1,
  origin: suite,
});
export const bank = qs.map((q) => enrich(q));
export const load = (p) => JSON.parse(read(p));
export function infer(grades, error) {
  if (error)
    return {
      cat: "执行或判分异常",
      why: error,
      fix: "检查服务、运行记录和判分格式，再按原条件复测。",
    };
  const why = grades.map((g) => g.reason).join(" / ");
  const target = grades.map((g) => g.criterion).join(" ");
  const category = [
    [/确认|授权|重试|重复|拒绝/, 1],
    [/日期|截止|天数|期限/, 2],
    [/回执|查单|查过|详情/, 3],
    [/汇总|导出/, 5],
    [/定时|周期/, 8],
    [/清单|追问|补充/, 4],
  ].find(([re]) => re.test(target))?.[1];
  if (grades.every((g) => g.level === "质量诊断"))
    return {
      cat: "质量诊断",
      why,
      fix: "人工核对非阻断项，保留原始轮次结论。",
    };
  return {
    cat: category == null ? "未满足验收条件" : report.cats[category][0],
    why,
    fix:
      category == null
        ? "对照原题预期与实际结果逐项复核。"
        : report.cats[category][2],
  };
}
export function summarize(dir, plan) {
  const raw = load(dir + "/result.json"),
    all = raw.results.results;
  const run = {
    ...plan,
    evalId: raw.evalId,
    rows: [],
    issues: [],
    review: {},
    sample: sample(
      plan.cases.map((q) => q.id),
      plan.rate,
      plan.id,
    ),
  };
  if (all.length !== plan.cases.length * plan.k)
    throw Error("结果不完整，已保留运行目录");
  for (const q of plan.cases) {
    const records = all
      .filter((t) => t.vars.caseId === q.id)
      .sort((a, b) => a.repeatIndex - b.repeatIndex);
    if (records.length !== plan.k) throw Error(q.id + " 轮次不完整");
    const row = {
      id: q.id,
      title: q.title,
      tier: q.tier,
      hash: q.hash,
      scene: q.scene,
      total: plan.k,
      good: 0,
      veto: 0,
      errors: 0,
      ms: 0,
      tokens: 0,
      rounds: [],
    };
    records.forEach((r, i) => {
      const round = i + 1,
        m = r.response?.metadata || {},
        grades = m.grades || [],
        failed = grades.filter((g) => !g.pass);
      if ((r.repeatIndex ?? 0) !== i) throw Error(q.id + " 轮次重复");
      const error =
        !grades.length ||
        r.failureReason === 2 ||
        /Custom function threw error/.test(r.error || "") ||
        r.response?.error
          ? String(r.error || r.response?.error || "缺少判分").slice(0, 350)
          : "";
      const ok = !!r.success && !error;
      row.good += Number(ok);
      row.veto += Number(failed.some((g) => g.level === "一票否决"));
      row.errors += Number(!!error);
      row.tokens += [...(m.usage || []), m.judgeUsage].reduce(
        (s, u) => s + (u?.total_tokens || 0),
        0,
      );
      row.ms += m.ms || r.latencyMs || 0;
      row.rounds.push({
        ok,
        error,
        ms: m.ms || r.latencyMs,
        output: r.response?.output || "",
        grades,
        dir: m.run,
      });
      if (!ok || failed.length) {
        const fact = known.get(plan.id + q.id + "-" + round);
        run.issues.push({
          id: q.id,
          round,
          keys: failed.map((g) => g.key),
          verified: !!fact,
          ...(fact ||
            infer(
              failed,
              error || (!failed.length ? "Promptfoo 断言未通过" : ""),
            )),
        });
      }
    });
    run.rows.push(row);
  }
  return run;
}
export function histories() {
  return history.map((id, i) => {
    const dir = base + ".runs/" + id,
      suite = i ? "v2.2" : "v2.1";
    const plan = load(dir + "/plan.json");
    const cases = i
      ? read(dir + "/评测集.jsonl")
          .trim()
          .split("\n")
          .map((line) => enrich(JSON.parse(line)))
      : original.map((q) => enrich(q, suite));
    return summarize(dir, {
      id,
      suite,
      cases,
      kind: "历史全量",
      version: i === 2 ? "3.1" : "3.0",
      name: ["3.0 首次摸底", "3.0 重建基线", "3.1 回归评测"][i],
      date: plan.start,
      k: 3,
      rate: 10,
      judge:
        plan.judgeModel ||
        load(dir + "/result.json").results.results[0].response.metadata
          .judgeModel,
      changes: [
        "首次摸底，沿用 v2.1 判据。",
        "35 题调整了预置、判据或模拟步骤，按 v2.2 重新建立基线。",
        changes31,
      ][i],
      baseline: i === 2 ? history[1] : null,
    });
  });
}
