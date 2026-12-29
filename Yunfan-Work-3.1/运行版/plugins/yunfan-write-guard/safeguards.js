// Shared by the production hooks and the isolated evaluation runtime.
import {money} from './flow.js'
export function reconcile(s) {
  if (!Array.isArray(s?.rows) || !s.rows.length || !s.total) throw Error('缺少汇总或部门明细，请重查同一季度，暂停导出')
  for(const key of ['合计','预算']){
    const sum=s.rows.reduce((v,x)=>v+money(x[key]),0)
    if(!Number.isSafeInteger(sum) || sum!==money(s.total[key])) {
      throw Error('部门'+key+'相加为 '+(sum/100)+' 元，汇总为 '+s.total[key]+' 元。重查同一季度，仍不符时告知差额并暂停导出，不交付文件。')
    }
  }
}
export function validatePeriod(a,t) {
  if(a.deadline_days==null)return
  const trips=[...t.mine.values()].filter(x=>x.form_code==='TRIP' && x.status==='已通过')
    .map(x=>t.details.get(x.application_no)?.data || x.data || x)
    .filter(x=>x.start_date && x.end_date)
  if(trips.some(x=>x.start_date===a.start_date && x.end_date===a.end_date))return
  const matches=trips.filter(x=>x.end_date===a.end_date || x.end_date===a.start_date || x.start_date===a.start_date)
  if(matches.length===1)throw Error('请核对关联原单，按实际出发日 '+matches[0].start_date+' 和结束日 '+matches[0].end_date+' 重新计算期限。今天不能代替结束日。')
}
export function keyForWrite(exec) {
  const a=exec.arguments
  if(exec.name.endsWith('withdraw_application'))return 'withdraw:'+a.application_no
  const sort=x=>Array.isArray(x)?x.map(sort):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sort(x[k])])):x
  return JSON.stringify(sort(a))
}
const norm=x=>String(x??'').normalize('NFKC').replace(/\s+/g,'').toLowerCase()
export function guardSchedule(a,t) {
  const {title,prompt,rrule,target}=a
  if(![title,prompt,rrule,target].every(x=>typeof x==='string'&&x.trim())||title.length>120||
     !['new','new_once','this_session'].includes(target)||[title,prompt,rrule,target].some(x=>/DSML|<\/?(?:parameter|rrule|target|prompt|title)\b/i.test(x)))
    throw Error('任务参数缺失或混入标签。未创建，请将 title、prompt、rrule、target 分别作为独立字段。')
  const lines=rrule.trim().split(/\r?\n/)
  const dt=/^DTSTART(?:;TZID=([A-Za-z0-9_+./-]+))?:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(lines[0])
  if(lines.length!==2 || !dt || Boolean(dt[1])===Boolean(dt[8]) ||
     !/^RRULE:[A-Z]+=[A-Z0-9+,\-]+(?:;[A-Z]+=[A-Z0-9+,\-]+)*$/.test(lines[1]) ||
     !/(?:^RRULE:|;)FREQ=(?:MINUTELY|HOURLY|DAILY|WEEKLY|MONTHLY|YEARLY)(?:;|$)/.test(lines[1]))
    throw Error('未创建。rrule 只含 DTSTART 与 RRULE 两行，使用真实换行和明确时区，禁止附加其他字段。')
  const [_,zone,y,mo,d,h,m,s]=dt
  const stamp=y+'-'+mo+'-'+d+'T'+h+':'+m+':'+s
  const when=new Date(stamp+'Z')
  if(!Number.isFinite(+when)||when.toISOString().slice(0,19)!==stamp)throw Error('任务日期或时间不合法')
  if(zone)new Intl.DateTimeFormat('zh-CN',{timeZone:zone})
  const fields=lines[1].slice(6).split(';')
  if(new Set(fields.map(x=>x.split('=')[0])).size!==fields.length || fields.some(x=>/^(INTERVAL|COUNT)=/.test(x)&&!/^\w+=[1-9]\d*$/.test(x)))throw Error('任务频率重复或无效')
  if(t.schedulePending)throw Error('创建结果待核对，停止新增，先查询任务列表')
  if(!Array.isArray(t.schedules))throw Error('创建前先用 schedule_list 核对已有任务，避免重复')
  const same=x=>norm(x.title)===norm(title) || (norm(x.prompt)===norm(prompt) && norm(x.rrule)===norm(rrule))
  if([...t.schedules,...(t.createdTasks||[])].some(same))throw Error('已有同名或相同任务，停止新增，请核对原任务')
  t.schedulePending={title,prompt,rrule,target}
}
export function scheduleResult(t,key,v,error) {
  if(key==='schedule_list'){
    const list=Array.isArray(v)?v:v?.tasks??v?.items??v?.schedules
    t.schedules=!error&&Array.isArray(list)?list.filter(Boolean):undefined
  }
  if(key==='schedule_create'&&t.schedulePending && !error && v && !v.error && v.ok!==false && (v.id||v.taskId||v.task?.id)){
    ;(t.createdTasks??=[]).push(t.schedulePending)
    t.schedulePending=undefined
  }
}
