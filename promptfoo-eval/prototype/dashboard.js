let overviewId = "";
Object.assign(ico, {
  circleCheck:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7.8 12.3l2.9 2.9 5.7-6.1",
  target:
    "M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5m0 5 8-8m-3 3V4l3-2v3h3l-3 2z",
  alert:
    "M10.2 4a2 2 0 0 1 3.6 0l8.1 14a2 2 0 0 1-1.8 3H3.9a2 2 0 0 1-1.8-3zM12 9v4m0 3v.5",
  bell: "M18.5 9a6.5 6.5 0 0 0-13 0c0 5-2.5 5-2.5 8h18c0-3-2.5-3-2.5-8M10 20q2 3 4 0",
  calendar:
    "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M3 10h18M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1",
  caret: "m6 9 6 6 6-6",
});
const overviewName = (r) => (r.hist ? "云帆 Work · " + r.name : displayRun(r));
function dashboardHeader() {
  return `<div class="omni">${i("search", 18)}<input id="omniInput" type="search" autocomplete="off" placeholder="搜索用例、Agent 或评测报告" aria-label="搜索用例、Agent 或评测报告" aria-controls="omniMenu"><div id="omniMenu" hidden></div></div>
 <div class="dashTools">${S.queue.length || S.closedChecks.length ? b("queue", S.queue.length ? "待回归 " + S.queue.length : "回归记录", "", "ghost") : ""}<button type="button" class="ghost" data-a="help" data-v="" aria-label="使用说明" title="使用说明">${i("book")}<span>使用说明</span></button><div class="profile"><strong>PM</strong><span>我的工作区</span></div></div>`;
}
function omniResults(t) {
  const key = t.trim().toLowerCase(),
    menu = $("#omniMenu");
  menu.hidden = !key;
  if (!key) return;
  const groups = [
    [
      "测试用例",
      "dashCase",
      all().map((q) => [q.id, q.id + " · " + q.title, q.scene]),
    ],
    [
      "Agent",
      "dashAgent",
      agentList().map((a) => [a.id, agentName(a), a.owner]),
    ],
    [
      "评测报告",
      "showReport",
      runs().map((r) => [r.id, overviewName(r), r.ver]),
    ],
  ];
  menu.innerHTML =
    groups
      .map(([label, action, list]) => {
        const found = list.filter(([, name, extra]) =>
          (name + " " + extra).toLowerCase().includes(key),
        );
        return found.length
          ? `<small>${label} · ${found.length}</small>${found.map(([id, name]) => b(action, esc(name), id)).join("")}`
          : "";
      })
      .join("") || blank("未找到匹配结果");
}
document.addEventListener("input", (e) => {
  if (e.target.id === "omniInput") omniResults(e.target.value);
});
document.addEventListener("focusin", (e) => {
  if (e.target.id === "omniInput") omniResults(e.target.value);
  else if (!e.target.closest(".omni") && $("#omniMenu"))
    $("#omniMenu").hidden = true;
});
document.addEventListener("click", (e) => {
  if (!e.target.closest(".omni") && $("#omniMenu"))
    $("#omniMenu").hidden = true;
});
document.addEventListener("keydown", (e) => {
  if (!e.target.closest(".omni")) return;
  const menu = $("#omniMenu");
  if (e.key === "Escape") {
    e.preventDefault();
    $("#omniInput").focus();
    menu.hidden = true;
    return;
  }
  if (menu.hidden || e.isComposing) return;
  const list = $$("#omniMenu button");
  if (e.key === "Enter" && e.target.id === "omniInput") {
    e.preventDefault();
    list[0]?.click();
  }
  if (["ArrowDown", "ArrowUp"].includes(e.key)) {
    e.preventDefault();
    const idx = list.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1);
    (list[idx] || $("#omniInput")).focus();
  }
});
function dashboardAction(act, v, el) {
  switch (act) {
    case "dashCase":
      version = latest();
      query = pool = scope = "";
      checked.clear();
      go("bank");
      bankDetail(v);
      break;
    case "dashAgent":
      go("agents");
      const row = $$(".agentRow").find(
        (x) => x.querySelector("[data-agent]").value === v,
      );
      row?.classList.add("foundAgent");
      row?.scrollIntoView({ block: "center" });
      break;
    case "dashTask":
    case "dashReport":
      selectRun(v);
      baseId = dashboardBaseline(batch(v))?.id || "";
      reportFilter = "all";
      reportSearch = el.dataset.task || "";
      exactScene = act === "dashTask";
      go("report");
      if (exactScene) $("#resultRows").scrollIntoView({ block: "center" });
      break;
    default:
      return false;
  }
  return true;
}
const formalBatch = (r) =>
  (r.hist || r.live) && runKind(r) === "全量" && !r.draftRun;
function dashboardBaseline(r) {
  if (!formalBatch(r)) return;
  const list = runs(),
    ids = new Set(r.ids);
  return list
    .slice(list.indexOf(r) + 1)
    .find(
      (t) =>
        formalBatch(t) &&
        compareOK(r, t) &&
        (t.agent?.name || "云帆 Work") === (r.agent?.name || "云帆 Work") &&
        t.ids.length === ids.size &&
        t.ids.every((id) => ids.has(id)),
    );
}
function dashDelta(n, positive = true, unit = "") {
  const rounded = Number(n.toFixed(2));
  if (!rounded) return '<span class="dashSame">持平</span>';
  return `<span class="${n > 0 === positive ? "dashGood" : "dashBad"}">${n > 0 ? "↑" : "↓"} ${unit ? Math.abs(n).toFixed(2) : Math.abs(n)}${unit}</span>`;
}
function dashMetrics(r, s, t) {
  const card = (icon, name, value, sub, change, action) =>
    b(
      action,
      `<span class="dashGlyph">${i(icon, 24)}</span><span class="dashValue"><small>${name}</small><span><strong>${value}</strong>${change}</span></span><span class="dashHint">${sub}</span>`,
      r.id,
      "dashKpi",
    );
  const failed = s.total - s.good;
  return `<div class="dashMetrics">${card("circleCheck", "单次通过率", pct(s.good, s.total), `${s.good} / ${s.total} 轮通过`, t ? dashDelta(((s.good - t.good) * 100) / s.total, true, " 个百分点") : "", "dashReport")}${card("target", `至少一次通过<span class="passAt">Pass@k</span>`, pct(s.any, s.count), `${s.any} / ${s.count} 题通过`, t ? dashDelta(((s.any - t.any) * 100) / s.count, true, " 个百分点") : "", "dashReport")}${card("alert", "未通过轮次", failed + `<em> / ${s.total}</em>`, `${s.count - s.full} 道用例未全过`, t ? dashDelta(failed - (t.total - t.good), false) : "", "issueBatch")}</div>`;
}

function taskChart(r, s, prev, t) {
  const byId = new Map(t?.rows.map((q) => [q.id, q.n]));
  const groups = new Map();
  for (const q of s.rows) {
    if (!groups.has(q.scene))
      groups.set(q.scene, { name: q.scene, good: 0, total: 0, old: 0 });
    const g = groups.get(q.scene);
    g.good += q.n;
    g.total += r.k;
    g.old += byId.get(q.id) || 0;
  }
  const tasks = [...groups.values()].map((g) => ({
    ...g,
    now: (g.good * 100) / g.total,
    then: t ? (g.old * 100) / g.total : null,
  }));
  const min = Math.min(...tasks.flatMap((u) => [u.now, u.then ?? 100]));
  const step = [5, 10, 15, 20, 25].find((n) => 100 - 4 * n <= min);
  const y = (p) => ((100 - p) * 25) / step;
  const x = (j) => ((j + 0.5) * 100) / tasks.length;
  function curve(key) {
    let line = `M0 ${y(tasks[0][key])} H${x(0)}`;
    for (let j = 1; j < tasks.length; j++) {
      const mid = (x(j - 1) + x(j)) / 2;
      line += ` C${mid} ${y(tasks[j - 1][key])} ${mid} ${y(tasks[j][key])} ${x(j)} ${y(tasks[j][key])}`;
    }
    return line + " H100";
  }
  const now = curve("now");
  const axes = Array.from(
    { length: 5 },
    (_, j) =>
      `<div class="dashTick" style="top:${j * 25}%"><span>${100 - j * step}%</span></div>`,
  ).join("");
  const points = tasks
    .map(
      (
        u,
        j,
      ) => `<button type="button" class="dashPoint" data-a="dashTask" data-v="${esc(r.id)}" data-task="${esc(u.name)}" style="left:${(j * 100) / tasks.length}%;width:${100 / tasks.length}%;--dy:${y(u.now)}%" aria-label="${esc(u.name)} ${pct(u.good, u.total)}，打开逐题结果"><span class="dashDot"></span>${t ? `<span class="baseDot" style="top:${y(u.then)}%"></span>` : ""}<span class="xLabel">${esc(u.name)}</span>
 <span class="dashTip ${x(j) < 28 ? "tipStart" : x(j) > 72 ? "tipEnd" : ""}">${esc(u.name)}<br>本次 ${pct(u.good, u.total)} · ${u.good}/${u.total} 轮${t ? `<br>基线 ${pct(u.old, u.total)}` : ""}<br>点击查看用例 →</span></button>`,
    )
    .join("");
  const worst = tasks.reduce((a, u) => (a.now <= u.now ? a : u));
  const baseline = t
    ? `<span class="dashLegend oldLegend" title="${esc(overviewName(prev))}">基线 ${esc(prev.version)}</span>`
    : "";
  return `<section class="dashPanel taskChart">
 <div class="dashBetween"><h2>各任务通过率</h2>${b("dashReport", "查看报告 " + i("right", 14), r.id, "dashMore")}</div>
 <div class="dashKeys"><span class="dashLegend">本次 ${esc(r.version)}</span>${baseline}<small>${esc(r.ver)} · ${s.count} 题 × ${r.k} 轮</small></div>
 <div class="plotWindow"><div class="dashPlot" style="min-width:calc(${tasks.length} * var(--minTask,50px))">${axes}
 <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient id="areaGrad" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#685bff" stop-opacity=".22"/><stop offset="1" stop-color="#a89fff" stop-opacity=".015"/></linearGradient></defs>
 <path fill="url(#areaGrad)" d="${now} V100 H0Z"/>
 ${t ? `<path d="${curve("then")}" stroke="#a9a5ee" stroke-width="2" stroke-dasharray="5 5" vector-effect="non-scaling-stroke" fill="none"/>` : ""}
 <path d="${now}" fill="none" stroke="#574aff" stroke-width="2.8" vector-effect="non-scaling-stroke"/></svg>${points}</div></div>
 ${worst.now < 100 ? `<button class="dashInsight" data-a="dashTask" data-task="${esc(worst.name)}" data-v="${esc(r.id)}">${i("report", 18)}<span>通过率最低</span><strong>${esc(worst.name)} · ${pct(worst.good, worst.total)}</strong>${i("right", 15)}</button>` : `<div class="dashInsight">${i("circleCheck")}本批次所有任务均已通过</div>`}
 </section>`;
}
function stability(r, s) {
  const ratio = s.full / s.count;
  return `<section class="dashPanel stable">
 <div class="dashBetween"><h2>稳定通过率</h2><small>Pass^k · ${r.k} 轮全部通过</small></div>
 <div class="gauge">
 <svg viewBox="0 0 260 136" aria-hidden="true">
 <defs><linearGradient id="meterGrad"><stop stop-color="#a7a0ff"/><stop offset=".55" stop-color="#6457ff"/><stop offset="1" stop-color="#4638f3"/></linearGradient></defs>
 <path d="M20 130 A110 110 0 0 1 240 130" fill="none" stroke="#eeedff" stroke-width="37"/>
 <path d="M20 130 A110 110 0 0 1 240 130" fill="none" stroke="url(#meterGrad)" stroke-width="37" pathLength="100" stroke-dasharray="${100 * ratio} 100"/>
 <path d="M0 130H44" stroke="#392dc7" stroke-width="2.5" transform="rotate(${180 * ratio} 130 130)"/></svg>
 <strong>${pct(s.full, s.count)}</strong></div>
 <div class="gaugeKey">${b("dashReport", `<span></span>全部通过 <b>${s.full} 题</b>`, r.id)}${b("issueBatch", `<span></span>未全过 <b>${s.count - s.full} 题</b>`, r.id)}</div>
 </section>`;
}
function designBanner() {
  return `<section class="dashBanner">
 <svg viewBox="0 0 200 145" fill="none" aria-hidden="true">
 <defs><linearGradient id="fold" x2="1" y2="1"><stop stop-color="white"/><stop offset="1" stop-color="#9cceff"/></linearGradient></defs>
 <circle cx="134" cy="74" r="65" fill="#ffffff" opacity=".065"/><circle cx="134" cy="74" r="51" fill="#ffffff" opacity=".08"/>
 <path d="M-4 141C79 139 105 99 77 98S59 145 115 83" stroke="white" stroke-dasharray="4 5" stroke-width="2" opacity=".75"/>
 <path d="M70 59L181 20L150 111L119 81L103 97L101 71Z" fill="#2b2097" opacity=".32" transform="translate(1 8)"/>
 <path d="M71 57L181 19L103 71Z" fill="white"/>
 <path d="M103 71L181 19L113 76L104 98Z" fill="#afa9ff"/><path d="M104 98L113 76L127 83Z" fill="#8273ec"/>
 <path d="M113 76L181 19L151 110Z" fill="url(#fold)"/>
 <path d="M47 55l2 6 6 2-6 2-2 6-2-6-6-2 6-2zm55-41 2 6 6 2-6 2-2 6-2-6-6-2 6-2zm76 81 2 7 7 2-7 2-2 7-2-7-7-2 7-2z" fill="#fff"/>
 <circle cx="72" cy="30" r="3" fill="#ffde8e"/><circle cx="36" cy="108" r="3" fill="#8ff5de"/></svg>
 <h2>从需求生成用例</h2><p>粘贴 PRD，拆解场景与流程</p>${b("nav", "开始设计 " + i("arrow", 16), "design", "dashGreen")}</section>`;
}

function offerFirstReplay() {
  if (!online || workbench.results.length) return false;
  try {
    return !localStorage.getItem("meridian-replay-seen");
  } catch {
    return true;
  }
}
function homePage() {
  const list = runs(),
    r = batch(overviewId) || list.find(formalBatch) || list[0],
    s = statsOf(r);
  const prev = dashboardBaseline(r),
    t = prev ? statsOf(prev) : null;
  const disputed = sum(
    records(r).map(
      (x) =>
        (x.judges || []).filter((g) => g && g.rule != null && g.rule !== g.pass)
          .length,
    ),
  );
  const todo = (act, icon, name, count, unit, id = r.id) =>
    b(
      act,
      `${i(icon, 18)}<span>${name}</span><strong>${count} ${unit}</strong>${i("right", 15)}`,
      id,
      "dashTodo",
    );
  const recent = list
    .slice(0, 3)
    .map((x) => {
      const a = x === r ? s : statsOf(x);
      return `<div class="dashRecent"><span class="dashFile">${i("doc", 18)}</span><div>${b("dashReport", esc(overviewName(x)), x.id)}<small>${esc(x.date)}　·　${esc(x.ver)}　·　${a.count} 题 × ${x.k} 轮</small></div><strong>${pct(a.good, a.total)}</strong>${b("showRun", "日志", x.id, "dashMore")}</div>`;
    })
    .join("");
  return `<div class="dashboard">
 <div class="dashHeading"><div><h1><span>${i("home", 21)}</span>评测总览</h1><div class="dashTotals">${b("nav", agentList().length + " 个 Agent 版本", "agents")}${b("nav", all().length + " 道用例", "bank")}${b("nav", list.length + " 个批次", "history")}</div></div>
 <div class="dashControl"><div class="dashSelect">${i("calendar", 17)}${sel(
   "overviewBatch",
   list.map((x) => [x.id, overviewName(x) + " · " + x.ver]),
   r.id,
   "切换评测批次",
 )}${i("caret", 15)}</div>
 ${b("config", i("plus", 18) + "新建评测", "", "dashGreen")}</div></div>
 ${scopeBanner(r, list)}<div class="dashBoard">
 ${dashMetrics(r, s, t)}
 <div class="dashGrid">
 ${taskChart(r, s, prev, t)}
 <div class="dashRight">${designBanner()}${stability(r, s)}</div>
 <section class="dashPanel dashHistory"><div class="dashBetween"><h2>最近评测</h2>${b("nav", "全部记录 " + i("right", 14), "history", "dashMore")}</div>${recent}</section>
 <section class="dashPanel dashActions"><div class="dashBetween"><h2>需要关注</h2>${b("reviewBatch", "抽查复核 " + i("right", 14), r.id, "dashMore")}</div>
 ${todo("issueBatch", "issues", "未全过用例", s.count - s.full, "题")}${todo("disagree", "review", "规则与模型分歧", disputed, "项")}${todo("nav", "bank", "待入库草稿", S.inbox.length, "题", "bank")}</section>
 </div>
 <div class="dashFooter">${b("newAgent", i("plus", 16) + "接入 Agent", "", "ghost")}${offerFirstReplay() ? b("experience", i("play", 15) + "体验两题回放", "", "ghost") : ""}</div>
 </div></div>`;
}
