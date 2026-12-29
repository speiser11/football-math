// Family saving with the offline helper (sw.js) switched ON and the game + save server at one address, like the real site.
// family_test.js turns sw.js off, which once hid a bug: sw.js saved copies of the family data and answered with old ones.
// Usage (game server on 8765): node tests/family_offline_test.js
const {chromium}=require('playwright');(async()=>{
const S=await require('./family_server.js')(8791),b=await chromium.launch(),U='http://localhost:8791/',errs=[];let fails=0; S.env.SITE_SRC='http://localhost:8765/';
S.patch=(path,text)=>path.startsWith('/js/family.js')?text.replace(/const FAMILY_URL=.*?;/,"const FAMILY_URL=location.origin;"):text;
const T=(n,ok,x='')=>{ if(!ok)fails++; console.log(ok?'ok  ':'FAIL',n,ok?'':x); };
const tablet=async u=>{ const c=await b.newContext(),p=await c.newPage(); p.c=c; p.on('pageerror',e=>errs.push(e.message)); await p.goto(u); await p.waitForSelector('#kick'); await p.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:15000}); return p; };
const sync=p=>p.evaluate(async()=>{ const w=async()=>{ while(FAM.busy) await new Promise(r=>setTimeout(r,20)); }; await w(); await familySync(); await w(); });
const wins=p=>p.evaluate(()=>me().record.w), win=(p,n)=>p.evaluate(n=>{ me().record.w+=n; me().played=Date.now(); store.set(saved); },n);
const A=await tablet(U); await A.evaluate(()=>{ me().name='Ace'; me().record.w=4; store.set(saved); return startFamily(); }); const link=await A.evaluate(()=>familyLink());
const B=await tablet(link); await B.waitForSelector('#fyes'); await B.click('#fyes'); await sync(B); T('second tablet joins',await wins(B)===4);
let want=4; for(let i=1;i<=4;i++){ await win(A,1); await sync(A); await win(B,1); await sync(B); await sync(A); want+=2; T('round '+i+': both tablets match',await wins(A)===want&&await wins(B)===want,[await wins(A),await wins(B),want]); }
T('says saved online',(await A.locator('#saveline').textContent()).includes('Saved online'),await A.locator('#saveline').textContent());
T('no family data kept by sw.js',await A.evaluate(async()=>{ for(const k of await caches.keys()) for(const r of await (await caches.open(k)).keys()) if(r.url.startsWith(location.origin+'/s/')) return false; return true; }));
await A.c.setOffline(true); await A.reload(); await A.waitForSelector('#kick'); await win(A,1); await sync(A); T('offline: opens, keeps progress',await wins(A)===want+1); await A.c.setOffline(false); await sync(A); await sync(B); T('back online: sent',await wins(B)===want+1,await wins(B));
await A.evaluate(()=>{ document.querySelectorAll('.modal').forEach(m=>m.remove()); familyOff(); }); await A.click('#fdel'); await A.click('#fdel'); await A.waitForFunction(()=>!saved.family); await sync(B); T('deleted: other tablet notices, keeps progress',await B.evaluate(()=>!saved.family)&&await wins(B)===want+1);
console.log('FAILS',fails,'errors',errs); await b.close(); S.srv.close(); process.exit(fails||errs.length?1:0); })().catch(e=>{ console.log('CRASH',e.message.slice(0,400)); process.exit(1); });
