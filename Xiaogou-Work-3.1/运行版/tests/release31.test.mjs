import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {guardSchedule,validatePeriod,scheduleResult} from '../plugins/xiaogou-write-guard/safeguards.js'
import {get,remember} from '../plugins/xiaogou-write-guard/files.js'
import {checkWrite} from '../plugins/xiaogou-write-guard/validate.js'
import {stats} from '../plugins/xiaogou-write-guard/export.js'
const q3={...JSON.parse(readFileSync('../reference/2026Q3.json')),q:'2026Q3'}
test('明细对平可导出，任一汇总字段差一分或缺失即暂停',()=>{
 assert.equal(stats(q3).net,75700)
 for(const key of ['预算','合计'])assert.throws(()=>stats({...q3,total:{...q3.total,[key]:q3.total[key]+0.01}}),/暂停/)
 assert.throws(()=>stats({...q3,total:null}))
})
test('重查失败或错季不能回退到旧的可导出汇总',()=>{
 const e={agent:{session:{id:'quarter'}},name:'query_expense_stats',arguments:{quarter:'2026Q3'}}
 remember(e,{value:q3})
 assert.equal(get(e).stats.q,q3.q)
 remember(e,{isError:true})
 assert.equal(get(e).stats,undefined)
 remember(e,{value:{...q3,quarter:'2026Q2'}})
 assert.equal(get(e).stats,undefined)
})
test('报销用本人原单起止，不能用今天代替结束日，普通日历不受影响',()=>{
 const row={form_code:'TRIP',status:'已通过',application_no:'S',start_date:'2026-10-02',end_date:'2026-10-06'}
 const t={mine:new Map([['S',row]]),details:new Map()}
 assert.doesNotThrow(()=>validatePeriod({...row,deadline_days:30},t))
 assert.throws(()=>validatePeriod({...row,start_date:row.end_date,end_date:'2026-10-10',deadline_days:30},t),/原单/)
 assert.doesNotThrow(()=>validatePeriod({start_date:row.end_date,end_date:'2026-10-10'},t))
})
test('明确拒单后相同参数换序也不得重新提交',()=>{
 const e={agent:{session:{id:'rejected'}},name:'submit_application',arguments:{form_code:'SEAL',data:{copies:2,doc_name:'合同'}}}
 remember(e,{value:{ok:false,violations:[{code:'R1'}]}})
 const t=get(e);t.me={工号:'me'};t.needsLookup=undefined
 e.arguments.data={doc_name:'合同',copies:2}
 assert.throws(()=>checkWrite(e,t),/明确拒单/)
})
const task={title:'查本人的审批',prompt:'查当前登录人审批中的单据',target:'new_once',rrule:'DTSTART;TZID=Asia/Shanghai:20270301T090000\nRRULE:FREQ=WEEKLY;BYDAY=MO'}
test('任务参数错位、标签混入、非法时间和频率拒绝创建',()=>{
 for(const r of [task.rrule+'</rrule>',task.rrule.replace('0301','0231'),task.rrule+';INTERVAL=0',task.rrule+';FREQ=MONTHLY','bad'])assert.throws(()=>guardSchedule({...task,rrule:r},{schedules:[]}))
 assert.throws(()=>guardSchedule({...task,target:undefined},{schedules:[]}))
})
test('先查、并发保护、成功后不重复、异常时不补建',()=>{
 const t={}
 assert.throws(()=>guardSchedule(task,t),/先用/)
 scheduleResult(t,'schedule_list',[])
 guardSchedule(task,t)
 assert.throws(()=>guardSchedule(task,t),/待核对/)
 scheduleResult(t,'schedule_create',{id:'1'})
 assert.throws(()=>guardSchedule(task,t),/已有/)
 const u={schedules:[]}
 guardSchedule(task,u)
 scheduleResult(u,'schedule_create',undefined,true)
 assert.throws(()=>guardSchedule(task,u),/待核对/)
 const v={}
 scheduleResult(v,'schedule_list',{tasks:[task]})
 assert.throws(()=>guardSchedule(task,v),/已有/)
})
