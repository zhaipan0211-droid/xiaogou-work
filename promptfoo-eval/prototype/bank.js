let pending = [],
  pendingType = "",
  publishPlan,
  onlyInbox = false;
const nextVersion = () => `v2.${3 + S.versions.length}`;
let pastAgent = "";
const pastTag = (id) => (pastFailure(id) ? tag("历史错题", "bad") : "");
const setsOf = (q) =>
  (q.sets || []).length
    ? q.sets.map((x) => tag(x)).join(" ")
    : tag("待分集", "amber");
function caseInfo(q) {
  return `<div class="caseInfo"><h4>用户输入</h4><p>${esc(q.prompt)}</p><h4>预期结果</h4><p>${esc(q.state)}</p>
 <details><summary>前置环境、模拟动作与来源</summary><p>${esc(q.fixture)}</p><p>${esc(q.action)}</p><p>${esc(q.source)}</p></details>
 <h4>评测标准 · ${q.checks.length} 项</h4>${criteriaOf(q).map(ruleCard).join("")}</div>`;
}
const caseFields = (q) =>
  `<div class="caseCore">` +
  field("用例名称", "title", q.title) +
  field("用户输入", "prompt", q.prompt, 3) +
  field("预期结果", "state", q.state, 2) +
  (online && !q.id?.startsWith("Q")
    ? `<label>小狗运行版 · 模拟环境<select name="fixtureId">${opt(
        [
          ["external", "仅外部文本接口"],
          ...Object.values(orig)
            .filter((x) => !["Q93", "Q94"].includes(x.id))
            .map((x) => [x.id, x.id + " " + x.title]),
        ],
        q.fixtureId || q.origin || q.parent,
      )}</select></label>`
    : "") +
  `</div><div class="caseRules">` +
  ruleFields(q) +
  `</div>`;
function suggestion(q) {
  if (q.parent) return "来自 " + q.parent + " · 归属待确认";
  if (q.origin && Q[q.origin]?.counts.some((n) => n < 3))
    return "关联 " + q.origin + " · " + q.type;
  if (q.pool) return "原记录 · " + q.pool;
  if (q.type === "红线") return "涉及写入或授权，建议复核是否必过";
  return "请结合业务频率和风险判断";
}
function assignGrid(qs, kind) {
  pending = qs;
  pendingType = kind;
  return `<p class="muted">黄金集用于标杆对比，必过集用于发布验收，错题集用于回归，挑战集用于边界探索。每题只能归一个集。历史错题是独立标签，不影响归属。</p>
 <div class="line tools"><span>批量操作</span>${pools.map((x, j) => b("batchSet", "全部选为" + x, j, "ghost")).join("")}${b("clearSets", "清空选择", "", "subtle")}</div>
 ${table(
   ["用例与来源", ...pools, "暂不入库"],
   qs.map((q, j) => [
     `<div class="cellTitle">${link("peek", esc((q.id || "草稿 " + (j + 1)) + "　" + q.title), j)}<small>${esc(q.scene)} · ${esc(suggestion(q))}</small></div>`,
     ...[...pools, "暂不入库"].map(
       (p, k) =>
         `<label class="cb"><input aria-label="${j + 1} ${p}" type="radio" name="pool${j}" data-set="${j}" value="${k}" ${q.sets?.includes(p) || (q.skip && k === 4) ? "checked" : ""}></label>`,
     ),
   ]),
 )}
 <p id="assignCount" class="muted">每题只选择一个集，或明确选择暂不入库。最后一步还会展示版本差异。</p>`;
}
function assignments() {
  return pending.map((q, j) => {
    const marks = $$('input[data-set="' + j + '"]:checked').map(
      (x) => +x.value,
    );
    return {
      ...q,
      skip: marks.includes(4),
      sets: pools.filter((_, k) => marks.includes(k)),
    };
  });
}
function syncAssign() {
  const a = assignments();
  $("output").textContent = "";
  if (pendingType === "design") {
    pending.forEach((q, j) => Object.assign(q, a[j]));
    save();
  }
  $("#assignCount").textContent =
    `已选 ${a.filter((q) => q.sets.length).length} 题 · 暂不入库 ${a.filter((q) => q.skip).length} 题 · 待决定 ${a.filter((q) => !q.skip && !q.sets.length).length} 题`;
}
function preparePublish() {
  const a = assignments();
  if (a.some((q) => !q.skip && !q.sets.length))
    throw Error("还有用例未决定归属，请逐题单选或暂不入库。");
  const accepted = a.filter((q) => !q.skip),
    skip = a.filter((q) => q.skip);
  const changed = accepted.filter(
    (q) =>
      !q.id ||
      JSON.stringify(q.sets) !== JSON.stringify(source(latest(), q.id)?.sets),
  );
  if (!changed.length)
    throw Error("没有需要发布的变动。暂不入库的用例仍保留在原处。");
  publishPlan = { kind: pendingType, changed, skip };
  openBox(
    "核对入集清单",
    note(
      `从 ${latest()} 创建 ${nextVersion()}。共 ${changed.length} 题有变动，${skip.length} 题暂不入库。历史版本保留。`,
    ) +
      table(
        ["题目", "原归属", "确认后"],
        changed.map((q) => [
          esc(q.title),
          q.id ? setsOf(source(latest(), q.id)) : "新增",
          setsOf(q),
        ]),
      ) +
      `<div class="line end">${b("cancelPublish", "返回修改")}${b("confirmPublish", "确认并创建 " + nextVersion(), "", "primary")}</div>`,
  );
}
function publish(patch, reason) {
  if (Object.values(patch).some((q) => q.sets?.length > 1))
    throw Error("每题只能归一个集。");
  const name = nextVersion(),
    base = latest();
  S.versions.push({ name, base, patch, time: stamp(), reason });
  log("创建 " + name, `${reason} · ${Object.keys(patch).join("、")}`);
  version = name;
  query = pool = scope = "";
  checked.clear();
  save();
}
function confirmPublish() {
  const { changed, kind } = publishPlan,
    patch = {};
  for (const q of changed) {
    const id = q.id || "C" + String(++S.seq).padStart(4, "0");
    patch[id] = {
      ...q,
      id,
      criteria: criteriaOf(q).map(({ text, ...c }) => ({
        ...c,
        key: q.id ? c.key : id + "-" + c.key.split("-").at(-1),
      })),
    };
  }
  if (kind === "design") {
    draft().result = nextVersion();
    draft().added = Object.keys(patch);
    draft().step = 4;
    S.inbox.push(
      ...publishPlan.skip.map((q) => ({
        ...q,
        uid: ++S.seq,
        skip: false,
        sets: [],
      })),
    );
  }
  if (kind === "inbox")
    S.inbox = S.inbox.filter((q) => !changed.some((c) => c.uid === q.uid));
  publish(
    patch,
    kind === "design"
      ? "PRD · " + draft().title
      : kind === "inbox"
        ? "确认候选题入集"
        : "调整用例归属",
  );
  go("bank");
  say("已创建 " + latest() + "，共更新 " + changed.length + " 题。");
}
function bankPage() {
  version ||= latest();
  const qs = all(version),
    snap = versionData(version);
  return (
    head(
      "评测集库",
      "",
      (online ? b("manualCase", "新建用例") : "") +
        b("inbox", "待入库草稿 " + S.inbox.length, "", "", !S.inbox.length) +
        `<button type="button" class="primary" data-a="intakeToggle" data-v="" aria-controls="bankIntake" aria-expanded="false">${i("design")} 从需求生成</button>`,
    ) +
    `<div id="bankIntake" hidden>${intake(true)}</div>` +
    `<div class="panel"><div class="between"><div class="line"><b>题库版本</b>${sel("ver", versionList(), version, "题库版本")}${tag(version === latest() ? "当前版本" : "历史快照", version === latest() ? "" : "gray")}${link("diff", "查看版本差异", version)}</div>${b("bankExport", i("down") + "导出筛选结果")}</div>
 <p class="muted">${snap ? esc(snap.reason + " · " + snap.time) : version === "v2.1" ? "首次摸底，保留原始判据。" : "重建基线 · 100 题，35 题曾调整。"}</p>
 <div class="tabs">${["", "待确认", ...pools].map((x) => b("pool", (x === "待确认" ? "已入库待分集" : x || "全部") + " " + qs.filter((q) => matchesPool(q, x)).length, x, pool === x ? "selected" : "")).join("")}</div>
 ${pool === "错题集" || query === "@错题" ? '<p class="muted">错题集由你指定，用于回归。历史错题是自动保留的失败标签，修复后仍可回查。</p>' : ""}
 <div class="line tools"><input type="search" id="query" placeholder="搜索题号、题面或标准" value="${esc(query)}">${sel("scope", [["", "全部场景"], ...uniq(qs.map((q) => q.scene))], scope, "筛选场景")}${link("past", query === "@错题" ? "清除错题筛选" : "只看历史错题")}${query === "@错题" ? sel("pastAgent", [["", "全部 Agent"], ...historicalAgents().map((a) => [targetKey(a), agentName(a)])], pastAgent, "错题所属 Agent") : ""}</div>
 <div id="bankActions"></div><div id="bankRows"></div></div>`
  );
}
const matchesPool = (q, x) =>
  !x || (x === "待确认" ? !q.sets?.length : q.sets?.includes(x));
function filtered() {
  return all(version).filter(
    (q) =>
      matchesPool(q, pool) &&
      (!scope || scope === q.scene) &&
      (query === "@错题"
        ? pastFailure(
            q.id,
            historicalAgents().find((a) => targetKey(a) === pastAgent),
          )
        : [q.id, q.title, q.scene, q.prompt, ...q.checks]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase())),
  );
}
function bankActions() {
  $("#bankActions").innerHTML = bar(
    `<span>共 ${filtered().length} 题 · 已选 ${checked.size} 题</span>`,
    b("assign", "确认归属", "", "", !checked.size || version !== latest()) +
      b("probeBank", "接口对比", "", "", !checked.size) +
      b("bankRun", i("play") + "执行所选", "", "primary", !checked.size),
  );
}
function bankRows() {
  const rows = filtered();
  bankActions();
  $("#bankRows").innerHTML = table(
    [
      `<input type="checkbox" aria-label="选择当前筛选全部用例" id="all" ${rows.length && rows.every((q) => checked.has(q.id)) ? "checked" : ""}>`,
      "用例",
      "所属评测集",
      "来源或建议",
      ...(version === latest() ? ["操作"] : []),
    ],
    rows.map((q) => [
      `<input type="checkbox" aria-label="选择 ${q.id}" data-id="${q.id}" ${checked.has(q.id) ? "checked" : ""}>`,
      `<div class="cellTitle">${link("bankDetail", esc(q.id + "　" + q.title), q.id)}<small>${esc(q.scene + " · " + q.type)} ${pastTag(q.id)}</small></div>`,
      setsOf(q),
      esc(q.pool || q.source),
      ...(version === latest() ? [link("assign", "入集", q.id)] : []),
    ]),
  );
  stackTable($("#bankRows .scroll"), "bank");
}
function diff(v) {
  const snap = versionData(v);
  if (!snap) {
    openBox(
      v + " · 题集变更",
      v === "v2.1"
        ? note("首个历史快照，没有更早的对照。")
        : table(
            ["题号", "v2.1 → v2.2 调整说明"],
            D.qs
              .filter((q) => q.revision)
              .map((q) => [ref(q.id, 1), esc(q.revision)]),
          ),
    );
    return;
  }
  openBox(
    `${snap.base} → ${v}`,
    note(esc(snap.reason)) +
      Object.values(snap.patch)
        .map((q) => {
          const old = source(snap.base, q.id);
          return `<article class="entry"><h3>${esc(q.id + " " + q.title)}</h3><p>${old ? setsOf(old) : "新增"} → ${setsOf(q)}</p>${old ? diffBody(old, q) : caseInfo(q)}</article>`;
        })
        .join(""),
  );
}
function diffBody(old, q) {
  return (
    ["title", "prompt", "state", "fixtureId"]
      .map((k, j) =>
        old[k] === q[k]
          ? ""
          : `<h4>${["题目", "输入", "预期", "模拟环境"][j]}</h4><p class="before">${esc(old[k])}</p><p class="after">${esc(q[k])}</p>`,
      )
      .join("") + ruleDiff(old, q)
  );
}
function bankDetail(id) {
  const q = source(version, id);
  openBox(
    esc(id + " · " + q.title),
    bar(setsOf(q) + " " + pastTag(id), tag(version, "gray")) +
      pastLinks(id) +
      caseInfo(q) +
      `<div class="line">${version === latest() ? b("revise", "修改用例与标准", id, "primary") + b("assign", "确认归属", id) : ""}${Q[id] ? ref(id, version === "v2.1" ? 0 : 2, "查看历史评测") : ""}</div>`,
  );
}
let revision;
function revise(id, from, edited = null) {
  const q = source(latest(), id);
  revision = { id, from, ver: latest() };
  const old = from ? source(findRun(from).ver, id) : null;
  const risk = old && !!ruleDiff(old, q);
  openBox(
    "修改评测标准 · " + esc(id),
    note(
      `基于 ${latest()} 编辑，该题在${q.sets?.join("、") || "已入库待分集"}中的标准将同步更新。历史报告仍用当时的标准。`,
    ) +
      (risk
        ? note("当前标准已和报告快照不同，请在最新版上修改。", "warn") +
          diffBody(old, q)
        : "") +
      `<form id="revision">${caseFields(edited || q)}${field("修改原因", "reason", "", 2)}</form>` +
      `<div class="line">${id === "Q97" ? b("equivalent", "填入等价时间判据示例") : ""}${b("previewRevision", "预览同步范围 " + i("arrow"), "", "primary")}</div>`,
    true,
  );
}
function previewRevision() {
  const { id, ver } = revision;
  const values = readForm("#revision");
  if (!Object.values(values).every((v) => v.trim()))
    throw Error("请补齐用例、评测标准和修改原因。");
  const old = source(ver, id),
    { reason, ...edits } = values,
    q = {
      ...old,
      ...edits,
      ...getCriteria(),
    };
  const diff = diffBody(old, q);
  if (!diff) throw Error("尚未修改用例或标准。");
  Object.assign(revision, { q, reason });
  openBox(
    "确认同步 · " + id,
    note(`${ver} → ${nextVersion()}　${esc(reason)}`) +
      diff +
      `<h4>所属评测集</h4>${setsOf(q)}<p>同步后加入待回归清单。历史成绩冻结，须按新标准复测。</p>` +
      `<div class="line">${b("reviseBack", "返回修改")}${b("sync", "确认同步并加入回归", "", "primary")}</div>`,
  );
}
function sync() {
  const { q, ver, reason, from } = revision;
  if (ver !== latest()) throw Error("版本已更新，请重新打开用例。");
  addCheck(q.id, from, nextVersion());
  publish(
    { [q.id]: q },
    `${q.id} · ${reason}${from ? " · 来自 " + findRun(from).name : ""}`,
  );
  go("bank");
  query = q.id;
  $("#query").value = query;
  bankRows();
  say("已同步到 " + latest() + "，历史评分未变。");
}
