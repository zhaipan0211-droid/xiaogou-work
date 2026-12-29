import { chromium } from "../../Xiaogou-Work-3.1/运行版/node_modules/playwright-core/index.mjs";
import assert from "node:assert/strict";
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const p=await b.newPage();
 p.setDefaultTimeout(4000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto(pathToFileURL(path.resolve(process.argv[2],'查看执行过程.html')).href);
 await p.waitForSelector('dialog[open] #replay');
 assert((await p.textContent('#dt')).includes('Q38'));
 assert.equal(await p.locator('#replay .timeline').count(),10);
 const calls=p.locator('#replay .timeline details').filter({hasText:'submit_application'});
 assert.equal(await calls.count(),2);
 await calls.last().locator('summary').click();
 assert((await calls.last().innerText()).includes('TR-20261215-901'));
 await p.click('#goGrade');
 await p.selectOption('dialog select','Q17');
 assert((await p.innerText('#replay')).includes('withdraw_application'));
 await p.click('dialog .tray button:nth-of-type(2)');
 assert((await p.innerText('#replay')).includes('确认撤回这张'));
 await p.keyboard.press('Escape');
 await p.click('[data-example=Q90]');
 assert.equal(await p.locator('dialog .check').count(),5);
 assert.deepEqual(errors,[]);
 console.log('Q38 对话及两次提交、Q17 轮次切换、Q90 判分均已验证。')
}finally{await b.close()}
