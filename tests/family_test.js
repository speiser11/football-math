// Family saving: several pretend tablets sharing one family through the real server code.
// Usage (game server on 8765): node tests/family_test.js <folder for screenshots>
const {chromium}=require('playwright'),fs=require('fs');(async()=>{
const S=await require('./family_server.js')(),b=await chromium.launch(),SP=process.argv[2]||'/tmp',U='http://localhost:8765/',errs=[];let fails=0;
const T=(n,ok,x='')=>{ if(!ok)fails++; console.log(ok?'ok  ':'FAIL',n,ok?'':x); };
const js=fs.readFileSync(__dirname+'/../js/family.js','utf8').replace(/const FAMILY_URL='[^']*'/,"const FAMILY_URL='http://localhost:8790'");
const tablet=async(u=U,o={})=>{ const c=await b.newContext({serviceWorkers:'block',viewport:{width:800,height:1100},...o}); await c.route('**/js/family.js*',r=>r.fulfill({contentType:'application/javascript',body:js})); c.on('page',p=>p.on('pageerror',e=>errs.push(e.message))); const p=await c.newPage(); await p.goto(u); await p.waitForSelector('#kick'); p.c=c; return p; };
const sync=p=>p.evaluate(async()=>{ while(FAM.busy) await new Promise(r=>setTimeout(r,20)); await familySync(); while(FAM.busy) await new Promise(r=>setTimeout(r,20)); });
const kid=(p,n)=>p.evaluate(n=>{ const k=saved.players.find(x=>x.name===n); return k&&{w:k.record.w,l:k.record.l,s:k.stars,o:k.owned.join(),step:k.stepId,f:k.facts['6x7']}; },n);
const play=(p,n,w,s=0,own)=>p.evaluate(([n,w,s,own])=>{ const k=saved.players.find(x=>x.name===n); k.record.w+=w; k.stars+=s; if(own) k.owned.push(own); k.played=Date.now(); const f=k.facts['6x7']=k.facts['6x7']||[0,0]; f[0]+=w; store.set(saved); },[n,w,s,own]);
const eq=(a,o)=>a&&Object.keys(o).every(k=>JSON.stringify(a[k])===JSON.stringify(o[k]));

const A=await tablet(); await A.evaluate(()=>{ me().name='Ace'; me().record={w:7,l:2,t:0}; me().stars=8; me().owned=['scuba']; me().stepId='mul69'; me().played=Date.now(); saved.players.push(fixPlayer(newPlayer('Bea'))); store.set(saved); startScreen(); });
T('reminder offers online saving',await A.locator('#nudge').count()===1); await A.click('#nudge'); await A.screenshot({path:SP+'/fam_intro.png'}); await A.click('#fnew'); await A.waitForSelector('#fsend'); await A.screenshot({path:SP+'/fam_on.png'});
const code=await A.evaluate(()=>showCode(saved.family.code)),link=await A.evaluate(()=>familyLink()); await A.click('#fno'); await A.waitForTimeout(200); T('start screen says saved online',(await A.locator('#saveline').textContent()).includes('online'));
const row=S.db.prepare('SELECT * FROM families').get(); T('server cannot see names or the code',!/Ace|Bea|scuba/.test(JSON.stringify(row)+Buffer.from(row.blob.split('.')[1],'base64').toString('latin1'))&&!JSON.stringify(row).includes(code.replace(/-/g,'')));

const B=await tablet(link); await B.waitForSelector('#fyes'); await B.screenshot({path:SP+'/fam_join.png'}); await B.click('#fyes'); await sync(B);
T('second tablet gets everyone',eq(await kid(B,'Ace'),{w:7,l:2,s:8,o:'scuba',step:'mul69'})&&await kid(B,'Bea')&&await B.evaluate(()=>saved.players.length)===2,JSON.stringify(await kid(B,'Ace')));
await play(A,'Ace',2,3); await play(B,'Ace',1,2,'dunk'); await play(B,'Bea',4,5); await sync(A); await sync(B); await sync(A);
T('both played: wins, stars, prizes add up',eq(await kid(A,'Ace'),{w:10,s:13,o:'scuba,dunk',f:[3,0]})&&eq(await kid(B,'Ace'),{w:10,s:13})&&eq(await kid(A,'Bea'),{w:4,s:5}),JSON.stringify([await kid(A,'Ace'),await kid(B,'Ace')]));
for(let i=0;i<3;i++){ await sync(A); await sync(B); } T('repeated syncs change nothing',eq(await kid(A,'Ace'),{w:10,s:13,f:[3,0]}));
await play(A,'Ace',1,1); await play(B,'Ace',1,1); await Promise.all([sync(A),sync(B)]); await sync(A); await sync(B); T('both saving at the same moment',eq(await kid(A,'Ace'),{w:12,s:15})&&eq(await kid(B,'Ace'),{w:12,s:15}),JSON.stringify(await kid(A,'Ace')));
S.loseReply=1; await play(A,'Ace',1,1); await sync(A); await play(A,'Ace',1,1); await sync(A); await sync(B); T('lost answer: not counted twice',eq(await kid(A,'Ace'),{w:14,s:17})&&eq(await kid(B,'Ace'),{w:14,s:17}),JSON.stringify(await kid(B,'Ace')));
S.loseReply=1; await play(A,'Ace',1,1); await sync(A); await A.reload(); await A.waitForSelector('#kick'); await sync(A); await sync(B); T('lost answer, then page closed',eq(await kid(A,'Ace'),{w:15})&&eq(await kid(B,'Ace'),{w:15}),JSON.stringify(await kid(B,'Ace')));
S.down=true; await play(A,'Bea',2,2); await sync(A); T('no internet: says so, keeps playing',(await A.locator('#saveline').textContent()).includes('when the internet is back')); await A.reload(); await A.waitForSelector('#kick'); T('no internet: progress still here',eq(await kid(A,'Bea'),{w:6})); S.down=false; await sync(A); await sync(B); T('catches up when back online',eq(await kid(B,'Bea'),{w:6}));

await A.evaluate(()=>new Promise(r=>{ store.mirror=()=>{}; localStorage.clear(); store._db.then(d=>{ const t=d.transaction('kv','readwrite'); t.objectStore('kv').clear(); t.oncomplete=r; }); })); await A.close(); const A2=await A.c.newPage(); await A2.goto(link); await A2.waitForSelector('#fyes'); await A2.click('#fyes'); await sync(A2);
T('erased tablet: family link brings all back',eq(await kid(A2,'Ace'),{w:15,o:'scuba,dunk',step:'mul69'})&&eq(await kid(A2,'Bea'),{w:6})); await sync(B); T('...and nothing doubled',eq(await kid(B,'Ace'),{w:15}));
T('link stays in address for bookmarks',await A2.evaluate(()=>location.hash.startsWith('#family='))); await A2.reload(); await A2.waitForSelector('#kick'); await A2.waitForTimeout(300); T('reopening it does not ask again',await A2.locator('.modal').count()===0);

const C=await tablet(U); await C.evaluate(()=>{ me().name='ace'; me().record.w=3; me().stars=4; me().played=1; store.set(saved); }); await C.goto(link); await C.reload(); await C.waitForSelector('.twin'); await C.screenshot({path:SP+'/fam_twin.png'}); await C.click('#fyes'); await sync(C); await sync(B);
T('same kid with separate progress: added',await C.evaluate(()=>saved.players.length)===2&&eq(await kid(B,(await kid(B,'Ace'))?'Ace':'ace'),{w:18,s:22,step:'mul69'}),JSON.stringify(await B.evaluate(()=>saved.players.map(p=>[p.name,p.record.w,p.stars]))));
const D=await tablet(U); await D.evaluate(()=>{ me().name='Friend'; me().record.w=5; store.set(saved); }); T('friend: normal link, nothing asked',await D.locator('.modal').count()===0); await D.goto(link); await D.reload(); await D.waitForSelector('#fno'); await D.click('#fno'); T('friend with wrong link can just play',eq(await kid(D,'Friend'),{w:5})&&await D.evaluate(()=>saved.players.length===1&&!location.hash&&!saved.family));
S.down=true; await D.evaluate(()=>startFamily()); T('turning on with no internet: says so, stays off',(await D.locator('.modal').textContent()).includes('Could not reach')&&await D.evaluate(()=>!saved.family)); await D.click('#fok'); S.down=false;
await D.evaluate(()=>{ const f=familySync; familySync=async()=>{}; return startFamily().then(()=>{ familySync=f; }); }); await D.waitForSelector('#fsend'); const dl=await D.evaluate(()=>familyLink()), E=await tablet(dl); await E.waitForSelector('#fyes'); T('new link is never empty',(await E.locator('.modal').textContent()).includes('Friend')); await E.c.close(); T('friend gets own separate family',S.db.prepare('SELECT COUNT(*) n FROM families').get().n===2);

await B.evaluate(()=>{ removePlayer(saved.players.findIndex(p=>p.name==='Bea')); }); await sync(B); await sync(C); T('removed player goes everywhere, others stay',!(await kid(C,'Bea'))&&await C.evaluate(()=>saved.players.length)===1);
await C.evaluate(()=>addPlayer('Cy')); await sync(C); await sync(B); T('added player shows up',!!(await kid(B,'Cy')));
await B.click('#kick'); await B.waitForSelector('.plays'); await play(C,(await kid(C,'Ace'))?'Ace':'ace',1); await sync(C); await sync(B); T('sync during a game leaves it alone',await B.locator('.plays').count()===1&&await B.evaluate(()=>!!me().game&&!G.quit)); await B.click('#quit'); await B.click('#qy'); T('game in progress still there',await B.locator('#keep').count()===1); await sync(B);
await B.waitForSelector('#famboard'); await B.click('#famboard'); await B.screenshot({path:SP+'/fam_board.png'}); await B.click('#fno');
await B.evaluate(()=>familyOff()); await B.click('#fdel'); await B.click('#fdel'); await B.waitForFunction(()=>!saved.family); await sync(C); T('deleted online: other tablet keeps its progress',await C.evaluate(()=>!saved.family&&saved.players.length===2)&&S.db.prepare('SELECT COUNT(*) n FROM families').get().n===1);

// random: 3 tablets, random offline/lost answers/simultaneous saves; totals must match exactly
const R=[await tablet()]; await R[0].evaluate(async()=>{ me().name='Ace'; store.set(saved); await startFamily(); }); const rl=await R[0].evaluate(()=>familyLink()); for(let i=0;i<2;i++){ const p=await tablet(rl); await p.waitForSelector('#fyes'); await p.click('#fyes'); await sync(p); R.push(p); }
let w=0,s=0; for(let i=0;i<60;i++){ const p=R[i%3]; S.down=Math.random()<.2; if(Math.random()<.25) S.loseReply=1; if(Math.random()<.8){ w++; const k=Math.floor(Math.random()*3); s+=k; await play(p,'Ace',1,k); } if(Math.random()<.4) await Promise.all(R.map(sync)); else await sync(p); if(Math.random()<.15){ await p.reload(); await p.waitForSelector('#kick'); } }
S.down=false; S.loseReply=0; for(let i=0;i<2;i++) for(const p of R) await sync(p); const got=await Promise.all(R.map(p=>kid(p,'Ace'))); T(`random test (${w} wins, ${s} stars, 3 tablets)`,got.every(g=>eq(g,{w,s,f:[w,0]})),JSON.stringify(got));

const id='a'.repeat(32),req=(m,b,o='http://localhost:1',p='/s/'+id)=>S.worker.fetch(new Request('http://x'+p,{method:m,headers:{Origin:o},body:b}),S.env).then(r=>r.status);
T('server refuses junk',[await req('GET',undefined,'https://evil.example'),await req('GET',undefined,undefined,'/s/xyz'),await req('PUT','{'),await req('PUT','{"rev":0,"blob":"<b>"}'),await req('PUT','x'.repeat(400001)),await req('PUT','{"rev":5,"blob":"QUJD"}'),await req('GET')].join()==='403,400,400,400,413,409,404');
S.db.exec('UPDATE families SET used=0'); await S.worker.scheduled(null,S.env); T('unused families are cleaned up',S.db.prepare('SELECT COUNT(*) n FROM families').get().n===0);
console.log('FAILS',fails,'errors',errs); await b.close(); S.srv.close();})().catch(e=>{ console.log('CRASH',e.message.slice(0,400)); process.exit(1); });
