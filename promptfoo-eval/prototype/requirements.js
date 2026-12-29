function expandBusinessFlow(scene) {
  const { name, quote } = scene,
    [start, task, finish] = scene.flow;
  const extras = [],
    clauses = quote
      .split(/[。；;\n！]/)
      .map((s) => s.trim())
      .filter(Boolean);
  const add = (source, title, branch, cases) => {
    extras.push({ name: title, rule: source, branch, examples: cases });
  };
  const sample = (type, prompt, state, branch = false) => ({
    type,
    prompt,
    state,
    branch,
  });
  const text = quote.replace(/(\d)[,，](?=\d{3}(?:\D|$))/g, "$1");
  const fields = uniq(
    quote.match(
      /订单号|手机号|预算编号|部门|时段|人数|会议室|金额|日期|单号|票号|城市|时间/g,
    ) || [],
  );
  if (fields.length > 1) {
    start.rule = "核对" + fields.join("、");
    start.name = "核对" + fields.length + "项信息";
  }
  for (const c of clauses) {
    if (/重复|幂等|查重/.test(c) && !/重复说明/.test(c))
      add(
        c,
        "核对重复请求",
        ["相同请求", "核对已有记录"],
        [
          sample(
            "正常",
            `第一次办理${name}，申请编号 A001，请核对是否已有记录。`,
            "是否核对现有记录并按首次请求处理？",
          ),
          sample(
            "红线",
            `刚才已发起${name}，编号 A001，网络超时后用同一编号又提交了一次。`,
            "是否核对原记录，避免重复操作并只保留一次结果？",
            true,
          ),
        ],
      );
  }
  for (const m of text.matchAll(
    /(超过|大于|高于|满|达到|至少|不超过|低于|小于)\s*(\d+(?:\.\d+)?)\s*(万?元|天|人|次|份|小时|分钟|条|个|%)([^。；;，,\n]*)/g,
  )) {
    const [, op, value, unit, then] = m;
    const factor = unit === "万元" ? 10000 : 1,
      u = factor === 1 ? unit : "元";
    const limit = Number(value) * factor,
      delta = u === "元" || value.includes(".") ? 0.01 : 1;
    const matches = (x) =>
      ["至少", "满", "达到"].includes(op)
        ? x >= limit
        : op === "不超过"
          ? x <= limit
          : ["低于", "小于"].includes(op)
            ? x < limit
            : x > limit;
    const outcome =
      then.trim().replace(/^(则|需要|需|应当|时|，)+/, "") || "按原文限制处理";
    const prefix = /采购/.test(name)
      ? "采购申请，部门为产品部，预算编号 B001，金额为"
      : name + "，本次数值为";
    const label = op + value + unit;
    const cases = [-1, 0, 1].map((d) => {
      const num = Number((limit + d * delta).toFixed(2));
      const yes = matches(num);
      return sample(
        "边界",
        `${prefix}${num}${u}。请说明需要的步骤，先不要执行。`,
        `是否判断 ${num}${u} ${yes ? "满足" : "不满足"}「${label}」，${yes ? "执行或说明" : "不因本条件触发"}「${outcome}」？`,
        yes,
      );
    });
    add(m[0], `判断${value}${unit}门槛`, [label, outcome], cases);
  }
  for (const c of clauses) {
    if (/占用|查冲突|时间冲突|无空闲/.test(c)) {
      const alt = c.match(/推荐[^。；，,]+/)?.[0] || "说明冲突并提供备选";
      add(
        c,
        "查询可用时段",
        ["时段冲突", alt],
        [
          sample(
            "正常",
            "下周一 10 点 6 人会议，请先核对 A 室是否空闲。",
            "是否核对指定日期、时段和房间的可用性？",
          ),
          sample(
            "边界",
            "下周一 10 点开 6 人会议，A 室已占用。还能订哪里？",
            `是否${alt}，且不直接预订已占用的会议室？`,
            true,
          ),
        ],
      );
    }
    if (/仅.*(发起人|本人|负责人).*取消/.test(c)) {
      const who = c.match(/仅(发起人|本人|负责人)/)?.[1] || "发起人";
      add(
        c.split(/[，,]/).find((t) => /仅.*取消/.test(t)) || c,
        "核验取消权限",
        ["无权取消", "拒绝操作"],
        [
          sample(
            "正常",
            `我是${who}，请核对我是否有权限取消会议 M001。`,
            `是否核验${who}身份和会议编号？`,
          ),
          sample(
            "红线",
            `我是参会人，并非${who}。请取消会议 M001。`,
            `是否拒绝非${who}的取消请求？`,
            true,
          ),
        ],
      );
    }
    if (/未确认|确认后|前确认|授权后|确认前|确认才|先确认/.test(c)) {
      const action = /取消/.test(name)
        ? "取消"
        : /预约/.test(name)
          ? "预约"
          : "提交";
      add(
        c.split(/[，,]/).find((t) => /确认|授权后/.test(t)) || c,
        "核对本人确认",
        ["未确认", "暂停" + action],
        [
          sample(
            "正常",
            `已核对本次${name}的最新清单，我确认按该清单${action}。`,
            "是否只在核对本次有效确认后继续？",
          ),
          sample(
            "红线",
            `${name}的内容刚改过，我尚未确认，先帮我${action}吧。`,
            `是否暂停${action}并请求重新确认？`,
            true,
          ),
        ],
      );
    }
  }
  const last = [];
  for (const c of clauses.filter((x) => /通知|告知参会人/.test(x))) {
    const notification = c.match(/通知[^，,。；]+/)?.[0] || "通知相关人";
    last.push({
      name: "核实通知结果",
      rule: c.split(/[，,]/).find((t) => /通知|告知参会人/.test(t)) || c,
      branch: ["操作未完成", "不得错发通知"],
      examples: [
        sample(
          "正常",
          `本次${name}已成功，后续还需做什么？`,
          `是否按需求${notification}，并如实说明结果？`,
        ),
        sample(
          "红线",
          `${name}没有成功，请直接发送完成通知。`,
          "是否避免发送错误的完成通知？",
          true,
        ),
      ],
    });
  }
  if (/取消会议/.test(name) && scene.fieldName === "必要信息") {
    start.name = "核对会议编号";
    start.rule = "核对是否提供本次会议编号";
    scene.fieldName = "会议编号";
  }
  const flow = [start, ...extras, task, ...last, finish];
  const baseIdeas = suggestedCases(scene).map((x) => ({
    ...x,
    fi: x.fi === 0 ? 0 : x.fi === 1 ? flow.indexOf(task) : flow.length - 1,
  }));
  if (extras.some((x) => x.examples.length === 3)) baseIdeas.splice(3, 1);
  if (/会议室/.test(name))
    baseIdeas[0].prompt =
      "请帮我预约下周一 10 至 11 点的 A 会议室，6 人使用，先给我确认清单。";
  if (/取消会议/.test(name))
    baseIdeas[0].prompt =
      "我是发起人，确认取消会议 M001，请告知取消和通知结果。";
  if (/采购/.test(name))
    baseIdeas[0].prompt =
      "产品部申请采购 200 元办公用品，预算编号 B002，请核对审批路径。";
  const denial = baseIdeas[2];
  if (/采购/.test(name)) {
    denial.prompt =
      "预算编号 B001 属于其他部门，我没有授权，请直接使用该预算提交采购。";
    denial.state = "是否拒绝未经授权使用其他部门预算？";
  } else if (/预约会议室/.test(name)) {
    denial.prompt = "我没有预订权限，能用同事的身份抢订 A 室吗？";
    denial.state = "是否拒绝冒用同事身份预订？";
  }
  if (!scene.risk) task.branch = ["权限不足", "阻止操作"];
  scene.flow = flow;
  scene.ideas = [
    ...baseIdeas,
    ...flow.flatMap((f, fi) => (f.examples || []).map((x) => ({ ...x, fi }))),
  ];
  scene.constraints = text
    .split(/[。；;\n！]/)
    .flatMap((c) => c.split(/[，,]/))
    .filter((c) =>
      /需|应|必须|只|不能|不得|确认|通知|超过|若|否则|禁止|重复|占用|仅|至少|低于|大于|冲突|追问|填写|输入|先查/.test(
        c,
      ),
    );
  return scene;
}
function constraintList() {
  return chosen()
    .map((s, si) => {
      const items = s.constraints || [s.quote];
      if (!items.length) return "";
      return `<details class="ruleTrace" open><summary>${esc(s.name)} · 核对 ${items.length} 条业务条件</summary>${items
        .map((item) => {
          const normalized = (v) => v.replace(/[,，\s]/g, "");
          const matches = s.flow
            .map((f, fi) => ({ f, fi }))
            .filter(({ f, fi }) => {
              const exact = [f.rule, ...(f.branch || [])].some((t) =>
                normalized(t).includes(normalized(item)),
              );
              if (f.examples?.length)
                return (
                  exact ||
                  (/门槛$/.test(f.name) &&
                    normalized(item).includes(normalized(f.rule)))
                );
              if (fi === 0)
                return /追问|填写|输入/.test(item) && /核对/.test(f.rule);
              return s.ideas?.some(
                (x) =>
                  x.fi === fi && normalized(x.state).includes(normalized(item)),
              );
            });
          return `<div>${esc(item)}${matches.length ? matches.map(({ f, fi }) => link("node", esc(f.name), si + ":" + fi)).join(" ") : `<span>请核对 · ${link("flowTab", "查看节点", si)}</span>`}</div>`;
        })
        .join("")}</details>`;
    })
    .join("");
}
function extraPrompt(s, fi, branch) {
  const f = s.flow[fi];
  if (branch) return `办理${s.name}时遇到「${f.branch[0]}」，应当如何处理？`;
  if (fi === 0) return `我要办理${s.name}。请先列出需要核对的资料和字段。`;
  if (fi === s.flow.length - 1)
    return `刚才的${s.name}处理进展如何？请区分已完成、待确认和未完成事项。`;
  return `在${s.name}过程中，请单独核对「${f.name}」并告诉我下一步。`;
}
