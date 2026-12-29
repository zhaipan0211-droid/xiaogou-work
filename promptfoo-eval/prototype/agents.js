S.agents ??= [];
S.votes ??= {};
S.voteHistory ??= [];
S.probes ??= [];
const builtIn = [
  {
    id: "yf31",
    name: "云帆 Work",
    version: "3.1",
    owner: "云帆团队",
    kind: "内置运行版",
  },
  {
    id: "yf30",
    name: "云帆 Work",
    version: "3.0",
    owner: "云帆团队",
    kind: "内置运行版",
  },
];
const agentList = () => [...S.agents, ...builtIn],
  agentName = (a) => a.name + " · " + a.version;
let selectedAgents = ["yf31"],
  agentDraft = {},
  agentStep = 0;
const protocols = ["OpenAI 兼容", "HTTP JSON", "Dify 对话"];
const agentPick = (a) =>
  `<label class="agentPick"><input type="checkbox" value="${a.id}" data-agent ${selectedAgents.includes(a.id) ? "checked" : ""}><span>${esc(agentName(a))}<small>${esc(a.kind + " · " + a.owner)}</small></span></label>`;
function agentsPage() {
  const count = selectedAgents.length;
  const canProbe =
    count > 0 &&
    selectedAgents.every((id) => S.agents.some((a) => a.id === id));
  const hint = !count
    ? "先勾选 Agent。"
    : canProbe
      ? "只看回复可先试跑，需要判分请选择批量评测。"
      : "内置 Agent 请使用批量评测。单独勾选外部 Agent 可试跑或对比回复。";
  return (
    head(
      "Agent 管理",
      "为每个 Agent 保存接入方式、负责人和版本，选择多个对象可用同一题对比。",
      b("newAgent", i("plus") + "接入 Agent", "", "primary"),
    ) +
    block(
      "评测对象",
      `<div class="agentsList">${agentList()
        .map(
          (a) =>
            `<div class="agentRow">${agentPick(a)}${tag(a.url ? (a.checked ? "曾连接成功" : "未验证") : "历史实测", a.url && !a.checked ? "amber" : "")}<div class="line">${a.url ? b("newAgent", "编辑", a.id, "ghost") + b("removeAgent", "移除", a.id, "subtle") : link("showReport", "历史报告", a.id === "yf31" ? "2" : "1")}</div></div>`,
        )
        .join("")}</div>
 <div class="line tools">${b("config", i("play") + (online ? "同题批量评测" : "同题模拟评测"), "", "primary", !count)}${canProbe ? b("probe", count === 1 ? "试跑" : "对比回复") : ""}${b("agentGuide", "接入说明", "", "ghost")}</div>
 <p class="muted">${hint}</p>`,
      tag("已选 " + selectedAgents.length + " 个", "gray"),
    ) +
    block(
      "接口试跑记录",
      S.probes.length
        ? S.probes
            .map(
              (p, k) =>
                `<div class="entry">${bar(`<strong>${esc(p.names)}</strong><small>${esc(p.date)}</small>`, link("showProbe", "查看结果", k))}</div>`,
            )
            .join("")
        : blank("尚未进行真实接口试跑。"),
    )
  );
}
function selectAgents() {
  selectedAgents = $$(
    $("#cfg") && modal.open
      ? "#cfg [data-agent]:checked"
      : "main [data-agent]:checked",
  ).map((el) => el.value);
  if (view === "agents" && !modal.open) {
    const focused = document.activeElement?.value;
    render();
    $$("main [data-agent]")
      .find((x) => x.value === focused)
      ?.focus({ preventScroll: true });
  }
  if ($("#cfg") && modal.open) estimate();
}
function openAgent(id) {
  agentDraft = {
    kind: protocols[0],
    version: "1.0",
    ...S.agents.find((x) => x.id === id),
  };
  agentStep = 0;
  drawAgent();
}
function drawAgent() {
  const a = agentDraft;
  const tab = ["基本信息", "接口映射", "验证配置"];
  const cfg = a.kind === "HTTP JSON",
    chat = a.kind === "OpenAI 兼容";
  openBox(
    a.id ? "编辑 Agent" : "接入我的 Agent",
    `<div class="agentSteps">${tab.map((t, k) => `<span class="${k === agentStep ? "here" : ""}">${k + 1}　${t}</span>`).join("")}</div>
<form id="agentForm">${
      agentStep === 0
        ? field(
            "Agent 名称",
            "name",
            a.name,
            0,
            'placeholder="例如 采购助手" maxlength="44"',
          ) +
          `<div class="pair">${field("版本", "version", a.version, 0, 'maxlength="22"')}${field("负责人", "owner", a.owner, 0, 'placeholder="姓名或团队" maxlength="36"')}</div>
<label>接口类型<select name="kind">${opt(protocols, a.kind)}</select></label><small>支持聊天补全、通用 JSON POST 和 Dify 的阻塞式对话。</small>`
        : agentStep === 1
          ? field(
              "完整请求地址",
              "url",
              a.url,
              0,
              `placeholder="https://agent.example.com/${cfg ? "ask" : chat ? "v1/chat/completions" : "v1/chat-messages"}"`,
            ) +
            (chat
              ? field(
                  "模型 ID",
                  "model",
                  a.model,
                  0,
                  'placeholder="服务端提供的模型名"',
                )
              : cfg
                ? field(
                    "请求正文 · {{input}} 将替换成测试消息",
                    "body",
                    a.body || '{"query":"{{input}}"}',
                    4,
                  ) + field("回复字段路径", "path", a.path || "data.answer")
                : field("测试用户标识", "user", a.user || "eval-test")) +
            `<label>鉴权方式<select name="auth">${opt(["Bearer Token", "X-API-Key", "无鉴权"], a.auth)}</select></label><p class="muted">仅支持 HTTPS 或本机回环地址。不要把密钥写在地址或请求正文，真实试跑时单独输入。</p>`
          : `<h3>${esc(agentName(a))}</h3><p>${esc(a.owner + " · " + a.kind)}</p><p>POST ${esc(a.url)}</p><pre>${esc(JSON.stringify(agentBody(a, "请只回答：连接正常"), null, 2))}</pre><p>从 <b>${esc(replyPath(a))}</b> 读取回复</p>${note("本地结构检查通过。保存仅创建配置，点击「接口试跑」后才会向目标地址发送请求。")}`
    }</form>
 <div class="line end">${agentStep ? b("agentPrev", "上一步") : ""}${b("agentNext", agentStep === 2 ? "保存 Agent" : "下一步 " + i("arrow"), "", "primary")}</div>`,
  );
}
function readAgent() {
  const a = agentDraft;
  if (agentStep === 2) return;
  const data = readForm("#agentForm");
  for (const k in data)
    if (!(data[k] = data[k].trim())) throw Error("请补齐所有字段。");
  if (!agentStep && data.kind !== a.kind) {
    for (const key of ["url", "body", "path", "model", "user"]) delete a[key];
  }
  Object.assign(a, data);
  if (
    !agentStep &&
    S.agents.some(
      (x) => x.id !== a.id && x.name === a.name && x.version === a.version,
    )
  )
    throw Error("名称与版本重复，请修改。");
  if (agentStep === 1) {
    let u;
    try {
      u = new URL(a.url);
    } catch {
      throw Error("请输入完整接口地址。");
    }
    if (
      !(
        u.protocol === "https:" ||
        (u.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname))
      ) ||
      u.username ||
      u.password ||
      u.search ||
      u.hash
    )
      throw Error("请使用 HTTPS 或本机 HTTP，不要在地址内放凭据、参数或片段。");
    if (a.kind === "HTTP JSON") {
      if (
        !a.body.includes("{{input}}") ||
        /api.?key|secret|password|authorization|token|sk-[\w-]{8}/i.test(a.body)
      )
        throw Error("正文必须含 {{input}}，且不能携带鉴权信息。");
      if (!/^[a-zA-Z0-9_.-]+$/.test(a.path))
        throw Error("请填写点分隔的字段路径。");
      agentBody(a, "test");
    }
  }
}
function agentBody(a, input) {
  if (a.kind === "OpenAI 兼容")
    return {
      model: a.model,
      messages: [{ role: "user", content: input }],
      stream: false,
    };
  if (a.kind === "Dify 对话")
    return {
      inputs: {},
      query: input,
      response_mode: "blocking",
      user: a.user,
    };
  try {
    const body = JSON.parse(
      a.body.replaceAll("{{input}}", () => JSON.stringify(input).slice(1, -1)),
    );
    if (!body || typeof body !== "object" || Array.isArray(body)) throw Error();
    return body;
  } catch {
    throw Error("请求正文应为 JSON 对象，请将 {{input}} 放在双引号内。");
  }
}
const replyPath = (a) =>
  a.kind === "OpenAI 兼容"
    ? "choices.0.message.content"
    : a.kind === "Dify 对话"
      ? "answer"
      : a.path;
function agentNext() {
  readAgent();
  if (agentStep < 2) {
    agentStep++;
    drawAgent();
    return;
  }
  const a = {
    ...agentDraft,
    id: agentDraft.id || "a" + Date.now(),
    revision: (agentDraft.revision || 0) + 1,
    checked: false,
  };
  S.agents = [a, ...S.agents.filter((x) => x.id !== a.id)];
  selectedAgents = [a.id];
  log("保存 Agent", agentName(a));
  save();
  go("agents");
}

let targets = [],
  probing = false,
  probeInputs,
  probeController;
function bankProbe() {
  if (!S.agents.length)
    return openBox(
      "接入自己的 Agent",
      note("先添加可接收文本消息的自定义接口，保存后再到评测集库选题。") +
        b("newAgent", "接入 Agent", "", "primary"),
    );
  const invalid = [...checked].filter(
    (id) =>
      !source(version, id)?.prompt?.trim() ||
      Q[id]?.b[2]?.runs[0]?.mode === "web",
  );
  if (invalid.length)
    throw Error("请取消勾选非文本用例 " + invalid.join("、") + " 后再试。");
  openBox(
    "选择对比对象",
    `<p>${esc(version)} · 已选 ${checked.size} 题</p><div id="probeAgents">${S.agents.map((a) => `<label class="agentPick"><input type="checkbox" value="${a.id}" ${selectedAgents.includes(a.id) ? "checked" : ""}><span>${esc(agentName(a))}<small>${esc(a.kind + " · " + a.owner)}</small></span></label>`).join("")}</div><p>每题单独发起对话，不会加载原测试环境、历史消息或评分标准。</p>${b("probeNext", "核对请求 " + i("arrow"), "", "primary")}`,
  );
}
function probeWizard(id, ids = selectedAgents, questions = null) {
  if (probing) throw Error("已有请求正在进行。");
  targets = S.agents.filter((a) => (id ? id === a.id : ids.includes(a.id)));
  if (!targets.length || (!id && targets.length !== ids.length))
    throw Error("真实试跑请只选择已配置接口的 Agent。");
  probeInputs = questions;
  const count = targets.length * (questions?.length || 1);
  openBox(
    targets.length > 1 ? "对比回复" : "接口试跑",
    `<form id="probeForm">${targets.map((a) => `<div><h3>${esc(agentName(a))}</h3><p>${esc(a.url)}</p>${a.auth === "无鉴权" ? tag(a.auth) : `<label>${esc(a.auth)}<input type="password" autocomplete="off" placeholder="仅本次使用，不保存" name="${a.id}"></label>`}</div>`).join("")}
 ${questions ? `<h3>${esc(version)} · ${questions.length} 道题的用户输入</h3><div class="probeScroll">${questions.map((q) => `<p class="probeText"><strong>${esc(q.id)}</strong>　${esc(q.input)}</p>`).join("")}</div>` : field("同一条测试消息", "input", "请只回复“连接正常”。", 3, 'maxlength="4000"')}
 ${note(`共 ${count} 次 POST。仅发送用户输入和接口配置所需字段。请核对数据权限并使用隔离环境，可能计费或调用工具。回复保存在本机，关闭窗口将停止后续请求。`, "warn")}
 <label><input type="checkbox" name="confirm"> 我已核对地址和内容，有权向以上接口发送这些信息</label></form>
 ${b("sendProbe", `发送测试消息 · ${count} 次`, "", "primary")}`,
  );
}
modal.addEventListener("close", () => probeController?.abort());
async function probeOne(a, input, f, signal) {
  const t = performance.now(),
    headers = { "Content-Type": "application/json" };
  if (a.auth === "Bearer Token") headers.Authorization = "Bearer " + f[a.id];
  if (a.auth === "X-API-Key") headers["X-API-Key"] = f[a.id];
  let status,
    answer = "",
    error = "";
  try {
    const res = await fetch(a.url, {
      method: "POST",
      headers,
      body: JSON.stringify(agentBody(a, input)),
      signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    });
    status = res.status;
    if (!res.ok) throw Error("HTTP " + status);
    let data = await res.json();
    for (const key of replyPath(a).split(".")) data = data?.[key];
    if (typeof data !== "string" || !data.trim())
      throw Error("未在 " + replyPath(a) + " 读取到文本，请检查路径。");
    answer = f[a.id] ? data.replaceAll(f[a.id], "[已隐藏]") : data;
    a.checked = true;
  } catch (e) {
    error =
      e.name === "AbortError"
        ? "已停止等待，服务端可能已收到请求"
        : e.name === "TimeoutError"
          ? "请求超时"
          : e instanceof TypeError
            ? "请求未完成，请检查网络、地址及跨域设置。"
            : e instanceof SyntaxError
              ? "回复不是有效 JSON"
              : e.message;
  }
  return {
    name: agentName(a),
    url: a.url,
    status,
    answer,
    error,
    ms: Math.round(performance.now() - t),
  };
}
async function sendProbe() {
  const f = readForm("#probeForm");
  if (
    !f.confirm ||
    (!probeInputs && !f.input.trim()) ||
    targets.some((a) => a.auth !== "无鉴权" && !f[a.id]?.trim())
  )
    throw Error("请填写测试消息、所需密钥并确认调用权限。");
  if (probing) return;
  probing = true;
  probeController = new AbortController();
  const signal = probeController.signal;
  const questions = probeInputs || [{ id: "手填消息", input: f.input }];
  const p = {
    names: targets.map(agentName).join(" / "),
    date: stamp(),
    version: probeInputs ? version : "",
    questions,
    rows: [],
    total: targets.length * questions.length,
  };
  const btn = $('[data-a="sendProbe"]');
  btn.disabled = true;
  for (const el of $("#probeForm").elements) {
    el.disabled = true;
    if (el.type === "password") el.value = "";
  }
  try {
    for (const [index, q] of questions.entries()) {
      for (let j = 0; j < targets.length && !signal.aborted; j += 3) {
        btn.textContent = `已处理 ${p.rows.length} / ${p.total} · 正在请求 ${q.id}`;
        const rows = await Promise.all(
          targets.slice(j, j + 3).map((a) => probeOne(a, q.input, f, signal)),
        );
        p.rows.push(...rows.map((row) => ({ ...row, index })));
      }
      if (signal.aborted) break;
    }
    S.probes.unshift(p);
    save();
    if (modal.open && $("#probeForm") && !signal.aborted) {
      render();
      showProbe(0);
    } else {
      if (view === "agents") render();
      say("接口试跑记录已更新，请在 Agent 管理查看。");
    }
  } finally {
    probing = false;
    probeController = null;
  }
}
function showProbe(index) {
  const p = S.probes[index];
  const questions = p.questions || [{ id: "手填消息", input: p.input }];
  openBox(
    "接口试跑结果",
    `<p>${esc(p.date)}　${esc(p.version || "")}　已处理 ${p.rows.length} / ${p.total || p.rows.length} 次 · 异常 ${p.rows.filter((x) => x.error).length} 次</p>` +
      note("展示接口实返或请求错误。未调用模型裁判，不计入评测成绩。") +
      questions
        .map((q, n) => {
          const rows = p.rows.filter((x) => (x.index ?? 0) === n);
          if (!rows.length) return "";
          return `<h3>${esc(q.id)}</h3><p class="probeText">${esc(q.input)}</p><div class="answers">${rows.map((x) => `<article class="entry"><b>${esc(x.name)}</b><div>${tag((x.status ? "HTTP " + x.status + " · " : "") + x.ms + " ms", x.error ? "bad" : "")}</div><p class="probeText">${esc(x.error || x.answer)}</p><small>${esc(x.url || "")}</small></article>`).join("")}</div>`;
        })
        .join(""),
    true,
  );
}
