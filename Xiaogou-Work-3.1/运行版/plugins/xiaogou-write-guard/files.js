import {keyForWrite,scheduleResult} from './safeguards.js'
import {deliver} from './export.js'
import path from 'node:path'

const states = new Map()
export const get = (exec) => {
  const id = exec.agent.session.id
  if (!states.has(id)) states.set(id,{mine:new Map(),details:new Map(),history:[],files:new Set()})
  return states.get(id)
}
const parse = r => {
  const data=r.value?.content ?? r.content
  const raw=Array.isArray(data)?data.map(c=>c.text||'').join(''):r.value
  if(typeof raw!=='string')return raw
  try{return JSON.parse(raw)}catch{return r.value}
}
export function remember(exec,r){
  if(!exec.agent?.session) return
  const state=get(exec), key=exec.name.split('__').at(-1), v=parse(r)
  if(key==='query_expense_stats') state.stats=undefined
  if(key==='schedule_list'||key==='schedule_create')scheduleResult(state,key,v,r.isError)
  if(key==='submit_application'||key==='withdraw_application'){
    if(v?.ok===false && v.violations?.length) (state.rejected??=new Set()).add(keyForWrite(exec))
    state.receipt=undefined
    const no=v?.application_no
    const valid=!r.isError && !v?.error && v?.ok===true &&
      typeof no==='string' && /^[A-Z]{2}-\d{8}-\d{3,}$/.test(no) &&
      (key!=='withdraw_application'||no===exec.arguments.application_no)
    if(!valid){
      state.details.clear()
      state.lists?.clear()
      state.needsLookup=exec.arguments.form_code || '*'
      return
    }
    state.receipt=v
    state.details.delete(no)
    state.lists?.clear()
    return
  }
  if(r.isError)return
  if(!v)return
  if(key==='whoami' && v.工号) {
    if(state.me && v.工号!==state.me.工号) {states.delete(exec.agent.session.id)}
    get(exec).me=v
  }
  if(key==='get_form_schema' && v.form_code===exec.arguments.form_code && v.fields){
    (state.schemas??=new Map()).set(v.form_code,v)
  }
  if(key==='list_my_applications' && Array.isArray(v.applications)){
    if(!exec.arguments.status){
      state.lists??=new Set()
      const code=exec.arguments.form_code
      if(!code || code===state.needsLookup)state.needsLookup=undefined
      for(const k of code?[code]:['TRIP','TRAVEL_EXPENSE'])state.lists.add(k)
      for(const [n,x] of state.mine)if(!code||x.form_code===code)state.mine.delete(n)
    }
    for(const row of v.applications)state.mine.set(row.application_no,row)
  }
  if(key==='get_application' && v.application_no===exec.arguments.application_no && v.application_no){
    state.details.set(v.application_no,v)
    state.history=[v.application_no]
  }
  if(key==='query_expense_stats' && v.rows?.length){
    const q=v.quarter?.replace(/\s/g,'').replace(/年第([一二三四])季度/,(_,c)=>'Q'+('一二三四'.indexOf(c)+1))
    if(q===exec.arguments.quarter)state.stats={...v,q}
  }
  if(key==='weknora_read_document' && v.content && /状态[：:]\s*现行/.test(v.content) && v.title?.includes('差旅费用标准与出差申请规定')){
    const issuer=(process.env.XIAOGOU_INVOICE_TITLE || '小狗科技有限公司').replace(/科技有限公司$/, '')
    const escaped=issuer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const number=issuer && v.content.match(new RegExp(escaped + '财〔\\d{4}〕\\s*\\d+\\s*号'))?.[0]
    const clause=v.content.match(/第[一二三四五六七八九十0-9]+条/g)
    if(number&&clause)state.policy={sources:[{title:v.title,number,clause:[...new Set(clause)].join('、')}]}
  }
}
export function canPresent(exec){
  return exec.arguments.files?.length && exec.arguments.files.every(f=>typeof f.path==='string' && get(exec).files.has(path.resolve(process.env.XIAOGOU_WORK,f.path)))
}
export const exporter={
  name:'xiaogou_export',host:'independent',
  description:'从本会话实际 OA 返回生成并回读文件。先 whoami。kind=report 先查部门汇总，ref 为季度 YYYYQn。kind=trip 需查本人列表、详情和读现行《差旅费用标准与出差申请规定》原文，ref 为出差单号，一次生成 Excel、Word 和主管说明。用 present 交付返回的路径。',
  parameters:{type:'object',properties:{kind:{type:'string',enum:['report','trip']},ref:{type:'string'}},required:['kind','ref'],additionalProperties:false},
  output:{schema:{type:'string'},render:(_,value)=>[{type:'text',text:value}]},
  async execute({kind,ref},exec){
    const t=get(exec), out=[]
    if(!t.me)throw Error('请先查本人身份')
    if(kind==='trip' && !['审批中','已通过'].includes(t.details.get(ref)?.status))throw Error('先核实本人在审或已通过的出差申请')
    for(const k of kind==='report'?['report']:['budget','itinerary']){
      const f=await deliver(t,{kind:k,ref})
      t.files.add(path.resolve(process.env.XIAOGOU_WORK,f.path))
      out.push(f)
    }
    return JSON.stringify(out)
  }
}
