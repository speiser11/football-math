// Plays games at 8x speed, closing the page at random moments and resuming; checks nothing is lost or counted twice.
// Usage (server on 8765): node tests/crash_test.js <number>   ~50 s; run a few numbers at once (number % 5 = grade). Want: PROBLEMS 0
const {chromium}=require('playwright');(async()=>{const id=+process.argv[2];const b=await chromium.launch();
const c=await b.newContext({serviceWorkers:'block'});
await c.addInitScript(()=>{const st=window.setTimeout.bind(window),pn=performance.now.bind(performance),ra=window.requestAnimationFrame.bind(window);window.setTimeout=(f,ms,...a)=>st(f,(ms||0)/8,...a);performance.now=()=>pn()*8;window.requestAnimationFrame=f=>ra(()=>f(performance.now()));});
const errs=[];const open=async()=>{const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto('http://localhost:8765/');await p.waitForSelector('#kick');return p;};
let p=await open();await p.evaluate(g=>{saved.qLen=120;me().grade=g;resetLadder();store.set(saved);startScreen()},id%5);
let kills=0,games=0,bad=[],answered=0,states={},t0=Date.now();await p.click('#kick');let next=Date.now()+400+Math.random()*2200;
const snap=()=>p.evaluate(()=>{const s=me().game;return s&&{n:s.next,g:s.g,rec:gamesDone(me())}});
const ans=()=>p.evaluate(()=>{const c=x=>document.querySelector(x);
 if(c('#again'))return 'over'; if(c('#go2')){c('#go2').click();return}
 if(c('.led')){for(let i=0;i<3;i++){c('.chip:not(.used)').click();c(`.slot[data-s="${i}"]`).click()}const t=G.total;c('#chk').click();return G.total>t?'ans':0}
 if(c('#ct')){c('#ct').click();return} if(c('#fg')&&Math.random()<.5){c('#fg').click();return} if(c('#punt')&&Math.random()<.5){c('#punt').click();return}
 if(c('.plays')){c(`.play[data-t="${Math.random()<.8?LOOKS[G.look].best:pick(['easy','medium','hard'])}"]`).click();return}
 const t=G.total,a=Math.random()<.9?G._ans:G._ans+1;
 if(c('.choices')){(c(`.choices button[data-v="${a}"]`)||c('.choices button')).click();return G.total>t?'ans':0}
 if(c('.pad')){for(const d of String(a))c(`.pad [data-n="${d}"]`).click();c('.pad .go').click();return G.total>t?'ans':0}});
while(Date.now()-t0<48000){const r=await ans();if(r==='ans')answered++;
 if(r==='over'){games++;const g=await p.evaluate(()=>({n:me().games.length,rec:gamesDone(me()),last:me().games.at(-1),sv:me().game,h:G.home,a:G.away}));
  if(g.n!==games||g.rec!==games||g.sv||g.last.total!==answered||g.last.us!==g.h)bad.push(['end',games,answered,JSON.stringify(g)]);
  answered=0;await p.click('#again');await p.click('#kick');}
 else if(Date.now()>next){const [live,s]=await p.evaluate(()=>{store.set=()=>{};const g=me().game;return JSON.parse(JSON.stringify([{h:G.home,a:G.away,t:G.total,q:G.q},g&&{n:g.next,g:g.g,rec:gamesDone(me())}]))});await p.close();kills++;p=await open();const s2=await snap();
  if(!s){ if(await p.evaluate(()=>gamesDone(me()))>games){games++;answered=0}else if(live.t||live.h)bad.push('no save'); await p.click('#kick');}
  else {states[s.n]=(states[s.n]||0)+1;
   if(JSON.stringify(s)!==JSON.stringify(s2))bad.push('changed over reload');
   if(s.g.home!==live.h||s.g.away!==live.a||s.g.total!==live.t||s.g.q>live.q||s.g.q<live.q-1)bad.push(['behind',s.n,s.g.home,s.g.away,s.g.q,live]);
   await p.click('#keep');const now=await p.evaluate(()=>[G.home,G.away,G.total,$('#sh').textContent]);if(now[0]!==s.g.home||now[1]!==s.g.away||+now[3]!==s.g.home)bad.push(['resume',now]);}
  next=Date.now()+300+Math.random()*2200;}
 await p.waitForTimeout(25);}
console.log(`robot ${id}: closed ${kills}x, finished ${games} games, resumed at`,JSON.stringify(states),'PROBLEMS',bad.length,JSON.stringify(bad.slice(0,4)),'errors',errs.slice(0,4));await b.close();})();
