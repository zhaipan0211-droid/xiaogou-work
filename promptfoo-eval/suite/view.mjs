import fs from "node:fs"
import path from "node:path"
import {base} from './source.mjs'
import {spawn} from 'node:child_process'
const batch=process.argv[2]
if(!/^batch-[\w-]+$/.test(batch))throw Error('需要指定批次')
const folder=path.resolve(base,'.runs',batch),port='15536'
if(!fs.existsSync(folder+'/store/promptfoo.db'))throw Error('未找到数据库')
const out=fs.openSync(folder+'/viewer.log','a',0o600)
const child=spawn(process.execPath,['--require',base+'suite/local-view.cjs',base+'node_modules/promptfoo/dist/src/entrypoint.js','view','--port',port,'--no'],{
 cwd:base,env:{...process.env,PROMPTFOO_CONFIG_DIR:folder+'/store',XIAOGOU_VIEW_PORT:port,PROMPTFOO_DISABLE_TELEMETRY:'1',PROMPTFOO_DISABLE_SHARING:'1',PROMPTFOO_DISABLE_UPDATE:'1',PROMPTFOO_DISABLE_REMOTE_GENERATION:'1'},stdio:['ignore',out,out],detached:true})
fs.writeFileSync(folder+'/viewer.pid',String(child.pid))
child.unref()
console.log('查看本机评测报告 http://127.0.0.1:'+port+'/xiaogou')
