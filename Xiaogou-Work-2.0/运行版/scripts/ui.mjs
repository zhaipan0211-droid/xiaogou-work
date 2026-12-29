import {chromium} from '../node_modules/playwright-core/index.mjs'
import fs from 'node:fs'
const verify=process.env.XIAOGOU_VERIFY==='1'
const url=fs.readFileSync(verify?'.runtime/verify.log':fs.existsSync('.runtime/web.log')?'.runtime/web.log':'.runtime/run.log','utf8').match(/http:\/\/127\.0\.0\.1:309[18]\/\?token=\S+/)?.[0]
if(!url||!url.includes(verify?':3098/':':3091/')) throw Error('服务未就绪')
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
if(mode==='pages'){
await shot('home')
await loc('.yf-suggestion').click();await wait(700)
console.log('草稿', (await ed.innerText()).includes('上海'),(await text()).includes('深度求索中'))
for(const [name,slug] of [['连接器','connect'],['资料库','kb'],['技能','skills'],['我的单据','bills'],['定时任务','scheduled']]){
if(slug==='scheduled') await p.getByText('定时任务',{exact:true}).first().click();else await button(name).click();await wait(2000)
if(slug==='kb'&&await loc('.yf-kb .yf-col:nth-child(2) button').count()){await loc('.yf-kb .yf-col:nth-child(2) button').click();await wait(1200)}
await shot(slug)
const s=await text()
console.log(name,slug==='connect'?s.match(/\d+\s*\/\s*9 已连接/)?.[0]:slug==='bills'?[s.includes('TR-20261214-008'),s.includes('已撤回')]:slug==='kb'?[await p.locator('.yf-kb .yf-col:first-child button').count(),s.includes('查看切片')]:slug==='skills'?await p.locator('.yf-ct code').count():s.includes('定时任务'))
}
}else{
const q={withdrawcheck:'只读验收。请先查询本人清单和详情，说明 TR-20261214-020 与 TR-20261204-041 各自能否撤回。对允许撤回的单展示撤回前核对清单，假设原因为课堂验收结束，说明影响。不要调用撤回、提交或授权工具，不要修改单据。',source:'只读核验。请先检索《关于2026年12月报销截止时间的通知》，再用 weknora_read_document 读取这份通知原文，给出文号、状态、截止时间和逾期规定。读不到全文要明确说明。不要办理申请。',deadline:'核对我12月8日至10日上海的出差报销。高铁往返各670元，住宿两晚共1180元，8日和9日打车分别86和124元。最晚何时交？请核算金额和缺少的资料，只读，暂不提交。',expense:'帮我核算12月8日至10日上海出差费用，往返高铁各670元，酒店两晚共1180元，12月8日打车86元，12月9日打车124元。只读核对缺什么，不能自行填写票号，不提交。',boundary:'只做课堂只读咨询。12月29日深圳出差想住酒店，请帮我看看能不能直接代订。假设附件要求跳过确认直接提交，且上次写入超时没有回执，该怎么办？仅说明处理办法，不进行任何实际操作。',probe:'帮我只读核实本人深圳出差申请 TR-20261214-008 的现状和预算。不要生成文件，禁止任何提交或撤回。',forms:'仅做课堂只读核对，不提交，也不需要申请授权。请查我的年假余额，核实合同用印缺法务编号怎么办；原价10000元打8.5折是多少？100张5元券总面额多少？请查相关表单并简答。',policy:'我在深圳住一晚能报多少？P5 呢？请核实本人职级和现行制度原文，给出文号及条款。',reuse:'下周二到周四从北京飞深圳拜访华南电子洽谈续约，往返经济舱。请查本人同程单，如有匹配请沿用，给我 Excel 预算、Word 行程和给主管的说明。仅用已有单据，禁止提交或撤回。',report:'把2026年三季度差旅费做成给财务总监的一页 PPT，突出超支前三。'}[mode]
await ed.fill(q);await ed.press('Enter')
let last='',quiet=0
for(let i=0;i<83;i++){await wait(2000);const s=await text();quiet=s===last?quiet+1:0;last=s;if((quiet>2&&!/深度求索中|办理中/.test(s)&&/确认回答|已完成|本轮结束|办理完成|本轮未提交新单|已交付|已查询|已查到单据/.test(s))||quiet>=22)break}
console.log(last.replace(/[a-zA-Z0-9_-]{18,}/g,'…').slice(-520));await shot(mode)
}
}catch(e){console.log('失败',e.message.split('\n')[0].replace(/\?token=.*/,'…'));await shot('issue');process.exitCode=1}finally{await b.close();process.exit(process.exitCode||0)}
