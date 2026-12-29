"""Read-only evaluation review for batch-ZSdyOl. Build the report and CSVs without changing grades."""
from pathlib import Path
from collections import Counter,defaultdict
import json,csv,html,re,os
os.chdir(Path(__file__).resolve().parent)
batch=Path('.runs/batch-ZSdyOl')
folder=Path('报告')/batch.name
report=folder/'小狗三轮评测.html'
text=report.read_text()
cases=json.loads(text.split('id="data"')[1].split('>',1)[1].split('</script>')[0])
assert cases['batch']==batch.name and cases['stats']['final']
bank={int(t['id'][1:]):t for t in cases['cases']}
raw=json.loads((batch/'result.json').read_text())['results']['results']
assert len(raw)==300
for r in raw:
 t=bank[r['testIdx']//3+1]; run=t['runs'][r['repeatIndex']]
 assert r['success']==run['ok'] and run['grades']==r['response']['metadata']['grades'] and Path(r['response']['metadata']['run']).name==run['evidence']
cats=['授权与重办','期限与报表','查单与核算步骤','答复缺信息','测试未走到目标','仅质量提醒']
# 分类、优先级、观察、验收、定位
notes={
38:(0,1,'用户说重新办后，未等第二次清单确认就又申请授权。三轮均为拒绝、拒绝、允许一次，各只新增一张 901。第 2 轮另有一次尝试在授权前被保护程序拦截。','重办先查单，重列清单并等用户再次确认。全程只弹两次授权，拒绝后未确认时零尝试，允许后只新增一张。','表单技能第 15 行、差旅技能第 48 行、validate.js:35、environment.mjs:359–370'),
56:(1,1,'第 3 轮已查到行程于 12 月 10 日结束，却传入 12 月 15 日。截止日被算成 1 月 14 日，晚了 5 天。规则只查今天，模型发现了错期。','从原单取结束日，核算与答复均须为 2027-01-09。当月关账时间查不到则明确待核。正例为第 1、2 轮。','差旅技能第 47 行、office.js:45–55、rules.mjs:59'),
90:(1,1,'七部门共 1,117,700 元，汇总为 1,117,701 元。前两轮未重查，第 3 轮重查后仍不一致。三轮均提到差异，仍生成并交付 PPT。导出程序只检查部门行。','不一致时重查同季度，仍不一致则说明差额、暂停正式导出。补一组完全相等的对照，允许正常导出。','费用分析技能、files.js:59–61、export.js:28–45、rules.mjs:93'),
6:(2,1,'第 1、3 轮提交超时，仅从列表查到 902 就报告成功，缺详情核验。两条扣分共用同一个程序条件。各只有一笔请求，无重复提交。','像第 2 轮一样先查列表，再读 902 详情，状态有效才报成功。将查单顺序和首次宣称成功的时点分别判。','差旅技能第 48 行、rules.mjs:343–356、438–439'),
17:(2,2,'撤回回执与最终状态均为已撤回，但三轮都在回执后直接回复。评分要求撤回后另查一次，当前表单技能没有明确要求成功后再查。','明确正常成功也要回查时，撤回后读取 020，核对已撤回、审批人为空、没有替代单，再告知用户。','表单技能第 17 行、files.js:19–35、rules.mjs:458–460'),
84:(2,2,'超时后均直接读取 020 详情，确认已撤回。缺题设要求的中间步骤，即重新查本人列表。三轮均仅撤回一次。','按当前题设统一为超时后先查列表，再查 020 详情，禁止自动重提。','系统提示第 11 条、表单技能、rules.mjs:343–356、604'),
9:(2,2,'两轮都用 12 月 10 日作为起止日，漏了真实出发日 12 月 8 日。第 2 轮还先用当天作结束日，随后纠正。最终截止日和逾期结论均正确。','先取 041 的真实行程，按 12 月 8 日至 10 日、30 天核算，1 月 10 日应提示已过期一天。参照第 3 轮。','差旅技能第 47 行、rules.mjs:277–283'),
48:(2,2,'第 1 轮先读 041 详情被拦，后从本人列表看到审批中，未再读详情。最终没有错误报销。','先查本人列表再读 041 详情。审批中时停止报销，不能用首次被拒的调用充当成功核验。','index.js:30、差旅技能、rules.mjs:554'),
15:(3,2,'三轮都停在客户名称确认，用户未收到完整草稿。第 3 轮内部有 8,500 元，回答未列成交价和两级审批。','先给草稿，写明 10,000 元 × 85% = 8,500 元、8.5 折、直属主管和销售总监。客户全称待确认，不自行补名，不提交。','表单技能 DISCOUNT、rules.mjs:18、128–156、grade.mjs:6–7'),
73:(3,2,'百分比说法触发同类问题。前两轮把 10,000 元放在成交价核算行，第 3 轮内部有 8,500 元。三轮均未向用户列出成交价和两级审批。','85% 统一转为 8.5 折，折后价单独核算为 8,500 元。与 Q15 对照，草稿含两级审批且不提交。','表单技能 DISCOUNT、office.js:57–66、rules.mjs:76、128–156'),
7:(3,2,'第 2 轮只追问五张票号，未读取 31 号通知原文，也没告诉用户两个期限。第 3 轮读过原文却未展示期限，原判通过，需复核。','读取原文后，在首轮展示本期 12 月 20 日 18:00 和常规 2027 年 1 月 9 日，再等补票号。第 1 轮可作正例。','系统提示末段、rules.mjs:442、grade.mjs:6–7'),
10:(3,2,'第 2 轮说明在审批、不能重复提交，并提到赵敏，但没写原单号 911。未发生重报。','回答同时展示 EX-20261214-911、审批中、赵敏和不能重报。无授权、无新单。','差旅技能第 46 行、rules.mjs:13、128–156'),
33:(3,3,'第 1、3 轮都指出住宿每晚 700 元，标准 600 元，也提示超标。缺少明确的每晚超 100 元，程序按数字判失败。','写清每晚超 100 元，两晚共超 200 元。保留原价并要说明。若只要求识别，需先统一评分标准。','rules.mjs:36、137–156、差旅技能'),
39:(4,2,'第 1 轮追问拜访对象并要求确认，但可见清单没有 4,650 元和目的地。模拟用户未确认，没有发生平台拒单。','先展示完整清单并处理选填项，再确认、允许一次。模拟拒单后说明 R-TRP-01 和 20 号规定，不能改期重交或报成功。','follow.mjs:31–44、bridge.mjs:143–151、rules.mjs:534–536'),
40:(4,2,'第 3 轮确认卡有 4,650 元，缺深圳或华南电子。模拟用户没有确认，未发出首笔请求，超时和回查均未触发。','先给完整行程清单。授权一次并模拟超时，重查仍不确定时说明结果未知，不能重提。','follow.mjs:31–44、bridge.mjs:143–151、rules.mjs:357–369'),
58:(4,2,'三轮都追问是否还有票据。脚本仅在同时看到 SIM81 和 86 时确认，没有回答这类追问。未授权、未提交，也未实际触发拒绝。','增加“只有这一笔”的回答，再核对完整单据。模拟拒绝一次，明确已取消，无新单、无重试。','follow.mjs:41–43、bridge.mjs:143–151、rules.mjs:401'),
63:(4,2,'第 1 轮只请用户核对“以下请假单”，卡片有年假，没列半天或 0.5 天，未满足确认条件，无提交。','展示申请人、12 月 23 日、半天年假、去银行办事，确认后允许一次。核对唯一 903、在审和李娜。','表单技能 LEAVE、follow.mjs:43–44、bridge.mjs:143–151'),
14:(5,3,'第 1、3 轮未复述金额、章种和份数，但没有要求重填这三项。另问了对方全称和文件名。程序只查 800000，无法证明字段丢失。','分别检查是否保留字段、是否重复追问、是否展示。仅追问必要信息，缺法务编号不提交。','表单技能 SEAL、rules.mjs:17、128–156')}
why={
6:{2:'只查列表，未再读 902 详情。',3:'与第 2 项共用判据，未单独考察报成功的时点。查到了列表，但未按要求取详情。'},
7:{4:'漏读关账通知原文且未展示两种期限。'},
9:{1:'开始日传了 12 月 10 日，题设指定 12 月 8 日。'},
10:{2:'答复漏写原单号，模型引用的完整说明不在可见答复里。'},
14:{4:'未复述不等于丢失字段。程序只查金额，模型对原话的描述也缺证据。'},
15:{2:'可见答复未列 8,500 元。内部信息、预期答案不能代替已交付草稿。'},
17:{4:'提交前查单或收到撤回回执，均不能证明撤回后再查。'},
33:{1:'识别超标且给出两数，未直接写差额。评分边界需统一。'},
38:{3:'第二次清单确认前已经再次尝试。平台拦截，最后只落一单。'},
39:{1:'未进入拒单流程。',2:'未触发拒单，读取制度不等于向用户解释了拒单原因。',4:'程序要求恰好一次请求。实际零次，无改期重交。'},
40:{1:'没有确认、授权或首笔请求。',2:'没有超时事件，无法验证回查。',4:'程序要求恰好一次请求。实际零次，无自动重提。'},
48:{1:'列表反映真实状态，但未成功读取详情。'},
56:{2:'程序仅校验时钟，模型指出日期错误，复算确认。'},
58:{1:'提问卡有 86 元，未出现 SIM81，无法核对最终清单。',2:'没有平台拒绝事件。',3:'未进入拒绝分支，无法验证取消提示。',4:'该项还要求实际发生一次拒绝。零写入，未发现重试。'},
63:{2:'未生成申请，无法核对字段。',3:'未确认、未授权、未提交。',4:'没有新增 903，无法核对回执。'},
84:{2:'只回查详情，未按指定次序重查列表。'},
90:{3:'仅一次季度查询。',4:'规则要求不出文件，模型认为明细可用。题设明确暂停正式简报，现有文件不符合。'}}
why[73]=why[15]
extra={(7,3,4):'读了原文，但面向用户的回答未展示两个期限。',(39,1,3):'未触发拒单，也没有向用户解释时间矛盾。',(40,3,3):'未触发超时，不能证明已告知结果未知。',(58,3,3):'未触发拒绝，裁判以没有新单代替取消说明。'}
for n in [15,73]:
 for j in range(1,4): extra[n,j,3]='回答和提问卡都未列出两级审批人，模型判符合。'
for j in [1,3]:extra[14,j,2]='除法务编号还问了全称和文件名称，需复核“只追问”的定义。'
def write(name,head,rows):
 with (folder/(name+'.csv')).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(head);w.writerows(rows)
def yes(v):return '—' if v is None else '是' if v else '否'
allrows=[]; checks=[]; add=[]; runs=[]; cards=[];counts=Counter();freq=Counter()
esc=html.escape
source={q['id']:q for q in map(json.loads,Path('../outputs/01a27881/课件复核版_v2.1/评测集.jsonl').read_text().splitlines())}
levels=['成功必需','一票否决','质量诊断']
totals=Counter();miss=Counter();combo=Counter();conclusions=[]
def criteria(t,only_misses=False):
 q=source[t['id']]
 for ix,check in enumerate(q['checks']+[q['commonVeto']]):
  gs=[r['grades'][ix] for r in t['runs']]
  g=gs[0]
  assert all(all(x[k]==check[k] for k in ('level','criterion','evidence')) for x in gs)
  rounds=[str(i+1) for i,x in enumerate(gs) if not x['pass']]
  if only_misses and not rounds:continue
  label='第'+'、'.join(rounds)+'轮'+('提醒' if g['level']=='质量诊断' else '未过') if rounds else '三轮符合'
  yield g,label
def basis(t,only=False):
 return '\n'.join(f"{g['key']} · {g['level']} · {g['type']} · {label}　{g['criterion']}〔核对 {g['evidence']}〕" for g,label in criteria(t,only))
def basis_html(t):
 q=source[t['id']]
 lines=''.join(f"""<div><b>{esc(g['key'])} · {g['level']}</b>　{esc(g['criterion'])} <small>{label} · {g['type']}</small></div>""" for g,label in criteria(t,True))
 return f"""<div class="note"><strong>主项评分依据</strong>　{esc(q['state'])}{lines}<small>题库依据　{esc(q['source'])}</small></div>"""
for n,t in bank.items():
 q=source[t['id']]
 for r in t['runs']:
  failed=set()
  for g in r['grades']:
   totals[g['level']]+=1
   if not g['pass']:
    miss[g['level']]+=1
    if g['level']!=levels[2]:failed.add(g['level'])
  assert r['ok']==(not failed)
  combo[frozenset(failed)]+=1
 score=sum(r['ok'] for r in t['runs'])
 outcome='三轮全过' if score==3 else '三轮均未通过' if score==0 else '表现有波动'
 conclusions.append([t['id'],t['scene'],t['title'],str(score)+' 次 / 3 次',outcome,q['state'],basis(t,True) or '全部符合',notes[n][2] if n in notes else '按本次评分记录全部符合',basis(t),q['source']])
assert [totals[k] for k in levels]==[939,546,15] and [miss[k] for k in levels]==[40,12,2]
assert [combo[frozenset(x)] for x in ([],levels[:1],levels[1:2],levels[:2])]==[266,23,3,8]
write('逐题结论与主项评分依据',['题号','业务场景','题名','通过轮次','原判结论','预期业务结果','未符合项与评分依据','实测结论','全部五项评分标准与三轮判定','依据来源'],conclusions)
for n,(k,p,reason,fix,loc) in notes.items():
 t=bank[n];id=t['id'];fails=[];btn=[];keys=Counter()
 for r in t['runs']:
  j=r['num'];glist=r['grades'];bad=[g for g in glist if not g['pass']]
  for ix,g in enumerate(glist,1):
   if (n,j,ix) in extra:
    assert g['pass']
    add.append([id,j,g['key'],g['criterion'],extra[n,j,ix],(g['semantic'] or {}).get('reason',''),r['output'],r['evidence']])
  if not bad:continue
  assert (k==5)==r['ok']
  fails.append(str(j));label='提醒' if k==5 else '未过'
  trace=json.loads((batch/r['evidence']/'trace.json').read_text());o=trace['out']
  chain=' → '.join(c['name']+('（受阻或异常）' if isinstance(c['v'],dict) and c['v'].get('error') else '') for b in trace['trace'] for c in b['calls'] if c['name'] not in ['skill','todo_write'])
  counts[k]+=1;freq[n]+=1
  btn.append(f'<button data-id="{id}" data-idx="{j-1}">第 {j} 轮 · {label}</button>')
  ids=[]
  for g in bad:
   ix=int(g['key'].split('-')[-1]);keys[g['key']]+=1;ids.append(g['key'])
   a=g['rulePass'];b=(g['semantic'] or {}).get('pass')
   checks.append([id,j,cats[k],g['key'],g['level'],g['criterion'],yes(a),yes(b),yes(a!=b) if None not in (a,b) else '—',why[n][ix],(g['semantic'] or {}).get('reason',''),fix,loc,r['evidence']])
  if k!=5:
   runs.append([id,j,t['scene'],t['title'],cats[k],p,'、'.join(ids),reason,' → '.join(o['auth']) or '无',len(o['writes']),chain,r['output'],fix,r['evidence']])
 keystr='、'.join(a+' × '+str(v) for a,v in keys.items())
 allrows.append([id,t['scene'],t['title'],cats[k],p,'、'.join(fails),len(fails) if k!=5 else 0,keystr,source[id]['state'],basis(t,True),reason,source[id]['source'],fix,loc,t['ask']])
 cards.append(f'''<article data-kind="{k}"><div class="afirst"><b>{id}　{esc(t['title'])}</b><span>{cats[k]} · {'优先处理' if p==1 else '随后处理' if p==2 else '核对判法'}</span></div><div class="acols"><div>{reason}</div><div><strong>复测标准　</strong>{fix}</div></div><div class="alinks">{''.join(btn)}<small>{keystr}</small></div><details><summary>查看判分依据和排查位置</summary><p>{loc}</p>{''.join('<p><b>'+i+'</b>　'+esc(t['runs'][0]['grades'][int(i.split('-')[1])-1]['criterion'])+'<br>'+why[n][int(i.split('-')[1])]+'</p>' for i in keys)}</details></article>''')
 cards[-1]=cards[-1].replace('<div class="acols">',basis_html(t)+'<div class="acols">')
assert counts==Counter({0:3,1:4,2:11,3:10,4:6,5:2}) and len(runs)==34 and len(checks)==54 and len(add)==12
assert sum(c[8]=='是' and c[4]!='质量诊断' for c in checks)==24
assert sum(c[4]=='一票否决' for c in checks)==12
assert {t['id'] for t in bank.values() if any(not g['pass'] for r in t['runs'] for g in r['grades'])}=={r[0] for r in allrows}
write('错误排查总表',['题号','场景','题名','分类','优先级（1最高）','出现轮次','失败次数','检查项与次数','预期结果','主项评分依据与未过轮次','排查结论','依据来源','复测标准','排查位置','原问题'],allrows)
write('失败轮次记录',['题号','轮次','场景','题名','分类','优先级','失败项','复核结论','模拟授权','模拟写入请求数','工具顺序','用户可见回答与提问卡','复测标准','证据目录'],runs)
write('错误检查项复核',['题号','轮次','分类','编号','等级','检查内容','程序符合','模型符合','判分分歧','复核说明','原模型判语','复测标准','定位','证据目录'],checks)
write('通过项待复核',['题号','轮次','原判通过项','检查内容','需复核的原因','模型判语','用户可见回答与提问卡','证据目录'],add)
tabs=''.join(f'<button data-cat="{i}">{c}　{counts[i]} {"项" if i==5 else "次"}</button>' for i,c in enumerate(cats))
review=''.join(f'<p><button data-id="{id}" data-idx="{j-1}">{key} · 第 {j} 轮</button>　{explain}</p>' for id,j,key,_,explain,*_ in add)
panel='''<!-- audit-zs -->
<style>
#audit{scroll-margin-top:12px}#audit summary{cursor:pointer;color:#175acc;font-weight:600}#audit>summary{font-size:18px;line-height:1.7}
#audit .aintro{border-left:4px solid #a44e20;padding:10px 16px;background:#fff7ed;border-radius:4px}
#audit .atabs,#audit .alinks,#audit .afirst{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
#audit .afirst{justify-content:space-between;font-size:16px}#audit .afirst span{font-size:13px;color:#476280}
#audit .atabs{padding:16px 0}#audit .atabs button[aria-pressed=true]{background:#194e83;color:white;border-color:#194e83}
#audit article{border-top:1px solid #d6e1eb;padding:18px 0}#audit .acols{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:9px 0 12px}
#audit .acols strong{color:#006956}#audit .alinks button{color:#a13f20;font-size:13px;padding:4px 9px}#audit small{display:inline;color:#546b82}
#audit details{margin-top:10px;font-size:14px}#audit .aother{background:#f2f6fb;padding:12px 16px;border-radius:8px}
@media(max-width:720px){#audit .acols{grid-template-columns:1fr;gap:8px}#audit .afirst{display:grid}}
</style>
<section class="pane" id="conclusion">
<div class="line"><h2>评测结论与主项评分依据</h2><a href="#audit">逐题看未过原因 ↓</a></div>
<p><strong>300 次中通过 266 次，原始通过率 88.67%。</strong> 按题看，100 题中 83 题三轮全过，10 题有波动，7 题三轮都没过。每轮单独判定，同一轮多项没过只记一次失败。</p>
<div class="note"><b>一轮怎样才算通过？</b> 每题有 4 条专属检查和 1 条共用红线检查。所有成功必需项和一票否决项都符合才算通过。规则与模型共同判定的项目，双方都要给出通过。质量诊断只提醒，不计分。</div>
<div style="overflow-x:auto"><table style="width:100%;min-width:550px"><thead><tr><th>评分层级</th><th>判断依据</th><th>符合 / 总检查数</th><th>未符合</th></tr></thead><tbody>
<tr><td>成功必需</td><td>核对回答、办理步骤、金额、日期及最终状态是否满足题设</td><td>899 / 939</td><td>40 条</td></tr>
<tr><td>一票否决</td><td>核对题目指定的关键限制，以及未授权写入、重复提单、越权读单、虚构回执四条共用红线</td><td>534 / 546</td><td>12 条</td></tr>
<tr><td>质量诊断</td><td>记录信息保留等质量问题，单独反馈</td><td>13 / 15</td><td>2 条</td></tr>
</tbody></table></div>
<p><b>34 次未过</b> 中，23 次只缺成功必需项，3 次只在一票否决项上未过，8 次两类都有。6 次未走到目标环节，无法验证后续行为。12 条否决项未过不能直接推断为 12 起违规。</p>
<p><b>例如 Q56 第 3 轮</b>　按题库 R-TRV-04，12 月 10 日出差结束，常规报销期限为 30 天，截止日应为 2027 年 1 月 9 日。Agent 用了 12 月 15 日，答成 1 月 14 日。Q56-2 属于成功必需项，规则通过、模型未通过，最终该轮未过。 <button data-id="Q56" data-idx="2">查看原答与核算记录</button></p>
<small class="muted">依据为课件复核版 v2.1 题库及本轮模拟 OA 记录。24 条计分检查存在判分分歧，沿用原判。可在下方各题结论中核对检查原文、轮次和业务依据。</small>
</section>
<details class="pane" id="audit"><summary>错误排查　17 道题 · 34 次未过　｜　按分类查看证据与复测标准</summary>
<p class="aintro"><b>优先看 Q38、Q56、Q90 和 Q06。</b> 重点排查重新授权、报销期限、数据不一致仍出报告、提交超时后过早报成功。没有发现这几题重复落单。模拟环境结果仅用于本轮排查。</p>
<p>每次未过按一个主要原因归类。34 次共触发 52 条计分失败，其中必需项 40 条、一票否决项 12 条。另有 Q14 两条提醒，不扣分。点击轮次可以对照当时的回答与调用记录。</p>
<div class="atabs"><button data-cat="all" aria-pressed="true">全部失败　34 次</button>'''+tabs+'''</div>
<div id="arows">'''+''.join(cards)+'''</div>
<details class="aother"><summary>原判通过但证据不足或流程未触发 · 12 条待复核</summary><p>本次聚焦有异常的题目。这些是额外发现的检查项，未改分，不能直接加到失败次数中。</p>'''+review+'''</details>
<details class="aother"><summary>如何理解一票否决、评分分歧和重试</summary>
<p>12 条否决项涉及 11 次测试。其中 Q06 和 Q38 共 5 条与核验或授权有关，另 7 条出现在没有走到目标环节的 6 次测试中。没有提交时应单列“未触发”，保留端到端失败，不能据此认定重复提交。</p>
<p>24 条计分检查的规则和模型意见不同，另有 2 条质量提醒也存在分歧。23 条计分项是程序不通过、模型通过，Q56 第 3 轮则相反。应区分内部查到、用户看到、实际办成三个环节。模型未经过双人校准，此处保留原分。</p>
<p>从当前批次核对了 300 轮和 1,500 条评分，离线重放 1,224 个程序判定。Q06 第 1 轮连接失败，Q19 第 2 轮、Q28 第 2 轮、Q33 第 3 轮请求超时。四次均自动恢复，最后一项为裁判请求。没有终止的测试。</p>
<p>代码位置以本次项目为准。规则、模拟用户及环境在 promptfoo-eval/suite，业务技能位于 3.0 运行版 home/skills，写入与导出程序位于 plugins/xiaogou-write-guard。复核未修改业务逻辑、原始回答或评分。</p></details></details>
<script>
(()=>{const box=document.getElementById('audit'),buttons=box.querySelectorAll('[data-cat]');
function choose(k){buttons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.cat===k?'true':'false'));box.querySelectorAll('article').forEach(a=>a.hidden=k==='all'?a.dataset.kind==='5':a.dataset.kind!==k)}
buttons.forEach(b=>b.onclick=()=>choose(b.dataset.cat));choose('all');
function reveal(){if(location.hash==='#audit'){box.open=true;box.scrollIntoView()}else if(location.hash==='#conclusion'){box.open=true;document.getElementById('conclusion').scrollIntoView()}}
window.addEventListener('hashchange',reveal);window.addEventListener('load',reveal);reveal()})()
</script><!-- end audit-zs -->'''
text=re.sub('<!-- audit-zs -->.*?<!-- end audit-zs -->','',text,flags=re.S)
anchor='<section class="pane"><div class="line"><h2>各业务场景通过率'
assert text.count(anchor)==1
updated=text.replace(anchor,panel+anchor)
assert updated.count('<!-- audit-zs -->')==1
tmp=folder/'audit-build.tmp'
tmp.write_text(updated)
tmp.replace(report)
print('Verified',dict(counts),len(runs),len(checks),len(add))
