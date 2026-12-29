/* Football Math — family.js: optional online saving shared by a family's devices, and the Family board.
   Off until a grown-up turns it on. No accounts: a random family code is the key. The save is encrypted here before it
   is sent, so the server (server/worker.js) can't read it. Playing never waits for the internet.
   Plain script (no modules): shares globals with the other js/ files. Load order is set in index.html. */
const SITE='https://footballmath.pages.dev';
const FAMILY_URL=[new URL(SITE).hostname,'appassets.androidplatform.net'].includes(location.hostname)?SITE:'';   // the server. Empty (old address, local testing) = the whole feature is hidden

/* =========================================================
   MERGING. saved.family = {code, base, gone, pend, at}
   base = the family save as this device last saw it. What changed here since then (local − base) is added on top of
   whatever is online, so two tablets can both play offline and nothing is lost or counted twice.
   A game in progress is shared too (a tablet that forgets everything can still pick it up); the one being played
   right now on this device is never replaced.
   ========================================================= */
const famCopy=p=>{ const c=copyOf(p); if(c.game===undefined) c.game=null; return c; };
const canon=o=>Array.isArray(o)?'['+o.map(canon).join()+']':o&&typeof o==='object'?'{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canon(o[k])).join()+'}':JSON.stringify(o)??'null';
const same=(a,b)=>canon(a)===canon(b);
const blankKid=id=>famCopy({...newPlayer(''),id});
function mergeKid(base,on,here){   // on = online, here = this device
  const out={...on}, sum=(s,l,b)=>Math.max(0,(s|0)+(l|0)-(b|0)), later=(here.played||0)>=(on.played||0);
  const choose=(...ks)=>{ const v=o=>ks.map(k=>o[k]??null); const src=same(v(here),v(base))?on:same(v(on),v(base))||later?here:on; for(const k of ks) out[k]=copyOf(src[k]??null); };
  choose('grade','stepId','win');   // belong together
  for(const k of ['name','ansMode','opp','homeT','awayT','weather','focus','game']) choose(k);
  out.gear={}; for(const k of KINDS){ const g=o=>(o.gear||{})[k]??null; out.gear[k]=g(here)===g(base)?g(on):g(on)===g(base)||later?g(here):g(on); }
  out.record={}; for(const k of ['w','l','t']) out.record[k]=sum(on.record[k],here.record[k],base.record[k]);
  out.stars=sum(on.stars,here.stars,base.stars);
  out.owned=[...new Set([...on.owned,...here.owned])];   // prizes are never taken away
  for(const t of ['facts','skills']){ out[t]={}; for(const k of new Set([...Object.keys(on[t]),...Object.keys(here[t])])){ const at=(o,i)=>(o[t][k]||[0,0])[i]; out[t][k]=[0,1].map(i=>sum(at(on,i),at(here,i),at(base,i))); } }
  for(const t of ['games','ladderLog']){ const all=new Map([...on[t],...here[t]].map(x=>[canon(x),x])); out[t]=[...all.values()].sort((a,b)=>a.d-b.d).slice(-30); }
  out.played=Math.max(on.played||0,here.played||0); out.backedUp=Math.max(on.backedUp|0,here.backedUp|0);
  return out;
}
/* whole family: {kids:[…], gone:[ids of removed kids], seen:[ids of the last saves]} */
function mergeFamily(base,on,here){
  const gone=[...new Set([...on.gone,...here.gone])], find=(d,id)=>d.kids.find(k=>k.id===id), kids=[];
  for(const id of new Set([...on.kids,...here.kids].map(k=>k.id))){ if(gone.includes(id)) continue;
    const o=find(on,id), h=find(here,id); kids.push(o&&h?mergeKid(find(base,id)||blankKid(id),o,h):o||h); }
  return {kids,gone,seen:on.seen};
}
const EMPTY={kids:[],gone:[],seen:[]};
const localFamily=(f=saved.family||{})=>({kids:saved.players.filter(p=>!blankPlayer(p)||(f.base||EMPTY).kids.some(k=>k.id===p.id)||p.name!=='Player 1').map(famCopy), gone:(f.gone||[]).slice(), seen:[]});
/* put a merged family onto this device, keeping the game being played and whoever is playing now. Returns true if anything changed */
function applyFamily(doc){
  const cur=me(), before=canon(saved.players.map(famCopy)), old=saved.players;
  const list=doc.kids.map(k=>{ const p=old.find(x=>x.id===k.id); return fixPlayer(p?Object.assign(p,copyOf(k),p===cur&&!G.quit?{game:p.game}:{}):{...newPlayer(k.name),...copyOf(k)}); });
  for(const p of old) if(!list.includes(p)&&!doc.gone.includes(p.id)&&(!blankPlayer(p)||p.name!=='Player 1')) list.push(p);
  // keep this device's order; never pull a kid out from under a game that's being played
  list.sort((a,b)=>(old.indexOf(a)+1||99)-(old.indexOf(b)+1||99));
  if(!list.includes(cur)&&!G.quit) list.push(cur);
  saved.players=list.length?list:[cur]; saved.cur=Math.max(0,saved.players.indexOf(cur));
  saved.family.gone=doc.gone.slice();
  return canon(saved.players.map(famCopy))!==before;
}

/* =========================================================
   SCRAMBLING + the server. The code never leaves the device: the server sees a hash of it (id) and an encrypted blob.
   ========================================================= */
const hash=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const famId=async c=>[...(await hash('football-math id '+c)).slice(0,16)].map(b=>b.toString(16).padStart(2,'0')).join('');
const famKey=async c=>crypto.subtle.importKey('raw',await hash('football-math key '+c),'AES-GCM',false,['encrypt','decrypt']);
const b64=u=>{ let s=''; for(const b of u) s+=String.fromCharCode(b); return btoa(s); }, unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function lockUp(code,doc){ const iv=crypto.getRandomValues(new Uint8Array(12)); return b64(iv)+'.'+b64(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await famKey(code),new TextEncoder().encode(JSON.stringify(doc))))); }
async function unlock(code,blob){ const [iv,d]=blob.split('.').map(unb64); const x=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},await famKey(code),d))); if(!Array.isArray(x.kids)||!Array.isArray(x.gone)||!Array.isArray(x.seen)) throw new Error('bad save'); x.kids=x.kids.map(k=>famCopy(fixPlayer(k))); return x; }
const newCode=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(b=>B32[b&31]).join('');   // 80 random bits
const showCode=c=>c.match(/.{4}/g).join('-');
const cleanCode=s=>{ const c=String(s).toUpperCase().replace(/[\s-]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1'); return c.length===16&&[...c].every(x=>B32.includes(x))?c:null; };
async function call(method,code,body){
  const stop=new AbortController(), t=setTimeout(()=>stop.abort(),12000);
  try{ const r=await fetch(`${FAMILY_URL}/s/${await famId(code)}${method==='GET'?'?t='+Date.now():''}`,{method,cache:'no-store',signal:stop.signal,...(body?{body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}:{})});
    return {status:r.status,data:await r.json().catch(()=>({}))}; } finally{ clearTimeout(t); }
}
/* the family save online: {rev, doc}, or null if there is none for this code */
async function fetchFamily(code){ const r=await call('GET',code); if(r.status===404&&r.data.error==='none') return null; if(r.status!==200) throw new Error('server '+r.status); return {rev:r.data.rev,doc:await unlock(code,r.data.blob)}; }

/* =========================================================
   SYNC: read what's online, add what changed here, write it back. Runs on the start screen, at the end of a game, when a
   prize is picked, when the game is closed or comes back online, and every few seconds while playing.
   Before writing, `pend` is saved on the device; if the answer gets lost, the next sync sees its id in `seen` and knows
   the save did arrive, so wins and stars are never added twice.
   ========================================================= */
const FAM={busy:false,again:false,last:0,timer:null,state:''};   // state: '' | 'ok' | 'wait' (no internet / server trouble)
const famOn=()=>!!(FAMILY_URL&&saved.family);
function familyDirty(ms=6000){ if(famOn()&&!FAM.timer) FAM.timer=setTimeout(()=>{ FAM.timer=null; familySync(); },ms); }
async function familySync(){
  if(!famOn()) return;
  if(FAM.busy){ FAM.again=true; return; }
  FAM.busy=true; let changed=false;
  try{
    const run=async()=>{ for(let i=0;i<5;i++){ const r=await syncOnce(); changed=changed||r.changed; if(r.done) return; } throw new Error('busy'); };
    if(navigator.locks) await navigator.locks.request('fm-family',run); else await run();
    if(FAM.state!=='ok'){ FAM.state='ok'; changed=true; }
  }catch(e){ if(FAM.state!=='wait'){ FAM.state='wait'; showSaveLine(); } familyDirty(60000); }   // try again in a minute
  FAM.busy=false; FAM.last=Date.now();
  if(changed){ if($('#kick')&&!document.querySelector('.modal')&&!$('.settings').open) startScreen(); else showSaveLine(); }
  if(FAM.again){ FAM.again=false; familySync(); }
}
async function syncOnce(){
  const code=saved.family.code, on=await fetchFamily(code); let changed=false;
  if(!famOn()||saved.family.code!==code) return {done:true};
  if(!on){ saved.family=null; store.set(saved); famNote('Family saving was turned off for this family. Everything is still saved on this device.'); return {done:true,changed:true}; }
  const f=()=>saved.family;
  const pd=f().pend;
  if(pd){ if(on.doc.seen.includes(pd.id)){ changed=applyFamily(mergeFamily(pd.from,pd.doc,localFamily())); f().base=pd.doc; } f().pend=null; }
  const from=localFamily(), doc=mergeFamily(f().base||EMPTY,on.doc,from);
  if(same(doc,on.doc)){ changed=applyFamily(doc)||changed; f().base=doc; f().at=Date.now(); store.set(saved,true); return {done:true,changed}; }
  const id=newCode(); doc.seen=[...on.doc.seen,id].slice(-60);
  f().pend={id,doc,from}; if(store.set(saved,true)===false) return {done:true,changed};   // another tab has newer progress
  const r=await call('PUT',code,{rev:on.rev,blob:await lockUp(code,doc)});
  if(r.status===409) return {done:false,changed};
  if(r.status!==200) throw new Error('server '+r.status);
  if(!famOn()||f().code!==code||f().pend?.id!==id) return {done:true,changed};             // replaced meanwhile: `seen` sorts it out next time
  changed=applyFamily(mergeFamily(from,doc,localFamily()))||changed;                         // whatever was played during the save stays on top
  f().base=doc; f().pend=null; f().at=Date.now(); store.set(saved,true);
  return {done:true,changed};
}
addEventListener('online',()=>familySync());
document.addEventListener('visibilitychange',()=>{ if(document.hidden||Date.now()-FAM.last>30000) familySync(); });

/* =========================================================
   TURNING IT ON, JOINING, LEAVING
   ========================================================= */
const familyLink=()=>`${IN_APP?SITE+'/':location.origin+location.pathname}#family=${showCode(saved.family.code)}`;
function famModal(html){ document.querySelectorAll('.modal.fam').forEach(m=>m.remove()); const m=document.createElement('div'); m.className='modal fam'; m.innerHTML=html; document.body.appendChild(m); return m; }
const famNote=t=>{ const m=famModal(`<h2>FAMILY SAVING</h2><p class="mtext">${t}</p><button class="cta small" id="fok">OK</button>`); m.querySelector('#fok').onclick=()=>{ m.remove(); if($('#kick')) startScreen(); }; };
const OFFLINE='Could not reach the save server. Check the internet and try again. Everything is still saved on this device.';
function familyIntro(){
  const m=famModal(`<h2>FAMILY SAVING</h2><p class="mtext"><b>For grown-ups.</b> Keeps every kid's record, prizes and math level online, and shares them between your devices. No account or email.</p>
    <p class="mtext small">What's stored: nicknames, scores, prizes and math results, scrambled on this device first so the save server can't read them. Anyone who has your family link can see and change it. You can delete it any time, and it's deleted if nobody plays for 18 months.</p>
    <div class="extras"><button class="cta small" id="fnew">Turn on</button><button class="ghost" id="fjoin">We already have a code</button><button class="ghost" id="fno">Not now</button></div>`);
  m.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; if(b.id==='fno') m.remove(); else if(b.id==='fjoin') enterFamily(); else if(b.id==='fnew'){ b.disabled=true; b.textContent='Saving…'; startFamily(); } };
}
async function startFamily(){
  const code=newCode(), doc=localFamily();   // everything goes up in one step, so a link never points at an empty family
  try{ const r=await call('PUT',code,{rev:0,blob:await lockUp(code,doc)}); if(r.status!==200) throw 0; }catch(e){ return famNote(OFFLINE); }
  saved.family={code,base:doc,gone:[],pend:null,at:0}; store.set(saved); await familySync(); familyShare(true);
}
/* TABLETS THAT FORGET. Some browsers (Amazon Kids) erase a site's saves when they close. The "home" link, …/#home=CODE,
   is a bookmark for those: on an empty device it brings the family back without asking anything. It's only ever put in the
   address bar on Amazon tablets or on request, because a friend who opened it would land in this family.
   The link to send to people is #family=CODE, which asks first. */
const AMAZON=/Silk|\bKF[A-Z]{2,}/.test(navigator.userAgent)&&!IN_APP;
function useHomeLink(){ history.replaceState(null,'',`${location.pathname}${location.search}#home=${showCode(saved.family.code)}`); dropManifest(); }
function homeNote(){ useHomeLink();
  const m=famModal(`<h2>ONE LAST STEP</h2><p class="mtext"><b>Bookmark this page now.</b> If this tablet forgets the game, opening the bookmark brings everyone back.</p>
    <p class="mtext small">If you can't bookmark it, use this address (it's for your family only):</p><div class="bcode homeurl">${esc(location.host+location.pathname+location.hash)}</div><div class="extras"><button class="cta small" id="fok">Done</button></div>`);
  m.querySelector('#fok').onclick=()=>{ m.remove(); if($('#kick')) startScreen(); };
}
async function comeHome(code){
  const m=famModal('<h2>GETTING YOUR TEAM…</h2><p class="mtext">One second!</p>'); let on;
  for(let i=0;i<3;i++){ try{ on=await fetchFamily(code); break; }catch(e){ await new Promise(r=>setTimeout(r,1200)); } }
  if(!m.isConnected) return;
  if(on===undefined){ m.innerHTML='<h2>NO INTERNET</h2><p class="mtext">Your progress is safe online. Connect to the internet, then try again.</p><div class="extras"><button class="cta small" id="fagain">Try again</button><button class="ghost" id="fno">Play without it</button></div>';
    m.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; if(b.id==='fagain') comeHome(code); else m.remove(); }; return; }
  if(!on) return joinFamily(code);   // deleted: says so
  takeFamily(code,on.doc); m.remove(); startScreen(); familySync(); if(saved.players.length>1) playersModal();
}
/* an empty device takes the family's players as they are */
function takeFamily(code,doc){ saved.family={code,base:doc,gone:[],pend:null,at:0};
  if(doc.kids.length){ saved.players=doc.kids.map(k=>fixPlayer({...newPlayer(k.name),...copyOf(k)})); saved.cur=0; } store.set(saved); }
const emptyDevice=()=>saved.players.every(blankPlayer);
function enterFamily(){
  const m=famModal(`<h2>FAMILY CODE</h2><p class="mtext">It's in Settings on the device where family saving is on.</p><input class="pname code" id="fin" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"><div class="note" id="fmsg"></div><div class="extras"><button class="cta small" id="fgo">Continue</button><button class="ghost" id="fno">Cancel</button></div>`);
  m.querySelector('#fin').focus();
  m.querySelector('#fno').onclick=()=>m.remove();
  m.querySelector('#fgo').onclick=()=>{ const c=cleanCode(m.querySelector('#fin').value); if(!c) m.querySelector('#fmsg').textContent='A family code has 16 letters and numbers. Check it and try again.'; else joinFamily(c); };
}
async function joinFamily(code){
  famModal('<h2>FAMILY SAVING</h2><p class="mtext">Looking for your family…</p>');
  let on; try{ on=await fetchFamily(code); }catch(e){ return famNote(OFFLINE); }
  if(!on&&location.hash) history.replaceState(null,'',location.pathname+location.search);
  if(!on) return famNote('No family has that code. Check it and try again.');
  const mine=saved.players.filter(p=>!blankPlayer(p)), names=on.doc.kids.map(k=>esc(k.name)).join(', ')||'no players yet';
  const twins=mine.map(p=>[p,on.doc.kids.find(k=>k.id!==p.id&&k.name.toLowerCase()===p.name.toLowerCase())]).filter(x=>x[1]&&!on.doc.kids.some(k=>k.id===x[0].id));
  const line=q=>`${q.record.w}–${q.record.l}${q.record.t?'–'+q.record.t:''} · ${q.owned.length} prize${q.owned.length===1?'':'s'} · math step ${SI[q.stepId]+1}`;
  const m=famModal(`<h2>JOIN THIS FAMILY?</h2><p class="mtext">Players: <b>${names}</b>${mine.length?`<br>Players on this device will be added too.`:''}</p>
    ${twins.map(([p,k],i)=>`<div class="twin"><b>${esc(p.name)}</b> is in both places.<div class="note">On this device: ${line(p)}<br>In the family: ${line(k)}</div><div class="seg" data-i="${i}"><button data-v="add" class="on">Add together<small>separate games</small></button><button data-v="family">Use family's<small>drop this device's</small></button></div></div>`).join('')}
    <p class="mtext small">This is a family's private save. Not your family? Tap "Just play" to keep your own progress on this device.</p>
    <div class="extras"><button class="cta small" id="fyes">Join family</button><button class="ghost" id="fno">Just play</button></div>`);
  m.onclick=e=>{ const b=e.target.closest('button'); if(!b) return;
    if(b.dataset.v){ b.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); return; }
    if(b.id==='fno'){ m.remove(); if(location.hash) history.replaceState(null,'',location.pathname+location.search); return; }
    if(b.id!=='fyes') return;
    twins.forEach(([p,k],i)=>{ const add=m.querySelector(`.twin .seg[data-i="${i}"] .on`).dataset.v==='add', g=p.game;
      const both=add?mergeKid(blankKid(k.id),k,{...famCopy(p),id:k.id}):copyOf(k);
      if(add) Object.assign(both,copyOf((SI[p.stepId]>SI[k.stepId]?(({grade,stepId,win})=>({grade,stepId,win}))(p):{grade:k.grade,stepId:k.stepId,win:k.win})));   // keep the higher math level
      Object.assign(p,both,{game:g}); fixPlayer(p); });
    if(!mine.length) takeFamily(code,on.doc); else { saved.family={code,base:on.doc,gone:[],pend:null,at:0}; store.set(saved); }
    m.remove(); startScreen(); familySync(); if(AMAZON) homeNote(); };
}
function checkFamilyLink(){
  const x=location.hash.match(/^#(?:family|home)=([\w-]+)$/), home=location.hash.startsWith('#home='); if(!x||!FAMILY_URL) return;   // the # part stays in the address, so a bookmark can bring the family back
  dropManifest();   // so a home screen icon made from this page keeps the family link instead of the plain address
  const c=cleanCode(x[1]); if(!c) return famNote('This family link is damaged. Try copying it again.');
  if(!saved.family&&home&&emptyDevice()) comeHome(c); else if(!saved.family||saved.family.code!==c) joinFamily(c);
}
function dropManifest(){ const mf=document.querySelector('link[rel=manifest]'); if(mf) mf.remove(); }
addEventListener('hashchange',checkFamilyLink);
function familyShare(fresh){
  const m=famModal(`<h2>${fresh?'FAMILY SAVING IS ON':'YOUR FAMILY LINK'}</h2><p class="mtext">Open this link once on each of your devices, and keep a copy somewhere safe.</p>
    <div class="bcode">${showCode(saved.family.code)}</div><p class="mtext small">In the Fire app, type the code instead. Only share these with family. For friends, send the normal game link.</p>
    <div class="extras"><button class="cta small" id="fsend">Send family link</button><button class="ghost" id="fno">Done</button></div>`);
  m.onclick=async e=>{ const b=e.target.closest('button'); if(!b) return; if(b.id==='fno'){ m.remove(); if($('#kick')) startScreen(); if(fresh&&AMAZON) homeNote(); return; }
    const url=familyLink(); if(navigator.share) try{ return await navigator.share({title:'Football Math family link',url}); }catch(x){ if(x.name==='AbortError') return; }
    try{ await navigator.clipboard.writeText(url); b.textContent='Link copied!'; }catch(x){ b.textContent='Use the code instead'; } };
}
function familyOff(){
  const m=famModal(`<h2>TURN OFF?</h2><p class="mtext">Progress stays on this device either way.</p><div class="extras"><button class="cta small" id="fno">Keep it on</button><button class="ghost" id="fleave">Turn off on this device</button><button class="cta small danger" id="fdel">Delete online for everyone</button></div>`);
  m.onclick=async e=>{ const b=e.target.closest('button'); if(!b) return; if(b.id==='fno') return m.remove();
    if(b.id==='fdel'){ if(b.dataset.sure!=='1'){ b.dataset.sure='1'; b.textContent='Tap again to delete'; return; } try{ const r=await call('DELETE',saved.family.code); if(r.status!==200) throw 0; }catch(x){ return famNote(OFFLINE); } }
    saved.family=null; store.set(saved); if(location.hash) history.replaceState(null,'',location.pathname+location.search); m.remove(); startScreen(); };
}
/* Settings row + the line on the start screen */
const familyHTML=()=>!FAMILY_URL?'':`<div class="setrow"><span class="label">Family saving</span>${famOn()?`<div class="extras"><button class="cta small" id="fshow">Family link</button>${IN_APP?'':'<button class="ghost" id="fhome">Tablet forgets?</button>'}<button class="ghost" id="foff">Turn off</button></div><div class="note">Progress is saved online and shared with your family's devices.</div>`
  :`<div class="extras"><button class="ghost" id="fon">Set up family saving</button></div><div class="note">Saves progress online, so a cleared tablet can get it back, and shares it between your devices.</div>`}</div>`;
function bindFamily(){ if($('#fon')) $('#fon').onclick=familyIntro; if($('#fshow')) $('#fshow').onclick=()=>familyShare(); if($('#fhome')) $('#fhome').onclick=homeNote; if($('#foff')) $('#foff').onclick=familyOff; if($('#famboard')) $('#famboard').onclick=familyBoard; }
function showSaveLine(){ const el=$('#saveline'); if(el){ el.innerHTML=saveStatus(); bindSaveStatus(); } }

/* =========================================================
   FAMILY BOARD: how everyone's doing. No ranking and no math levels, so a younger kid never looks behind.
   ========================================================= */
function familyBoard(){
  const P=saved.players.filter(p=>!blankPlayer(p)||p.name!=='Player 1'), total=k=>P.reduce((a,p)=>a+k(p),0);
  const m=famModal(`<h2>OUR FAMILY</h2><div class="mtext">Together: <b>${total(p=>p.record.w)}</b> wins · <b>${total(p=>p.stars)}</b> stars · <b>${total(p=>p.owned.length)}</b> prizes</div>
    <div class="fboard">${P.map(p=>`<div class="fkid glass">${helmetSVG(TEAMS[p.homeT],58)}<div class="fn">${esc(p.name)}</div><div class="fs"><b>${p.record.w}–${p.record.l}${p.record.t?'–'+p.record.t:''}</b> record</div><div class="fs">⭐ <b>${p.stars}</b> · 🎁 <b>${p.owned.length}</b></div><div class="note">${p.played?`Played ${whenText(p.played).replace(/ at .*/,'')}`:'No games yet'}</div></div>`).join('')}</div>
    <button class="ghost" id="fno">Close</button>`);
  m.querySelector('#fno').onclick=()=>m.remove();
}
