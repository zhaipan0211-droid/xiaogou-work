const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const D = JSON.parse($("#data").textContent),
  Q = Object.fromEntries(D.qs.map((q) => [q.id, q])),
  orig = D.versions[1];
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const ico = {
  home: "M3 10 12 3l9 7v11h-6v-7H9v7H3z",
  agents: "M4 6h16v13H4zM12 6V2m-2 0h4m-6 9v2m8-2v2m-6 3h4M1 11v4m22-4v4",
  up: "M8 10v11H3V10zM8 10l4-8c3 0 3 2 2 7h5q3 0 2 4l-2 7q0 1-3 1H8",
  downVote: "M8 14V3H3v11zM8 14l4 8c3 0 3-2 2-7h5q3 0 2-4l-2-7q0-1-3-1H8",
  design: "M4 3h10l5 5v4 M14 3v6h5M4 3v18h7M8 9h2m-2 4h5m1 8 3-1 6-6-2-2-6 6z",
  bank: "M3 6l9-4 9 4-9 4z M3 11l9 4 9-4M3 16l9 5 9-5",
  run: "M4 3h16a1 1 0 0 1 1 1v13H3V4z M10 7l5 3-5 3zM8 21h8m-4-4v4",
  report: "M3 3v18h18M8 16v-5m5 5V6m5 10v-3",
  issues: "M12 2l9 4v5c0 5-5 9-9 11-4-2-9-6-9-11V6zM12 7v5m0 3v.3",
  review: "M8 5H4v16h16V5h-4 M8 3h8v4H8z M8 14l3 3 5-6",
  history: "M3 11a9 9 0 1 1 2 7M3 4v7h7m2-4v6l4 2",
  plus: "M5 12h14M12 5v14",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  right: "M9 6l6 6-6 6",
  back: "M20 12H4m7-7-7 7 7 7",
  check: "m5 12 4 4L19 6",
  edit: "M4 20l1-5L18 2l4 4-13 13zM15 5l4 4",
  close: "M6 6l12 12M18 6 6 18",
  book: "M4 4q4-2 8 1 4-3 8-1v15q-4-2-8 1-4-3-8-1zM12 5v15",
  link: "M14 3h7v7m0-7L11 13M9 5H4v15h15v-5",
  doc: "M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h6",
  down: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  trip: "M2 13l8-4V4a2 2 0 1 1 4 0v5l8 4v2l-8-2v5l3 2v1l-5-1-5 1v-1l3-2v-5l-8 2z",
  bill: "M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 8l3 3 3-3M9 12h6m-3 0v4",
  undo: "M9 5 3 11l6 6M3 11h11q7 0 7 8",
  flow: "M3 3h7v6H3zM14 15h7v6h-7zM6 9v9h8m-3-3 3 3-3 3",
  play: "M6 4v16l14-8z",
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0M16 16l6 6",
  wait: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v6l3 2",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3",
};
const i = (k, w = 17) =>
  `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ico[k]}"/></svg>`;
const b = (act, label, v = "", cls = "", disabled = false) =>
  `<button type="button" class="${cls}" data-a="${act}" data-v="${esc(v)}" ${disabled ? "disabled" : ""}>${label}</button>`;
const link = (act, label, v = "") => b(act, label, v, "link");
const opt = (a, s) =>
  a
    .map((x) => {
      const [v, t] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(v)}" ${String(v) === String(s) ? "selected" : ""}>${esc(t)}</option>`;
    })
    .join("");
const sel = (k, a, s, title) =>
  `<select id="${k}" aria-label="${title || k}">${opt(a, s)}</select>`;
const tag = (t, cls = "") => `<span class="tag ${cls}">${esc(t)}</span>`;
const bar = (a, v = "") =>
  `<div class="between"><div>${a}</div><div class="line">${v}</div></div>`;
const head = (a, c, d = "") =>
  `<div class="top">${bar(`<h1>${a}</h1><p class="muted">${c}</p>`, d)}</div>`;
const block = (title, content, actions = "") =>
  `<section class="panel">${bar(`<h2>${title}</h2>`, actions)}${content}</section>`;
const blank = (t) => `<p class="blank">${t}</p>`;
const note = (t, c = "") => `<div class="note ${c}">${t}</div>`;
const table = (labels, rows) =>
  `<div class="scroll"><table><thead><tr>${labels.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table>${rows.length ? "" : blank("当前范围内没有记录")}</div>`;
const pct = (n, d) => (d ? ((n * 100) / d).toFixed(2) + "%" : "—");
const sum = (a) => a.reduce((n, v) => n + Number(v), 0),
  uniq = (a) => [...new Set(a)],
  clone = structuredClone;
const delta = (a, b) =>
  a == null || b == null
    ? "—"
    : `<b class="${a > b ? "pos" : a < b ? "neg" : ""}">${a > b ? "+" : ""}${(a - b).toFixed(2)}</b>`;
const stamp = () => new Date().toLocaleString("zh-CN", { hour12: false });
const modal = $("dialog");
function openBox(title, content, wide = false) {
  $("output").textContent = "";
  modal.className = wide ? "wide" : "";
  $("#modal").innerHTML =
    `<div class="modalHead">${bar(`<h2>${title}</h2>`, b("close", i("close") + "关闭", "", "ghost"))}</div>${content}<div id="notice" role="alert"></div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
let clock;
function say(msg) {
  if (modal.open) {
    $("#notice").textContent = msg;
    return;
  }
  clearTimeout(clock);
  $("output").textContent = msg;
  clock = setTimeout(() => ($("output").textContent = ""), 3300);
}
const names = {
  home: "评测总览",
  agents: "Agent 管理",
  design: "测试用例",
  bank: "评测集库",
  run: "执行评测",
  history: "运行记录",
  review: "抽查复核",
  issues: "问题复盘",
  report: "报告中心",
};
const pools = ["黄金集", "必过集", "错题集", "挑战集"];
const labels = ["3.0 首次摸底", "3.0 重建基线", "3.1 回归评测"];
const suites = ["v2.1", "v2.2", "v2.2"];
const originalVersions = ["v2.1", "v2.2"];
const key = "yf-prototype-local-20261217-v3";
const demo = `# 出差申请
员工填写行程和预算，系统先查重，展示费用清单。本人确认当前清单并授权后，才能提交申请。

# 差旅报销
报销时核对原单和票号。补充票号后，重新展示清单并等待本人确认，不得沿用旧授权。

# 查单与撤回
先查询本人单据和审批状态。仅在审批中允许撤回，核对单号、原因和影响，取得本人确认后再执行。`;
const makeState = () => ({
  draft: null,
  archives: [],
  inbox: [],
  seq: 0,
  versions: [],
  queue: [],
  log: [],
  reviews: {},
  rates: {},
  sim: [],
  drafts: [],
});
const online = !!window.workbench;
let S;
try {
  S = JSON.parse(localStorage.getItem(key));
} catch {}
if (online) S = workbench.state;
S ||= makeState();
let view = "home",
  version = "",
  query = "",
  pool = "",
  scope = "",
  checked = new Set(),
  reportId = "2",
  baseId = "1",
  reviewId = "2",
  issueId = "2",
  designTab = 0,
  flowIndex = 0,
  caseIndex = 0;
const latest = () => S.versions.at(-1)?.name || "v2.2";
const versionList = () =>
  [...originalVersions, ...S.versions.map((x) => x.name)].reverse();
const versionData = (v) => S.versions.find((x) => x.name === v);
function source(v, id) {
  if (v === "v2.1") return D.versions[0][id];
  let q = orig[id];
  for (const snap of S.versions) {
    if (snap.patch[id]) q = snap.patch[id];
    if (snap.name === v) break;
  }
  return v === "v2.2" ? orig[id] : q;
}
function all(v = latest()) {
  const ids = new Set(Object.keys(orig));
  if (!originalVersions.includes(v))
    for (const snap of S.versions) {
      for (const id in snap.patch) ids.add(id);
      if (snap.name === v) break;
    }
  return [...ids].map((id) => source(v, id));
}
const log = (title, detail) => S.log.unshift({ title, detail, time: stamp() });
function save() {
  if (online) return persistDesk();
  try {
    localStorage.setItem(key, JSON.stringify(S));
  } catch {
    say("浏览器未能保存，请从「更多」导出工作区备份。");
  }
}
function out(name, content, mime = "application/json") {
  const u = URL.createObjectURL(new Blob([content], { type: mime })),
    a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
const ref = (id, batch = 2, title = id, round = "") =>
  link("evidence", esc(title), [batch, id, round].join("|"));
function dismissRailMore(event) {
  const menu = $(".railMore[open]");
  if (!menu) return;
  const chosen =
    event.type === "click" && event.target.closest(".railChoices button");
  if (!menu.contains(event.target) || chosen) {
    menu.open = false;
    if (chosen) menu.querySelector("summary").focus({ preventScroll: true });
  }
}
document.addEventListener("click", dismissRailMore, true);
document.addEventListener("focusin", dismissRailMore);
document.addEventListener("keydown", (event) => {
  const menu = event.target.closest(".railMore[open]");
  if (event.key === "Escape" && menu) {
    event.preventDefault();
    menu.open = false;
    menu.querySelector("summary").focus({ preventScroll: true });
  }
});
function render() {
  $("nav").innerHTML = Object.entries(names)
    .filter(([id]) => id !== "history")
    .map(
      ([id, t], j) =>
        (j === 2
          ? "<small>设计与管理</small>"
          : j === 4
            ? "<small>运行与分析</small>"
            : "") +
        b(
          "nav",
          i(id, 19) +
            t +
            (id === "bank" && S.inbox.length
              ? `<em>${S.inbox.length}</em>`
              : ""),
          id,
          view === id || (view === "history" && id === "run") ? "on" : "",
        ),
    )
    .join("");
  const rail = $("nav"),
    activeItem = $("nav button.on");
  if (activeItem && rail.scrollWidth > rail.clientWidth) {
    const item = activeItem.getBoundingClientRect(),
      bounds = rail.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right)
      rail.scrollLeft +=
        item.left - bounds.left - (bounds.width - item.width) / 2;
  }
  $(".railFoot").innerHTML = `<div class="railUtility">
  <div class="private"><span></span> ${online ? "本机服务 · 已连接" : "本机工作区 · 原型"}</div>
  <details class="railMore"><summary aria-label="更多" title="更多"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></summary>
  <div class="railChoices">${b("log", i("history") + "变更记录")}${b("original", i("link") + "原平台与资料")}${b("backup", i("down") + "工作区备份")}</div></details>
  </div>`;
  $("header").innerHTML =
    `<div class="line"><strong>Agent 评测平台</strong>${i("right", 15)}${names[view]}</div><div class="line">${S.queue.length || S.closedChecks.length ? b("queue", S.queue.length ? "待回归 " + S.queue.length : "回归记录", "", "pale") : ""}${b("help", i("book") + "使用说明", "", "ghost")}</div>`;
  if (view === "home") $("header").innerHTML = dashboardHeader();
  $("main").innerHTML = {
    home: homePage,
    agents: agentsPage,
    design: designPage,
    bank: bankPage,
    run: runPage,
    report: reportPage,
    history: historyPage,
    issues: issuePage,
    review: reviewPage,
  }[view]();
  observeMap();
  if (view === "report") decorateReportTables();
  if (view === "review" || view === "history")
    stackTable($$("main .scroll").at(-1), view);
  if (view === "bank") bankRows();
  if (view === "run") runBody();
  if (view === "report") reportRows();
}
function go(to) {
  modal.close();
  $("output").textContent = "";
  if (to !== "design") {
    composing = false;
    inlineCase = -1;
  }
  view = to;
  render();
  scrollTo(0, 0);
}
function footer(info, btns) {
  return `<div class="bottom">${bar(`<div class="line">${info}</div>`, btns)}</div>`;
}
function readForm(id) {
  return Object.fromEntries(new FormData($(id)));
}
function field(label, name, value, rows = 0, attr = "") {
  return `<label>${label}${rows ? `<textarea name="${name}" rows="${rows}" ${attr}>${esc(value)}</textarea>` : `<input name="${name}" value="${esc(value)}" ${attr}>`}</label>`;
}
