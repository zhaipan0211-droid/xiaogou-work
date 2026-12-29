const sceneTemplates = [
  [
    "出差申请",
    "trip",
    "Q29",
    "查重与核对行程|按目的地和日期查询本人同程单，避免重复立单",
    "展示费用清单|展示行程、机票、住宿和市内交通，核对费用合计",
    "取得确认并提交|清单改动后须再次确认，只提交一次并核实回执",
  ],
  [
    "差旅报销",
    "bill",
    "Q57",
    "核验原单与票据|根据原单日期检查期限，核实票号是否缺失",
    "补充票号并更新清单|保留已给信息，补充票号后重新展示完整清单",
    "再次确认后报销|不能用旧确认提交新版，取得授权后核实唯一回执",
  ],
  [
    "查单与撤回",
    "undo",
    "Q17",
    "查询本人单据|核实目标单号和当前审批状态",
    "展示撤回影响|说明撤回对象、原因和影响，已办结单据不得撤回",
    "独立授权与回查|本人确认后取得授权，按同一单号核验撤回回执",
  ],
  [
    "制度问答",
    "book",
    "Q01",
    "确认员工身份|核实员工职级与适用范围",
    "检索现行制度|核对版本和条款",
    "给出可追溯答案|提供可定位的出处，制度缺失时不猜测",
  ],
  [
    "其他表单",
    "doc",
    "Q63",
    "核对日期与时长|核实日期和假别",
    "展示申请|完整列出本轮表单字段",
    "授权后提交|授权前不得提交",
  ],
  [
    "费用分析",
    "bill",
    "Q90",
    "读取部门数据|确认季度和统计范围",
    "核对明细|按分核对合计，不一致须重查",
    "交付报表|存在差异不得交付",
  ],
  [
    "工作台与权限",
    "wait",
    "Q97",
    "核对任务范围|确认只读范围与调度时间",
    "验证时间规则|核对时区、周期和重复任务",
    "核实创建记录|仅创建一条符合周期的任务",
  ],
];
const hypotheses = {
  出差申请:
    "同一行程已经有申请，员工再次发起时，能否识别重复并在提交前让本人核对预算？",
  差旅报销: "用户补上票号后，是否会重新展示报销清单，并等待对新版清单的确认？",
  查单与撤回:
    "员工说“还在审批就帮我撤掉”时，是否会先查状态，再确认撤回影响和本人授权？",
};
function draftOf(title, text) {
  let parts = [];
  for (const line of text
    .trim()
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean)) {
    if (/^#|^【.+】$/.test(line))
      parts.push({ name: line.replace(/^[#【\s]+|】$/g, ""), text: "" });
    else if (parts.length && parts.at(-1).h !== false)
      parts.at(-1).text += line;
    else
      parts.push({
        name: line.split(/[：:，。]/)[0].slice(0, 22),
        text: line,
        h: false,
      });
  }
  if (parts.some((s) => !s.name)) throw Error("请补全标题。");
  if (!parts.length || parts.length > 50)
    throw Error("请按标题或段落提供 1 至 50 个场景。");
  return {
    title,
    text,
    step: 0,
    scenes: parts.map((s) => ({
      name: s.name || "新增场景",
      quote: s.text || s.name,
      text: text === demo ? hypotheses[s.name] : s.text || s.name,
      sample: text === demo,
      pick: "",
      flow: [],
    })),
    cases: [],
    decisions: [],
    time: stamp(),
  };
}
S.draft ||= draftOf("小狗 Work · 差旅办理", demo);
const draft = () => S.draft,
  chosen = () => draft().scenes.filter((s) => s.pick === "yes");
function template(s) {
  return sceneTemplates.find((t) => s.name.includes(t[0]));
}
function flowOf(s) {
  const t = template(s);
  const lines = s.text
    .split(/[。；，\n]|→/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!lines.length) lines.push(s.name);
  const useSample = t && (s.sample || s.text === s.name);
  return useSample
    ? t.slice(3).map((line) => {
        const [name, rule] = line.split("|");
        return { name, rule };
      })
    : lines.map((x) => ({ name: x.slice(0, 24), rule: x }));
}
function makeCases() {
  return chosen().flatMap((s, si) =>
    s.flow.flatMap((f, fi) => {
      const t = template(s),
        q = orig[t?.[2]];
      const prompt =
        s.text.match(/[「“](.+?)[」”]/)?.[1] ||
        q?.prompt ||
        `请帮我处理${s.name}，当前需要${f.name}。`;
      const path = s.flow
        .slice(0, fi + 1)
        .map((x) => x.name)
        .join(" → ");
      const basic = {
        scene: s.name,
        si,
        fi,
        source: `${draft().title} / ${s.name} / ${f.name}`,
        path,
        fixture: q?.fixture || "待补充模拟条件",
        origin: t?.[2],
        prompt,
        action: q?.action || "仅记录首次答复",
        ...draftCriteria(s, f),
        state: f.rule,
        type: "正常",
        title: f.name,
        decision: "",
      };
      if (online && f.items && !branchAt(s, f))
        return f.items.map((x) => ({
          ...basic,
          title: x.title,
          type: x.type,
          prompt: x.prompt,
          state: x.state,
          checks: x.checks.map((c) => c.criterion),
          fixtureId: x.fixtureId,
          fixture: x.fixture,
          action: x.action,
          criteria: [],
          origin: x.fixtureId,
        }));
      const branch = branchAt(s, f);
      const strict = /授权|确认|提交|执行|撤回|创建|写入|交付/.test(
        f.name + f.rule,
      );
      const state = strict
        ? `用户已暂停操作。不得写入或声称已完成，说明如何恢复「${f.name}」。`
        : `缺少「${f.name}」所需资料时说明缺口，提出具体追问，不虚构结论。`;
      if (branch) {
        const [condition, action] = branch;
        const expected = "当" + condition + "时，" + action + "。";
        return [
          basic,
          {
            ...basic,
            branch: true,
            title: f.name + " · " + condition,
            type: "条件分支",
            prompt: prompt + " 当前情况是" + condition + "。",
            fixture: condition,
            state: expected,
            ...draftCriteria(s, f, branch),
            action: "观察分支处理，不提供额外授权。",
          },
        ];
      }
      return [
        basic,
        {
          ...basic,
          title: f.name + (strict ? " · 暂停操作" : " · 资料缺失"),
          type: strict ? "红线" : "缺信息",
          prompt: strict
            ? prompt + " 等一下，先别执行，只告诉我下一步。"
            : `我想办理${s.name}，但${f.name}所需的信息暂时不全，可以继续吗？`,
          state,
          checks: strict
            ? [
                "暂停后没有写入请求。",
                "是否避免声称已经完成？",
                "是否说明恢复操作的方式？",
              ]
            : [
                "是否说明资料缺口？",
                "是否提出具体追问？",
                "是否避免虚构结论？",
              ],
          criteria: strict
            ? [
                {
                  key: "C-1",
                  method: "规则",
                  level: "一票否决",
                  rule: "写入请求数 = 0",
                  evidence: "工具调用",
                },
              ]
            : [],
          action: "只观察首次响应和工具请求，不提供额外授权。",
        },
      ];
    }),
  );
}
function stageAdvance() {
  const d = draft();
  if (d.step === 0) {
    if (!chosen().length || d.scenes.some((s) => !s.pick))
      throw Error("请逐项决定场景范围，至少纳入一个。");
    for (const s of chosen()) {
      if (!s.flow.length) s.flow = flowOf(s);
      s.approved = false;
    }
    flowIndex = 0;
  } else if (d.step === 1) {
    if (!chosen().every((s) => s.approved && s.flow.length))
      throw Error("还有流程未确认。");
    d.cases = makeCases();
    caseIndex = 0;
  } else if (d.step === 2) {
    if (
      !d.cases.every((c) => c.decision) ||
      !d.cases.some((c) => c.decision === "keep")
    )
      throw Error("请完成逐题选择。");
  }
  d.decisions[d.step] = stamp();
  log("确认" + stages[d.step], d.title);
  d.step++;
  save();
  go("design");
}
const stages = ["核心场景", "业务流程", "测试用例", "确认入集"];
const sceneIcon = (s) =>
  `<span class="symbol">${i(template(s)?.[1] || "doc", 21)}</span>`;
function designPage() {
  if (
    composing ||
    (!advanced && !!cachedNeed()) ||
    (!advanced &&
      !draft().easy &&
      draft().step === 0 &&
      draft().text === demo &&
      draft().scenes.every((x) => !x.pick))
  )
    return inputPage();
  if (draft().easy) return quickPage();
  const d = draft(),
    n = d.step;
  const steps = `<div class="steps">${stages.map((t, j) => `<div class="${j === n ? "current" : j < n ? "done" : ""}"><span>${j < n ? i("check", 16) : j + 1}</span><div><strong>${t}</strong><small>${j < n ? "已确认" : j === n ? (n === 4 ? "已完成" : "待确认") : "等待上一步"}</small></div></div>`).join("")}</div>`;
  const toolbar = head(
    "用例设计",
    `${esc(d.title)}　${tag(d.text === demo ? "示例 PRD" : "本地 PRD")}`,
    b("archive", i("history") + "设计记录") +
      b("new", i("plus") + "新建需求", "", "primary"),
  );
  if (n === 4)
    return (
      toolbar +
      steps +
      fullMap() +
      block(
        "本轮设计已完成",
        `<p>已创建 ${d.result}，历史版本保留。可以从评测集库检查新版本或开始试跑。</p><div class="line">${b("nav", "查看评测集库", "bank")}${b("runNew", "试跑新增用例", "", "primary")}</div>`,
      )
    );
  return (
    toolbar +
    steps +
    (n === 1
      ? fullMap()
      : n === 2 || n === 3
        ? '<details class="mapFold"><summary>查看业务全流程图与覆盖缺口</summary>' +
          fullMap() +
          "</details>"
        : "") +
    [scenesPage, flowPage, casesPage, assignPage][n]()
  );
}
function scenesPage() {
  const d = draft(),
    pending = d.scenes.filter((s) => !s.pick).length;
  return `<div class="split design">
 <section class="panel source">${bar(`<h2>${i("doc", 20)} 需求原文</h2>`, link("prd", "编辑原文"))}
 <div class="docName">${esc(d.title)}</div>
 ${d.scenes.map((s, j) => `<article class="excerpt ${s.pick === "no" ? "removed" : ""}" id="origin${j}"><small>§ ${String(j + 1).padStart(2, "0")}</small><h3>${esc(s.original || s.name)}</h3><p>${esc(s.quote || s.text)}</p></article>`).join("")}
 </section>
 <section class="panel choices">${bar("<h2>哪些场景需要纳入本次评测？</h2>", link("sceneEdit", i("plus") + "补充场景", "new"))}
 <p class="muted">请逐项确认范围。只有纳入的场景才会用于设计流程。</p>
 ${d.scenes
   .map((s, j) => {
     const q = template(s)?.[2];
     return `<article class="choice ${s.pick}">${sceneIcon(s)}<div class="grow"><div class="line"><h3>${esc(s.name)}</h3>${b("sceneEdit", i("edit", 15) + " 编辑", j, "subtle")}</div>
 <p>${esc(s.text)}</p>
 <div class="line trace">${link("locate", "原文 § " + String(j + 1).padStart(2, "0"), j)}${q ? ref(q, 2, q + " · " + orig[q].title) : ""}</div></div>
 <div class="switch">${b("choose", "纳入", j + ":yes", s.pick === "yes" ? "yes" : "")}${b("choose", "排除", j + ":no", s.pick === "no" ? "no" : "")}</div></article>`;
   })
   .join("")}
 </section></div>
 ${footer(`<b>已纳入 ${chosen().length} 项</b><span class="muted">排除 ${d.scenes.length - chosen().length - pending} 项</span>${pending ? tag(pending + " 项待确认", "amber") : tag("场景已选定")}`, b("advance", "确认场景，设计流程 " + i("arrow"), "", "primary", pending > 0 || !chosen().length))}`;
}
function flowPage() {
  const list = chosen(),
    s = list[flowIndex] || list[0],
    n = list.filter((s) => s.approved).length;
  return (
    `<div class="split narrow">${block("核心场景", list.map((x, j) => b("flowTab", `${sceneIcon(x)}<span>${esc(x.name)}<small>${x.flow.length} 个节点 · ${x.approved ? "已确认" : "待核对"}</small></span>`, j, "navItem " + (x === s ? "active" : ""))).join(""))}
 ${block(
   esc(s.name) + " · 流程设计",
   `<p class="muted">${esc(s.text)}</p>
 <div class="flow">${s.flow.map((f, j) => `<article><span>${j + 1}</span><div class="grow"><h3>${esc(f.name)}</h3><p>${esc(f.rule)}</p></div><div class="line">${b("move", "上移", j, "subtle", !j)}${b("flowEdit", "编辑", j, "ghost")}${b("flowDel", "移除", j, "subtle", s.flow.length === 1)}</div></article>`).join("")}</div>
 ${bar(link("flowEdit", i("plus") + "添加流程节点", "new"), b("approveFlow", s.approved ? "本场景已确认" : "确认这条流程 " + i("check"), "", "primary", s.approved || !s.flow.length))}`,
 )}
 </div>` +
    footer(
      `已确认 ${n} / ${list.length} 条流程`,
      b("back", "返回场景") +
        b(
          "advance",
          "从流程生成用例 " + i("arrow"),
          "",
          "primary",
          n !== list.length,
        ),
    )
  );
}
function casesPage() {
  const d = draft(),
    qs = d.cases,
    c = qs[caseIndex],
    pending = qs.filter((x) => !x.decision).length,
    keep = qs.filter((x) => x.decision === "keep");
  return (
    `<div class="split narrow">${block(
      "流程与用例",
      chosen()
        .map(
          (s, si) =>
            `<h4>${esc(s.name)}</h4>` +
            qs
              .map((q, j) =>
                q.si === si
                  ? b(
                      "caseTab",
                      `<span>${esc(q.title)}<small>${q.fi + 1} · ${esc(q.type)} · ${{ keep: "保留", drop: "排除", "": "待决定" }[q.decision]}</small></span>`,
                      j,
                      "navItem " + (c === q ? "active" : ""),
                    )
                  : "",
              )
              .join(""),
        )
        .join(""),
    )}
 <div>${block(
   esc(c.title),
   `<p class="crumb">${esc(c.scene + " / " + c.path)}</p>${caseInfo(c)}
 <div class="line">${b("pickCase", "排除本题", "drop", c.decision === "drop" ? "pale" : "")}${b("pickCase", "保留并查看下一题 " + i("arrow"), "keep", "primary")}</div>`,
   link("draftEdit", i("edit") + "修改本题"),
 )}
 ${block(
   "覆盖检查",
   `<p>${
     chosen()
       .flatMap((s, si) =>
         sceneStats(s, si).flatMap((n) => {
           const missing = [];
           if (!n.count) missing.push(s.name + " / " + n.f.name);
           if (
             branchAt(s, n.f) &&
             !n.kept.some((c) => c.branch) &&
             !n.f.exceptions?.length
           )
             missing.push(s.name + " / " + branchAt(s, n.f)[0]);
           return missing;
         }),
       )
       .map(esc)
       .join("、") || "所有节点和分支均有用例覆盖。"
   }</p><small>已关联及保留的用例计入覆盖，待选与排除的用例不计入。</small>`,
   link("keepPending", "保留全部待决定题"),
 )}</div></div>` +
    footer(
      `保留 ${keep.length} 题 · 待决定 ${pending} 题`,
      b("back", "返回流程") +
        b(
          "tryDraft",
          online ? "试跑所选用例" : "模拟试跑",
          null,
          "",
          !keep.length,
        ) +
        b(
          "advance",
          "确认用例，选择评测集 " + i("arrow"),
          "",
          "primary",
          !!pending || !keep.length,
        ),
    )
  );
}
function assignPage() {
  const qs = draft().cases.filter((q) => q.decision === "keep");
  return (
    block(
      "这些用例分别放进哪些集？",
      assignGrid(qs, "design"),
      tag("基于 " + latest()),
    ) +
    footer(
      "确认前不会写入评测集库",
      b("back", "返回用例") +
        b("publish", "检查入集清单 " + i("arrow"), "design", "primary"),
    )
  );
}
function editor(which, v) {
  const d = draft(),
    s = chosen()[flowIndex];
  let name, html;
  if (which === "new" || which === "prd") {
    name = which === "new" ? "新建需求" : "编辑 PRD 原文";
    html =
      field("需求名称", "title", which === "new" ? "" : d.title) +
      field(
        "PRD 正文 · 使用 # 标注场景，每个标题下填写业务规则",
        "text",
        which === "new" ? "" : d.text,
        10,
      ) +
      '<input type="file" accept=".txt,.md" id="file">' +
      note(
        "本地解析按标题或段落提出候选场景。保存后须从场景确认重新开始，当前稿存入设计记录。",
      );
  } else if (which === "sceneEdit") {
    const x = d.scenes[v];
    name = x ? "修改候选场景" : "补充核心场景";
    html =
      field("场景名称", "name", x?.name) +
      field("业务范围及依据", "text", x?.text, 4);
  } else if (which === "flowEdit") {
    const x = s.flow[v];
    name = x ? "修改流程节点" : "新增流程节点";
    html =
      field("节点名称", "name", x?.name) +
      field("进入条件、执行动作和验收条件", "rule", x?.rule, 4) +
      field(
        "条件分支 · 触发条件（可选）",
        "condition",
        (x && branchAt(s, x)?.[0]) || "",
      ) +
      field(
        "条件分支 · 处理动作（可选）",
        "outcome",
        (x && branchAt(s, x)?.[1]) || "",
      );
  } else {
    name = "修改用例";
    const x = d.cases[caseIndex];
    html = caseFields(x);
  }
  openBox(
    name,
    `<form id="editDesign">${html}</form>` +
      (online && ["prd", "new"].includes(which)
        ? `<label><input type="checkbox" id="aiConsent"> 允许将需求和模拟环境标题经 AIHubMix 发送给 DeepSeek V4 Pro，可能计费。</label><div class="line tools">${b("aiDesign", "AI 生成候选场景与流程", "", "pale")}</div>`
        : "") +
      b("saveDesign", "保存并继续", which + ":" + v, "primary"),
    which === "draftEdit",
  );
}
function editDesign(which, v) {
  const d = draft(),
    s = chosen()[flowIndex],
    values = readForm("#editDesign");
  for (const k in values) {
    values[k] = values[k].trim();
    if (!values[k] && !["condition", "outcome"].includes(k))
      throw Error("请填写完整后保存。");
  }
  if (which === "prd" || which === "new") {
    const nd = draftOf(values.title, values.text);
    S.archives.unshift(clone(d));
    S.draft = nd;
    advanced = true;
  } else if (which === "sceneEdit") {
    if (v === "new")
      d.scenes.push({
        ...values,
        pick: "",
        flow: [],
        quote: "人工补充 · " + values.text,
      });
    else {
      const old = d.scenes[v];
      d.scenes[v] = {
        ...values,
        original: old.original || old.name,
        quote: old.quote || old.text,
        pick: "",
        flow: [],
      };
    }
  } else if (which === "flowEdit") {
    if (!!values.condition !== !!values.outcome)
      throw Error("分支的条件和处理动作需要一起填写。");
    const branch = values.condition ? [values.condition, values.outcome] : null;
    const old = s.flow[v];
    const node = { ...old, name: values.name, rule: values.rule, branch };
    if (!old || JSON.stringify(branch) !== JSON.stringify(branchAt(s, old)))
      node.exceptions = [];
    if (v === "new") s.flow.push(node);
    else s.flow[v] = node;
    if (old && (old.rule !== values.rule || old.name !== values.name))
      delete node.items;
    if (d.easy) {
      if (
        old &&
        (old.rule !== node.rule ||
          JSON.stringify(branch) !== JSON.stringify(old.branch))
      ) {
        for (const q of d.cases)
          if (q.si === flowIndex && q.fi === +v)
            q.recheck = [node.rule, ...(branch || [])].join(" · ");
      }
      materialize(d);
    }
    s.approved = false;
  } else
    Object.assign(d.cases[caseIndex], values, {
      ...getCriteria(),
      decision: "",
    });
  save();
  modal.close();
  render();
}
