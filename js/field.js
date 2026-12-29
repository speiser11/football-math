/* Football Math — field.js: Per-game state (G) and everything drawn on the field: formations, broadcast camera, players, play animations.
   Plain script (no modules): shares globals with the other js/ files. Load order is set in index.html. */

/* =========================================================
   GAME STATE
   ========================================================= */
let G={};
const T=()=>TEAMS[G.homeT], O=()=>TEAMS[G.awayT];
function newGame(){
  G={homeT:me().homeT, awayT:me().awayT, qLen:saved.qLen, pclock:saved.pclock,
     q:1, clock:saved.qLen, ot:false, home:0, away:0, pos:25, down:1, toGo:10,
     right:0, total:0, bursts:0, missed:[], redo:{easy:[],medium:[],hard:[]},
     offSide:'home', dir:1, lines:true, startStep:me().stepId};
  GAME++; ANIM=null; ACT=[]; FX=[]; BALL={segs:[{t0:0,t1:1,type:'ground',x:35,y:MIDY}]}; cam={x:40,y:MIDY,init:false};
  CELE=null; TRAIL=[]; LIVE=false; BITS=[]; TILE={}; G.wx=rollWeather();
}
function spotText(pos){ if(pos===50)return '50'; return pos<50?`${T().abbr} ${pos}`:`${O().abbr} ${100-pos}`; }
const ord=n=>['','1st','2nd','3rd','4th'][Math.max(1,Math.min(4,n))];

/* right/wrong per basic fact for the Coach's Corner: keys like "6x7", "5+8", "13-5", "42/6".
   Only facts with small numbers (a+b, a×b with a,b ≤ 12) — big problems aren't "facts". */
function factLog(p,ok){ const k=norm(p.key), m=k.match(/^(\d+)([+x\-\/])(\d+)$/); if(!m) return;
  const a=+m[1], b=+m[3], small= m[2]==='-'?a<=24&&b<=12 : m[2]==='/'?b<=12&&a/b<=12 : a<=12&&b<=12; if(!small) return;
  const f=me().facts[k]||[0,0]; f[ok?0:1]++; me().facts[k]=f; }

/* =========================================================
   FIELD + PLAYERS (canvas)
   ========================================================= */
const OFF_ROLES=['C','LG','RG','LT','RT','TE','QB','RB','WR1','WR2','WR3'];
const DEF_ROLES=['DE1','DT1','DT2','DE2','LB1','MLB','LB2','CB1','CB2','S1','S2'];
const OFF_POS={C:[-.7,0],LG:[-.9,-1.4],RG:[-.9,1.4],LT:[-1.1,-2.8],RT:[-1.1,2.8],TE:[-1.3,4.3],QB:[-4.5,0],RB:[-6.3,0],WR1:[-1,-17],WR2:[-1,16],WR3:[-1.5,-10]};
const KICK_POS={...OFF_POS,QB:[-7,0],RB:[-9.8,-1.8],WR1:[-1.3,-5.6],WR2:[-1.3,5.6],WR3:[-1.5,-7]};
const PUNT_POS={...OFF_POS,QB:[-14,0],RB:[-5.5,-1.2],WR1:[-1,-18],WR2:[-1,17],WR3:[-1.5,-6]};
const DEF_POS={DE1:[1,-4.2],DT1:[1,-1.4],DT2:[1,1.4],DE2:[1,4.2],LB1:[5,-4.5],MLB:[5,.5],LB2:[5,5],CB1:[6,-17],CB2:[6,16],S1:[13,-7],S2:[13,7]};
const DEF_KICK={...DEF_POS,CB1:[1.5,-6.5],CB2:[1.5,6.5],LB1:[2,-5.5],LB2:[2,5.5],S1:[8,-3],S2:[8,3]};
const DEF_PUNT={...DEF_POS,S1:[42,0],S2:[16,3]};

let ACT=[], FX=[], BALL={segs:[]}, ANIM=null, cam={x:40,y:MIDY,init:false};
const actor=(side,role)=>ACT.find(a=>a.side===side&&a.role===role);

async function setFormation(offSide,losPos,kind='normal',dur=650){
  resetMoves();
  const d=offSide==='home'?1:-1, X0=10+losPos;
  const op=kind==='kick'?KICK_POS:kind==='punt'?PUNT_POS:OFF_POS;
  const dp=kind==='kick'?DEF_KICK:kind==='punt'?DEF_PUNT:(offSide==='home'&&G.look&&typeof LOOK_POS!=='undefined'&&LOOK_POS[G.look])?LOOK_POS[G.look]:DEF_POS;
  const first=!ACT.length;
  if(first){ for(const s of ['home','away']) for(let i=0;i<11;i++) ACT.push({side:s,i,x:0,y:MIDY,face:0,kf:null}); }
  let maxD=0;
  ACT.forEach(a=>{ const isOff=a.side===offSide; a.role=isOff?OFF_ROLES[a.i]:DEF_ROLES[a.i];
    const [dx,dy]=(isOff?op:dp)[a.role]; a.tx=clampX(X0+d*dx); a.ty=clampY(MIDY+dy);
    a.baseFace=isOff?(d>0?0:Math.PI):(d>0?Math.PI:0); a.jump=false;
    if(first){a.x=a.tx;a.y=a.ty;a.face=a.baseFace;}
    maxD=Math.max(maxD,Math.hypot(a.x-a.tx,a.y-a.ty)); });
  G.offSide=offSide; G.dir=d;
  const b=ballAt(1);
  if(first||maxD<.3||dur===0){ ACT.forEach(a=>{a.x=a.tx;a.y=a.ty;a.face=a.baseFace;a.kf=null}); BALL.segs=[{t0:0,t1:1,type:'ground',x:X0,y:MIDY}]; return; }
  BALL.segs=[{t0:0,t1:1,type:'fly',x0:b.x,y0:b.y,x1:X0,y1:MIDY,h:1.2}];
  ACT.forEach(a=>{a.kf=[[0,a.x,a.y],[1,a.tx,a.ty]]});
  await runAnim(dur);
  ACT.forEach(a=>a.face=a.baseFace);
}

function runAnim(dur,events=[]){ return new Promise(res=>{ ANIM={start:performance.now(),dur,t:0,events:events.map(e=>({...e,done:false})),res}; }); }
function kfAt(kf,t){ if(t<=kf[0][0]) return {x:kf[0][1],y:kf[0][2]}; for(let i=0;i<kf.length-1;i++){ if(t<=kf[i+1][0]){ const span=(kf[i+1][0]-kf[i][0])||1, u=(t-kf[i][0])/span; return {x:lerp(kf[i][1],kf[i+1][1],u), y:lerp(kf[i][2],kf[i+1][2],u)}; } } const l=kf[kf.length-1]; return {x:l[1],y:l[2]}; }
function ballAt(t){
  const segs=BALL.segs; if(!segs||!segs.length) return {x:60,y:MIDY,h:0};
  let s=segs.find(s=>t>=s.t0&&t<=s.t1)||segs[segs.length-1];
  if(s.type==='hold'){ const a=s.a; return {x:a.x+Math.cos(a.face)*.45, y:a.y+Math.sin(a.face)*.45, h:.4, holder:a, punter:s.punter}; }
  if(s.type==='fly'){ const u=Math.max(0,Math.min(1,(t-s.t0)/((s.t1-s.t0)||1))); return {x:lerp(s.x0,s.x1,u), y:lerp(s.y0,s.y1,u), h:lerp(s.z0||0,s.z1||0,u)+4*s.h*u*(1-u), fly:true}; }
  return {x:s.x,y:s.y,h:0};
}
const lerpAngle=(a,b,t)=>{let d=((b-a+Math.PI*3)%(Math.PI*2))-Math.PI; return a+d*t;};
function addFX(x,y,text,kind='boom'){FX.push({x,y,text,kind,t0:performance.now(),dur:kind==='boom'?700:1300});}

function frame(now){
  requestAnimationFrame(frame);
  const cv=document.getElementById('cv'); if(!cv) return;
  if(ANIM){
    const t=Math.min(1,(now-ANIM.start)/ANIM.dur); ANIM.t=t;
    ACT.forEach(a=>{ if(!a.kf) return; const p=kfAt(a.kf,t); const dx=p.x-a.x, dy=p.y-a.y; if(Math.hypot(dx,dy)>.015) a.face=lerpAngle(a.face,Math.atan2(dy,dx),.25); a.x=p.x; a.y=p.y; });
    ACT.forEach(a=>{ if(a.lock!=null) a.face=a.lock; });   // QB keeps his eyes downfield while he drops back
    ANIM.events.forEach(e=>{ if(!e.done&&t>=e.t){e.done=true; try{e.fn()}catch(err){}} });
    if(t>=1){ const res=ANIM.res; const b=ballAt(1); const last=BALL.segs[BALL.segs.length-1];
      BALL.segs = (last&&last.type==='hold')?[{t0:0,t1:1,type:'hold',a:last.a}]:[{t0:0,t1:1,type:'ground',x:b.x,y:b.y}];
      ACT.forEach(a=>a.kf=null); ANIM=null; setTimeout(res,220); }
  }
  draw(cv,now);
}
requestAnimationFrame(frame);


/* =========================================================
   BROADCAST CAMERA: perspective field, upright players
   ========================================================= */
const OFF_NUMS={C:62,LG:66,RG:64,LT:71,RT:77,TE:87}, DEF_NUMS={DE1:97,DT1:91,DT2:95,DE2:99,LB1:54,MLB:50,LB2:52,CB1:24,CB2:21,S1:30,S2:33};
function jerseyNum(a){
  const team=a.side==='home'?G.homeT:G.awayT, R=RS(team);
  if(a.side===G.offSide){
    if(a.role==='QB') return R.QB[0]; if(a.role==='RB') return R.RB[0];
    if(a.role==='WR1') return R.WR[0][0]; if(a.role==='WR2') return R.WR[1][0]; if(a.role==='WR3') return R.WR[2][0];
    return OFF_NUMS[a.role]??'';
  }
  return DEF_NUMS[a.role]??'';
}
/* slow device? If frames keep taking too long, draw at a lower resolution, then with less weather */
let RES=2, FEW=false, SLOW={t:0,ms:16,n:0};
function watchSpeed(now){ const d=now-SLOW.t; SLOW.t=now; if(d>250) return; SLOW.ms=SLOW.ms*.95+d*.05; if(SLOW.ms>30){ if(++SLOW.n>90){ SLOW.n=0; SLOW.ms=16; if(RES>1) RES=RES>1.5?1.5:1; else FEW=true; } } else SLOW.n=0; }
const POST_W=5;   // half the width of the goal posts in yards (real ones are 3.1; wider reads better on a small screen)
const TURF={night:['#226b2e','#1d5f28'],roof:['#2b7a37','#256d30'],day:['#3c9a45','#338c3c'],sunset:['#4a7f35','#41732e'],snow:['#e8eff4','#dde7ee'],rain:['#1d5330','#194a2a']};
const FONT=(w,px)=>`${w} ${px}px 'Saira Condensed', sans-serif`;
function draw(cv,now){
  watchSpeed(now);
  const dpr=Math.min(RES,window.devicePixelRatio||1), W=cv.clientWidth, H=cv.clientHeight; if(!W) return;
  if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr);}
  const ctx=cv.getContext('2d'), home=T(), away=O(), wx=G.wx||'night', snow=wx==='snow';
  // camera: Y() squeezes the field into perspective, S(y) = pixels per yard at that depth, X() slides with the ball
  const H0=H*.31, fBot=H*1.04, Y0w=-2.5, Y1w=FW+2.5, viewNear=W<600?34:52, Sn=W/viewNear, Sf=Sn*.58;
  const dep=y=>(y-Y0w)/(Y1w-Y0w), S=y=>Sf+(Sn-Sf)*dep(y), Y=y=>H0+dep(y)*(fBot-H0), Vy=(fBot-H0)/(Y1w-Y0w);
  const b=ballAt(ANIM?ANIM.t:1);
  let tx=b.x+G.dir*(ANIM?3:9);
  tx=Math.max(viewNear/2-8,Math.min(128-viewNear/2,tx));
  if(!cam.init){cam.x=tx;cam.init=true;}
  cam.x+=(tx-cam.x)*(ANIM?.08:.05);
  const X=(x,y)=>W/2+(x-cam.x)*S(y);
  const quad=(x0,x1,y0,y1,fill)=>{ ctx.beginPath(); ctx.moveTo(X(x0,y0),Y(y0)); ctx.lineTo(X(x1,y0),Y(y0)); ctx.lineTo(X(x1,y1),Y(y1)); ctx.lineTo(X(x0,y1),Y(y1)); ctx.closePath(); ctx.fillStyle=fill; ctx.fill(); };
  const line=(x0,y0,x1,y1)=>{ ctx.beginPath(); ctx.moveTo(X(x0,y0),Y(y0)); ctx.lineTo(X(x1,y1),Y(y1)); ctx.stroke(); };
  const oval=(x,y,rx,ry)=>{ ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,6.29); ctx.fill(); };
  // text painted flat on the grass
  const paint=(txt,x,y,font,rot,squash,fill,edge)=>{ const sc=S(y); ctx.save(); ctx.translate(X(x,y),Y(y)); ctx.scale(1,Vy/sc*squash); ctx.rotate(rot); ctx.font=font(sc); ctx.textAlign='center'; ctx.textBaseline='middle'; if(edge){ ctx.lineWidth=.5*sc; ctx.strokeStyle=edge; ctx.strokeText(txt,0,0); } ctx.fillStyle=fill; ctx.fillText(txt,0,0); ctx.restore(); };
  // celebrations zoom in on the scorer and ease back out; big hits shake the picture
  const party=celeOn(now); cam.z=(cam.z||1)+((party?CELES[CELE.id].zoom:1)-(cam.z||1))*.07; if(party) cam.f=CELE.lead;
  { const sh=now<SHAKE?(SHAKE-now)/60:0; let z=1, ox=Math.sin(now*.9)*sh, oy=Math.cos(now*1.3)*sh;
    if(cam.z>1.005&&cam.f){ z=cam.z; const fx=X(cam.f.x,cam.f.y), fy=Y(cam.f.y)-1.6*S(cam.f.y); ox=Math.max(W-W*z,Math.min(0,W/2-fx*z)); oy=Math.max(H-H*z,Math.min(0,H*.5-fy*z)); }
    ctx.setTransform(dpr*z,0,0,dpr*z,dpr*ox,dpr*oy); }
  drawStadium(ctx,W,H0,now,cam.x*Sf);
  // turf
  quad(-40,160,Y0w,Y1w+2,TURF[wx][0]); for(let x=10;x<110;x+=10) quad(x,x+5,0,FW,TURF[wx][1]);
  for(let i=0;i<130;i++){ const x=rnd(i)*120, y=rnd(i+500)*FW, px=X(x,y); if(px<0||px>W) continue; const s=S(y)*(.5+rnd(i+2)); ctx.fillStyle=snow?(i%5?'rgba(255,255,255,.8)':'rgba(60,120,70,.35)'):i%2?'rgba(255,255,255,.05)':'rgba(0,0,0,.1)'; oval(px,Y(y),s*(snow?.9:.35),s*(snow?.2:.07)); }
  ctx.globalAlpha=snow?.6:1; quad(0,10,0,FW,home.c1); quad(110,120,0,FW,away.c1); ctx.globalAlpha=1;
  for(const [cx,t,rot] of [[5,home,-1],[115,away,1]]) if(Math.abs(X(cx,MIDY)-W/2)<W/2+200) paint(t.name.toUpperCase(),cx,MIDY,s=>FONT(900,3.6*s),rot*Math.PI/2,1.6,(t.c2==='#000000'||t.c2===t.c1)?'#ffffff':t.c2);
  if(snow){ for(let x=10;x<=110;x+=5) quad(x-.42,x+.42,0,FW,'#2f7a3c'); quad(0,120,-.9,.5,'#2f7a3c'); quad(0,120,FW-.5,FW+.7,'#2f7a3c'); }   // the crew shoveled the lines
  if(wx==='rain') for(let i=0;i<16;i++){ const x=6+rnd(i+30)*108, y=3+rnd(i+44)*47, s=S(y); ctx.fillStyle='rgba(150,180,210,.28)'; oval(X(x,y),Y(y),s*(1.4+rnd(i)*2.2),s*.32); ctx.fillStyle='rgba(225,238,255,.25)'; oval(X(x,y)-s*.4,Y(y)-s*.06,s*.8,s*.09); }
  // lines
  ctx.strokeStyle='rgba(255,255,255,.92)';
  for(let x=10;x<=110;x+=5){ ctx.lineWidth=(x===10||x===110)?2.8:1.5; line(x,0,x,FW); }
  ctx.lineWidth=3; line(0,0,120,0); line(0,FW,120,FW); line(0,0,0,FW); line(120,0,120,FW);
  if(!snow){ ctx.lineWidth=1; ctx.strokeStyle='rgba(255,255,255,.65)'; ctx.beginPath(); for(let x=11;x<110;x++){ if((x-10)%5===0) continue; for(const hy of [.7,23.58,29.73,FW-.7]){ ctx.moveTo(X(x,hy-.35),Y(hy-.35)); ctx.lineTo(X(x,hy+.35),Y(hy+.35)); } } ctx.stroke(); }
  for(let yd=10;yd<=90;yd+=10) for(const ny of [FW-8.5,8.5]){ const px=X(10+yd,ny); if(px>-60&&px<W+60) paint(yd<=50?yd:100-yd,10+yd,ny,s=>FONT(800,2.4*s),0,1.5,'rgba(255,255,255,.88)',snow&&'#2f7a3c'); }
  // midfield logo
  { const sc=S(MIDY); ctx.globalAlpha=snow?.55:.9; ctx.fillStyle=home.c1; oval(X(60,MIDY),Y(MIDY),4.2*sc,4.2*Vy); ctx.lineWidth=3; ctx.strokeStyle=home.c2; ctx.stroke(); ctx.globalAlpha=1; paint(home.abbr,60,MIDY,s=>FONT(900,2.3*s),0,1.4,home.c2==='#000000'?'#fff':home.c2); }
  // light on the field
  if(wx==='night'){ const g=ctx.createRadialGradient(W/2,H*.6,W*.1,W/2,H*.6,W*.7); g.addColorStop(0,'rgba(235,245,255,.13)'); g.addColorStop(1,'rgba(0,0,20,.3)'); ctx.fillStyle=g; ctx.fillRect(0,H0,W,H); }
  if(wx==='sunset'){ const g=ctx.createLinearGradient(W,H0,0,H); g.addColorStop(0,'rgba(255,170,70,.3)'); g.addColorStop(1,'rgba(50,20,80,.3)'); ctx.fillStyle=g; ctx.fillRect(0,H0,W,H); }
  // scrimmage + first down
  if(!ANIM && G.lines && G.offSide==='home'){ const mark=(x,c)=>{ ctx.strokeStyle=c; ctx.globalAlpha=.3; ctx.lineWidth=10; line(x,0,x,FW); ctx.globalAlpha=1; ctx.lineWidth=4; line(x,0,x,FW); };
    mark(10+G.pos,'#3fa9f5'); if(100-G.pos>G.toGo) mark(10+G.pos+G.toGo,'#ffd23f'); }
  // pylons + goal posts
  for(const x of [0,10,110,120]) for(const y of [0,FW]){ const s=S(y); ctx.fillStyle='#ff6a13'; ctx.fillRect(X(x,y)-.14*s,Y(y)-.8*s,.28*s,.8*s); }
  // goal posts stand on the end line and face the field: the crossbar runs across it (y), with the stem set back behind.
  // The near upright is drawn after the ball, so a good kick passes between the two. Both are turned a little toward the camera (k), or they'd look like one pole.
  const post=(gx,near)=>{ const px=X(gx,MIDY); if(px<-160||px>W+160) return; const o=gx?1:-1, up=(x,y,h)=>[X(x,y),Y(y)-h*S(y)], F=MIDY-POST_W, N=MIDY+POST_W, k=o*2.1, BAR=3.3, TOP=9.6;
    const path=near?[[up(gx+k,N,BAR),up(gx+k,N,TOP)]]:[[up(gx+o*3.6,MIDY,0),up(gx+o*3.6,MIDY,BAR-1.5),up(gx+o*2.6,MIDY,BAR-.5),up(gx,MIDY,BAR)],[up(gx-k,F,TOP),up(gx-k,F,BAR),up(gx+k,N,BAR)]];
    ctx.lineCap=ctx.lineJoin='round'; for(const [w,c] of [[.5,'rgba(0,0,0,.45)'],[.32,'#ffd23f']]){ ctx.strokeStyle=c; ctx.lineWidth=w*S(MIDY); ctx.beginPath(); for(const l of path) l.forEach((q,n)=>n?ctx.lineTo(...q):ctx.moveTo(...q)); ctx.stroke(); } ctx.lineCap='butt'; ctx.lineJoin='miter'; };
  post(0); post(120);
  drawBench(ctx,W,X(BENCH_X,-1.3),Y(-1.3),S(-1.3),now);
  // won prizes: ball trail, and whatever the celebration draws behind the players
  { const id=G.offSide==='home'&&me().gear.ball; TRAIL=TRAIL.filter(q=>now-q.t<TRAIL_MS);
    if(id&&LIVE&&ANIM){ const l=TRAIL[TRAIL.length-1], h=b.holder?1.5:b.h*.9+.15; if(l&&Math.hypot(l.x-b.x,l.y-b.y)>7) TRAIL=[]; if(!l||Math.hypot(l.x-b.x,l.y-b.y,l.h-h)>.12) TRAIL.push({x:b.x,y:b.y,h,t:now}); }
    if(id&&TRAIL.length) drawTrail(ctx,id,TRAIL.map(q=>({x:X(q.x,q.y),y:Y(q.y)-q.h*S(q.y),u:S(q.y),age:(now-q.t)/TRAIL_MS})),now); }
  const scene=layer=>{ const c=CELE&&CELES[CELE.id][layer]; if(!c||!party) return; const l=CELE.lead, ms=now-CELE.t0; ctx.save(); ctx.translate(X(l.x,l.y),Y(l.y)); c(ctx,c01(ms/CELE.dur),ms/1000,S(l.y)); ctx.restore(); };
  scene('back');
  // players (far first)
  const holder=b.holder;
  [...ACT].sort((p,q)=>p.y-q.y).forEach(a=>{ const px=X(a.x,a.y); if(px<-60||px>W+60) return; drawPlayer(ctx,a,px,Y(a.y),S(a.y),now,a===holder&&!party); });
  scene('front');
  // loose ball
  if(!holder){ const sc=S(b.y), bx=X(b.x,b.y), by=Y(b.y), q=1+b.h*.04; ctx.fillStyle='rgba(0,0,0,.35)'; oval(bx,by,.35*sc,.12*sc);
    ctx.save(); ctx.translate(bx,by-(b.h*.9+(b.fly?0:.15))*sc); ctx.rotate(b.fly?(G.dir>0?-.25:.25)+Math.sin(now/50)*.15:0); ctx.fillStyle='#8b4a1c'; ctx.strokeStyle='#2c1404'; ctx.lineWidth=1.5; oval(0,0,.46*sc*q,.27*sc*q); ctx.stroke(); ctx.strokeStyle='#fff'; ctx.beginPath(); ctx.moveTo(-.16*sc,0); ctx.lineTo(.16*sc,0); ctx.stroke(); ctx.restore(); }
  post(0,true); post(120,true);
  // turf kicked up by a tackle
  BITS=BITS.filter(q=>now-q.t<900); for(const q of BITS){ const s=(now-q.t)/1000, h=Math.max(0,q.vh*s-9*s*s), u=S(q.y), z=(.1+q.r*.14)*u; ctx.globalAlpha=1-s/.9; ctx.fillStyle=snow?'#fff':wx==='rain'?'#b9d3ea':q.r>.6?'#5a3d20':'#4faa55'; ctx.fillRect(X(q.x+q.vx*s,q.y)-z/2,Y(q.y)-h*u-z/2,z,z); } ctx.globalAlpha=1;
  // words over the play ("SACK!")
  FX=FX.filter(f=>now-f.t0<f.dur);
  for(const f of FX) if(f.text){ const age=(now-f.t0)/f.dur, sc=S(f.y), px=X(f.x,f.y), yy=Y(f.y)-sc*3.6-age*sc*1.5; ctx.save(); ctx.globalAlpha=1-Math.max(0,age-.6)/.4; ctx.font=FONT(900,Math.max(18,2.2*sc)); ctx.textAlign='center'; ctx.lineWidth=5; ctx.strokeStyle='#000'; ctx.strokeText(f.text,px,yy); ctx.fillStyle='#ffd23f'; ctx.fillText(f.text,px,yy); ctx.restore(); }
  ctx.setTransform(dpr,0,0,dpr,0,0); drawWeather(ctx,W,H,H0,now,FEW);
}

/* =========================================================
   PLAY ANIMATIONS
   spec.kind: run | pass | bomb | inc | int | sack | fg | punt
   ========================================================= */
async function animPlay(side,losPos,spec){
  const form=spec.kind==='fg'?'kick':spec.kind==='punt'?'punt':'normal';
  await setFormation(side,losPos,form);
  await wait(250);
  const d=side==='home'?1:-1, X0=10+losPos, Y0=MIDY, offS=side, defS=side==='home'?'away':'home';
  const Of=ro=>actor(offS,ro), Df=ro=>actor(defS,ro);
  ACT.forEach(a=>a.kf=[[0,a.x,a.y]]);
  const K=(a,t,x,y)=>{ const l=a.kf[a.kf.length-1]; a.kf.push([Math.max(t,l[0]+.001),clampX(x),clampY(y)]); };
  const kind=spec.kind, g=spec.gain||0, td=!!spec.td;
  const ezX=side==='home'?113:7, endX=td?ezX:X0+d*g;
  const QB=Of('QB'), RB=Of('RB');
  let E, segs, ev=[{t:.03,fn:hut},{t:.03,fn:()=>act(Of('C'),'snap')}], dur=2700, out={};
  const happy=side==='home'; // home crowd cheers when the home team does well
  const nearestDef=y=>['CB1','CB2','S1','S2'].map(Df).sort((p,q)=>Math.abs(p.y-y)-Math.abs(q.y-y))[0];

  if(kind==='run'){
    const cut=pick([-2.4,2.4,-1.2,1.2]), short=!td&&g<=2, tE=td?.95:short?.58:.88;
    const hx=QB.x-d*.4;
    K(QB,.1,QB.x,QB.y); K(QB,.2,hx,Y0+(cut>0?-.6:.6)); K(QB,.55,hx-d*1.5,Y0+(cut>0?-2:2));
    K(RB,.1,RB.x,RB.y); K(RB,.21,hx,Y0+(cut>0?.7:-.7)); K(RB,.4,X0+d*.8,Y0+cut);
    const ey=clampY(Y0+cut+r(-3,3)); K(RB,tE,endX,ey); if(!td) K(RB,Math.min(1,tE+.08),endX+d*.6,ey);
    segs=[{t0:0,t1:.2,type:'hold',a:QB},{t0:.2,t1:1,type:'hold',a:RB}];
    const Tk=Df(short?pick(['DT1','DT2']):'MLB'); K(Tk,.12,Tk.x,Tk.y); K(Tk,tE,td?endX-d*4:endX+d*.9,ey+(td?2:.4));
    E={x:endX,y:ey,t:tE}; out.carrier=RB;
    ev.push({t:.15,fn:()=>act(QB,'hand')});
    ev.push({t:.21,fn:()=>nz({dur:.05,type:'bandpass',f:900,q:2,v:.2,a:.002})});
    if(!short) ev.push({t:.45,fn:()=> happy? roar(g>=10||td?1.15:.65,1.9) : (g>=10?ooh():null)});
    if(!td) ev.push({t:tE,fn:()=>{hit(short?1.35:.9+g/25); tackle(RB,short?1.35:1); addFX(endX,ey,short?'STUFFED':''); if(short){ happy?aww():roar(1,1.6); }}});
    dur=short?2200:2700;
  }
  else if(kind==='pass'||kind==='bomb'||kind==='inc'||kind==='int'){
    const bomb=kind==='bomb'||spec.deep, drop=bomb?5:3, thT=.36, cT=bomb?.72:.6;
    QB.lock=QB.baseFace;
    K(QB,.1,QB.x,QB.y); K(QB,.3,QB.x-d*drop,Y0); const qx=QB.x-d*drop, hand={x0:qx+d*.3,y0:Y0,z0:2.8};   // the ball leaves from over his head
    const W=Of(spec.target||pick(bomb?['WR1','WR2']:['WR1','WR2','WR3','TE']));
    let cd; if(kind==='inc'||kind==='int') cd=bomb?r(18,28):r(8,13); else { const yac=td?r(0,3):bomb?r(2,5):r(1,3); cd=Math.max(3,g-yac); }
    cd=Math.min(cd,Math.abs((side==='home'?118:2)-X0));
    const cx=X0+d*cd, cy=clampY(W.y+(Y0-W.y)*.4+r(-2,2));
    K(W,.1,W.x,W.y); K(W,cT,cx,cy);
    const Cv=nearestDef(W.y); K(Cv,.1,Cv.x,Cv.y);
    const fh=bomb?9:3.5;
    if(kind==='inc'){
      const lx=cx+d*2.5, ly=clampY(cy+pick([-2,2]));
      K(W,cT+.12,cx+d*2.5,cy); K(Cv,cT,cx+d*.8,cy+.8); K(Cv,cT+.12,cx+d*1.6,cy+1.2);
      segs=[{t0:0,t1:thT,type:'hold',a:QB},{t0:thT,t1:cT+.04,type:'fly',...hand,x1:lx,y1:ly,h:fh},{t0:cT+.04,t1:1,type:'ground',x:lx,y:ly}];
      E={x:cx,y:cy,t:cT}; ev.push({t:thT,fn:()=>whoosh(bomb?.6:.3)}); ev.push({t:cT,fn:()=>{addFX(cx,cy,'NO GOOD','text'); thwack(); happy?aww():roar(1,1.6);}}); dur=bomb?2900:2500;
    } else if(kind==='int'){
      const ix=cx-d*1, iy=cy; K(Cv,cT,ix,iy); const rx=ix-d*12, ry=clampY(iy+r(-4,4)); K(Cv,.95,rx,ry);
      K(W,cT+.1,cx,cy); K(W,.95,rx+d*1.3,ry+.5);
      segs=[{t0:0,t1:thT,type:'hold',a:QB},{t0:thT,t1:cT,type:'fly',...hand,x1:ix,y1:iy,z1:2.6,h:fh},{t0:cT,t1:1,type:'hold',a:Cv}];
      E={x:rx,y:ry,t:.95}; out.carrier=Cv; out.intPos=rx-10;
      ev.push({t:thT,fn:()=>whoosh(.4)}); ev.push({t:cT,fn:()=>{thwack(); if(happy) aww(); else {roar(1.4,2.6); horn();} addFX(ix,iy,'PICKED!','text');}}); ev.push({t:.95,fn:()=>{hit(1.1); tackle(Cv,1.1);}}); dur=3300;
    } else {
      const ey=clampY(cy+r(-3,3)); K(W,.93,endX,ey); if(!td) K(W,1,endX+d*.5,ey);
      K(Cv,cT,cx+d*1.6,cy+1.2); K(Cv,.93,td?endX-d*4:endX+d*.9,ey+.5);
      segs=[{t0:0,t1:thT,type:'hold',a:QB},{t0:thT,t1:cT,type:'fly',...hand,x1:cx,y1:cy,z1:2.6,h:fh},{t0:cT,t1:1,type:'hold',a:W}];
      E={x:endX,y:ey,t:.93}; out.carrier=W;
      ev.push({t:thT,fn:()=>whoosh(bomb?.65:.3)}); if(bomb&&happy) ev.push({t:thT+.04,fn:()=>crowdVowel('ah',.7,1.3,false)});
      ev.push({t:cT,fn:()=>{thwack(); happy? roar(bomb||td?1.35:.9,2.2) : (bomb?aww():ooh());}}); if(!td) ev.push({t:.93,fn:()=>{hit(bomb?1.2:1); tackle(W,bomb?1.2:1);}});
      dur=bomb?3400:2900;
    }
    ev.push({t:thT-THROW_AT/dur,fn:()=>act(QB,'throw')});
    if(kind!=='int') ev.push({t:cT-230/dur,fn:()=>act(W,'reach')}); if(kind==='int'||kind==='inc') ev.push({t:cT-200/dur,fn:()=>act(Cv,'reach')});
  }
  else if(kind==='sack'){
    QB.lock=QB.baseFace;
    const loss=-g, qd=X0-d*(loss-1), sx=X0-d*loss;
    K(QB,.1,QB.x,QB.y); K(QB,.32,qd,Y0); K(QB,.5,qd,Y0); K(QB,.62,sx,Y0+.5);
    const R=Df(pick(['DE1','DE2'])); K(R,.12,R.x,R.y); K(R,.5,qd+d*.9,Y0+(R.y<Y0?-.6:.6)); K(R,.62,sx+d*.7,Y0);
    segs=[{t0:0,t1:1,type:'hold',a:QB}]; E={x:sx,y:Y0,t:.55}; out.carrier=QB;
    ev.push({t:.52,fn:()=>{hit(1.5); tackle(QB,1.5,true); addFX(qd,Y0,'SACK!','text'); happy?aww():roar(1.3,2.2);}}); dur=2300;
  }
  else if(kind==='fg'){
    const H=QB, Kk=RB, hx=H.x;
    K(Kk,.08,Kk.x,Kk.y); K(Kk,.26,hx-d*.6,Y0-.4); K(Kk,.38,hx+d*.8,Y0-.1);
    const postX=side==='home'?120:0, x0=hx+d*.3, clang=!spec.good&&Math.random()<.6;
    segs=[{t0:0,t1:.06,type:'ground',x:X0,y:Y0},{t0:.06,t1:.16,type:'fly',x0:X0,y0:Y0,x1:hx,y1:Y0,h:.4},{t0:.16,t1:.27,type:'ground',x:x0,y:Y0}];
    // [end of the flight, height there, how high it arcs], then where it comes down. A miss has to look like one from the side: off the post, or short of it.
    const fly=(x1,y1,z1,h,x2,y2,t1)=>segs.push({t0:.27,t1,type:'fly',x0,y0:Y0,x1,y1,h,z1},{t0:t1,t1:.93,type:'fly',x0:x1,y0:y1,x1:x2,y1:y2,h:0,z0:z1},{t0:.93,t1:1,type:'ground',x:x2,y:y2});
    if(spec.good){ const x1=postX+d*6, ly=Y0+r(-10,10)/10, u=1-6/Math.abs(x1-x0); fly(x1,ly,4,(8-4*u)/(4*u*(1-u)),x1+d*.8,ly,.85); }   // arc set so it clears the crossbar from any distance
    else if(clang) fly(postX-d*2.1,MIDY-POST_W,8,8,postX-d*8,MIDY-1,.79);
    else fly(postX-d*6,Y0+r(-1,2),0,11,postX-d*4.5,Y0+1,.8);
    E={x:X0,y:Y0,t:.5}; ev=[{t:.06,fn:()=>nz({dur:.05,type:'bandpass',f:900,q:2,v:.2,a:.002})},{t:.27,fn:boot},{t:.8,fn:()=>{ if(spec.good){ if(happy){roar(1.1,2); horn();} else aww(); addFX(postX-d*7,MIDY,'GOOD!','text');} else { happy?aww():roar(1,1.6); addFX(postX-d*14,MIDY,'NO GOOD','text');} }}];
    if(clang) ev.push({t:.79,fn:()=>hit(.6)});
    dur=Math.max(2600,1800+Math.abs(postX-X0)*30);
    ev.push({t:.02,fn:()=>act(Of('C'),'snap')},{t:.05,fn:()=>act(H,'kneel')},{t:.27-KICK_AT/dur,fn:()=>act(Kk,'kick')});
  }
  else if(kind==='punt'){
    const P=QB, land=10+spec.land, Rt=Df('S1');
    K(Rt,.1,Rt.x,Rt.y); K(Rt,.85,land,Y0+1); K(Rt,1,land-d*3,Y0+1.5);
    for(const ro of ['WR1','WR2']){ const w=Of(ro); K(w,.1,w.x,w.y); K(w,.88,land-d*3,Y0+(w.y<Y0?-3:3)); }
    segs=[{t0:0,t1:.05,type:'ground',x:X0,y:Y0},{t0:.05,t1:.18,type:'fly',x0:X0,y0:Y0,x1:P.x,y1:Y0,z0:.3,z1:1.4,h:.4},{t0:.18,t1:.3,type:'hold',a:P,punter:true},{t0:.3,t1:.85,type:'fly',x0:P.x+d*.5,y0:Y0,x1:land,y1:Y0+1,z0:.7,z1:1.6,h:15},{t0:.85,t1:1,type:'hold',a:Rt}];
    E={x:land,y:Y0,t:.85}; ev=[{t:.3,fn:boot},{t:.98,fn:()=>{hit(.7); tackle(Rt,.6);}},{t:.04,fn:()=>act(Of('C'),'snap')},{t:.3-KICK_AT/3300,fn:()=>act(P,'punt')},{t:.85-200/3300,fn:()=>act(Rt,'reach')}]; dur=3300;
  }
  // everyone else
  ACT.forEach(a=>{ if(a.kf.length>1) return; const sx=a.x, sy=a.y, isOff=a.side===offS;
    if(isOff){
      if(form!=='normal'){ K(a,.12,sx,sy); K(a,1,sx+d*.6,sy); return; }
      if(['C','LG','RG','LT','RT','TE'].includes(a.role)){K(a,.1,sx,sy); K(a,.35,sx+d,sy); K(a,1,sx+d*1.6,sy);}
      else if(a.role.startsWith('WR')){K(a,.1,sx,sy); K(a,.7,sx+d*12,sy+(Y0-sy)*.15); K(a,1,sx+d*14,sy+(Y0-sy)*.2);}
      else if(a.role==='RB'){K(a,.1,sx,sy); K(a,.3,sx+d*1.5,sy-1.6);}
    } else {
      if(/^D[ET]/.test(a.role)){K(a,.1,sx,sy); K(a,.35,sx-d*.5,sy); K(a,1,sx+(E.x-sx)*.25,sy+(E.y-sy)*.25);}
      else {K(a,.12,sx,sy); K(a,E.t,sx+(E.x-sx)*.55,sy+(E.y-sy)*.55); K(a,1,sx+(E.x-sx)*.7,sy+(E.y-sy)*.7);}
    }
  });
  // shotgun snap before the QB has it (kicks and punts bring their own)
  if(form==='normal'){ segs[0]={...segs[0],t0:.11}; segs.unshift({t0:0,t1:.04,type:'ground',x:X0,y:Y0},{t0:.04,t1:.11,type:'fly',x0:X0,y0:Y0,x1:QB.x+d*.4,y1:QB.y,z0:.3,z1:1.4,h:.2}); }
  BALL.segs=segs;
  LIVE=true; await runAnim(dur,ev); LIVE=false;
  return out;
}
function confetti(){const t=T()||TEAMS[me().homeT], cols=[t.c1,t.c2,'#ffd23f','#fff']; for(let i=0;i<70;i++){const c=document.createElement('div'); c.className='confetti'; c.style.left=Math.random()*100+'vw'; c.style.background=pick(cols); c.style.animationDuration=(1.5+Math.random()*1.8)+'s'; c.style.animationDelay=Math.random()*.4+'s'; document.body.appendChild(c); setTimeout(()=>c.remove(),4000);}}
