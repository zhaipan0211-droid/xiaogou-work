import json,sqlite3,sys,time
from collections import Counter
from pathlib import Path
p=Path(sys.argv[1])
db=sqlite3.connect('file:'+str(p)+'/store/promptfoo.db?mode=ro',uri=True)
lo,hi=(int(sys.argv[2]),int(sys.argv[3])) if len(sys.argv)>3 else (1,100)
for i,s,e,r in db.execute('select test_idx,success,error,response from eval_results where test_idx>=? and test_idx<? and not success order by test_idx',((lo-1)*3,hi*3)):
 d=json.loads(r) if r else {}
 g=d.get('metadata',{}).get('grades',[])
 if not g:print(i//3+1,i%3+1,str(e)[:110]);continue
 print('%s(%d)'%(g[0]['key'].split('-')[0],i%3+1),' '.join(x['key'][-1]+('!' if x['level']=='一票否决' else '')+('≠' if x['semantic'] and x['rulePass'] is not None and x['rulePass']!=x['semantic']['pass'] else '') for x in g if not x['pass']),str(e).split(' · ')[1][:30])
