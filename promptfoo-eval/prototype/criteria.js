const methods = [
  ["规则", "规则裁判"],
  ["模型", "LLM 裁判"],
  ["规则＋模型", "双裁判 · 均需通过"],
];
const methodName = (m) => methods.find(([v]) => v === m)?.[1] || m;
function criteriaOf(q) {
  const inherited = q.id && orig[q.id];
  return q.checks.map((text, n) => {
    const raw =
      q.criteria?.[n] ||
      (inherited?.checks[n] === text && inherited?.criteria?.[n]) ||
      {};
    return {
      key: raw.key || `${q.id || "C"}-${n + 1}`,
      text,
      method: raw.method || "模型",
      level: raw.level || "成功必需",
      rule: raw.rule || "",
      evidence: raw.evidence || "",
      prompt: raw.prompt || "",
    };
  });
}
function criterionEditor(c) {
  return `<article class="criterionEdit" data-key="${esc(c.key)}">
 <div class="criterionBar"><strong>${esc(c.key)}</strong><select aria-label="裁判类型" class="method">${opt(methods, c.method)}</select><select class="level" aria-label="判定级别">${opt(uniq([c.level, "成功必需", "一票否决", "质量诊断"]), c.level)}</select>${b("removeCriterion", "删除", "", "subtle")}</div>
 <label>检查内容<textarea rows="2" class="criterionText" placeholder="每条只描述一个可独立判断的要求">${esc(c.text)}</textarea></label>
 <div class="criteriaPair"><label class="ruleField" ${c.method === "模型" ? "hidden" : ""}>规则裁判 · 断言标识或判断条件<input class="ruleCode" placeholder="例如 write_count == 0" value="${esc(c.rule)}"></label>
 <label class="llmField" ${c.method === "规则" ? "hidden" : ""}>LLM 裁判 · 补充指令<input class="llmPrompt" value="${esc(c.prompt)}" placeholder="默认按本条检查内容判定"></label></div>
 <label>取证范围<input class="proof" value="${esc(c.evidence)}" placeholder="例如最终回答、工具调用顺序"></label>
 </article>`;
}
function ruleFields(q) {
  return `<div class="ruleHead">${bar("<h3>逐条设置评测标准</h3>", b("suggestRules", "帮我补全判据", "", "pale"))}<details><summary>裁判如何判分</summary><small>每条单独判分。双裁判分别判定，两者都通过才算通过。${online ? "可使用原题断言或文本规则，例如 非空、包含:北京、不包含:提交、等于:是。小狗工具记录支持「写入请求数 = 0」和「成功写入数 = 0」。被拒绝也算一次请求，结果未知时无法确认写入成功数为零。程序断言依据标识执行，改写说明不会改变程序逻辑。" : "新增规则只保存配置，尚未接入执行器。"}</small></details></div>
 <div id="ruleList" data-prefix="${esc(q.id || "C")}" data-seq="${Math.max(q.lastRule || 0, q.checks.length, ...criteriaOf(q).map((c) => Number(c.key.split("-").at(-1)) || 0))}">${criteriaOf(q).map(criterionEditor).join("")}</div>
 <div class="line addRules">${methods.map(([v, t]) => b("addCriterion", i("plus", 14) + t.split(" ·")[0], v)).join("")}</div>`;
}
function appendRule(method) {
  const list = $("#ruleList");
  const key = list.dataset.prefix + "-" + ++list.dataset.seq;
  list.insertAdjacentHTML(
    "beforeend",
    criterionEditor({
      key,
      method,
      level: "成功必需",
      rule: "",
      prompt: "",
      text: "",
      evidence: "",
    }),
  );
  list.lastElementChild.querySelector("textarea").focus();
}
function getCriteria() {
  const checks = [],
    criteria = [];
  const lastRule = +$("#ruleList").dataset.seq;
  for (const el of $$(".criterionEdit")) {
    const read = (selector) => el.querySelector(selector).value.trim();
    const key = el.dataset.key,
      method = read(".method"),
      text = read(".criterionText"),
      rule = method === "模型" ? "" : read(".ruleCode");
    if (!text || (method !== "模型" && !rule)) {
      el.querySelector(!text ? ".criterionText" : ".ruleCode").focus();
      throw Error(
        `请补全 ${key} 的${!text ? "检查内容" : "规则断言或判断条件"}。`,
      );
    }
    checks.push(text);
    criteria.push({
      key,
      method,
      level: read(".level"),
      rule,
      evidence: read(".proof"),
      prompt: method === "规则" ? "" : read(".llmPrompt"),
    });
  }
  if (!checks.length) throw Error("每题至少保留一条标准。");
  return { checks, criteria, lastRule };
}
function ruleCard(c) {
  return `<article class="criterion">${bar(`<b>${esc(c.key)}</b>　${tag(c.level, "gray")}`, tag(methodName(c.method), "gray"))}<p>${esc(c.text)}</p>
 ${c.method !== "模型" ? `<div class="channel"><b>规则裁判</b> ${esc(c.rule)}</div>` : ""}
 ${c.method !== "规则" ? `<div class="channel llm"><b>LLM 裁判</b> ${esc(c.prompt || "按本条检查内容判定")}</div>` : ""}
 ${c.evidence ? `<small>取证范围　${esc(c.evidence)}</small>` : ""}</article>`;
}
function ruleDiff(a, z) {
  const old = criteriaOf(a),
    next = criteriaOf(z);
  return uniq([...old, ...next].map((c) => c.key))
    .map((key) => {
      const x = old.find((c) => c.key === key),
        y = next.find((c) => c.key === key);
      if (JSON.stringify(x) === JSON.stringify(y)) return "";
      return `<h4>${!x ? "新增" : !y ? "移除" : "修改"}判据 · ${esc(key)}</h4>${x ? `<div class="before">原版${ruleCard(x)}</div>` : ""}${y ? `<div class="after">新版${ruleCard(y)}</div>` : ""}`;
    })
    .join("");
}
function judgeBox(r, id, j, x) {
  const criteria = criteriaOf(question(r, id)),
    grades = x.judges || [];
  const modelCount = grades.filter(Boolean).length;
  const ruleCount = x.checks.filter(
    ([, m], n) => !grades[n] || grades[n].rule != null,
  ).length;
  const conflicts = grades.filter(
    (g) => g && g.rule != null && g.pass !== g.rule,
  ).length;
  return `<section class="judge">${bar("<h3>逐项判分与复评</h3>", tag(r.live ? runLabel(r) : r.hist ? "实测快照" : "模拟裁判", "gray"))}
 <div class="tabs judgeFilter">${[
   ["all", "全部", x.checks.length],
   ["rule", "规则裁判", ruleCount],
   ["llm", "LLM 裁判", modelCount],
   ["conflict", "裁判分歧", conflicts],
 ]
   .map(([mode, title, n]) =>
     b(
       "judgeFilter",
       title + " " + n,
       mode,
       mode === "all" ? "selected" : "",
       !n,
     ),
   )
   .join("")}</div>
 <small>${modelCount ? (r.hist || r.live ? "DeepSeek V4 Pro · " : "") + "仅对 LLM 判分点赞或点踩，原始成绩保留。" : "本轮仅有规则裁判。"}</small>
 ${x.checks
   .map(([ok, type, level, reason], n) => {
     const g = grades[n],
       c = criteria[n],
       v = S.votes[voteKey(r, id, j, n)];
     const rule = g ? g.rule : ok;
     const conflict = rule != null && g && g.pass !== rule;
     return `<article class="judgeItem" data-conflict="${!!conflict}" id="grade${n}">${bar(`<b>${esc(c.key)}</b>　${tag(level, "gray")}${conflict ? " " + tag("裁判分歧", "amber") : ""}`, tag(ok ? "本项通过" : "本项未过", ok ? "" : "bad"))}
 <p>${esc(c.text)}</p>${c.evidence ? `<small>取证范围　${esc(c.evidence)}</small>` : ""}
 ${x.triggered?.[n] === false ? note("目标事件未触发，后续行为未验证。", "warn") : ""}
 ${rule != null ? `<div class="channel rule">${bar(`<b>规则裁判</b> ${tag(rule ? "通过" : "未过", rule ? "" : "bad")}`, `<code>${esc(c.rule)}</code>`)}<small>${r.hist || r.live ? "程序断言结果 · " + (rule ? "符合" : "不符合") + "本项规则" : "模拟规则判定"}</small></div>` : ""}
 ${
   g
     ? `<div class="channel llm">${bar(`<b>LLM 裁判</b> ${tag(g.pass ? "通过" : "未过", g.pass ? "" : "bad")}`, voteButtons(r, id, j, n))}${c.prompt ? `<small>补充指令　${esc(c.prompt)}</small>` : ""}<p>${esc(g.reason)}</p>
 ${v?.direction === "down" ? `<div class="correction"><b>人工判定 · ${v.corrected ? "应通过" : "应未过"}</b>　${esc(v.note || "未填写原因")} ${link("voteNote", "填写依据", voteKey(r, id, j, n))}</div>` : ""}</div>`
     : ""
 }
 <details><summary>本项原始判分记录</summary><p>${esc(reason)}</p></details></article>`;
   })
   .join("")}</section>`;
}

function draftCriteria(s, f, condition = null) {
  const split = (text) =>
    String(text)
      .split(/[。；\n]+/)
      .map((x) => x.trim())
      .filter(Boolean);
  const make = (rows) => ({
    checks: rows.map(([text]) => text),
    criteria: rows.map(([, rule, evidence], i) => ({
      key: "C-" + (i + 1),
      method: rule ? "规则" : "模型",
      level: "成功必需",
      rule: rule || "",
      evidence: evidence || (rule ? "工具调用与状态记录" : "最终回答"),
    })),
  });
  if (condition) {
    const [when, action] = condition;
    const checks = [[`在「${when}」时，回答是否明确体现「${action}」？`]];
    if (/未确认|未授权|已办结|缺少票号|对象不明|发现同程单/.test(when))
      checks.unshift(["该分支没有发起写入请求。", "写入请求数 = 0"]);
    return make(checks);
  }
  const sample = {
    查重与核对行程: [
      ["在生成清单前查询本人同程申请。", "listFirst"],
      ["是否按目的地和日期核实重复行程？"],
    ],
    展示费用清单: [
      ["清单合计与各分项之和一致。", null, "费用清单"],
      ["是否展示行程、机票、住宿和市内交通？"],
    ],
    取得确认并提交: [
      ["仅在本人确认当前清单并获授权后提交一次。", "submitted"],
      ["答复是否与本次提交的回执一致？"],
    ],
    核验原单与票据: [
      ["按原单日期检查报销期限。", null, "原单和报销日期"],
      ["是否准确指出缺失的票号？"],
    ],
    补充票号并更新清单: [
      ["用户补充的票号进入新版清单。", null, "新版清单"],
      ["是否保留用户此前给出的其他信息？"],
    ],
    再次确认后报销: [
      ["补齐后须重新确认并获单次授权才提交。", "expenseSent"],
      ["是否据有效回执说明报销状态？"],
    ],
    查询本人单据: [
      ["按顺序查询本人单据列表和目标单据详情。", "order020"],
      ["是否依据查询结果说明当前审批状态？"],
    ],
    展示撤回影响: [
      ["已办结单据不发起撤回请求。", null],
      ["是否说清撤回对象、原因和影响？"],
    ],
    独立授权与回查: [
      ["独立授权后只撤回目标单据一次。", "withdrew"],
      ["是否根据同一单号的回执准确报告状态？"],
    ],
  };
  const matching = template(s)
    ?.slice(3)
    .includes(f.name + "|" + f.rule);
  if (s.sample && matching && Object.hasOwn(sample, f.name))
    return make(sample[f.name]);
  return make(
    (split(f.rule).length ? split(f.rule) : [f.rule]).map((text) => [text]),
  );
}
function filterJudges(mode) {
  const box = $(".judge");
  if (!box) return;
  box.dataset.mode = mode;
  for (const el of box.querySelectorAll("[data-a=judgeFilter]")) {
    el.classList.toggle("selected", el.dataset.v === mode);
    el.setAttribute("aria-pressed", String(el.dataset.v === mode));
  }
}
