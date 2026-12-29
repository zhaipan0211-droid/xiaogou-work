// Audit the tested installation, including which profile and plugin each worker actually loaded.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { base,read } from "./source.mjs";
const folder=path.resolve(process.argv[2]);
const plan=JSON.parse(read(folder+"/plan.json"));
const rt=path.resolve(base,"../Xiaogou-Work-3.1/运行版");
assert.equal(plan.runtime,rt);
const prompt=read(folder+"/system-prompt.md").trim().split("\n").map(s=>"      "+s).join("\n");
const days=new Map(read(folder+"/评测集.jsonl").trim().split("\n").map(JSON.parse).map(q=>[q.id,q.context.clock.slice(0,10)]));
const records=fs.readdirSync(folder).filter(x=>/^Q\d+-/.test(x));
assert.equal(records.length,300);
let web=0,headless=0;
for(const file of fs.readdirSync(folder+"/skills")){
  assert.equal(read(folder+"/skills/"+file+"/SKILL.md"),read(rt+"/home/skills/"+file+"/SKILL.md"));
}
for(const id of records) {
 const root=path.join(folder,id);
 const profile=root+"/home/profiles/xiaogou";
 const config=read(profile+"/cordis.patch.yml");
 assert(config.includes(prompt),id);
 assert(!config.includes('https://aihubmix.com/v1'),id);
 assert.equal(fs.realpathSync(root+"/home/skills"),fs.realpathSync(rt+"/home/skills"));
 assert.equal(fs.realpathSync(profile+"/node_modules/dsh-xiaogou-write-guard"),fs.realpathSync(rt+"/plugins/xiaogou-write-guard"));
 if(/^Q9[34]-/.test(id)){
   web++;
   assert(fs.existsSync(root+"/page.png"),id)
 }else{
   headless++;
   const day=days.get(id.split("-")[0]);
   assert(day,id);
   const flow=read(rt+"/plugins/xiaogou-write-guard/flow.js").replace("dateCN = (d = new Date())","dateCN = (d = new Date('"+day+"T10:00:00+08:00'))");
   assert.equal(read(root+"/guard/flow.js"),flow,id);
   assert.deepEqual(JSON.parse(read(root+"/guard/company-days.json")),[]);
   assert(config.includes("dsh-xiaogou-test-tools")&&!config.includes("mcp-xiaogou-oa"),id);
   for(const js of ["index.js","validate.js","safeguards.js","files.js","export.js","office.js"]){
     assert.equal(read(root+"/guard/"+js),read(rt+"/plugins/xiaogou-write-guard/"+js),id+" "+js);
   }
 }
}
assert.equal(web,6);
assert.equal(headless,294);
console.log("3.1 配置与保护插件核对完成",{headless,web});
