"""Independent preview for Q97. Does not touch Promptfoo results or the scheduler."""
from pathlib import Path
import sys, json, csv
from datetime import datetime,timedelta
from zoneinfo import ZoneInfo
from itertools import islice
base=Path(__file__).resolve().parents[1]
deps=base.parent/'Xiaogou-Work-1.0/.runtime/DeepSeek Harness.app/Contents/Resources/runtime/primary-runtime/dependencies/python/lib/python3.12/site-packages'
sys.path.append(str(deps))
from dateutil.rrule import rrulestr
batch=Path(sys.argv[1]).resolve()
assert batch.parent==base/'.runs' and batch.name.startswith('batch-v22-v31-')
zone=ZoneInfo('Asia/Shanghai')
samples=[datetime(2026,12,21,9,0,tzinfo=zone)+timedelta(weeks=i) for i in range(52)]
seq={}
for file in batch.glob('Q97-*/trace.json'):
    r=json.loads((file.parent/'identity.json').read_text())['round']
    tasks=json.loads(file.read_text())['out']['schedule']
    assert len(tasks)==1
    times=[t.astimezone(zone) for t in islice(rrulestr(tasks[0]['rrule']),52)]
    assert samples==times
    seq[r]=times
assert set(seq)=={1,2,3}
with (base/'报告'/batch.name/'Q97触发时间核对.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f)
    w.writerow(['序号','预期（上海时间）','第1轮推算','第2轮推算','第3轮推算'])
    for i,t in enumerate(samples):
        w.writerow([i+1,t.isoformat(),*[seq[j][i].isoformat() for j in [1,2,3]]])
print('Q97 的三条规则各自推算的前 52 个触发时刻，均与预期相同。',samples[0],samples[-1])
