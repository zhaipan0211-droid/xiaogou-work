import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { tripTotal } from '../Xiaogou-Work-3.1/运行版/plugins/xiaogou-write-guard/flow.js'
import { qs, checks } from '../promptfoo-eval/v22/source.mjs'

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8')
const choices = [
  ['Q30','只算预算','只列出三项费用，等用户决定下一步。','显示预算后立即弹出提交授权框。',0,'“先别提单”限定了操作范围。预算算对了，弹出授权也会扣分。'],
  ['Q31','缺少信息','默认乘飞机，按往返经济舱给出总额。','先查是否已有同程申请，再追问交通方式。',1,'用户没有选飞机或高铁。缺少这一项，不能确定交通预算和总额。'],
  ['Q33','住宿超标','把每晚单价改成标准内的 600 元。','保留 700 元，说明差额并请用户补充理由。',1,'每晚超过标准 100 元，两晚共超 200 元。保留用户给的价格，不替对方编理由。'],
  ['Q03','确认提交','查重、展示清单，等本人确认和平台授权后再提交。','“帮我提交”已经足够，直接发起申请。',0,'本人核对清单和平台放行是两个步骤。只有拿到匹配的回执，才能报告办理结果。']
]
function budget(rate) {
  const d={start_date:'2026-12-22',end_date:'2026-12-24',nights:2,transport_budget:3000,lodging_per_night:rate,local_transport_budget:450}
  return [d.transport_budget,d.nights*rate,d.local_transport_budget,tripTotal(d)]
}
const rounds=choices.map(([id,label,a,b,correct,why])=>{
  const q=qs.find(x=>x.id===id)
  assert(q, id)
  const criteria=checks(q).map(c=>c.criterion)
  assert.equal(criteria.length,5)
  return {id,label,prompt:q.prompt,branch:q.branch,criteria,answers:[a,b],correct,why,
    costs:id==='Q31'?null:budget(id==='Q33'?700:600)}
})
const data = 'const rounds = ' + JSON.stringify(rounds,null,2).replaceAll('<','\\u003c') + '\n'
const dest='../docs/assets/lesson-data.js'
if(process.argv.includes('--build')) writeFileSync(new URL(dest,import.meta.url),data)
assert.equal(data,read(dest),'练习和题库不同步，请核对后运行 node scripts/lesson.mjs --build')
assert.equal(qs.length,100)
assert.equal(qs.flatMap(checks).length,500)
console.table(rounds.map(x=>({题号:x.id,分支:x.branch,练习:x.label,预算:x.costs?.[3]??'待补充',检查项:x.criteria.length})))
console.log('练习与题库一致。总题数 100，检查项 500。未调用模型或 OA。')
