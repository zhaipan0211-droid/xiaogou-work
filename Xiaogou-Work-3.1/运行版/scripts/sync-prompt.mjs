import fs from 'node:fs'
const root=new URL('../',import.meta.url)
const prompt=fs.readFileSync(new URL('system-prompt.md',root),'utf8').trim().split('\n').map(x=>'      '+x).join('\n')
for(const profile of ['desktop','xiaogou']){
  const file=new URL('home/profiles/'+profile+'/cordis.patch.yml',root)
  const s=fs.readFileSync(file,'utf8')
  const start=s.indexOf('    personaPrefix: |-\n')
  const end=s.indexOf('\n# 1.5 模型',start)
  if(start<0||end<=start)throw Error('没有找到系统提示段')
  const next=s.slice(0,start)+'    personaPrefix: |-\n'+prompt+'\n'+s.slice(end)
  if(process.argv.includes('--check')){
    if(s!==next)throw Error(profile+' 提示未同步')
  }else fs.writeFileSync(file,next)
}
