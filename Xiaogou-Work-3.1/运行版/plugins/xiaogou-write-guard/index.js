import {guardSchedule,validatePeriod} from './safeguards.js'
import {checkWrite} from './validate.js'
import {exporter,remember,canPresent,get} from './files.js'
import fs from 'node:fs'
import path from 'node:path'
// 小狗 Work 写操作确认：任何“提交 / 撤回”类工具执行前，返回 ask，交给平台的审批弹窗。
// 不管提示词怎么写、用户怎么诱导（“别确认了直接交”），这一步都绕不过去。
import { officeTool, review } from './office.js'
export const name = 'xiaogou-write-guard'
export const inject = ['tools']

export function apply(ctx, config = {}) {
  ctx.tools.register(officeTool)
  if (process.env.XIAOGOU_WORK) ctx.tools.register(exporter)
  if(process.env.XIAOGOU_WORK) ctx.on('tools/result',(exec,r)=>{
    try {
      remember(exec,r)
      const log={at:new Date().toISOString(),session:exec.agent?.session?.id?.slice(-8),name:exec.name,ok:!r.isError}
      if(exec.name==='skill' && /^xiaogou-[a-z]+$/.test(exec.arguments?.name)) log.skill=exec.arguments.name
      fs.appendFileSync(path.join(process.env.DSH_HOME,'audit.jsonl'),JSON.stringify(log)+'\n',{mode:0o600})
    } catch {}
  })
  const suffixes = (config.writeTools ?? ['submit_application', 'withdraw_application']).map(String)
  const isWrite = (toolName) => suffixes.some((s) => toolName === s || toolName.endsWith('__' + s))
  ctx.on('tools/pre-execute', async (exec, next) => {
    if (process.env.XIAOGOU_READ_ONLY === '1' && !/^(mcp__xiaogou_oa__(whoami|list_forms|get_form_schema|list_my_applications|get_application|query_expense_stats)|weknora_(search|list_knowledge_bases|read_document)|xiaogou_check|xiaogou_export|skill|present|ask_user_question|todo_write|update_plan)$/.test(exec.name)) return {kind:'deny',reason:'只读联调，仅可使用课堂只读工具'}
    if(process.env.XIAOGOU_WORK && exec.name==='present' && !canPresent(exec))return {kind:'deny',reason:'请先用 xiaogou_export 生成文件'}
    if(process.env.XIAOGOU_WORK && /^(bash|pwsh|shell|subagent|workflow|read_file|write_file|edit_file|apply_patch|web_fetch|web_search)/.test(exec.name))return {kind:'deny',reason:'请使用已接入的办公工具'}
    if(process.env.XIAOGOU_WORK && exec.name.endsWith('__get_application')){
      const no=exec.arguments.application_no,t=get(exec)
      if(!t.mine.has(no)&&t.receipt?.application_no!==no)return {kind:'deny',reason:'请先调 list_my_applications 查询本人列表，再按本人单号读取'}
    }
    if(process.env.XIAOGOU_WORK && ['schedule_create','xiaogou_check'].includes(exec.name)){
      try {
        const t=get(exec)
        if(exec.name==='schedule_create')guardSchedule(exec.arguments,t)
        else validatePeriod(exec.arguments,t)
      }catch(e){return {kind:'deny',reason:e.message}}
    }
    if (!isWrite(exec.name)) return next()
    if(process.env.XIAOGOU_WORK){
      try {checkWrite(exec,get(exec))} catch(e){return {kind:'deny',reason:e.message}}
    }
    const zh = review(exec)
    return {
      kind: 'ask',
      reason: `OA write operation "${exec.name}" requires the user's explicit confirmation before it runs.`,
      displayReason: { en: zh, zh, 'zh-CN': zh },
    }
  })
}
