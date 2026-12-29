#!/bin/bash
set -eu
umask 077
cd "$(dirname "$0")/运行版"
exec /usr/bin/python3 - <<'PY'
import os,sys,tempfile,subprocess,re,json,urllib.request,urllib.error,ssl
from pathlib import Path
def stop(s):
 print(s,flush=True)
 sys.exit(1)
def main():
 path=Path("xiaogou.env")
 target=path.resolve(strict=True)
 if target not in (Path.cwd()/"xiaogou.env",Path("../../Xiaogou-Work-2.0/运行版/xiaogou.env").resolve()):stop("配置路径异常，没有修改。")
 old=path.read_bytes()
 pat=rb"(?m)^AIHUBMIX_API_KEY=([^\r\n]*)"
 values=re.findall(pat,old)
 if len(values)!=1:stop("配置格式异常，没有修改。")
 dialog='''display dialog "请粘贴新的 AIHubMix API Key。只更新小狗 Work 3.0 和配套评测。将向 AIHubMix 发送一次简短测试，验证成功后保存。其他平台请点取消。" default answer "" with hidden answer buttons {"取消","验证并更换"} default button "验证并更换" cancel button "取消" with title "小狗 Work 3.0 · 更换模型密钥"
return text returned of result'''
 result=subprocess.run(['/usr/bin/osascript','-e',dialog],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
 if result.returncode:stop("已取消，原配置未变。" if b'-128' in result.stderr else "本机输入框未能打开，原配置未变。")
 key=result.stdout.strip()
 if not re.fullmatch(rb'[a-zA-Z0-9._~-]{12,512}',key):stop("密钥为空或格式不符，原配置未变。")
 if key==values[0].strip(b"'\""):stop("输入的密钥与原密钥相同，未修改配置。")
 data=json.dumps(dict(model="deepseek-v4.1-flash",messages=[dict(role="user",content="Reply OK")],stream=False,max_tokens=64,thinking=dict(type="disabled"))).encode()
 req=urllib.request.Request('https://aihubmix.com/v1/chat/completions',data=data,headers={'Content-Type':'application/json','Authorization':'Bearer '+key.decode('ascii')})
 class NoRedirect(urllib.request.HTTPRedirectHandler):
  def redirect_request(self,*a):return None
 try:
  with urllib.request.build_opener(NoRedirect()).open(req,timeout=35) as r:
   body=json.load(r)
  if not body.get('choices',[{}])[0].get('message',{}).get('content'):stop('模型未返回有效答复，未保存。')
 except urllib.error.HTTPError as err:stop('模型验证失败，HTTP '+str(err.code)+'，原配置未变。')
 except Exception:stop('网络或模型回复异常，验证未完成。原配置未变。')
 if path.resolve()!=target or path.read_bytes()!=old:stop("配置已发生变化，停止写入。")
 new=re.sub(pat,lambda m:b'AIHUBMIX_API_KEY='+key,old)
 with tempfile.NamedTemporaryFile(dir='.',prefix='.xiaogou-update-',delete=False) as f:
  tmp=Path(f.name)
  f.write(new);f.flush();os.fsync(f.fileno())
 try:
  if tmp.read_bytes()!=new or tmp.stat().st_mode & 0o077:stop("新配置检查失败，停止写入。")
  os.replace(tmp,path)
 finally:
  if tmp.exists():tmp.unlink()
 if path.is_symlink() or path.read_bytes()!=new:stop('写入后未能核实，请检查配置。')
 print('已验证模型回复并保存 3.0 的独立密钥。2.0、OA 和知识库配置未改。已打开的 3.0 服务需要重新启动。')
try:main()
except Exception:stop('更换过程出现异常，请核对配置。')
PY
