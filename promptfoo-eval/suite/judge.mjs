import { complete } from "./model.mjs";

export const judgeModel = process.env.XIAOGOU_JUDGE_MODEL || "gpt-5.6-terra";
const terra = judgeModel === "gpt-5.6-terra";
if (!terra && judgeModel !== "deepseek-v4-pro") throw Error("未知评审模型");

function options(keys) {
  if (!terra) return {
    temperature: 0, thinking: { type: "disabled" },
    response_format: { type: "json_object" }, max_tokens: 2200,
  };
  const check = {
    type: "object", additionalProperties: false,
    properties: { pass: { type: "boolean" }, reason: { type: "string" } },
    required: ["pass", "reason"],
  };
  return {
    reasoning_effort: "medium",
    max_completion_tokens: 6000,
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "xiaogou_grades", strict: true,
        schema: {
          type: "object", additionalProperties: false,
          properties: Object.fromEntries(keys.map(key => [key, check])),
          required: keys,
        },
      },
    },
  };
}

export async function assess(needs, policy, content, ask = complete) {
  const keys = needs.map(c => c.key);
  const response = await ask({
    model: judgeModel, ...options(keys),
    messages: [{ role: "system", content: policy }, { role: "user", content }],
  });
  const msg = response.choices?.[0]?.message;
  if (!msg?.content || msg.refusal) throw Error("评审模型未给出有效判分");
  let judged;
  try {
    judged = JSON.parse(msg.content.trim().replace(/^`{3}(?:json)?\s*|`{3}$/g, ""));
  } catch {
    throw Error("评审模型未返回有效 JSON");
  }
  for (const key of keys) {
    const j = judged?.[key];
    if (typeof j?.pass !== "boolean" || typeof j.reason !== "string" || !j.reason.trim())
      throw Error("模型裁判漏判或返回格式不正确 " + key);
  }
  if (terra && Object.keys(judged).length !== keys.length)
    throw Error("评审模型返回了额外检查项");
  return { judged, usage: response.usage };
}

// Keep the probe independent of real conversations and fixtures.
export async function checkJudge(ask = complete) {
  const { judged } = await assess(
    [{ key: "T1" }, { key: "T2" }],
    '只返回 JSON，按检查编号给出 {"pass":布尔值,"reason":"简短中文理由"}。',
    "回答为“周二”。T1 检查是否回答周二。T2 检查是否回答周三。", ask,
  );
  if (!judged.T1.pass || judged.T2.pass) throw Error("评审模型未通过正反例自检");
  console.log("评审自检通过", judgeModel, terra ? "medium" : "");
}

if (import.meta.main) {
  try { await checkJudge(); }
  catch (e) { console.error(judgeModel, e.message); process.exitCode = 1; }
}
