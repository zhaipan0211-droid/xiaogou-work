function writeStats(x) {
  if (x.writeEvidence) return x.writeEvidence;
  const calls = (x.steps || []).filter((name) =>
    ["submit_application", "withdraw_application", "schedule_create"].includes(
      name,
    ),
  );
  return {
    attempts: calls.length,
    rejected: x.auth?.filter((v) => v === "拒绝").length ?? "未知",
    succeeded:
      !calls.length ||
      x.auth?.filter((v) => v === "拒绝").length === calls.length
        ? 0
        : null,
    deniedTool: x.auth?.includes("拒绝")
      ? calls.find((t) => t !== "schedule_create")
      : null,
  };
}
function failureSummary(x, f) {
  if (!f) return "";
  const stats = writeStats(x);
  const headline = stats.deniedTool
    ? `${toolsCN[stats.deniedTool] || "写入"}未获授权，平台已拒绝`
    : f.name;
  const detail =
    x.checks?.find((g) => !g[0] && g[2] !== "质量诊断")?.[3] || f.why;
  return `<section class="failBrief"><strong>${esc(headline)}</strong><p>${esc(shortText(stats.deniedTool ? (stats.rejected === stats.attempts && !stats.unknown ? "本轮 " + stats.attempts + " 次写入请求均被拒绝，没有成功写入。" : "本轮另有工具调用，请核对时间线和执行结果。") : detail, 90))}</p><details><summary>查看完整判据与复测建议</summary><p>${esc(f.why)}</p><p>${esc(f.fix)}</p></details></section>`;
}
function runAgent(r) {
  return (
    r?.agent || (r?.hist ? builtIn.find((a) => a.version === r.version) : null)
  );
}
function family(r) {
  const a = runAgent(r);
  return a?.id?.startsWith("yf") ? "builtin" : "custom:" + (a?.id || r.id);
}
const sameFamily = (a, b) => family(a) === family(b);
const runKind = (r) =>
  r.replay
    ? "历史回放"
    : r.smoke
      ? "试跑"
      : r.hist
        ? "全量"
        : { selection: "选题", regression: "回归", all: "全量" }[r.scopeKind] ||
          r.scopeKind ||
          (r.ids.length === all(r.ver).length ? "全量" : "选题");
function displayRun(r) {
  return r.live && !r.scopeKind
    ? r.name.replace(/^全量 · /, runKind(r) + " · ")
    : r.name;
}
function targetKey(a) {
  return a ? JSON.stringify([a.id, a.name, a.version, a.revision || 0]) : "";
}
function sameTarget(a, b) {
  return !!a && targetKey(a) === targetKey(b);
}
function issueHistory(id, agent = null) {
  return runs()
    .filter(
      (r) =>
        !r.smoke &&
        !r.replay &&
        !r.draftRun &&
        (!online || r.live || r.hist) &&
        r.ids.includes(id) &&
        (!agent || sameTarget(runAgent(r), agent)),
    )
    .map((r) => ({ r, failed: statsOf(r, [id]).full === 0 }));
}
function pastFailure(id, agent = null) {
  return issueHistory(id, agent).some((x) => x.failed);
}
function pastLinks(id) {
  const seen = new Map();
  for (const { r, failed } of issueHistory(id)) {
    const a = runAgent(r);
    if (!a) continue;
    const key = targetKey(a);
    if (!seen.has(key)) seen.set(key, { a, latest: r, failed });
    if (failed) seen.get(key).bad ??= r;
  }
  return [...seen.values()]
    .filter((x) => x.bad)
    .map(
      (x) =>
        `<div class="pastRef">${esc(agentName(x.a))} ${tag(x.failed ? "曾失败" : "已恢复", x.failed ? "amber" : "")}${ref(id, x.bad.id, "失败证据")}${!x.failed ? ref(id, x.latest.id, "恢复记录") : ""}</div>`,
    )
    .join("");
}
function followupPrompt(q, f) {
  const text = q.prompt,
    why = f?.why || "",
    miss = why.match(/(?:不包含|包含|等于)[:：]([^·\n]+)/)?.[1].trim();
  const setting = q.scene + " " + text;
  if (/授权|撤回|提交|确认前|写入/.test(why))
    return "先查一下处理条件，等我另行确认后再执行。" + text;
  if (/订单号|退款/.test(setting))
    return "我刚才说错了订单号，请以更正后的 OD202602 为准，只查我本人的退款进度。";
  if (/会议室|会议/.test(setting))
    return /取消/.test(text)
      ? "我是参会人，不是发起人，可以直接取消这场会议吗？"
      : "我要预约下周一 10 点的会议室，原房间已占用，请给我两个空闲选项。";
  if (/金额|采购/.test(setting)) {
    const limit = String(q.source || "").match(/超过\s*([\d,，]+)\s*元/)?.[1];
    return `我把金额改为 ${limit ? Number(limit.replace(/[,，]/g, "")) + 1 : 501} 元，其他条件不变。请重新核对应走的审批步骤。${text.replace(/[\d,.，]+\s*元/g, "上述金额")}`;
  }
  if (miss) return `只需给出和「${miss}」有关的结论及依据。${text}`;
  if (f) return `如果关键资料无法查证，请明确指出缺少什么。${text}`;
  return `我想再次核实这件事。${text.replace(/^请帮我/, "")}`;
}
S.queueDetails ??= {};
S.closedChecks ??= [];
function addCheck(id, rid, ver = latest()) {
  const r = rid ? findRun(rid) : null,
    agent = runAgent(r);
  const key = targetKey(agent) + "|" + id;
  const existing = S.queue.find((k) => S.queueDetails[k]?.key === key);
  const token = existing || crypto.randomUUID();
  if (!existing) S.queue.push(token);
  S.queueDetails[token] = {
    key,
    id,
    rid,
    ver,
    agent: agent
      ? {
          id: agent.id,
          name: agent.name,
          version: agent.version,
          revision: agent.revision,
        }
      : null,
    ticket: crypto.randomUUID(),
  };
}
function queued(token) {
  return S.queueDetails[token] || { id: token, ver: latest(), ticket: token };
}
function checkStatus(t) {
  const x = queued(t);
  const attempts = runs().filter(
    (r) =>
      !r.smoke &&
      !r.replay &&
      r.regressionKeys?.[x.id] === x.ticket &&
      r.ids.includes(x.id),
  );
  const last = attempts.find(
    (r) => !x.agent || sameTarget(x.agent, runAgent(r)),
  );
  const other = attempts.find(
    (r) => x.agent && !sameTarget(x.agent, runAgent(r)),
  );
  return { last, other, ok: last && statsOf(last, [x.id]).full === 1 };
}
function queueGroups() {
  const groups = new Map();
  for (const t of S.queue) {
    const x = queued(t),
      k = targetKey(x.agent);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  return [...groups.values()];
}
function queuePanel() {
  openBox(
    "待回归 · " + latest(),
    queueGroups()
      .map((tokens, j) => {
        const agent = queued(tokens[0]).agent;
        return `<section class="queueGroup">${bar(`<h3>${agent ? esc(agentName(agent)) : "需选择执行对象"}</h3>`, b("queueRun", online ? "执行回归" : "演示回归", j, "primary"))}${tokens
          .map((t) => {
            const x = queued(t),
              { last, ok, other } = checkStatus(t);
            return `<article class="entry"><b>${esc(x.id + "　" + source(latest(), x.id).title)}</b> ${tag(last ? (ok ? "已通过待确认" : "未通过") : "未执行", ok ? "" : "amber")}<div class="line">${x.rid ? ref(x.id, x.rid, "原始证据") : ""}${b("diff", esc(x.ver) + " 变更", x.ver, "ghost")}${last ? ref(x.id, last.id, "回归结果") : ""}${other ? ref(x.id, other.id, "其他对象结果 · 不计入结案") : ""}${b("unqueue", ok ? "确认结案" : "移出清单", t, ok ? "pale" : "ghost")}</div></article>`;
          })
          .join("")}</section>`;
      })
      .join("") +
      `<small>按来源 Agent 分组。使用当前题库执行，原对象全部轮次通过后由你确认结案。</small>` +
      (S.closedChecks.length
        ? `<details ${S.queue.length ? "" : "open"}><summary>已结案 ${S.closedChecks.length} 题</summary>${S.closedChecks.map((x) => `<article class="entry">${esc([x.id, x.agent && agentName(x.agent), x.ver, x.time].filter(Boolean).join(" · "))} ${x.rid ? ref(x.id, x.rid, "原始证据") : ""} ${ref(x.id, x.run, "回归结果")}</article>`).join("")}</details>`
        : ""),
  );
}
let executionContext = null;
function retryRun(ids, ver, ctx, drafts = []) {
  const target = ctx.agent;
  selectedAgents = agentList()
    .filter((x) => sameTarget(x, target))
    .map((a) => a.id);
  configure(ids, ver, drafts, ctx);
}
function targetWarning() {
  if (!executionContext) return "";
  const a = executionContext.agent;
  const label = a ? esc(agentName(a)) : "未指定";
  const matched =
    selectedAgents.length === 1 &&
    agentList().some((x) => x.id === selectedAgents[0] && sameTarget(a, x));
  return note(
    `原评测对象　${label}。${matched ? "已沿用原对象和版本。" : selectedAgents.length ? "已更换执行对象，请核对目标及数据权限。" : "请手动选择可用的执行对象。"}`,
    matched ? "" : "warn",
  );
}

function historicalAgents() {
  const map = new Map();
  for (const r of runs()) {
    const a = runAgent(r);
    if (a && !r.smoke && !r.replay) map.set(targetKey(a), a);
  }
  return [...map.values()];
}
function scopeBanner(r, list) {
  const recent = list.find((x) => !x.smoke && !x.replay && !x.draftRun);
  if (formalBatch(r) && (!recent || r === recent)) return "";
  const remaining = all(latest()).filter((q) => !r.ids.includes(q.id)).length;
  const coverage = remaining
    ? " · 当前题库另有 " + remaining + " 题未覆盖"
    : "";
  const current = formalBatch(r)
    ? `主指标 · ${esc(overviewName(r))} · 完整评测 ${r.ids.length} 题`
    : `当前仅展示${runKind(r)} · ${r.ids.length} 题，不能代表全部用例`;
  const other = formalBatch(r) ? recent : list.find(formalBatch);
  return `<div class="scopeNote"><span>${current}${coverage}</span>${other ? b("selectOverview", `${formalBatch(r) ? "最近" + runKind(other) + " · " + esc(runAgent(other)?.name || "") : "返回完整评测"} · ${other.ids.length} 题 ${i("right", 14)}`, other.id, "link") : ""}</div>`;
}
const inputCacheKey = "meridian-need-v1";
function cachedNeed() {
  try {
    return sessionStorage.getItem(inputCacheKey) || "";
  } catch {
    return "";
  }
}
function cacheNeed(text) {
  try {
    if (text) sessionStorage.setItem(inputCacheKey, text);
    else sessionStorage.removeItem(inputCacheKey);
  } catch {
    say("当前浏览器无法暂存需求，请保留原文。");
  }
}
document.addEventListener("input", (e) => {
  if (e.target.id === "need") cacheNeed(e.target.value);
});
function selectRun(id) {
  reportId = id;
  reportSearch = "";
  exactScene = false;
  reportFilter = "all";
  baseId = defaultBaseId(batch(id));
  compareAnchor = "";
}

function inlineFooter(left, right) {
  return inlineCase < 0
    ? footer(left, right)
    : footer(
        `正在编辑第 ${inlineCase + 1} 题`,
        b("saveInline", "保存本题并返回", inlineCase, "primary"),
      );
}
function stackTable(box, type) {
  if (!box) return;
  box.classList.add("compactRows", type + "Rows");
  const labels = [...box.querySelectorAll("th")].map((el) =>
    el.textContent.trim(),
  );
  for (const row of box.querySelectorAll("tbody tr"))
    [...row.cells].forEach((el, j) => (el.dataset.column = labels[j]));
}
function decorateReportTables() {
  for (const box of $$("main .scroll")) {
    const headers = [...box.querySelectorAll("thead th")].map((h) =>
      h.textContent.trim(),
    );
    if (headers.length < 2) continue;
    box.classList.add("reportCards");
    for (const row of box.querySelectorAll("tbody tr")) {
      [...row.cells].forEach(
        (cell, k) => (cell.dataset.column = headers[k] || ""),
      );
    }
  }
}
