export const name = 'xiaogou-office-scope'
export const inject = ['tools']
export const allowed = [
  'skill','present','ask_user_question','todo_write','update_plan',
  'xiaogou_check','xiaogou_export','weknora_search','weknora_read_document','weknora_list_knowledge_bases',
  ...['whoami','list_forms','get_form_schema','list_my_applications','get_application','query_expense_stats','submit_application','withdraw_application'].map(k=>'mcp__xiaogou_oa__'+k),
  'schedule','schedule_create','schedule_list','schedule_update','schedule_delete','schedule_run'
]
export function apply(ctx){
  const applied=new WeakSet()
  function mask({agent}){
    if(applied.has(agent))return
    agent.ctx.tools.restrict({allow:allowed.filter(n=>ctx.tools.get(n,agent))})
    applied.add(agent)
  }
  ctx.on('agent/created',mask)
  ctx.on('agent/pre-step',(p,next)=>{mask(p);return next()})
}
