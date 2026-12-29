import {chromium} from '../../../Xiaogou-Work-3.1/运行版/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await b.newPage()
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(4000)
 for(const width of [1370,390]){
 await page.setViewportSize({width,height:960})
 await page.goto(new URL('../../报告/小狗Work版本演进与评测复盘.html',import.meta.url).href)
 assert.deepEqual(errors,[])
 await page.screenshot({path:'../tmp/pdfs/overview'+width+'.png'})
 const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await fit()
 for(let n=0;n<4;n++){await page.click('[data-v="'+n+'"]');assert.equal(await page.locator('#versionText>div').count(),3)}
 for(let n=0;n<3;n++){
 await page.click('#heatNav [data-i="'+n+'"]')
 assert.equal(await page.locator('#heat .c3').count(),[83,78,95][n])
 }
 await page.click('#heat [data-q="Q17"]')
 assert((await page.innerText('#inside')).includes('拒绝'))
 await page.click('#inside [data-b="0"]')
 assert((await page.innerText('#inside')).includes('v2.1'))
 await page.keyboard.press('Escape')
 await page.click('#causeNav [data-i="3"]')
 assert((await page.innerText('#causesBody')).includes('71.43%'))
 await page.click('#causesBody [data-cat="6"]')
 await page.click('#causeNote [data-q="Q97"]')
 assert((await page.innerText('#inside')).includes('52'))
 await page.click('#close')
 for(const [k,n] of [['bad',32],['last',5],['red',21],['better',20],['worse',3],['rev',35],['all',100]]){
 await page.selectOption('#range',k);assert.equal(await page.locator('.entry').count(),n)
 }
 await page.fill('#search','Q38')
 assert.equal(await page.locator('.entry').count(),1)
 await page.click('.entry')
 await page.click('#inside [data-b="2"]')
 await page.click('#inside [data-b="2"][data-j="0"]')
 assert((await page.innerText('#inside')).includes('TR-20261215-901'))
 await page.click('#close')
 await fit()
 if(width>1000)await page.locator('#scores').screenshot({path:'../tmp/pdfs/heat.png'})
 }
 assert.deepEqual(errors,[]); console.log('桌面、手机、版本切换、各批题目分布、逐轮回答、归因筛选均已验证')
}finally{await b.close()}
