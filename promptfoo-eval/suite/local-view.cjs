// Limit this single promptfoo viewer to loopback and add a linkable local Chinese report.
const http=require('node:http'), path=require('node:path'),fs=require('node:fs')
const listen=http.Server.prototype.listen
const root=path.resolve(process.env.PROMPTFOO_CONFIG_DIR,'..')
const folder=path.resolve(__dirname,'../报告',path.basename(root))
const port=Number(process.env.XIAOGOU_VIEW_PORT)
http.Server.prototype.listen=function(serverPort,...args){
 if(Number(serverPort)!==port)return listen.call(this,serverPort,...args)
 const original=this.listeners('request')
 this.removeAllListeners('request')
 this.on('request',function(req,res){
   if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){
     res.writeHead(403);res.end();return
   }
   const file={'/xiaogou':'小狗三轮评测.html','/xiaogou/cases.csv':'逐题汇总.csv','/xiaogou/grades.csv':'检查项明细.csv'}[req.url.split('?')[0]]
   if(typeof file==='string'&&req.method==='GET'){
     const full=path.join(folder,file)
     if(!fs.existsSync(full)){res.writeHead(404);res.end();return}
     res.writeHead(200,{'Content-Type':file.endsWith('html')?'text/html;charset=utf-8':'text/csv;charset=utf-8','Cache-Control':'no-store'})
     fs.createReadStream(full).pipe(res);return
   }
   for (const listener of original) listener.call(this,req,res)
 })
 if(typeof args[0]==='string')args.shift()
 return listen.call(this,port,'127.0.0.1',...args)
}
