import { chromium } from '../Xiaogou-Work-2.0/运行版/node_modules/playwright-core/index.mjs'
import { strict as assert } from 'node:assert'
import { fileURLToPath } from 'node:url'
const browser = await chromium.launch({channel:'chrome',headless:true})
try {
 for(const width of [1120,390]){
  const p=await browser.newPage({viewport:{width,height:820},offline:true,deviceScaleFactor:1})
  p.setDefaultTimeout(4000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',req=>{if(!req.url().startsWith('file:')) errors.push(req.url())})
  await p.goto(new URL('../docs/第一课.html',import.meta.url).href)
  assert.deepEqual(errors,[])
  const tabs=p.locator('nav button')
  assert.equal(await tabs.count(),4)
  for(const [i,correct] of [0,1,1,0].entries()){
   await tabs.nth(i).click()
   assert.equal(await p.locator('li').count(),5)
   assert.equal(await p.locator('#receipt b').last().textContent(),['¥ 4,650','待确认','¥ 4,850','¥ 4,650'][i])
   const opts=p.locator('#answers button')
   await opts.nth(1-correct).click()
   assert.match(await p.locator('#feedback').textContent(),/再试一次/)
   await opts.nth(correct).click()
   assert.match(await p.locator('#feedback').textContent(),/答对了/)
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   if(i===0&&width>1000&&process.argv.includes('--preview')){
    await p.screenshot({path:fileURLToPath(new URL('../docs/assets/lesson.png',import.meta.url)),fullPage:true})
   }
   if(i<3)await p.locator('#next').click()
  }
  assert.equal(await p.locator('#score').textContent(),'已答对 4 / 4')
  await p.locator('summary').click()
  assert(await p.locator('ol').isVisible())
  await p.locator('#reset').click()
  assert.equal(await p.locator('#score').textContent(),'已答对 0 / 4')
  assert.deepEqual(errors,[])
  await p.close()
  console.log(width,'px · 4 题选择、纠错、解析、重置通过，网络请求为 0')
 }
} finally {await browser.close()}
