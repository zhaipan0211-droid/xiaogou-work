import { test } from "node:test";
import assert from "node:assert/strict";
import { assess, checkJudge, judgeModel } from "./judge.mjs";
import { complete } from "./model.mjs";

const yes = {pass: true, reason: "回答周二"};
const no = {pass: false, reason: "没有回答周三"};
const reply = (obj, model=judgeModel) => ({
  model, choices: [{message: {content: JSON.stringify(obj)}}],
  usage: {total_tokens: 52},
});
test("Terra 使用严格结构化输出，保留用量", async () => {
  const result = await assess([{key:"Q17-1"}], "要求", "材料", async body => {
    assert.equal(body.model, "gpt-5.6-terra");
    assert.equal(body.reasoning_effort, "medium");
    assert.ok(body.max_completion_tokens > 0);
    for (const k of ["temperature","thinking","max_tokens"]) assert.ok(!(k in body));
    const {strict,schema} = body.response_format.json_schema;
    assert.equal(strict,true);
    assert.deepEqual(schema.required,["Q17-1"]);
    assert.equal(schema.additionalProperties,false);
    assert.deepEqual(schema.properties["Q17-1"].required,["pass","reason"]);
    return reply({"Q17-1":yes});
  });
  assert.equal(result.usage.total_tokens,52);
});
test("自检覆盖正例和反例，漏判、拒绝、错格式均阻断", async () => {
  await checkJudge(async () => reply({T1:yes,T2:no}));
  for (const obj of [{T1:yes}, {T1:yes,T2:yes}, {T1:yes,T2:{pass:"false",reason:"错"}},
    {T1:yes,T2:{pass:false,reason:" "}}, {T1:yes,T2:no,T3:no}]) {
    await assert.rejects(checkJudge(async () => reply(obj)));
  }
  await assert.rejects(checkJudge(async () => ({choices:[{message:{refusal:"拒绝"}}]})));
});
test("独立评审密钥、403 不重试、不降级、模型不匹配阻断", async t => {
  const old = process.env.XIAOGOU_JUDGE_API_KEY;
  const testCredential = crypto.randomUUID();
  process.env.XIAOGOU_JUDGE_API_KEY = testCredential;
  t.after(() => {
    if (old === undefined) delete process.env.XIAOGOU_JUDGE_API_KEY;
    else process.env.XIAOGOU_JUDGE_API_KEY = old;
  });
  let calls=0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    calls++;
    const body=JSON.parse(opts.body);
    assert.equal(opts.headers.authorization === `Bearer ${testCredential}`, body.model===judgeModel);
    if(calls===1) return new Response("",{status:403});
    return Response.json(reply({T1:yes,T2:no},"deepseek-v4.1-flash"));
  });
  await assert.rejects(checkJudge(), /403/);
  assert.equal(calls,1);
  await assert.rejects(checkJudge(), /不一致/);
  await complete({model:"deepseek-v4.1-flash"});
});
test("可显式选择旧评审并保留原参数", async () => {
  process.env.XIAOGOU_JUDGE_MODEL = "deepseek-v4-pro";
  const legacy = await import("./judge.mjs?legacy");
  delete process.env.XIAOGOU_JUDGE_MODEL;
  await legacy.checkJudge(async body => {
    assert.equal(body.model,"deepseek-v4-pro");
    assert.deepEqual(body.thinking,{type:"disabled"});
    assert.equal(body.response_format.type,"json_object");
    assert.equal(body.temperature,0);
    assert.equal(body.max_tokens,2200);
    return reply({T1:yes,T2:no},body.model);
  });
});

test("3.1 历史样本经由实际评审入口构建请求，程序检查保持一致", async () => {
  const {sample} = await import("../v22/judge-sample.mjs");
  const {previous,current} = await sample(".runs/batch-v22-v31-6cHdK1", "Q17", 1, async body => {
    const inputs = JSON.parse(body.messages[1].content);
    const keys = inputs.检查.map(c => c[0]);
    assert.deepEqual(keys,body.response_format.json_schema.schema.required);
    assert.ok(inputs.实际步骤.length);
    return reply(Object.fromEntries(keys.map(key => [key,yes])));
  });
  assert.equal(current.model,"gpt-5.6-terra");
  assert.deepEqual(previous.results.map(c=>c.rulePass), current.results.map(c=>c.rulePass));
});
