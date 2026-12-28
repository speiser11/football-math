// Checks erased / damaged / conflicting saves, old saves, backup links and the save screens.
// Usage (server on 8765): node tests/save_test.js <folder for screenshots>
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const U='http://localhost:8765/';const errs=[];
const ctx=async(o={})=>{const c=await b.newContext({serviceWorkers:'block',...o});c.on('page',p=>p.on('pageerror',e=>errs.push(e.message)));return c};
const go=async(c,u=U)=>{const p=await c.newPage();await p.goto(u);await p.waitForSelector('#kick');return p};
const seed=p=>p.evaluate(()=>{const q=me();q.name='Ace';q.record={w:7,l:2,t:0};q.owned=['scuba'];q.stars=8;q.stepId='mul69';q.played=Date.now();store.set(saved);return new Promise(r=>setTimeout(r,300))});
const st=p=>p.evaluate(()=>[me().name,me().record.w,me().owned.join(),me().stepId].join('/'));
const T=(n,ok,x='')=>console.log(ok?'ok  ':'FAIL',n,x);const GOOD='Ace/7/scuba/mul69';
let c=await ctx(),p=await go(c);T('fresh device offers restore',await p.locator('#hadsave').count()===1);await seed(p);await p.reload();await p.waitForSelector('#kick');T('plain reopen',await st(p)===GOOD);
await p.screenshot({path:process.argv[2]+'/s_saved.png',fullPage:true});
await p.evaluate(()=>localStorage.clear());await p.close();p=await go(c);T('main save erased -> second copy',await st(p)===GOOD,await st(p));
await p.evaluate(()=>localStorage.setItem('footballMath1','{"v":8,"play'));await p.close();p=await go(c);T('main save damaged',await st(p)===GOOD,await st(p));
await p.evaluate(()=>new Promise(r=>{const q=indexedDB.open('footballMath');q.onsuccess=()=>{const t=q.result.transaction('kv','readwrite');t.objectStore('kv').clear();t.oncomplete=r}}));await p.reload();await p.waitForSelector('#kick');T('second copy erased',await st(p)===GOOD);
// two copies open
const a=p,z=await go(c);await z.evaluate(()=>{me().record.w=20;store.set(saved)});await a.evaluate(()=>{me().record.l=99;store.set(saved)});await a.waitForTimeout(300);
T('old copy cannot overwrite newer',await a.evaluate(()=>JSON.parse(localStorage.footballMath1).players[0].record.w)===20&&await st(a)==='Ace/20/scuba/mul69',await st(a));
await a.evaluate(()=>{me().record.w=21;store.set(saved)});T('and can save again after catching up',await a.evaluate(()=>JSON.parse(localStorage.footballMath1).players[0].record.w)===21);
// old v7 save
c=await ctx();p=await go(c);await p.evaluate(()=>{store.set=()=>{};localStorage.clear();localStorage.setItem('footballMath1',JSON.stringify({v:7,cur:1,players:[{name:'Bo',grade:0},{name:'Ace',grade:1,stepId:'mul69',record:{w:7,l:2,t:0},owned:['scuba'],stars:8}]}))});await p.close();p=await go(c);T('v7.1 save upgrades',await st(p)===GOOD&&await p.evaluate(()=>saved.players.length)===2,await st(p));
T('reminder shown (9 games, no backup)',await p.locator('#nudge').count()===1);await p.click('#nudge');await p.waitForTimeout(200);T('reminder opens backup',await p.locator('#bcode').isVisible());
// bad saved game is dropped
await p.evaluate(()=>{me().game={next:'zzz',g:{}};store.set(saved)});await p.reload();await p.waitForSelector('#kick');T('junk game dropped',await p.locator('#keep').count()===0&&await st(p)===GOOD);
const link=await p.evaluate(()=>backupLink(me()));const c2=await ctx(),q=await go(c2,link);T('link on new device asks',await q.locator('#ryes').count()===1);await q.screenshot({path:process.argv[2]+'/s_link.png'});await q.click('#ryes');T('link restores',await st(q)===GOOD&&!(await q.evaluate(()=>location.hash)),await st(q));
await q.goto(link);await q.waitForSelector('#ryes');T('same kid: warns before replacing',(await q.locator('.modal').textContent()).includes('replace'));await q.click('#rno');
await q.goto(U+'#restore=Sue~'+link.split('~')[1]);await q.waitForSelector('#ryes');await q.click('#ryes');T('other name adds a player',await q.evaluate(()=>saved.players.map(x=>x.name).join())==='Ace,Sue');
await q.goto(link.slice(0,-1)+(link.endsWith('A')?'B':'A'));await q.waitForSelector('.modal');T('mistyped link refused',await q.locator('#ryes').count()===0);
await q.goto(U+'#restore=%3Cimg%20src=x%20onerror=alert(1)%3E~'+link.split('~')[1]);await q.waitForSelector('.modal');T('name in link is cleaned',await q.locator('.modal img').count()===0);
// storage blocked
const c3=await ctx();await c3.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new Error('full')}});const w=await go(c3);T('warns when browser will not save',await w.locator('.savebad').count()===1);
// keep/new game UI on a phone
const c4=await ctx({viewport:{width:390,height:844}}),m=await go(c4);await seed(m);await m.evaluate(()=>startScreen());await m.click('#kick');await m.waitForSelector('.plays');await m.click('#quit');T('leave says saved',(await m.locator('#panel').textContent()).includes("It's saved"));await m.click('#qy');await m.screenshot({path:process.argv[2]+'/s_keep.png',fullPage:true});
await m.click('#kick');T('new game asks first',await m.locator('#sonew').count()===1);await m.screenshot({path:process.argv[2]+'/s_over.png'});await m.click('#sonew');await m.waitForSelector('.plays');T('new game starts',true);
console.log('errors',errs);await b.close();})().catch(e=>{console.log('CRASH',e.message);process.exit(1)});
