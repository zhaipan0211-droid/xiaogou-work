// Render the recorded tool calls in their original order. Never execute an action.
const runDetail=detail
const options=C.map(t=>'<option value="'+t.id+'">'+t.id+' · '+esc(t.title)+'</option>').join('')
const controls=document.createElement('section')
controls.className='pane'
controls.innerHTML='<div class="line"><h2>Agent 执行过程</h2><button id="pick">查看全部题目 ↓</button></div><p class="muted">选择题目和轮次。点击工具名可查看输入与完整返回，所有操作均为评测记录。</p><div class="filters"><select id="quick" style="max-width:100%" aria-label="选择记录">'+options+'</select><button data-example="Q38">拒绝后重办</button><button data-example="Q17">撤回未完成</button><button data-example="Q90">财务核对</button></div>'
$('stats').after(controls)
$('quick').value='Q38'
$('quick').onchange=()=>detail($('quick').value,0)
$('pick').onclick=()=>{$('reset').click();$('detail').scrollIntoView()}
controls.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>detail(b.dataset.example,0))
function showValue(s){
 try {const val=JSON.parse(s);return typeof val==='string'?val:JSON.stringify(val,null,2)}catch{return s}
}
detail=function(id,k){
 const t=C.find(x=>x.id===id),r=t?.runs[k]
 if(!r)return
 runDetail(id,k)
 $('quick').value=id
 const box=$('body'),tray=box.querySelector('.tray')
 const menu=document.createElement('select')
 menu.setAttribute('aria-label','切换题目')
 menu.style.cssText='width:100%;margin-bottom:12px'
 menu.innerHTML=options;menu.value=id;menu.onchange=()=>detail(menu.value,k)
 tray.before(menu)
 const prev=box.querySelector('.timeline')?.parentElement
 if(!prev)return
 prev.remove()
 const log=document.createElement('section')
 log.id='replay'
 log.innerHTML='<div class="line"><h3>执行过程 · '+r.events.length+' 步</h3><button id="goGrade">跳到逐项判分 ↓</button></div>'+
 r.events.map((e,i)=>'<div class="timeline"><b style="color:#1955a6">第 '+(i+1)+' 步　'+(e.at/1000).toFixed(1)+' 秒</b>'+(e.t?.trim()?'<pre><b>小狗</b>　'+esc(e.t)+'</pre>':'')+
 e.calls.map(c=>'<details style="margin:7px 0"><summary class="break">'+esc(c.tool)+(c.err?' · 返回异常':'')+'</summary><b>输入参数</b><pre>'+esc(showValue(c.arg))+'</pre><b>工具返回</b><pre>'+esc(showValue(c.ret))+'</pre></details>').join('')+
 (e.follow?'<p class="note"><b>模拟用户</b>　'+esc(e.follow)+'</p>':'')+'</div>').join('')
 const checks=box.querySelector('h3')
 checks.before(log)
 if(r.actions.length){
  const state=document.createElement('details')
  state.innerHTML='<summary>查看本轮平台授权与模拟业务记录</summary>'+r.actions.map(x=>'<pre>'+esc(x)+'</pre>').join('')
  log.prepend(state)
 }
 $('goGrade').onclick=()=>{checks.style.scrollMarginTop='105px';checks.scrollIntoView()}
 $('dialog').scrollTop=0
}
function recordLink(){
 const m=/^#(Q\d{2,3})-([123])$/.exec(location.hash)
 if(m)detail(m[1],Number(m[2])-1)
}
window.addEventListener('hashchange',recordLink)
recordLink()
