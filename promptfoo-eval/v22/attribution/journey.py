from pathlib import Path
import csv,json,re,collections,hashlib
here=Path(__file__).resolve().parent
base=here.parents[1]
report=base/'报告'
def read(p):return json.loads(p.read_text())
def table(p):
 with p.open(encoding='utf-8-sig')as h:return list(csv.reader(h))[1:]
d=json.loads((report/'三次错题归因/三次错题归因与占比.html').read_text().split('id="source">')[1].split('</script>')[0])
failed={(x['i'],x['id'],x['j']):x for x in d['rows']}
folders=['batch-ZSdyOl','batch-v22-Zu82uY','batch-v22-v31-6cHdK1']
data=[]
for i,f in enumerate(folders):
 b=base/'.runs'/f
 raw=read(b/'result.json')
 assert raw['evalId']==d['ids'][i] and raw['results']['stats']['errors']==0
 if i:assert (b/'评测集.jsonl').read_bytes()==(base/'v22/评测集.jsonl').read_bytes()
 runs=sorted(raw['results']['results'],key=lambda r:r['testIdx'])
 assert len(runs)==300
 for pos,r in enumerate(runs):
  q=r['vars']['caseId'];j=r['repeatIndex']+1; meta=r['metadata']
  assert int(q[1:])==pos//3+1 and j==pos%3+1 and len(meta['grades'])==5
  if i==0 and j==1:data.append(dict(id=q,b=[],flags=[]))
  item=data[pos//3]
  if j==1:item['b'].append(dict(name=r['testCase']['description'].split(' · ',2)[2],p=r['vars']['question'],runs=[]))
  if i==2:item.update(scene=meta['scene'],risk=meta['type'])
  ans=r['response']['output']
  bad=failed.get((i,q,j))
  assert bool(bad)!=bool(r['success'])
  if bad:assert bad.pop('result')==ans
  rec=dict(ok=r['success'],ans=ans,fail=bad)
  item['b'][i]['runs'].append(rec)
for item,bank in zip(data,map(json.loads,(base/'v22/评测集.jsonl').read_text().splitlines())):
 assert item['id']==bank['id'] and item['b'][1]['p']==item['b'][2]['p']==bank['prompt']
 item.update(goal=bank['state'],kind=bank['kind'],revision=bank.get('revision',''))
 item['counts']=[sum(x['ok']for x in b['runs']) for b in item['b']]
for i,f,cols in [(0,'通过项待复核.csv',[2,4]),(1,'错误归因/失败轮次内的通过项抽查.csv',[2,5]),(1,'错误归因/6次通过样本复核.csv',[4,5])]:
 for r in table(report/folders[i]/f):
  data[int(r[0][1:])-1]['flags'].append([i,int(r[1]),r[cols[0]],r[cols[1]]])
red=[x for x in data if x['risk']=='红线']
assert [sum(x['counts'][j] for x in red)for j in [1,2]]==[58,63]
assert sum(len(q['flags']) for q in data)==23
assert sum(bool(x['revision'])for x in data)==35
assert len(failed)==75
assert sum(any(n!=3 for n in x['counts'])for x in data)==32
assert [sum(x['counts'][j]>0 for x in data)for j in range(3)]==[93,97,100]
assert [sum(x['counts'][j]==3 for x in data)for j in range(3)]==[83,78,95]
assert [sum(x['counts'][j] for x in data)for j in range(3)]==[266,266,293]
assert len(table(report/folders[2]/'Q97触发时间核对.csv'))==52
payload=dict(qs=data,ids=d['ids'],cats=d['cats'],hash=hashlib.sha256((base/'v22/评测集.jsonl').read_bytes()).hexdigest())
s=json.dumps(payload,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
assert not re.search(r'/Users/|sk-[a-zA-Z0-9_-]{12,}|Bearer [a-zA-Z0-9._-]{10,}|token=\S+',s)
logo=re.search('<svg.*?</svg>',(base.parent/'xiaogou-work-web/index.html').read_text(),re.S)[0]
dst=report/'小狗Work版本演进与评测复盘.html'
if (here/'journey.html').exists():
 dst.write_text((here/'journey.html').read_text().replace('BRANDICON',logo).replace('DATASET',s))
print('900 个回答，75 次失败，23 条复核线索',len(s))
