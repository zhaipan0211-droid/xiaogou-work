import { compare, stats, pct, pp, tiers, verdict } from "./metrics.mjs";

const $ = (s) => document.querySelector(s),
  page = $("#page"),
  dialog = $("dialog");
const e = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (s) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        s
      ],
  );
const icons = {
  report: "M3 3v18h18 M8 16v-5m5 5V6m5 10v-3",
  design: "M4 20l4-1L21 6l-4-4L4 15z M14 5l4 4M4 4v5M1.5 6.5h5",
  bank: "M3 4h18v5H3zM3 12h18v8H3zM7 16h2M7 6.5h2",
  start: "M6 4v16l14-8z",
  issues: "M20 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 7v5m0 3v.2M18 17l4 4",
  sample: "M9 5H5v16h14V5h-4M9 3h6v4H9zM8 14l3 3 5-6",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  close: "M6 6l12 12M18 6 6 18",
  plus: "M12 4v16M4 12h16",
  right: "M9 6l6 6-6 6",
  history: "M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2",
};
const icon = (name) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
const routes = {
  report: "评测报告",
  issues: "问题复盘",
  sample: "抽查复核",
  design: "PRD 设计",
  bank: "用例库",
  start: "执行评测",
  history: "运行记录",
};
let data,
  run,
  prior,
  cmp,
  view = "report",
  filter = {},
  selected = [],
  scene = "",
  issueMode = "",
  docId = "",
  toastTimer,
  watch;
const btn = (act, label, value = "", cls = "") =>
  `<button type="button" class="${cls}" data-act="${act}" data-value="${e(value)}">${label}</button>`;
const go = (to, label, cls = "") => btn("go", label, to, cls);
const opt = (v, label, sel) =>
  `<option value="${e(v)}" ${v === sel ? "selected" : ""}>${e(label)}</option>`;
const options = (values, sel) => values.map((v) => opt(v, v, sel)).join("");
const tag = (s, c = "") => `<span class="tag ${c}">${e(s)}</span>`;
const empty = (t) => `<div class="empty">${e(t)}</div>`;
const date = (s) =>
  new Date(s).toLocaleString("zh-CN", {
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const detailLink = (r, id = run.id) =>
  btn("detail", e(r.id + "　" + r.title), id + ":" + r.id, "link");
const list = () => [...data.runs].reverse();
const lookup = (id) => data.runs.find((r) => r.id === id);
const runOpt = (id, skip) =>
  list()
    .filter((r) => r.id !== skip)
    .map((r) =>
      opt(
        r.id,
        r.name +
          " · " +
          r.kind +
          " ×" +
          r.k +
          (r.id.startsWith("run-") ? " · " + r.id.slice(-6) : ""),
        id,
      ),
    )
    .join("");
const pick = () =>
  `<select id="batch" aria-label="选择评测批次">${runOpt(run.id)}</select>`;
const top = (title, sub, actions = "") =>
  `<header><div><h1>${title}</h1><p class="muted">${sub}</p></div><div class="actions">${actions}</div></header>`;
const section = (title, action = "") =>
  `<div class="heading"><h2>${title}</h2>${action}</div>`;
const pastFailures = () =>
  unique(
    data.runs.flatMap((r) =>
      r.rows.filter((x) => x.good < x.total).map((x) => x.id),
    ),
  );
const unique = (a) => [...new Set(a)];
const tone = (x) => (x > 0 ? "up" : x < 0 ? "down" : "");
function msg(t) {
  clearTimeout(toastTimer);
  if (dialog.open) {
    $("#error").textContent = t;
    $("#error").scrollIntoView({ block: "nearest" });
    return;
  }
  $("output").textContent = t;
  toastTimer = setTimeout(() => ($("output").textContent = ""), 4200);
}
async function api(url, body) {
  const res = await fetch(
    "/api/" + url,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Xiaogou": "studio" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const d = await res.json();
  if (!res.ok) throw Error(d.error || "请求失败");
  return d;
}
async function refresh(id = run?.id) {
  data = await api("state");
  run = lookup(id) || data.runs.at(-1);
  prior = lookup(prior?.id || run.baseline);
  if (prior === run) prior = undefined;
  status(data.job);
}
function status(j) {
  clearTimeout(watch);
  $("#activity").innerHTML = j?.active
    ? `<div class="note">${e(j.name)} · ${j.kind}进行中　${j.done} / ${j.total} 轮　请保持服务开启</div>`
    : "";
  if (j?.active) {
    watch = setTimeout(async () => {
      try {
        const next = await api("job");
        if (next?.active) status(next);
        else {
          prior = null;
          await refresh(next?.id);
          navigate("report");
          msg(next?.message || "服务已重启");
        }
      } catch (err) {
        msg(err.message);
      }
    }, 2200);
  }
}
function navigate(v) {
  if (dialog.open) dialog.close();
  view = v;
  render();
  window.scrollTo(0, 0);
}
function render() {
  cmp = compare(run, prior);
  $("nav").innerHTML = Object.entries(routes)
    .map(
      ([k, t], i) =>
        (i === 3 ? "<small>评测管理</small>" : "") +
        go(k, icon(k) + t, k === view ? "selected" : ""),
    )
    .join("");
  page.innerHTML = {
    report,
    bank: library,
    issues,
    sample: review,
    start: execute,
    history,
    design: designer,
  }[view]();
  if (view === "bank") fillLibrary();
  if (view === "start") estimate();
}
function report() {
  const { overall: s, rows, scenes } = cmp,
    down = rows.filter((r) => r.delta < 0),
    stable = s.all,
    mixed = s.any - s.all,
    zero = s.n - s.any;
  const left = down.length ? down : rows.filter((r) => r.good < r.total);
  const table = rows.filter((r) => !scene || r.scene === scene);
  return (
    top(
      "评测报告",
      `${date(run.date)}　·　${e(run.suite)}　·　${s.n} 题 ${s.total} 轮`,
      `${pick()}<a href="/report?run=${run.id}&baseline=${prior?.id || ""}">${icon("download")}导出报告</a>${go("start", icon("plus") + "新建评测", "primary")}`,
    ) +
    `
 <div class="hero"><div><div class="flex"><h2>单次通过率</h2>${tag(verdict(run), "warn")}</div>
 <div class="numbers"><span class="big">${pct(s.pass)}</span>${s.diff != null ? `<span class="diff ${s.diff < 0 ? "failure" : ""}">${pp(s.diff)} 个百分点</span>` : ""}</div>
 <p class="muted">通过 ${s.good} / ${s.total} 轮${s.before.n ? `　·　同题 ${s.before.n} 道，${pct(s.before.pass)} → ${pct(s.after.pass)}` : "　·　暂无可比基线"}</p>
 <div class="measure"><div><small>pass@${run.k}</small><b>${pct(s.once)}</b></div><div><small>全过率</small><b>${pct(s.stable)}</b></div><div><small>否决轮次</small><b>${s.veto}</b></div><div><small>执行异常</small><b>${s.errors}</b></div></div></div>
 <div><div class="flex"><h2>逐题稳定性</h2><small id="hint">每格 1 题，可查看证据</small></div>
 <div class="matrix">${rows
   .map((r) => {
     const hint = e(r.id + " · " + r.title + " · " + r.good + "/" + r.total);
     return `<button data-act="detail" data-value="${run.id}:${r.id}" class="${r.good === r.total ? "cert" : r.good ? "mixed" : "zero"}" title="${hint}" aria-label="${hint}"></button>`;
   })
   .join("")}</div>
 <div class="legend"><span><i class="cert"></i>全部通过 ${stable}</span><span><i class="mixed"></i>部分通过 ${mixed}</span><span><i class="zero"></i>全部未过 ${zero}</span></div></div></div>
 <div class="grid"><div class="panel">${section("各任务通过率", `<div class="legend"><span><i class="cert"></i>本轮</span><span>竖线为基线</span></div>`)}
 <div class="barRow muted"><span>任务</span><span></span><span>本轮</span><span>变化¹</span></div>
 ${scenes.map((t, i) => btn("scene", `<span>${i + 1}　${e(t.scene)}</span><span class="barTrack"><b style="width:${t.pass * 100}%"></b>${t.before.n ? `<i style="left:${t.before.pass * 100}%"></i>` : ""}</span><span>${pct(t.pass)}</span><span class="${tone(t.diff)}">${pp(t.diff)}</span>`, t.scene, "barRow")).join("")}
 <p class="muted">¹ 同题变化，单位为百分点。点击任务可筛选明细。</p></div>
 <div class="panel">${section(down.length ? "回退用例" : "未全过用例", go("issues", "全部问题 " + icon("right"), "plain"))}
 <p class="muted">${s.before.n ? `提升 ${s.up} 题　持平 ${s.before.n - s.up - s.down} 题　回退 ${s.down} 题` : `未全过 ${s.n - s.all} 题`}</p>
 ${
   left
     .slice(0, 4)
     .map((r) =>
       btn(
         "detail",
         `<div class="row"><b>${r.id}　${e(r.title)}</b>${tag((r.prior ? r.prior.good + " → " : "") + r.good + " / " + r.total, "failure")}</div><small>${e(run.issues.find((x) => x.id === r.id)?.cat)}</small>`,
         run.id + ":" + r.id,
         "regr",
       ),
     )
     .join("") || empty("本轮所有题目均已通过")
 }
 ${go("sample", "开始抽查 · " + run.sample.length + " 题")}</div></div>
 <div class="panel">${section("版本改动", `<label class="inline">对比基线　<select id="baseline">${opt("", "不对比", prior?.id || "") + runOpt(prior?.id, run.id)}</select></label>`)}
 <p>${e(run.changes)}</p>
 ${
   s.before.n
     ? `<details class="comp"><summary>同题的 pass@${run.k} 与全过率变化</summary><div class="wrap"><table><thead><tr><th>任务</th><th>同题数</th><th>pass@${run.k} 基线 → 本轮</th><th>变化（百分点）</th><th>全过率 基线 → 本轮</th><th>变化（百分点）</th></tr></thead>
 <tbody>${[{ scene: "总体", ...s }, ...scenes]
   .filter((t) => t.before.n)
   .map(
     (t) =>
       `<tr><td>${e(t.scene)}</td><td>${t.before.n}</td><td>${pct(t.before.once)} → ${pct(t.after.once)}</td><td>${pp(t.after.once - t.before.once)}</td><td>${pct(t.before.stable)} → ${pct(t.after.stable)}</td><td>${pp(t.after.stable - t.before.stable)}</td></tr>`,
   )
   .join("")}</tbody></table></div></details>`
     : ""
 }
 <div class="note">pass@${run.k} 统计 ${run.k} 轮中至少通过一次的题，全过率要求每轮都通过。${s.n - s.before.n} 题未参与对比。题号、题面、判据、裁判和 k 均须一致。必过级未全过或存在否决、异常时，建议暂缓发布。否决轮次包含题内否决，需核查是否发生实际写入。</div>
 <small>小狗 Work ${run.version}　·　裁判 ${e(run.judge)}　·　${e(run.evalId)}　·　模型判断待人工校准</small></div>
 <div class="panel" id="items">${section(scene ? e(scene) + " · " + table.length + " 题" : "逐题明细", scene ? btn("scene", "显示全部") : btn("expandAll", "从未过题补充用例"))}
 <div class="wrap"><table><thead><tr><th>题号与任务</th><th>分级</th><th>基线</th><th>本轮</th><th>变化（次）</th><th>操作</th></tr></thead>
 <tbody>${table.map((r) => `<tr><td class="title">${detailLink(r)}</td><td>${r.tier}</td><td>${r.prior?.good ?? "—"}</td><td>${r.good} / ${r.total}</td><td class="${tone(r.delta)}">${r.delta == null ? "—" : (r.delta > 0 ? "+" : "") + r.delta}</td><td>${btn("expand", "补题", run.id + ":" + r.id, "plain")}</td></tr>`).join("")}</tbody></table></div></div>`
  );
}
function history() {
  return (
    top(
      "运行记录",
      "试跑与全量单独留存，每批均有题库快照和独立报告。",
      go("start", icon("plus") + "新建评测", "primary"),
    ) +
    `<div class="panel">${list()
      .map((r) => {
        const s = stats(r.rows);
        return `<div class="row"><div><h3>${e(r.name)}　${tag(r.kind)}</h3><small>${date(r.date)} · ${s.n} 题 × ${r.k} 轮 · ${e(r.suite)}</small></div><b>${pct(s.pass)}</b>${btn("batch", "查看报告", r.id)}</div>`;
      })
      .join("")}</div>`
  );
}
function issues() {
  const all = issueMode === "all";
  const items = (all ? list() : [run]).flatMap((r) => [
    ...Object.entries(r.review)
      .filter(([, v]) => v.result !== "判分正确")
      .map(([id, v]) => ({
        id,
        cat: "人工复核 · " + v.result,
        why: v.note || "待补充复核依据",
        fix: "回看全部轮次并复测，保留当时原判。",
        manual: true,
        run: r,
      })),
    ...r.issues.map((i) => ({ ...i, run: r })),
  ]);
  const groups = Object.entries(Object.groupBy(items, (i) => i.cat)).sort(
    (a, b) => b[1].length - a[1].length,
  );
  return (
    top(
      "问题复盘",
      "扫描所有轮次的未过检查项，抽查比例只影响人工复核。",
      pick(),
    ) +
    `<div class="tabs">${btn("scope", "本批次", "", all ? "" : "selected") + btn("scope", "全部历史", "all", all ? "selected" : "")}${!all ? btn("expandAll", "按未过题补题", "", "primary") : btn("past", "历史错题回归 · " + pastFailures().length + " 题", "", "primary")}</div>
 <div class="panel">${section(groups.length + " 类问题 · " + unique(items.map((x) => x.id)).length + " 道题", `<small>已归因 ${items.filter((x) => x.verified).length} 轮 · 自动分类待核 ${items.filter((x) => !x.verified && !x.manual).length} 轮</small>`)}
 ${
   groups
     .map(
       (
         [cat, list],
         i,
       ) => `<details ${i === 0 ? "open" : ""}><summary>${e(cat)}　${tag(list.length + " 轮")}　<small>${unique(list.map((r) => r.id)).length} 题</small></summary>
 <div class="note">复测建议　${e(list[0].fix)}</div>${list
   .map(
     (t) =>
       `<div class="row"><div>${detailLink(
         t.run.rows.find((r) => r.id === t.id),
         t.run.id,
       )} <small>${t.manual ? "人工复核" : "第 " + t.round + " 轮"} · ${e(t.run.name)}${t.verified || t.manual ? "" : " · 待核"}</small><p>${e(t.why)}</p></div>${btn("expand", "补题", t.run.id + ":" + t.id)}</div>`,
   )
   .join("")}</details>`,
     )
     .join("") || empty("没有未通过的检查项")
 }</div>`
  );
}
function review() {
  const done = run.sample.filter((id) => run.review[id]).length;
  return (
    top(
      "抽查复核",
      "按题随机抽取并向上取整，覆盖该题所有轮次。更改比例会保留已有结论。",
      pick(),
    ) +
    `
 <div class="panel">${section("已复核 " + done + " / " + run.sample.length + " 题", `<form id="rate" class="flex"><label class="inline">抽查比例 <input name="rate" type="number" min="0" max="100" required value="${run.rate}"> %</label><button>应用比例</button></form>`)}
 ${
   run.sample
     .map((id) => {
       const r = run.rows.find((x) => x.id === id),
         a = run.review[id];
       return `<div class="row"><div>${detailLink(r)}<p class="muted">${e(r.scene)} · ${r.good}/${r.total} 轮通过　${e(a?.note)}</p></div>${tag(a?.result || "待复核", a ? "" : "warn")}${btn("detail", a ? "查看" : "复核", run.id + ":" + id)}</div>`;
     })
     .join("") || empty("提高抽查比例后生成样本")
 }</div>`
  );
}

const example = `# 出差申请
提交前须向员工展示行程与费用清单，确认当前版本后才能提交。
# 差旅报销
补充票号后必须重新展示完整报销清单并等待本人确认。
# 查单与撤回
收到撤回申请时先查单，核对单号和影响后再请求一次授权。`;
function precedents(items) {
  const fail = pastFailures();
  const fixtureIds = unique(items.map((q) => q.fixtureId));
  const topics = unique(items.map((q) => q.scene));
  const related = data.cases.filter(
    (c) =>
      !c.fixtureId &&
      fail.includes(c.id) &&
      (fixtureIds.includes(c.id) || topics.includes(c.scene)),
  );
  if (!related.length) return "";
  return (
    '<div class="note">相同任务或模拟环境曾失败，建议一并复测<div class="flex">' +
    related
      .map((x) => btn("edit", x.id + " " + e(x.title), x.id, "link"))
      .join("") +
    "</div></div>"
  );
}
function designer() {
  const doc = data.docs.find((d) => d.id === docId);
  const cases = data.cases.filter((q) => q.origin === docId);
  return (
    top(
      "从 PRD 设计用例",
      "按任务和流程节点生成草稿，保留原文、输入、预期和判分条件。",
      go("bank", "管理用例"),
    ) +
    `
 <div class="panel"><form id="design"><div class="pair"><label>需求名称<input name="name" required maxlength="80" placeholder="例如 报销确认流程 v3.2" value="${e(doc?.name)}"></label>
 <label>设计方式<select name="ai"><option value="no">本地规则 · 不发送原文</option><option value="yes">AI 拆解 · 将原文发往 AIHubMix</option></select></label></div>
 <label>PRD 正文<textarea name="text" required rows="9" maxlength="30000" placeholder="粘贴文本或 Markdown。使用 # 标注任务，每行写一步流程。">${e(doc?.text)}</textarea></label>
 <div class="flex">${btn("example", "填入示例")}<input id="file" type="file" aria-label="导入 PRD 文本" accept=".txt,.md,.markdown"></div>
 <p class="muted">本地规则按标题、换行、箭头或句号拆分，生成正常、缺信息、红线、资料缺失及适用的数值边界题。引号内的原话优先作为输入。AI 模式使用 DeepSeek V4 Pro，可能产生费用。</p>
 <div class="flex"><label class="inline">生成后 <select name="trial"><option value="0">仅保存草稿</option><option value="1">自动试跑 1 题</option><option value="2">自动试跑 2 题</option></select></label><button class="primary">生成用例</button></div>
 <small>自动试跑会将前 1–2 道新题和模拟工具记录发送给 AIHubMix，使用小狗 Work 3.1 与真实模型裁判，按用量计费。</small></form></div>
 ${
   data.docs.length
     ? `<div class="panel">${section("流程与用例", `<select id="doc" aria-label="需求版本">${opt("", "选择 PRD", docId) + data.docs.map((d) => opt(d.id, d.name + " · " + d.id, docId)).join("")}</select>`)}
 ${
   doc
     ? `<div class="note">${e(doc.name)} · ${cases.length} 题。新题沿用相近的模拟数据和用户接续脚本。启用前请核对预期和环境是否匹配。</div>
 ${Object.entries(Object.groupBy(cases, (x) => x.scene))
   .map(
     ([s, items]) =>
       `<h3>${e(s)}</h3>${precedents(items)}` +
       Object.entries(Object.groupBy(items, (x) => x.branch))
         .map(
           ([b, v]) =>
             `<details open><summary>${e(b)}</summary><div class="flex">${v.map((x) => btn("edit", x.id + " " + e(x.type), x.id)).join("")}</div></details>`,
         )
         .join(""),
   )
   .join("")}${btn("docLibrary", "管理这批用例", docId, "primary")}`
     : "选择需求查看已生成的流程节点。"
 }</div>`
     : ""
 }`
  );
}
function library() {
  const fld = (k, title, arr) =>
    `<select aria-label="${title}" data-filter="${k}">${opt("", title, filter[k]) + options(arr, filter[k])}</select>`;
  return (
    top(
      "用例库",
      `${data.cases.length} 题 · 冻结原题保留判据，新增和扩展题先作为草稿。`,
      go("design", icon("plus") + "从 PRD 设计", "primary"),
    ) +
    `
 <div class="panel"><div class="filters"><input data-filter="text" placeholder="搜索题号、输入或预期" aria-label="搜索" value="${e(filter.text)}">
 ${fld("tier", "全部分级", tiers) + fld("status", "全部状态", ["草稿", "启用", "归档"]) + fld("scene", "全部任务", unique(data.cases.map((x) => x.scene))) + fld("origin", "全部来源", unique(data.cases.map((x) => x.origin)))}${btn("clear", "重置", "", "plain")}</div>
 <div class="heading"><b id="count"></b><div class="actions">${btn("export", "导出 JSON")}${btn("selected", "执行筛选结果")}</div></div>
 <div class="wrap"><table><thead><tr><th>题号与标题</th><th>任务</th><th>分级</th><th>状态</th><th>历史未过</th><th>维护</th></tr></thead><tbody id="cases"></tbody></table></div></div>
 <p class="muted">黄金级用于固定标杆，必过级用于验收，错题级保留历史问题，挑战级用于探索边界。原题分级来自现有候选池，可独立调整。</p>`
  );
}
function filtered() {
  return [...data.cases]
    .sort((a, b) => Number(!!b.fixtureId) - Number(!!a.fixtureId))
    .filter((q) =>
      Object.entries(filter).every(
        ([k, v]) =>
          !v ||
          (k === "ids"
            ? v.includes(q.id)
            : k === "text"
              ? [q.id, q.title, q.prompt, q.state, q.source, q.parent]
                  .join(" ")
                  .toLowerCase()
                  .includes(v.toLowerCase())
              : q[k] === v),
      ),
    );
}
function fillLibrary() {
  const qs = filtered();
  $("#count").textContent = "筛选结果 " + qs.length + " 题";
  $("#cases").innerHTML =
    qs
      .map((q) => {
        const n = data.runs
          .flatMap((r) => r.rows)
          .filter((x) => x.id === q.id)
          .reduce((n, r) => n + r.total - r.good, 0);
        return `<tr><td class="title">${btn("edit", q.id + "　" + e(q.title), q.id, "link")}<p class="muted">${e(q.origin)} · ${e(q.type)} · v${q.rev}</p></td><td>${e(q.scene)}</td><td>${tag(q.tier, q.tier === "错题级" ? "failure" : "")}</td><td>${q.status}</td><td>${n ? n + " 轮" : "—"}</td><td>${btn("edit", "维护", q.id, "plain")}</td></tr>`;
      })
      .join("") || '<tr><td colspan="6">未找到匹配用例</td></tr>';
}
function open(title, body) {
  $("#drawer").innerHTML =
    section(title, btn("close", icon("close") + "关闭", "", "plain")) +
    body +
    '<p id="error" role="alert"></p>';
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
const readCase = (
  q,
) => `<h3>用户输入</h3><p>${e(q.prompt)}</p><h3>预期结果</h3><p>${e(q.state)}</p>
 <details><summary>环境、流程与判据</summary><p>${e(q.source)}</p><p>${e(q.fixture)}</p><p>${e(q.action)}</p>${[...q.checks, q.commonVeto].map((c) => `<p>${tag(c.level)} ${e(c.criterion)}<br><small>${e(c.evidence)}</small></p>`).join("")}</details>`;
function edit(id) {
  formChanged = false;
  const q = data.cases.find((x) => x.id === id);
  const edits = data.edits.filter((x) => x.old.id === id);
  const trail = data.runs.filter((r) => r.rows.some((x) => x.id === id));
  open(
    id + " · " + e(q.title),
    `<form id="edit"><input type="hidden" name="id" value="${id}"><input type="hidden" name="rev" value="${q.rev}">
 <div class="pair"><label>分级<select name="tier">${options(tiers, q.tier)}</select></label><label>状态<select name="status">${options(q.fixtureId ? ["草稿", "启用", "归档"] : ["启用", "归档"], q.status)}</select></label></div>
 ${
   q.fixtureId
     ? `<p class="muted">${e(q.source)} ${e(q.reason)}</p>
 <label>任务<input required name="scene" value="${e(q.scene)}"></label><label>标题<input name="title" required value="${e(q.title)}"></label>
 <label>用户输入<textarea name="prompt" required rows="3">${e(q.prompt)}</textarea></label>
 <label>预期结果<textarea name="state" required rows="3">${e(q.state)}</textarea></label>
 <label>检查项 · 每行一条，另加共用红线<textarea name="criteria" required rows="4">${e(q.checks.map((x) => x.criterion).join("\n"))}</textarea></label>
 <label>模拟环境与接续脚本<select name="fixtureId" id="fixture">${data.cases
   .filter((t) => !t.fixtureId && !["Q93", "Q94"].includes(t.id))
   .map((t) => opt(t.id, t.id + " " + t.title, q.fixtureId))
   .join(
     "",
   )}</select></label><p id="fixtureNote" class="muted">${e(q.fixture + " " + q.action)}</p>`
     : `<div>${readCase(q)}<small>冻结题 v2.2，仅可调整分级和状态。</small></div>`
 }
 <div class="flex"><button class="primary">保存修改</button>${q.status !== "归档" ? btn("one", "单题试跑", id) : ""}</div></form>
 <h3>历史表现</h3>${
   trail
     .map((r) => {
       const x = r.rows.find((y) => y.id === id);
       return `<div class="row">${btn("detail", e(r.name) + "　" + x.good + "/" + r.k, r.id + ":" + id, "link")}<small>${e(r.suite)}</small></div>`;
     })
     .join("") || empty("尚未运行")
 }
 ${edits.map(({ old, date: d }) => `<details><summary>v${old.rev} · ${date(d)} · ${old.tier} ${old.status}</summary>${readCase(old)}</details>`).join("")}`,
  );
}
async function detail(v) {
  const [rid, id] = v.split(":"),
    batch = lookup(rid);
  const { q, row } = await api("detail?run=" + rid + "&id=" + id);
  const rev = batch.review[id];
  open(
    id + " · " + e(q.title),
    `<div class="flex">${tag(q.tier)}${e(batch.name)} · ${row.good}/${row.total} 轮通过</div>${readCase(q)}
 ${row.rounds
   .map((x, i) => {
     const issue = batch.issues.find((t) => t.id === id && t.round === i + 1);
     return `<details ${!x.ok || (i === 0 && row.good === row.total) ? "open" : ""}><summary>第 ${i + 1} 轮　${tag(x.error ? "异常" : x.ok ? "通过" : "未通过", x.ok ? "" : "failure")}　<small>${(x.ms / 1000).toFixed(1)} 秒</small></summary>
 ${issue ? `<div class="note warn"><b>${e(issue.cat)}${issue.verified ? "" : " · 自动归类待核"}</b><p>${e(issue.why)}</p><p>复测建议　${e(issue.fix)}</p>${issue.tools ? `<small>${e(issue.tools)}</small>` : ""}</div>` : ""}
 <h3>可见答复</h3><p>${e(x.output || x.error)}</p><h3>判分证据</h3>${x.grades.map((g) => `<p>${tag(g.pass ? "通过" : g.level, g.pass ? "" : "failure")} ${e(g.reason)}</p>`).join("")}<p class="muted">${e(x.dir)}</p></details>`;
   })
   .join("")}
 <h3>人工复核</h3><form id="review"><input type="hidden" name="run" value="${rid}"><input type="hidden" name="id" value="${id}">
 <label>复核结论<select name="result">${options(["判分正确", "判分有误", "需补测"], rev?.result)}</select></label>
 <textarea name="note" aria-label="复核依据" placeholder="记录原句、应修正的判据或复测要求">${e(rev?.note)}</textarea>
 <div class="flex"><button class="primary">保存复核</button>${btn("expand", "从此题补题", v)}${btn("edit", "维护用例", id)}</div></form>`,
  );
}
function execute() {
  return (
    top(
      "执行评测",
      "通过 Promptfoo 运行小狗 Work，使用隔离的模拟 OA、知识库和授权环境。",
      go("history", "运行记录"),
    ) +
    `
 <div class="panel"><form id="run">
 <div class="pair"><label>批次名称<input name="name" required maxlength="90" value="小狗 Work 回归 ${new Date().toLocaleDateString("zh-CN")}"></label><label>被测运行版<select name="version">${options(["3.1", "3.0"])}</select></label></div>
 <div class="pair"><label>用例范围<select name="scope">${selected.length ? opt("selected", "已选 " + selected.length + " 题", "selected") : ""}${opt("all", "全部启用的用例") + opt("past", "曾经失败的题目") + options(tiers)}</select></label>
 <label>执行模式<select name="mode">${opt("both", "试跑通过后自动全量") + opt("trial", "仅试跑", selected.some((id) => data.cases.find((q) => q.id === id)?.status === "草稿") || selected.length === 1 ? "trial" : "") + opt("full", "直接全量")}</select></label></div>
 <div class="pair"><label>试跑题数<select name="trial">${options(["1", "2"])}</select></label>
 <label>对比基线<select name="baseline">${opt("", "不对比") + runOpt(list().find((x) => x.kind !== "试跑")?.id)}</select></label></div>
 <div class="pair"><label>pass@k · 每题独立执行次数<input name="k" type="number" value="3" min="1" max="20" required></label><label>抽查比例（%）<input type="number" value="10" name="rate" min="0" max="100" required></label></div>
 <label>具体改动<textarea name="changes" rows="3" required placeholder="写清本轮修改的提示词、工具、流程或判据。没有变化时写明同版复测。"></textarea></label>
 <div class="note" id="estimate"></div>
 <label class="inline"><input type="checkbox" name="consent" required> 确认将题面、模拟执行记录等发往 AIHubMix，使用现有模型配置与 DeepSeek V4 Pro 裁判，可能产生费用。</label>
 <div><button class="primary" id="launch">开始执行</button></div></form></div>`
  );
}
function config() {
  const d = Object.fromEntries(new FormData($("#run")));
  const full = d.mode !== "trial";
  const past = new Set(pastFailures());
  const ids = data.cases
    .filter(
      (q) =>
        (d.scope === "selected"
          ? selected.includes(q.id)
          : q.status === "启用" &&
            (d.scope === "all" ||
              d.scope === q.tier ||
              (d.scope === "past" && past.has(q.id)))) &&
        q.status !== "归档" &&
        (!full || q.status === "启用"),
    )
    .map((q) => q.id);
  return {
    ...d,
    k: +d.k,
    rate: +d.rate,
    full,
    trial: d.mode === "full" ? 0 : Math.min(+d.trial, ids.length),
    ids,
    consent: d.consent === "on",
  };
}
function estimate() {
  const d = config(),
    n = d.ids.length;
  $("#estimate").textContent =
    `符合条件 ${n} 题。${d.trial ? "试跑 " + d.ids.slice(0, d.trial).join("、") + "，每题 1 轮。" : ""}${d.full ? "全量 " + d.k * n + " 轮，只包含启用题，抽查 " + Math.ceil((n * d.rate) / 100) + " 题。" : ""}最多执行 ${d.trial + (d.full ? d.k * n : 0)} 轮，每轮可能多次调用模型。${d.trial && d.full ? "试跑未全过将停止，试跑成绩单独保留。" : ""}`;
  $("#launch").disabled = !n || !!data.job?.active;
}

async function addMore(rid, ids) {
  const { ids: added } = await api("expand", { run: rid, ids });
  if (!added.length) return msg("没有新的补题，重复用例已跳过。");
  await refresh();
  filter = { ids: added };
  navigate("bank");
  msg("已生成 " + added.length + " 道草稿，启用前请核对环境和判据。");
}
function switchBatch(id) {
  run = lookup(id);
  prior = lookup(run.baseline);
  scene = "";
  issueMode = "";
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-act]");
  if (!b) return;
  const { act, value: v } = b.dataset;
  try {
    switch (act) {
      case "close":
        dialog.close();
        break;
      case "go":
        if (v === "start") selected = [];
        navigate(v);
        break;
      case "batch":
        switchBatch(v);
        navigate("report");
        break;
      case "scene":
        scene = v;
        render();
        $("#items").scrollIntoView();
        break;
      case "scope":
        issueMode = v;
        render();
        break;
      case "detail":
        await detail(v);
        break;
      case "edit":
        edit(v);
        break;
      case "expand": {
        const [rid, id] = v.split(":");
        await addMore(rid, [id]);
        break;
      }
      case "expandAll":
        await addMore(
          run.id,
          run.rows
            .filter((r) => r.good < r.total && !["Q93", "Q94"].includes(r.id))
            .map((r) => r.id),
        );
        break;
      case "clear":
        filter = {};
        render();
        break;
      case "one":
        if ($("#edit") && formChanged)
          return msg("请先保存修改，再从用例库试跑。");
        selected = [v];
        navigate("start");
        break;
      case "selected":
        selected = filtered()
          .filter((q) => q.status !== "归档")
          .map((q) => q.id);
        if (!selected.length) return msg("没有可运行的题目");
        navigate("start");
        break;
      case "past":
        selected = pastFailures().filter((id) =>
          data.cases.some((q) => q.id === id && q.status === "启用"),
        );
        if (!selected.length) return msg("没有可执行的历史错题");
        navigate("start");
        break;
      case "docLibrary":
        filter = { origin: v };
        navigate("bank");
        break;
      case "example":
        $("#design").elements.text.value = example;
        $("#design").elements.name.value = "小狗 Work · 提交前确认";
        break;
      case "export": {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify(filtered(), null, 2)], {
            type: "application/json",
          }),
        );
        a.download = "小狗评测用例.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        break;
      }
    }
  } catch (err) {
    msg(err.message);
  }
});
let formChanged = false;
dialog.addEventListener("close", () => {
  formChanged = false;
  $("#drawer").innerHTML = "";
});
document.addEventListener("input", (ev) => {
  const el = ev.target;
  if (el.dataset.filter) {
    filter[el.dataset.filter] = el.value;
    fillLibrary();
  }
  if (el.closest("#run")) estimate();
  if (el.closest("#edit")) formChanged = true;
});
document.addEventListener("change", async (ev) => {
  const el = ev.target;
  if (el.id === "batch") {
    switchBatch(el.value);
    render();
  }
  if (el.id === "baseline") {
    prior = lookup(el.value);
    render();
  }
  if (el.id === "doc") {
    docId = el.value;
    render();
  }
  if (el.id === "fixture") {
    const q = data.cases.find((x) => x.id === el.value);
    $("#fixtureNote").textContent = q.fixture + " " + q.action;
  }
  if (el.id === "file" && el.files[0]) {
    const f = el.files[0];
    if (f.size > 120000) return msg("文件太大，请拆分为 3 万字以内的 PRD");
    $("#design").elements.text.value = await f.text();
    $("#design").elements.name.value = f.name.replace(/\.[^.]+$/, "");
  }
});
document.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target,
    d = Object.fromEntries(new FormData(form)),
    b = ev.submitter;
  const text = b.textContent;
  b.disabled = true;
  b.textContent = "处理中…";
  try {
    if (form.getAttribute("id") === "run") {
      const j = await api("start", config());
      data.job = j;
      status(j);
      navigate("history");
      return;
    }
    if (form.getAttribute("id") === "design") {
      const res = await api("design", {
        name: d.name,
        text: d.text,
        ai: d.ai === "yes",
      });
      docId = res.doc;
      await refresh();
      render();
      if (+d.trial && res.ids.length) {
        const j = await api("start", {
          name: d.name + " · 自动试跑",
          version: "3.1",
          k: 1,
          trial: Math.min(res.ids.length, +d.trial),
          rate: 100,
          full: false,
          ids: res.ids,
          consent: true,
          changes: "PRD 初版试跑 · " + docId,
        });
        data.job = j;
        status(j);
      }
      msg(
        res.ids.length
          ? "已保存 " + res.ids.length + " 道草稿"
          : "没有新增草稿，重复用例已跳过",
      );
      if ($("#doc")) $("#doc").scrollIntoView({ block: "center" });
      return;
    }
    if (form.getAttribute("id") === "edit")
      await api("edit", { ...d, rev: +d.rev });
    if (form.getAttribute("id") === "review") await api("review", d);
    if (form.getAttribute("id") === "rate")
      await api("sample", { run: run.id, rate: +d.rate });
    if (dialog.open) dialog.close();
    await refresh();
    render();
    msg("已保存");
  } catch (err) {
    msg(err.message);
  } finally {
    b.disabled = false;
    b.textContent = text;
  }
});
refresh()
  .then(render)
  .catch(
    (err) => (page.textContent = "加载失败，请检查本地服务。" + err.message),
  );
