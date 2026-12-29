import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const url=readFileSync('.runtime/web.log','utf8').match(/http:\/\/127\.0\.0\.1:3092\/\?token=[a-zA-Z0-9_.~-]+/)?.[0]
if(!url)throw Error('尚未找到本机帆船版入口')
try{
 const res=await fetch('http://127.0.0.1:3092/',{redirect:'manual',signal:AbortSignal.timeout(2000)})
 if(res.status>=500)throw Error()
 execFileSync('/usr/bin/open',[url],{stdio:'ignore'})
}catch{console.error('请检查 3092 端口及本机浏览器。');process.exitCode=1}
