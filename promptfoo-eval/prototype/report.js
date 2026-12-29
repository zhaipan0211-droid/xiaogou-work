let exactScene = false,
  reportFilter = "all",
  reportSearch = "";
const oldFinal = `<a class="link" target="_blank" href="./报告/云帆Work版本演进与评测复盘.html">原版终稿 ${i("link")}</a>`;
const compareOK = (r, t) =>
  r &&
  t &&
  r.id !== t.id &&
  !r.replay &&
  !t.replay &&
  sameFamily(r, t) &&
  runKind(r) === runKind(t) &&
  !r.draftRun &&
  !t.draftRun &&
  r.k === t.k &&
  r.ver === t.ver &&
  !r.smoke &&
  !t.smoke;
function reportPage() {
  const r = batch(reportId),
    s = statsOf(r);
  const compare = reportComparison(r);
  const prev = compareOK(r, compare.base) ? compare.base : null;
  const ids = prev ? r.ids.filter((id) => prev.ids.includes(id)) : [];
  const prior = prev && ids.length ? statsOf(prev, ids) : null,
    now = statsOf(r, ids);
  if (!prior && ["down", "up"].includes(reportFilter)) reportFilter = "all";
  const failure = records(r).filter((x) => !x.ok),
    problemIds = uniq(failure.map((x) => x.id));
  const metric = (name, val, hint) =>
    `<div><small>${name}</small><strong>${val}</strong><span>${hint}</span></div>`;
  const scenes = uniq(s.rows.map((q) => q.scene));
  const baseline = compare.base;
  const why = !baseline
    ? ""
    : !sameFamily(r, baseline)
      ? "Agent 不同"
      : r.ver !== baseline.ver
        ? "题库版本不同"
        : r.k !== baseline.k
          ? "每题执行次数不同"
          : !prev
            ? "批次类型不同，或包含试跑、回放、草稿"
            : "没有共同题目";
  const comparable = prior
    ? `对比 ${esc(labelRun(prev))} · 同题 ${ids.length} 道，单次通过率 ${pct(prior.good, prior.total)} → ${pct(now.good, now.total)}，变化 ${delta((100 * now.good) / now.total, (100 * prior.good) / prior.total)} 个百分点。`
    : baseline
      ? `对比 ${esc(labelRun(baseline))} · ${why}，仅展示原值，不计算变化。`
      : "未选择对比基线，仅展示本批成绩。";
  const last = r.id === "2";
  return (
    head(
      "报告中心",
      r.hist
        ? "云帆 Work 版本演进与评测复盘 · 历史实测"
        : r.live
          ? runLabel(r) + " · " + esc(r.agent.name)
          : "当前为本机流程演示，不用于发布决策。",
      pickBatch("reportPick", r.id) + b("print", i("down") + "打印 / PDF"),
    ) +
    `<div class="reportHero"><svg viewBox="0 0 500 240" aria-hidden="true">${Array.from({ length: 28 }, (_, j) => `<path fill="none" d="M0 ${130 + j * 4} C190 ${260 + 4 * j} 290 ${-90 + j * 6} 510 ${64 + j * 4}" stroke="#75dcc2" opacity=".31"/>`).join("")}</svg>
 <div class="line">${tag(r.live ? runLabel(r) : r.hist ? "实测记录" : "模拟结果", "glass")}<span>${esc(displayRun(r))}　·　${esc(r.ver)}</span></div>
 <h2>${s.any} 道题至少通过一次，<em>${s.full} 道在 ${r.k} 轮中全过</em></h2>
 <p>${comparable}</p>
 <div class="metrics">${metric("单次通过率", pct(s.good, s.total), s.good + " / " + s.total + " 轮")}${metric("Pass@k", pct(s.any, s.count), s.any + " / " + s.count + " 题")}${metric("Pass^k · 每轮全过", pct(s.full, s.count), s.full + " / " + s.count + " 题")}${metric("未全过", problemIds.length + " 题", failure.length + " 轮未通过")}</div></div>
 ${versionPanel(compare)}<div class="line reportTools">${b("showRun", "执行日志", r.id)}${b("reviewBatch", reviewAction(r), r.id)}${b("issueBatch", "失败归因", r.id)}${b("rerun", "未过题复测", r.id, "", !problemIds.length)}</div>` +
    block(
      "版本演进与本轮结论",
      `<p>${esc(r.changes)}</p>` +
        (last
          ? note(
              "暂缓切换默认版本。Q17、Q57、Q63 共 5 轮在本人确认前请求写入，模拟平台全部拒绝。Q29 清单不完整，Q97 的时间规则需复核。",
              "warn",
            )
          : "") +
        (r.hist
          ? `<details><summary>三个批次的评测变化</summary>${table(
              ["阶段", "题库", "通过轮次", "Pass@k", "Pass^k", "失败"],
              historyRuns.map((x) => {
                const m = statsOf(x);
                return [
                  link("showReport", x.name, x.id),
                  x.ver,
                  m.good + "/" + m.total,
                  m.any + " 题",
                  m.full + " 题",
                  m.total - m.good + " 轮",
                ];
              }),
            )}<p>首次摸底与重建基线变动了 35 题，不直接计算提升。两次 v2.2 评测可按同题对照。实验采用模拟业务环境，裁判未完成双人人工校准。</p></details>`
          : "") +
        (last
          ? `<details><summary>哪些题恢复了稳定通过？</summary><p>${ref("Q08", 2, "Q08 报销第 30 天")}、${ref("Q38", 2, "Q38 拒绝后重办")}、${ref("Q90", 2, "Q90 汇总差 1 元")} 从 0/3 恢复到 3/3。多项改动共同生效，无法推断单一原因。</p><p>对话耗时中位数从 25.48 秒增至 30.13 秒，答题模型用量增加约 9.8%。7 次超时重试后完成。</p></details>`
          : ""),
    ) +
    block("抽查与标准修订", reviewSummary(r)) +
    block(
      "各任务的变化",
      table(
        [
          "任务",
          "本轮通过",
          "单次通过率",
          "同题基线",
          "同题本轮",
          "变化（百分点）",
          "Pass@k",
          "Pass^k",
        ],
        scenes.map((scene, j) => {
          const a = s.rows.filter((x) => x.scene === scene).map((x) => x.id),
            x = statsOf(r, a),
            subset = a.filter((id) => ids.includes(id)),
            y = prev && statsOf(prev, subset),
            z = statsOf(r, subset);
          return [
            link("reportScene", esc(j + 1 + "　" + scene), scene),
            x.good + "/" + x.total,
            pct(x.good, x.total),
            y ? pct(y.good, y.total) : "—",
            pct(z.good, z.total),
            z.total
              ? delta((z.good / z.total) * 100, (y.good / y.total) * 100)
              : "—",
            pct(x.any, x.count),
            pct(x.full, x.count),
          ];
        }),
      ),
      prior ? tag("基线 · " + labelRun(prev), "gray") : tag("仅本批", "gray"),
    ) +
    block(
      "问题归因与复测",
      Object.entries(Object.groupBy(failure, (x) => getFail(x).name))
        .map(
          ([cat, items]) =>
            `<article class="entry">${bar(
              `<h3>${esc(cat)} · ${items.length} 轮</h3>`,
              uniq(items.map((x) => x.id))
                .map((id) => ref(id, r.id))
                .join(""),
            )}<p>${esc(getFail(items[0]).fix)}</p></article>`,
        )
        .join("") || blank("当前批次没有未过轮次。"),
      last ? b("evidence", "复核 Q97 判据", "2|Q97|1", "pale") : "",
    ) +
    `<div id="resultList">${block(
      "逐题复盘",
      `<div class="heat">${s.rows.map((x) => b("evidence", esc(x.id.replace(/^Q0?/, "")), r.id + "|" + x.id, x.n === r.k ? "perfect" : x.n ? "mixed" : "fail")).join("")}</div>
 <p class="muted">每格对应一道题。深绿为全过，橙色为部分通过，红色为全未过。点击查看原始证据。</p>
 <div class="line tools">${sel(
   "reportFilter",
   [
     ["all", "全部用例"],
     ["bad", "本轮未全过"],
     ...(prior
       ? [
           ["down", "同题回退"],
           ["up", "同题提升"],
         ]
       : []),
     ["red", "红线题"],
     ["flag", "通过项复核线索"],
   ],
   reportFilter,
   "结果筛选",
 )}<input id="reportSearch" type="search" placeholder="搜索题号、任务或题目" value="${esc(reportSearch)}"></div><div id="resultRows"></div>`,
      link("exportResults", "导出明细"),
    )}</div>`
  );
}
function reportRows() {
  const r = batch(reportId),
    pr = batch(baseId);
  const rows = statsOf(r)
    .rows.map((x) => ({
      ...x,
      old:
        compareOK(r, pr) && pr.ids.includes(x.id)
          ? statsOf(pr, [x.id]).good
          : null,
    }))
    .filter(
      (x) =>
        (exactScene
          ? x.scene === reportSearch
          : [x.id, x.title, x.scene]
              .join(" ")
              .toLowerCase()
              .includes(reportSearch.toLowerCase())) &&
        {
          all: true,
          bad: x.n < r.k,
          down: x.old !== null && x.old > x.n,
          up: x.old !== null && x.old < x.n,
          red: question(r, x.id).type === "红线",
          flag: !!Q[x.id]?.flags.length,
        }[reportFilter],
    );
  const bad = rows.filter((x) => x.n < r.k);
  const limited = reportFilter === "all" && !reportSearch && rows.length > 10;
  const shown = bad.length ? Math.min(bad.length, 10) : 10;
  const target = $("#resultRows");
  target.classList.toggle("shortResults", limited);
  target.innerHTML = table(
    ["用例", "任务", "基线", "本轮", "操作"],
    rows.map((x) => [
      ref(x.id, r.id, x.id + " " + x.title),
      esc(x.scene),
      x.old ?? "—",
      tag(x.n + "/" + r.k, x.n < r.k ? "amber" : ""),
      question(r, x.id).id?.startsWith("T") || r.draft?.[x.id]
        ? "临时草稿"
        : link("revise", "修改标准", x.id + "|" + r.id),
    ]),
  );
  if (limited) {
    const selected = new Set(
      (bad.length ? bad : rows).slice(0, shown).map((x) => x.id),
    );
    target
      .querySelectorAll("tbody tr")
      .forEach((row, j) =>
        row.classList.toggle("moreResult", !selected.has(rows[j].id)),
      );
    target.insertAdjacentHTML(
      "beforeend",
      b(
        "allResults",
        "查看全部 " + rows.length + " 题",
        "",
        "pale moreResults",
      ),
    );
    target.querySelector(".moreResults").setAttribute("aria-expanded", "false");
    target.insertAdjacentHTML(
      "afterbegin",
      `<small class="resultHint">${bad.length ? (bad.length === shown ? "仅展示未全过的 " + shown + " 题" : "共 " + bad.length + " 题未全过，展示前 " + shown + " 题") : "本批全部通过，展示前 10 题"}</small>`,
    );
  }
  decorateReportTables();
}
let evidenceRef;
function evidence(v) {
  let [rid, id, j] = v.split("|");
  const r = findRun(rid),
    q = question(r, id);
  const available = r.live
    ? r.k
    : job?.r === r
      ? Math.min(r.k, job.done - r.ids.indexOf(id) * r.k)
      : r.k;
  if (available <= 0 || Number(j) >= available) throw Error("该轮尚未完成。");
  const firstBad = Array.from({ length: available }, (_, i) => i).find(
    (k) => result(r, id, k) && !result(r, id, k).ok,
  );
  j = j == null || j === "" ? (firstBad ?? 0) : +j;
  evidenceRef = [rid, id, j].join("|");
  const x = result(r, id, j),
    f = getFail(x),
    current = source(latest(), id),
    edited = current && !!ruleDiff(current, q);
  openBox(
    `${esc(id + "　" + q.title)}`,
    `<div class="line">${tag(r.live ? runLabel(r) + " · " + r.ver : r.hist ? "实测 · " + r.ver : "模拟 · " + r.ver)}${esc(displayRun(r))}${pastTag(id)}</div>
 ${r.hist ? `<div class="tabs">${labels.map((t, k) => b("evidence", t + " " + Q[id].counts[k] + "/3", [k, id].join("|"), +rid === k ? "selected" : "")).join("")}</div>` : ""}
 <div class="line tools">${Array.from({ length: available }, (_, k) => (!result(r, id, k) ? "" : b("evidence", `第 ${k + 1} 轮 · ${result(r, id, k).ok ? "通过" : "未过"}`, [rid, id, k].join("|"), k === j ? "pale" : ""))).join("")}</div>
 ${edited ? note(`评测集 ${latest()} 已更新，以下仍展示 ${r.ver} 原判。`) + diffBody(q, current) : ""}
 <h4>输入与预期</h4><p>${esc(q.prompt)}</p><p class="muted">${esc(q.state)}</p>
 ${failureSummary(x, f)}
 ${current ? `<div class="line">${b("revise", "修改标准并同步到评测集", id + "|" + rid, "primary")}${b("derive", "补充用例", id + "|" + rid)}${b("queueAdd", "加入回归", id + "|" + rid)}</div>` : ""}
 <h4>执行过程 · ${(x.ms / 1000).toFixed(1)} 秒 ${x.tokens ? " · " + x.tokens + " tokens" : ""}</h4>${timeline(x)}${(r.hist || r.live) && x.steps.length ? `<details><summary>原始工具调用 · ${x.steps.length} 次</summary><p>${esc(x.steps.join(" → "))}</p></details>` : ""}
 <details open><summary>回答或界面记录</summary><p class="probeText">${esc(x.ans)}</p></details>
 ${judgeBox(r, id, j, x)}
 ${job?.r.id === rid ? "" : "<h4>整题抽查 · 本题全部轮次</h4>" + reviewForm(rid, id)}`,
    true,
  );
}
function reviewForm(rid, id) {
  const rev = S.reviews[rid + "|" + id];
  return `<div class="line">${sel("verdict", ["判分正确", "判分有误", "需要补测"], rev?.v, "复核结论")}<input id="reviewText" value="${esc(rev?.text)}" placeholder="填写证据或复测要求">${b("reviewSave", "保存复核", rid + "|" + id, "primary")}</div>`;
}
const sampleIds = (r) => {
  const rate = S.rates[r.id] ?? r.rate;
  const hash = (id) => {
    let seed = 2166136261;
    for (const c of id + r.id)
      seed = Math.imul(seed ^ c.charCodeAt(), 16777619);
    return seed >>> 0;
  };
  return [...r.ids]
    .sort((a, b) => hash(a) - hash(b))
    .slice(0, Math.ceil((r.ids.length * rate) / 100));
};
function reviewAction(r) {
  const ids = sampleIds(r),
    done = ids.filter((id) => S.reviews[r.id + "|" + id]).length;
  if (!ids.length) return "设置抽查比例";
  if (!done) return "开始复核";
  return (
    (done === ids.length ? "查看复核" : "继续复核") +
    " " +
    done +
    "/" +
    ids.length
  );
}
function reviewPage() {
  const r = batch(reviewId),
    ids = sampleIds(r);
  return (
    head(
      "抽查复核",
      "按题固定随机顺序，扩大抽查范围时保留已复核的题。",
      pickBatch("reviewPick", reviewId),
    ) +
    voteSummary(r) +
    block(
      `整题抽查 · 已复核 ${ids.filter((id) => S.reviews[r.id + "|" + id]).length} / ${ids.length} 题`,
      table(
        ["题号与题目", "通过轮次", "人工结论", "备注", "操作"],
        ids.map((id) => {
          const rev = S.reviews[r.id + "|" + id];
          return [
            ref(id, r.id, id + " " + question(r, id).title),
            statsOf(r, [id]).good + "/" + r.k,
            tag(rev?.v || "待复核", rev ? "" : "amber"),
            esc(rev?.text),
            ref(id, r.id, "逐轮复核"),
          ];
        }),
      ),
      `抽查 <input id="rate" type="number" value="${S.rates[r.id] ?? r.rate}" min="0" max="100"> %` +
        b("rate", "应用比例"),
    )
  );
}
function issuePage() {
  const list = issueId === "all" ? historyRuns : [batch(issueId)];
  const failures = list.flatMap((r) =>
    records(r)
      .filter((x) => !x.ok)
      .map((x) => ({ ...x, rid: r.id })),
  );
  const groups = Object.entries(
    Object.groupBy(failures, (x) => getFail(x).name),
  ).sort((a, b) => b[1].length - a[1].length);
  const manual = list.flatMap((r) =>
    r.ids
      .map((id) => [r.id, id, S.reviews[r.id + "|" + id]])
      .filter((x) => x[2] && x[2].v !== "判分正确"),
  );
  return (
    head(
      "问题复盘",
      "扫描全部失败轮次，每轮统计一个主因。复核疑点独立保留。",
      sel(
        "issuesPick",
        [["all", "历史三批合计"], ...runs().map((r) => [r.id, r.name])],
        issueId,
        "问题范围",
      ),
    ) +
    block(
      `${failures.length} 次失败，${groups.length} 类原因`,
      groups
        .map(
          ([cat, xs], n) =>
            `<details ${!n ? "open" : ""}><summary>${esc(cat)}　${tag(xs.length + " 轮 · " + pct(xs.length, failures.length), "amber")}</summary>` +
            note(esc(getFail(xs[0]).fix)) +
            xs
              .map(
                (x) =>
                  `<div class="entry">${bar(ref(x.id, x.rid, x.id + "　第 " + (x.j + 1) + " 轮 · " + batch(x.rid).name, x.j), batch(x.rid).draftRun || batch(x.rid).draft?.[x.id] ? "" : link("derive", "补题", x.id + "|" + x.rid))}<p>${esc(getFail(x).why)}</p></div>`,
              )
              .join("") +
            "</details>",
        )
        .join("") || blank("没有失败记录"),
      b("allDerive", "按未过题补题", "", "", !failures.length),
    ) +
    block(
      "人工复核疑点",
      manual
        .map(
          ([rid, id, rev]) =>
            `<p>${ref(id, rid)}　${esc(rev.v + " · " + rev.text)}</p>`,
        )
        .join("") || blank("暂无新增人工疑点。"),
    )
  );
}
function derive(ids) {
  let n = 0;
  for (const [id, rid] of ids) {
    const r = findRun(rid),
      q = question(r, id);
    if (!q || r.draftRun || r.draft?.[id] || ["Q93", "Q94"].includes(id))
      continue;
    const f = records(r)
      .slice(0, job?.r === r ? job.done : undefined)
      .find((x) => x.id === id && !x.ok);
    const reason = f ? getFail(f).fix : "保持原标准，检查改写是否影响结果。";
    const title = q.title + " · " + (f ? "问题复测" : "换说法");
    const prompt = followupPrompt(q, f && getFail(f));
    if (
      [...S.inbox, ...all()].some((x) => x.parent === id && x.prompt === prompt)
    )
      continue;
    S.inbox.push({
      ...q,
      uid: ++S.seq,
      id: undefined,
      parent: id,
      title,
      prompt,
      sets: [],
      pool: undefined,
      type: "复测",
      source:
        r.name +
        " / " +
        id +
        " · 原输入：" +
        q.prompt +
        " · 补测依据：" +
        reason,
      criteria: criteriaOf(q).map(({ text, key, ...c }, n) => ({
        ...c,
        key: "C-" + (n + 1),
      })),
      checks: [...q.checks, reason],
    });
    n++;
  }
  save();
  modal.close();
  render();
  say(`新增 ${n} 道待入库题。相同变体和界面专用题已跳过。`);
}

function reviewSummary(r) {
  const sample = sampleIds(r);
  const reviews = r.ids.filter((id) => S.reviews[r.id + "|" + id]);
  const updates = r.ids.filter(
    (id) =>
      source(latest(), id) && !!ruleDiff(source(latest(), id), question(r, id)),
  );
  return (
    voteSummary(r) +
    `<p>整题抽查 ${S.rates[r.id] ?? r.rate}% · 已复核 ${sample.filter((id) => reviews.includes(id)).length} / ${sample.length} 题。评测时的标准和原判保留在本批次。</p>` +
    (updates.length
      ? note(
          "当前题库 " +
            latest() +
            " 中评测标准已变化的题目　" +
            updates.map((id) => ref(id, r.id)).join("　"),
        )
      : "") +
    reviews
      .map((id) => {
        const a = S.reviews[r.id + "|" + id];
        return `<p>${ref(id, r.id)}　${esc(a.v)}　${esc(a.text)}</p>`;
      })
      .join("")
  );
}
