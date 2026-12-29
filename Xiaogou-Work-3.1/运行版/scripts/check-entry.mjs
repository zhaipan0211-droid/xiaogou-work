// Verify the public address and signed-in workspace independently. Read only.
import {chromium} from '../node_modules/playwright-core/index.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const site=process.env.XIAOGOU_SITE_URL || new URL('../../../xiaogou-work-web/index.html',import.meta.url).href
const base='http://127.0.0.1:3093/'
const url=readFileSync('.runtime/web.log','utf8').match(/http:\/\/127\.0\.0\.1:3093\/\?token=[a-zA-Z0-9_.~-]+/)?.[0]
assert.ok(url)
const b=await chromium.launch({channel:'chrome'})
try {
 const p=await b.newPage({viewport:{width:1400,height:850},locale:'zh-CN'})
 p.setDefaultTimeout(9500)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.name))
 await p.goto(url,{waitUntil:'domcontentloaded'})
 await p.locator('.syn-intro').waitFor()
 await p.goto(site)
 const address=p.locator('#workspace-url')
 assert.equal(await address.inputValue(),base)
 assert.equal(await p.locator('a[href^="synora-work:"],#prompt,#archive,#page,dialog,script[src="dashboard.js"]').count(),0)
 await p.screenshot({path:'.runtime/entry-check.png'})
 await p.setViewportSize({width:360,height:780})
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await p.setViewportSize({width:1400,height:850})
 await p.goto(base,{waitUntil:'domcontentloaded'})
 await p.locator('.syn-intro').waitFor()
 await p.waitForTimeout(1800)
 await p.screenshot({path:'.runtime/connected.png'})
 console.log('identity',await p.locator('.syn-intro h1 span').first().innerText(),'composer',await p.locator('[data-composer-seat] textarea,[data-composer-seat] [contenteditable=true]').count())
 await p.waitForFunction(()=>document.querySelector('.syn-intro h1 span')?.textContent && document.querySelector('[data-composer-seat] [contenteditable=true],[data-composer-seat] textarea'))
 assert.equal(await p.getByText('本机助手',{exact:true}).count(),0)
 assert.equal(await p.locator('.syn-quick button').count(),4)
 const checkComposer=async()=>{
  assert.equal(await p.locator('[class*="_heroWorkspaceRow"]:visible,[aria-label="选择工作区"]:visible').count(),0)
  const extras=p.locator('[data-slot="conversation.input.permission"] button:visible,[data-slot="conversation.input.model"] button:visible,[data-slot="settings.launcher"] button:visible,[data-slot="conversation.session.header.corner"] button:visible')
  assert.equal(await extras.count(),0)
  const add=p.locator('[data-composer-card] button[aria-label="添加文件"]')
  await add.first().click()
  const choices=p.locator('[data-trigger-menu] [role=option]:visible')
  await choices.first().waitFor()
  assert.equal(await choices.count(),1)
  assert.match(await choices.first().textContent(),/文件/)
  await p.keyboard.press('Escape')
 }
 await checkComposer()
 const newTask=p.locator('[data-slot="sidebar.session.action"] button[class*="_newSession"]:visible').first()
 const checkTaskFocus=async()=>{
  await newTask.click()
  await p.waitForFunction(()=>{
   const editor=document.activeElement
   const card=editor.closest('[data-phase="hero"] [data-composer-card]')
   return card && editor.matches('[contenteditable=true],textarea') && getComputedStyle(card).outlineStyle!=='none'
  })
 }
 await p.locator('.syn-intro h1').click()
 await checkTaskFocus()
 assert.equal(p.context().pages().length,1)
 await p.screenshot({path:'.runtime/connected.png'})
 await p.locator('[data-sidebar-scrollport] button[aria-label="我的单据"]').first().click()
 await p.locator('.yf-list .yf-row').first().waitFor()
 console.log('OA rows',await p.locator('.yf-list .yf-row').count())
 await checkTaskFocus()
 await p.setViewportSize({width:390,height:844})
 await p.getByRole('button',{name:'打开侧边栏',exact:true}).last().click()
 await checkTaskFocus()
 await p.getByRole('button',{name:'打开侧边栏',exact:true}).last().waitFor()
 assert.ok(await p.locator('[data-composer-card] :focus').count())
 await checkComposer()
 assert.deepEqual(errors,[])
 console.log('entry, single tab, identity, composer and OA verified')
} catch(e){console.error(e.name,e.message.split('\n')[0].replace(/http.*/,'[redacted]'));process.exitCode=1}finally{await b.close()}
