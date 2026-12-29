// Prepare a fresh checkout without touching any existing configuration.
import { mkdirSync, lstatSync, symlinkSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, relative, resolve } from 'node:path'
const root = fileURLToPath(new URL('./',import.meta.url))
const runtime = version => resolve(root,'Xiaogou-Work-'+version,'运行版')
const exists = path => lstatSync(path,{throwIfNoEntry:false}) !== undefined
function init(path, data) {
  if (!exists(path)) writeFileSync(path, data, {flag:'wx',mode:0o600})
}
const template = readFileSync(resolve(root,'config.example'))
for (const version of ['2.0','3.0']) init(resolve(runtime(version),'xiaogou.env.example'),template)
for (const version of ['3.0','3.1']) {
  const dir = runtime(version)
  const modules = resolve(dir,'node_modules')
  if (!exists(modules)) symlinkSync(relative(dir,resolve(runtime('2.0'),'node_modules')),modules,'dir')
  init(resolve(dir,'plugins/xiaogou-write-guard/company-days.json'),'[]\n')
}
const app = resolve(root,'Xiaogou-Work-1.0/.runtime/DeepSeek Harness.app')
const installed = '/Applications/DeepSeek Harness.app'
if (!exists(app) && exists(installed)) {
  mkdirSync(dirname(app),{recursive:true})
  symlinkSync(installed,app,'dir')
}
console.log('本地配置模板、工作日历和依赖链接已检查。已有配置保持原样。')
if (!exists(app)) console.log('离线测试可用。启动工作台还需要 DeepSeek Harness 0.3.0-rc.1，详见 README。')
