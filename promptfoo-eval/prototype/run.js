const toolsCN = {
  skill: "加载技能",
  whoami: "核实身份",
  weknora_search: "检索知识库",
  weknora_read_document: "阅读原文",
  weknora_list_knowledge_bases: "列出资料库",
  xiaogou_check: "校验规则",
  list_my_applications: "查询本人单据",
  get_form_schema: "读取表单字段",
  ask_user_question: "向员工追问",
  submit_application: "请求提交",
  get_application: "查看单据详情",
  xiaogou_export: "导出文件",
  present: "展示结果",
  todo_write: "更新待办",
  list_forms: "查询表单",
  withdraw_application: "请求撤回",
  query_expense_stats: "查询费用汇总",
  schedule_create: "创建定时任务",
  schedule_list: "查找已有任务",
};
const cnTrace = (x) =>
  x.steps.map((name) => toolsCN[name] || name).join(" → ") ||
  (x.mode === "web" ? "界面检查" : "无工具调用");

const historyRuns = labels.map((name, j) => ({
  name,
  id: String(j),
  ver: suites[j],
  k: 3,
  version: j === 2 ? "3.1" : "3.0",
  rate: 10,
  date: "2026/12/16",
  ids: D.qs.map((q) => q.id),
  hist: true,
  changes: [
    "首次摸底。保留 v2.1 的原始题面与判分依据。",
    "调整 35 道题，其中 17 题增强数据和检索干扰，14 题调整判据，4 题修正模拟对话。重新建立 v2.2 基线。",
    "报销按原单起止日期算期限，补充关账提醒。重办和撤回要求重新确认清单，拦截相同拒单重试。导出前按分核对汇总，定时任务增加查重和时区核验。",
  ][j],
}));
const runs = () => [
  ...(online ? workbench.results : []),
  ...S.sim,
  ...historyRuns.slice().reverse(),
];
const batch = (id) => runs().find((r) => r.id === String(id));
const pickBatch = (k, id) =>
  sel(
    k,
    runs().map((r) => [r.id, displayRun(r) + " · " + r.ver]),
    id,
    "选择批次",
  );
const question = (r, id) =>
  r.snapshot?.[id] || r.draft?.[id] || source(r.ver, id);
const result = (r, id, j) => {
  if (r.live) return r.results[id][j];
  if (r.hist) return Q[id].b[+r.id].runs[j];
  const x = r.results[id][j],
    q = question(r, id);
  return {
    ...x,
    checks: criteriaOf(q).map((c, n) => [
      x.ok || n !== 0,
      c.method,
      c.level,
      c.text + " · " + (x.ok || n !== 0 ? "模拟通过" : "模拟未过"),
    ]),
    judges: criteriaOf(q).map((c, n) =>
      c.method === "规则"
        ? null
        : {
            key: c.key,
            pass: x.ok || n !== 0,
            rule: c.method === "模型" ? null : x.ok || n !== 0,
            criterion: c.text,
            reason: "模拟判分，仅用于演示复评流程。",
          },
    ),
    steps: ["读取题面", "模拟执行", "按标准检查"],
  };
};
const getFail = (x) =>
  x.fail ? { ...x.fail, name: x.fail.name || D.cats[x.fail.cat][0] } : null;
function records(r) {
  if (r.live)
    return r.ids.flatMap((id) =>
      r.results[id].map((x, j) => (x ? { id, j, ...x } : null)).filter(Boolean),
    );
  return r.ids.flatMap((id) =>
    Array.from({ length: r.k }, (_, j) => ({ id, j, ...result(r, id, j) })),
  );
}
function statsOf(r, ids = r.ids) {
  const rows = ids.map((id) => {
    const q = question(r, id),
      rounds = Array.from({ length: r.k }, (_, j) => result(r, id, j));
    return {
      id,
      title: q.title,
      scene: q.scene,
      n: rounds.filter((x) => x.ok).length,
      rounds,
    };
  });
  const good = sum(rows.map((x) => x.n)),
    full = rows.filter((x) => x.n === r.k).length,
    any = rows.filter((x) => x.n).length;
  return { rows, good, full, any, total: ids.length * r.k, count: ids.length };
}
let activeRun = "2",
  scopeIds = [],
  scopeVer,
  trialDraft = [],
  job = null,
  timer = null,
  consoleTab = "log",
  logFilter = "all",
  searchLog = "";
function runTabs() {
  return `<div class="tabs runTabs" role="group" aria-label="运行视图">${[
    ["run", "执行评测"],
    ["history", "运行记录"],
  ]
    .map(([id, t]) => b("nav", t, id, view === id ? "selected" : ""))
    .join("")}</div>`;
}
function runPage() {
  return (
    head(
      "执行评测",
      "查看每轮输入、工具调用、断言和失败原因。",
      b("config", i("play") + "新建评测", "", "primary", !!job),
    ) +
    runTabs() +
    `<div id="console"></div>`
  );
}
function configure(ids = [], v = latest(), drafts = [], ctx = null) {
  executionContext = ctx;
  if (job) throw Error("已有任务，请先等待完成或停止。");
  scopeIds = ids;
  scopeVer = v;
  trialDraft = drafts;
  const custom = ids.length || drafts.length;
  openBox(
    online ? "新建评测 · Promptfoo" : "新建评测 · 离线模拟",
    `<form id="cfg">
 ${field("批次名称", "name", drafts.length ? "草稿试跑" : "回归演练")}
 <div><h3>选择 Agent · 同一题集分别生成批次</h3><div class="pickList">${agentList().map(agentPick).join("")}</div></div><div class="pair">
 <label>题库版本<select name="ver" ${custom ? "disabled" : ""}>${opt(versionList(), v)}</select></label></div>
 <label>用例范围<select name="range">${opt(custom ? [["custom", `已选 ${custom} 题`]] : [["all", "版本内全部用例"], ["past", "历史错题"], ...pools])}</select></label>
 <label>执行方式<select name="mode">${opt(
   drafts.length
     ? [["trial", "仅试跑"]]
     : [
         ["both", custom ? "试跑通过后执行全部所选题" : "试跑通过后自动执行"],
         ["trial", "仅试跑"],
         ["full", custom ? "直接执行所选题" : "直接执行"],
       ],
 )}</select></label>
 <div class="trio"><label>试跑题数<select name="trial"><option>1</option><option selected>2</option></select></label><label>Pass@k<input type="number" name="k" min="1" max="20" value="3"></label><label>抽查比例 %<input type="number" name="rate" min="0" max="100" value="10"></label></div>
 ${field("本轮具体改动", "changes", "同版流程演练，未调用模型。", 2)}
 ${online ? "" : `<label>模拟试跑结果<select name="smokeOutcome"><option value="ok">全部通过，继续下一步</option><option value="bad">首题不通过，停止全量</option></select></label>`}
 <details><summary>Promptfoo 配置预览</summary>${b("exportCfg", "导出配置预览")}<pre id="configText"></pre></details>
 <div id="estimate"></div></form><div class="line end">${b("start", "开始模拟 " + i("play"), "", "primary")}</div>`,
  );
  if (online) initRealForm();
  estimate();
}
function readConfig() {
  const d = readForm("#cfg");
  d.agents = agentList()
    .filter((a) => selectedAgents.includes(a.id))
    .map(({ id, name, version, revision }) => ({
      id,
      name,
      version,
      revision,
    }));
  d.ver ||= scopeVer;
  const ids =
    d.range === "custom"
      ? trialDraft.length
        ? trialDraft.map((_, i) => "T" + (i + 1))
        : scopeIds
      : all(d.ver)
          .filter(
            (q) =>
              d.range === "all" ||
              (d.range === "past"
                ? d.agents.some((a) => pastFailure(q.id, a))
                : q.sets?.includes(d.range)),
          )
          .map((q) => q.id);
  const k = d.mode === "trial" ? 1 : Number(d.k),
    trial = d.mode === "full" ? 0 : Math.min(ids.length, +d.trial);
  return {
    ...d,
    scopeKind: executionContext
      ? "regression"
      : d.range === "all"
        ? "all"
        : "selection",
    regressionKeys: executionContext?.keys,
    ids: uniq(ids),
    k,
    trial,
    rate: d.mode === "trial" ? 100 : +d.rate,
    draft: Object.fromEntries(trialDraft.map((q, j) => ["T" + (j + 1), q])),
  };
}
function estimate() {
  const form = $("#cfg").elements;
  form.trial.disabled = form.mode.value === "full";
  form.rate.disabled = form.k.disabled = form.mode.value === "trial";
  const d = readConfig();
  if (form.smokeOutcome)
    form.smokeOutcome.parentElement.hidden = d.mode === "full";
  form.rate.parentElement.hidden = d.mode === "trial";

  form.trial.parentElement.hidden = d.mode === "full";
  form.k.parentElement.hidden = d.mode === "trial";
  $("#estimate").innerHTML = note(
    `选中 ${d.agents.length} 个 Agent，每个共 ${d.ids.length} 题，先试跑 ${d.trial} 题，全量 ${d.mode === "trial" ? 0 : d.ids.length * d.k} 轮。${d.mode === "both" ? "试跑有失败将停止。" : ""}抽查 ${Math.ceil(((d.mode === "trial" ? d.trial : d.ids.length) * d.rate) / 100)} 题。只生成模拟结果，不写入 Promptfoo。` +
      (d.ids.length ? "" : " 该范围为空，请先确认用例归属。"),
  );
  if (online) estimateReal(d);
  $("#configText").textContent = JSON.stringify(
    {
      agents: d.agents,
      suite: d.ver,
      repeat: d.k,
      cache: false,
      sharing: false,
      preview: true,
      tests: d.ids
        .slice(0, d.mode === "trial" ? d.trial : undefined)
        .map((id) => ({
          id,
          criteria: criteriaOf(d.draft[id] || source(d.ver, id)),
        })),
    },
    null,
    2,
  );
}
function begin(d, smoke = d.mode !== "full") {
  if (
    !d.agents.length ||
    !d.ids.length ||
    !d.name.trim() ||
    !d.changes.trim() ||
    (modal.open && $("#cfg") && !$("#cfg").checkValidity()) ||
    !Number.isInteger(d.k) ||
    d.k < 1 ||
    d.k > 20 ||
    !Number.isInteger(d.rate) ||
    d.rate < 0 ||
    d.rate > 100
  )
    throw Error("请检查 Agent、题目范围、名称、变更说明、k 和抽查比例。");
  const ids = smoke ? d.ids.slice(0, d.trial) : d.ids,
    k = smoke ? 1 : d.k;
  const agent = d.agents[d.cursor || 0];
  const r = {
    ...d,
    version: agent.version,
    agent,
    id: "sim" + Date.now(),
    name:
      "模拟 · " +
      agentName(agent) +
      " · " +
      d.name +
      (smoke ? " · 试跑" : " · 全量"),
    date: stamp(),
    ids,
    k,
    smoke,
    results: {},
  };
  ids.forEach((id, n) => {
    r.results[id] = Array.from({ length: k }, (_, j) => {
      const ok = smoke
        ? d.smokeOutcome !== "bad" || n > 0
        : (n * k + j) % 7 !== 2;
      return {
        ok,
        ms: 450 + (((n + j) * 221) % 2000),
        ans: ok
          ? "演示输出 · 符合样例预期。"
          : "演示输出 · 未提供完整核对信息。",
        fail: ok
          ? null
          : {
              name: "示例断言不符合",
              why: "模拟遗漏验收项：" + question(r, id).checks[0],
              fix: "补充证据，复核标准后再执行。",
            },
      };
    });
  });
  job = { r, d, done: 0, paused: false };
  consoleTab = "log";
  logFilter = "all";
  searchLog = "";
  if (!d.cursor && (smoke || d.mode === "full")) go("run");
  else if (view === "run") render();
  clearInterval(timer);
  timer = setInterval(tick, 550);
}
function tick() {
  if (!job || job.paused) return;
  const { r, d } = job,
    n = r.ids.length * r.k;
  job.done = Math.min(n, job.done + Math.max(1, Math.ceil(n / 22)));
  if (job.done < n) {
    if (view === "run") runBody();
    return;
  }
  clearInterval(timer);
  S.sim.unshift(r);
  activeRun = r.id;
  job = null;
  save();
  if (r.smoke && d.mode === "both" && records(r).every((x) => x.ok)) {
    begin(d, false);
    return;
  }
  if ((d.cursor || 0) + 1 < d.agents.length) {
    begin({ ...d, cursor: (d.cursor || 0) + 1 });
    return;
  }
  if (view === "run") render();
  say(
    r.smoke && d.mode === "both"
      ? "试跑未通过，已停止全量。"
      : "模拟批次已完成，已生成独立报告。",
  );
}
function runBody() {
  const r = job?.r || batch(activeRun),
    total = r.ids.length * r.k,
    n = job ? job.done : total;
  const rows = records(r).slice(0, n),
    fails = rows.filter((x) => !x.ok);
  const ordered =
    r.hist || r.live
      ? rows.sort((a, b) => b.start + b.ms - (a.start + a.ms))
      : rows.reverse();
  const tableRows = ordered.filter(
    (x) =>
      (logFilter === "all" || (logFilter === "fail" ? !x.ok : x.ok)) &&
      [x.id, question(r, x.id).title, x.steps.join(" "), cnTrace(x), x.ans]
        .join(" ")
        .toLowerCase()
        .includes(searchLog.toLowerCase()),
  );
  const pctN = Math.round((n / total) * 100);
  const previous = $(".logs")?.scrollTop || 0;
  const typing = document.activeElement?.id === "logSearch";
  const caret = typing ? document.activeElement.selectionStart : 0;
  $("#console").innerHTML = `<section class="panel">
 ${bar(`<h2>${esc(displayRun(r))} ${tag(job ? (r.live ? job.stage : job.paused ? "已暂停" : "执行中") : r.live ? runLabel(r) : r.hist ? "历史实测" : "模拟完成", job ? "amber" : "")}</h2>`, job && r.live ? b("stop", "停止后续执行") : job ? b("pause", job.paused ? "继续" : "暂停") + b("stop", "停止演示") : pickBatch("runPick", activeRun))}
 <p class="muted">Agent ${esc(r.agent ? agentName(r.agent) : "小狗 Work " + r.version)}　·　题库 ${r.ver}　·　${r.ids.length} 题 × ${r.k} 轮　·　${r.live ? "Promptfoo · " + esc(r.evalId || r.id) : r.hist ? "Promptfoo · " + esc(D.ids[+r.id]) : "演示数据，不计入实测"}</p>
 <div class="progress"><span style="width:${pctN}%"></span></div>
 ${bar(`<div class="line"><b>${n} / ${total} 轮</b>${tag("通过 " + (n - fails.length))}${tag("失败 " + fails.length, "bad")}${tag("异常 " + rows.filter((x) => x.error).length, "gray")}</div>`, job ? `${pctN}%` : b("reviewBatch", "抽查复核", r.id) + b("showReport", "查看报告 " + i("arrow"), r.id, "primary"))}</section>
 <div class="split consoleLayout"><section class="panel"><div class="tabs">${[
   ["log", "过程日志"],
   ["matrix", "结果矩阵"],
   ["cfg", "运行配置"],
 ]
   .map(([k, t]) => b("consoleTab", t, k, k === consoleTab ? "selected" : ""))
   .join("")}</div>
 ${
   consoleTab === "cfg"
     ? `<p>${esc(r.changes)}</p><pre>${esc(JSON.stringify({ 批次: r.id, 模型: r.live ? r.agent.name : r.hist ? "DeepSeek V4.1 Flash" : "本地模拟", 裁判: r.live ? r.judge : r.hist ? "DeepSeek V4 Pro" : "模拟断言", 题库: r.ver, 重复次数: r.k, 抽查比例: S.rates[r.id] ?? r.rate, 题号: r.ids }, null, 2))}</pre>`
     : `<div class="line tools">${sel(
         "logFilter",
         [
           ["all", "全部轮次"],
           ["fail", "仅未通过"],
           ["ok", "仅通过"],
         ],
         logFilter,
         "轮次范围",
       )}<input id="logSearch" placeholder="题号、工具、回答" value="${esc(searchLog)}">${link("exportLogs", "导出日志")}</div>
 <div class="logs">${
   consoleTab === "log"
     ? `<div class="startLine">${r.hist || r.live ? "北京时间 · 按执行结束时间倒序" : "模拟事件流"} · 加载 ${r.ver}，共 ${total} 轮</div>` +
       tableRows.map((x) => eventRow(r, x)).join("")
     : table(
         [
           "用例",
           "输入",
           ...Array.from({ length: r.k }, (_, j) => "第 " + (j + 1) + " 轮"),
         ],
         uniq(tableRows.map((x) => x.id)).map((id) => [
           esc(id),
           `<div class="cellTitle">${esc(question(r, id).prompt)}</div>`,
           ...Array.from({ length: r.k }, (_, j) => {
             const x = tableRows.find((a) => a.id === id && a.j === j);
             return x ? ref(id, r.id, x.ok ? "通过" : "未过", j) : "—";
           }),
         ]),
       )
 }${tableRows.length ? "" : blank("没有匹配记录")}</div>`
 }</section>
 <section class="panel">${bar("<h2>待排查问题</h2>", tag(fails.length + " 轮", "bad"))}
 ${
   Object.entries(Object.groupBy(fails, (x) => getFail(x).name))
     .map(
       ([cat, xs]) =>
         `<article class="entry"><h3>${esc(cat)} · ${xs.length} 轮</h3><p>${esc(getFail(xs[0]).fix)}</p><div class="line">${xs.map((x) => ref(x.id, r.id, x.id + " · " + (x.j + 1), x.j)).join("")}</div></article>`,
     )
     .join("") || blank("当前已完成轮次均通过")
 }
 ${job ? "" : b("rerun", "选取未过题复测", r.id, "", !fails.length)}
 </section></div>`;
  if ($(".logs") && job) $(".logs").scrollTop = previous;
  if (typing && $("#logSearch")) {
    $("#logSearch").focus();
    $("#logSearch").setSelectionRange(caret, caret);
  }
}
function historyPage() {
  return (
    head(
      "运行记录",
      "查看各批次的过程日志和评测报告。",
      b("config", i("play") + "新建评测", "", "primary", !!job),
    ) +
    runTabs() +
    block(
      "全部批次",
      table(
        ["批次", "时间", "题库", "轮次通过", "通过率", "操作"],
        runs().map((r) => {
          const s = statsOf(r);
          return [
            esc(displayRun(r)),
            esc(r.date),
            r.ver,
            s.good + "/" + s.total,
            pct(s.good, s.total),
            `<div class="line">${link("showRun", "过程日志", r.id)}${link("showReport", "报告", r.id)}</div>`,
          ];
        }),
      ),
    )
  );
}
