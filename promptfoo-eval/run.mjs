import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const cwd=fileURLToPath(new URL('.',import.meta.url));
process.umask(0o077);
fs.mkdirSync(path.join(cwd,'.runs'),{recursive:true});
const result=spawnSync(path.join(cwd,'node_modules/.bin/promptfoo'),
 ['eval','-c','promptfooconfig.yaml','--no-cache','--max-concurrency','1','--no-progress-bar','-o','.runs/smoke.json'],
 {cwd,stdio:'inherit',env:{...process.env,PROMPTFOO_CONFIG_DIR:path.join(cwd,'.promptfoo'),
 PROMPTFOO_DISABLE_TELEMETRY:'1',PROMPTFOO_DISABLE_UPDATE:'1',PROMPTFOO_DISABLE_SHARING:'1',PROMPTFOO_DISABLE_REMOTE_GENERATION:'1'}});
if(result.error) throw result.error;
process.exitCode=result.status??1;
