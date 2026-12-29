import { chromium } from "../../Xiaogou-Work-3.1/运行版/node_modules/playwright-core/index.mjs";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
const dir=path.resolve(process.argv[2]);
const file=pathToFileURL(path.join(dir,"3.0与3.1同题对比.html"));
const meta=JSON.parse(readFileSync(path.join(dir,"对比摘要.json")));
const b=await chromium.launch({channel:"chrome",headless:true});
try {
 const page=await b.newPage();
 const errors=[];
 page.on("pageerror",err=>errors.push(err.message));
 page.setDefaultTimeout(4000);
 await page.goto(file.href);
 assert.deepEqual(errors,[]);
 assert((await page.textContent("#kpis")).includes(meta.groups[0].new.toFixed(2)+"%"));
 assert((await page.locator("#notes p").count())>=3);
 for(const link of await page.locator("a").evaluateAll(a=>a.map(x=>x.href))) {
   assert(link.startsWith('file:')&&existsSync(new URL(link)),link);
 }
 for(const width of [1300,390]) {
  await page.setViewportSize({width,height:860});
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"页面溢出 "+width);
  await fit();
  for (const [mode,n] of [[1,meta.moves.down],[2,meta.moves.up],[3,100-meta.distribution[1][3]],[4,53],[5,21],[6,16],[0,100]]) {
   await page.click('#tabs button[data-id="'+mode+'"]');
   assert.equal(await page.locator('#cases .case').count(),n);
  }
  await page.fill("#query","Q38");
  assert.equal(await page.locator('#cases .case').count(),1);
  await page.click(".case>summary");
  assert.equal(await page.locator('.case[open] article').count(),2);
  const rounds=page.locator('.case[open] article details');
  assert.equal(await rounds.count(),6);
  for(const row of await rounds.all())await row.locator('summary').click();
  assert((await rounds.last().textContent()).includes("4650")||(await rounds.last().textContent()).includes("4,650"));
  await fit();
  await page.click('#reset');
 }
 assert.deepEqual(errors,[]);
 console.log("对比页已通过桌面、手机、筛选、两版逐轮证据和本地链接校验。");
} finally {await b.close()}
