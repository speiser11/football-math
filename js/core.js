/* Football Math — core.js: Saved data (localStorage) + small shared helpers. Loaded before everything that reads `saved`.
   Plain script (no modules): shares globals with the other js/ files. Load order is set in index.html. */

/* ---------- saved settings (safe) ---------- */
/* Every save is written twice: localStorage (read back to be sure it worked: store.ok) and IndexedDB, which is a
   separate file on the device. savedAt says which copy is newer. openGame() in save.js picks the newer one at startup.
   A third copy, from the last time the game opened, is used only if the main one is unreadable. */
const SAVE_KEY='footballMath1';
const store={ ok:true, ready:false, next:null, busy:false,
  read(k){ try{ const d=JSON.parse(localStorage.getItem(k)); return d&&typeof d==='object'?d:null; }catch(e){ return null; } },
  get(){ const d=this.read(SAVE_KEY); if(d){ try{ localStorage.setItem(SAVE_KEY+'_prev',JSON.stringify(d)); }catch(e){} return d; } return this.read(SAVE_KEY+'_prev')||{}; },
  set(v,quiet){ const now=this.read(SAVE_KEY); if(now&&(now.savedAt||0)>(v.savedAt||0)){ setTimeout(()=>catchUp(true),0); return false; }   // played somewhere else since: keep that one
    v.savedAt=Math.max(Date.now(),(v.savedAt||0)+1); const s=JSON.stringify(v);
    try{ localStorage.setItem(SAVE_KEY,s); this.ok=localStorage.getItem(SAVE_KEY)===s; }catch(e){ this.ok=false; }
    this.next=s; if(this.ready){ this.mirror(); if(!quiet) familyDirty(); } },   // quiet: written by family sync itself
  db(){ return this._db||(this._db=new Promise((yes,no)=>{ const q=indexedDB.open('footballMath',1); q.onupgradeneeded=()=>q.result.createObjectStore('kv'); q.onsuccess=()=>yes(q.result); q.onerror=q.onblocked=no; })); },
  async mirror(){ if(this.busy) return; this.busy=true;
    try{ const db=await this.db(); while(this.next){ const s=this.next; this.next=null; await new Promise((yes,no)=>{ const t=db.transaction('kv','readwrite',{durability:'strict'}); t.objectStore('kv').put(s,'save'); t.oncomplete=yes; t.onerror=t.onabort=no; }); } }catch(e){} this.busy=false; },
  mirrorOn(){ if(!this.looked&&!HAD_SAVE) return; this.ready=true; this.next=JSON.stringify(saved); this.mirror(); },   // not before newerCopy() has looked, or an empty save could cover a good one
  async newerCopy(){ try{ const look=(async()=>{ const db=await this.db(); return await new Promise((yes,no)=>{ const q=db.transaction('kv').objectStore('kv').get('save'); q.onsuccess=()=>yes(q.result); q.onerror=no; }); })();
      const s=await Promise.race([look,new Promise(r=>setTimeout(()=>r(null),2500))]), d=s&&JSON.parse(s); this.looked=s!==null; return d&&(d.savedAt||0)>LOADED_AT?d:null; }catch(e){ return null; } },
};
/* Bump SAVE_VERSION and add a step to migrateSave() (js/players.js) whenever the shape of
   saved data changes. Never patch old data anywhere else.
   saved = { v, sound, music, qLen, pclock  (this device)   family (family.js)   cur, players:[ newPlayer() … ] } */
const SAVE_VERSION=9;
const withDefaults=d=>Object.assign({sound:true,music:true,qLen:180,pclock:0,cur:0,players:[]},d);
let saved=withDefaults(store.get());
const HAD_SAVE=saved.players.length>0;
const LOADED_AT=saved.savedAt||0;   // before migrateSave() stamps it
/* everything that belongs to one kid */
const newId=()=>Array.from({length:10},()=>'abcdefghjkmnpqrstvwxyz0123456789'[Math.floor(Math.random()*32)]).join('');
const newPlayer=name=>({id:newId(), name, grade:1, stepId:null, win:[], ansMode:'auto', opp:'normal', homeT:'DET', awayT:'CHI', record:{w:0,l:0,t:0}, facts:{},
  skills:{}, games:[], ladderLog:[],   // Coach's Corner: per-skill [right,wrong], last 30 games, last 30 ladder moves
  stars:0, owned:[], gear:{cele:null,ball:null,team:null},   // prizes (rewards.js)
  game:null, played:0, backedUp:0,   // game in progress, time of last answer, games finished at the last backup (save.js)
  weather:'surprise',        // or an id from WEATHERS (stadium.js)
  focus:true});              // focus: mix this kid's trouble facts into games (Coach's Corner switch)
const PLAYER_KEYS=Object.keys(newPlayer(''));
const me=()=>saved.players[saved.cur];   // the player who's playing now

/* ---------- helpers ---------- */
const $=s=>document.querySelector(s);
const r=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const pick=a=>a[Math.floor(Math.random()*a.length)];
let GAME=0;
const wait=ms=>{const id=GAME; return new Promise(res=>setTimeout(()=>{ if(id===GAME) res(); },ms));};
const lerp=(a,b,t)=>a+(b-a)*t;
const MIDY=26.65, FW=53.3;
const clampX=x=>Math.max(-1,Math.min(121,x)), clampY=y=>Math.max(1,Math.min(FW-1,y));
const fmt=s=>{s=Math.max(0,Math.round(s)); return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`};
