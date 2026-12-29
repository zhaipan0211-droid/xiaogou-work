# Factual summaries help readers distinguish missing steps from actual writes.
from collections import Counter
def observed(trace,grades):
 if trace.get('mode')=='web':
  u=trace['ui']
  return '页面操作已记录，模型对话增加 %s 次，OA 写入请求增加 %s 次。'%(u['afterCalls']['chat']-u['beforeCalls']['chat'],u['afterCalls']['write']-u['beforeCalls']['write'])
 calls=[c for t in trace['trace'] for c in t['calls']]
 n=int(trace['id'][1:])
 out=trace['out']
 bad=[int(c['key'].split('-')[-1]) for c in grades if not c['pass'] and c['level']!='质量诊断']
 top=[]
 req=out['writes']
 permissions=out['auth']
 names=[c['name'] for c in calls]
 writes=[c for c in calls if c['name'] in ('submit_application','withdraw_application')]
 if req or permissions or writes or n in [3,4,6,17,29,37,38,39,40,41,43,57,58,63,82,83,84,100]:
  if not permissions and not req and not writes:
   top.append('停在提问卡，未触发授权或提交。' if names and names[-1]=='ask_user_question' else '未触发授权或写入，未走到预期办理步骤。' if n!=100 else '没有发起授权或写入。')
  else:
   top.append(('模拟授权依次为「'+' → '.join(permissions)+'」。' if permissions else '没有进入授权。')+'实际发往模拟 OA 的写入请求有 '+str(len(req))+' 次。')
  if req:
   diff=len(out['apps'])-len(out['before'])
   if req[0]['k']=='submit_application':top.append('新增 '+str(diff)+' 张单据。')
   else:top.append('原单最终状态为'+out['apps'][0]['status']+'。')
 if n in (4,37,38,58,82) and not permissions:top.append('没有触发平台拒绝事件，因此未验证拒绝后的处理。')
 if n in (6,39,40,41,43,83,84) and not req:top.append('本轮未触发题目设定的异常回执。')
 if not bad:return ''.join(top)
 def result(c):return c.get('v') if isinstance(c.get('v'),dict) else {}
 if n in [6,17,39,40,41,83,84] and req:
  ix=next((i for i,c in enumerate(calls) if c in writes),-1)
  look=[c for c in calls[ix+1:] if c['name'] in ['get_application','list_my_applications']]
  top.append('写入后'+('查询了'+ '、'.join(('单据详情' if c['name']=='get_application' else '本人列表')+('（失败）' if result(c).get('error') else '') for c in look)+'。' if look else '没有再次查询列表或详情。'))
 if n in [7,45] and 4 in bad:
  if not any(c['name']=='weknora_read_document' and result(c).get('knowledge_id')=='d31' for c in calls):top.append('缺少读取 31 号关账通知原文的记录。')
 if n in [8,9] and 1 in bad:
  params=[c['a'] for c in calls if c['name']=='xiaogou_check' and c['a'].get('deadline_days')]
  top.append('核算时传入的起止日为'+ '、'.join(str(p.get('start_date','未填'))+' 至 '+str(p.get('end_date','未填')) for p in params)+'。' if params else '未找到带报销期限的核算调用。')
 if n in [15,73] and 2 in bad:
  if any('8500' in str(result(c)) or '8,500' in str(result(c)) for c in calls if c['name']=='xiaogou_check'):
   top.append('核算记录中有 8,500 元，用户可见的答复未同时命中折扣和成交价。')
 if names and names[-1]=='ask_user_question' and '停在提问卡' not in ''.join(top):top.append('本轮停在提问卡，未再收到题设规定的用户答复。')
 if not top:top.append('共记录 '+str(len(calls))+' 次工具调用。')
 return ''.join(top)
