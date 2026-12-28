/* Football Math — stadium.js: weather, the stadium behind the field (crowd, scoreboard, sideline) and falling snow / rain.
   Plain script (no modules): shares globals with the other js/ files. Load order is set in index.html. */

/* =========================================================
   WEATHER. Each kid picks one, or 'surprise' = a new one every game (never the same twice in a row).
   Dome teams also have 'roof' (closed, no weather); any other weather opens their roof.
   G.wx is this game's weather.
   ========================================================= */
const WEATHERS=[
  {id:'surprise',n:'Surprise me',e:'🎲'}, {id:'day',n:'Sunny',e:'☀️'}, {id:'night',n:'Night',e:'🌙'}, {id:'sunset',n:'Sunset',e:'🌇'},
  {id:'snow',n:'Snow',e:'❄️'}, {id:'rain',n:'Rain',e:'🌧️'}, {id:'roof',n:'Roof closed',e:'🏟️'} ];
const weatherFor=(p=me())=>WEATHERS.filter(w=>w.id!=='roof'||TEAMS[p.homeT].place==='dome');
const weatherPick=(p=me())=>weatherFor(p).find(w=>w.id===p.weather)||WEATHERS[0];
let lastWx=null;
function rollWeather(p=me()){
  const w=weatherPick(p).id; if(w!=='surprise') return lastWx=w;
  const odds=TEAMS[p.homeT].place==='dome'?{roof:6,day:2,night:2,sunset:2,rain:1,snow:2}:{day:3,night:3,sunset:2,rain:2,snow:2};
  delete odds[lastWx]; let n=Math.random()*Object.values(odds).reduce((a,b)=>a+b,0);
  for(const k in odds) if((n-=odds[k])<=0) return lastWx=k;
  return lastWx='night';
}
function weatherModal(){
  const p=me(), m=document.createElement('div'); m.className='modal';
  m.innerHTML=`<h2>WEATHER</h2><div class="pgrid">${weatherFor(p).map(w=>`<button class="pbtn ${w===weatherPick(p)?'on':''}" data-w="${w.id}"><span class="wxe">${w.e}</span><span class="pn">${w.n}</span></button>`).join('')}</div><button class="ghost" id="wclose" style="margin-top:16px">Close</button>`;
  document.body.appendChild(m);
  m.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; if(b.dataset.w){ p.weather=b.dataset.w; store.set(saved); tone(760,.05,'square',.035); startScreen(); } m.remove(); };
}

/* =========================================================
   STADIUM. TEAMS[..].place: 'bowl' (two decks, light towers), 'dome' (roof), 'city' (one deck, skyline behind).
   Anything that doesn't change every frame is drawn once and kept (baked()), so slow tablets keep up.
   ========================================================= */
let TILE={};
function baked(key,w,h,fn){ const k=[key,Math.round(w),Math.round(h)].join(); if(TILE[k]) return TILE[k];
  if(Object.keys(TILE).length>40) TILE={};
  const cv=document.createElement('canvas'); cv.width=Math.ceil(w*2); cv.height=Math.ceil(h*2); const c=cv.getContext('2d'); c.scale(2,2); fn(c,w,h); return TILE[k]=cv; }
const altCol=v=>v==='#000000'?'#33363f':v;
/* rows of people; `up` = arms in the air */
function crowdTile(c,w,h,rows,up,seat,snow){
  const H=T(), A=O(), cols=[H.c1,H.c1,H.c1,H.c1,altCol(H.c2),altCol(H.c2),'#f1f1f1','#f1f1f1','#8a93a3',A.c1,altCol(A.c2)]; let n=0;
  c.fillStyle=seat; c.fillRect(0,0,w,h);
  for(let r=0;r<rows;r++){ const f=(r+.6)/rows, s=(h/rows)*(.42+.1*f), y=h*(r+1)/rows+s*.3, m=Math.round(w/(s*1.75)), gap=w/m;
    c.fillStyle='rgba(0,0,0,.25)'; c.fillRect(0,h*(r+1)/rows-h/rows*.12,w,h/rows*.12);
    for(let i=0;i<m;i++){ const z=rnd(++n+rows*31); if(z<.05||i%Math.max(2,Math.round(m/7))===0) continue;     // empty seats and aisles
      const x=(i+.5)*gap+(rnd(n+9)-.5)*gap*.3, yy=y-rnd(n+4)*s*.35-(up?s*.4:0), skin=SKIN[rnd(n+5)*5|0];
      if(up){ c.strokeStyle=skin; c.lineWidth=s*.3; c.lineCap='round'; c.beginPath(); c.moveTo(x-s*.45,yy-s*.7); c.lineTo(x-s*.75,yy-s*1.9); c.moveTo(x+s*.45,yy-s*.7); c.lineTo(x+s*.75,yy-s*1.9); c.stroke(); }
      c.fillStyle=cols[rnd(n+77)*cols.length|0]; c.beginPath(); if(c.roundRect) c.roundRect(x-s*.62,yy-s*.95,s*1.24,s*1.5,s*.4); else c.rect(x-s*.62,yy-s*.95,s*1.24,s*1.5); c.fill();
      c.fillStyle=skin; c.beginPath(); c.arc(x,yy-s*1.3,s*.46,0,6.29); c.fill();
      if(z>.7||snow){ c.fillStyle=rnd(n+2)>.5?H.c1:altCol(H.c2); c.beginPath(); c.arc(x,yy-s*1.38,s*.48,Math.PI,0); c.fill(); }
      if(up&&z>.965){ c.fillStyle='#fff'; c.fillRect(x-s*1.5,yy-s*3,s*3,s*1.4); c.fillStyle=H.c1; c.fillRect(x-s*1.1,yy-s*2.6,s*2.2,s*.5); } } }
  const g=c.createLinearGradient(0,0,0,h); g.addColorStop(0,'rgba(0,0,12,.5)'); g.addColorStop(.6,'rgba(0,0,12,.08)'); g.addColorStop(1,'rgba(0,0,12,.2)'); c.fillStyle=g; c.fillRect(0,0,w,h);
}
/* one deck of seats. A wave rolls by now and then; everyone is up while cheering */
function deck(ctx,W,y,h,rows,seat,off,now,id){
  const w=Math.round(Math.max(500,W*1.25)), snow=G.wx==='snow', key=[id,G.homeT,G.awayT,snow].join();
  const sit=baked(key,w,h,c=>crowdTile(c,w,h,rows,false,seat,snow)), stand=baked(key+'up',w,h,c=>crowdTile(c,w,h,rows,true,seat,snow));
  const n=36, sw=w/n, o=((off%w)+w)%w, cheer=G.cheerUntil>now;
  for(let i=0;i<n;i++) for(const wrap of [0,w]){ const x=i*sw-o+wrap; if(x>W||x+sw<0) continue; const up=cheer?Math.sin(now/130+i*.8)>-.2:((i-Math.floor(now/160))%90+90)%90<3; ctx.drawImage(up?stand:sit,i*sw*2,0,sw*2,h*2,x,y,sw+.6,h); }
}
const SKY={night:['#050a1c','#1a2d55'],day:['#3f9be8','#bfe4fb'],sunset:['#3b2a63','#ff9a56'],snow:['#7f8fa3','#c9d3dd'],rain:['#232c38','#55626f'],roof:['#2a3448','#5a6a84']};
function roofBeams(c,W,H,x0,x1){ c.save(); c.beginPath(); c.rect(x0,0,x1-x0,H*.4); c.clip();
  const g=c.createLinearGradient(0,0,0,H*.4); g.addColorStop(0,SKY.roof[0]); g.addColorStop(1,SKY.roof[1]); c.fillStyle=g; c.fillRect(x0,0,x1-x0,H*.4);
  c.strokeStyle='rgba(215,228,250,.35)'; c.lineWidth=2; for(let i=-14;i<=14;i++){ c.beginPath(); c.moveTo(W/2+i*W*.05,H*.38); c.lineTo(W/2+i*W*.13,0); c.stroke(); } for(const f of [.06,.15,.27]){ c.beginPath(); c.moveTo(0,H*f); c.lineTo(W,H*f); c.stroke(); }
  c.shadowColor='#fff6cf'; c.shadowBlur=14; c.fillStyle='#fffbe8'; for(let i=-9;i<=9;i++) for(const [f,s] of [[.21,.095],[.32,.074]]) c.fillRect(W/2+(i+.5)*W*s-9,H*f,18,3); c.restore(); }
function skyline(c,w,h,wx,L){ const cols={day:['#a3bed3','#7d97b0'],sunset:['#6b4468','#3a2750'],night:['#14224a','#0c1530'],rain:['#3d4853','#2b343f'],snow:['#a5b1bd','#8593a1']}[wx], n=34, step=w/n;
  for(let i=0;i<n;i++){ const bw=step*(.65+rnd(i+L*40)*.33), bh=h*(.3+rnd(i*3+L)*(L?.3:.55)), x=i*step; c.fillStyle=cols[L]; c.fillRect(x,h-bh,bw,bh);
    if(rnd(i+90)>.72){ c.fillRect(x+bw*.45,h-bh-h*.14,bw*.1,h*.14); c.fillRect(x+bw*.25,h-bh-h*.05,bw*.5,h*.05); }
    c.fillStyle=wx==='day'?'rgba(255,255,255,.35)':wx==='snow'?'rgba(255,236,180,.55)':'rgba(255,220,130,.8)';
    for(let r=1;r*6<bh-4;r++) for(let q=0;q<4;q++) if(rnd(i*97+r*13+q*7+L)>.45) c.fillRect(x+bw*(.14+q*.2),h-bh+r*6,bw*.09,2.6); } }
/* everything above the field. H0 = its height, off = how far the camera has moved (for parallax) */
function drawStadium(ctx,W,H0,now,off){
  const wx=G.wx||'night', H=T(), A=O(), place=H.place, seat=t=>mixCol(H.c1,'#0c111c',t), td=G.tdUntil>now;
  ctx.drawImage(baked('sky'+wx,W,H0+2,c=>{ const g=c.createLinearGradient(0,0,0,H0*.7); g.addColorStop(0,SKY[wx][0]); g.addColorStop(1,SKY[wx][1]); c.fillStyle=g; c.fillRect(0,0,W,H0+2);
    if(wx==='day'||wx==='sunset'){ c.fillStyle=wx==='day'?'#fff7c9':'#ffe0a0'; c.beginPath(); c.arc(W*.8,H0*(wx==='day'?.14:.24),H0*.085,0,6.29); c.fill(); } }),0,0,W,H0+2);
  if(wx==='night'){ ctx.fillStyle='#fff'; for(let i=0;i<45;i++){ ctx.globalAlpha=.3+.6*Math.abs(Math.sin(now/900+i)); ctx.fillRect(rnd(i)*W,rnd(i+60)*H0*.4,1.5,1.5); } ctx.globalAlpha=1; }
  else if(wx!=='roof'){ ctx.fillStyle={day:'rgba(255,255,255,.92)',sunset:'rgba(255,190,160,.7)',rain:'rgba(30,38,50,.7)',snow:'rgba(235,240,246,.7)'}[wx];
    for(let i=0;i<6;i++){ const L=W*1.5, x=((rnd(i+3)*L+now*.006-off*.1)%L+L)%L-W*.2, y=H0*(.06+rnd(i+8)*.18), s=H0*(.05+rnd(i)*.05); ctx.beginPath(); for(const [dx,dy,q] of [[0,0,1],[1.1,-.3,1.2],[2.3,0,1],[1.2,.3,1.1]]){ ctx.moveTo(x+dx*s+q*s*1.2,y+dy*s); ctx.ellipse(x+dx*s,y+dy*s,q*s*1.2,q*s*.8,0,0,6.29); } ctx.fill(); } }
  if(place==='dome') ctx.drawImage(baked(wx==='roof'?'shut':'open',W,H0*.4,c=>{ if(wx==='roof') roofBeams(c,W,H0,0,W); else { roofBeams(c,W,H0,0,W*.2); roofBeams(c,W,H0,W*.8,W); c.fillStyle='#dfe6f2'; c.fillRect(W*.2-4,0,4,H0*.4); c.fillRect(W*.8,0,4,H0*.4); } }),0,0,W,H0*.4);
  if(place==='city'){
    for(const L of [0,1]){ const w=W*1.87, h=H0*.5, o=((off*(.1+L*.08))%w+w)%w, im=baked('town'+L+wx,w,h,c=>skyline(c,w,h,wx,L)); for(const x of [-o,w-o]) if(x<W) ctx.drawImage(im,x,H0*.02,w,h); }
    deck(ctx,W,H0*.5,H0*.47,8,seat(.55),off*.95,now,'low');
  } else {
    const top=place==='dome'?.36:.3; deck(ctx,W,H0*top,H0*(.62-top),5,seat(.65),off*.8,now,'up');
    // message ribbon between the decks
    const y=H0*.62, h=H0*.075, msg=td?`TOUCHDOWN ${H.name.toUpperCase()}   ★   `:`${H.city.toUpperCase()} ${H.name.toUpperCase()}   ★   MAKE SOME NOISE   ★   `;
    ctx.fillStyle='#04070f'; ctx.fillRect(0,y,W,h); ctx.fillStyle=td&&Math.floor(now/160)%2?'#fff':'#ffd23f'; ctx.font=`900 ${h*.86}px 'Saira Condensed',sans-serif`; ctx.textAlign='left'; ctx.textBaseline='middle';
    const mw=Math.max(40,ctx.measureText(msg).width); for(let x=-((now*.05+off*.8)%mw+mw)%mw;x<W;x+=mw) ctx.fillText(msg,x,y+h*.55);
    deck(ctx,W,H0*.695,H0*.28,4,seat(.55),off*.95,now,'low');
    if(place==='bowl') ctx.drawImage(baked('lights'+(wx!=='day'),W,H0,c=>{ for(const lx of [.07,.3,.7,.93]){ const x=W*lx, tw=H0*.26, th=H0*.1, on=wx!=='day'; c.fillStyle='#2a3242'; c.fillRect(x-2,H0*.1,4,H0*.2); c.fillStyle='#39445a'; c.fillRect(x-tw/2,H0*.04,tw,th);
      c.fillStyle=on?'#fffdf0':'#aab4c2'; for(let r=0;r<2;r++) for(let q=0;q<6;q++){ c.beginPath(); c.arc(x-tw/2+(q+.5)*tw/6,H0*.04+(r+.5)*th/2,th*.17,0,6.29); c.fill(); }
      if(on){ const g=c.createRadialGradient(x,H0*.09,0,x,H0*.09,H0*.55); g.addColorStop(0,'rgba(225,238,255,.5)'); g.addColorStop(1,'rgba(225,238,255,0)'); c.fillStyle=g; c.fillRect(x-H0,0,H0*2,H0); } } }),0,0,W,H0);
  }
  // scoreboard
  const bw=Math.min(W*.4,H0*1.75), bh=H0*.31, bx=W/2-bw/2, by=H0*(place==='dome'?.05:.015), mid=by+bh*.64, txt=(s,x,y,z,col)=>{ ctx.font=`900 ${bh*z}px 'Saira Condensed',sans-serif`; ctx.fillStyle=col; ctx.fillText(s,x,y); };
  ctx.strokeStyle='#39445a'; ctx.lineWidth=3; ctx.beginPath(); for(const q of [.2,.8]){ ctx.moveTo(bx+bw*q,by); if(place==='dome') ctx.lineTo(bx+bw*q,0); else ctx.lineTo(bx+bw*q,H0*.5); } ctx.stroke();
  ctx.fillStyle='#39445a'; ctx.fillRect(bx-3,by-3,bw+6,bh+6); ctx.fillStyle='#070b14'; ctx.fillRect(bx,by,bw,bh); ctx.textAlign='center'; ctx.textBaseline='middle'; txt(H.stadium.toUpperCase(),W/2,by+bh*.16,.19,'#9fb0c8');
  if(td){ ctx.fillStyle=H.c1; ctx.fillRect(bx+bw*.03,by+bh*.32,bw*.94,bh*.6); txt('TOUCHDOWN!',W/2,mid,.42,Math.floor(now/140)%2?'#fff':'#ffd23f'); }
  else { ctx.fillStyle=H.c1; ctx.fillRect(bx+bw*.03,by+bh*.32,bw*.3,bh*.6); ctx.fillStyle=A.c1; ctx.fillRect(bx+bw*.67,by+bh*.32,bw*.3,bh*.6);
    txt(H.abbr,bx+bw*.1,mid,.3,'#fff'); txt(G.home,bx+bw*.24,mid,.5,'#fff'); txt(G.away,bx+bw*.76,mid,.5,'#fff'); txt(A.abbr,bx+bw*.9,mid,.3,'#fff'); txt(G.ot?'OT':fmt(G.clock),W/2,mid,.42,'#ffd23f'); }
  // wall
  ctx.fillStyle=mixCol(H.c1,'#0a1020',.35); ctx.fillRect(0,H0*.965,W,H0*.05); ctx.fillStyle=H.c2==='#000000'?'#fff':H.c2; ctx.fillRect(0,H0*.965,W,2);
}

/* the home bench along the far sideline: subs and coaches between the 10s. Drawn once per pose, then slid along */
const BENCH_X=20, BENCH_YDS=80, BENCH=Array.from({length:44},(_,i)=>({x:2+i*1.75+rnd(i)*.8,i:(i*5)%11,coach:rnd(i+7)>.7})).filter((p,i)=>i%9<5);
function benchTile(c,u,up){
  const home=T(); for(const p of BENCH){ const px=p.x*u, y=3.4*u; c.fillStyle='rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(px,y,.55*u,.16*u,0,0,6.29); c.fill();
    if(p.coach){ c.fillStyle='#20242e'; c.fillRect(px-.26*u,y-u,.52*u,u); c.fillStyle=home.c1; c.beginPath(); if(c.roundRect) c.roundRect(px-.42*u,y-1.85*u,.84*u,.95*u,.2*u); else c.rect(px-.42*u,y-1.85*u,.84*u,.95*u); c.fill(); c.fillStyle='#fff'; c.fillRect(px-.05*u,y-1.45*u,.4*u,.5*u);
      c.fillStyle=SKIN[p.i%5]; c.beginPath(); c.arc(px,y-2.12*u,.29*u,0,6.29); c.fill(); c.fillStyle='#15181f'; c.beginPath(); c.arc(px,y-2.2*u,.31*u,Math.PI,0); c.fill(); }
    else { c.save(); c.translate(px,y); drawBody(c,u*.95,{col:kit('home',p.i),dir:p.i%2?1:-1,num:'',now:0,lean:.05,legs:[[.12,.1],[-.12,.02]],rot:0,front:up,...(up?{armN:[2.7,2.9],armF:[-2.7,-2.9]}:{armN:p.i%3?[.05,.4]:[.3,1.6],armF:[.1,.6]})}); c.restore(); } } }
function drawBench(ctx,W,x,y,u,now){ const w=BENCH_YDS*u, h=3.8*u, up=G.cheerUntil>now; if(x>W||x+w<0) return;
  const im=k=>baked('bench'+k+G.homeT,w,h,c=>benchTile(c,u,k)); ctx.drawImage(im(up),x,y-3.4*u-(up?Math.abs(Math.sin(now/130))*.25*u:0),w,h); }

/* falling snow / rain, in front of everything. few = half as much, for slow devices */
function drawWeather(ctx,W,H,H0,now,few){
  if(G.wx==='snow'){ ctx.fillStyle='#fff'; for(let i=0;i<(few?60:140);i++){ const d=.4+rnd(i+1)*.9, x=((rnd(i)*W+now*.02*d+Math.sin(now/900+i)*14)%W+W)%W, y=(rnd(i+300)*H+now*.055*d)%H; ctx.globalAlpha=.55+d*.3; ctx.beginPath(); ctx.arc(x,y,d*2.1,0,6.29); ctx.fill(); } ctx.globalAlpha=1; }
  if(G.wx==='rain'){ ctx.fillStyle='rgba(15,25,45,.16)'; ctx.fillRect(0,0,W,H); ctx.strokeStyle='rgba(200,222,245,.5)'; ctx.lineWidth=1.3; ctx.beginPath();
    for(let i=0;i<(few?60:130);i++){ const d=.6+rnd(i+1)*.7, L=W*1.2, y=(rnd(i+300)*H*1.2+now*.75*d)%(H*1.2)-H*.1, x=((rnd(i)*L-y*.18)%L+L)%L; ctx.moveTo(x,y); ctx.lineTo(x-3*d,y+16*d); } ctx.stroke();
    ctx.lineWidth=1; for(let i=0;i<(few?8:22);i++){ const v=now/420+rnd(i+11), p=v%1, n=Math.floor(v)%50; ctx.globalAlpha=(1-p)*.6; ctx.beginPath(); ctx.ellipse(rnd(i+n*7)*W,H0+rnd(i+n*13+3)*(H-H0),2+p*8,1+p*2.6,0,0,6.29); ctx.stroke(); } ctx.globalAlpha=1; }
}
