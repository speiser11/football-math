/* Football Math — bodies.js: how a player looks and moves: body drawing, running, stances, throws, kicks, tackles.
   Plain script (no modules): shares globals with the other js/ files. Load order is set in index.html. */

/* =========================================================
   PLAYER BODY. Units are u (≈ 1 yard on screen, a player is ~2.7u tall), feet at 0,0, facing right (dir -1 mirrors).
   Limb angles are radians from straight down: + is forward, 3.14 is straight up, - is behind.
   legs: [thigh, knee bend] near, far.   armN / armF: [upper arm, forearm] near, far.
   ========================================================= */
const BODY={head:.41, leg:.52, tor:.88, sh:.58, wa:.33, limb:.23, arm:.4, ink:.07};
const SKIN=['#8d5a3a','#6b4028','#c98d62','#e0ac86','#4f2f1f'], INK='rgba(8,10,18,.85)';
const mixCol=(a,b,t)=>{ const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)), A=p(a), B=p(b); return '#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join(''); };
const SHADE={}; const shade=c=>SHADE[c]||(SHADE[c]=mixCol(c,'#000000',.28));   // far-side arm and leg

function drawBody(c,u,o){
  const B=BODY, K=o.col, from=(p,a,l)=>[p[0]+Math.sin(a)*l,p[1]+Math.cos(a)*l];
  const path=pts=>{ c.beginPath(); pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); };
  const between=(p,q,t)=>[lerp(p[0],q[0],t),lerp(p[1],q[1],t)];
  const stroke=(pts,w,col)=>{ path(pts); c.lineWidth=w; c.strokeStyle=col; c.stroke(); };
  const limb=(pts,w,col)=>{ stroke(pts,w+B.ink*2,INK); stroke(pts,w,col); };
  const feet=o.legs.map(([a,b])=>{ const k=from([0,0],a,B.leg); return [k,from(k,a-b,B.leg)]; });
  const hip=-Math.max(feet[0][1][1],feet[1][1][1])-.07;                       // lowest foot always touches the ground
  c.save();
  if(o.rot){ const m=o.fromFeet?0:1.2*u; c.translate(0,-m); c.rotate(o.rot); c.translate(0,m); }
  c.scale(o.dir*u,u); c.lineCap='round'; c.lineJoin='round';
  const lx=Math.sin(o.lean), ly=Math.cos(o.lean), at=(x,y)=>[x*ly+lx*y, hip-ly*y+x*lx];   // point on the leaning torso
  const leg=(i,far)=>{ const x=far?.1:-.1, k=[feet[i][0][0]+x,feet[i][0][1]+hip], f=[feet[i][1][0]+x,feet[i][1][1]+hip], d=far?shade:v=>v;
    limb([[x,hip],k,f],B.limb,d(K.pants)); stroke([between(k,f,.45),f],B.limb*.92,d(K.sock));
    c.fillStyle='#14161c'; c.beginPath(); c.ellipse(f[0]+.09,f[1]+.01,.2,.095,0,0,6.29); c.fill(); };
  const arm=(x,[a,f],far)=>{ const s=at(x,B.tor*.8), e=from(s,a,B.arm), h=from(e,f,B.arm), d=far?shade:v=>v;
    limb([s,e,h],B.limb*.78,d(K.skin)); stroke([s,between(s,e,.7)],B.limb*1.12,d(K.jersey));
    c.lineCap='butt'; stroke([between(s,e,.62),between(s,e,.8)],B.limb*1.12,d(K.trim)); c.lineCap='round';
    c.fillStyle=far?'#cfd3da':'#fff'; c.beginPath(); c.arc(h[0],h[1],B.limb*.52,0,6.29); c.fill(); return h; };
  if(o.gear==='capes'){ const sw=Math.sin(o.now/110)*.12, bk=o.run?1.2:.45;
    path([at(-.4,B.tor),at(.2,B.tor),[-bk*.6,hip+.5+sw],[-bk-.45,hip+(o.run?.1:.6)+sw]]); c.closePath(); c.fillStyle=K.cape; c.fill(); c.lineWidth=.04; c.strokeStyle=INK; c.stroke(); }
  arm(o.front?-.46:.36,o.armF,!o.front); leg(1,true); leg(0,false);
  // torso: shoulder pads tapering to the waist
  const w=o.front?1:.86;
  path([[-B.wa*w,-.06],[-B.sh*w,B.tor*.72],[-B.sh*w*.8,B.tor*.98],[B.sh*w*.8,B.tor*.98],[B.sh*w,B.tor*.72],[B.wa*w,-.06]].map(p=>at(p[0],p[1]))); c.closePath();
  c.lineWidth=.16+B.ink*2; c.strokeStyle=INK; c.stroke(); c.lineWidth=.16; c.strokeStyle=c.fillStyle=K.jersey; c.stroke(); c.fill();
  stroke([at(-B.sh*w*.75,B.tor),at(B.sh*w*.75,B.tor)],.09,'rgba(255,255,255,.22)');
  c.lineCap='butt'; stroke([at(-B.wa*w-.06,-.02),at(B.wa*w+.06,-.02)],.1,K.trim); c.lineCap='round';
  if(o.num!==''){ const n=at(0,B.tor*.5); c.save(); c.translate(n[0],n[1]); c.rotate(o.lean); c.scale(o.dir,1); c.font="900 .68px 'Saira Condensed',sans-serif"; c.textAlign='center'; c.textBaseline='middle'; c.fillStyle=K.num; c.fillText(o.num,0,.04); c.restore(); }
  // ball goes behind the head when it's cocked back to throw
  const nearArm=()=>{ const h=arm(o.front?.46:o.armX??.3,o.armN,false);
    if(o.ball){ c.save(); c.translate(h[0],h[1]); c.rotate(-.5); c.fillStyle='#8b4a1c'; c.strokeStyle=INK; c.lineWidth=.05; c.beginPath(); c.ellipse(0,0,.34,.2,0,0,6.29); c.fill(); c.stroke(); c.strokeStyle='#fff'; c.beginPath(); c.moveTo(-.12,-.03); c.lineTo(.12,-.03); c.stroke(); c.restore(); } };
  if(o.armBehind) nearArm();
  // helmet
  const hr=B.head*(o.gear==='bighead'?1.75:1), h=at(.08,B.tor+hr*.92), gold=o.gear==='goldhelm';
  c.save(); c.translate(h[0],h[1]); c.rotate(o.lean*.35);
  c.fillStyle=INK; c.beginPath(); c.arc(0,0,hr+B.ink,0,6.29); c.fill();
  c.fillStyle=K.skin; c.beginPath(); c.arc(hr*.25,hr*.18,hr*.74,0,6.29); c.fill();
  c.fillStyle=gold?'#ffc81f':K.helmet; c.beginPath(); c.arc(0,0,hr,.62,-.22,false); c.lineTo(hr*.42,-hr*.1); c.lineTo(hr*.3,hr*.5); c.closePath(); c.fill();
  c.strokeStyle=gold?'#fff7d0':K.stripe; c.lineWidth=hr*.24; c.beginPath(); c.arc(0,0,hr*.84,-2.7,-.5); c.stroke();
  c.fillStyle='rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(-hr*.35,-hr*.5,hr*.24,hr*.12,-.6,0,6.29); c.fill();
  c.fillStyle='rgba(0,0,0,.45)'; c.beginPath(); c.arc(-hr*.12,hr*.2,hr*.12,0,6.29); c.fill();
  c.strokeStyle=K.mask; c.lineWidth=Math.max(.06,hr*.13); c.beginPath(); c.moveTo(hr*.3,hr*.34); c.lineTo(hr*1.12,hr*.3); c.lineTo(hr*1.02,hr*.72); c.lineTo(hr*.34,hr*.72); c.moveTo(hr*1.12,hr*.3); c.lineTo(hr*.95,-hr*.05); c.stroke();
  if(gold){ const z=.4*Math.max(0,Math.sin(o.now/260+(+o.num||0)*1.7)), x=-hr*.4, y=-hr*.55; c.fillStyle='#fff'; path([[x,y-z],[x+z*.2,y-z*.2],[x+z,y],[x+z*.2,y+z*.2],[x,y+z],[x-z*.2,y+z*.2],[x-z,y],[x-z*.2,y-z*.2]]); c.fill(); }
  if(o.mask){ c.fillStyle='#19e0ff'; c.strokeStyle='#111'; c.lineWidth=.06; c.beginPath(); c.rect(hr*.1,-hr*.3,hr*.95,hr*.6); c.fill(); c.stroke(); stroke([[-hr*.6,hr*.4],[-hr*.95,hr*.1],[-hr*.95,-hr*1.7]],.1,'#ffd23f'); }
  c.restore();
  if(!o.armBehind) nearArm();
  c.restore();
}
/* team colors: home wears its main color, away wears white */
function kit(side,i){
  const t=TEAMS[side==='home'?G.homeT:G.awayT], home=side==='home', alt=(t.c2==='#000000'||t.c2===t.c1)?'#ffffff':t.c2, h=t.h;
  return {jersey:home?t.c1:'#f4f4f4', num:home?alt:t.c1, trim:home?alt:t.c1, pants:home?(h===t.c1?'#e9e9e9':h):'#dfe2e6', sock:t.c1, helmet:h, stripe:h===t.c2?t.c1:t.c2,
    mask:h.toLowerCase()==='#ffffff'?t.c1:'#d5d9de', skin:SKIN[(i*3+(home?0:2))%5], cape:/^#([c-f].)([0-4].)([0-5].)/i.test(t.c1)?'#ffd23f':'#e8202c'};
}

/* =========================================================
   MOVES. animPlay() starts one with act(player, kind); it wins over running and standing until it ends.
   ========================================================= */
const MOVE_MS={throw:640, reach:420, hand:420, kick:460, punt:520, snap:260, kneel:2600};
const THROW_AT=262, KICK_AT=170;     // ms into the move when the ball leaves the hand / foot
const act=(a,k)=>{ a.act={k,t0:performance.now()}; };
/* value along [[q,v],…] */
const along=(keys,q)=>{ if(q<=keys[0][0]) return keys[0][1]; for(let i=1;i<keys.length;i++) if(q<=keys[i][0]) return lerp(keys[i-1][1],keys[i][1],ease((q-keys[i-1][0])/(keys[i][0]-keys[i-1][0]))); return keys[keys.length-1][1]; };
const MOVES={
  // overhand: chest → cocked behind the ear → over the top (ball leaves at .41) → follow through
  throw:(q,o)=>{ o.armN=[along([[0,.4],[.2,-1.8],[.3,-1.9],[.41,-3.2],[.68,-5.3],[1,-5.8]],q), along([[0,-4.3],[.2,-2.8],[.3,-2.7],[.41,-3.5],[.68,-5.6],[1,-5.6]],q)]; o.armX=along([[0,.3],[.15,-.28],[.32,-.25],[.45,.2],[.6,.3]],q); o.armBehind=q>.06&&q<.36;
    o.armF=[along([[0,.7],[.24,1.45],[.41,1.2],[.7,.1]],q),along([[0,1.9],[.24,1.55],[.7,1.5]],q)]; o.lean=along([[0,.05],[.24,-.16],[.41,.05],[.7,.36]],q); o.legs=[[along([[0,.1],[.24,-.35],[.41,-.45],[1,-.5]],q),.25],[along([[0,.1],[.24,.45],[1,.5]],q),.35]]; },
  reach:(q,o)=>{ const k=Math.sin(Math.min(1,q*1.6)*1.57); o.armN=[lerp(.6,2.6,k),lerp(1.4,2.9,k)]; o.armF=[lerp(.7,2.7,k),lerp(1.5,3,k)]; o.lift=Math.sin(q*Math.PI)*.3; },
  hand:(q,o)=>{ const k=Math.sin(q*Math.PI); o.armN=[.3+k*.8,1.1+k*.2]; o.armF=[.4+k*.8,1.2+k*.2]; o.lean=.12+k*.12; },
  snap:(q,o)=>{ o.lean=1.12; o.legs=[[.95,1.5],[.35,1.35]]; o.armN=[lerp(.1,-1.3,Math.min(1,q*2)),lerp(.1,-1.2,Math.min(1,q*2))]; o.armF=[.6,1.2]; },
  kneel:(q,o)=>{ o.lean=.55; o.legs=[[1.35,1.7],[-.15,1.5]]; o.armN=[.75,.45]; o.armF=[.9,.6]; },
  kick:(q,o)=>{ o.legs=[[along([[0,-1],[.37,.35],[.6,1.35],[1,.3]],q),along([[0,1.3],[.37,.1],[.6,.05],[1,.2]],q)],[along([[0,.2],[.6,-.15],[1,0]],q),.15]]; o.lean=along([[0,.2],[.37,-.05],[.6,-.15],[1,.05]],q); o.armN=[-1.1,-.7]; o.armF=[1.2,1.4]; },
  punt:(q,o)=>{ MOVES.kick(q,o); o.legs[0]=[along([[0,-.9],[.33,.5],[.6,1.9],[1,.2]],q),along([[0,1.2],[.33,.1],[1,.15]],q)]; },
};
const LINEMEN=new Set(['C','LG','RG','LT','RT','TE','DE1','DT1','DT2','DE2']);

/* the ball carrier and the closest defender go down; turf flies, camera shakes a little */
let SHAKE=0, BITS=[];
const CALM=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches;
function tackle(c,power=1,backward=false){
  const now=performance.now(), far=a=>Math.hypot(a.x-c.x,a.y-c.y), d=Math.cos(c.face)>=0?1:-1;
  c.fallT=now; c.fallDir=backward?-d:d;
  const tk=ACT.filter(a=>a.side!==c.side).sort((p,q)=>far(p)-far(q))[0]; if(tk&&far(tk)<4){ tk.fallT=now+40; tk.fallDir=c.x>=tk.x?1:-1; }
  if(!CALM) SHAKE=now+Math.min(400,160+power*120);
  for(let i=0;i<22;i++) BITS.push({x:c.x,y:c.y,vx:(Math.random()-.5)*7,vh:2+Math.random()*5,r:Math.random(),t:now});
}
/* back on their feet, all moves cleared (new formation or celebration) */
function resetMoves(){ const now=performance.now(); ACT.forEach(a=>{ if(a.fallT){ a.upT=now; a.fallT=0; } a.act=null; a.lock=null; }); }

function drawPlayer(ctx,a,px,py,u,now,isHolder){
  const still=a.gear!==undefined, wx=G.wx;             // still: prize picture, not in a game
  // running speed (yards per ms, smoothed) and stride, from how far he moved since the last frame
  const mx=a.x-(a.lx??a.x), dist=Math.hypot(mx,a.y-(a.ly??a.y)), dt=Math.max(8,Math.min(80,now-(a.ln??now-16))); a.lx=a.x; a.ly=a.y; a.ln=now;
  a.sp=(a.sp||0)*.8+dist/dt*.2;
  const cf=Math.cos(a.face); if(Math.abs(cf)>.25||!a.dir) a.dir=cf>=0?1:-1; const dir=a.dir;
  a.ph=(a.ph??a.i*1.3)+Math.min(dist,1)*2.1*(mx*dir<0&&Math.abs(mx)>dist*.5?-1:1);     // backpedaling runs the legs in reverse
  const po=a.pose||celePose(a,now), run=!still&&a.sp>.0008, s=Math.sin(a.ph), c=Math.cos(a.ph), b=still?{}:ballAt(ANIM?ANIM.t:1);
  const o={col:kit(a.side,a.i), dir, num:jerseyNum(a), now, gear:still?a.gear:a.side==='home'?me().gear.team:null, run, lean:.06, legs:[[.12,.1],[-.12,.02]], armN:[.05,.5], armF:[.1,.6], rot:0, lift:0, ball:isHolder};
  if(run){ const q=Math.min(1,a.sp/.0055); o.lean=.12+.22*q; o.legs=[[s*.9*q+.1,Math.max(0,c)*1.5*q+.15],[-s*.9*q+.1,Math.max(0,-c)*1.5*q+.15]]; o.armN=[-s*.9*q,-s*.9*q+1.5]; o.armF=[s*.9*q,s*.9*q+1.5]; if(a.lock!=null) o.lean=.02; }
  else if(!still&&!ANIM&&!CELE&&!isHolder){      // lined up before the snap
    if(a.role==='QB'){ o.lean=.3; o.legs=[[.5,.8],[.2,.7]]; o.armN=[.7,1.3]; o.armF=[.8,1.4]; }
    else if(LINEMEN.has(a.role)){ o.lean=1.12; o.legs=[[.95,1.5],[.35,1.35]]; o.armN=[.15,.1]; o.armF=[-.6,.9]; }
    else { o.lean=.4; o.legs=[[.45,.8],[.1,.6]]; o.armN=[.2,.5]; o.armF=[.3,.6]; } }
  else if(ANIM&&LINEMEN.has(a.role)){ const j=Math.sin(now/90+a.i*2); o.lean=.32; o.legs=[[.45+j*.2,.7],[-.3-j*.2,.25]]; o.armN=[1.1,1.7+j*.15]; o.armF=[1.2,1.8-j*.15]; }
  if(isHolder){ if(a.lock!=null){ o.armN=[.45,2]; o.armF=[.7,1.9]; } else if(b.punter) { o.armN=[1.2,1.3]; o.armF=[1.1,1.4]; } else o.armN=[.15,1.9]; }   // QB: two hands at the chest. Runner: tucked
  if(a.act){ const q=(now-a.act.t0)/MOVE_MS[a.act.k]; if(q<1) MOVES[a.act.k](Math.max(0,q),o); else a.act=null; }
  if(a.jump){ o.lift=Math.abs(Math.sin(now/120+a.i))*.9; o.front=true; o.armN=[2.6,2.8]; o.armF=[-2.6,-2.8]; }
  if(po){ px+=(po.dx||0)*u; o.lift=po.lift||0; o.rot=po.rot||0; o.front=true; o.lean=0; o.mask=po.mask; const k=(po.kick||0)*2; o.legs=[[.12+k,.05],[-.12-k,.05]]; const [L,R]=dir>0?[po.l??.3,po.r??.3]:[po.r??.3,po.l??.3]; o.armF=[-L,-L]; o.armN=[R,R]; }
  if(a.fallT){ const f=c01((now-a.fallT)/260), e=f*f; o.rot=a.fallDir*1.5*e; o.fromFeet=true; o.lift=.34*e+Math.sin(f*Math.PI)*.35; if(f>.5){ o.armN=isHolder?[.15,1.9]:[2.4,2.6]; o.armF=[2.5,2.8]; o.legs=[[.15,.3],[-.25,.5]]; o.lean=.05; } }
  else if(a.upT&&now-a.upT<260){ const f=1-(now-a.upT)/260; o.rot=(a.fallDir||1)*1.5*f; o.fromFeet=true; o.lift=.34*f; }
  if(isHolder){ ctx.strokeStyle='rgba(255,210,63,.9)'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.ellipse(px,py,.95*u,.34*u,0,0,6.29); ctx.stroke(); }
  // shadow: long and to the side in the sun
  ctx.fillStyle=wx==='snow'?'rgba(40,60,90,.32)':'rgba(0,0,0,.36)'; ctx.beginPath();
  if(wx==='day'||wx==='sunset') ctx.ellipse(px+.75*u,py-.02*u,1.05*u,.2*u,-.08,0,6.29); else ctx.ellipse(px+.15*u,py,(.62+Math.abs(Math.sin(o.rot))*.6)*u,.2*u,0,0,6.29); ctx.fill();
  if(run&&a.sp>.003&&(wx==='snow'||wx==='rain')){      // kicked-up snow / water
    ctx.fillStyle=wx==='snow'?'#fff':'#bed7f0'; for(let i=0;i<4;i++){ const p=(now/260+i*.25+a.i*.13)%1; ctx.globalAlpha=(1-p)*.8; ctx.beginPath(); ctx.arc(px-dir*(.2+p*.9)*u,py-Math.sin(p*3.1)*.45*u,.09*u*(1+p),0,6.29); ctx.fill(); } ctx.globalAlpha=1; }
  ctx.save(); ctx.translate(px,py-o.lift*u); drawBody(ctx,u,o); ctx.restore();
}
