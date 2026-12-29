// End-to-end checks use the existing isolated, write-protected verification profile only.
import {chromium} from '../node_modules/playwright-core/index.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const login=fs.readFileSync('.runtime/verify.log','utf8').match(/http:\/\/127\.0\.0\.1:3098\/\?token=[a-zA-Z0-9_.~-]+/)?.[0]
assert.ok(login)
const audit=()=>fs.readFileSync('.verify-home/audit.jsonl','utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x))
const b=await chromium.launch({channel:'chrome'})
const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'})
p.setDefaultTimeout(10000)
try {
 await p.goto(login,{waitUntil:'domcontentloaded'})
 await p.locator('.syn-intro').waitFor()
 assert.equal(await p.getByText('本机助手',{exact:true}).count(),0)
 await p.waitForFunction(()=>document.querySelector('.syn-intro h1 span')?.textContent)
 const editor=p.locator('[data-composer-seat] [contenteditable=true],[data-composer-seat] textarea').first()
 await p.screenshot({path:'.runtime/workspace-check.png'})
 for (const [i,q] of ['我的报销走到哪里了？','那上海那笔到财务了没','深圳出差申请批了吗？','深圳出差住宿报销标准是什么？'].entries()) {
  const n=audit().length
  await editor.fill(q)
  await editor.press('Enter')
  await p.getByText(q,{exact:true}).first().waitFor()
  let last='',stable=0
  for(let j=0;j<90;j++){
   await p.waitForTimeout(1400)
   const reply=await p.locator('[data-conversation-content]').first().innerText()
   if(await p.locator('[data-approval-key],[data-question-key] [data-question-scroll],dialog[open]').count()) throw Error('unexpected form')
   stable=reply===last ? stable+1 : 0; last=reply
   if(stable>=2 && !await p.locator('[data-chat-running],[data-streaming]').count() && audit().length>n && last.includes(q))break
  }
  const calls=audit().slice(n).map(x=>x.name)
  const result=last.split(q).at(-1)
  console.log(i+1,calls.join(',').replaceAll('mcp__xiaogou_oa__',''),result.replace(/\s+/g,' ').slice(-270))
  assert.ok(!calls.some(x=>/submit_application|withdraw_application/.test(x)))
  assert.ok([/撤回/,/财务|撤回/,/审批|在审|待审/,/600/][i].test(result))
  await p.screenshot({path:'.runtime/answer-'+i+'.png'})
 }
} catch(e){console.error(e.name,e.message.split('\n')[0].replace(/http.*/,'[local]'));await p.screenshot({path:'.runtime/check-failure.png'});process.exitCode=1}
finally{await b.close()}
