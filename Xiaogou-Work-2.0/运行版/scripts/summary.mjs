import fs from 'node:fs'
import {zstdDecompressSync} from 'node:zlib'
for(const f of fs.globSync('home/sessions/*/*/*.zstd')){
const lines=zstdDecompressSync(fs.readFileSync(f)).toString().trim().split('\n').map(JSON.parse)
const last=lines.filter(e=>e.type==='assistant/message').at(-1)
if(last) console.log(f.slice(-30,-22),lines.at(-1).type,last.data.message.content.filter(c=>c.type==='text').map(c=>c.text.replace(/[a-zA-Z0-9_-]{18,}/g,'…').slice(-310)))}
