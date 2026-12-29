const $=s=>document.querySelector(s)
if(!/Mac/.test(navigator.platform)||navigator.maxTouchPoints>1){
 $('.address-line').hidden=true
 $('#address label').hidden=true
 $('#entry-note').textContent='当前版本需在已配置工作台的 Mac 上使用。'
}
const address=$('#workspace-url')
address.onclick=()=>address.select()
$('.enter').onclick=async()=>{
 address.select()
 try{
  await navigator.clipboard.writeText(address.value)
  $('#entry-note').textContent='已复制。粘贴到当前浏览器地址栏并回车即可进入。'
 }catch{
  $('#entry-note').textContent='已选中地址，请按 ⌘C 复制，再粘贴到地址栏并回车。'
 }
}
