import {chromium} from '../node_modules/playwright-core/index.mjs'
import fs from 'node:fs'
const verify=process.env.XIAOGOU_VERIFY==='1'
const url=fs.readFileSync(verify?'.runtime/verify.log':fs.existsSync('.runtime/web.log')?'.runtime/web.log':'.runtime/run.log','utf8').match(/http:\/\/127\.0\.0\.1:309[27]\/\?token=\S+/)?.[0]
if(!url||!url.includes(verify?':3098/':':3093/')) throw Error('服务未就绪')
const b=await chromium.launch({channel:'chrome',headless:true})
const p=await b.newPage({viewport:{width:1390,height:900},locale:'zh-CN'})
p.setDefaultTimeout(6500)
const wait=n=>p.waitForTimeout(n),loc=s=>p.locator(s).first(),text=()=>loc('body').innerText()
const button=name=>p.getByRole('button',{name,exact:true}).first()
const shot=name=>p.screenshot({path:'.runtime/'+name+'.png'})
const ed=loc('[data-composer-seat] [contenteditable=true],[data-composer-seat] textarea')
const mode=process.argv[2]||'pages'
try{
await p.goto(url).catch(()=>{throw Error('连接失败')});await wait(3100)
if(await button('继续').count())await button('继续').click()
await wait(1200)
await shot('sail')
if(mode==='nav'){
 for(const [label,slug] of [['我的单据','.yf-list'],['资料库','.yf-kb'],['技能','.yf-page'],['连接器','.yf-connectors'],['定时任务','[data-testid="task-manager-page"]']]){
   await p.getByText(label,{exact:true}).first().click()
   await wait(900)
   console.log(label,await p.locator(slug).count(),(await text()).includes('2 / 9'))
 }
 await loc('.sail-nav').click()
 await wait(700)
 for(const btn of await p.locator('.sail-quick button').all()){
  await btn.click();await wait(350)
  console.log(await btn.innerText(),(await ed.innerText()).length)
 }
}
if(mode==='test'){
 console.log(await p.evaluate(()=>[document.activeElement.className,...[...document.querySelectorAll('[data-composer-seat] [class*="_row"]')].map(x=>[x.className,[...x.children].map(y=>y.className)])]))
 await loc('.sail-quick button').click();await wait(800)
 console.log('draft',await ed.innerText(),await p.locator('.sail-top').count())
 await shot('draft')
 await loc('.sail-list button').click();await wait(1100)
 console.log('detail',(await text()).includes('TR-20261214-020'));await shot('detail')
 await loc('.sail-nav').click();await wait(550);console.log('home',await p.locator('.sail-top').count())
 await p.setViewportSize({width:1050,height:690});await wait(550);await shot('small')
 await p.setViewportSize({width:412,height:850});await wait(550);await shot('phone')
}
if(mode==='inspect') console.log(await p.evaluate(()=>{
const trace=q=>{let a=document.querySelector(q),v=[];while(a){v.push([a.className?.toString().slice(0,44),a.offsetWidth,a.offsetHeight,[...a.children].map(c=>String(c.className).slice(0,15)).join(',')].join(' '));a=a.parentElement}return v.join('\n')}
return [trace('.yf-home'),trace('[data-composer-seat] [contenteditable=true]'),trace('.yf-brand'),[...document.querySelectorAll('[data-slot=sidebar] button')].map(x=>x.ariaLabel||x.innerText).join(',')].join('\n')}))
}catch(e){console.log(e.message.split('\n')[0].replace(/http.*/,'error'));process.exitCode=1}finally{await b.close();process.exit(process.exitCode||0)}
