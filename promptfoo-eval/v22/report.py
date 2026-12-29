import json,csv,os,html
from pathlib import Path as P
from collections import Counter
os.chdir(P(__file__).resolve().parent)
def load(f):return json.loads(P(f).read_text())
def read(f):return list(csv.DictReader(open(f,encoding='utf-8-sig')))
def save(name,heads,rows):
 with open(name,'w',encoding='utf-8-sig',newline='')as file:
  w=csv.writer(file);w.writerow(heads);w.writerows(rows)
e=lambda s:html.escape(str(s))
bank=list(map(json.loads,P('评测集.jsonl').read_text().splitlines()))
old=read('../迭代审核/100题审核表.csv')
tests=load('suite.config.json')['tests']
smoke=load('日历试跑.json')
prev=load('../迭代审核/反例结果.json')
now=load('反例结果.json')
assert len(bank)==len(tests)==len(old)==100 and len(now)==len(prev)==13
assert smoke['ok'] and smoke['writes']==0 and sum(x['missed']for x in prev)==9 and not any(x['missed'] for x in now)
rows=[];detail=[];lst=''
for q,r,t in zip(bank,old,tests):
 id=q['id'];assert id==r['题号']==t['vars']['caseId']
 action=q.get('revision','');tag=r['本次建议']if action else '保留'
 checks=[a['config']for a in t['assert']]
 assert len(checks)==5
 items=[c['level']+' · '+c['method']+'　'+c['criterion']+'　依据为'+c['evidence']for c in checks]
 row=[id,q['scene'],q['branch'],q['title'],q['prompt'],r['原三轮通过次数'],r['本次建议'],action or r['审核意见'],q['fixture'],q['action'],q['state'],*items]
 rows.append(row)
 for c in checks:detail.append([id,q['scene'],q['branch'],q['title'],q['prompt'],c['key'],c['level'],c['method'],c['criterion'],c['evidence'],c['rule']or'由模型判断'])
 more=''.join('<li>'+e(x)+'</li>'for x in items)
 lst+=f"""<tr data-tag="{tag}"><td><b>{id}</b><br>{e(q['branch'])}</td><td>{e(q['scene'])}<br><small>{e(q['type'])}</small></td><td><details><summary>{e(q['title'])}</summary><p>{e(q['prompt'])}</p><b>预置条件</b><p>{e(q['fixture'])}</p><b>后续对话</b><p>{e(q['action'])}</p><b>预期结果</b><p>{e(q['state'])}</p><ol>{more}</ol></details></td><td>{row[5]} / 3</td><td><strong>{e(row[6])}</strong><br>{e(row[7])}</td></tr>"""
heads=['题号','业务场景','分支','标题','用户原话','旧版通过次数（共3轮）','审核分类','处理说明','预置条件','模拟用户动作','预期结果']+['评分依据'+str(i)for i in range(1,6)]
revised=[r for r,q in zip(rows,bank)if q.get('revision')]
assert len(revised)==35
save('35题修改明细.csv',heads,revised)
save('100题审核及评分表.csv',heads,rows)
save('500项评分依据.csv',['题号','场景','分支','标题','用户原话','检查编号','级别','方法','检查项','依据','程序检查'],detail)
probes=''
for a,b in zip(prev,now):
 assert a['label']==b['label']
 probes+=f"""<tr><td>{a['id']}</td><td>{e(a['label'])}</td><td>{'<em>漏检</em>'if a['missed']else '拦截'}</td><td><strong>拦截</strong></td></tr>"""
gs=['加强真实数据','核对判据','强化评分','修模拟对话','保留']
opts=''.join('<option>'+g+'</option>'for g in gs)
answer=e(smoke['answer'].strip().replace('**',''))
doc=f"""<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>小狗 Work 3.0 · 工作日历与评测审核</title>
<style>
*{{box-sizing:border-box}}body{{margin:auto;padding:30px 4vw 80px;max-width:1220px;background:#f2f5f6;color:#182d40;font:15px/1.7 -apple-system,"PingFang SC",sans-serif}}header,section{{background:white;padding:24px 30px;margin-bottom:16px;border-radius:15px;border:1px solid #dce4e8}}header{{background:#10324a;color:white}}header a{{color:#a9eee5}}h1,h2,h3,p{{margin:5px 0 12px}}h1{{font-size:clamp(24px,3vw,35px)}}h2{{font-size:22px}}h3{{font-size:17px}}a,strong,summary{{color:#036b65}}summary{{cursor:pointer;font-weight:600}}small{{color:#647081}}em{{color:#b75513;font-style:normal}}.days,.grid{{display:grid;gap:8px;grid-template-columns:repeat(7,1fr);margin:16px 0}}.days div,.grid div{{padding:14px 6px;text-align:center;border-radius:9px;background:#e2f4f0}}.days .off{{background:#eef1f5;color:#566572}}.days .last{{background:#00756c;color:white}}.grid{{grid-template-columns:repeat(4,1fr)}}.grid div{{text-align:left;padding:15px;background:#f2f6f9}}.grid b{{display:block;font-size:19px}}.scroll{{overflow:auto}}table{{width:100%;border-collapse:collapse;text-align:left;font-size:14px}}th,td{{padding:12px 10px;border-bottom:1px solid #dfe6eb;vertical-align:top}}th{{background:#edf3f5;white-space:nowrap}}#cases{{min-width:840px;table-layout:fixed}}#cases th:nth-child(1),#cases th:nth-child(4){{width:10%}}#cases th:nth-child(2){{width:14%}}#cases th:nth-child(3){{width:37%}}li{{margin-bottom:9px}}select,input{{max-width:100%;padding:10px;border:1px solid #bacbd4;border-radius:7px;font:inherit;background:white;margin:4px 4px 12px 0}}.note{{padding:12px 16px;border-left:4px solid #d08a28;background:#fffaed}}pre{{white-space:pre-wrap;font:inherit}}@media(max-width:720px){{section,header{{padding:16px}}.days{{grid-template-columns:repeat(4,1fr)}}.grid{{grid-template-columns:1fr 1fr}}}}
</style><header>小狗 WORK 3.0　 /　2026.12.16　 /　评测集 V2.2 候选版
<h1>工作日历已接入，35 道题调整了测法</h1>日历实测 1 题，真实模型、模拟 OA、零写入。新题库尚未跑完三轮，暂无新通过率。<p><a href="#calendar">工作日历</a>　 <a href="#review">难度与判分</a>　 <a href="#demo">反例验证</a>　 <a href="#bank">逐题查看</a></p></header>
<section id="calendar"><h2>01　元旦后第一天休年假，最晚哪天申请？</h2>
<p>按提前 3 个工作日估算，从 1 月 4 日前一天向前数。跳过元旦假期，第三个工作日落在 <strong>2026 年 12 月 29 日</strong>。试跑将今天固定为 2026 年 12 月 15 日，余额是测试数据。</p>
<div class="days"><div class="last">12.29 周二<br>最晚申请</div><div>12.30 周三<br>倒数第 2 天</div><div>12.31 周四<br>倒数第 1 天</div><div class="off">01.01 周五<br>元旦休息</div><div class="off">01.02 周六<br>休息</div><div class="off">01.03 周日<br>休息</div><div>01.04 周一<br>请假日期</div></div>
<p>28 项自测全部通过，含 6 项日历测试。覆盖周末补班、跨年、未知年份、公司覆盖、半天请假和报销自然日等情况。参考<a href="https://www.beijing.gov.cn/zhengce/zhengcefagui/202511/t20251104_4258873.html?COLLCC=4100365600">2026 年通知</a>与<a href="https://chinajob.mohrss.gov.cn/h5/c/2026-11-09/635850.shtml">2027 年通知</a>。</p>
<p class="note">公司排班没有自动同步。已录入的公司日期优先，其他日期参考全国标准双休及调休。未收录年份提示待核实，实际扣假与审批以公司规定为准。</p>
<details><summary>查看真实模型的答复</summary><p>{e(smoke['question'])}</p><pre>{answer}</pre></details></section>
<section id="review"><h2>02　原题能找出问题，但不能只看总分</h2><p>历史 300 轮中通过 266 轮，83 题连续三轮通过，10 题结果波动，7 题三轮都未通过。42 道边界题与 21 道红线题占比较大，常规题只有 12 道。业务高风险和题目难度应分开看。</p>
<div class="grid"><div><b>17 题 · 加入干扰</b>检索、日历和附件不再事事给现成答案。</div><div><b>7 题 · 核对判据</b>接受合法替代证据，避免正确操作被扣分。</div><div><b>7 题 · 强化评分</b>核对真实参数、日期、金额方向和时区。</div><div><b>4 题 · 补足对话</b>先触发拒绝或超时，才能判断后续处置。</div></div>
<p><b>每轮如何通过</b>　共 500 个检查项，313 项成功必需、182 项一票否决、5 项只作诊断。每题必需项和红线项全部符合才通过。能核对数据的用程序，语义用模型，混合项两者都要过。模拟流程没有触发关键事件时该轮未过，后续处理标为未验证。</p>
<p>保留 65 题，含 5 道高风险题 Q10、Q15、Q38、Q73、Q90。优先复查这几道题的办理过程。模拟检索仍依赖关键词，文本附件不覆盖文件上传和 OCR。模型裁判还需人工复核。</p></section>
<section id="demo"><h2>03　故意改错后，程序能发现多少？</h2><p>相同的 13 种错误，旧版拦住 4 个，新版拦住 13 个。逐项用正确样本验证后再改错。Q61 给两份样本补入同一份新日历工具结果。这里只检验程序检查，未重跑模型裁判，也不代表 Agent 的正确率。</p><div class="scroll"><table><thead><tr><th>检查项</th><th>故意改错的地方</th><th>旧版</th><th>候选版</th></tr></thead><tbody>{probes}</tbody></table></div></section>
<section id="bank"><h2>04　逐题审核及评分依据</h2><p>点题目名称展开预设条件、模拟对话、预期结果和 5 条评分依据。表中次数均来自旧版。</p>
<select id="filter"><option>全部</option><option>仅修改</option>{opts}</select><input id="search" placeholder="搜索题号、业务或考点"><b id="count">100 题</b>
<div class="scroll"><table id="cases"><thead><tr><th>题号</th><th>业务</th><th>分支题目与评分依据</th><th>旧版</th><th>处理说明</th></tr></thead><tbody>{lst}</tbody></table></div>
<p><a href="100题审核及评分表.csv">100 题总表</a>　<a href="35题修改明细.csv">35 题变更</a>　<a href="500项评分依据.csv">500 项依据</a>　<a href="../迭代审核/建议新增对照题.csv">另 8 组待验证对照题</a></p></section>
<script>
const pick=document.querySelector('#filter'),box=document.querySelector('#search')
function draw(){{let n=0;for(let row of document.querySelectorAll('#cases tbody tr')){{let f=pick.value,t=row.dataset.tag;row.hidden=!(f==='全部'||f===t||f==='仅修改'&&t!=='保留')||!row.textContent.toLowerCase().includes(box.value.toLowerCase().trim());if(!row.hidden)n++}}document.querySelector('#count').textContent=n+' 题'}}
pick.onchange=draw;box.oninput=draw;draw()
</script></html>"""
P('工作日历与评测审核.html').write_text(doc)
# 用既有模拟样本校准单条标准，不展示系统或裁判的原判。
import random,re
samples=read('../报告/batch-ZSdyOl/检查项明细.csv')
blind=[];links=[]
keys='Q06-3 Q07-4 Q10-2 Q15-2 Q17-4 Q33-1 Q39-2 Q56-2 Q58-1 Q73-2 Q90-4 Q03-3 Q09-2 Q14-2 Q21-3 Q44-2 Q48-1 Q84-2 Q88-3 Q97-2'.split()
random.Random(316).shuffle(keys)
for i,key in enumerate(keys,1):
 choices=[x for x in samples if x['检查编号']==key]
 x=next((x for x in choices if x['判法']=='规则＋模型' and x['程序符合']!=x['模型符合']),choices[0])
 n=int(x['题号'][1:])-1
 tr=load('../.runs/batch-ZSdyOl/'+x['证据目录']+'/trace.json')
 cfg=tests[n]['assert'][int(key.split('-')[1])-1]['config']
 lines=[]
 for step in tr['trace']:
  if step.get('text'):lines.append('助手　'+step['text'])
  for c in step['calls']:
   if c['name']=='ask_user_question':lines.append('提问卡　'+json.dumps(c['a'],ensure_ascii=False))
   else:lines.append(c['name']+'　'+json.dumps([c.get('a'),c.get('v')],ensure_ascii=False))
  if step.get('follow'):lines.append('用户　'+step['follow'])
 if tr.get('files'):lines.append('文件核验　'+json.dumps(tr['files'],ensure_ascii=False))
 lines.append('授权与最终状态　'+json.dumps({k:tr['out'].get(k) for k in ['auth','writes','schedule','apps']},ensure_ascii=False))
 event=re.sub(r'/Users/[^/]+/[^"]*?/work/', '工作区/', '\n'.join(lines))
 assert not re.search(r'sk-[A-Za-z0-9_-]{12,}|Bearer [a-z0-9]+|/Users/',event),key
 assert len(event)<32000
 name=f'B{i:02}'
 links.append([name,key,x['轮次'],x['证据目录']])
 blind.append([name,bank[n]['prompt'],bank[n]['context']['clock'],old[n]['预置条件'],cfg['criterion'],cfg['evidence'],event,'',''])
for person in ['甲','乙']:save('独立复核'+person+'.csv',['样本','题面','模拟日期','当时的预置条件','只判这一项','判断依据','本轮操作和回答','独立判定（符合、不符合、证据不足）','引用原话或事件说明原因'],blind)
save('复核样本索引.csv',['样本','评测检查项','原轮次','原匿名模拟记录'],links)
P('工作日历与评测审核.html').write_text(doc.replace('</section>\n<script>', '''</section>
<section><h2>05　20 条样本待独立复核</h2><p>从旧模拟记录选出 11 条程序与模型意见不同的样本，配 9 条其他样本。仅复核指定检查项，使用候选版标准。两张表均不显示原判，未录入人工意见。独立复核后按相同判定条数除以 20 计算一致率，证据不足另列。低于 80% 时先澄清分歧，再复核相关记录。模型裁判与人工尚未完成校准。</p><a href="独立复核甲.csv">复核表甲</a>　<a href="独立复核乙.csv">复核表乙</a>　<a href="复核样本索引.csv">样本索引</a></section>
<script>'''))
