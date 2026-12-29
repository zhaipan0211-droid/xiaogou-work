// DSH loads a single client bundle. Keep the web artwork and robot motion in sync.
import {readFileSync,writeFileSync} from 'node:fs'
const web=new URL('../../../xiaogou-work-web/',import.meta.url)
const bundle=new URL('../plugins/xiaogou-brand/client.js',import.meta.url)
const read=name=>readFileSync(new URL(name,web),'utf8')
const image=(file,mime)=>'data:image/'+mime+';base64,'+readFileSync(new URL(file,web)).toString('base64')
const style=read('style.css')
const slice=(a,b)=>{
 const start=style.indexOf(a),end=style.indexOf(b,start)
 if(start<0||end<0)throw Error('Missing styles '+a)
 return style.slice(start,end)
}
const css=(slice('.intro{text-align','/* End of shared hero styles */')+slice('#quick{display:grid','/* Documents, charts'))
 .replaceAll('.intro','.syn-intro').replaceAll('#quick','.syn-quick')
 .replaceAll('var(--shadow)','0 3px 12px #5149ac0d').replace('3.2rem','48px').replace('2.5rem','37.5px')
const tiles=read('workspace.js').split('function tileArt(i){')[1]
if(!tiles||!tiles.trim().endsWith('}'))throw Error('Missing artwork')
const assets=JSON.stringify({logo:image('synora.svg','svg+xml'),tide:image('tide.svg','svg+xml'),robot:image('synora-robot.png','png'),css})
const code=readFileSync(bundle,'utf8')
const markers=/\/\* synora-assets:start \*\/[\s\S]*?\/\* synora-assets:end \*\//
if(!markers.test(code))throw Error('Missing Synora asset markers')
const next=code.replace(markers,()=>['/* synora-assets:start */','    const SYN = '+assets+';', '    function tileArt(i){'+tiles.trimEnd(),'    /* synora-assets:end */'].join('\n'))
if(code!==next)writeFileSync(bundle,next)
