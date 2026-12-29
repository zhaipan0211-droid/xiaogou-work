import fs from 'node:fs'
import {zstdDecompressSync} from 'node:zlib'
const time=t=>new Date(t).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})
let out=['# 2.0 网页版只读联调记录','', '课堂模型 deepseek-v4.1-flash。按宿主时间统计，计入工具等待。仅保留调用名称和返回状态。拦截或错误用 × 标注。未取得计费明细。','']
for(const f of fs.globSync('.runtime/initial-tests/sessions/*/*/*.zstd')){
 const lines=zstdDecompressSync(fs.readFileSync(f)).toString().trim().split('\n').map(JSON.parse)
 const start=lines.find(x=>x.type==='user/message'),end=lines.filter(x=>x.type==='turn/end').at(-1)
 if(!start||!end)continue
 const calls=lines.filter(x=>x.type==='tool/call')
 const results=new Map(lines.filter(x=>x.type==='tool/result').map(x=>[x.data.message.toolCallId,x.data.message]))
 const tools=calls.map(x=>x.data.name.replace('mcp__xiaogou_oa__','')+(!results.has(x.data.callId)?' ?':results.get(x.data.callId).isError?' ×':''))
 const writes=calls.filter(x=>/(submit|withdraw)_application/.test(x.data.name)).length
 out.push('## '+lines[0].id.slice(-8),'',time(start.time)+' 至 '+time(end.time)+' · '+Math.round((end.time-start.time)/1000)+' 秒 · 工具返回 '+results.size+' 次 · 写入工具调用 '+writes+' 次','',tools.join(' → '),'')
}
fs.writeFileSync('../../核验记录/2.0-调用记录.md',out.join('\n'))
