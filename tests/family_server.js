// Runs the real server/worker.js on this machine for tests, with a fake D1 on top of node's built-in SQLite.
const http=require('http'),{DatabaseSync}=require('node:sqlite'),fs=require('fs'),path=require('path');
module.exports=async(port=8790)=>{
  const dir=path.join(__dirname,'../server'),src=fs.readFileSync(dir+'/worker.js','utf8');
  const worker=(await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))).default;
  const db=new DatabaseSync(':memory:'); db.exec(fs.readFileSync(dir+'/schema.sql','utf8'));
  const DB={prepare:q=>{ const st=db.prepare(q); const go=a=>({first:async()=>st.get(...a)??null,run:async()=>({meta:{changes:Number(st.run(...a).changes)}})}); return {...go([]),bind:(...a)=>go(a)}; }};
  const ctl={db,down:false,loseReply:0,hits:0,worker,env:{DB,TEST:1}};
  ctl.srv=http.createServer(async(q,s)=>{ if(ctl.down) return q.socket.destroy(); let body=''; for await(const c of q) body+=c; ctl.hits++;
    const r=await worker.fetch(new Request('http://x'+q.url,{method:q.method,headers:q.headers,body:body||undefined}),ctl.env);
    if(q.method==='PUT'&&r.status===200&&ctl.loseReply>0){ ctl.loseReply--; return q.socket.destroy(); }   // saved, but the answer never arrives
    s.writeHead(r.status,Object.fromEntries(r.headers)); const out=Buffer.from(await r.arrayBuffer()); s.end(ctl.patch?ctl.patch(q.url,out.toString('latin1'))===out.toString('latin1')?out:Buffer.from(ctl.patch(q.url,out.toString('utf8'))):out); });
  await new Promise(r=>ctl.srv.listen(port,r)); return ctl;
};
