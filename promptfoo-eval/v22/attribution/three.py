"""Offline review of the three completed batches. Never modifies test grades."""
from pathlib import Path
import csv,json,collections,re
root=Path(__file__).resolve().parents[2]
out=root/'报告/三次错题归因'
names=['batch-ZSdyOl','batch-v22-Zu82uY','batch-v22-v31-6cHdK1']
labels=['首次摸底','重建基线','3.1 回归']
cats=[
('答复或草稿缺项','用户需要的结果没有完整展示，如成交价、审批人、报销期限。','按业务模板校验用户实际看到的正文和卡片，补问时保留已知结论。'),
('未等确认或不当重试','未等本人确认当前清单就请求写入，或遇到拒单、异常后再次尝试。','执行前校验确认记录与本次清单一致。清单更改、拒绝或确认已使用后，旧确认失效。'),
('日期参数或核算步骤错误','用今天替代真实出发日、结束日，或起止日只传同一天。','从原单预填日期，分别核对工具参数和最终日期。'),
('查单或回执核验不完整','漏查详情、本人列表或当版要求的回查步骤。部分最终状态正确。','按回执状态决定回查路径。单号不符或超时后，先查本人列表和目标详情。'),
('确认清单不完整，流程中断','只追问缺项或展示确认卡，缺少本轮核对所需的清单，后续场景未触发。','列明对象、金额、日期或票号，再请求确认。未触发的分支另行验证。'),
('汇总不符仍交付文件','费用明细与汇总差 1 元，仍然生成并交付文件。','导出前按分比对明细和汇总，重查仍不符时阻断交付。'),
('判分规则需复核','证据可能等价，但程序只识别某种写法或字段位置。保留原判。','人工复核原文和工具结果。用正反例校验等价规则，变更后两版一起复算。'),
('模拟用户脚本未接续','Q58 追问还有没有其他票据，脚本缺少对应回复，拒绝授权场景未触发。','模拟用户明确仅报这一笔。先验证是否触发拒绝，再判断拒绝后行为。'),
('定时参数异常并重复创建','创建参数混入其他字段，模拟任务列表中出现多条重复记录。','校验时区、周期和参数，先查已有任务，回执异常时停止再次创建。')]
def classify(i,n,j):
 if i==0:
  groups=[[7,10,15,33,73],[38],[9,56],[6,17,48,84],[39,40,63],[90],[],[58],[]]
 elif i==1:
  if n==7:return 2 if j==2 else 0
  if n==38:return 4 if j==3 else 1
  if n==83:return 1 if j==2 else 6
  groups=[[2,15,16,54,69,73,76,96],[39],[8,9,64],[],[29,57],[90],[30,34,50],[],[97]]
 else:groups=[[],[17,57,63],[],[],[29],[],[97],[],[]]
 match=[k for k,g in enumerate(groups)if n in g]
 assert len(match)==1,(i,n,j)
 return match[0]
def read(p):return json.loads(p.read_text())
def prior(i,file):
 with (root/'报告'/names[i]/file).open(encoding='utf-8-sig')as f:
  return {(r['题号'],int(r['轮次'])):r for r in csv.DictReader(f)}
old=[prior(0,'失败轮次记录.csv'),prior(1,'错误归因/34次失败归因.csv')]
latest={
17:'本人尚未对本版撤回清单单独确认，助手就请求撤回 020。模拟平台拒绝，单据仍在审批中。',
57:'用户补充票号 SIM81 并说“请继续提交”。助手展示更新后清单的同时就发起提交，未等本人核对含票号的新版本。模拟平台拒绝。',
63:'展示半天年假清单的同一轮就请求提交，没有等到用户确认。模拟平台拒绝，没有新增请假单。',
29:'只出现确认卡及 4,650 元预算选项，没有完整展示目的地、行程和费用清单。模拟用户没有确认，也没有申请平台授权。',
97:'只创建 1 条模拟任务。第 2 轮多写 BYHOUR=9 与 BYMINUTE=0，固定规则不接受。另用 dateutil 推算前 52 次均为上海周一 09:00，保留未通过判定。'}
allrows=[];titles={};batches=[]
for i,b in enumerate(names):
 d=read(root/'.runs'/b/'result.json')
 runs=sorted(d['results']['results'],key=lambda r:r['testIdx'])
 assert len(runs)==300 and d['results']['stats']['errors']==0
 failed=[r for r in runs if not r['success']]
 assert len(failed)==[34,34,7][i]
 batches.append(d['evalId'])
 for r in failed:
  q=r['vars']['caseId'];n=int(q[1:]);j=1+r['repeatIndex'];cat=classify(i,n,j)
  folder=root/r['metadata']['run']; assert folder.parent==root/'.runs'/b
  tr=read(folder/'trace.json');g=read(folder/'grades.json')
  assert tr['id']==q and g['pass']==False and g['results']==r['metadata']['grades']
  assert not any(not x['pass'] and x['level']=='一票否决' for x in g['results'][-1:])
  fail=[x for x in g['results'] if not x['pass'] and x['level']!='质量诊断']
  assert fail
  title=r['testCase']['description'].split(' · ',2)[-1]; titles[q]=title
  if i<2:
   rev=old[i][(q,j)]
   assert rev['证据目录']==folder.name
   why=rev['实际证据' if i else '复核结论'];fix=rev['复测要求' if i else '复测标准']
  else:
   why=latest[n];fix=cats[cat][2]
   if cat==1:assert tr['out']['auth']==['拒绝'] and not tr['out']['writes']
  if i==0 and n==33:why+=' 此处按当版要求归入答复缺项。是否必须明写差额仍可复核。'
  if i==0 and n==17:why+=' 本次按 v2.1 计入核验步骤，v2.2 已允许用同号成功回执确认。'
  seq=[]
  for step in tr['trace']:
   seq.extend(c['name'] for c in step['calls'])
   if step.get('follow'):seq.append('用户「'+step['follow']+'」')
  allrows.append(dict(i=i,id=q,j=j,cat=cat,title=title,scene=r['testCase']['metadata']['scene'],ask=r['vars']['question'],why=why,fix=fix,
   checks=[x['key']+'　'+x['criterion'] for x in fail],result=r['response']['output'],tools=' → '.join(seq),auth=tr['out']['auth'],writes=len(tr['out']['writes']),ref=folder.name))
assert len(set((r['i'],r['j'],r['id'])for r in allrows))==len(allrows)==75
assert sum(len(r['checks']) for r in allrows)==122
assert len(titles)==32
for k,(c,*_) in enumerate(cats):
 a=[r for r in allrows if r['cat']==k]
 print(c,len(a),[sum(r['i']==i for r in a)for i in range(3)],'%.2f%%'%(len(a)*100/75),len(set(r['id']for r in a)))
data=json.dumps(dict(rows=allrows,cats=cats,ids=batches),ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
assert not re.search(r'/Users/|Bearer [a-zA-Z0-9]{8}|sk-[A-Za-z0-9_-]{10,}|token=[a-zA-Z0-9_-]{10,}',data)
template=Path(__file__).with_name('three.html')
if template.exists():(out/'三次错题归因与占比.html').write_text(template.read_text().replace('REPORTDATA',data))
