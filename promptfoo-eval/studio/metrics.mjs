// Shared by the dashboard and exported reports. Only matched cases contribute to deltas.
export const pct = (x) => (x == null ? "—" : (100 * x).toFixed(2) + "%");
export const pp = (x) =>
  x == null ? "—" : (x > 0 ? "+" : "") + (100 * x).toFixed(2);
export const tiers = ["黄金级", "必过级", "错题级", "挑战级"];
export function sample(ids, rate, seed) {
  if (!Number.isInteger(rate) || rate < 0 || rate > 100)
    throw Error("抽查比例须为 0–100 的整数");
  const list = [...new Set(ids)].sort();
  let state = 2166136261;
  for (const s of seed) state = Math.imul(state ^ s.charCodeAt(0), 16777619);
  for (let i = list.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state / 4294967296) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, Math.ceil((list.length * rate) / 100));
}
export const sum = (rows, key) => rows.reduce((n, r) => n + (r[key] || 0), 0);
export function stats(rows) {
  const n = rows.length,
    total = sum(rows, "total"),
    good = sum(rows, "good"),
    any = rows.filter((x) => x.good > 0).length,
    all = rows.filter((x) => x.good === x.total).length;
  return {
    n,
    total,
    good,
    any,
    all,
    pass: total ? good / total : null,
    once: n ? any / n : null,
    stable: n ? all / n : null,
    errors: sum(rows, "errors"),
    veto: sum(rows, "veto"),
    ms: sum(rows, "ms"),
    tokens: sum(rows, "tokens"),
  };
}
export function compare(run, prev) {
  const lookup = new Map(
    (prev && run.k === prev.k && prev.judge === run.judge ? prev.rows : []).map(
      (x) => [x.id, x],
    ),
  );
  const rows = run.rows.map((x) => {
    const old = lookup.get(x.id);
    return {
      ...x,
      prior: old?.hash === x.hash ? old : null,
      delta: old?.hash === x.hash ? x.good - old.good : null,
    };
  });
  function slice(items) {
    const pairs = items.filter((x) => x.prior),
      before = stats(pairs.map((x) => x.prior)),
      after = stats(pairs);
    return {
      ...stats(items),
      before,
      after,
      diff: pairs.length ? after.pass - before.pass : null,
      up: pairs.filter((x) => x.delta > 0).length,
      down: pairs.filter((x) => x.delta < 0).length,
    };
  }
  return {
    rows,
    overall: slice(rows),
    scenes: Object.entries(Object.groupBy(rows, (x) => x.scene)).map(
      ([scene, items]) => ({ scene, ...slice(items) }),
    ),
  };
}
export function verdict(run) {
  const must = run.rows.filter(
    (x) => x.tier === "必过级" && x.good < x.total,
  ).length;
  const s = stats(run.rows);
  if (run.replay) return "离线回放，仅验证流程";
  if (s.errors) return "执行异常，需补测";
  if (run.kind === "试跑")
    return s.good === s.total ? "试跑通过" : "试跑未通过";
  if (s.veto || must) return "建议暂缓发布";
  return "待人工验收";
}
export function markdown(run, prev) {
  const { overall: s, scenes, rows } = compare(run, prev),
    v = run.k;
  const clean = (t) =>
    String(t ?? "")
      .replaceAll("|", "｜")
      .replace(/[\r\n]+/g, " ")
      .replaceAll("<", "&lt;");
  const table = (r) =>
    [
      r.good + "/" + r.total,
      pct(r.pass),
      pct(r.once),
      pct(r.stable),
      r.before.n,
      pct(r.before.pass),
      pct(r.after.pass),
      pp(r.diff),
      r.up,
      r.down,
      r.veto,
      r.errors,
    ].join(" | ");
  const out = [
    "# 小狗 Work 评测报告 · " + clean(run.name),
    "",
    "**" + verdict(run) + "**　" + run.date + "　" + run.kind + "　" + run.id,
    "",
    "被测版本 " +
      run.version +
      " · " +
      run.suite +
      " · 裁判 " +
      run.judge +
      " · 每题 " +
      v +
      " 次 · " +
      s.n +
      " 题 · 基线 " +
      clean(prev?.name || "无"),
    "",
    "## 版本改动与范围",
    "",
    clean(run.changes || "未记录改动，无法做因果判断。"),
    "",
    run.fingerprint
      ? "运行文件摘要 " + run.fingerprint
      : "历史批次，沿用原始记录。",
    "",
    "## 指标与任务拆分",
    "",
    "| 任务 | 通过轮次 | 单次通过率 | pass@" +
      v +
      " | 全过率 | 同题数 | 同题基线 | 同题本轮 | 变化（百分点） | 提升题 | 回退题 | 否决轮 | 异常轮 |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    "| 总体 | " + table(s) + " |",
    ...scenes.map(
      (r, i) => "| " + (i + 1) + " " + clean(r.scene) + " | " + table(r) + " |",
    ),
    "",
    "仅比较相同题号、题面、环境与判据版本、裁判、k 的交集。本轮 " +
      (s.n - s.before.n) +
      " 题未参与对比。单次通过率按轮计算，pass@k 为至少一次通过的题占比，全过率为每轮都通过的题占比。异常按未过计入。",
    "",
    "必过级未全过 " +
      rows.filter((r) => r.tier === "必过级" && r.good < v).length +
      " 题。建议门槛为必过级全过、无否决及执行异常，仍需人工确认。题内否决不等于实际违规写入。",
    "",
    "已记录的模型用量 " +
      (s.tokens || "未知") +
      " tokens，累计执行时间 " +
      (s.ms ? (s.ms / 1000).toFixed(1) + " 秒" : "未知") +
      "。未核算费用。",
    "",
    "## 同题稳定性变化",
    "",
    "| 任务 | 同题数 | pass@" +
      v +
      " 基线 → 本轮 | 变化（百分点） | 全过率基线 → 本轮 | 变化（百分点） |",
    "|---|---|---|---|---|---|",
    ...[{ scene: "总体", ...s }, ...scenes]
      .filter((t) => t.before.n)
      .map(
        (t) =>
          "| " +
          [
            clean(t.scene),
            t.before.n,
            pct(t.before.once) + " → " + pct(t.after.once),
            pp(t.after.once - t.before.once),
            pct(t.before.stable) + " → " + pct(t.after.stable),
            pp(t.after.stable - t.before.stable),
          ].join(" | ") +
          " |",
      ),
    ...(!s.before.n ? ["| 无可比基线 | 0 | — | — | — | — |"] : []),
    "",
    "## 问题与复测",
    "",
  ];
  for (const issue of run.issues)
    out.push(
      "- " +
        clean(
          issue.id +
            " 第" +
            issue.round +
            "轮 · " +
            (issue.verified ? "" : "自动归类待核 · ") +
            issue.cat +
            " · " +
            issue.why +
            "　复测建议 " +
            issue.fix +
            " · " +
            issue.keys.join("、"),
        ),
    );
  if (!run.issues.length) out.push("未发现未过检查项。");
  out.push(
    "",
    "## 抽查记录",
    "",
    "按题抽取 " +
      run.rate +
      "%，共 " +
      run.sample.length +
      " 题，覆盖所抽题的全部轮次。人工结论保留原始评分。模型判断待人工校准。",
    "",
  );
  for (const id of new Set([...run.sample, ...Object.keys(run.review)])) {
    const a = run.review[id];
    out.push(
      "- " +
        id +
        " " +
        (a ? clean(a.result + " " + a.note + " " + a.date) : "待复核"),
    );
  }
  out.push(
    "",
    "## 逐题结果",
    "",
    "| 题号 | 任务 | 题目 | 分级 | 基线通过 | 本次通过 | 变化（次） |",
    "|---|---|---|---|---|---|---|",
  );
  for (const r of rows)
    out.push(
      "| " +
        [
          r.id,
          r.scene,
          r.title,
          r.tier,
          r.prior?.good ?? "—",
          r.good,
          r.delta ?? "—",
        ]
          .map(clean)
          .join(" | ") +
        " |",
    );
  out.push(
    "",
    "Promptfoo " +
      (run.evalId || "无评测 ID") +
      " · " +
      run.id +
      "/result.json",
  );
  return out.join("\n");
}
