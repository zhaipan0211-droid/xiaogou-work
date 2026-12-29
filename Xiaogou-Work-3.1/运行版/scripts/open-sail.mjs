import {readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
// Send the login URL only to this profile's own running Harness on loopback.
const lsof=(...args)=>execFileSync('/usr/sbin/lsof',['-nP',...args],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
try{
 const pid=lsof('-iTCP:3093','-sTCP:LISTEN','-t')
 if(!/^\d+$/.test(pid)) throw Error()
 const files=lsof('-a','-p',pid,'-d','cwd,txt','-Fn').split('\n')
 for(const path of ['../工作区/deepseek-harness/default-workspace','../../Xiaogou-Work-1.0/.runtime/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness']){
   if(!files.includes('n'+realpathSync(path)))throw Error()
 }
 const url=readFileSync('.runtime/web.log','utf8').match(/http:\/\/127\.0\.0\.1:3093\/\?token=[a-zA-Z0-9_.~-]+/)?.[0]
 if(!url)throw Error()
 const res=await fetch('http://127.0.0.1:3093/',{redirect:'manual',signal:AbortSignal.timeout(2500)})
 if(res.status!==401)throw Error()
 execFileSync('/usr/bin/open',[url],{stdio:'ignore'})
 writeFileSync('.runtime/last-opened',new Date().toISOString(),{mode:0o600})
}catch{console.error('请确认 Synora 本机服务已启动，3093 端口由 3.1 版使用。');process.exitCode=1}
