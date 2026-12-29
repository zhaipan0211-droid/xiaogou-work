"""Build local Promptfoo comparison views from recorded results, never invoke providers."""
from pathlib import Path
from collections import Counter
from copy import deepcopy
import json,uuid,re,datetime,os,sqlite3
os.umask(0o077)
root=Path(__file__).resolve().parents[1]
dest=root/'.runs/xiaogou-horizontal-v22'
dest.mkdir(exist_ok=True)
def read(p):return json.loads(p.read_text())
folders=[root/'.runs'/n for n in ('batch-v22-Zu82uY','batch-v22-v31-6cHdK1')]
sources=[read(p/'result.json') for p in folders]
a,b=sources
assert a['config']['tests']==b['config']['tests'] and (folders[0]/'评测集.jsonl').read_bytes()==(folders[1]/'评测集.jsonl').read_bytes()
runs=[sorted(d['results']['results'],key=lambda r:r['testIdx']) for d in sources]
assert [len(x) for x in runs]==[300,300]
for i,(left,right) in enumerate(zip(*runs)):
    assert left['vars']==right['vars'] and left['testIdx']==right['testIdx']==i
    assert left['repeatIndex']==right['repeatIndex']==i%3
    assert left['metadata']['round']==right['metadata']['round']==1+i%3
    assert left['vars']==b['config']['tests'][i//3]['vars']
def metrics(seq):
    m=deepcopy(b['results']['prompts'][0]['metrics'])
    n=len(seq)
    m['score']=round(sum(r['score'] for r in seq),6)
    m['testPassCount']=sum(r['success'] for r in seq)
    m['testFailCount']=n-m['testPassCount']
    m['assertPassCount']=sum(c['pass'] for r in seq for c in r['gradingResult']['componentResults'])
    m['assertFailCount']=5*n-m['assertPassCount']
    m['totalLatencyMs']=sum(r['latencyMs'] for r in seq)
    m['tokenUsage']['numRequests']=n
    m['namedScores']={name:sum(r['namedScores'][name] for r in seq) for name in m['namedScores']}
    for k in ('namedScoreWeights','namedScoresCount'):m[k]={name:n for name in m[k]}
    return m
def evidence(r):
    t=read(root/r['metadata']['run']/'trace.json')
    assert t['id']==r['vars']['caseId']
    if t['mode']=='web':return t['ui']
    events=[]
    for i,s in enumerate(t['trace'],1):
        v={'步骤':i,'毫秒':s.get('at')}
        if s['text']:v['Agent 回复']=s['text']
        if s['calls']:v['工具调用']=[dict(工具=c['name'],参数=c['a'],返回=c['v']) for c in s['calls']]
        if s.get('follow'):v['模拟用户回复']=s['follow']
        events.append(v)
    return events
def status(r):return '通过' if r['success'] else '未过'
def build(rounds):
    code='r31' if rounds else 'v31'
    title='小狗 3.1 · 三轮横向对比 · 100 题' if rounds else '小狗 3.0 与 3.1 · 同题同轮横向对比 · 300 组'
    labels=['3.1 · 第 1 轮','3.1 · 第 2 轮','3.1 · 第 3 轮'] if rounds else ['小狗 3.0 · 基线','小狗 3.1 · 候选']
    cols=[runs[1][i::3] for i in range(3)] if rounds else runs
    d=deepcopy(b)
    d['evalId']='eval-'+code+'-2026-12-16T08:55:17'
    d['runtimeOptions']={'eventSource':'import','repeat':1}
    config=d['config']
    config['description']=title
    config['providers']=[{'id':'recorded:'+code+'-'+str(j),'label':s} for j,s in enumerate(labels)]
    config['outputPath']=[]
    config.pop('basePath',None)
    config['metadata']={'来源批次':[b['evalId']] if rounds else [a['evalId'],b['evalId']],'说明':'已有评测记录的对比视图，沿用原始判分。'}
    cfgtests=config['tests']=[]
    results=d['results']
    results.pop('repeatStability',None)
    prompts=results['prompts']=[]
    for j,col in enumerate(cols):
        pr=deepcopy(b['results']['prompts'][0])
        pr.update(provider=labels[j],metrics=metrics(col))
        prompts.append(pr)
    out=results['results']=[]
    for i,items in enumerate(zip(*cols)):
        q=i if rounds else i//3
        test=deepcopy(b['config']['tests'][q])
        old,new=[sum(r['success'] for r in seq[q*3:q*3+3]) for seq in runs]
        prefix=test['description'].split(' · ',1)
        if rounds:
            indicator=f'{new}/3 通过'
        else:
            state='均通过' if all(x['success'] for x in items) else '均未过' if not any(x['success'] for x in items) else '转为通过' if items[1]['success'] else '转为未过'
            indicator=f'第 {i%3+1} 轮 · {state} · {old}/3 → {new}/3'
        test['description']=' · '.join([prefix[0],indicator,prefix[1]])
        cfgtests.append(test)
        for j,row in enumerate(items):
            r=deepcopy(row)
            r['id']=str(uuid.uuid5(uuid.NAMESPACE_URL,d['evalId']+'/'+row['id']))
            r['testIdx']=i
            r['promptIdx']=j
            r['provider']=config['providers'][j]
            r['testCase']['description']=test['description']
            r.pop('repeatGroupId',None)
            r.pop('repeatIndex',None)
            source=b if rounds or j else a
            fields={'执行过程':evidence(row),'原始批次':source['evalId'],'原始轮次':row['repeatIndex']+1,'原始记录':row['id']}
            r['metadata']={**fields,**r['metadata']}
            assert r['response']==row['response'] and r['gradingResult']==row['gradingResult']
            out.append(r)
    stats=results['stats']
    stats['successes']=sum(x['success'] for x in out)
    stats['failures']=len(out)-stats['successes']
    stats['tokenUsage']['numRequests']=len(out)
    if not rounds:
        for k in ('durationMs','evaluationDurationMs'):stats.pop(k,None)
    assert len(set((r['testIdx'],r['promptIdx']) for r in out))==len(out)
    data=json.dumps(d,ensure_ascii=False,separators=(',',':')).replace(str(root),'.').replace(str(Path.home()),'~')
    assert not re.search(r'/Users/|Bearer [a-zA-Z0-9]{8}|sk-[A-Za-z0-9_-]{10,}|token=[a-zA-Z0-9_-]{10,}',data)
    (dest/(code+'.json')).write_text(data)
    print(d['evalId'],len(cfgtests),[(p['provider'],p['metrics']['testPassCount']) for p in prompts])
build(True)
build(False)
