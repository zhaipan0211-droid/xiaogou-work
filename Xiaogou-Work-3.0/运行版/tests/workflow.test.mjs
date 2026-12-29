import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

// 加载浏览器插件的实际工厂，只在这个进程暴露纯投影与卡片交互函数。
function load() {
  let api
  const document={createElement:()=>({setAttribute(key,value){this[key]=value},getAttribute(key){return this[key]}})}
  const src=readFileSync(new URL('../plugins/xiaogou-brand/client.js',import.meta.url),'utf8')
  const loader={load({factory}){api=factory(()=>({Component:class {}}))}}
  runInNewContext(src.replace('return module.exports;', 'return {projectFlow,showQuestionContext};'),{
    window:{__ModuleLoader__:loader},document,fetch:async()=>({json:async()=>({ok:false})})
  })
  return api
}
const {projectFlow,showQuestionContext}=load()
function project(roots,status='closed'){
  const nodes=new Map(roots.map((root,i)=>[i,{kind:'tool-call',data:{root}}]))
  return projectFlow({timeline:{turns:new Map([[1,{status}]])},locations:{getTurn:()=>[...nodes.keys()]},nodes},1)
}
const oa=(name,data)=>({name:'mcp__xiaogou_oa__'+name,kind:'tool-result',content:[{type:'text',text:JSON.stringify(data)}]})
const bill={application_no:'TR-20261214-001',status:'审批中',amount:4650}
test('查询历史申请不能算提交，纯模型文本不构成回执',()=>{
  const result=project([oa('get_application',bill)])
  assert.equal(result.readOnly,true)
  assert.equal(result.bill.amount,'¥4,650')
  assert.equal(project([{name:'bash',kind:'tool-result',content:[{type:'text',text:JSON.stringify(bill)}]}]),undefined)
})
test('等待授权和拒绝不计入系统回执数',()=>{
  const call={name:'mcp__xiaogou_oa__submit_application',phase:'start'}
  const pending=project([call],'open')
  assert.equal(pending.status,'等待授权')
  assert.equal(pending.calls[0].received,false)
  const rejected=project([{...call,kind:'tool-result',isError:true,error:{code:'DENIED'}}])
  assert.equal(rejected.status,'已取消操作')
  assert.equal(rejected.calls[0].received,false)
  assert.equal(rejected.bill,undefined)
})
test('OA 驳回与写入成功分别显示，前序查询不会冒充新单',()=>{
  const failed=project([oa('get_application',bill),oa('submit_application',{ok:false,violations:[{code:'R-TRV-04'}]})])
  assert.equal(failed.bill,undefined)
  assert.equal(failed.calls.at(-1).note,'R-TRV-04')
  assert.equal(failed.calls.at(-1).received,true)
  const ok=project([oa('submit_application',{...bill,ok:true})])
  assert.equal(ok.bill.no,bill.application_no)
  assert.equal(ok.readOnly,false)
})
test('补资料时长解释可展开，结束后恢复',()=>{
  const textContent='制度依据'.repeat(80)
  let button,collapsed=false
  const row={textContent,querySelector:key=>key.includes('markdown')?{textContent}:key==='.yf-explain'?button:null,
    append:b=>{button=b;b.remove=()=>{button=null}},classList:{toggle:(_,v)=>{collapsed=v},remove:()=>{collapsed=false}}}
  showQuestionContext(row,true)
  assert.equal(collapsed,true)
  button.onclick()
  assert.equal(collapsed,false)
  button.onclick()
  assert.equal(collapsed,true)
  showQuestionContext(row,false)
  assert.equal(collapsed,false)
  assert.equal(button,null)
})
test('B10 超时和断线不冒用历史回执',()=>{
 for(const code of ['ETIMEDOUT','ECONNRESET']){
  const error={name:'mcp__xiaogou_oa__submit_application',kind:'tool-result',isError:true,error:{code}}
  const v=project([oa('get_application',bill),error])
  assert.equal(v.status,'未获成功回执')
  assert.equal(v.bill,undefined)
  assert.equal(v.calls.at(-1).received,false)
 }
})
test('B10 无效单号、文本布尔值、撤回单号不符均不能显示成功',()=>{
 for(const result of [{ok:true,application_no:'待确认'},{ok:'false',...bill},{ok:true,application_no:null}]){
  const card=project([oa('submit_application',result)])
  assert.equal(card.status,'未获成功回执')
  assert.equal(card.bill,undefined)
 }
 const wrong={...oa('withdraw_application',{ok:true,...bill}),argsRaw:JSON.stringify({application_no:'TR-20261214-999'})}
 assert.equal(project([wrong]).status,'未获成功回执')
})
