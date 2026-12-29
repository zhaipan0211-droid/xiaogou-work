import os,collections,json,sys,time
from pathlib import Path
root=Path(sys.argv[1])
def read(p):return json.loads(p.read_text())
ds=sorted(root.glob('Q*-*'))
t=[read(d/'trace.json') for d in ds if (d/'trace.json').exists()]
g=[read(d/'grades.json') for d in ds if (d/'grades.json').exists()]
err=[(d.name,read(d/'error.json')) for d in ds if (d/'error.json').exists()]
busy=[d.name.split('-')[0] for d in ds if not (d/'grades.json').exists() and not (d/'error.json').exists()]
print(time.strftime('%H:%M:%S'),len(ds),'started',len(t),'ran',len(g),'graded',sum(i['pass'] for i in g),'pass',len(err),'errors',busy[:18])
if err: print(collections.Counter(i['msg'][:70] for _,i in err).most_common(5))
if t: print('last',[(x['id'],x['ms'],len(x['trace'])) for x in t[-4:]])
if (root/'retry.jsonl').exists():print('retries',len((root/'retry.jsonl').read_text().splitlines()))
