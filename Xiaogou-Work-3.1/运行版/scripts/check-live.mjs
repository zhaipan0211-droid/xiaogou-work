import {chromium} from '../node_modules/playwright-core/index.mjs'
import {readFileSync} from 'node:fs'
const port=process.env.XIAOGOU_PORT||'3093'
const base='http://127.0.0.1:'+port
const url=readFileSync('.runtime/'+(port==='3093'?'web':'verify')+'.log','utf8').match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[a-zA-Z0-9_.~-]+/)?.[0]
if(!url?.startsWith(base+'/'))throw Error('未找到启动入口')
const b=await chromium.launch({channel:'chrome'})
const c=await b.newContext({locale:'zh-CN',viewport:{width:1420,height:900}})
const p=await c.newPage()
p.setDefaultTimeout(9000)
try{
 p.on('pageerror',e=>console.log('pageerror',e.name))
 const landing=await c.request.get(base+'/',{maxRedirects:0})
 const guest=await c.request.get(base+'/api/xiaogou/connectors',{maxRedirects:0})
 console.log('initial',landing.status(),guest.status(),guest.headers()['content-type'])
 await p.goto(url,{waitUntil:'domcontentloaded'})
 await p.waitForTimeout(2800)
 console.log('startup',new URL(p.url()).pathname.slice(0,1),(await c.cookies()).map(x=>[x.httpOnly,x.sameSite]),await p.locator('.yf-home').count())
 
 if(!await p.locator('.yf-home').count()&&await p.getByRole('button',{name:'继续',exact:true}).count())await p.getByRole('button',{name:'继续',exact:true}).click()
 console.log('status',await p.evaluate(async()=>{const r={};for(const key of ['connectors','me','kb','applications','skills']){try{const a=await fetch('/api/xiaogou/'+key);const d=await a.json();r[key]=[a.status,d.ok,d.connectors?.map(x=>[x.id,x.state,x.state==='on'?'':x.hint])??d.libraries?.length??d.items?.length??d.skills?.length??!!d.me?.工号]}catch{r[key]='error'}}return JSON.stringify(r)}))
 console.log('home',await p.locator('.syn-intro h1').count(),await p.locator('.robot-head img').evaluate(e=>e.naturalWidth))
 if(process.argv[2]==='nav'){
   const nav=(label)=>p.locator('[data-sidebar-scrollport] button[aria-label="'+label+'"]').first().click()
   await p.screenshot({path:'../../outputs/synora-live/desktop.png'})
   await p.setViewportSize({width:390,height:844})
   await p.waitForTimeout(400)
   await p.screenshot({path:'../../outputs/synora-live/mobile.png'})
   await p.setViewportSize({width:1420,height:900})
   await p.waitForTimeout(400)
   for (const [label,selector] of [['我的单据','.yf-list .yf-row'],['资料库','.yf-kb .yf-col:first-child button'],['技能','.yf-ct code'],['连接器','.yf-service[data-health="on"]']]) {
     await nav(label)
     await p.locator(selector).first().waitFor()
     console.log(label,await p.locator(selector).count())
   }
   await p.screenshot({path:'../../outputs/synora-live/connections.png'})
   await p.locator('.sail-nav').click()
   await p.locator('.syn-quick button').first().waitFor()
   if(port==='3098'){
     await p.locator('.syn-quick button').nth(2).click()
     await p.waitForTimeout(800)
     console.log('policy draft', (await p.locator('[data-composer-seat] [contenteditable=true]').first().innerText()).includes('住宿'))
   }
 }
 if(process.argv[2]==='query' && port==='3098'){
   const input=p.locator('[data-composer-seat] [contenteditable=true],[data-composer-seat] textarea').first()
   await input.fill('请只读查我的职级，并检索现行差旅制度。深圳出差一晚住宿标准是多少？请给出文号和金额，两句话即可。不要生成文件、提交或撤回。')
   await input.press('Enter')
   for(let i=0;i<60;i++){
     await p.waitForTimeout(2000)
     const t=await p.locator('body').innerText()
     if(/600/.test(t)&&/2025/.test(t)&&/已完成|查询完成|已查询/.test(t)){
       console.log('model returned amount & source',t.match(/小狗 OA ?\d+ ?次/)?.[0],t.match(/知识库 ?\d+ ?次/)?.[0]);break
     }
     if(i===59||/调用失败|请求出错|余额不足|请求失败/.test(t)){console.log('check response',t.slice(-360).replace(/[a-zA-Z0-9_-]{16,}/g,'…'));process.exitCode=1;break}
   }
 }
 await p.screenshot({path:'../../outputs/synora-live/home-'+port+'.png'})
} catch(e){ console.log(e.name,e.message.split('\n')[0].replace(/http.*/,'[local]'));process.exitCode=1 } finally {await b.close()}
