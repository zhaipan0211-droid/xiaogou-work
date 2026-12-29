import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const runtime = path.resolve(here, '../Xiaogou-Work-3.0/运行版');
const binary = path.resolve(here, '../Xiaogou-Work-1.0/.runtime/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh');
const src = path.join(runtime, 'home/profiles/xiaogou');
const read = f => fs.readFileSync(f, 'utf8');
const mkdir = dir => fs.mkdirSync(dir,{recursive:true,mode:0o700});

// Keep the 3.0 business profile, using Harness's single-task interface in place of the web UI.
function prepare() {
  const runs = path.join(here, '.runs');
  mkdir(runs);
  const run = fs.mkdtempSync(path.join(runs,'trial-'));
  const home = path.join(run,'home'), work = path.join(run,'work');
  const profile = path.join(home,'profiles/xiaogou');
  mkdir(profile);
  mkdir(path.join(work,'小狗Work产出'));
  fs.symlinkSync(path.join(runtime,'home/skills'),path.join(home,'skills'),'dir');
  fs.symlinkSync(path.join(src,'node_modules'),path.join(profile,'node_modules'),'dir');
  fs.copyFileSync(path.join(src,'cordis.yml'),path.join(profile,'cordis.yml'));
  const pkg = JSON.parse(read(path.join(src,'package.json')));
  pkg.dsh.profile.bundles = pkg.dsh.profile.bundles.filter(x=>x!=='dsh-xiaogou-brand')
    .map(x=>x==='@deepseek-ai/dsh-web-app'?'@deepseek-ai/dsh-headless':x);
  const config = read(path.join(src,'cordis.patch.yml')).split(/(?=^- (?:id: |insert:))/m)
    .filter(section=>!/^-[ ]id: (ui-settings-general|ui-chat|workspace-controller)\s/.test(section))
    .map(section=>{
      if(!section.startsWith('- id: preset-standard')) return section;
      // Headless mounts tools at the top level. Mount the same office allowlist there.
      const scope=section.match(/      - id: xiaogou-office-scope\n        name: dsh-xiaogou-write-guard\/scope\n/);
      if(!scope) throw Error('找不到小狗工具限制');
      return '- insert:\n'+scope[0].replace(/^  /gm,'');
    }).join('');
  for (const required of ['system-prompt','agent-default-model','xiaogou-office-scope','mcp-xiaogou-oa','weknora']) {
    if (!config.includes('id: '+required)) throw Error('小狗配置缺少 '+required);
  }
  fs.writeFileSync(path.join(profile,'package.json'), JSON.stringify(pkg));
  fs.writeFileSync(path.join(profile,'cordis.patch.yml'),config);
  return {home,work,run};
}

export async function callAgent(question,check=false) {
  const {home,work,run} = prepare();
  const values = parseEnv(read(path.join(runtime,'xiaogou.env')));
  const env = {TZ:'Asia/Shanghai',DSH_HOME:home,XIAOGOU_WORK:work,XIAOGOU_READ_ONLY:'1'};
  for(const k of ['HOME','PATH','TMPDIR','LANG','USER','SHELL']) if(process.env[k]) env[k]=process.env[k];
  for(const k of ['AIHUBMIX_API_KEY','XIAOGOU_OA_KEY','XIAOGOU_KB_KEY','XIAOGOU_KB_URL','XIAOGOU_OA_URL']) {
    if(!values[k]) throw Error('缺少小狗配置 '+k);
    env[k]=values[k];
  }
  for(const k of ['NO_PROXY','no_proxy']) if(values[k]) env[k]=values[k];
  function redact(text) {
    for(const v of Object.values(values)) if(v && v.length>6) text=text.replaceAll(v,'***');
    return text.replace(/Bearer [^\s"']+/gi,'Bearer ***').replace(/sk-[\w-]{10,}/g,'***');
  }
  const args=['--profile','xiaogou',...(check?['--dump-config']:['--approval-policy','never','-'])];
  const {stdout,stderr,error}=await new Promise(resolve=>{
    const child=execFile(binary,args,{env,cwd:work,timeout:150000,maxBuffer:8*1024*1024},
      (error,stdout,stderr)=>resolve({stdout,stderr,error}));
    child.stdin.on('error',()=>{});
    child.stdin.end(check?'':question);
  });
  const detail=redact(stderr).split('\n').filter(x=>!x.includes('codesign_util.cc')).join('\n').trim();
  if(error) throw Error((error.killed?'小狗运行超时': '小狗启动或调用失败')+' '+detail.slice(0,600));
  if(check) return {configured: ['xiaogou-office-scope','xiaogou-write-guard','deepseek-v4.1-flash','xiaogou_oa','dsh-headless','weknora'].filter(k=>stdout.includes(k)),detail:detail.slice(0,350)};
  const audit=path.join(home,'audit.jsonl');
  const calls=fs.existsSync(audit)?read(audit).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)):[];
  const output=redact(stdout.trim());
  if(!output) throw Error('小狗未返回文本 '+detail.slice(0,300));
  return {output,metadata:{run:path.basename(run),calls,readOnly:true}};
}

export default class XiaogouProvider {
  id(){return 'xiaogou-work-3.0-readonly'}
  async callApi(prompt) {
    try {return await callAgent(prompt)} catch(e){return {error:e.message}}
  }
}
