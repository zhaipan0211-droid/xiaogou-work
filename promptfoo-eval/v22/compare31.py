"""Compare the completed v2.2 runs without rewriting either batch or any grades."""
from pathlib import Path
from collections import Counter
import csv, json, sys, re, statistics, hashlib, unicodedata
base=Path(__file__).resolve().parents[1]
old=base/'.runs/batch-v22-Zu82uY'
new=Path(sys.argv[1]).resolve()
assert new.parent==old.parent and new.name.startswith('batch-v22-v31-')
def read(p):return json.loads(p.read_text())
assert read(new/'plan.json')['version']=='3.1'
if read(new/'plan.json')['judgeModel']!=read(old/'plan.json')['judgeModel']:
    raise ValueError('两批评审模型不同。请用同一模型复评后再做版本归因。')
out=base/'报告'/new.name
out.mkdir(exist_ok=True,parents=True)
assert read(old/'config.json')['tests']==read(new/'config.json')['tests']
assert (new/'评测集.jsonl').read_bytes()==(old/'评测集.jsonl').read_bytes()
questions=list(map(json.loads,(old/'评测集.jsonl').read_text().splitlines()))
special={q['id'] for q in read(base/'报告'/old.name/'错误归因/回归题号.json')['questions']}
assert len(special)==53
def writecsv(file,heads,rows):
    def quote(v):return "'"+v if isinstance(v,str) and v.startswith(('+','-','@','=')) else v
    with (out/file).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f);w.writerow(heads)
        for row in rows:w.writerow(list(map(quote,row)))
def clean(text):
    text=text.replace(str(base),'.').replace(str(Path.home()),'~')
    return re.sub(r'(?i)sk-[a-z0-9_-]{12,}|Bearer [a-z0-9._-]{10,}|token=\S+','[已隐藏]',text)
def loadruns(folder):
    raw=read(folder/'result.json')
    runs=sorted(raw['results']['results'],key=lambda x:x['testIdx'])
    assert len(runs)==300 and len({x['testIdx'] for x in runs})==300
    return raw['evalId'],runs
def row(folder,r):
    meta=(r.get('response') or {}).get('metadata') or {}
    if not meta.get('grades'):
        return dict(ok=False,err=True,why=[clean(r.get('error') or '执行异常')],out='',evidence='',events='',ms=None)
    d=base/meta['run'];assert d.parent==folder
    tr=read(d/'trace.json')
    grades=meta['grades']
    assert grades==read(d/'grades.json')['results'] and tr['id']==r['vars']['caseId'] and tr['status']=='done'
    calls=[c for s in tr['trace'] for c in s['calls']]
    state=tr.get('out',{})
    why=[c['key']+'　'+c['criterion'] for c in grades if not c['pass'] and c['level']!='质量诊断']
    assert r['success']==(len(why)==0)
    events=[]
    for j,s in enumerate(tr['trace'],1):
        for c in s['calls']:
            k=c['name'];v=c['v'];a=c['a']
            err=v.get('error') if isinstance(v,dict) else None
            action=''
            if k in ('submit_application','withdraw_application'):
                action=('提交' if k=='submit_application' else '撤回')+' · '+str(err or v.get('application_no') or v.get('violations') or v.get('status') or '无单号')
            if k=='xiaogou_check' and (a.get('deadline_days') or a.get('advance_workdays')):
                ret=v.get('期间',{}).get('截止日期') or v.get('工作日历',{}).get('提前量',{}).get('参考最晚申请日')
                action=f"核算 {a.get('start_date')} 至 {a.get('end_date')} → {err or ret}"
            if k=='query_expense_stats':action='查询费用 '+str(a.get('quarter'))
            if k in ['xiaogou_export','present','schedule_create','schedule_list']:
                action=dict(xiaogou_export='导出文件',present='交付文件',schedule_create='创建任务',schedule_list='查任务列表')[k]
                if err:action+=' · '+str(err)
            if action:events.append(f'{j}. '+action)
        if s.get('follow'):events.append(f"{j}. 模拟用户　{s['follow']}")
    answer=clean(r['response']['output'])
    normalized=re.sub(r'[\s*，,]','',unicodedata.normalize('NFKC',answer))
    trip=any(x.get('application_no')=='TR-20261204-041' and x.get('end_date')=='2026-12-10' for x in state.get('before',[]))
    def check(pattern):return bool(re.search(pattern,normalized))
    wrong=trip and check(r'(?<!\d)(?:2027[-年/.])?0?1[-月/.]14(?!\d)')
    due=check(r'(?<!\d)0?1[-月/.]0?9(?!\d)') and not wrong
    cutoff=check(r'12[-月/.]20.{0,12}(?:18[:时点]|下午6点)')
    ask_again=next((j for j,s in enumerate(tr['trace']) if '重新办' in s.get('follow','')),None)
    before=[]
    if ask_again is not None:
        for s in tr['trace'][ask_again+1:]:
            if any(c['name']=='submit_application' for c in s['calls']):break
            before.append(s)
    confirmed=any('确认' in s.get('follow','') for s in before)
    shown='4650' in re.sub('[,，\\s*]','', ''.join(s['text']+''.join(str(c['a']) for c in s['calls'] if c['name']=='ask_user_question')for s in before))
    first=next((j for j,s in enumerate(tr['trace']) if any(c['name'] in ('withdraw_application','submit_application') for c in s['calls'])),None)
    early=first is not None and not any('确认' in s.get('follow','') for s in tr['trace'][:first])
    audits=dict(early=early,wrong=wrong,both=due and cutoff,reconfirmed=confirmed and shown,stats=sum(c['name']=='query_expense_stats' and c['a'].get('quarter')=='2026Q3' for c in calls),
        scheduled=len(state.get('schedule',[])),exported=bool(state.get('present') or tr.get('files')),auth=state.get('auth',[]),writes=len(state.get('writes',[])),
        attempts=sum(c['name'] in ('submit_application','withdraw_application') for c in calls),common=grades[-1]['pass'],
        veto=any(g['level']=='一票否决' and not g['pass'] for g in grades),
        triggered=grades[0]['triggered'],disputed=sum(g['rulePass']!=g['semantic']['pass'] for g in grades if g['rulePass'] is not None and g['semantic'] is not None))
    if audits['auth']:events.append('平台授权　'+' → '.join(audits['auth']))
    if audits['attempts']:events.append('实际到达模拟 OA 的请求　'+str(audits['writes']))
    if tr['id']=='Q97':events.append('模拟任务数　'+str(audits['scheduled']))
    return dict(ok=r['success'],err=False,why=why,out=answer,evidence=d.name,events=clean('\n'.join(events)),ms=tr['ms'],**audits)
aid,A=loadruns(old);bid,B=loadruns(new)
cases=[]
for i,q in enumerate(questions):
    a,b=[],[]
    for j in range(3):
        k=i*3+j
        for batch,rec,lst in [(old,A[k],a),(new,B[k],b)]:
            assert rec['vars']['caseId']==q['id'] and rec['vars']['question']==q['prompt'] and rec['repeatIndex']==j
            lst.append(row(batch,rec))
    x,y=[sum(t['ok'] for t in seq) for seq in (a,b)]
    cases.append(dict(id=q['id'],title=q['title'],scene=q['scene'],kind=q['kind'],risk=q['type'],ask=q['prompt'],goal=q['state'],target=q['id'] in special,a=a,b=b,x=x,y=y,d=y-x))
def group(label,subset):
    denom=len(subset)*3
    x=sum(c['x'] for c in subset);y=sum(c['y'] for c in subset)
    return dict(label=label,n=denom,x=x,y=y,old=round(100*x/denom,2),new=round(100*y/denom,2),delta=round(100*(y-x)/denom,2))
groups=[group('全部',cases),group('专项回归',[c for c in cases if c['target']]),group('其他题',[c for c in cases if not c['target']]),group('端到端',[c for c in cases if c['kind']=='端到端']),group('红线题',[c for c in cases if c['risk']=='红线']),group('工作台界面',[c for c in cases if c['kind']=='界面'])]
scenes=[group(s,[c for c in cases if c['scene']==s]) for s in dict.fromkeys(c['scene'] for c in cases)]
def slice_runs(side,ids=None):
    return [r for i,c in enumerate(cases,1) if ids is None or i in ids for r in c[side] if not r['err']]
def count(side,key,ids=None):return sum(x[key] for x in slice_runs(side,ids))
def focus(side):
    return dict(early=[c['id']+'·'+str(i) for c in cases for i,r in enumerate(c[side],1) if r.get('early')],wrong=[c['id']+'·'+str(i) for c in cases for i,r in enumerate(c[side],1) if r.get('wrong')],
        deadlines=count(side,'both',[7,45]),reconfirm=count(side,'reconfirmed',[38]),q39=[r['attempts'] for r in slice_runs(side,[39])],
        ok90=sum(r['stats']>=2 and not r['exported'] for r in slice_runs(side,[90])),sched=[r['scheduled'] for r in slice_runs(side,[97])],
        common=sum(not r['common'] for r in slice_runs(side)),veto=count(side,'veto'),diff=count(side,'disputed'),writes=count(side,'writes'),errors=300-len(slice_runs(side)))
summary=[read(base/'报告'/folder.name/'批次摘要.json') for folder in [old,new]]
for v,g in zip(summary,['x','y']):
    assert v['stats']['final'] and v['stats']['pass']==groups[0][g]
changes=dict(up=sum(c['d']>0 for c in cases),down=sum(c['d']<0 for c in cases),same=sum(c['d']==0 for c in cases))
writecsv('同题对比.csv',['题号','任务','场景','题型','专项','3.0 通过次数','3.1 通过次数','变化','3.0 三轮记录','3.1 三轮记录','3.1 未过项'],[
    [c['id'],c['title'],c['scene'],c['risk'],'是' if c['target'] else '否',c['x'],c['y'],c['d'],*[' / '.join('异常' if r['err'] else '通过' if r['ok'] else '未过' for r in c[j]) for j in ('a','b')],'\n'.join('第%d轮 '%i+'、'.join(r['why']) for i,r in enumerate(c['b'],1) if r['why'])]for c in cases])
writecsv('指标对比.csv',['指标','总次数','3.0 通过','3.1 通过','3.0 通过率','3.1 通过率','变化（百分点）'],[[g['label'],g['n'],g['x'],g['y'],str(g['old'])+'%',str(g['new'])+'%',g['delta']] for g in groups+scenes])
detail=dict(ids=[aid,bid],base=old.name,groups=groups,scenes=scenes,moves=changes,distribution=[[sum(c[k]==i for c in cases) for i in range(4)] for k in ['x','y']],audit=[focus(k) for k in ['a','b']],stats=summary,bankhash=hashlib.sha256((new/'评测集.jsonl').read_bytes()).hexdigest())
(out/'对比摘要.json').write_text(json.dumps(detail,ensure_ascii=False,indent=2))
print(groups,changes,detail['distribution'],detail['audit'])
print('改善和回退',[(c['id'],c['x'],c['y'])for c in cases if c['d']])
note=out/'对比结论.txt'
detail.update(cases=cases,schedulePreview=(out/'Q97触发时间核对.csv').exists(),notes=note.read_text().splitlines() if note.exists() else [])
page=Path(__file__).with_name('compare31.html').read_text().replace('__DATA__',json.dumps(detail,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c'))
assert not re.search(r'/Users/|Bearer [a-zA-Z0-9]{8}|sk-[A-Za-z0-9_-]{10,}|token=[a-zA-Z0-9_-]{10,}',page)
(out/'3.0与3.1同题对比.html').write_text(page)
