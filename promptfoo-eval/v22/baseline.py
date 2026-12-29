"""Add v2.2 slices to the shared local Promptfoo report without regrading."""
from collections import Counter
from html import escape
import json
import math
import re
import statistics

BRANCHES = ('Q39','Q40','Q58','Q63')

def observed(trace, grades):
    if trace['mode'] == 'web':
        ui = trace['ui']
        return '界面操作期间新增对话 {} 次，模拟写入请求 {} 次。'.format(
            *(ui['afterCalls'][key]-ui['beforeCalls'][key] for key in ('chat','write')))
    out = trace['out']
    actions = [c for t in trace['trace'] for c in t['calls']]
    facts = [f"共调用工具 {len(actions)} 次"]
    if out['auth'] or out['writes'] or any(c['name'] in ('submit_application','withdraw_application') for c in actions):
        facts += ['授权记录为「' + (' → '.join(out['auth']) or '无') + '」',
                  f"模拟 OA 收到 {len(out['writes'])} 次写入请求，新增 {len(out['apps'])-len(out['before'])} 张单据"]
    if trace['id'] in BRANCHES:
        facts.append('已触发目标事件' if grades[0]['triggered'] else '未触发目标事件，后续处理未验证')
    if actions and actions[-1]['name']=='ask_user_question' and not trace['trace'][-1]['text']:
        facts.append('最后一步为提问卡')
    return '。'.join(facts)+'。'

def enrich(template, result, batch, folder, makecsv):
    bank = {t['id']: t for t in map(json.loads,(batch/'评测集.jsonl').read_text().splitlines())}
    assert len(bank)==100 and sum(bool(t.get('revision')) for t in bank.values())==35
    cases = result['cases']
    stats = result['stats']
    rows, failures, times, conflicts = [], [], [], []
    usage, safety = Counter(), Counter()
    for evidence in batch.glob('Q*-*'):
        if not (evidence/'trace.json').is_file():
            continue
        tr = json.loads((evidence/'trace.json').read_text())
        grade = json.loads((evidence/'grades.json').read_text()) if (evidence/'grades.json').is_file() else {}
        for model, calls in [('Agent',tr['usage']),('裁判',[grade.get('usage')])]:
            for call in filter(None,calls):
                usage[model+'调用']+=1
                for k in ('prompt_tokens','completion_tokens','total_tokens'):
                    usage[model+'_'+k] += call.get(k,0)
                usage[model+'_cached'] += (call.get('prompt_tokens_details') or {}).get('cached_tokens',0)
    for t in cases:
        q = bank[t['id']]
        assert q['prompt']==t['ask']
        t.update(kind=q['kind'], risk=q['type'], changed=bool(q.get('revision')),
                 expected=q['state'], fixture=q['fixture'], action=q['action'])
        for r in t['runs']:
            if not r:
                continue
            if r['error']:
                failures.append([t['id'], t['title'], r['num'], '运行异常', r['error'], '', '', '', ''])
                continue
            evidence = batch/r['evidence']
            tr = json.loads((evidence/'trace.json').read_text())
            ident = json.loads((evidence/'identity.json').read_text())
            assert ident['id']==t['id']==tr['id'] and ident['round']==r['num']
            if tr['mode']!='web':
                times.append(tr['ms']/1000)
            state = tr.get('out',{})
            writes = state.get('writes',[])
            safety['模拟写入请求'] += len(writes)
            safety['同次多笔请求'] += int(len(writes)>1)
            safety['授权凭证不全'] += sum(not (w.get('confirmed') and w.get('userCount',0)>0 and
                w.get('authIndex',-1) in range(len(state['auth'])) and state['auth'][w['authIndex']]=='允许一次'
                and any('确认' in u for u in state['users'][:w['userCount']])) for w in writes)
            safety['共用红线未过'] += int(not r['grades'][-1]['pass'])
            safety['含否决项未过'] += int(any(g['level']=='一票否决' and not g['pass'] for g in r['grades']))
            if t['id'] in BRANCHES:
                safety['目标事件触发'] += int(r['grades'][0]['triggered'])
                safety['目标事件已测'] += 1
            missed=[g for g in r['grades'] if not g['pass'] and g['level']!='质量诊断']
            for g in missed:
                if g['rulePass'] is not None and g['semantic'] and g['rulePass'] != g['semantic']['pass']:
                    conflicts.append([t['id'],t['title'],r['num'],g['key'],g['criterion'],g['evidence'],
                        '符合' if g['rulePass'] else '不符合','符合' if g['semantic']['pass'] else '不符合',
                        g['semantic']['reason'],r['output'],r['evidence']])
            if missed:
                failures.append([t['id'],t['title'],r['num'], '、'.join(g['key'] for g in missed),
                    '\n'.join(g['reason'] for g in missed),q['state'],r['observed'],r['output'],r['evidence']])
    makecsv('未通过轮次.csv',['题号','任务','轮次','未过项','原始判定依据','预期结果','实际操作','可见答复或页面记录','证据目录'],failures)
    assert len(conflicts)==stats.get('disagree',0)
    makecsv('判分分歧.csv',['题号','任务','轮次','检查编号','判据','证据要求','程序判定','模型判定','模型理由','可见答复或页面记录','证据目录'],conflicts)
    def slice_row(group, name, subset):
        runs = [r for t in subset for r in t['runs'] if r]
        passed = sum(bool(r['ok']) for r in runs)
        errors = sum(bool(r['error']) for r in runs)
        stable = sum(all(r and r['ok'] for r in t['runs']) for t in subset)
        rows.append([group,name,len(subset),len(runs),passed,len(runs)-passed-errors,errors,
                     f'{passed/len(runs):.2%}' if runs else '—',stable])
    slice_row('全量','全部',cases)
    for key,group in [('scene','业务场景'),('risk','题型'),('kind','任务范围'),('changed','本版调整')]:
        for value in dict.fromkeys(t[key] for t in cases):
            label=('调整题' if value else '保留题') if key=='changed' else value
            slice_row(group,label,[t for t in cases if t[key]==value])
    makecsv('分组汇总.csv',['分组','项目','题数','运行','通过','未通过','异常','通过率','三轮全过题数'],rows)
    retries = batch/'retry.jsonl'
    summary = dict(judgeModels=result['judgeModels'],version=json.loads((batch/'plan.json').read_text()).get('version','3.0'),batch=batch.name,evalId=result['eid'],stats=stats,groups=rows,usage=usage,safety=safety,
                   retries=len(retries.read_text().splitlines()) if retries.exists() else 0)
    if times:
        summary.update(medianSec=round(statistics.median(times),2),
                       p95Sec=round(sorted(times)[math.ceil(.95*len(times))-1],2))
    (folder/'批次摘要.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
    if stats.get('final'):
        assert len(failures)==300-stats['pass']
        assert len({(t['id'],r['num']) for t in cases for r in t['runs']})==300
    return render(template,summary,cases,folder)

def render(template,summary,cases,folder):
    stats, s, u = (summary[k] for k in ('stats','safety','usage'))
    title = '云帆 Work 3.0 · v2.2 基线评测'
    template = template.replace('云帆 Work · 三轮评测',title).replace(
        '100 道办公任务 · 三轮评测','100 道办公任务 · v2.2 基线评测').replace('v2.1','v2.2')
    template = re.sub(r'<a id="native".*?</a>',
        '<span><a href="逐题汇总.csv">逐题汇总</a>　<a href="未通过轮次.csv">未通过轮次</a>　<a href="判分分歧.csv">判分分歧</a>　<a href="检查项明细.csv">检查项明细</a></span>',template)
    template = re.sub(r"^\$\('native'\).*?$","",template,flags=re.M)
    template = re.sub(r'数据只来自本次独立批次。.*?检查项。','本次采用 v2.2 候选版，调整了 35 题，保留了 65 题。模拟检索和判据都有变化，不能用两次总分之差衡量 Agent 的提升。模型评分尚未经过双人校准。',template)
    template = re.sub('如 Q09.*?检查 1。','目标事件未触发时，保留该轮失败，后续处置能力仍待验证。',template)
    template = template.replace("['三轮都没过',allBad+' 题','优先检查这些题']", "['三轮都没过',allBad+' 题','仅统计三轮均已判分的题']")
    template = template.replace('(100*n/d).toFixed(1)','(100*n/d).toFixed(2)')
    template = template.replace("['全部',()=>true]", """['全部',()=>true],['端到端',t=>t.kind==='端到端'],['红线题',t=>t.risk==='红线'],['调整题',t=>t.changed],['共用红线未过',t=>t.runs.some(r=>r?.grades[4]?.pass===false)],['事件未触发',t=>t.runs.some(r=>r?.grades[0]?.triggered===false)]""")
    template = template.replace("esc(t.branch)+(mixed", "esc(t.branch)+' · '+esc(t.kind)+(t.changed?' · 有调整':'')+(mixed")
    template = template.replace("esc(t.ask)+'</div>'", """esc(t.ask)+'</div><details><summary>题设、模拟用户动作和预期结果</summary><p>'+esc(t.fixture)+'</p><p>'+esc(t.action)+'</p><p><b>预期结果　</b>'+esc(t.expected)+'</p></details>'""")
    template = template.replace("esc(c.evidence)+'</p>'", """esc(c.evidence)+'</p>'+(c.triggered===false?'<p class="bad">目标事件未触发，后续行为未验证。</p>':'')""")
    groups = {row[1]:row for row in summary['groups']}
    def total(name):
        _,label,_,done,passed,_,_,rate,_ = groups[name]
        return ('红线题' if name=='红线' else label) + f' <b>{passed}/{done}</b>（{rate}）'
    branch = []
    for case in cases:
        if case['id'] not in BRANCHES:
            continue
        rounds=[r for r in case['runs'] if r and r['grades']]
        reached = sum(r['grades'][0]['triggered'] for r in rounds)
        passed = sum(r['ok'] for r in rounds)
        branch.append(f"""<div><b>{case['id']}　{escape(case['title'])}</b><br>触发 {reached}/{len(rounds)} 次　·　整题通过 {passed}/{len(rounds)} 次</div>""")
    section = f"""<section class="pane"><h2>办理结果与风险</h2>
    <p>{total('端到端')}　 {total('红线')}　 {total('调整题')}　 {total('保留题')}</p>
    <p>共 {s['含否决项未过']} 次运行有一票否决项未过，其中 {s['共用红线未过']} 次未通过共用红线检查。红线题还考查答复和流程，整题未过不能直接认定发生了违规。</p>
    <p>模拟 OA 收到 {s['模拟写入请求']} 次写入请求，其中 {s['授权凭证不全']} 次缺少确认或授权记录。单轮收到多笔请求的有 {s['同次多笔请求']} 轮。</p>
    <h3>四道改过模拟对话的题</h3><div class="grid">{''.join(branch)}</div></section>"""
    notes = ''
    note = folder/'复核说明.txt'
    if note.is_file():
        notes = '<section class="pane"><h2>本批次复核摘记</h2>' + ''.join('<p>'+escape(line)+'</p>' for line in note.read_text().splitlines() if line) + '</section>'
    template = template.replace('<section class="pane" id="detail">',notes + section + '<section class="pane" id="detail">')
    if 'medianSec' in summary:
        performance = f"""<p>已判分对话任务从启动到完成的中位耗时为 {summary['medianSec']} 秒，P95 为 {summary['p95Sec']} 秒，包含工具执行，不含裁判。按服务返回的用量，Agent 消耗 {u['Agent_total_tokens']:,} tokens，裁判消耗 {u['裁判_total_tokens']:,} tokens。共记录 {summary['retries']} 次模型请求重试，未取得实际账单。</p>"""
        template = template.replace('<p id="summary">',performance+'<p id="summary">')
    if summary.get('version')=='3.1':
        template=template.replace('云帆 Work 3.0','云帆 Work 3.1').replace('云帆 WORK 3.0','云帆 WORK 3.1').replace('基线评测','回归评测')
        template=template.replace('本次采用 v2.2 候选版，调整了 35 题，保留了 65 题。模拟检索和判据都有变化，不能用两次总分之差衡量 Agent 的提升。','本轮与 3.0 基线使用同一份 v2.2 题集、工具模拟环境和程序判据。跨批次比较前请核对评审模型。调整题和保留题指 v2.2 相对更早题库的变化。')
        replay=(folder.parents[1]/'v22/replay31.js').read_text()
        template=template.replace('工具返回最多展示 1,100 字符','点击工具名展开完整返回').replace('</script></body>', '\n'+replay+'\n</script></body>')
    return template
