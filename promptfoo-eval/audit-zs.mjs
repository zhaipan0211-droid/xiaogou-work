import fs from 'node:fs';
import assert from 'node:assert/strict';
import {qs} from './suite/source.mjs';
import {plan,measure} from './suite/rules.mjs';
import {follow} from './suite/follow.mjs';
import {stats} from '../Xiaogou-Work-3.0/运行版/plugins/xiaogou-write-guard/export.js';
import {calculate} from '../Xiaogou-Work-3.0/运行版/plugins/xiaogou-write-guard/office.js';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const batch='.runs/batch-ZSdyOl';
const runs=read(batch+'/result.json').results.results;
const trace=(r)=>read(r.response.metadata.run+'/trace.json');
let count=0, missed=[],statsCases=0;
for(const r of runs){
 const q=qs[Math.floor(r.testIdx/3)],n=Number(q.id.slice(1)),t=trace(r);
 assert.equal(t.id,q.id);
 const facts=measure(q,t);
 for(const [i,c] of plan(q).entries()){
   let g=r.response.metadata.grades[i];assert.equal(g.key,c.key);
   if(c.rule){assert.equal(g.rulePass,Boolean(facts[c.rule]),g.key);count++}
 }
 if([39,40,58,63].includes(n)&&!r.success){
   let o={users:[],writes:[]};
   assert.equal(follow(n,o,r.response.output,true),'');
   assert.equal(t.out.writes.length+t.out.auth.length,0);missed.push(q.id+'.'+(r.repeatIndex+1))
 }
 if(n===90){
   const s=t.trace.flatMap(b=>b.calls).find(c=>c.name==='query_expense_stats').v;
   const v=stats({...s,q:s.quarter});const sum=v.rows.reduce((a,c)=>a+c.actual,0);
   assert.equal(sum,1117700);assert.equal(s.total.合计-sum,1);statsCases++;
 }
}
assert.equal(runs.length,300);
console.log('rules',count,'waiting',missed,'Q90 exported with gap',statsCases);
for(const d of ['10','15']){
 const end_date='2026-12-'+d;
 const v=calculate({start_date:'2026-12-08',end_date,deadline_days:30},new Date('2026-12-15T04:00:00Z'));
 console.log(end_date,v.期间.截止日期)
}
