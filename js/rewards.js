/* Football Math — rewards.js: stars, prizes (touchdown celebrations + gear) and how they're drawn.
   Plain script (no modules): shares globals with the other js/ files. Load order is set in index.html. */

/* =========================================================
   PRIZES. Every PRIZE_COST stars = pick 1 of 3. Per kid: stars (lifetime), owned [item ids],
   gear {cele, ball, team} = what's switched on (null = off; cele null = the plain jump).
   Players are only ~50px tall on the field, so gear has to change the whole outline to be seen.
   Backup codes store positions in CODE_ITEMS (players.js): add new prizes to the END of that list too.
   ========================================================= */
const PRIZE_COST=5, KINDS=['cele','ball','team'];
const ITEMS=[
  {id:'scuba',    kind:'cele', name:'Scuba Dive'},
  {id:'dunk',     kind:'cele', name:'Cooler Dunk'},
  {id:'spike',    kind:'cele', name:'Mega Spike'},
  {id:'backflip', kind:'cele', name:'Backflips'},
  {id:'dance',    kind:'cele', name:'Dance Party'},
  {id:'rocket',   kind:'cele', name:'Rocket Launch'},
  {id:'fireworks',kind:'cele', name:'Fireworks'},
  {id:'fireball', kind:'ball', name:'Fire Ball'},
  {id:'rainbow',  kind:'ball', name:'Rainbow Ball'},
  {id:'goldhelm', kind:'team', name:'Gold Helmets'},
  {id:'capes',    kind:'team', name:'Hero Capes'},
  {id:'bighead',  kind:'team', name:'Giant Heads'},
];
const ITEM=Object.fromEntries(ITEMS.map(i=>[i.id,i]));
const KIND_LABEL={cele:'Touchdown celebration',ball:'Ball',team:'Team gear'};
const bankOf=p=>Math.max(0,p.stars-PRIZE_COST*p.owned.length);          // stars not yet spent
const prizeReady=p=>bankOf(p)>=PRIZE_COST&&p.owned.length<ITEMS.length;

/* one star, saved right away (leaving a game never loses one). `why` shows on the end screen. */
function earnStar(why){ me().stars++; (G.stars=G.stars||[]).push(why); store.set(saved); }
/* called by recordAnswer(): 5 in a row and beating a trouble fact, each once per game; plus every level up */
function answerStars(ok,beat,up){
  G.streak=ok?(G.streak||0)+1:0;
  if(G.streak>=5&&!G.got5){ G.got5=true; earnStar('5 in a row'); }
  if(beat&&!G.gotBeat){ G.gotBeat=true; earnStar('Beat a tricky fact'); }
  if(up>0) earnStar('Math level up');
}
/* the 3 choices. Same 3 until one is taken (closing the box doesn't re-roll).
   Scuba and the dunk are always offered until won: they're the ones the kids asked for. */
function prizeChoices(p){
  const left=ITEMS.filter(i=>!p.owned.includes(i.id)), n=p.owned.length;
  const h=i=>{ let x=(ITEMS.indexOf(i)+1)*7919+n*104729; x^=x>>>7; return (x*2654435761>>>0); };
  const first=left.filter(i=>i.id==='scuba'||i.id==='dunk'), rest=left.filter(i=>!first.includes(i)).sort((a,b)=>h(a)-h(b));
  return [...first,...rest].slice(0,3);
}

/* =========================================================
   CELEBRATIONS. t runs 0→1 over `dur`. Distances are in player units (u ≈ 1 yard on screen).
   k = who: 0 is the scorer, -2 -1 1 2 are teammates standing at x[k].
   pose() → {dx, lift, rot (around the body's middle), l, r (arms: 0 down … 3.1 up), kick, mask}
   back()/front() draw the scene behind / over the players, with 0,0 at the scorer's feet.
   ========================================================= */
let CELE=null;   // {id, lead, crew:Map(actor→k), t0, dur}
const celeOn=now=>CELE&&now<CELE.t0+CELE.dur;
const c01=v=>Math.max(0,Math.min(1,v)), ease=v=>v*v*(3-2*v);
const rnd=n=>{ const s=Math.sin(n*127.1)*43758.5453; return s-Math.floor(s); };   // same "random" every frame
const dot=(c,x,y,rad)=>{ c.beginPath(); c.arc(x,y,Math.max(0,rad),0,6.29); c.fill(); };
const SPREAD={'-2':-3.4,'-1':-1.7,0:0,1:1.7,2:3.4};
const CELES={
  scuba:{ dur:5600, zoom:2.1,
    pose(k,t,s){ const f=c01((t-.2-(k+2)*.05)/.1), up=c01((t-.92)/.07), lie=ease(f)*(1-up), sw=c01((t-.42)/.1)*(1-up);
      return { rot:-lie*1.5, dx:(k*.75+Math.sin(s*1.5+k)*.5)*sw, lift:-lie*.75+sw*((k&1?1.5:.25)+Math.sin(s*2.2+k*2)*.18),
        l:lie?2.9+Math.sin(s*7+k)*.35:.5, r:lie?2.6-Math.sin(s*7+k)*.35:2.5, kick:sw?Math.sin(s*11+k)*.2:0, mask:t<.97 }; },
    front(c,t,s,u){ const a=c01((t-.2)/.18)*(1-c01((t-.9)/.08)); if(!a) return;
      const top=-4.3*u, w=9*u;
      c.save(); c.globalAlpha=a*.42; c.fillStyle='#1fa2ff'; c.beginPath(); c.moveTo(-w,.7*u); for(let x=-w;x<=w;x+=u*.4) c.lineTo(x,top+Math.sin(x/u*1.6+s*3)*.16*u); c.lineTo(w,.7*u); c.closePath(); c.fill();
      c.globalAlpha=a*.9; c.strokeStyle='#d8f3ff'; c.lineWidth=Math.max(1.5,.12*u); c.beginPath(); for(let x=-w;x<=w;x+=u*.4) c.lineTo(x,top+Math.sin(x/u*1.6+s*3)*.16*u); c.stroke();
      c.lineWidth=Math.max(1,.05*u); for(let i=0;i<22;i++){ const p=(rnd(i)+s*(.22+rnd(i+50)*.2))%1; c.globalAlpha=a*.8*(1-p); c.beginPath(); c.arc((rnd(i+9)-.5)*13*u+Math.sin(s*3+i)*.15*u,.4*u+(top-.4*u)*p,(.08+rnd(i+3)*.14)*u,0,6.29); c.stroke(); }
      for(let i=0;i<4;i++){ const d=i&1?-1:1, x=(((rnd(i+20)*18+s*(1.6+i*.4))%18)-9)*u*d, y=(-3.5+i*1.05+Math.sin(s*2+i)*.15)*u; c.globalAlpha=a; c.fillStyle=['#ff9f1c','#ffe066','#ff6b9d','#9dff8a'][i];
        c.beginPath(); c.ellipse(x,y,.42*u,.24*u,0,0,6.29); c.fill(); c.beginPath(); c.moveTo(x-d*.32*u,y); c.lineTo(x-d*.75*u,y-.25*u); c.lineTo(x-d*.75*u,y+.25*u); c.fill(); c.fillStyle='#111'; dot(c,x+d*.22*u,y-.05*u,.05*u); }
      c.restore(); },
    ev:[...[-2,-1,0,1,2].map(k=>({t:.27+(k+2)*.05,fn:()=>nz({dur:.35,type:'bandpass',f:1500,f2:350,q:.8,v:.3,a:.01})})),
        ...[.5,.58,.66,.74,.82].map((t,i)=>({t,fn:()=>osc({f:300+i*40,f2:750+i*60,dur:.12,v:.1})}))] },

  dunk:{ dur:4600, zoom:2.1,
    pose(k,t,s){ const inn=ease(c01(t/.3)), wet=c01((t-.44)/.05)*(1-c01((t-.9)/.08));
      if(k===0) return {l:2.5,r:2.5,dx:wet*Math.sin(s*38)*.06,lift:0};
      if(Math.abs(k)===1) return {dx:-k*.35-(1-inn)*2.4+(k>0?(1-inn)*.6:0),lift:t<.3?Math.abs(Math.sin(s*12))*.12:0,l:2.9,r:2.9};
      return {l:2.4+Math.sin(s*9)*.5,r:2.4-Math.sin(s*9)*.5,lift:Math.abs(Math.sin(s*7+k))*.45}; },
    back(c,t,s,u){ const p=c01((t-.48)/.2); if(!p) return; c.save(); c.globalAlpha=.75; c.fillStyle='#ff8c1a'; c.beginPath(); c.ellipse(0,.05*u,2.1*u*p,.42*u*p,0,0,6.29); c.fill(); c.restore(); },
    front(c,t,s,u){ const inn=ease(c01(t/.3)), tilt=ease(c01((t-.36)/.1)), away=c01((t-.8)/.1);
      const x=(-2.4*(1-inn)-.75*tilt)*u, y=(-4.2+Math.sin(s*12)*.05*(1-inn))*u;
      const pour=c01((t-.42)/.05)*(1-c01((t-.7)/.08));
      c.save();
      if(pour){ c.globalAlpha=.92; c.fillStyle='#ff8c1a'; c.beginPath(); c.moveTo(x+.45*u,y-.1*u); c.quadraticCurveTo(.5*u,y+.1*u,.48*u*pour,-2.5*u); c.lineTo(-.48*u*pour,-2.5*u); c.quadraticCurveTo(-.05*u,y+.75*u,x+.45*u,y+.45*u); c.fill(); }
      const w=c01((t-.45)/.05)*(1-c01((t-.76)/.12));
      if(w) for(let i=0;i<46;i++){ const p=(rnd(i)+s*1.5)%1, d=(rnd(i+70)-.5)*2; c.globalAlpha=w*(1-p*.6); c.fillStyle=i%4?'#ff9d33':'#e8f7ff'; const px=d*(.5+p*1.5)*u, py=(-2.9+p*2.9-Math.sin(p*3.1)*.5)*u, z=(i%4?.1:.16)*u; if(i%4) dot(c,px,py,z); else c.fillRect(px-z/2,py-z/2,z,z); }
      c.globalAlpha=1-away; c.translate(x,y); c.rotate(tilt*1.9); c.fillStyle='#ff7a00'; c.strokeStyle='rgba(0,0,0,.45)'; c.lineWidth=1; c.beginPath(); c.rect(-.6*u,-.7*u,1.2*u,1.4*u); c.fill(); c.stroke(); c.fillStyle='#fff'; c.fillRect(-.6*u,-.22*u,1.2*u,.34*u); c.fillStyle=tilt>.3?'#a84a00':'#fff'; c.fillRect(-.66*u,-.88*u,1.32*u,.24*u);
      c.restore(); },
    ev:[{t:.42,fn:()=>{ nz({dur:1.3,type:'bandpass',f:900,f2:2400,q:.6,v:.4,a:.05}); nz({dur:.9,type:'highpass',f:3500,v:.12,when:.1}); }},{t:.5,fn:()=>roar(1.1,2)}] },

  spike:{ dur:3000, zoom:1.9, ball:true,
    pose(k,t,s){ if(k===0){ const wind=c01(t/.16), slam=c01((t-.18)/.05); return {l:slam?.5:3*wind,r:slam?.3:3.1*wind,lift:Math.sin(c01((t-.06)/.18)*Math.PI)*.9+(t>.4?Math.abs(Math.sin(s*7))*.6:0)}; }
      const j=c01((t-.24)/.1); return {lift:j*Math.abs(Math.sin(s*7+k))*.7,l:j*2.6,r:j*2.6}; },
    back(c,t,s,u){ const p=c01((t-.22)/.25); if(!p||p===1) return; c.save(); c.globalAlpha=1-p; c.strokeStyle='#ffd23f'; c.lineWidth=.22*u; for(const q of [1,.65]){ c.beginPath(); c.ellipse(.7*u,0,5*u*p*q,1.7*u*p*q,0,0,6.29); c.stroke(); } c.restore(); },
    ev:[{t:.22,fn:()=>{ hit(1.6); osc({f:90,f2:30,dur:.5,v:.6}); }},{t:.3,fn:()=>roar(1.2,2)}] },

  backflip:{ dur:4000, zoom:2,
    pose(k,t,s){ const go=k===0?[.04,.24,.44,.84]:[.62+(k+2)*.05]; for(const g of go){ const p=(t-g)/.17; if(p>0&&p<1) return {rot:-ease(p)*6.283,lift:Math.sin(p*Math.PI)*2.4,l:2.6,r:2.6}; }
      return {l:k===0?.6:1.9+Math.sin(s*9+k)*.6,r:k===0?.6:1.9-Math.sin(s*9+k)*.6,lift:0}; },
    ev:[...[.04,.24,.44,.84].map(t=>({t,fn:()=>whoosh(.45)})),...[.21,.41,.61].map(t=>({t,fn:()=>thwack()}))] },

  dance:{ dur:5200, zoom:2,
    pose(k,t,s){ const b=s*Math.PI*2.2, side=Math.sin(b/2), m=Math.floor(s/1.3)%3; 
      if(m===0) return {dx:side*.35,rot:side*.16,l:side>0?2.8:.5,r:side>0?.5:2.8,lift:Math.abs(Math.sin(b))*.15};
      if(m===1) return {dx:0,rot:Math.sin(b)*.12,l:2.7+Math.sin(b)*.4,r:2.7-Math.sin(b)*.4,lift:Math.abs(Math.sin(b/2+k*.6))*.7};
      return {dx:Math.sin(b/2)*.5,rot:-side*.2,l:1.57,r:1.57,lift:Math.abs(Math.sin(b))*.2}; },
    back(c,t,s,u){ const a=c01(t/.08)*(1-c01((t-.92)/.08)); c.save(); for(let i=0;i<6;i++){ c.globalAlpha=a*.42; c.fillStyle=`hsl(${(i*60+Math.floor(s*4.4)*60)%360} 95% 58%)`; c.beginPath(); c.ellipse((i-2.5)*1.9*u+Math.sin(s*2+i)*.5*u,.1*u,1.3*u,.42*u,0,0,6.29); c.fill(); c.globalAlpha=a*.13; c.beginPath(); c.moveTo((i-2.5)*2.6*u,-9*u); c.lineTo((i-2.5)*1.9*u+(Math.sin(s*2+i)*.5-1.2)*u,.1*u); c.lineTo((i-2.5)*1.9*u+(Math.sin(s*2+i)*.5+1.2)*u,.1*u); c.fill(); } c.restore(); },
    ev:[{t:.01,fn:()=>{ const hook=[[72,.5],[75,.5],[77,.5],[79,1],[77,.5],[75,.5],[72,.5]]; chip([...hook,...hook,[84,1]],132,'square',.05); chip(Array.from({length:18},(_,i)=>[i%2?48:36,.5]),132,'triangle',.16); }}] },

  rocket:{ dur:4400, zoom:1.5,
    pose(k,t,s){ if(k===0){ const sh=c01(t/.22)*(1-c01((t-.27)/.05)), up=c01((t-.27)/.28), dn=c01((t-.62)/.22); return {l:.15,r:.15,dx:sh*Math.sin(s*60)*.07,lift:up*up*13*(1-ease(dn))}; }
      return {dx:Math.sign(k)*c01((t-.1)/.12)*1.1,l:t>.27?2.7:.6,r:t>.27?2.7:.6,lift:t>.86?Math.abs(Math.sin(s*8+k))*.6:0}; },
    back(c,t,s,u){ const on=c01(t/.1)*(1-c01((t-.84)/.04)); c.save(); const y=-CELES.rocket.pose(0,t,s).lift*u;
      for(let i=0;i<20;i++){ const p=(rnd(i)+s*.8)%1, a=c01((t-.05)/.1)*(1-c01((t-.5)/.3)); c.globalAlpha=a*.5*(1-p); c.fillStyle='#e4e8ee'; dot(c,(rnd(i+5)-.5)*(2+p*6)*u,(.1-p*.7)*u,(.3+p*.8)*u); }
      if(on){ for(const [len,w,col] of [[2.6,.62,'#ff5a1f'],[1.8,.42,'#ffb01f'],[1,.22,'#fff6c2']]){ const L=len*(.8+rnd(Math.floor(s*30))*.4)*u; c.globalAlpha=on; c.fillStyle=col; c.beginPath(); c.moveTo(-w*u,y-.15*u); c.quadraticCurveTo(-w*u*.7,y+L*.5,0,y+L); c.quadraticCurveTo(w*u*.7,y+L*.5,w*u,y-.15*u); c.fill(); } } c.restore(); },
    ev:[{t:.02,fn:()=>nz({dur:2.4,type:'lowpass',f:220,f2:900,v:.5,a:.6})},{t:.27,fn:()=>osc({f:120,f2:900,dur:1.1,type:'sawtooth',v:.09,lp:1200})},{t:.84,fn:()=>{hit(1.4); roar(1.2,2);}}] },

  fireworks:{ dur:4800, zoom:1.25,
    pose(k,t,s){ return {l:2.6+Math.sin(s*6+k)*.35,r:2.6-Math.sin(s*6+k)*.35,lift:Math.abs(Math.sin(s*5+k))*.5}; },
    front(c,t,s,u){ c.save(); for(let i=0;i<9;i++){ const at=.03+i*.09, p=(t-at)/.24; if(p<=0||p>=1) continue; const x=(rnd(i+2)-.5)*17*u, y=(-6-rnd(i+8)*4)*u, col=`hsl(${i*77%360} 100% 65%)`;
        if(p<.25){ c.globalAlpha=1; c.fillStyle='#fff3c4'; dot(c,x,y*(p/.25),.16*u); continue; } const q=(p-.25)/.75, R=(1-Math.pow(1-q,3))*3.4*u; c.globalAlpha=1-q; c.fillStyle=col; c.strokeStyle=col; c.lineWidth=Math.max(1.5,.12*u);
        for(let j=0;j<18;j++){ const an=j*.349, sx=x+Math.cos(an)*R, sy=y+Math.sin(an)*R+q*q*u; dot(c,sx,sy,.16*u); c.beginPath(); c.moveTo(x+Math.cos(an)*R*.6,y+Math.sin(an)*R*.6+q*q*u); c.lineTo(sx,sy); c.stroke(); } } c.restore(); },
    ev:Array.from({length:9},(_,i)=>({t:.03+i*.09+.06,fn:()=>{ nz({dur:.5,type:'lowpass',f:700,v:.4,a:.004}); nz({dur:.6,type:'highpass',f:4000,v:.07,a:.05,when:.1}); }})) },
};
/* the scorer's current move for this actor, or null */
function celePose(a,now){ if(!celeOn(now)) return null; const k=a===CELE.lead?0:CELE.crew.get(a); if(k===undefined) return null;
  const ms=now-CELE.t0; return CELES[CELE.id].pose(k,c01(ms/CELE.dur),ms/1000); }

/* touchdown! runs the kid's chosen celebration, or the plain jump */
async function celebrate(c){
  if(!c) return;
  resetMoves(); if(c.side==='home') G.tdUntil=performance.now()+6000;
  const id=c.side==='home'?me().gear.cele:null, show=CELES[id];
  ACT.forEach(a=>{ a.kf=[[0,a.x,a.y]]; });
  if(!show){
    ACT.forEach(a=>{ if(a.side===c.side&&a!==c){ const ang=Math.random()*6.28, rr=1.6+Math.random()*1.6; a.kf.push([.15+Math.random()*.3,a.x,a.y]); a.kf.push([1,clampX(c.x+Math.cos(ang)*rr),clampY(c.y+Math.sin(ang)*rr)]); } else a.kf.push([1,a.x,a.y]); });
    c.jump=true; G.cheerUntil=performance.now()+2600;
    await runAnim(1900); c.jump=false; return;
  }
  // four nearest teammates join in, left to right; everyone else backs off to leave a stage
  const crew=ACT.filter(a=>a.side===c.side&&a!==c).sort((p,q)=>Math.hypot(p.x-c.x,p.y-c.y)-Math.hypot(q.x-c.x,q.y-c.y)).slice(0,4).sort((p,q)=>p.x-q.x);
  const map=new Map(crew.map((a,i)=>[a,[-2,-1,1,2][i]]));
  ACT.forEach(a=>{ if(map.has(a)) a.kf.push([1,c.x+SPREAD[map.get(a)],c.y]);
    else if(a!==c&&Math.hypot(a.x-c.x,a.y-c.y)<11) a.kf.push([1,clampX(c.x-G.dir*(12+Math.random()*4)),a.y]);
    else a.kf.push([1,a.x,a.y]); });
  await runAnim(900);
  ACT.forEach(a=>{ a.kf=[[0,a.x,a.y],[1,a.x,a.y]]; });
  CELE={id,lead:c,crew:map,t0:performance.now(),dur:show.dur};
  G.cheerUntil=performance.now()+show.dur;
  if(show.ball){ const x=c.x+.7; BALL.segs=[{t0:0,t1:.18,type:'hold',a:c},{t0:.18,t1:.22,type:'fly',x0:c.x,y0:c.y,x1:x,y1:c.y,h:1},{t0:.22,t1:.66,type:'fly',x0:x,y0:c.y,x1:x+2.6,y1:c.y,h:7},{t0:.66,t1:.84,type:'fly',x0:x+2.6,y0:c.y,x1:x+3.8,y1:c.y,h:1.6},{t0:.84,t1:1,type:'ground',x:x+3.8,y:c.y}]; }
  await runAnim(show.dur,show.ev||[]);
  CELE=null;
}

/* =========================================================
   BALL TRAIL (Fire Ball / Rainbow Ball). pts: [{x,y,u,age 0→1}] on screen, oldest first
   ========================================================= */
let TRAIL=[], LIVE=false;   // LIVE: a play is running (animPlay), not players walking back
const TRAIL_MS=520, RAINBOW=['#ff3b3b','#ff9f1c','#ffe14d','#3ddc64','#38a8ff','#a566ff'];
function drawTrail(c,id,pts,now){
  if(pts.length<2) return; c.save();
  if(id==='fireball') pts.forEach((p,i)=>{ const f=1-p.age; for(const [w,col] of [[.62,'#ff4a12'],[.42,'#ff9d1c'],[.2,'#fff0a0']]){ c.globalAlpha=f*.6; c.fillStyle=col; dot(c,p.x+Math.sin(now/45+i*2)*.12*p.u,p.y-p.age*.7*p.u,w*p.u*(.35+f*.75)); } });
  else { c.lineCap='round'; RAINBOW.forEach((col,j)=>{ c.strokeStyle=col; for(let i=1;i<pts.length;i++){ const a=pts[i-1], b=pts[i], o=(j-2.5)*.2; c.globalAlpha=(1-b.age)*.9; c.lineWidth=Math.max(1.5,.22*b.u); c.beginPath(); c.moveTo(a.x,a.y+o*a.u); c.lineTo(b.x,b.y+o*b.u); c.stroke(); } }); }
  c.restore();
}

/* =========================================================
   PRIZE PICTURES: the same drawing code as the field, looping in a small canvas
   ========================================================= */
function drawItem(cv,id,now){
  const it=ITEM[id], dpr=Math.min(2,window.devicePixelRatio||1), W=cv.clientWidth, H=cv.clientHeight; if(!W) return;
  if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){ cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr); }
  const c=cv.getContext('2d'), keep=G, p=me(); c.setTransform(dpr,0,0,dpr,0,0);
  c.fillStyle='#1e5226'; c.fillRect(0,0,W,H); c.fillStyle='#0b1424'; c.fillRect(0,0,W,H*.3); c.fillStyle='rgba(255,255,255,.5)'; c.fillRect(0,H*.9,W,2);
  G={homeT:p.homeT,awayT:p.awayT,offSide:'home',dir:1};
  const man=(k,x,y,u,o)=>drawPlayer(c,{side:'home',i:k+2,role:['WR1','TE','RB','WR2','QB'][k+2],x:0,y:0,face:0,...o},x,y,u,now,false);
  try{
    if(it?.kind==='ball'){ const u=H/6, at=q=>({x:-.1*W+q*1.2*W,y:H*.62-Math.sin(q*Math.PI)*H*.34,u}), q=(now/1500)%1.25;
      const pts=[]; for(let i=14;i>=0;i--){ const z=q-i*.02; if(z>0) pts.push({...at(z),age:i/15}); }
      drawTrail(c,id,pts,now); const b=at(q); c.fillStyle='#8b4a1c'; c.strokeStyle='#fff'; c.lineWidth=2; c.beginPath(); c.ellipse(b.x,b.y,u*.75,u*.45,.1,0,6.29); c.fill(); c.beginPath(); c.moveTo(b.x-u*.25,b.y); c.lineTo(b.x+u*.25,b.y); c.stroke(); }
    else if(it?.kind==='team') man(2,W/2,H*.93,H/4.2,{gear:id});
    else { const u=H/7.4, S=CELES[id]; let t=.5, s=now/1000;
      if(S){ const ms=now%(S.dur+500); t=c01(ms/S.dur); s=ms/1000; }
      c.save(); c.translate(W/2,H*.9); if(S?.back) S.back(c,t,s,u); c.restore();
      for(const k of S?[-2,-1,1,2,0]:[0]) man(k,W/2+SPREAD[k]*u*(S?1:0),H*.9,S?u:H/4.6,{gear:null,pose:S?S.pose(k,t,s):{lift:Math.abs(Math.sin(now/170))*.6}});
      if(id==='spike'&&t>.18){ const z=c01((t-.22)/.44), bx=W/2+(.7+z*2.6)*u, by=H*.9-Math.sin(z*Math.PI)*5*u; c.fillStyle='#8b4a1c'; c.beginPath(); c.ellipse(bx,by,.45*u,.28*u,0,0,6.29); c.fill(); }
      c.save(); c.translate(W/2,H*.9); if(S?.front) S.front(c,t,s,u); c.restore(); }
  } finally { G=keep; }
}
function animateItems(root){ const loop=now=>{ if(!root.isConnected) return; root.querySelectorAll('canvas[data-item]').forEach(cv=>{ const b=cv.getBoundingClientRect(); if(b.bottom>0&&b.top<innerHeight) drawItem(cv,cv.dataset.item,now); }); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }

/* =========================================================
   SCREENS: star row, prize box (pick 1 of 3), prize shelf
   ========================================================= */
function starRow(p=me()){ const n=Math.min(PRIZE_COST,bankOf(p));
  return `<span class="stars" role="img" aria-label="${n} of ${PRIZE_COST} stars">${Array.from({length:PRIZE_COST},(_,i)=>`<i class="${i<n?'on':''}">★</i>`).join('')}</span>`; }
function starButton(){ const p=me(), all=p.owned.length>=ITEMS.length;
  return `<button class="starbtn ${prizeReady(p)?'ready':''}" id="prizes">${prizeReady(p)?'🎁 <b>Open your prize!</b>':all?`🏆 <b>All ${ITEMS.length} prizes!</b>`:`${starRow(p)}<b>My prizes</b>`}</button>`; }
const openPrizes=()=>prizeReady(me())?prizeBox():prizeShelf();
function endStars(){ return `<div class="earned glass"><div class="echips">${(G.stars||[]).map(w=>`<span>⭐ ${w}</span>`).join('')}</div>${me().owned.length<ITEMS.length?starRow():''}</div>`; }

function prizeBox(){
  const p=me(); if(!prizeReady(p)) return prizeShelf();
  const m=document.createElement('div'); m.className='modal prize'; let sel=null;
  const ch=prizeChoices(p);
  m.innerHTML=`<h2>PICK YOUR PRIZE</h2><div class="pz3">${ch.map(i=>`<button class="pz" data-id="${i.id}"><canvas data-item="${i.id}"></canvas><b>${i.name}</b><small>${KIND_LABEL[i.kind]}</small></button>`).join('')}</div>
    <button class="cta small" id="ptake" disabled>Tap one</button><button class="ghost" id="plater">Later</button>`;
  document.body.appendChild(m); animateItems(m);
  m.onclick=e=>{ const b=e.target.closest('button'); if(!b) return;
    if(b.dataset.id){ sel=b.dataset.id; m.querySelectorAll('.pz').forEach(x=>x.classList.toggle('on',x===b)); const t=m.querySelector('#ptake'); t.disabled=false; t.textContent='I want this one!'; tone(760,.05,'square',.035); }
    else if(b.id==='plater'){ m.remove(); }
    else if(b.id==='ptake'&&sel){ p.owned.push(sel); p.gear[ITEM[sel].kind]=sel; store.set(saved); familySync(); fanfare(); confetti();
      m.innerHTML=`<h2>YOU GOT IT!</h2><div class="pz big on"><canvas data-item="${sel}"></canvas><b>${ITEM[sel].name}</b><small>${ITEM[sel].kind==='cele'?'Score a touchdown to see it':'See it in your next game'}</small></div><button class="cta small" id="pdone">Yes!</button>`;
      refreshStars(); }
    else if(b.id==='pdone'){ m.remove(); } };
}
/* everything there is to win. Tap a won prize to turn it on or off; one of each kind at a time. */
function prizeShelf(){
  const p=me(), m=document.createElement('div'); m.className='modal prize';
  const left=PRIZE_COST-bankOf(p), tile=(id,name,own,on,kind)=>`<button class="pz ${on?'on':''} ${own?'':'lock'}" data-kind="${kind}" data-id="${id}" ${own?'':'aria-disabled="true"'}><canvas data-item="${id}"></canvas><b>${name}</b><small>${on?'✓ On':own?'Tap to use':'🔒 Not yet'}</small></button>`;
  const draw=()=>{ m.innerHTML=`<h2>${esc(p.name).toUpperCase()}'S PRIZES</h2>
    ${p.owned.length<ITEMS.length?`${starRow(p)}<div class="note pznote">${left} more star${left===1?'':'s'} to the next prize. Finish a game, win, get 5 in a row, beat a tricky fact or level up.</div>`:'<div class="note pznote">You won them all!</div>'}
    ${KINDS.map(k=>`<div class="label pzl">${KIND_LABEL[k]}</div><div class="pzgrid">${k==='cele'?tile('','Jump',true,!p.gear.cele,k):''}${ITEMS.filter(i=>i.kind===k).map(i=>tile(i.id,i.name,p.owned.includes(i.id),p.gear[k]===i.id,k)).join('')}</div>`).join('')}
    <button class="ghost" id="pdone" style="margin-top:14px">Close</button>`; };
  draw(); document.body.appendChild(m); animateItems(m);
  m.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; if(b.id==='pdone') return m.remove();
    if(b.classList.contains('lock')) return; const k=b.dataset.kind, id=b.dataset.id||null; if(!k) return;
    p.gear[k]=p.gear[k]===id?null:id; store.set(saved); tone(760,.05,'square',.035); const y=m.scrollTop; draw(); m.scrollTop=y; };
}
/* after a prize is taken: update whichever star display is showing */
function refreshStars(){ const b=$('#prizes'); if(!b) return; b.outerHTML=starButton(); $('#prizes').onclick=openPrizes; }
