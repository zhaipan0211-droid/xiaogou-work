"""Produce a standalone Chinese report for one explicit batch. Read only this run."""
import json,sqlite3,sys,html,collections,csv,re,os,hashlib,datetime
from pathlib import Path
from findings import observed
here=Path(__file__).resolve().parent
batch=(here/sys.argv[1]).resolve()
assert batch.parent==here/'.runs' and batch.name.startswith('batch-')
def load(p):return json.loads(p.read_text())
config=load(batch/'config.json')
fulltrace=(batch/'plan.json').exists() and load(batch/'plan.json').get('version')=='3.1'
v22='v2.2' in config['description'].lower()
if v22:
 from v22.baseline import observed, enrich
outdir=here/'报告'/batch.name
outdir.mkdir(parents=True,exist_ok=True)
dbpath=batch/'store/promptfoo.db'
closed=(batch/'exit.json').exists() and not (batch/'store/promptfoo.db-wal').exists()
db=sqlite3.connect(dbpath.as_uri()+'?mode=ro'+('&immutable=1' if closed else ''),uri=True)
if (batch/'result.json').exists():
 eid=load(batch/'result.json')['evalId']
 assert db.execute('select 1 from evals where id=?',(eid,)).fetchone()
else:
 eid,=db.execute('select id from evals').fetchone()
testcases=config['tests']
assert len(testcases)==100
data={t['vars']['caseId']:dict(id=t['vars']['caseId'],scene=t['metadata']['scene'],title=t['description'].split(' · ',2)[2],branch=t['metadata']['branch'],ask=t['vars']['question'],mode=t['metadata']['mode'],runs=[None]*3,checks=[a['config'] for a in t['assert']]) for t in testcases}
def clean(s):
 return str(s).replace(str(here),'.').replace(str(Path.home()),'~')
def fmt(x):
 return clean(json.dumps(x,ensure_ascii=False,indent=2))
def unpack(s):
 return json.loads(s) if s else {}
counts=collections.Counter()
scores=collections.Counter()
seen=set()
judges=set()
for i,success,resp,error,latency,gr,tc in db.execute('select test_idx,success,response,error,latency_ms,grading_result,test_case from eval_results where eval_id=? order by test_idx',(eid,)):
 assert i not in seen
 seen.add(i)
 case=unpack(tc)['vars']['caseId']
 assert case==testcases[i//3]['vars']['caseId']
 r=unpack(resp)
 meta=r.get('metadata',{})
 if meta.get('judgeModel'): judges.add(meta['judgeModel'])
 grades=meta.get('grades',[])
 rec=dict(num=i%3+1,ok=bool(success),error='',ms=latency,grades=grades,output=clean(r.get('output','')),events=[],files=[],actions=[])
 if not grades:
  rec['error']=clean(error or '运行未完成')
  rec['ok']=None
  counts['err']+=1
 else:
  assert len(grades)==5 and case==meta['caseId']
  root=(here/meta['run']).resolve()
  assert root.parent==batch and root not in seen
  seen.add(root)
  trace=load(root/'trace.json')
  saved=load(root/'grades.json')
  assert saved['pass']==bool(success) and saved['results']==grades
  assert len(unpack(gr)['componentResults'])==5
  assert all(a['key']==g['key'] for a,g in zip(data[case]['checks'],grades))
  assert rec['ok']==all(g['pass'] or g['level']=='质量诊断' for g in grades)
  rec.update(evidence=root.name,ms=trace['ms'],observed=observed(trace,grades))
  rec['events']=[{'at':s.get('at',0),'t':s.get('text',''),'follow':s.get('follow',''),'calls':[{'tool':c['name'],'arg':clean(json.dumps(c['a'],ensure_ascii=False)), 'err':clean(c['v']['error']) if isinstance(c['v'],dict) and 'error' in c['v'] else '', 'ret':clean(json.dumps(c['v'],ensure_ascii=False))[:None if fulltrace else 1100]} for c in s['calls']]} for s in trace['trace']]
  if trace.get('ui'):
   rec['output']=fmt(trace['ui'])
  state=trace.get('out',{})
  for k,lab in [('auth','模拟平台授权'),('writes','模拟 OA 请求'),('schedule','定时任务')]:
   if state.get(k):rec['actions'].append(lab+'　'+fmt(state.get(k)))
  rec['files']=[f['name'] for f in trace.get('files',[])]
  for g in grades:
   if not g['pass']:
    if g['level']=='质量诊断': counts['diag']+=1
    else:
     scores[g['key']]+=1
     if g['level']=='一票否决':counts['veto']+=1
     if g['rulePass'] is not None and g['semantic'] and g['semantic']['pass']!=g['rulePass']:counts['disagree']+=1
  counts['pass' if success else 'fail']+=1
 data[case]['runs'][i%3]=rec
counts['done']=sum(counts[k] for k in ('pass','fail','err'))
if (batch/'result.json').exists():
 raw=load(batch/'result.json')
 assert raw['evalId']==eid and len(raw['results']['results'])==counts['done']==300
 for r in raw['results']['results']:
  i=r['testIdx']
  assert r['repeatIndex']==i%3
  assert bool(r['success'])==bool(data[r['vars']['caseId']]['runs'][i%3]['ok'])
 counts['final']=True
result=dict(eid=eid,stats=counts,cases=list(data.values()),batch=batch.name,port=15536)
def passed(t):return sum(1 for x in t['runs'] if x and x['ok'])
def label(x):return '未完成' if not x else '运行异常' if x['error'] else '通过' if x['ok'] else '未通过'
def issues(x):
 if not x:return []
 return [g for g in x['grades'] if not g['pass'] and g['level']!='质量诊断']
def safe(v):
 return "'"+v if isinstance(v,str) and v.startswith(('=','+','-','@')) else v
def makecsv(name,headers,rows):
 with (outdir/name).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(headers)
  for row in rows:w.writerow([safe(v) for v in row])
makecsv('逐题汇总.csv',['题号','业务场景','分支','题目','用户输入','第1轮','第2轮','第3轮','通过次数','未过检查项（按轮）','未通过轮次的实际操作'],
 ([t['id'],t['scene'],t['branch'],t['title'],t['ask'],*[label(x) for x in t['runs']],passed(t),'\n'.join('第%d轮 '%x['num']+('运行异常 '+x['error'] if x['error'] else '、'.join(c['key']+' '+c['criterion'] for c in issues(x))) for x in t['runs'] if x and not x['ok']),'\n'.join('第%d轮 '%x['num']+x.get('observed','') for x in t['runs'] if x and not x['ok'])] for t in data.values()))
def judge(val):return '—' if val is None else '是' if val else '否'
makecsv('检查项明细.csv',['题号','场景','标题','轮次','本轮结果','检查编号','级别','检查标准','判法','程序符合','模型符合','检查符合','检查依据','模型说明','证据目录'],
 ([t['id'],t['scene'],t['title'],x['num'],label(x),g['key'],g['level'],g['criterion'],g['type'],judge(g['rulePass']),judge((g['semantic'] or {}).get('pass')),judge(g['pass']),g['evidence'],(g['semantic'] or {}).get('reason',''),x['evidence']] for t in data.values() for x in t['runs'] if x for g in x['grades']))
if not judges and (batch/'plan.json').exists():
 planned=load(batch/'plan.json').get('judgeModel')
 if planned: judges.add(planned)
result['judgeModels']=sorted(judges)
labels={'deepseek-v4-pro':'DeepSeek V4 Pro','gpt-5.6-terra':'GPT-5.6 Terra（medium）'}
judge_label='、'.join(labels.get(m,html.escape(m)) for m in sorted(judges)) or '未记录的评审模型'
template=(here/'report.template.html').read_text().replace('__JUDGE_LABEL__',judge_label)
if v22:
 template=enrich(template,result,batch,outdir,makecsv)
htmlout=template.replace('REPORT_DATA',json.dumps(result,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c'))
(outdir/'云帆三轮评测.html').write_text(htmlout)
print(eid,dict(counts))
print('通过次数分布',collections.Counter(passed(t) for t in data.values() if all(t['runs'])))
print('高频未过项',scores.most_common(10))
