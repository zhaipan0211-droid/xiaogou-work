let compareAnchor = "",
  includeOthers = false,
  comparison = null,
  compareMetric = "rate",
  choosingVersions = false;
const labelRun = (r) => (r.hist ? "小狗 Work · " + r.name : displayRun(r));
const scoreMetric = (s) =>
  compareMetric === "rate"
    ? s.good / s.total
    : compareMetric === "once"
      ? s.any / s.count
      : s.full / s.count;
const percentValue = (v) => (v * 100).toFixed(2) + "%";
function defaultBaseId(anchor) {
  const all = runs();
  return (
    all
      .slice(all.findIndex((r) => r.id === anchor.id) + 1)
      .find(
        (r) =>
          compareOK(anchor, r) && anchor.ids.some((id) => r.ids.includes(id)),
      )?.id || ""
  );
}
function reportComparison(anchor) {
  if (compareAnchor !== anchor.id) {
    comparison = null;
    includeOthers = choosingVersions = false;
    compareAnchor = anchor.id;
  }
  const options = runs()
    .filter((x) => includeOthers || sameFamily(anchor, x))
    .slice()
    .reverse();
  const active =
    comparison ||
    (options.some(
      (r) =>
        compareOK(anchor, r) && r.ids.some((id) => anchor.ids.includes(id)),
    )
      ? options
          .filter(
            (x) =>
              !x.smoke &&
              x.id !== anchor.id &&
              sameFamily(x, anchor) &&
              runKind(x) === runKind(anchor),
          )
          .slice(-3)
          .map((x) => x.id)
          .concat(anchor.id)
      : [anchor.id]);
  if (baseId && !active.includes(baseId) && !comparison) active.push(baseId);
  const versions = options.filter((x) => active.includes(x.id));
  const base = versions.find((r) => r.id === baseId && r.id !== anchor.id);
  if (!base) baseId = "";
  return { anchor, options, versions, active, base };
}
function versionPanel({ anchor, options, versions, active, base }) {
  const single = versions.length === 1;
  if (single && !choosingVersions)
    return `<section class="panel comparePanel compactCompare">${bar("<h2>" + i("report") + " 多版本对比</h2>", b("chooseVersions", "选择其他批次", "", "ghost"))}</section>`;
  const labels = {
    rate: "单次通过率",
    once: "至少通过一次 · Pass@k",
    full: "每轮都通过 · Pass^k",
  };
  const scenes = uniq(
    versions.flatMap((r) => r.ids.map((id) => question(r, id).scene)),
  );
  const summary = versions.map((r) => {
    const s = statsOf(r),
      score = scoreMetric(s, r.k);
    const ids =
      compareOK(anchor, base) &&
      anchor.ids.some((id) => base.ids.includes(id)) &&
      compareOK(r, base)
        ? base.ids.filter((id) => r.ids.includes(id))
        : [];
    const change = ids.length
      ? 100 * (scoreMetric(statsOf(r, ids)) - scoreMetric(statsOf(base, ids)))
      : null;
    return { r, s, score, change, ids };
  });
  const cell = (r, scene) => {
    const ids = r.ids.filter((id) => question(r, id).scene === scene);
    if (!ids.length) return "—";
    const score = scoreMetric(statsOf(r, ids));
    return `<span class="paperScore">${percentValue(score)} · ${ids.length} 题</span><button type="button" class="compareCell" data-a="sceneBatch" data-v="${esc(r.id)}" data-task="${esc(scene)}" title="打开 ${esc(scene)} 的逐题结果"><span style="width:${score * 100}%"></span><b>${percentValue(score)}</b><small>${ids.length} 题</small></button>`;
  };
  return `<section class="panel comparePanel">${bar(
    `<h2>${i("report")} 多版本对比</h2>`,
    single
      ? b("chooseVersions", "收起", "", "ghost")
      : sel(
          "compareMetric",
          Object.entries(labels),
          compareMetric,
          "对比指标",
        ) +
          sel(
            "compareBase",
            [
              ["", "不对比"],
              ...versions
                .filter((r) => r.id !== anchor.id)
                .map((r) => [r.id, "基线 · " + labelRun(r)]),
            ],
            baseId,
            "对比基线",
          ),
  )}
 <label class="crossCompare"><input type="checkbox" id="crossCompare" ${includeOthers ? "checked" : ""}> 跨 Agent 展示原值</label><div class="versionChoices">${options.map((r) => `<label><input type="checkbox" data-compare="${esc(r.id)}" ${active.includes(r.id) ? "checked" : ""} ${r.id === anchor.id ? "disabled" : ""}>${esc(labelRun(r))}</label>`).join("")}</div>${
   single
     ? ""
     : `<p class="paperScore">${labels[compareMetric]}</p><div class="versionBars">${summary.map(({ r, score, change, ids }) => `<div class="versionRow">${link("showReport", esc(labelRun(r)), r.id)}<span class="barTrack"><i style="width:${score * 100}%"></i></span><b>${percentValue(score)}</b><small>${r.id === base?.id ? "基线" : change === null ? "仅展示原值" : `${delta(change, 0)} 个百分点 · ${ids.length} 题`}</small></div>`).join("")}</div>
 <small>只对同题库、同 k 的正式批次计算共同题目变化。回放和试跑不参与。</small>
 <details open><summary>任务变化与版本改动</summary>${table(
   [
     "任务",
     ...versions.map(
       (r) => `${esc(labelRun(r))}<small>${esc(r.ver)} · k=${r.k}</small>`,
     ),
   ],
   scenes.map((scene) => [esc(scene), ...versions.map((r) => cell(r, scene))]),
 )}
 <details><summary>各版本改了什么</summary>${versions.map((r) => `<p><b>${esc(labelRun(r))}</b>　${esc(r.changes)}</p>`).join("")}</details></details>`
 }</section>`;
}
document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.id === "crossCompare") {
    includeOthers = el.checked;
    if (!includeOthers) {
      comparison = null;
      if (baseId && !sameFamily(batch(reportId), batch(baseId))) baseId = "";
    }
  } else if (el.id === "compareMetric") compareMetric = el.value;
  else if (el.id === "compareBase") baseId = el.value;
  else if (el.dataset.compare != null) {
    const ids = $$("[data-compare]:checked").map((x) => x.dataset.compare);
    if (!ids.length) {
      el.checked = true;
      say("至少保留一个批次。");
      return;
    }
    comparison = ids;
    if (!ids.includes(baseId)) baseId = "";
    choosingVersions = true;
  } else return;
  const y = $(".comparePanel").getBoundingClientRect().top;
  const open = $(".comparePanel details")?.open;
  const index = $$("[data-compare]").indexOf(el);
  render();
  if (open != null && $(".comparePanel details"))
    $(".comparePanel details").open = open;
  const focus = el.id
    ? document.getElementById(el.id)
    : $$("[data-compare]")[index];
  focus?.focus({ preventScroll: true });
  scrollBy(0, $(".comparePanel").getBoundingClientRect().top - y);
});
