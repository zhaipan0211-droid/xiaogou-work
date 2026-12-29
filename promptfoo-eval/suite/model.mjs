import { parseEnv } from "node:util";
import { rt, read } from "./source.mjs";
async function request(body) {
  const terra = body.model === "gpt-5.6-terra";
  const key = (terra && process.env.XIAOGOU_JUDGE_API_KEY) || parseEnv(read(rt + "/xiaogou.env")).AIHUBMIX_API_KEY;
  if (!key) throw Error("未找到模型密钥");
  const r = await fetch("https://aihubmix.com/v1/chat/completions", {
    method: "POST",
    redirect: "error",
    headers: {
      authorization: "Bearer " + key,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(150000),
  });
  if (terra && r.status === 403)
    throw Error("AIHubMix HTTP 403，请检查评审密钥的 gpt-5.6-terra 模型权限。未切换至其他模型。");
  if (!r.ok) throw Error("模型服务 HTTP " + r.status);
  const data = await r.json();
  if (
    !data.choices?.[0]?.message ||
    ["length", "content_filter"].includes(data.choices[0].finish_reason)
  )
    throw Error("没有收到完整模型回复");
  if (terra && !/^gpt-5\.6-terra(?:-\d{4}-\d{2}-\d{2})?$/.test(data.model))
    throw Error("AIHubMix 返回的模型与指定的 GPT-5.6 Terra 不一致或缺失");
  return data;
}

export async function complete(body){
 for(let i=0;;i++){
  try{return await request(body)}
  catch(e){
   if (i>=2 || !/HTTP (429|5\d\d)|fetch failed|timeout|timed out/i.test(e.message)) throw e
   if(process.env.XIAOGOU_EVAL_BATCH) (await import("node:fs")).appendFileSync(process.env.XIAOGOU_EVAL_BATCH+"/retry.jsonl",JSON.stringify({time:Date.now(),case:process.argv.slice(2,4),model:body.model,error:e.message,attempt:i+1})+"\n")
   await new Promise(r=>setTimeout(r,4000*(i+1)+Math.random()*2500))
  }
 }
}
