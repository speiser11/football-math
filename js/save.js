/* Football Math — save.js: picking a game back up, keeping saves safe, and backup links.
   (Where saves are written: `store` in core.js. The shape of a save and upgrades: newPlayer() / migrateSave().)
   Plain script (no modules): shares globals with the other js/ files. Load order is set in index.html. */

/* =========================================================
   GAME IN PROGRESS. me().game = {next, arg, at, g}: g is a copy of G, next/arg say what happens next.
   checkpoint() is called as soon as a play's result is decided, before any animation or pause that follows it.
   next: 'play' | 'drive' | 'defense' (goTo), 'defend' (mid-drive on defense), 'xp', 'end'
   ========================================================= */
const TALLY=['right','total','missed','redo','recent','n','streak','got5','gotBeat','stars','bursts'];   // changes on every answer
const copyOf=o=>JSON.parse(JSON.stringify(o));
function checkpoint(next,arg,changes){
  if(G.quit||!G.homeT) return;
  const g=copyOf({...G,...changes}); for(const k of ['_ans','_panel','cheerUntil','tdUntil']) delete g[k];
  me().game={next,arg:arg??null,at:Date.now(),g}; store.set(saved);
}
/* after an answer: right/wrong counts and stars go into the saved game too, so nothing is counted twice or lost */
function saveAnswer(){ const p=me(); p.played=Date.now(); if(p.game&&!G.quit) for(const k of TALLY) if(G[k]!==undefined) p.game.g[k]=copyOf(G[k]); store.set(saved); }
async function resumeGame(){
  const s=me().game; if(!s) return startScreen();
  musicStop(); ac(); unlockAudio();
  newGame(); Object.assign(G,copyOf(s.g),{quit:false}); lastWx=G.wx;
  gameScreen(); lower(`Welcome back! ${gameLine(s)}`,'good'); crowdBed(true); claps();
  await wait(1400); if(G.quit) return;
  if(s.next==='defend'&&!G.ot&&G.clock<=0){   // closed right as the quarter ran out
    if(G.q===1||G.q===3){ G.q++; G.clock=G.qLen; updateBoard(); } else return goTo('drive',25); }
  if(s.next==='xp') extraPoint(); else if(s.next==='defend') defense(s.arg.at,s.arg); else if(s.next==='end') endGame(); else goTo(s.next,s.arg??undefined);
}
const gameLine=s=>`${TEAMS[s.g.homeT].name} ${s.g.home} – ${s.g.away} ${TEAMS[s.g.awayT].name} · ${s.g.ot?'overtime':ord(s.g.q)+' quarter'}`;
/* new game while one is saved: ask first */
function startOver(go){
  const s=me().game; if(!s) return go();
  const m=document.createElement('div'); m.className='modal';
  m.innerHTML=`<h2>START OVER?</h2><p class="mtext">${gameLine(s)}<br>This game will be gone.</p><div class="extras"><button class="cta small" id="sokeep">Keep playing</button><button class="ghost" id="sonew">Start a new game</button></div>`;
  document.body.appendChild(m);
  m.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; m.remove(); if(b.id==='sokeep') resumeGame(); else { me().game=null; store.set(saved); go(); } };
}

/* =========================================================
   SAVE STATUS on the start screen
   ========================================================= */
const gamesDone=p=>p.record.w+p.record.l+p.record.t;
const blankPlayer=p=>!gamesDone(p)&&!p.game&&!p.stars&&!Object.keys(p.facts).length;
const BACKUP_EVERY=5;   // finished games between reminders
function whenText(t){ const d=new Date(t), days=Math.round((new Date().setHours(0,0,0,0)-new Date(t).setHours(0,0,0,0))/864e5);
  return `${days<=0?'today':days===1?'yesterday':d.toLocaleDateString([], {month:'short',day:'numeric'})} at ${d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}`; }
function saveStatus(){
  const p=me();
  if(!store.ok) return `<div class="savebad">⚠️ This browser is not saving. Progress will be gone when it closes. (A private window can cause this.)</div>`;
  if(saved.players.length===1&&blankPlayer(p)) return `<button class="ghost" id="hadsave">Played before? Bring back a backup</button>`;
  if(famOn()) return `<div class="saveok">${FAM.state==='wait'?'✓ Saved on this device. It goes online when the internet is back.':saved.family.at?`✓ Saved online for the family · ${whenText(saved.family.at)}`:'Saving online…'}</div>`;
  return `<div class="saveok">✓ ${esc(p.name)}'s progress is saved here${p.played?` · last played ${whenText(p.played)}`:''}</div>
    ${gamesDone(p)-p.backedUp>=BACKUP_EVERY?`<button class="ghost" id="nudge">📌 Grown-ups: ${FAMILY_URL?'keep progress safe online':`back up ${esc(p.name)}'s progress`}</button>`:''}`;
}
function bindSaveStatus(){
  const open=()=>{ const d=$('.settings'); d.open=true; $('#bcode').scrollIntoView({block:'center'}); };
  if($('#nudge')) $('#nudge').onclick=FAMILY_URL?familyIntro:open;
  if($('#hadsave')) $('#hadsave').onclick=()=>{ const code=()=>{ open(); $('#bopen').click(); }; if(!FAMILY_URL) return code();
    const m=famModal(`<h2>WELCOME BACK</h2><p class="mtext">What do you have?</p><div class="extras"><button class="cta small" id="hfam">Family code</button><button class="cta small" id="hbak">Backup code</button><button class="ghost" id="fno">Close</button></div>`);
    m.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; m.remove(); if(b.id==='hfam') enterFamily(); else if(b.id==='hbak') code(); }; };
}

/* =========================================================
   BACKUP LINK: opens the game with one kid's name and backup code after the #, which browsers never send to a server.
   ========================================================= */
const IN_APP=location.hostname==='appassets.androidplatform.net';   // the Fire app can't be opened by a link
const backupLink=p=>`${location.origin}${location.pathname}#restore=${encodeURIComponent(p.name)}~${backupCode(p)}`;
const markBackedUp=()=>{ const p=me(); p.backedUp=gamesDone(p); store.set(saved); if($('#nudge')) $('#nudge').remove(); };
async function sendBackup(btn){
  const p=me(), url=backupLink(p);
  if(navigator.share) try{ await navigator.share({title:`Football Math backup for ${p.name}`,url}); return markBackedUp(); }catch(e){ if(e.name==='AbortError') return; }
  try{ await navigator.clipboard.writeText(url); btn.textContent='Link copied!'; markBackedUp(); setTimeout(()=>{ btn.textContent='Send backup link'; },1800); }catch(e){ btn.textContent='Use the code instead'; }
}
function checkRestoreLink(){
  const x=location.hash.match(/^#restore=([^~]*)~([\w-]+)$/); if(!x) return;
  history.replaceState(null,'',location.pathname+location.search);
  let name=''; try{ name=cleanName(decodeURIComponent(x[1])); }catch(e){} name=name||'Player';
  const d=readCode(x[2]), P=saved.players, m=document.createElement('div'); m.className='modal';
  const line=q=>`${gradeName(q.grade)} · step ${SI[q.stepId]+1} · ${q.record.w}–${q.record.l}${q.record.t?'–'+q.record.t:''}${q.owned?` · ${q.owned.length} prize${q.owned.length===1?'':'s'}`:''}`;
  let i=P.findIndex(p=>p.name.toLowerCase()===name.toLowerCase()); if(i<0&&P.length===1&&blankPlayer(P[0])) i=0;
  const full=i<0&&P.length>=MAX_PLAYERS;
  m.innerHTML=!d||full?`<h2>BACKUP LINK</h2><p class="mtext">${full?'This device already has 6 players. Remove one first, then open the link again.':'This link is damaged. Try copying it again.'}</p><button class="ghost" id="rno">Close</button>`
    :`<h2>BRING BACK ${esc(name).toUpperCase()}?</h2><p class="mtext">Backup: <b>${line(d)}</b>${i>=0&&!blankPlayer(P[i])?`<br>On this device now: <b>${line(P[i])}</b><br>The backup will replace what's here.`:''}</p><div class="extras"><button class="cta small" id="ryes">Bring back</button><button class="ghost" id="rno">Cancel</button></div>`;
  document.body.appendChild(m);
  m.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; m.remove(); if(b.id!=='ryes') return;
    if(i<0){ P.push(fixPlayer(newPlayer(name))); i=P.length-1; }
    saved.cur=i; P[i].name=name; restoreCode(P[i],d); P[i].backedUp=gamesDone(P[i]); store.set(saved); startScreen(); };
}

/* =========================================================
   STARTUP + two copies open at once
   ========================================================= */
function useSave(d){ saved=withDefaults(d); migrateSave(); }
async function openGame(){
  const newer=await store.newerCopy();      // the second copy, if it's ahead (or the main one was erased)
  if(newer&&!(newer.players||[]).every(p=>blankPlayer(fixPlayer(p)))){   // a blank copy never replaces a real save
    newer.savedAt=Math.max(newer.savedAt,saved.savedAt||0); useSave(newer); }   // loading already stamped the old/blank save with the current time; this one must win
  store.mirrorOn();
  startScreen(); checkRestoreLink(); checkFamilyLink();
}
/* This page may have been sitting in the background while the game was played in another tab or from the home screen icon.
   Take the newer save instead of writing over it. */
function catchUp(force){ if(document.hidden&&force!==true) return; const d=store.read(SAVE_KEY); if(d&&(d.savedAt||0)>(saved.savedAt||0)){ useSave(d); document.querySelectorAll('.modal').forEach(m=>m.remove()); startScreen(); } }
document.addEventListener('visibilitychange',catchUp); addEventListener('pageshow',catchUp); addEventListener('focus',catchUp);
addEventListener('hashchange',checkRestoreLink);
/* ask the browser not to clear this site when space runs low (it may say no) */
document.addEventListener('pointerdown',()=>{ try{ navigator.storage.persist().catch(()=>{}); }catch(e){} },{once:true});
