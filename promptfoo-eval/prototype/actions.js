function openAssign() {
  openBox(
    "确认归属 · " + (pendingType === "inbox" ? "待入库草稿" : latest()),
    assignGrid(pending, pendingType) +
      b("publish", "检查入集清单 " + i("arrow"), pendingType, "primary"),
    true,
  );
}
function restoreAssign() {
  modal.close();
  if (pendingType === "design") {
    render();
    return;
  }
  openAssign();
}
function showReport(id) {
  selectRun(id);
  go("report");
}
function showLogList() {
  openBox(
    "工作区变更记录",
    S.log
      .map(
        (x) =>
          `<article class="entry"><small>${x.time}</small><h3>${esc(x.title)}</h3><p>${esc(x.detail)}</p></article>`,
      )
      .join("") || blank("场景确认、入集和改标等操作会留存在这里。"),
  );
}
async function checkLegacy() {
  const panel = $("#legacyStatus");
  if (!panel) return;
  panel.textContent = "正在检查本机服务…";
  let status;
  if (online) {
    try {
      status = await api("legacy-status", {});
    } catch {}
  }
  if (!panel.isConnected) return;
  panel.innerHTML = [
    [
      "promptfoo",
      "Promptfoo 原版",
      "15500/eval/eval-16h-2026-12-16T08:55:17",
      "打开3.1评测.command",
    ],
    ["studio", "小狗工作台", "15510/", "打开小狗评测.command"],
  ]
    .map(
      ([id, name, path, file]) =>
        `<h4>${name} · ${!status ? "未检测" : status[id] ? "已连接" : "未连接"}</h4>` +
        (status && !status[id]
          ? ""
          : `<a target="_blank" rel="noopener" href="http://127.0.0.1:${path}">打开${name} ${i("link")}</a>`) +
        (!status?.[id]
          ? `<p class="muted">请先双击项目目录中的「${file}」${online ? "，再重新检查" : ""}。</p>`
          : ""),
    )
    .join("");
}
function original() {
  openBox(
    "原平台与资料",
    `
 <h4>本地评测档案</h4><div class="line">${oldFinal}${["查看执行过程", "小狗三轮评测", "3.0与3.1同题对比", "题目与判分标准"].map((t) => `<a href="./报告/batch-v22-v31-6cHdK1/${t}.html" target="_blank">${t}</a>`).join("")}</div><hr><p>两个旧平台独立启动，工作区分别保存。</p><div id="legacyStatus" aria-live="polite"></div>${online ? b("refreshLegacy", "重新检查") : ""}`,
  );
  checkLegacy();
}
function showHelp() {
  openBox(
    "原型体验指南",
    `<h3>从差旅 PRD 开始</h3><p>在用例设计中逐项纳入或排除核心场景。逐条确认节点与验收条件，审阅用例，最后手选一个评测集或暂不入库。</p>
 <h3>从 Q97 回写新标准</h3><p>打开报告中心，复核 Q97 第 2 轮。可填入等价时间判据示例，预览变化，确认后查看新版本和回归清单。</p>
 <h3>查看失败原因</h3><p>执行评测 → 仅未通过 → 打开失败轮次。历史记录来自三批实测。批量执行使用模拟数据。只有主动发送真实接口试跑时才访问所选地址。</p>
 ${note("历史错题是独立标签。只有你确认后，题目才归入黄金集、必过集、错题集或挑战集中的一个。")}
 <p>数据保存在当前浏览器。原型内的同步、入集和复测均为离线演示，不改动正式数据。</p>`,
  );
}
let backupDraft;
function showAssignPreview(j) {
  const q = pending[j];
  if (pendingType !== "design") pending = assignments();
  openBox(
    "检查用例 · " + esc(q.title),
    caseInfo(q) + b("restoreAssign", "返回选择"),
  );
}
function handle(act, v, el) {
  const d = draft(),
    s = chosen()[flowIndex];
  const [a, z] = v.split(":"),
    [id, rid] = v.split("|");
  if (online && deskConflict) throw Error("当前修改未保存，请先处理保存冲突。");
  if (dashboardAction(act, v, el)) return;
  if (quickAction(act, v, el)) return;
  if (online && deskAction(act, v, el)) return;
  switch (act) {
    case "sceneBatch":
      showReport(v);
      reportFilter = "all";
      reportSearch = el.dataset.task;
      exactScene = true;
      render();
      $("#resultRows").scrollIntoView({ block: "center" });
      break;
    case "newAgent":
      openAgent(v);
      break;
    case "agentPrev":
      Object.assign(agentDraft, readForm("#agentForm"));
      agentStep--;
      drawAgent();
      break;
    case "agentNext":
      agentNext();
      break;
    case "agentGuide":
      openBox(
        "同事接入指南",
        "<h3>1　确认接口</h3><p>使用测试环境的完整 POST 地址。OpenAI 兼容接口需模型 ID；HTTP JSON 将 {{input}} 放进 JSON 字符串，并指定回复字段；Dify 对话使用阻塞模式。</p><h3>2　核对消息</h3><p>检查请求预览，确认配置。密钥仅在真实接口试跑时使用。浏览器跨域访问须由目标服务允许，文件原型不会代理请求。</p><h3>3　同题对比</h3><p>勾选多个自定义 Agent 后，点击「对比回复」。也可在评测集库选题，点击「接口对比」逐题核对并发送。仅试跑文本，批量评测请在本机服务版中启动。</p>",
      );
      break;
    case "probeBank":
      bankProbe();
      break;
    case "probeNext":
      probeWizard(
        "",
        [...$$("#probeAgents input:checked")].map((el) => el.value),
        [...checked].map((id) => ({ id, input: source(version, id).prompt })),
      );
      break;
    case "probe":
      probeWizard(v);
      break;
    case "sendProbe":
      sendProbe().catch((e) => say(e.message));
      break;
    case "showProbe":
      showProbe(v);
      break;
    case "removeAgent":
      openBox(
        "移除本地配置？",
        note("此前的试跑和批次快照将保留。") +
          b("confirmRemove", "确认移除", v),
      );
      break;
    case "confirmRemove":
      S.agents = S.agents.filter((x) => x.id !== v);
      selectedAgents = selectedAgents.filter((x) => x !== v);
      save();
      go("agents");
      break;
    case "addCriterion":
      appendRule(v);
      break;
    case "removeCriterion":
      if ($$(".criterionEdit").length < 2)
        throw Error("每题至少保留一条标准。");
      el.closest(".criterionEdit").remove();
      break;
    case "mapZoom":
      if (!+v) scaleOffset = 0;
      mapZoom(+v);
      break;
    case "mapExpand":
      toggleMap();
      break;
    case "nodeEdit":
      flowIndex = +a;
      editor("flowEdit", z);
      break;
    case "node":
      nodeDialog(v);
      break;
    case "bind":
      bind();
      break;
    case "focusCase":
      caseIndex = +v;
      go("design");
      break;
    case "judgeFilter":
      filterJudges(v);
      break;
    case "judgeVote":
      castVote(v);
      break;
    case "cancelVote":
      castVote(v, true);
      break;
    case "voteNote":
      openBox(
        "异议依据",
        field("请写下证据或正确判断的依据", "why", S.votes[v].note, 4) +
          b("saveNote", "保存依据", v, "primary"),
      );
      break;
    case "saveNote":
      S.votes[v].note = $("[name=why]").value.trim();
      save();
      refreshVote();
      break;
    case "disagree":
      disagreement(v);
      break;
    case "voteExport":
      out(
        "裁判复评-" + v + ".json",
        JSON.stringify(
          {
            run: batch(v).name,
            votes: voteItems(batch(v)),
            history: S.voteHistory.filter((x) => x.key.startsWith(v + "|")),
          },
          null,
          2,
        ),
      );
      break;
    case "nav":
      if (v === "bank") {
        version = latest();
        query = pool = scope = "";
        checked.clear();
      }
      go(v);
      break;
    case "close":
      modal.close();
      break;
    case "log":
      showLogList();
      break;
    case "help":
      showHelp();
      break;
    case "refreshLegacy":
      checkLegacy();
      break;
    case "original":
      original();
      break;
    case "backup":
      openBox(
        "本地工作区",
        `<p>所有改动仅保存在此浏览器，可导出包含需求文本、评测集变更、复核记录的 JSON 文件。请妥善保存内部资料。</p><div class="line">${b("download", "导出工作区", "", "primary")}${b("reset", "重置原型数据")}</div>`,
      );
      break;
    case "download":
      out("Meridian备份.json", JSON.stringify(S, null, 2));
      break;
    case "reset":
      openBox(
        "重置原型？",
        note(
          "将清除当前浏览器内本原型的所有修改和模拟结果，恢复示例 PRD。不会改动原工作台。",
          "warn",
        ) + b("resetConfirm", "确认重置本机原型"),
      );
      break;
    case "resetConfirm":
      localStorage.removeItem(key);
      location.reload();
      break;
    case "archive":
      openBox(
        "设计记录",
        `<h3>当前 · ${esc(d.title)}</h3><p>${d.decisions.map((t, j) => stages[j] + " · " + t).join("<br>") || "等待场景确认"}</p>` +
          S.archives
            .map(
              (x, j) =>
                `<article class="entry">${bar(esc(x.title), b("restoreDesign", "继续查看", j))}<small>${esc(x.time)} · ${stages[x.step] || "已入集"}</small></article>`,
            )
            .join(""),
      );
      break;
    case "restoreDesign":
      S.draft = S.archives.splice(+v, 1)[0];
      composing = false;
      inlineCase = -1;
      advanced = !S.draft.easy;
      S.archives.unshift(d);
      flowIndex = caseIndex = 0;
      save();
      go("design");
      break;
    case "new":
    case "prd":
    case "sceneEdit":
    case "flowEdit":
    case "draftEdit":
      editor(act, v);
      break;
    case "saveDesign":
      editDesign(a, z);
      break;
    case "choose":
      d.scenes[+a].pick = d.scenes[+a].pick === z ? "" : z;
      save();
      render();
      break;
    case "locate": {
      const part = $("#origin" + v);
      part.scrollIntoView({ block: "center" });
      part.classList.add("flash");
      setTimeout(() => part.classList.remove("flash"), 2000);
      break;
    }
    case "back":
      openBox(
        "返回修改" + stages[d.step - 1] + "？",
        note(
          "修改上一步需重新确认后续内容，已生成的用例选择会重新计算。当前稿会备份到设计记录。",
          "warn",
        ) + b("backYes", "保存当前稿并返回", "", "primary"),
      );
      break;
    case "backYes":
      S.archives.unshift(clone(d));
      d.step--;
      d.decisions.length = d.step;
      flowIndex = caseIndex = 0;
      if (d.step === 1) chosen().forEach((x) => (x.approved = false));
      save();
      go("design");
      break;
    case "advance":
      stageAdvance();
      break;
    case "flowTab":
      flowIndex = +v;
      render();
      $(".flow").closest("section").scrollIntoView({ block: "center" });
      break;
    case "move":
      [s.flow[v - 1], s.flow[v]] = [s.flow[v], s.flow[v - 1]];
      s.approved = false;
      save();
      render();
      break;
    case "flowDel":
      if (s.flow.length > 1) s.flow.splice(+v, 1);
      s.approved = false;
      save();
      render();
      break;
    case "approveFlow":
      s.approved = true;
      log("确认业务流程", s.name + " · " + s.flow.length + " 个节点");
      flowIndex = chosen().findIndex((x) => !x.approved);
      if (flowIndex < 0) flowIndex = chosen().length - 1;
      save();
      render();
      break;
    case "caseTab":
      caseIndex = +v;
      render();
      break;
    case "pickCase":
      d.cases[caseIndex].decision = v;
      {
        let next = d.cases.findIndex((x) => !x.decision);
        if (next >= 0) caseIndex = next;
      }
      save();
      render();
      break;
    case "keepPending":
      d.cases.filter((c) => !c.decision).forEach((c) => (c.decision = "keep"));
      save();
      render();
      break;
    case "tryDraft":
      configure(
        [],
        latest(),
        d.cases.filter((x) => x.decision === "keep"),
      );
      break;
    case "runNew":
      configure(d.added, d.result);
      break;
    case "batchSet":
    case "clearSets":
      $$("input[data-set]").forEach(
        (x) => (x.checked = act === "batchSet" && x.value === v),
      );
      syncAssign();
      break;
    case "peek":
      showAssignPreview(+v);
      break;
    case "restoreAssign":
      restoreAssign();
      break;
    case "publish":
      if (pendingType !== "design") pending = assignments();
      preparePublish();
      break;
    case "cancelPublish":
      restoreAssign();
      break;
    case "confirmPublish":
      confirmPublish();
      break;
    case "assign":
      pendingType = "bank";
      pending = (v ? [v] : [...checked]).map((id) => source(latest(), id));
      openAssign();
      break;
    case "intakeToggle": {
      const section = $("#bankIntake");
      section.hidden = !section.hidden;
      el.setAttribute("aria-expanded", String(!section.hidden));
      el.innerHTML =
        i("design") + (section.hidden ? " 从需求生成" : " 收起需求");
      if (!section.hidden) $("#need").focus();
      break;
    }
    case "inbox":
      pendingType = "inbox";
      pending = clone(S.inbox);
      openAssign();
      break;
    case "bankDetail":
      bankDetail(v);
      break;
    case "diff":
      diff(v);
      break;
    case "pool":
      pool = v;
      checked.clear();
      render();
      break;
    case "bankExport":
      out("评测集-" + version + ".json", JSON.stringify(filtered(), null, 2));
      break;
    case "past":
      pastAgent = "";
      query = query === "@错题" ? "" : "@错题";
      checked.clear();
      render();
      break;
    case "bankRun":
      configure([...checked], version);
      break;
    case "revise":
      revise(id, rid);
      break;
    case "equivalent": {
      const fields = $("#revision").elements;
      const first = $('.criterionEdit[data-key="Q97-1"]');
      if (!first) throw Error("请先恢复 Q97-1。");
      if (online) first.querySelector(".ruleCode").value = "weekly52";
      first.querySelector(".criterionText").value =
        "按上海时区计算未来 52 次，必须每周一 09:00 且不多发、漏发。允许等价的 UTC 或 BYHOUR=9、BYMINUTE=0，拒绝其他时区偏移及额外日期。";
      fields.reason.value =
        "Q97 第 2 轮按原始记录复算时间一致，原程序误拒等价字段。需补齐正反例后复测。";
      break;
    }
    case "previewRevision":
      previewRevision();
      break;
    case "reviseBack": {
      const x = revision;
      revise(x.id, x.from, x.q);
      $("#revision").elements.reason.value = x.reason;
      break;
    }
    case "sync":
      sync();
      break;
    case "selectOverview":
      overviewId = v;
      render();
      break;
    case "queueAdd":
      addCheck(id, rid);
      save();
      modal.close();
      render();
      say("已加入待回归清单");
      break;
    case "queue":
      queuePanel();
      break;
    case "unqueue": {
      const { ok, last } = checkStatus(v),
        entry = queued(v);
      if (ok) S.closedChecks.unshift({ ...entry, run: last.id, time: stamp() });
      log(
        ok ? "回归结案" : "移出清单",
        entry.id + " · " + (last?.name || "未执行"),
      );
      S.queue = S.queue.filter((x) => x !== v);
      delete S.queueDetails[v];
      save();
      modal.close();
      render();
      break;
    }
    case "queueRun": {
      const group = queueGroups()[Number(v)];
      if (!group?.length) throw Error("清单已更新，请重新打开。");
      const rows = group.map(queued);
      retryRun(
        rows.map((x) => x.id),
        latest(),
        {
          agent: rows[0].agent,
          keys: Object.fromEntries(rows.map((x) => [x.id, x.ticket])),
        },
      );
      break;
    }
    case "config":
      configure();
      break;
    case "start":
      begin(readConfig());
      break;
    case "stop":
      clearInterval(timer);
      job = null;
      render();
      say("模拟已停止，未将不完整批次计入报告。");
      break;
    case "pause":
      job.paused = !job.paused;
      runBody();
      break;
    case "consoleTab":
      consoleTab = v;
      runBody();
      break;
    case "exportCfg":
      out("配置预览.json", $("#configText").textContent);
      break;
    case "exportLogs":
      out(
        "过程日志.json",
        JSON.stringify(
          records(job?.r || batch(activeRun)).slice(0, job?.done),
          null,
          2,
        ),
      );
      break;
    case "exportResults":
      out("逐题明细.json", JSON.stringify(statsOf(batch(reportId)), null, 2));
      break;
    case "rerun": {
      const r = batch(v),
        ids = uniq(
          records(r)
            .filter((x) => !x.ok)
            .map((x) => x.id),
        );
      if (ids.length)
        retryRun(
          r.draftRun ? [] : ids,
          r.ver,
          { agent: runAgent(r) },
          r.draftRun ? ids.map((id) => r.snapshot[id]) : [],
        );
      break;
    }
    case "evidence":
      evidence(v);
      break;
    case "showRun":
      activeRun = v;
      logFilter = "all";
      searchLog = "";
      consoleTab = "log";
      go("run");
      break;
    case "showReport":
      showReport(v);
      break;
    case "reviewBatch":
      reviewId = v;
      go("review");
      break;
    case "issueBatch":
      issueId = v;
      go("issues");
      break;
    case "chooseVersions":
      choosingVersions = !choosingVersions;
      render();
      break;
    case "allResults": {
      const target = $("#resultRows");
      const expand = target.classList.toggle("shortResults") === false;
      el.setAttribute("aria-expanded", String(expand));
      el.textContent = expand
        ? "收起明细"
        : "查看全部 " + batch(reportId).ids.length + " 题";
      target.scrollIntoView({ block: "start" });
      break;
    }
    case "print":
      window.print();
      break;
    case "reportScene":
      reportFilter = "all";
      reportSearch = v;
      exactScene = true;
      render();
      $("#resultList").scrollIntoView();
      break;
    case "rate": {
      const n = +$("#rate").value;
      if (!$("#rate").value || !Number.isInteger(n) || n < 0 || n > 100)
        throw Error("请输入 0–100 的整数。");
      S.rates[reviewId] = n;
      save();
      render();
      break;
    }
    case "reviewSave":
      S.reviews[v] = {
        v: $("#verdict").value,
        text: $("#reviewText").value,
        time: stamp(),
      };
      log("保存人工复核", rid + " · " + S.reviews[v].v);
      save();
      modal.close();
      render();
      say("已保存复核，原始判分不变。");
      break;
    case "derive":
      derive([[id, rid]]);
      break;
    case "allDerive":
      derive(
        (issueId === "all" ? historyRuns : [batch(issueId)]).flatMap((r) =>
          uniq(
            records(r)
              .filter((x) => !x.ok)
              .map((x) => x.id),
          ).map((id) => [id, r.id]),
        ),
      );
      break;
  }
}
document.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-a]");
  if (el)
    try {
      handle(el.dataset.a, el.dataset.v, el);
    } catch (e) {
      say(e.message);
      if (!(e instanceof Error) || e instanceof TypeError) console.error(e);
    }
});
document.addEventListener("submit", (ev) => ev.preventDefault());
document.addEventListener("change", async (ev) => {
  const el = ev.target,
    v = el.value;
  if (el.matches(".method")) {
    const row = el.closest(".criterionEdit");
    row.querySelector(".ruleField").hidden = v === "模型";
    row.querySelector(".llmField").hidden = v === "规则";
    return;
  }
  if (el.hasAttribute("data-agent")) {
    selectAgents();
    if (online && modal.open && $("#cfg")) realOptions();
    return;
  }
  if (el.id === "overviewBatch") {
    overviewId = v;
    render();
    return;
  }
  if (el.hasAttribute("data-bind")) {
    el.checked ? links.add(el.dataset.bind) : links.delete(el.dataset.bind);
    return;
  }
  if (el.dataset.set !== undefined) {
    syncAssign();
    return;
  }
  if (el.dataset.id) {
    el.checked ? checked.add(el.dataset.id) : checked.delete(el.dataset.id);
    bankActions();
    $("#all").checked = filtered().every((q) => checked.has(q.id));
    return;
  }
  switch (el.id) {
    case "file":
      if (el.files?.length) {
        $("#editDesign").elements.text.value = await el.files[0].text();
        $("#editDesign").elements.title.value = el.files[0].name.replace(
          /\.[^.]+$/,
          "",
        );
      }
      break;
    case "ver":
      version = v;
      pool = query = scope = "";
      checked.clear();
      render();
      break;
    case "scope":
      scope = v;
      checked.clear();
      bankRows();
      break;
    case "all":
      checked = new Set(el.checked ? filtered().map((x) => x.id) : []);
      bankRows();
      break;
    case "runPick":
      activeRun = v;
      searchLog = "";
      logFilter = "all";
      runBody();
      break;
    case "logFilter":
      logFilter = v;
      runBody();
      break;
    case "reviewPick":
      reviewId = v;
      render();
      break;
    case "issuesPick":
      issueId = v;
      render();
      break;
    case "pastAgent":
      pastAgent = v;
      checked.clear();
      bankRows();
      break;
    case "reportPick":
      showReport(v);
      break;

    case "reportFilter":
      reportFilter = v;
      reportRows();
      break;
  }
});
document.addEventListener("input", (ev) => {
  const el = ev.target;
  if (el.id === "nodeSearch") nodeCandidates();
  if (el.id === "query") {
    query = el.value;
    checked.clear();
    bankRows();
  }
  if (el.id === "reportSearch") {
    reportSearch = el.value;
    exactScene = false;
    reportRows();
  }
  if (el.id === "logSearch") {
    searchLog = el.value;
    runBody();
    $("#logSearch").focus();
  }
  if (el.closest("#cfg")) estimate();
});
render();
if (online) connectDesk();
