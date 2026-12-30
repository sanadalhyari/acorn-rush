/* Nutmeg game-server client. Gives online.js the small part of the Supabase client API it uses
   (channel presence + broadcast, rpc), over one WebSocket to our own server (server/server.js). */
(function(){
'use strict';
function createClient(url){
  let ws=null,open=false,queue=[],rid=0,backoff=500;const chans=new Map(),calls=new Map();
  function connect(){
    ws=new WebSocket(url);
    ws.onopen=()=>{open=true;backoff=500;for(const c of chans.values())c._rejoin();const q=queue;queue=[];q.forEach(raw);};
    ws.onclose=()=>{open=false;for(const[id,c]of calls){c.res({data:null,error:{message:'disconnected'}});calls.delete(id);}
      if(chans.size)setTimeout(connect,backoff=Math.min(backoff*2,8000));else ws=null;};
    ws.onerror=()=>{};
    ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}
      if(m.t==='rpc'){const c=calls.get(m.id);if(c){calls.delete(m.id);c.res(m.error?{data:null,error:m.error}:{data:m.data,error:null});}return;}
      const c=chans.get(m.ch);if(c)c._on(m);};
  }
  function raw(m){if(!ws)connect();if(open)ws.send(JSON.stringify(m));else queue.push(m);}
  function channel(name,opts){
    const key=opts&&opts.config&&opts.config.presence&&opts.config.presence.key;
    const hs={presence:[],broadcast:{}};let state={},status=null,mine=null;
    const c={
      on(type,filter,fn){if(type==='presence')hs.presence.push(fn);else(hs.broadcast[filter.event]=hs.broadcast[filter.event]||[]).push(fn);return c;},
      subscribe(cb){status=cb||(()=>{});chans.set(name,c);raw({t:'join',ch:name,key});
        c._to=setTimeout(()=>{if(status){const s=status;status=null;s('TIMED_OUT');}},10000);return c;},
      async track(meta){mine=meta;raw({t:'track',ch:name,meta});return'ok';},
      async untrack(){mine=null;raw({t:'untrack',ch:name});return'ok';},
      presenceState(){return state;},
      async send(m){raw({t:'b',ch:name,event:m.event,payload:m.payload});return'ok';},
      _rejoin(){raw({t:'join',ch:name,key});if(mine)raw({t:'track',ch:name,meta:mine});},
      _on(m){
        if(m.t==='joined'){clearTimeout(c._to);if(status){const s=status;status=null;s('SUBSCRIBED');}}
        else if(m.t==='err'){clearTimeout(c._to);if(status){const s=status;status=null;s('CHANNEL_ERROR');}}
        else if(m.t==='pres'){state=m.state||{};hs.presence.forEach(f=>f());}
        else if(m.t==='b'){(hs.broadcast[m.event]||[]).forEach(f=>f({payload:m.payload}));}
      }};
    return c;
  }
  return{
    channel,
    async removeChannel(c){for(const[n,x]of chans)if(x===c){raw({t:'leave',ch:n});chans.delete(n);}if(!chans.size&&ws&&open&&!calls.size){const w=ws;setTimeout(()=>{if(!chans.size&&w===ws){ws=null;open=false;w.onclose=null;w.close();}},1500);}return'ok';},
    rpc(fn,args){return new Promise(res=>{const id=++rid;calls.set(id,{res});raw({t:'rpc',id,fn,args});setTimeout(()=>{if(calls.has(id)){calls.delete(id);res({data:null,error:{message:'timeout'}});}},10000);});}
  };
}
window.NMNet={createClient};
})();

/* Acorn Rush: online play.
   Races (quick match or private room), live rivals on the slope, voice chat in private rooms, leaderboards.
   Server: our own game server on Railway (server/index.tsx): lobbies, signalling, voice relay credentials and leaderboards.
   Positions and voice go peer to peer over WebRTC; if a direct link can't be made, positions fall back to the server.
   The game talks to this file through window.NG (set by index.html) and calls NO.tick / NO.onFinish / NO.onBonk / NO.soloEnded. */
(function(){
'use strict';
const CONFIG={
  server:'wss://game-server-production-41493208.up.railway.app', // our game server (server/ folder), e.g. wss://nutmeg-server.up.railway.app
  maxPlayers:4,      // per race (voice is peer to peer, so keep this small)
  quickWait:20,      // (no longer used: the CPU race button shows straight away)
  ice:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}],
  // Add a TURN server here for players on strict mobile networks, e.g. {urls:'turn:turn.example.com:3478',username:'u',credential:'p'}
};
Object.assign(CONFIG,window.NUTMEG_ONLINE||{});
const PROTO=1,POS_HZ_P2P=15,POS_HZ_SERVER=5;

const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;};
const now=()=>performance.now();
const NO=window.NO={inRace:false};

// ---------- identity: a device id and a racing name: ready-made, or typed by the player and checked by the server (server/index.tsx) ----------
const ADJ=['Brave','Happy','Speedy','Sunny','Fuzzy','Lucky','Jolly','Clever','Bouncy','Cosy','Mighty','Swift','Snowy','Merry','Zippy','Plucky','Gentle','Rosy','Daring','Sleepy'];
const ANI=['Otter','Badger','Fox','Bunny','Hedgehog','Owl','Robin','Beaver','Chipmunk','Panda','Puffin','Raccoon','Mole','Wren','Kitten','Pony','Duckling','Moose','Lynx','Squirrel'];
const pick=a=>a[(Math.random()*a.length)|0];
const newName=()=>pick(ADJ)+' '+pick(ANI)+' '+(1+((Math.random()*99)|0));
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16)});
let ME={id:uuid(),name:newName(),best:{}};
try{const j=JSON.parse(localStorage.getItem('nutmeg-online')||'null');if(j&&j.id)ME=Object.assign(ME,j);}catch(e){}
const saveMe=()=>{try{localStorage.setItem('nutmeg-online',JSON.stringify(ME))}catch(e){}};saveMe();
// In a room every phone is told apart by RID, new each time the game opens. ME.id can't do that: iCloud and phone backups copy it
// to the player's other phones, and two phones with one id ignored each other, so each saw only itself, in first place.
const RID=uuid();
const lang=()=>window.I18N?I18N.lang:'en';
// A racing name looks the same on every phone: it is written in the language of the player it belongs to, not of the one who reads it.
const shown=(name,lg)=>window.I18N&&I18N.as?I18N.as(lg,name):String(name);
const nameEl=text=>{const e=el('bdi','',text);e.setAttribute('data-notr','');return e;}; // already in its language: never translated again
const READY=/^[A-Z][a-z]+ [A-Z][a-z]+ \d+$/; // a ready-made name
// Players who may be under 13 can't type a name (voiceAllowed is false for them). If one was typed before we knew, it goes.
const mayType=()=>!(window.NM&&window.NM.voiceAllowed===false);
function fixName(){if(!mayType()&&!READY.test(ME.name)){ME.name=newName();saveMe();}}
const myName=()=>shown(ME.name,lang());

// ---------- server ----------
let sb=null;
function client(){
  if(sb)return sb;
  if(!CONFIG.server||!window.NMNet)return null;
  return sb=window.NMNet.createClient(CONFIG.server);
}
const online=()=>navigator.onLine!==false&&!!client();
const isoWeek=()=>{const d=new Date(Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth(),new Date().getUTCDate()));const day=d.getUTCDay()||7;d.setUTCDate(d.getUTCDate()+4-day);const y=d.getUTCFullYear();return y+'-W'+String(Math.ceil(((d-Date.UTC(y,0,1))/864e5+1)/7)).padStart(2,'0');};

async function submit(kind,value){
  const c=client();if(!c)return;fixName();
  try{const{data,error}=await c.rpc('submit_score',{p_device:ME.id,p_name:ME.name,p_kind:kind,p_value:value|0});if(error)throw error;return data;}catch(e){console.warn('[online] submit',e&&e.message);}
}
async function board(kind,period){
  const c=client();if(!c)throw new Error('offline');
  const{data,error}=await c.rpc('get_board',{p_kind:kind,p_period:period,p_device:ME.id});if(error)throw error;return data;
}

// voice relay (TURN) credentials from our server, for phones that can't link directly
let turnCache=null;
async function iceServers(){
  if(turnCache&&turnCache.exp>Date.now()+600e3)return turnCache.list;
  const c=client();
  try{const{data,error}=await Promise.race([c.rpc('turn',{p_device:ME.id}),new Promise(r=>setTimeout(()=>r({error:'timeout'}),4000))]);
    if(!error&&data&&data.urls&&data.urls.length){turnCache={exp:Date.now()+data.ttl*1000,list:CONFIG.ice.concat([{urls:data.urls,username:data.username,credential:data.credential}])};return turnCache.list;}}catch(e){}
  return CONFIG.ice;
}

// ---------- styles ----------
const css=`
.onRow{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:12px}
.onRow button{margin:0}
button.onBtn{background:#3a7bd5;box-shadow:0 5px 0 #24559c}
button.onBtn:active{box-shadow:0 2px 0 #24559c}
button.onSoft{background:#f1e2c8;color:#3a2410;box-shadow:none;font-size:16px;padding:10px 18px;min-height:44px;margin:0}
button.onSoft[aria-pressed=true]{background:#3a2410;color:#fff}
#onl{z-index:30}
#onl .card{max-width:420px;text-align:left}
#onl h1{font-size:34px;text-align:center}
#onl .onActs button{flex:1 1 140px;min-width:0;border-radius:18px;padding:12px 10px;white-space:normal;text-wrap:balance;text-align:center;line-height:1.15;font-size:clamp(16px,4.6vw,19px)} /* centred, and long labels (Arabic, large text, small phones) wrap instead of running off the button */
#onl .sub{text-align:center;font-size:15px;opacity:.8;margin:2px 0 10px}
.onSeg{display:flex;gap:6px;justify-content:center;margin:8px 0}
.onList{list-style:none;margin:10px 0;padding:0;display:flex;flex-direction:column;gap:6px}
.onList li{display:flex;align-items:center;gap:10px;background:#fff;border:2px solid #f1e2c8;border-radius:14px;padding:8px 12px;font-size:16px}
.onList li.me{border-color:#ff8a1f}
.onList .rk{font-weight:700;width:2.2em;text-align:right;color:#d2481c}
.onList .nm{flex:1;line-height:1.2;overflow-wrap:anywhere}
.onList .vl{white-space:nowrap;font-size:15px}
.onList li{min-height:48px}
.onList li.me{background:#fff7e6;box-shadow:0 0 0 2px #ffd34a}
.onList .vl{font-weight:700}
.onList .onDot{width:14px;height:14px;border-radius:50%;flex:none;border:2px solid rgba(0,0,0,.15)}
.onList button{margin:0;padding:6px 10px;font-size:14px;min-height:38px;background:#f1e2c8;color:#3a2410;box-shadow:none}
.onList button[aria-pressed=true]{background:#d2481c;color:#fff}
.onCode{font-size:40px;font-weight:700;letter-spacing:.18em;text-align:center;color:#3a2410;margin:6px 0}.onCode.num{letter-spacing:0;text-indent:0}
.onKeys{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;margin:10px 0}
.onKeys button{margin:0;padding:0;min-height:46px;font-size:20px;background:#f1e2c8;color:#3a2410;box-shadow:0 3px 0 #d9c4a0}
.onActs{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:12px}.onActs button{margin:0}
.onNote{font-size:13px;opacity:.75;text-align:center;margin:8px 0 0}
#onCount{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font:700 120px Fredoka,sans-serif;color:#fff;text-shadow:0 6px 24px rgba(0,0,0,.45);pointer-events:none;z-index:25}
#onMic{position:fixed;left:14px;bottom:calc(40px + var(--sb,0px));z-index:26;margin:0;width:56px;height:56px;min-height:0;padding:0;border-radius:50%;font-size:24px;background:rgba(30,20,10,.6);box-shadow:none}
#onMic[aria-pressed=true]{background:#2fa37f}
#onPlace{background:#3a7bd5}
#onl .onMore{flex:none;margin:0 0 0 6px;width:34px;height:30px;min-height:0;padding:0;border-radius:10px;font-size:18px;line-height:1;background:rgba(0,0,0,.06);color:inherit;box-shadow:none}
#onStand{position:fixed;right:10px;top:calc(80px + var(--st,0px));z-index:5;margin:0;padding:4px;list-style:none;background:rgba(30,20,10,.42);border-radius:12px;pointer-events:none;font:600 12px Fredoka,system-ui,sans-serif;color:#fff;min-width:118px}
#onStand li{display:flex;align-items:center;gap:5px;padding:2px 6px;border-radius:8px;line-height:1.25;white-space:nowrap}
#onStand li.me{background:rgba(255,255,255,.22);font-weight:700}
#onStand .p{width:14px;text-align:center;opacity:.85}#onStand .n{flex:1;max-width:104px;overflow:hidden;text-overflow:ellipsis}#onStand .m{opacity:.95;font-variant-numeric:tabular-nums}
#onStand .lead .p{color:#ffd34a;opacity:1}
#onDeaf{position:fixed;left:78px;bottom:calc(44px + var(--sb,0px));z-index:26;margin:0;width:48px;height:48px;min-height:0;padding:0;border-radius:50%;font-size:20px;background:rgba(30,20,10,.6);box-shadow:none}
#onDeaf[aria-pressed=true]{background:#d2481c}
#onMic{transition:box-shadow .08s}
.onName{font-size:26px;font-weight:700;text-align:center;margin:6px 0 12px;color:#d2481c}
.onType{display:block;box-sizing:border-box;width:100%;min-height:52px;margin:10px 0;padding:0 14px;border:2px solid #f1e2c8;border-radius:14px;background:#fff;color:#3a2410;font:600 20px Fredoka,'Baloo Bhaijaan 2',system-ui,sans-serif;text-align:center;user-select:text;-webkit-user-select:text}
.onType:focus{outline:3px solid #ff8a1f}
#onl .onBad{color:#b3260f;opacity:1;font-weight:700}
.onPick{display:flex;align-items:center;gap:12px;margin:8px 0;font-size:16px}.onPick span{flex:1}.onPick select{flex:1.4;min-height:46px;font:600 17px Fredoka,system-ui,sans-serif;padding:0 12px;border:2px solid #f1e2c8;border-radius:14px;background:#fff;color:#3a2410}
.onRd{font-size:13px;font-weight:700;white-space:nowrap;opacity:.65}.onList .onRd,.onList .nm .onVs{display:block;margin-top:2px}.onRd.ok{color:#1f7a5c;opacity:1}.onList small{font-size:13px;opacity:.75}
button.onOk{background:#2fa37f;box-shadow:0 5px 0 #1f7a5c}
.onVs{font-size:12px;opacity:.7;white-space:nowrap}
.onHint{background:#e8f6ef;border-radius:12px;padding:8px 12px;font-size:14px;text-align:center;margin:8px 0 0}
.onTalk{outline:3px solid #2fa37f;outline-offset:1px}
`;
document.head.appendChild(Object.assign(document.createElement('style'),{textContent:css}));

// ---------- panel ----------
const ov=el('div','ov hidden');ov.id='onl';const card=el('div','card');ov.appendChild(card);document.body.appendChild(ov);
const count=el('div','hidden');count.id='onCount';document.body.appendChild(count);
const micBtn=el('button','hidden','🎤');micBtn.id='onMic';micBtn.setAttribute('aria-pressed','false');micBtn.setAttribute('aria-label','Microphone');document.body.appendChild(micBtn);
const deafBtn=el('button','hidden','🔈');deafBtn.id='onDeaf';deafBtn.setAttribute('aria-pressed','false');deafBtn.setAttribute('aria-label','Mute everyone');document.body.appendChild(deafBtn);
let backTo=null; // which game screen to show again when the panel closes
function openPanel(render){if(window.FX)FX.clear(); // a win celebration ends when the screen changes
  const s=$('start'),o=$('over');backTo=!s.classList.contains('hidden')?s:!o.classList.contains('hidden')?o:backTo;if(backTo)backTo.classList.add('hidden');
 if(!NO.inRace){for(const id of['hud','speed','kmh','prog','combo','ghostTag','aim'])if($(id))$(id).classList.add('hidden');if($('pows'))$('pows').innerHTML='';} // the last solo run's numbers shouldn't show behind the race panel
 ov.classList.remove('hidden');render();}
function closePanel(){ov.classList.add('hidden');if(backTo&&!NO.inRace)backTo.classList.remove('hidden');}
function view(nodes,v){card.dataset.v=v||'';card.replaceChildren(...nodes.filter(Boolean));}
function btn(txt,fn,cls){const b=el('button',cls||'',txt);b.dataset.k=txt;b.onclick=fn;return b;} // data-k keeps the English label for checks, even when the screen shows Arabic
const hx=n=>'#'+(n>>>0).toString(16).padStart(6,'0');

// entry buttons on the start and game-over cards
function addEntry(cardEl){
  if(!cardEl||cardEl.querySelector('.onRow'))return;
  const row=el('div','onRow');row.append(btn('🏁 Online race',()=>openPanel(menuView),'onBtn'),btn('🏆 Leaderboards',()=>openPanel(()=>boardView(NG.endBest&&NG.endBest()?'endless':'run','week')),'onSoft'));
  cardEl.appendChild(row);
}
function addHome(){ // the main menu has its own places for the two: a mode next to Endless run, and a tile in the bottom row
  const m=$('modes'),n=$('nav');if(!m||!n||m.querySelector('.onBtn'))return;
  const race=btn('🏁 Online race',()=>openPanel(menuView),'onBtn');race.dataset.cost=4;race.innerHTML='<i>🏁</i><span>Online race<small>With friends</small></span>';m.appendChild(race);
  const rank=btn('🏆 Leaderboards',()=>openPanel(()=>boardView(NG.endBest&&NG.endBest()?'endless':'run','week')),'tile onRank');rank.setAttribute('aria-label','Leaderboards');rank.innerHTML='<i class="ic">🏆</i>Ranking';n.appendChild(rank);
  if(window.gateUI)gateUI();
}
function hookCards(){addHome();addEntry($('over')&&$('over').querySelector('.card'));}
hookCards();new MutationObserver(hookCards).observe(document.body,{childList:true});

// ---------- views ----------
function offlineView(){view([el('h1','','Online race'),el('p','sub','Online play needs an internet connection. You can still race 3 CPU squirrels.'),el('div','onActs'),]);card.lastChild.append(btn('Race CPU squirrels',()=>botRace(),'onBtn'),btn('Back',closePanel,'onSoft'));}
function nameRow(){
  const li=el('li','me');const nm=el('span','nm');nm.append(nameEl(myName()));
  li.append(el('span','onDot'),nm,btn('Change',()=>nameView(menuView)));
  li.firstChild.style.background=hx((NG.look().deck)||0xb5542a);
  const ul=el('ul','onList');ul.appendChild(li);return ul;
}
// Change my racing name: type one, or pick two words from the lists and a number.
const nameTaken=n=>!!(room&&room.members.some(m=>m.id!==RID&&m.name===n));
function setName(n,back){ME.name=n;saveMe();if(room&&room.tell)room.tell({});back();}
const NAME_WHY={short:'Use at least 3 letters.',long:'That name is too long.',chars:'Use letters, numbers and single spaces only.',digits:'Use 4 numbers at most.',rude:'That name can’t be used. Please pick another one.',locked:'This name was taken away after a report. You can use a ready-made name.'};
function nameView(back){
  if(!mayType())return readyView(back,back);
  const inp=el('input','onType');inp.type='text';inp.maxLength=16;inp.autocomplete='off';inp.spellcheck=false;inp.setAttribute('autocapitalize','words');inp.setAttribute('enterkeyhint','done');inp.dir='auto';
  inp.setAttribute('aria-label','Your racing name');inp.value=READY.test(ME.name)?'':ME.name;inp.placeholder='Type your name';
  for(const t of['keydown','keyup'])inp.addEventListener(t,e=>{e.stopPropagation();if(t==='keydown'&&e.key==='Enter')save.click();}); // the game's own keys (space starts a run) must not hear the typing
  const info='Everyone can see this name, also people you don’t know. Don’t use your full name.',warn=el('p','onNote',info);
  const say=(t,bad)=>{warn.textContent=t;warn.classList.toggle('onBad',!!bad);};inp.oninput=()=>say(info);
  const save=btn('Save',async()=>{
    const n=inp.value.normalize('NFC').replace(/\s+/g,' ').trim();
    if(n===ME.name)return back();
    if([...n].length<3)return say(NAME_WHY.short,1);if(nameTaken(n))return say('Somebody in this room has that name.',1);
    save.disabled=true;say('Checking…');
    const{data,error}=await client().rpc('check_name',{p_name:n,p_device:ME.id});if(!save.isConnected)return;save.disabled=false;
    if(error||!data)return say('Could not check the name. Try again in a moment.',1);
    if(data.why)return say(NAME_WHY[data.why]||NAME_WHY.rude,1);
    inp.blur();setName(n,back);
  },'onBtn');
  const acts=el('div','onActs');acts.append(save,btn('🎲 Ready-made name',()=>readyView(()=>nameView(back),back),'onSoft'),btn('Back',back,'onSoft'));
  view([el('h1','','Your racing name'),inp,warn,acts],'name');
}
function readyView(back,done){
  const[a0,b0,n0]=(READY.test(ME.name)?ME.name:newName()).split(' '),show=el('p','onName');
  const sel=(label,list,cur)=>{const l=el('label','onPick'),x=el('select');for(const v of list){const o=el('option','',v);o.value=v;o.selected=v===cur;x.append(o);}x.onchange=upd;l.append(el('span','',label),x);return l;};
  const val=()=>[...box.querySelectorAll('select')].map(x=>x.value).join(' ');
  function upd(){const t=nameTaken(val());show.textContent=val();warn.textContent=t?'Somebody in this room has that name.':'Other players see this name in races and on the leaderboards.';save.disabled=t;}
  const box=el('div'),warn=el('p','onNote'),save=btn('Save',()=>setName(val(),done),'onBtn');
  box.append(sel('First word',ADJ,a0),sel('Animal',ANI,b0),sel('Number',Array.from({length:99},(_,i)=>String(i+1)),n0));
  const acts=el('div','onActs');acts.append(save,btn('🎲 Surprise me',()=>{const w=newName().split(' ');box.querySelectorAll('select').forEach((x,i)=>{x.value=w[i];});upd();},'onSoft'),btn('Back',back,'onSoft'));
  view([el('h1','','Your racing name'),show,box,warn,acts],'name');upd();
}
function menuView(){
  fixName();
  if(!online())return offlineView();
  const acts=el('div','onActs');
  acts.append(btn('Quick race',()=>quickMatch(),'onBtn'),btn('Create room',()=>createRoom()),btn('Join with code',()=>joinView()));
  acts.append(btn('🏆 Weekly event',()=>eventView(),'onBtn'));
  view([el('h1','','Online race'),el('p','sub','Race up to 3 other squirrels down the same slope. You keep every acorn you collect.'),
    el('p','onNote','Your racing name'),nameRow(),acts,
    el('p','onNote','Voice chat is only in private rooms, with friends who have your code. Your mic stays off until you tap it.'),
    (()=>{const a=el('div','onActs');a.append(btn('Back',closePanel,'onSoft'));return a;})()]);
}
function joinView(){
  let code='';const out=el('div','onCode','____');
  const keys=el('div','onKeys');const AB='ABCDEFGHJKLMNPQRSTUVWXYZ';
  const upd=()=>{out.textContent=(code+'____').slice(0,4);go.disabled=code.length<4;};
  for(const ch of AB)keys.append(btn(ch,()=>{if(code.length<4){code+=ch;upd();}}));
  const go=btn('Join',()=>joinRoom(code),'onBtn');
  const acts=el('div','onActs');acts.append(btn('⌫',()=>{code=code.slice(0,-1);upd();},'onSoft'),go,btn('Back',menuView,'onSoft'));
  view([el('h1','','Join a room'),el('p','sub','Type the 4-letter code your friend sees.'),out,keys,acts]);upd();
}
const boardName=r=>{const e=el('span','nm');e.append(nameEl(shown(r.name,lang())));return e;}; // ready-made names in this phone's language, typed ones as they are
// a typed name on a board can be reported too (App Store guideline 1.2)
function reportHold(li,r,kind){if(READY.test(r.name)||!supportAddr())return;const b=btn('⚠️',()=>mailReport(r.name,['Leaderboard: '+kind+', place '+r.rank+', score '+r.value]),'onMore');b.setAttribute('aria-label','Report '+r.name);li.append(b);}
async function boardView(kind,period){
  const seg1=el('div','onSeg'),seg2=el('div','onSeg');
  const mk=(seg,opts,cur,fn)=>{for(const[k,t]of opts){const b=btn(t,()=>fn(k),'onSoft');b.setAttribute('aria-pressed',String(k===cur));seg.append(b);}};
  mk(seg1,[['endless','Endless'],['run','Best run'],['wins','Race wins']],kind,k=>boardView(k,period));
  mk(seg2,[['week','This week'],['all','All time']],period,p=>boardView(kind,p));
  const list=el('ul','onList');list.append(el('li','',online()?'Loading…':'Leaderboards need an internet connection.'));
  const mine=el('p','onNote','');
  const acts=el('div','onActs');acts.append(btn('Back',()=>NO.inRace?resultsView():closePanel(),'onSoft'));
  view([el('h1','','Leaderboards'),seg1,seg2,list,mine,el('p','onNote',(kind==='endless'?'Highest score in one endless run.':kind==='run'?'Most acorns in one solo run.':'Online races won against other players.')+(period==='week'?' Resets every Monday.':'')),acts]);
  if(!online())return;
  try{if(kind==='endless')await sendEndless();const d=await board(kind,period);if(kind==='endless'&&d.kind!=='endless')throw new Error('no endless board');
    list.replaceChildren();
    if(!d.top.length)list.append(el('li','','No scores yet. Be the first!'));
    for(const r of d.top){const li=el('li',r.me?'me':'');li.append(el('span','rk','#'+r.rank),boardName(r),el('span','vl',kind==='endless'?'🏅 '+r.value.toLocaleString():(kind==='run'?'🌰 ':'🏆 ')+r.value));if(!r.me)reportHold(li,r,kind);list.append(li);}
    mine.textContent=d.me?('You ('+d.me.name+') are #'+d.me.rank+' with '+d.me.value+'.'):(kind==='endless'?'Play an endless run to get on the board.':kind==='run'?'Finish a run to get on the board.':'Win an online race to get on the board.');
  }catch(e){list.replaceChildren(el('li','','Could not load the leaderboard. Try again in a moment.'));}
}

// ---------- rooms ----------
let room=null;
const codeAB='ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode=()=>Array.from({length:4},()=>codeAB[(Math.random()*codeAB.length)|0]).join('');

const GRACE=8000; // ms
class Room{
  constructor(code,opts){this.code=code;this.quick=!!opts.quick;this.voice=!opts.quick;this.peers=new Map();this.members=[];this.t0=Date.now();this.race=null;this.fins=new Map();this.queue=new Map();this.closed=false;this.lastPos=0;this.gone=new Map();this.raced=false;
    this.meta={id:RID,pid:ME.id,t:this.t0,v:PROTO,rv:1,busy:false,rd:false,fin:null};}
  async join(){
    fixName();
    const c=client();
    this.ice=await iceServers(); // before anyone connects, so every link can use the relay
    this.ch=c.channel('nm:room:'+this.code,{config:{broadcast:{self:false,ack:false},presence:{key:RID}}});
    this.ch.on('presence',{event:'sync'},()=>this.sync());
    this.ch.on('broadcast',{event:'m'},({payload})=>this.onMsg(payload,'srv'));
    await new Promise((res,rej)=>{const to=setTimeout(()=>rej(new Error('timeout')),10000);this.ch.subscribe(s=>{if(s==='SUBSCRIBED'){clearTimeout(to);res();}else if(s==='CHANNEL_ERROR'||s==='TIMED_OUT'){clearTimeout(to);rej(new Error(s));}});});
    await this.tell({});
  }
  // What everyone in the room knows about me. The server keeps it and sends it again to anyone who reconnects, so it can't get lost the way a single message can.
  // rv: 1 = this build has the Ready button. rd: ready for the next race. fin: my result in the last race (k says which race).
  tell(patch){Object.assign(this.meta,patch,{name:ME.name,lg:lang(),eq:NG.look(),tv:NG.tv});return this.ch.track(Object.assign({},this.meta)).catch(()=>{});}
  whoIs(id){const m=this.members.find(x=>x.id===id);return m||(this.known&&this.known.get(id));}
  sync(){
    const st=this.ch.presenceState();const list=[];
    for(const k in st){const m=st[k][0];if(m&&m.v===PROTO)list.push(m);}
    list.sort((a,b)=>a.t-b.t||(a.id<b.id?-1:1));
    this.members=list;this.known=this.known||new Map();for(const m of list)this.known.set(m.id,m);
    const mine=list.findIndex(m=>m.id===RID);
    if(!this.race&&list.some((m,i)=>i<mine&&m.name===ME.name)){const w=ME.name.replace(/ ?\d+$/,'')+' ';do ME.name=w+(1+((Math.random()*99)|0));while(list.some(m=>m.name===ME.name));saveMe();this.tell({});} // two racers with one name: the one who came later gets another number
    const ids=new Set(list.map(m=>m.id));
    for(const m of list)if(m.id!==RID&&!this.peers.has(m.id))this.connect(m.id);
    // Somebody missing may only have lost the connection for a moment: they count as gone after GRACE, or at once when they said goodbye.
    for(const id of ids)if(this.gone.has(id)){clearTimeout(this.gone.get(id));this.gone.delete(id);}
    for(const id of new Set([...this.peers.keys(),...rivals.keys()]))if(!ids.has(id)&&!this.gone.has(id)&&!(rivals.get(id)||{}).left)
      this.gone.set(id,setTimeout(()=>this.lost(id),GRACE));
    if(this.race)for(const m of list){const r=rivals.get(m.id);if(r&&r.left){r.left=false;}
      if(m.fin&&m.fin.k===this.race.k)this.gotFin(m.id,m.fin);}
    this.changed();
  }
  lost(id){if(this.closed)return;clearTimeout(this.gone.get(id));this.gone.delete(id);this.drop(id);const r=rivals.get(id);if(r){r.left=true;r.obj.g.visible=false;}this.changed();}
  gotFin(id,f){
    if(id===RID||!this.race||!this.race.ids.includes(id)||this.fins.has(id)||!(f.time>0))return;
    this.fins.set(id,{time:f.time,nuts:f.n});const r=rivals.get(id);if(r)r.done=true;
  }
  changed(){if(this.onChange)this.onChange();if(this.race&&this.race.shown&&card.dataset.v==='results')resultsView();this.tryStart();}
  // the group stays together: the next race starts only when everybody in the room is ready
  get racers(){return this.members.slice(0,CONFIG.maxPlayers);}
  isReady(m){return !m.busy&&(m.rv?!!m.rd:true);} // builds from before the Ready button: ready when they are back in the room
  tryStart(){
    if(this.closed||this.race||!this.isHost||this.gone.size||room!==this)return;const l=this.racers;
    if(l.length>1&&l.some(m=>m.id===RID)&&l.every(m=>this.isReady(m)))hostStart(l);
  }
  get host(){return this.members[0]&&this.members[0].id;}
  get isHost(){return this.host===RID;}
  send(y,data,to){
    const msg=Object.assign({y,f:RID},data);if(to)msg.to=to;
    this.ch.send({type:'broadcast',event:'m',payload:msg}).catch(()=>{});
  }
  // --- WebRTC: one link per pair; the lower id offers. Data channel for positions, audio for voice rooms. ---
  connect(id){
    const pc=new RTCPeerConnection({iceServers:this.ice||CONFIG.ice,iceTransportPolicy:CONFIG.relayOnly?'relay':'all'});const p={id,pc,dc:null,sender:null,audio:null,muted:isMuted(id),cands:[],ice:'new',tries:0};
    this.peers.set(id,p);
    pc.onicecandidate=e=>{if(e.candidate)this.send('ice',{c:e.candidate.toJSON()},id);};
    pc.ondatachannel=e=>this.wire(p,e.channel);
    pc.ontrack=e=>{
      if(!voiceWith(this,id))return; // blocked player or voice off: never play them
      if(!p.audio){p.audio=new Audio();p.audio.autoplay=true;p.audio.setAttribute('playsinline','');document.body.appendChild(p.audio);p.audio.style.display='none';}
      p.audio.srcObject=e.streams[0]||new MediaStream([e.track]);p.audio.muted=p.muted||deaf;playAudio(p);
      watchLevel(p);
    };
    // a dropped or failed link retries itself (ICE restart), up to 3 times
    pc.oniceconnectionstatechange=()=>{const s=pc.iceConnectionState;p.ice=s;
      if(s==='failed'||s==='disconnected'){clearTimeout(p.rt);p.rt=setTimeout(()=>this.restart(p),s==='failed'?300:4000);}
      else if(s==='connected'||s==='completed'){clearTimeout(p.rt);p.tries=0;p.failed=false;}
      if(this.onChange&&!this.race)this.onChange();};
    if(RID<id){
      if(voiceWith(this,id)){const tr=pc.addTransceiver('audio',{direction:'sendrecv'});p.sender=tr.sender;if(mic.track)p.sender.replaceTrack(mic.track);}
      this.wire(p,pc.createDataChannel('pos',{ordered:false,maxRetransmits:0}));
      pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>this.send('sdp',{d:pc.localDescription.toJSON()},id)).catch(e=>console.warn('[online] offer',e));
    }
    return p;
  }
  restart(p){
    if(this.closed||this.peers.get(p.id)!==p)return;const s=p.pc.iceConnectionState;if(s==='connected'||s==='completed')return;
    if(++p.tries>3){p.failed=true;if(this.onChange&&!this.race)this.onChange();return;}
    if(RID<p.id)p.pc.createOffer({iceRestart:true}).then(o=>p.pc.setLocalDescription(o)).then(()=>this.send('sdp',{d:p.pc.localDescription.toJSON()},p.id)).catch(()=>{});
    else this.send('rs',{},p.id); // ask the side that offers to restart
  }
  wire(p,dc){p.dc=dc;dc.onmessage=e=>{try{this.onMsg(JSON.parse(e.data),'p2p');}catch(x){}};}
  async onSignal(m){
    let p=this.peers.get(m.f);if(!p)p=this.connect(m.f);
    const pc=p.pc;
    try{
      if(m.y==='sdp'){
        await pc.setRemoteDescription(m.d);
        if(m.d.type==='offer'){
          const tr=pc.getTransceivers().find(t=>t.receiver&&t.receiver.track&&t.receiver.track.kind==='audio');
          if(tr&&!voiceWith(this,m.f))tr.direction='inactive';
          if(tr&&voiceWith(this,m.f)){tr.direction='sendrecv';p.sender=tr.sender;if(mic.track)await p.sender.replaceTrack(mic.track);}
          await pc.setLocalDescription(await pc.createAnswer());this.send('sdp',{d:pc.localDescription.toJSON()},m.f);
        }
        for(const c of p.cands)await pc.addIceCandidate(c).catch(()=>{});p.cands=[];
      }else if(m.y==='ice'){
        if(pc.remoteDescription)await pc.addIceCandidate(m.c).catch(()=>{});else p.cands.push(m.c);
      }
    }catch(e){console.warn('[online] signal',e);}
  }
  drop(id){const p=this.peers.get(id);if(!p)return;clearTimeout(p.rt);try{p.pc.close();}catch(e){}if(p.audio){p.audio.srcObject=null;p.audio.remove();}this.peers.delete(id);}
  onMsg(m,via){
    if(!m||m.f===RID||(m.to&&m.to!==RID))return;
    if(m.y==='sdp'||m.y==='ice')return this.onSignal(m);
    if(m.y==='rs'){const p=this.peers.get(m.f);if(p&&RID<p.id){p.tries=Math.max(0,p.tries-1);this.restart(p);}return;}
    if(m.y==='p')return onPos(m);
    if(m.y==='go')return onGo(m);
    if(m.y==='bye')return this.lost(m.f);
    // a result counts only for the race it belongs to; older builds don't say which one, so theirs is taken if the race is running
    if(m.y==='fin'){const w=this.whoIs(m.f);if(this.race&&(m.k===this.race.k||m.k===undefined&&this.race.start&&!(w&&w.rv))){this.gotFin(m.f,m);this.changed();}return;}
  }
  sendPos(s){
    const t=now(),msg={y:'p',f:RID,x:+s.x.toFixed(2),h:+s.h.toFixed(2),z:+s.z.toFixed(2),vx:+s.vx.toFixed(2),sp:+s.sp.toFixed(1),b:s.bonk?1:0,n:s.nuts,k:this.race.k,rt:Math.round(t-this.race.start)};
    let viaSrv=false;
    if(t-this.lastPos>=1000/POS_HZ_P2P){
      for(const p of this.peers.values()){if(p.dc&&p.dc.readyState==='open'){try{p.dc.send(JSON.stringify(msg));}catch(e){viaSrv=true;}}else viaSrv=true;}
      this.lastPos=t;
    }
    if(viaSrv&&t-(this.lastSrv||0)>=1000/POS_HZ_SERVER){this.lastSrv=t;this.ch.send({type:'broadcast',event:'m',payload:msg}).catch(()=>{});}
  }
  setBusy(b,rd){return this.tell({busy:b,rd:!!rd});}
  async leave(){this.closed=true;for(const t of this.gone.values())clearTimeout(t);this.gone.clear();this.send('bye',{});for(const id of[...this.peers.keys()])this.drop(id);try{await this.ch.untrack();}catch(e){}try{await client().removeChannel(this.ch);}catch(e){}}
}

// ---------- microphone and voice ----------
const mic={track:null,stream:null,an:null,buf:null,lvl:0};
let deaf=false,micDenied=false;
const pidOf=id=>{const m=room&&room.whoIs&&room.whoIs(id);return m&&m.pid||id;}; // room id -> the player's lasting id, for blocks, mutes and reports
const isMuted=id=>(ME.muted||[]).includes(pidOf(id));
// ---------- safety: block, report, and voice off for younger players (App Store guideline 1.2) ----------
const isBlocked=id=>(ME.blocked||[]).includes(pidOf(id));
const voiceOK=()=>!(window.NM&&window.NM.voiceAllowed===false);       // a missing value means allowed
const voiceWith=(r,id)=>!!(r&&r.voice&&voiceOK()&&!isBlocked(id));
function setBlocked(id,on){
  const pid=pidOf(id);ME.blocked=(ME.blocked||[]).filter(x=>x!==pid);if(on)ME.blocked.push(pid);ME.blocked=ME.blocked.slice(-100);saveMe();
  const p=room&&room.peers&&room.peers.get(id);
  if(p&&on){ // cut the voice link both ways at once: stop playing them, stop sending my mic
    if(p.audio){p.audio.muted=true;p.audio.srcObject=null;p.audio.remove();p.audio=null;}
    if(p.sender)p.sender.replaceTrack(null).catch(()=>{});p.sender=null;p.an=null;}
}
function supportAddr(){try{return(window.NM&&NM.CONFIG&&NM.CONFIG.links&&NM.CONFIG.links.support)||'';}catch(e){return'';}}
function mailReport(name,lines){
  const to=supportAddr();if(!to)return;
  const body=['I want to report a player in Acorn Rush.','','Racing name: '+name,...lines,'Time: '+new Date().toISOString(),'My player id: '+ME.id,'','What happened:',''].join('\n');
  const u='mailto:'+to+'?subject='+encodeURIComponent('Report a player: '+name)+'&body='+encodeURIComponent(body);
  if(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform())location.href=u;else window.open(u,'_blank');
}
function reportPlayer(id,name){mailReport(name,['Player id: '+pidOf(id),'Room: '+((room&&room.code)||'-')]);}
function playerView(id,name,back){
  const b=isBlocked(id),acts=el('div','onActs');
  acts.append(btn(b?'Unblock':'🚫 Block',()=>{setBlocked(id,!b);NG.toast(b?name+' unblocked':name+' blocked. You won’t hear them or be matched with them.');back();},b?'onSoft':'onBtn'));
  if(supportAddr())acts.append(btn('⚠️ Report',()=>reportPlayer(id,name),'onSoft'));
  acts.append(btn('Back',back,'onSoft'));
  const h=el('h1','');h.append(nameEl(name));view([h,el('p','sub',b?'You have blocked this player.':'Blocking stops their voice and keeps them out of your quick races. Report sends our team an email about them.'),acts]);
}
function moreBtn(id,name,back){const b=btn('⋯',()=>playerView(id,name,back),'onMore');b.setAttribute('aria-label','Report or block '+name);return b;}
function setMuted(p,on){p.muted=on;if(p.audio)p.audio.muted=on||deaf;const pid=pidOf(p.id);ME.muted=(ME.muted||[]).filter(x=>x!==pid);if(on)ME.muted.push(pid);ME.muted=ME.muted.slice(-50);saveMe();}
// phones can block a voice that starts without a tap: retry on the next tap anywhere
function playAudio(p){if(!p.audio)return;const pr=p.audio.play();if(pr&&pr.catch)pr.catch(()=>{p.blocked=true;});}
addEventListener('pointerdown',()=>{if(!room||!room.peers)return;for(const p of room.peers.values())if(p.audio&&(p.blocked||p.audio.paused)){p.blocked=false;playAudio(p);}if(actx&&actx.state!=='running')actx.resume().catch(()=>{});},true);
async function micOn(){if(!voiceOK())return false;
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){NG.toast('Voice chat is not available on this device');return false;}
  try{
    mic.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    mic.track=mic.stream.getAudioTracks()[0];micDenied=false;
  }catch(e){micDenied=true;NG.toast('Microphone is blocked');if(room&&room.onChange&&!room.race)room.onChange();return false;}
  if(room)for(const p of room.peers.values())if(p.sender)p.sender.replaceTrack(mic.track).catch(()=>{});
  try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();const an=actx.createAnalyser();an.fftSize=256;actx.createMediaStreamSource(mic.stream).connect(an);mic.an=an;mic.buf=new Uint8Array(an.frequencyBinCount);}catch(e){}
  return true;
}
function micOff(){
  if(room&&room.peers)for(const p of room.peers.values())if(p.sender)p.sender.replaceTrack(null).catch(()=>{});
  if(mic.stream)mic.stream.getTracks().forEach(t=>t.stop());mic.stream=mic.track=mic.an=null;mic.lvl=0;micUI();
}
function micUI(){micBtn.setAttribute('aria-pressed',String(!!mic.track));micBtn.textContent=mic.track?'🎙️':'🎤';micBtn.setAttribute('aria-label',mic.track?'Turn microphone off':'Turn microphone on');if(!mic.track)micBtn.style.boxShadow='';}
async function toggleMic(){if(mic.track)micOff();else await micOn();micUI();if(room&&room.onChange&&!room.race)room.onChange();}
micBtn.onclick=toggleMic;
function toggleDeaf(){deaf=!deaf;deafBtn.setAttribute('aria-pressed',String(deaf));deafBtn.textContent=deaf?'🔇':'🔈';deafBtn.setAttribute('aria-label',deaf?'Hear everyone again':'Mute everyone');
  if(room&&room.peers)for(const p of room.peers.values())if(p.audio)p.audio.muted=p.muted||deaf;if(room&&room.onChange&&!room.race)room.onChange();}
deafBtn.onclick=toggleDeaf;
function showMic(){const v=!!(room&&room.voice&&voiceOK());micBtn.classList.toggle('hidden',!v);deafBtn.classList.toggle('hidden',!v);}
// the mic never stays on in the background
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mic.track){micOff();}});
// who is talking: levels from each friend's voice, held briefly so the highlight doesn't flicker
let actx=null;
function watchLevel(p){
  try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();if(p.src)p.src.disconnect();p.src=actx.createMediaStreamSource(p.audio.srcObject);const an=actx.createAnalyser();an.fftSize=256;p.src.connect(an);p.an=an;p.buf=new Uint8Array(an.frequencyBinCount);}catch(e){}
}
const level=(an,buf)=>{an.getByteTimeDomainData(buf);let m=0;for(const v of buf)m=Math.max(m,Math.abs(v-128));return m;};
function talking(p){if(!p||!p.an||p.muted||deaf)return false;const t=now();if(level(p.an,p.buf)>10)p.talkT=t;return t-(p.talkT||-1e9)<350;}
function voiceTick(){
  requestAnimationFrame(voiceTick);
  if(!room||!room.voice||!room.peers)return;
  for(const p of room.peers.values()){const on=talking(p);if(p.row&&p.row.isConnected)p.row.classList.toggle('onTalk',on);const r=rivals.get(p.id);if(r&&r.spk)r.spk.visible=on&&!r.left;}
  if(mic.an){const l=Math.min(1,level(mic.an,mic.buf)/40);mic.lvl+=(l-mic.lvl)*(l>mic.lvl?.6:.15);micBtn.style.boxShadow='0 0 0 '+(3+mic.lvl*12).toFixed(1)+'px rgba(47,163,127,.45)';}
}
requestAnimationFrame(voiceTick);
function voiceState(p){if(!p)return'';if(p.failed)return'voice unavailable';const s=p.ice;if(s==='connected'||s==='completed')return'';return'connecting…';}

// ---------- lobby flows ----------
async function enter(code,opts){
  if(room)await room.leave();
  room=new Room(code,opts);
  view([el('h1','','Connecting…'),el('p','sub','Finding the slope.')]);
  try{await room.join();}catch(e){room=null;view([el('h1','','Could not connect'),el('p','sub','The race server did not answer. Check your internet and try again.'),btn('Back',menuView,'onSoft')]);return null;}
  showMic();return room;
}
async function createRoom(){const r=await enter(newCode(),{quick:false});if(r){r.onChange=freshLobby;lobbyView();}}
async function joinRoom(code){
  const r=await enter(code,{quick:false});if(!r)return;
  r.onChange=freshLobby;
  setTimeout(()=>{if(room===r&&r.members.length<2&&!r.race){view([el('h1','','Room is empty'),el('p','sub','Nobody is in room '+code+' right now. Check the code with your friend.'),(()=>{const a=el('div','onActs');a.append(btn('Wait here',lobbyView,'onSoft'),btn('Back',async()=>{await leaveRoom();menuView();},'onSoft'));return a;})()]);}},2500);
  lobbyView();
}
NO.leave=async function(){await leaveRoom();NG.raceQuit(false);backTo=$('start');closePanel();}; // from the in-race pause menu
async function leaveRoom(){if(room){const r=room;room=null;await r.leave();}micOff();micBtn.classList.add('hidden');deafBtn.classList.add('hidden');clearRivals();NO.inRace=false;}
const freshLobby=()=>{if(card.dataset.v!=='name'&&card.dataset.v!=='invite')lobbyView();}; // somebody else's change never closes the page I am using
function lobbyView(){
  if(!room||room.race)return;showMic();if(!voiceOK()&&mic.track)micOff();
  const r=room,ul=el('ul','onList');
  for(const m of r.members){
    const li=el('li',m.id===RID?'me':'');const dot=el('span','onDot');dot.style.background=hx((m.eq&&deckOf(m.eq))||0xb5542a);
    const nm=el('span','nm');nm.append(nameEl(shown(m.name,m.lg)));if(m.id===RID)nm.append(el('small','',' (you)'));
    li.append(dot,nm);if(m.busy)nm.append(el('span','onRd','racing'));else if(m.rv&&r.members.length>1)nm.append(el('span','onRd'+(m.rd?' ok':''),m.rd?'✓ Ready':'Not ready'));
    const p=r.peers.get(m.id);
    if(p&&voiceWith(r,m.id)){const vs=voiceState(p);if(vs)nm.append(el('span','onVs',vs));const b=btn(p.muted?'🔇':'🔊',()=>{setMuted(p,!p.muted);lobbyView();});b.setAttribute('aria-pressed',String(p.muted));b.setAttribute('aria-label',(p.muted?'Unmute ':'Mute ')+m.name);li.append(b);p.row=li;}
    if(m.id===RID)li.append(btn('Change',()=>nameView(lobbyView)));
    if(m.id!==RID){if(isBlocked(m.id))li.querySelector('.nm').append(' · blocked');li.append(moreBtn(m.id,shown(m.name,m.lg),lobbyView));}
    ul.append(li);
  }
  const acts=el('div','onActs');
  const me=r.meta,all=r.racers.every(m=>r.isReady(m)),h=r.members[0];
  const go=btn(me.rd?'✓ Ready':'I’m ready',()=>{r.tell({rd:!me.rd});lobbyView();},me.rd?'onOk':'onBtn');go.setAttribute('aria-pressed',String(me.rd));acts.append(go);
  const say=r.members.length<2?'Waiting for friends to join…':all?(h.rv?'Starting soon…':'Waiting for the host to start…'):me.rd?'The race starts when everyone is ready.':'Tap “I’m ready”. The race starts when everyone is ready.';
  if(r.voice&&voiceOK()){acts.append(btn(mic.track?'🎙️ Mic on':'🎤 Mic off',toggleMic,'onSoft'));if(deaf)acts.append(btn('🔇 Everyone muted',toggleDeaf,'onSoft'));}
  if(!r.quick&&CONFIG.server)acts.append(btn('📨 Invite a friend',()=>inviteView(r),'onSoft'));
  acts.append(btn('Leave',async()=>{await leaveRoom();menuView();},'onSoft'));
  const hint=r.voice&&voiceOK()&&(micDenied?el('p','onHint','Your microphone is blocked. To talk, allow the microphone for Acorn Rush in your phone’s Settings, then tap 🎤 again.'):(!mic.track&&r.members.length>1?el('p','onHint','Tap 🎤 to talk. Only friends in this room can hear you.'):null));
  view([el('h1','',r.quick?'Quick race':'Your room'),!r.quick&&el('p','sub','Share this code with friends'),!r.quick&&el('div','onCode',r.code),ul,el('p','onNote',say),hint,acts,
    r.members.length>=CONFIG.maxPlayers&&el('p','onNote','The room is full.')],'lobby');
}
function hostStart(list){
  const r=room;if(!r||!r.isHost||r.race)return;
  const ids=(list||r.members.filter(m=>!m.busy).slice(0,CONFIG.maxPlayers)).map(m=>m.id);
  if(ids.length<2||!ids.includes(RID))return; // never a race with nobody to race
  const world=(Math.random()*5)|0; // builds from before the new worlds only have these five, and take the world from the level
  const g={seed:(Math.random()*2**31)|0,world,level:2+world,ids,delay:3500,k:(Math.random()*1e9)|0};
  if(r.members.filter(m=>ids.includes(m.id)).every(m=>m.id===RID||m.tv>=2))g.map=NG.raceMap(g.seed); // new tracks only when everyone has them
  r.send('go',g);onGo(Object.assign({f:RID},g));
}

// quick match: everyone waiting sits in one lobby channel; the longest-waiting player groups them into a room
let qm=null;
async function quickMatch(){
  const c=client();if(!c)return offlineView();
  if(room)await leaveRoom();
  const t0=Date.now();let done=false,leadSince=0;
  const ch=c.channel('nm:quick:'+PROTO,{config:{broadcast:{self:false},presence:{key:RID}}});
  qm={ch,stop:async()=>{done=true;clearInterval(tick);try{await c.removeChannel(ch);}catch(e){}qm=null;}};
  const note=el('p','sub','Looking for other squirrels…');const ul=el('ul','onList');
  const acts=el('div','onActs');const bots=btn('Race CPU squirrels',async()=>{await qm.stop();botRace();},'onSoft'); // offered straight away; the search for real players carries on
  acts.append(bots,btn('Cancel',async()=>{if(qm)await qm.stop();menuView();},'onSoft'));
  view([el('h1','','Quick race'),note,ul,acts]);
  const waiting=()=>{const st=ch.presenceState(),l=[];for(const k in st){const m=st[k][0];if(m&&m.v===PROTO)l.push(m);}return l.sort((a,b)=>a.t-b.t||(a.id<b.id?-1:1));};
  ch.on('presence',{event:'sync'},()=>{const l=waiting();ul.replaceChildren(...l.map(m=>{const li=el('li',m.id===RID?'me':'');const d=el('span','onDot');d.style.background=hx(deckOf(m.eq)||0xb5542a);const nm=el('span','nm');nm.append(nameEl(shown(m.name,m.lg)));if(m.id===RID)nm.append(el('small','',' (you)'));li.append(d,nm);return li;}));note.textContent=l.length>1?'Starting soon…':'Looking for other squirrels…';});
  ch.on('broadcast',{event:'match'},async({payload})=>{if(done||!payload.ids.includes(RID))return;await qm.stop();const r=await enter(payload.code,{quick:true});if(r){r.onChange=()=>{freshLobby();autoStart(r,payload.ids);};lobbyView();autoStart(r,payload.ids);}});
  ch.subscribe(async s=>{if(s==='SUBSCRIBED')await ch.track({id:RID,name:ME.name,eq:NG.look(),t:t0,v:PROTO,pid:ME.id,lg:lang(),bl:(ME.blocked||[]).slice(-50)});});
  const tick=setInterval(async()=>{
    if(done)return;const l=waiting();
    if(l.length<2||l[0].id!==RID){leadSince=0;return;}
    leadSince=leadSince||Date.now();
    if(l.length>=CONFIG.maxPlayers||Date.now()-leadSince>6000){
      const pid=m=>m.pid||m.id,bad=m=>(ME.blocked||[]).includes(pid(m)),clash=(a,b)=>(a.bl||[]).includes(pid(b))||(b.bl||[]).includes(pid(a))||bad(a)||bad(b);
      const pick=[l[0]];for(const m of l.slice(1)){if(pick.length>=CONFIG.maxPlayers)break;if(!pick.some(x=>x!==m&&clash(x,m)))pick.push(m);}
      if(pick.length<2)return;
      const ids=pick.map(m=>m.id),code='Q'+newCode()+newCode();
      ch.send({type:'broadcast',event:'match',payload:{ids,code}});
      await qm.stop();const r=await enter(code,{quick:true});if(r){r.onChange=()=>{freshLobby();autoStart(r,ids);};lobbyView();autoStart(r,ids);}
    }
  },1000);
}
function autoStart(r,ids){
  if(r.race||r.raced||r.autoT)return; // only the first race starts by itself; after it everyone taps Ready
  const go=()=>{if(room===r&&!r.race&&!r.raced&&r.isHost&&r.members.length>1)hostStart();};
  if(ids.every(id=>r.members.some(m=>m.id===id)))r.autoT=setTimeout(go,800);
  else if(!r.waitT)r.waitT=setTimeout(go,6000);
}

// ---------- racing ----------
const gridX=(ids,id)=>{const i=ids.indexOf(id),n=ids.length,gap=Math.min(4,(NG.W-2.5)*2/Math.max(1,n-1));return (i-(n-1)/2)*gap;};
const rivals=new Map();
function deckOf(eq){return eq&&NG.deckColor?NG.deckColor(eq):0;}
function nameTag(text){
  const T=window.THREE,c=document.createElement('canvas');c.width=256;c.height=64;const x=c.getContext('2d');
  x.font='700 30px Fredoka, sans-serif';const w=Math.min(250,x.measureText(text).width+28);
  x.fillStyle='rgba(30,20,10,.65)';const r=22,L=(256-w)/2;x.beginPath();x.moveTo(L+r,8);x.arcTo(L+w,8,L+w,56,r);x.arcTo(L+w,56,L,56,r);x.arcTo(L,56,L,8,r);x.arcTo(L,8,L+w,8,r);x.fill();
  x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.fillText(text,128,33,236);
  const s=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),depthTest:false,transparent:true,sizeAttenuation:false}));s.scale.set(.2,.05,1);s.position.y=2.9;s.renderOrder=10;return s;
}
// a green speech bubble with a speaker, shown above a rival while they talk
let spkTex=null;
function speakerIcon(){
  const T=window.THREE;
  if(!spkTex){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
    x.fillStyle='#2fa37f';x.beginPath();x.arc(32,30,26,0,Math.PI*2);x.fill();x.beginPath();x.moveTo(24,52);x.lineTo(32,63);x.lineTo(38,52);x.fill();
    x.fillStyle='#fff';x.beginPath();x.moveTo(15,24);x.lineTo(22,24);x.lineTo(31,16);x.lineTo(31,44);x.lineTo(22,36);x.lineTo(15,36);x.closePath();x.fill();
    x.strokeStyle='#fff';x.lineWidth=3.5;x.lineCap='round';for(const r of[7,13]){x.beginPath();x.arc(33,30,r,-.8,.8);x.stroke();}
    spkTex=new T.CanvasTexture(c);}
  const s=new T.Sprite(new T.SpriteMaterial({map:spkTex,depthTest:false,transparent:true}));s.scale.set(1.3,1.3,1);s.position.y=4.5;s.renderOrder=11;s.visible=false;return s;
}
function addRival(id,name,eq,bot){
  const obj=NG.makeRival();obj.look(eq||{});obj.g.add(nameTag(bot&&window.TR?TR(name+' (CPU)'):name));const spk=speakerIcon();obj.g.add(spk);
  const r={id,name,obj,spk,bot:!!bot,s:null,d:{x:0,z:0,h:0,vx:0},done:false,left:false};
  rivals.set(id,r);return r;
}
// one order for every phone: by race time, then by place on the start line when two times are equal
const byTime=(a,b)=>(a.f?a.f.time:1e12)-(b.f?b.f.time:1e12)||room.race.ids.indexOf(a.id)-room.race.ids.indexOf(b.id);
// Where a rival is after as much race time as I have used. Countdowns end at slightly different moments and positions arrive late, so comparing
// what is on the screen put two close racers in first place, each on their own phone.
function zNow(r,race){if(!r.s||r.s.rt===undefined||!race.start)return r.d.z;return r.s.z-r.s.sp*Math.max(-1.5,Math.min(1.5,(now()-race.start-r.s.rt)/1000));}
let standEl=null;
function standings(race,s){
  if(!standEl){standEl=el('ul','');standEl.id='onStand';document.body.append(standEl);}
  const rows=[{id:RID,nm:race.names.get(RID)||myName(),z:s.z,f:room.fins.get(RID)}];
  for(const r of rivals.values())if(!r.left&&r.s)rows.push({id:r.id,nm:r.name,z:zNow(r,race),f:room.fins.get(r.id)});
  rows.sort((a,b)=>a.f||b.f?byTime(a,b):a.z-b.z);
  let show=rows.slice(0,4);const mi=rows.findIndex(r=>r.id===RID);if(mi>=4)show=rows.slice(0,3).concat(rows[mi]);
  standEl.replaceChildren(...show.map(r=>{const i=rows.indexOf(r),li=el('li',(r.id===RID?'me ':'')+(i===0?'lead':''));
    const m=Math.round((s.z-r.z)*.5);
    li.append(el('span','p',i===0?'👑':String(i+1)),el('span','n'),el('span','m',r.id===RID?(r.f?'✓':''):r.f?'✓':(m>0?'+':m<0?'−':'')+Math.abs(m)+' m'));li.children[1].append(nameEl(r.nm));return li;}));
  standEl.classList.remove('hidden');
}
function hideStand(){standEl&&standEl.classList.add('hidden');}
function clearRivals(){hideStand();for(const r of rivals.values())r.obj.remove();rivals.clear();placeEl&&placeEl.classList.add('hidden');$('dist')&&$('dist').classList.remove('hidden');}
function onPos(m){const r=rivals.get(m.f);if(!r||!room||!room.race||m.k!==room.race.k)return;r.s={x:m.x,h:m.h,z:m.z,vx:m.vx,sp:m.sp,b:m.b,n:m.n,rt:m.rt,t:now()};}
let placeEl=null;
function placePill(){if(placeEl)return placeEl;const hud=$('hud');if(!hud)return null;placeEl=el('span','pill hidden');placeEl.id='onPlace';hud.insertBefore(placeEl,hud.firstChild);return placeEl;}

function onGo(g){
  if(!room||room.race&&(room.race.start||room.race.shown||room.race.k<=g.k))return; // two starts at once: every phone takes the lower number
  if(!g.ids.includes(RID)){if(room.onChange)room.onChange();return;}// a race started without us (we joined late): wait for the next one
  clearRivals();room.raced=true;
  const names=new Map(g.ids.map(id=>{const m=room.whoIs(id);return[id,m?shown(m.name,m.lg):id===RID?myName():'Squirrel'];}));
  room.race={seed:g.seed,world:g.world,map:NG.mapOK(g.map)?g.map:null,level:g.level,ids:g.ids,names,k:g.k,start:0,my:null,firstFin:0};room.fins=new Map();
  for(const id of g.ids){if(id===RID)continue;const m=room.whoIs(id);const r=addRival(id,names.get(id),m&&m.eq);r.s={x:gridX(g.ids,id),h:0,z:0,vx:0,sp:0,t:now()};}
  beginCountdown(g.delay);
}
function beginCountdown(ms){
  const race=room.race;NO.inRace=true;ov.classList.add('hidden');room.setBusy&&room.setBusy(true);
  NG.raceStart({seed:race.seed,world:race.world,map:race.map,level:race.level,x:gridX(race.ids,RID)});
  count.classList.remove('hidden');const end=now()+ms;
  const step=()=>{if(!room||room.race!==race)return count.classList.add('hidden');const left=end-now();
    if(left<=0){count.textContent='Go!';NG.go();race.start=now();NG.sfx(990,.25,'triangle');setTimeout(()=>count.classList.add('hidden'),700);return;}
    const n=Math.ceil(left/1000);if(count.textContent!==String(n)){count.textContent=String(n);NG.sfx(520,.12,'triangle');}requestAnimationFrame(step);};
  step();
}

// CPU squirrels: offered when nobody is around, so a quick race is never a dead end
async function botRace(){
  if(room)await leaveRoom();
  room={code:'CPU',quick:true,voice:false,peers:new Map(),members:[],fins:new Map(),race:null,isHost:true,bots:true,
    send(){},sendPos(){},setBusy(){},leave:async()=>{},onChange:null};
  const g={seed:(Math.random()*2**31)|0,world:(Math.random()*5)|0,ids:[RID,'b1','b2','b3'],k:1,delay:3500};g.level=2+g.world;
  room.race={seed:g.seed,world:g.world,map:NG.raceMap(g.seed),level:g.level,ids:g.ids,names:new Map([[RID,myName()]]),k:1,start:0,my:null,firstFin:0};
  const used=new Set([ME.name]);
  for(const id of['b1','b2','b3']){let n;do n=newName();while(used.has(n));used.add(n);
    const r=addRival(id,n,NG.randomLook(),true);room.race.names.set(id,window.TR?TR(n):n);r.name=room.race.names.get(id);r.ai={skill:.86+Math.random()*.16,wob:Math.random()*6,x:gridX(g.ids,id),tx:gridX(g.ids,id),stun:0,z:0,sp:16};r.s={x:r.ai.x,h:0,z:0,vx:0,sp:0,t:now()};}
  beginCountdown(g.delay);
}
function stepBots(dt){
  const race=room.race;if(!race.start)return;
  for(const r of rivals.values()){if(!r.bot)continue;const a=r.ai;
    if(r.done){a.sp*=Math.pow(.97,dt*60);a.z-=a.sp*dt;r.s={x:a.x,h:0,z:a.z,vx:0,sp:0,b:0,n:0,t:now()};continue;} // roll to a stop past the line
    let base=Math.min(15+race.level*1.5+(-a.z)/50,42)*a.skill;
    const me=NG.state(),gap=a.z-me.z;                 // keep CPU racers close: catch up when far behind you
    if(gap>8)base+=Math.min(22,(gap-8)*.12);
    if(race.my)base=Math.max(base,38+a.skill*6);      // you've finished: they sprint home so they get real times
    if(a.stun>0){a.stun-=dt;a.sp=Math.max(6,a.sp-30*dt);}else a.sp+=(base-a.sp)*dt*.8;
    if(Math.random()<dt*.05)a.stun=1;           // the odd bonk
    if(Math.random()<dt*.15)a.sp+=14;           // the odd boost pad
    if(Math.random()<dt*.5)a.tx=(Math.random()*2-1)*(NG.W-4);
    const vx=(a.tx-a.x)*.8;a.x+=vx*dt;a.z-=a.sp*dt;
    r.s={x:a.x,h:0,z:a.z,vx,sp:a.sp,b:a.stun>0?1:0,n:0,t:now()};
    if(-a.z>=NG.len()){r.done=true;room.fins.set(r.id,{time:now()-race.start,nuts:Math.round(-a.z/12*a.skill)});}
  }
}

NO.tick=function(t,dt){
  if(!room||!room.race)return;
  const race=room.race,s=NG.state();
  if(room.bots)stepBots(dt);
  if(race.start&&(!race.my||now()-race.my.at<4000))room.sendPos(s); // keep sending for a few seconds after the line so others see you roll out
  // place rivals: extrapolate from the last update, then ease toward it
  let ahead=0,total=1;
  for(const r of rivals.values()){
    if(r.left){continue;}total++;
    if(!r.s){r.obj.g.visible=false;continue;}r.obj.g.visible=true;
    const age=Math.min(.6,(t-r.s.t)/1000),tz=r.done?r.s.z:r.s.z-r.s.sp*age,tx=r.s.x+r.s.vx*age*.5;
    const d=r.d,k=Math.min(1,dt*10);if(!d.init){d.x=tx;d.z=tz;d.init=1;}
    d.x+=(tx-d.x)*k;d.z+=(tz-d.z)*k;d.h+=((r.s.h||0)-d.h)*k;d.vx+=(r.s.vx-d.vx)*k;
    r.obj.pose(d.x,d.h,d.z,d.vx,d.h>.05,!!r.s.b,t);
    {const f=room.fins.get(r.id);if(f?f.time<(race.my?race.my.time:now()-race.start):zNow(r,race)<s.z)ahead++;}
  }
  if(race.start&&!race.shown&&t-(race.standT||0)>250){race.standT=t;standings(race,s);}
  const pe=placePill();if(pe&&race.start){pe.classList.remove('hidden');$('dist').classList.add('hidden');pe.textContent=race.my?'Finished':('Place '+(ahead+1)+'/'+total);}
  // results once everyone is in, or 25 s after the first finisher
  if(race.my||room.fins.size){race.firstFin=race.firstFin||t;}
  if(race.my&&!race.shown){
    const left=[...rivals.values()].filter(r=>!r.done&&!r.left&&!room.fins.has(r.id));
    if(!left.length)race.allIn=race.allIn||t;
    if((race.allIn&&t-race.allIn>2500)||t-race.firstFin>25000){race.shown=true;resultsView();} // a short pause so you see the last racer cross the line
    else if(!race.waitShown){race.waitShown=true;}
  }
};
NO.onBonk=function(){};
NO.onFinish=function(nuts){
  if(!room||!room.race||room.race.my)return;
  const race=room.race,time=Math.round(now()-race.start);race.my={time,nuts,at:now()};room.fins.set(RID,{time,nuts});
  room.send('fin',{time,n:nuts,k:race.k});if(room.tell)room.tell({fin:{k:race.k,time,n:nuts}});NG.toast('Finished! Waiting for the others…');
};
function resultsView(){
  if(!room||!room.race)return;hideStand();
  if(room.event)return eventResults();
  NG.raceHold();
  const race=room.race,rows=[];
  for(const id of race.ids){const v=rivals.get(id)||{};rows.push({id,nm:race.names.get(id),f:room.fins.get(id),bot:v.bot,left:v.left});}
  rows.sort(byTime);
  const mem=id=>room.members.find(m=>m.id===id),ready=id=>{const m=mem(id);return!!(m&&m.rv&&m.rd&&!m.busy);};
  // this list is drawn again when a late result comes in or a friend gets ready; the celebration only plays when my place is new
  const key=JSON.stringify(rows.map(r=>[r.id,r.f&&r.f.time,!!r.left,ready(r.id)]));if(card.dataset.v==='results'&&race.key===key)return;race.key=key;
  const ul=el('ul','onList');let myRank=0;
  rows.forEach((r,i)=>{const li=el('li',r.id===RID?'me':'');if(r.id===RID&&r.f)myRank=i+1;
    const nm=el('span','nm');nm.append(nameEl(r.nm));if(r.bot)nm.append(el('small','',' (CPU)'));if(r.id===RID)nm.append(el('small','',' (you)'));
    li.append(el('span','rk',r.f?'#'+(i+1):'–'),nm);if(ready(r.id))nm.append(el('span','onRd ok','✓ Ready'));
    li.append(el('span','vl',r.f?(r.f.time/1000).toFixed(rows.some(o=>o!==r&&o.f&&o.f.time!==r.f.time&&Math.round(o.f.time/100)===Math.round(r.f.time/100))?2:1)+' s':(r.left?'left':'did not finish')));if(!r.bot&&r.id!==RID)li.append(moreBtn(r.id,r.nm,resultsView));ul.append(li);});
  const humans=race.ids.filter(id=>!String(id).startsWith('b')).length;
  const sure=rows.every(r=>r.f||r.left)||now()-race.firstFin>25000;
  if(myRank===1&&race.my&&humans>=2&&sure&&!race.counted){race.counted=true;submit('wins',1);}
  const title=myRank===1?'You won!':myRank?('You came #'+myRank):'Race over';
  const acts=el('div','onActs');
  if(room.bots)acts.append(btn('Race again',()=>botRace(),'onBtn'));
  else{const b=btn('Race again',()=>{room.race=null;clearRivals();NO.inRace=false;NG.raceQuit(false);room.setBusy(false,true);lobbyView();},'onBtn'); // back to the room, ready: the race starts when everyone has tapped it
    if(!room.isHost)b.dataset.k='Back to room';acts.append(b);} // only the first player in the room needs energy here, as before, so nobody holds up the group
  acts.append(btn('Leave',async()=>{await leaveRoom();NG.raceQuit(false);backTo=$('start');closePanel();},'onSoft'));
  {const sb=btn('⚙️ Settings',()=>{},'onSoft');sb.setAttribute('data-settings','');acts.append(sb);} // opens the game's settings (index.html click handler)
  ov.classList.remove('hidden');
  const h=race.h1=race.h1||el('h1');if(race.title!==title)h.textContent=race.title=title; // the same title stays when the list is drawn again: the trophy hangs on it
  view([h,el('p','sub',race.my?('You collected '+race.my.nuts+' acorns. They are in your shop.'):''),ul,
    !room.bots&&humans>=2?el('p','onHint','Tap Race again when you’re ready. The race starts when everyone is ready.'):null,
    humans>=2?el('p','onNote','Wins against other players count on the Race wins leaderboard.'):null,acts],'results');
  if(window.FX&&race.fx!==myRank){race.fx=myRank;FX.race(myRank,card.querySelector('h1'));} // trophy, fireworks and confetti for the top three
}

// ---------- weekly event: one special track a week, its own leaderboard, a prize hat ----------
// Everyone gets the same track all week (seed and world come from the week). Score = acorns in one run.
// Collecting EVENT.goal acorns on it wins the Champion laurel hat (index.html: SHOP hats 'laurel', NG.giveItem).
const EVENT={goal:250,hat:'laurel',wideFrom:'2027-W02'};
function eventInfo(){
  const w=isoWeek(),n=parseInt(w.slice(6),10)||1;let h=2166136261;for(const ch of'acorn-event-'+w)h=Math.imul(h^ch.charCodeAt(0),16777619);
  // From this week on the event visits all the worlds. Before it, the first five, so a week never changes its track halfway.
  const wide=w>=EVENT.wideFrom,world=n%(wide?NG.worlds.length:5),d=new Date(),day=d.getUTCDay()||7,ends=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+8-day);
  return{week:w,seed:(h>>>0)%2147483647,world,level:world%5+6,map:wide?{z:world,s:'classic',m:'day'}:null,name:NG.worlds[world],ends};
}
function endsIn(ms){const h=Math.max(1,Math.round((ms-Date.now())/36e5));return h>=48?Math.round(h/24)+' days':h+' hours';}
const hasPrize=()=>NG.owns?NG.owns('hats',EVENT.hat):ME.prize===EVENT.hat;
// Reaching the goal also pays diamonds, once every week.
const gemHint=w=>NG.payEvent?[el('p','onHint',NG.eventPaid(w)?'This week’s '+NG.eventGems+' diamonds are yours 💎':'Reach '+EVENT.goal+' acorns in one run to earn '+NG.eventGems+' diamonds 💎 this week.')]:[];
async function eventView(){
  const e=eventInfo();if(!ME.ev||ME.ev.week!==e.week)ME.ev={week:e.week,best:0};
  const list=el('ul','onList');list.append(el('li','',online()?'Loading…':'The leaderboard needs an internet connection.'));
  const mine=el('p','onNote',ME.ev.best?'Your best this week: 🌰 '+ME.ev.best:'You haven’t raced this week’s track yet.');
  const acts=el('div','onActs');acts.append(btn('▶ Play',()=>eventRace(),'onBtn'),btn('Back',menuView,'onSoft'));
  view([el('h1','','🏆 Weekly event'),el('p','sub',e.name+' Cup · ends in '+endsIn(e.ends)),
    el('p','onHint',hasPrize()?'You won the Champion laurel 🏆. Keep climbing the board!':'Collect '+EVENT.goal+' acorns on this track in one run to win the Champion laurel hat. It can’t be bought.'),
    ...gemHint(e.week),list,mine,el('p','onNote','Everyone races the same track this week. Your best run counts. A new track every Monday.'),acts]);
  if(!online())return;
  try{const d=await board('event','week');list.replaceChildren();
    if(!d.top.length)list.append(el('li','','No scores yet. Be the first!'));
    for(const r of d.top.slice(0,10)){const li=el('li',r.me?'me':'');li.append(el('span','rk','#'+r.rank),boardName(r),el('span','vl','🌰 '+r.value));if(!r.me)reportHold(li,r,'event');list.append(li);}
    if(d.me&&!d.top.slice(0,10).some(r=>r.me)){const li=el('li','me');li.append(el('span','rk','#'+d.me.rank),boardName(d.me),el('span','vl','🌰 '+d.me.value));list.append(li);}
  }catch(err){list.replaceChildren(el('li','','Could not load the leaderboard. Try again in a moment.'));}
}
async function eventRace(){
  if(room)await leaveRoom();
  const e=eventInfo();
  room={code:'EVENT',quick:true,voice:false,peers:new Map(),members:[],fins:new Map(),race:null,isHost:true,bots:true,event:e,
    send(){},sendPos(){},setBusy(){},leave:async()=>{},onChange:null};
  room.race={seed:e.seed,world:e.world,map:e.map,level:e.level,ids:[RID],names:new Map([[RID,myName()]]),k:1,start:0,my:null,firstFin:0};
  beginCountdown(3000);
}
function eventResults(){
  const race=room.race,e=room.event,nuts=race.my?race.my.nuts:0;NG.raceHold();
  if(!ME.ev||ME.ev.week!==e.week)ME.ev={week:e.week,best:0};
  const better=nuts>ME.ev.best;if(better){ME.ev.best=nuts;saveMe();if(!race.counted){race.counted=true;submit('event',nuts);}}
  let won=false;if(nuts>=EVENT.goal&&!hasPrize()&&NG.giveItem&&NG.giveItem('hats',EVENT.hat)){won=true;ME.prize=EVENT.hat;saveMe();NG.sfx&&NG.sfx(880,.3,'triangle');}
  const gems=nuts>=EVENT.goal&&NG.payEvent&&NG.payEvent(e.week);
  const acts=el('div','onActs');
  acts.append(btn('Race again',()=>eventRace(),'onBtn'),btn('Leaderboard',async()=>{await leaveRoom();NG.raceQuit(false);backTo=$('start');eventView();},'onSoft'),
    btn('Leave',async()=>{await leaveRoom();NG.raceQuit(false);backTo=$('start');closePanel();},'onSoft'));
  ov.classList.remove('hidden');
  view([el('h1','',won?'🏆 You won the Champion laurel!':better?'New best!':'Run complete'),
    el('p','sub','You collected '+nuts+' acorns on the '+e.name+' Cup. They are in your shop.'),
    el('p','onHint',won?'It’s on your head now. Find it in the shop under Hats.':hasPrize()?'Your best this week: 🌰 '+ME.ev.best:'Collect '+EVENT.goal+' acorns in one run to win the Champion laurel. Your best: 🌰 '+ME.ev.best),
    ...(gems?[el('p','onHint','You earned '+NG.eventGems+' diamonds 💎')]:gemHint(e.week)),acts]);
}

// ---------- solo runs feed the "Best run" board ----------
NO.soloEnded=function(nuts){
  if(!nuts||NO.inRace)return;
  const w=isoWeek();if(ME.best.week!==w)ME.best={week:w,v:0};
  if(nuts>ME.best.v){ME.best.v=nuts;saveMe();submit('run',nuts);}
};

// ---------- endless runs: their own board, and a link that dares a friend to beat your score ----------
// The best score of the week stays on the phone until the server has it: it takes one score every 15 seconds, and the phone may be offline.
async function sendEndless(){
  const e=ME.end;if(!e||e.week!==isoWeek()||!(e.v>(e.sent||0))||!online())return;
  const v=e.v,r=await submit('endless',v);if(r&&r.ok){e.sent=v;saveMe();}
  else if(r&&r.reason==='too_fast'&&!sendEndless.t)sendEndless.t=setTimeout(()=>{sendEndless.t=0;sendEndless();},16000);
}
NO.endlessEnded=function(score){
  const w=isoWeek();if(!ME.end||ME.end.week!==w)ME.end={week:w,v:0,sent:0};
  if(score>ME.end.v){ME.end.v=score;saveMe();}
  sendEndless();
};
// NO.challenge(score) shares an endless run, NO.challenge(acorns, level) a finished level. ?l=ar makes the page and its preview Arabic, like the sender's game.
NO.challenge=function(score,level){
  const T=window.TR||(s=>s),n=score.toLocaleString(),ar=!!window.I18N&&I18N.lang==='ar';
  const url=CONFIG.server.replace(/^ws/,'http').replace(/\/+$/,'')+(level?'/l/'+level+'/':'/c/')+score+(ar?'?l=ar':'');
  const text=T(level?'I collected '+n+' acorns on level '+level+' in Acorn Rush! 🐿️ Can you beat me?':'I scored '+n+' in an endless run in Acorn Rush! 🐿️ Can you beat me?')+' '+url;
  openPanel(()=>view([el('h1','','Challenge a friend'),el('p','sub','Send this link. When your friend taps it, the game shows your score as the one to beat.'),
    level&&el('p','sub','Level '+level),el('div','onCode num',(level?'🌰 ':'')+n),shareActs(text,url,closePanel,'Link copied'),el('p','onHint','No game yet? The link shows your friend where to get it.')]));
};
// opening a challenge link: acornrush://endless/SCORE in the app, or ?endless=SCORE on the web
function challengeScore(u){const m=String(u||'').match(/endless[\/=](\d{1,6})(?!\d)/);return m?+m[1]:0;}
async function openChallenge(n){
  if(!n)return;if(!window.__gameStarted||!window.NG){setTimeout(()=>openChallenge(n),300);return;}
  if(!room&&NG.busy()){NG.endGoal(n);NG.toast('A friend challenged you: beat '+n.toLocaleString()+' in an endless run!');return;} // in a solo run: it waits on the menu
  await leaveRoom();ov.classList.add('hidden');NG.raceQuit(true);NG.endGoal(n);NG.toast('A friend challenged you: beat '+n.toLocaleString()+' in an endless run!');
}

// a level challenge: acornrush://level/LEVEL/ACORNS in the app, or ?level=LEVEL/ACORNS on the web
function challengeLevel(u){const m=String(u||'').match(/level[\/=]([1-9]\d{0,2})\/([1-9]\d{0,5})(?!\d)/);return m?{l:+m[1],n:+m[2]}:null;}
async function openDare(d){
  if(!d)return;if(!window.__gameStarted||!window.NG){setTimeout(()=>openDare(d),300);return;}
  const can=NG.dare(d.l,d.n),n=d.n.toLocaleString();
  if(!room&&NG.busy()){NG.toast('A friend challenged you: beat '+n+' acorns on level '+d.l+'!');return;} // in a solo run: it waits on the Levels page
  await leaveRoom();ov.classList.add('hidden');NG.raceQuit(true);
  clearInterval(openDare.t);openDare.t=setInterval(()=>{if(NG.busy()||NO.inRace){clearInterval(openDare.t);return;}if(!NG.calm())return;clearInterval(openDare.t); // after the opening, the birth year or the daily gift
    openPanel(()=>{const acts=el('div','onActs');
      if(can)acts.append(btn('Play level '+d.l,()=>{closePanel();NG.playLevel(d.l);},'onBtn'),btn('Later',closePanel,'onSoft'));else acts.append(btn('OK',closePanel,'onBtn'));
      view([el('h1','','A friend challenged you!'),el('p','sub','Level '+d.l),el('div','onCode num','🌰 '+n),el('p','sub',can?'Finish the level with more acorns than your friend.':'Reach level '+d.l+' to take it on. It waits for you on the Levels page.'),acts]);});},300);
}

NO._debug=()=>({room:room&&{code:room.code,members:room.members.length,race:!!room.race,host:room.isHost,peers:room.peers?[...room.peers.values()].map(p=>({id:p.id,state:p.pc&&p.pc.connectionState,dc:p.dc&&p.dc.readyState,audio:!!(p.audio&&p.audio.srcObject),ice:p.ice,muted:p.muted,talk:talking(p),sending:!!(p.sender&&p.sender.track)})):[]},rivals:[...rivals.values()].map(r=>({name:r.name,spk:!!(r.spk&&r.spk.visible),vis:r.obj.g.visible,x:+r.obj.g.position.x.toFixed(1),z:+r.obj.g.position.z.toFixed(1),done:r.done})),mic:!!mic.track,deaf,mutedIds:ME.muted||[],me:NG.state()});
// ---------- invite a friend with a link ----------
// The link is a web page on our game server (WhatsApp and Messages only make https links tappable).
// Its button opens acornrush://race/CODE, which lands the friend straight in this room.
function inviteUrl(code){return CONFIG.server.replace(/^ws/,'http').replace(/\/+$/,'')+'/r/'+code;}
function inviteView(r){
  const url=inviteUrl(r.code),T=window.TR||(s=>s),text=T('Race me in Acorn Rush! 🐿️ Tap to join my sled race:')+' '+url;
  const acts=shareActs(text,url,lobbyView,'Invite link copied');
  view([el('h1','','Invite a friend'),el('p','sub','Send this link. When your friend taps it, the game opens in your room.'),el('div','onCode',r.code),el('p','onNote',url),acts,
    el('p','onHint','Your friend needs Acorn Rush on their phone. Stay in this room until they arrive.')],'invite');
}
function shareActs(text,url,back,copied){
  const native=!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
  const go=u=>{if(native)location.href=u;else window.open(u,'_blank');};
  const copy=async()=>{try{await navigator.clipboard.writeText(text);}catch(e){const t=document.createElement('textarea');t.value=text;document.body.append(t);t.select();try{document.execCommand('copy');}catch(_){}t.remove();}NG.toast(copied);};
  const acts=el('div','onActs');
  // the link is already in the text; sent as url too, some apps show it twice
  if(navigator.share)acts.append(btn('Share…',async()=>{try{await navigator.share({title:'Acorn Rush',text});}catch(e){}},'onBtn'));
  acts.append(btn('WhatsApp',()=>go('https://wa.me/?text='+encodeURIComponent(text)),navigator.share?'onSoft':'onBtn'),btn('Copy link',copy,'onSoft'),btn('Back',back,'onSoft'));
  return acts;
}
// opening an invite link: acornrush://race/CODE in the app, or ?race=CODE on the web
let pendingInvite=null;
function inviteCode(u){const m=String(u||'').match(/race[\/=]([A-Za-z]{4})(?![A-Za-z])/);return m?m[1].toUpperCase():null;}
async function openInvite(code){
  if(!code||!CONFIG.server)return;
  if(!window.__gameStarted||!window.NG){pendingInvite=code;setTimeout(()=>{if(pendingInvite===code){pendingInvite=null;openInvite(code);}},300);return;}
  if(room&&room.code===code&&!room.race){openPanel(lobbyView);return;}
  await leaveRoom();NG.raceQuit(false);backTo=$('start');openPanel(()=>{});joinRoom(code);
}
NO.openInvite=openInvite;
try{
  const C=window.Capacitor;
  if(C&&C.isNativePlatform&&C.isNativePlatform()&&C.registerPlugin){const App=C.registerPlugin('App');
    App.addListener('appUrlOpen',e=>{openInvite(inviteCode(e&&e.url));openChallenge(challengeScore(e&&e.url));openDare(challengeLevel(e&&e.url));});
    App.getLaunchUrl().then(r=>{if(r&&r.url){openInvite(inviteCode(r.url));openChallenge(challengeScore(r.url));openDare(challengeLevel(r.url));}}).catch(()=>{});}
  else{const q=new URLSearchParams(location.search).get('race');if(q)openInvite(inviteCode('race/'+q));openChallenge(challengeScore(location.search));openDare(challengeLevel(location.search));}
}catch(e){console.warn('invite links',e);}
window.addEventListener('pagehide',()=>{if(room)room.leave();});
})();
