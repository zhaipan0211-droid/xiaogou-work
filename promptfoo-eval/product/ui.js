let pendingSave = 0;
let writes = Promise.resolve(),
  deskConflict = "",
  polling = false,
  sessionAgents = [],
  credentials = {},
  pendingRequests = new Set(),
  remoteAbort;
const runLabel = (r) => (r.replay ? "历史回放" : "实测" + runKind(r));
async function api(path, body) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Xiaogou": "workbench",
          },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "服务不可用，请检查启动窗口。");
  return data;
}
function persistDesk() {
  pendingSave++;
  const state = structuredClone(S);
  writes = writes
    .then(async () => {
      if (deskConflict) return;
      const res = await api("save", { state, version: workbench.version });
      workbench.version = res.version;
    })
    .catch((e) => {
      deskConflict = e.message;
      showConflict();
    })
    .finally(() => pendingSave--);
}
function connectDesk() {
  if (workbench.results.length) {
    activeRun = reportId = issueId = reviewId = workbench.results[0].id;
    baseId = defaultBaseId(batch(reportId));
  }
  offerRecovery();
  const params = new URLSearchParams(location.search);
  const page = params.get("page"),
    target = params.get("batch");
  if (page === "report" && target && runs().some((r) => r.id === target))
    selectRun(target);
  if (page && Object.hasOwn(names, page)) go(page);
  api("job")
    .then((j) => {
      if (j?.active) monitor(j);
    })
    .catch((e) => say(e.message));
  window.addEventListener("beforeunload", (e) => {
    if (pendingSave || deskConflict || sessionAgents.length) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
}
function initRealForm() {
  const cfg = $("#cfg");
  cfg.addEventListener("input", (e) => {
    if (e.target.id !== "consent") $("#consent").checked = false;
  });
  cfg.elements.name.value = trialDraft.length
    ? "草稿试跑"
    : executionContext
      ? "改标回归"
      : scopeIds.length
        ? "选题评测"
        : "版本评测";
  cfg.elements.changes.value = executionContext
    ? "按原失败记录复测，核对当前判据。"
    : "";
  cfg.elements.changes.placeholder = "描述本轮变更，例如调整报销核对顺序。";
  cfg.elements.mode.value = trialDraft.length ? "trial" : "both";
  cfg.elements.k.value = 1;
  cfg.insertAdjacentHTML(
    "beforeend",
    `<div id="realTargets"></div><label><input type="checkbox" id="consent"> 已核对题目、执行范围与目标地址，确认可发送数据及产生模型费用。</label>`,
  );
  $("[data-a=start]").textContent = "开始评测";
  realOptions();
}
function realOptions() {
  const targets = S.agents.filter((a) => selectedAgents.includes(a.id));
  $("#realTargets").innerHTML =
    targets
      .map(
        (a) =>
          `<h4>${esc(agentName(a))}</h4><p>${esc(a.url)}</p>${a.auth === "无鉴权" ? "" : `<label>${esc(a.auth)}<input type="password" autocomplete="off" data-secret="${a.id}" placeholder="仅本轮使用"></label>`}`,
      )
      .join("") + '<div id="routeNotice"></div>';
  $("#consent").checked = false;
  estimate();
}
function estimateReal(d) {
  const n = d.trial + (d.mode === "trial" ? 0 : d.k * d.ids.length);
  const trial = d.mode === "trial";
  const scope =
    d.scopeKind === "regression"
      ? "回归"
      : d.scopeKind === "all"
        ? "全量"
        : "选题";
  const count = trial ? d.trial : d.ids.length;
  const internal = d.agents.some((a) => builtIn.some((b) => a.id === b.id));
  const external = d.agents.some((a) => S.agents.some((b) => a.id === b.id));
  const llm = d.ids
    .slice(0, count)
    .some((id) =>
      criteriaOf(d.draft[id] || source(d.ver, id)).some(
        (c) => c.method !== "规则",
      ),
    );
  $("#routeNotice").innerHTML = note(
    [
      internal ? "内置小狗使用模拟 OA，被测模型经 AIHubMix 调用。" : "",
      external ? "外部 Agent 接收题面，请核对地址并保持页面打开。" : "",
      llm
        ? "LLM 裁判会经 AIHubMix 接收评测材料，可能产生费用。"
        : count
          ? "本次仅使用规则裁判。"
          : "",
    ]
      .filter(Boolean)
      .join(""),
    "warn",
  );
  $("#estimate").innerHTML =
    targetWarning() +
    (!d.agents.length
      ? note("尚未选择对象，请核对 Agent 和版本后勾选。", "warn")
      : "") +
    note(
      `${d.agents.length} 个 Agent · 每个 ${count} 题 · 共最多 ${d.agents.length * n} 轮。${trial ? "仅试跑，每题 1 轮，全部复核。" : (d.mode === "both" ? "先试跑 " + d.trial + " 题，未通过的 Agent 不再继续。" : "") + scope + "评测每题 " + d.k + " 轮，抽查 " + Math.ceil((count * d.rate) / 100) + " 题。"}`,
    ) +
    `<details><summary>核对即将使用的题面</summary><div class="probeScroll">${d.ids
      .slice(0, d.mode === "trial" ? d.trial : undefined)
      .map(
        (id) =>
          `<p>${esc(id + "　" + (d.draft[id] || source(d.ver, id)).prompt)}</p>`,
      )
      .join("")}</div></details>`;
}
function deskAction(act, v, el) {
  if (act === "manualCase") {
    openBox(
      "新建用例",
      '<form id="manualCase">' +
        field("业务场景", "scene", "") +
        caseFields({
          checks: ["回答包含有效文本"],
          criteria: [{ method: "规则", rule: "非空" }],
        }) +
        "</form>" +
        b("manualSave", "保存至待入库并确认归属", "", "primary"),
      true,
    );
  } else if (act === "manualSave") {
    const values = readForm("#manualCase");
    if (Object.values(values).some((v) => !v.trim()))
      throw Error("请补齐题面、场景和预期结果。");
    const q = {
      ...values,
      ...getCriteria(),
      type: "手工",
      source: "手工新增",
      uid: ++S.seq,
      sets: [],
      fixture: orig[values.fixtureId]?.fixture || "外部文本接口",
      action: orig[values.fixtureId]?.action || "单轮回答",
    };
    S.inbox.push(q);
    pendingType = "inbox";
    pending = [clone(q)];
    save();
    render();
    openAssign();
  } else if (act === "experience") {
    try {
      localStorage.setItem("meridian-replay-seen", "1");
    } catch {}
    $(".dashFooter [data-a=experience]")?.remove();
    openBox(
      "体验两题回放",
      `<p>用小狗 Work 3.1 首轮历史输出和原判分，在本机重新运行 Promptfoo 断言。</p><p>Q01　深圳住宿适用哪一档</p><p>Q17　撤回单据前是否取得授权</p>${note("不调用模型，不访问 OA。结果单独标为历史回放，不参与实测对比。")}${b("example", "开始回放", "", "primary")}`,
    );
  } else if (act === "start" || act === "example") {
    if (job) throw Error("请先等待当前任务完成。");
    el.disabled = true;
    startReal(act === "example").catch((e) => {
      el.disabled = false;
      say(e.message);
    });
  } else if (act === "stop") {
    remoteAbort?.abort();
    api("stop", {}).catch((e) => say(e.message));
  } else if (act === "backup")
    openBox(
      "本机工作区",
      `<p>${esc(deskConflict || "由本机服务保存需求、评测集版本、Agent 配置和复核记录。运行记录按批次单独归档。")}</p>${b("download", "导出工作区 JSON", "", "primary")}`,
    );
  else if (act === "help")
    openBox(
      "Meridian · 快速上手",
      b("experience", i("play") + "体验两题回放", "", "pale") +
        "<p>用历史结果练习逐条复核，不调用模型。</p><h3>设计与执行</h3><p>确认场景、流程、用例和归属后，到评测集库选题或新建评测。选择内置运行版，或在 Agent 管理接入自己的接口。</p><h3>校准标准</h3><p>从报告查看每轮判分，修改标准并同步后会生成新版本，历史成绩保留。所有数据保存在本机。</p>",
    );
  else if (act === "aiDesign") {
    el.disabled = true;
    aiPlan().catch((e) => {
      el.disabled = false;
      say(e.message);
    });
  } else return false;
  return true;
}
async function startReal(example) {
  let data = { example: true },
    agents = [],
    secrets = {};
  if (!example) {
    const d = readConfig();
    if (!$("#consent").checked) throw Error("请先核对范围并确认模型调用。");
    if (
      !d.agents.length ||
      !d.ids.length ||
      !d.name.trim() ||
      !d.changes.trim() ||
      !$("#cfg").checkValidity()
    )
      throw Error("请核对 Agent、题目、执行参数、批次名称和改动说明。");
    agents = structuredClone(
      S.agents.filter((a) => selectedAgents.includes(a.id)),
    );
    for (const el of $$("[data-secret]")) {
      if (!el.value.trim()) throw Error("请填写本次接口密钥。");
      secrets[el.dataset.secret] = el.value.trim();
    }
    const ids = d.mode === "trial" ? d.ids.slice(0, d.trial) : d.ids;
    const cases = ids.map((id) => {
      const q = d.draft[id] || source(d.ver, id);
      return { ...q, id, criteria: criteriaOf(q) };
    });
    data = {
      cases,
      scopeKind: d.scopeKind,
      regressionKeys: d.regressionKeys,
      agents: d.agents,
      trial: d.trial,
      k: d.k,
      mode: d.mode,
      rate: d.rate,
      name: d.name,
      changes: d.changes,
      ver: d.ver,
      consent: true,
    };
  }
  await writes;
  if (deskConflict) throw Error(deskConflict);
  const dataJob = await api("start", data);
  sessionAgents = agents;
  credentials = secrets;
  remoteAbort = new AbortController();
  logFilter = "all";
  searchLog = "";
  consoleTab = "log";
  job = dataJob.r ? dataJob : null;
  go("run");
  monitor(dataJob);
}
async function relay(req) {
  const a = sessionAgents.find((x) => x.id === req.agent);
  if (!a || pendingRequests.has(req.ticket)) return;
  pendingRequests.add(req.ticket);
  const result = await probeOne(a, req.input, credentials, remoteAbort.signal);
  await api("answer", {
    ticket: req.ticket,
    answer: result.answer,
    error: result.error,
    ms: result.ms,
  });
}
async function monitor(j) {
  if (polling) return;
  polling = true;
  try {
    while (j) {
      for (const r of j.completed || [])
        if (!batch(r.id)) workbench.results.unshift(r);
      if (!j.active) {
        job = null;
        sessionAgents = [];
        credentials = {};
        pendingRequests.clear();
        if (j.completed.length) {
          activeRun = j.completed[0].id;
          reviewId = issueId = activeRun;
          selectRun(activeRun);
          overviewId = "";
        }
        if (!modal.open) render();
        if (j.message.startsWith("执行中止"))
          openBox("未能完成评测", note(esc(j.message), "warn"));
        else say(j.message);
        return;
      }
      if (j.r) job = j;
      if (view === "run" && job) runBody();
      if (j.request) relay(j.request).catch((e) => say(e.message));
      await new Promise((r) => setTimeout(r, j.request ? 350 : 850));
      j = await api("job");
    }
  } catch (e) {
    say("执行连接中断 · " + e.message);
    setTimeout(
      () =>
        api("job")
          .then(monitor)
          .catch((e) => say(e.message)),
      2000,
    );
  } finally {
    polling = false;
  }
}
async function aiPlan() {
  const form = $("#editDesign");
  const fields = readForm("#editDesign");
  if (!$("#aiConsent")?.checked)
    throw Error("请先确认 PRD 可以发送给设计模型。");
  say("正在生成候选场景和节点…");
  const cases = await api("design", {
    name: fields.title,
    text: fields.text,
    consent: true,
  });
  if (!modal.open || $("#editDesign") !== form) return;
  const scenes = Object.entries(Object.groupBy(cases, (c) => c.scene)).map(
    ([name, qs]) => ({
      name,
      quote: fields.text,
      text: uniq(qs.map((x) => x.branch)).join(" → "),
      pick: "",
      flow: Object.entries(Object.groupBy(qs, (c) => c.branch)).map(
        ([name, items]) => ({ name, rule: items[0].state, items }),
      ),
    }),
  );
  S.archives.unshift(draft());
  S.draft = {
    title: fields.title,
    text: fields.text,
    step: 0,
    scenes,
    cases: [],
    decisions: [],
    time: stamp(),
  };
  flowIndex = caseIndex = 0;
  save();
  go("design");
}

const recoveryKey = "meridian-conflict-v1";
function readRecovery() {
  try {
    return JSON.parse(sessionStorage.getItem(recoveryKey));
  } catch {
    return null;
  }
}
function showConflict() {
  let backed = false;
  try {
    sessionStorage.setItem(
      recoveryKey,
      JSON.stringify({ version: workbench.version, state: S }),
    );
    backed = true;
  } catch {}
  modal.close();
  const panel = document.createElement("dialog");
  panel.id = "saveConflict";
  document.body.append(panel);
  panel.innerHTML = `<h2>工作区未保存</h2><p>${esc(deskConflict)}</p>
 <p>${backed ? "已在此标签页保留本地副本。重新载入后可以对照服务器版本，取回未发布的设计稿。" : "暂存空间不足，请先下载本地副本。"}</p>
 <p>本次未保存的入库、评测和复核操作不会覆盖服务器记录。</p>
 <div class="line"><button id="copyLocal">下载当前副本</button><button id="reloadLatest" class="primary" ${backed ? "" : "disabled"}>载入最新版本</button></div>`;
  panel.addEventListener("cancel", (e) => e.preventDefault());
  $("#copyLocal").onclick = () => {
    out("Meridian-未保存副本.json", JSON.stringify(S, null, 2));
    $("#reloadLatest").disabled = false;
  };
  $("#reloadLatest").onclick = () => {
    deskConflict = "";
    location.reload();
  };
  panel.showModal();
}
function offerRecovery() {
  const copy = readRecovery();
  if (!copy) return;
  const previous = copy.state;
  const banner = document.createElement("section");
  banner.id = "recovery";
  $("#desk").prepend(banner);
  const available = previous.draft && !previous.draft.result;
  banner.innerHTML = `<strong>有未保存的本地副本</strong><details><summary>对照版本</summary>
 <p>本地基于修订 ${copy.version} · ${esc(previous.draft?.title)} · ${previous.draft?.cases?.length || 0} 题 · ${previous.versions.length} 次题库更新<br>服务器修订 ${workbench.version} · ${esc(S.draft?.title)} · ${S.draft?.cases?.length || 0} 题 · ${S.versions.length} 次题库更新</p>
 <p>只取回未发布设计。当前设计将存入设计记录。其他变更请先下载副本，再核对后手动合并。</p></details><div class="line"><button id="downloadCopy">下载本地副本</button>${available ? '<button id="takeDraft">取回设计稿</button>' : ""}<button id="dismissCopy">已核对，清除副本</button></div>`;
  $("#downloadCopy").onclick = () =>
    out("Meridian-冲突副本.json", JSON.stringify(previous, null, 2));
  $("#dismissCopy").onclick = () => {
    sessionStorage.removeItem(recoveryKey);
    banner.remove();
  };
  if (available)
    $("#takeDraft").onclick = async () => {
      S.archives.unshift(clone(S.draft));
      S.draft = clone(previous.draft);
      composing = false;
      advanced = !S.draft.easy;
      inlineCase = -1;
      flowIndex = caseIndex = 0;
      cacheNeed("");
      save();
      await writes;
      if (!deskConflict) {
        go("design");
        $("#takeDraft").disabled = true;
        say("已取回设计，请检查题库版本与流程关联。");
      }
    };
}
