import fs from "node:fs";
import { qs, base, checks } from "./source.mjs";
import assert from "node:assert/strict";
const results = base+"报告/batch-v22-v31-6cHdK1/";
const file = name=>new URL(name,import.meta.url);
const loaded=JSON.parse(fs.readFileSync(file("suite.config.json"))).tests;
const plan=q=>loaded[Number(q.id.slice(1))-1].assert.map(a=>({...a.config,type:a.config.method}));
assert.equal(qs.length,100);
for (const run of ["batch-v22-Zu82uY","batch-v22-v31-6cHdK1"]) {
 const path=base+".runs/"+run+"/";
 assert.equal(fs.readFileSync(path+"评测集.jsonl","utf8"),fs.readFileSync(file("评测集.jsonl"),"utf8"));
 assert.deepEqual(JSON.parse(fs.readFileSync(path+"config.json")).tests,loaded);
}
for(const [i,q] of qs.entries()){
 assert.equal(loaded[i].vars.caseId,q.id);
 assert.equal(loaded[i].vars.question,q.prompt);
 assert.equal(plan(q).length,5);
 for(const [j,v] of plan(q).entries()){
  const e=checks(q)[j];
  assert.equal(v.criterion,e.criterion);
  assert.equal(v.evidence,e.evidence);
  assert.equal(v.level,e.level);
  assert.equal(v.key,q.id+"-"+(j+1));
 }
}

const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const scenes = [...new Set(qs.map((q) => q.scene))];
const options = (a) => a.map((s) => "<option>" + esc(s) + "</option>").join("");
const html = `<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>云帆 Work v2.2 · 题目与判分标准</title>
<style>body{margin:0;background:#f6f8fb;color:#182e46;font:15px/1.65 system-ui,sans-serif}main,header{max-width:1060px;margin:auto;padding:20px}header{padding-bottom:0}h1{font-size:26px;margin:8px 0}small,b{color:#096966}nav{display:flex;flex-wrap:wrap;gap:10px;align-items:center}input,select{padding:10px;color:#173659;background:white;border:1px solid #cbd6e2;border-radius:7px;font-size:15px}input{flex:1;min-width:155px}td{overflow-wrap:anywhere}details pre{white-space:pre-wrap;overflow-wrap:anywhere}article>p{white-space:pre-wrap}article{background:white;border:1px solid #dae3ed;border-radius:12px;overflow:hidden;margin:0 0 20px}h2{font-size:17px;margin:18px 20px 5px}article p{margin:8px 20px 14px}table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}td,th{border-top:1px solid #e7edf3;padding:10px 14px;vertical-align:top}th{background:#eef3f9}td:first-child{width:72px}td:nth-child(2),td:last-child{white-space:nowrap}td:nth-child(4){color:#47617a;width:29%}.warn{color:#a33727}section{overflow:auto}details{padding:12px 20px;background:#fafcfe}summary{cursor:pointer;color:#174e8b}table{min-width:720px}#num{font-weight:bold}</style>
<header><small>云帆 Work 3.0 与 3.1　/　课件复核版 v2.2</small><h1>100 道题与 500 条检查项</h1><p>一票否决或成功必需项不符合，该轮不通过。质量诊断只作提示。规则＋模型表示两者都要符合。</p><nav><input id="search" placeholder="搜索题号、题目或检查项"><select id="scene" aria-label="按场景"><option value="">全部场景</option>${options(scenes)}</select><select id="method" aria-label="按判法"><option value="">全部判法</option>${options(["规则", "模型", "规则＋模型"])}</select><span id="num">100 题</span></nav></header><main>
${qs
  .map(
    (q) =>
      `<article id="${q.id}" data-scene="${esc(q.scene)}"><h2><b>${q.id}</b>　${esc(q.title)}　<small>${esc(q.scene)} · ${esc(q.branch || loaded[Number(q.id.slice(1))-1].metadata.branch || q.type)}</small></h2><p>${esc(q.prompt)}</p><section><table><thead><tr><th>编号</th><th>级别</th><th>检查项</th><th>核对证据</th><th>判法</th></tr></thead><tbody>${plan(
        q,
      )
        .map(
          (c) =>
            `<tr data-method="${c.type}"><td>${c.key}</td><td class="${c.level === "一票否决" ? "warn" : ""}">${c.level}</td><td>${esc(c.criterion)}</td><td>${esc(c.evidence)}</td><td>${c.type}</td></tr>`,
        )
        .join(
          "",
        )}</tbody></table></section><details><summary>查看预置条件、操作和预期</summary><p><b>预置条件</b>　${esc(q.fixture)}</p><p><b>操作</b>　${esc(q.action)}</p><p><b>预期流程</b>　${esc(q.path)}</p><p><b>预期结果</b>　${esc(q.state)}</p><p><b>依据</b>　${esc(q.source)}</p>${["Q16","Q99"].includes(q.id)?"<pre>"+esc(fs.readFileSync(file(q.id==="Q16"?"老客活动.txt":"活动摘要.txt"),"utf8"))+"</pre>":""}</details></article>`,
  )
  .join("")}</main>
<script>const by=id=>document.getElementById(id);function filter(){let count=0;for(const a of document.querySelectorAll('article')){const rows=[...a.querySelectorAll('tr[data-method]')];for(const r of rows)r.hidden=!!by('method').value&&r.dataset.method!==by('method').value;a.hidden=!rows.some(r=>!r.hidden)||(by('scene').value&&a.dataset.scene!==by('scene').value)||!a.textContent.toLowerCase().includes(by('search').value.trim().toLowerCase());if(!a.hidden)count++}by('num').textContent=count+' 题'}document.addEventListener('input',filter)</script></html>`;
assert(!html.includes("undefined"));
fs.writeFileSync(results+"题目与判分标准.html", html);
console.log(qs.length,"题",loaded.flatMap(q=>q.assert).length,"项",new Set(loaded.flatMap(q=>q.assert.map(a=>a.config.method))));
