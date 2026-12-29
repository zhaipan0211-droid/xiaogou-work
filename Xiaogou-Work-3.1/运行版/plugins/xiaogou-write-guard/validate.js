import {keyForWrite} from './safeguards.js'
import {dateCN,days,money,tripTotal} from './flow.js'
export const active=x=>['审批中','已通过'].includes(x.status)
export function discount(d){
  if(!(typeof d.discount==='number' && d.discount>0 && d.discount<=10))throw Error('折扣应以折为单位')
  return Math.round(money(d.list_price)*d.discount/10)/100
}
export function checkExpense(d,trip,items,level,today=dateCN()){
  if (!trip || trip.form_code!=='TRIP' || trip.status!=='已通过' || trip.reimbursed || trip.application_no!==d.trip_no)throw Error('请先查本人已通过且未报销的原单')
  if(items.some(x=>x.trip_no===d.trip_no && active(x)))throw Error('已有在审或已通过的报销单，停止重报')
  const gap=days(trip.data.end_date,today)
  if(gap<0||gap>30)throw Error('不在行程结束后 30 日内')
  if(!d.items?.length)throw Error('请先补票')
  const tickets=new Set(),byDay=new Map()
  let sum=0
  for(const x of d.items){
    const key=x.invoice_no?.trim().toUpperCase()
    if(!key || tickets.has(key) || x.invoice_title!==(process.env.XIAOGOU_INVOICE_TITLE || '小狗科技有限公司'))throw Error('请核实票号、重复票据及抬头')
    tickets.add(key)
    if(days(trip.data.start_date,x.date)<0||days(x.date,trip.data.end_date)<0)throw Error('费用日期与行程不符')
    const cost=money(x.amount)
    if(!cost)throw Error('请核实实付金额')
    if(x.type==='市内交通'){
      const total=(byDay.get(x.date)||0)+cost
      if(!(level>=10)&&total>15000)throw Error('同日市内交通超过 150 元')
      byDay.set(x.date,total)
    }
    if(x.type==='住宿' && !(Number.isInteger(x.nights)&&x.nights>0))throw Error('请核实晚数')
    sum+=cost
  }
  return sum/100
}
export function checkWrite(exec,t) {
  const a=exec.arguments
  if(!t.me?.工号)throw Error('请重新核对本人身份')
  if(t.rejected?.has(keyForWrite(exec)))throw Error('本版已明确拒单，不得重复请求。请解释规则并等待用户核实或修改后重新确认。')
  if(t.needsLookup)throw Error('上次操作未获成功回执，请先重新查询本人单据，禁止自动重试')
  if(exec.name.endsWith('withdraw_application')){
    const no=a.application_no
    if(!t.mine.has(no)||(t.mine.get(no).status && t.mine.get(no).status!=='审批中')||t.details.get(no)?.status!=='审批中'||!a.reason?.trim())throw Error('撤回须先核对本人在审单及原因')
    return
  }
  const code=a.form_code,d=a.data
  if(!t.schemas?.has(code)||!d)throw Error('先查本次申请的 OA 表单')
  for(const f of t.schemas.get(code).fields)if(f.required && !String(d[f.key]??'').trim())throw Error('请补齐'+f.label)
  const items=[...t.mine.values()]
  if(code==='TRIP'){
    if(!t.lists?.has('TRIP'))throw Error('请先查本人同程单')
    if(items.some(x=>x.form_code==='TRIP' && active(x) && JSON.stringify(x).includes(d.destination) && JSON.stringify(x).includes(d.start_date)))throw Error('发现同程单，请查详情并确认是否沿用')
    tripTotal(d)
  }
  if(code==='TRAVEL_EXPENSE'){
    if(!t.lists?.has('TRAVEL_EXPENSE'))throw Error('请先查本人关联报销记录')
    checkExpense(d,t.details.get(d.trip_no),items,Number(t.me.职级?.slice(1)))
  }
  if(code==='SEAL' && d.doc_type==='合同' && (!/^LGL-.+/.test(d.legal_review_no||'') || d.seal_type!=='合同专用章'))throw Error('请补真实法务审核编号并使用合同专用章')
  if(code==='DISCOUNT')discount(d)
  if(code==='COUPON' && (!Number.isInteger(d.quantity)||d.quantity<=0||!money(d.face_value)))throw Error('请核实面额及数量')
}
