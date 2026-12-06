const $=s=>document.querySelector(s);
const AV=['🦊','🐼','🦁','🐸','🐙','🦄','🐯','🐵','🐻','🐰','🦉','🐲'];
const TG=window.Telegram?.WebApp?.initData?window.Telegram.WebApp:null;
const USER=TG?.initDataUnsafe?.user||null,ME=Number(USER?.id||0);
const SS=(k,v)=>{try{if(v===undefined)return sessionStorage.getItem(k);sessionStorage.setItem(k,v);}catch{}};
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v);}catch{}};
let name=USER?([USER.first_name,USER.last_name].filter(Boolean).join(' ').slice(0,16)||'Mehmon'):(LS('d_name')||LS('name')||''),av=USER?AV[ME%AV.length]:(LS('d_av')||LS('av')||AV[0]);
let tok=SS('d_tok')||(()=>{const x=(crypto.randomUUID?.()||String(Math.random()).slice(2))+Date.now();SS('d_tok',x);return x;})();
let bot='',code='',ws=null,state=null,selected=null,dead=true,retry=0,toastTimer=0;
if(TG){try{TG.ready();TG.expand();TG.setHeaderColor('#061b19');TG.setBackgroundColor('#061b19');TG.BackButton?.onClick(()=>{if(!dead)goHome();else history.back();});}catch{}}
function toast(t){const e=$('#toast');e.textContent=t;e.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.hidden=true,2300);}
function tileHTML(a,b,cls=''){const points=n=>{const map={0:[],1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};return `<span class="half"><span class="dots">${Array.from({length:9},(_,i)=>`<i class="${map[n].includes(i)?'on':''}"></i>`).join('')}</span></span>`;};return `<div class="piece ${a===b?'double':''} ${cls}">${points(a)}<span class="divider"></span>${points(b)}</div>`;}
function setHome(){dead=true;state=null;$('#home').hidden=false;$('#game').hidden=true;$('#game').querySelector('#result').hidden=true;$('#game').querySelector('#lobby').hidden=false;$('#game').querySelector('#table').hidden=true;try{ws?.close();}catch{}ws=null;history.replaceState(null,'','/domino.html');TG?.BackButton?.hide();}
function goHome(){setHome();}
function prof(){if(TG)return true;name=$('#name').value.trim();if(!name){toast('Avval ismingizni yozing');$('#name').focus();return false;}LS('d_name',name);LS('d_av',av);return true;}
async function create(){if(!prof())return;try{const r=await fetch('/api/domino/new');const j=await r.json();if(!r.ok||!j.code)throw new Error(j.error||'Xona yaratilmadi');enter(j.code);}catch(e){toast(e.message||'Server bilan aloqa yo‘q');}}
async function join(c){try{const r=await fetch('/api/domino/has/'+c),j=await r.json();if(!j.ok){toast('Bunday domino xonasi topilmadi');return;}enter(c);}catch{toast('Server bilan aloqa yo‘q');}}
function enter(c){code=c;dead=false;selected=null;state=null;retry=0;$('#home').hidden=true;$('#game').hidden=false;$('#room-code').textContent=c;$('#result').hidden=true;$('#lobby').hidden=false;$('#table').hidden=true;history.replaceState(null,'','/domino.html?room='+c);TG?.BackButton?.show();connect();}
function send(o){if(ws?.readyState===1)ws.send(JSON.stringify(o));}
function connect(){if(dead)return;try{ws?.close();}catch{}const url=(location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/domino/ws/'+code;ws=new WebSocket(url);
  ws.onopen=()=>{retry=0;send({t:'hi',tok,name,av,init:TG?.initData||''});};
  ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch{return;}if(m.t==='err'){toast(m.m||'Xatolik');return;}if(m.t==='st'){const first=!state;if(state&&m.evId>state.evId&&m.ev?.[0]?.k==='react'){const p=m.players.find(x=>x.id===m.ev[0].p);toast(`${p?.av||'🎮'} ${p?.name||'O‘yinchi'}: ${m.ev[0].e}`);}state=m;render(first);}};
  ws.onclose=()=>{if(!dead){toast('Aloqa uzildi. Qayta ulanmoqda…');const wait=Math.min(1000*2**retry++,12000);setTimeout(()=>{if(!dead)connect();},wait);}};
}
function render(first=false){if(!state)return;const s=state,host=s.host===s.me;
  if(s.phase==='lobby'){
    $('#lobby').hidden=false;$('#table').hidden=true;$('#result').hidden=true;$('#count').textContent=`${s.players.length}/4`;
    $('#players').innerHTML=s.players.map(p=>`<div class="player"><span class="avatar">${p.av}</span><span class="meta"><b>${esc(p.name)}</b><small>${p.id===s.me?'Siz':p.on?'Onlayn':'Ulanmoqda'}</small></span>${p.id===s.host?'<span class="host-badge">HOST</span>':''}${host&&p.id!==s.me?`<button class="kick" data-k="${p.id}" aria-label="O‘chirish">×</button>`:''}</div>`).join('');
    $('#start').hidden=!host;$('#claim').hidden=host||!!s.players.find(p=>p.id===s.host)?.on;$('#start').disabled=s.players.length<2;$('#lobby-note').textContent=host?(s.players.length<2?'Boshlash uchun yana kamida 1 do‘st taklif qiling.':'Hammasi tayyor bo‘lsa, o‘yinni boshlang.'):'Xona egasi o‘yinni boshlashini kuting…';
    return;
  }
  if(s.phase==='play'){
    $('#lobby').hidden=true;$('#table').hidden=false;$('#result').hidden=true;
    const g=s.g,meTurn=g.turn===s.me;
    $('#turn-label').textContent=meTurn?'SIZNING NAVBATINGIZ':'O‘YIN DAVOM ETMOQDA';$('#stock').textContent=`ZAXIRA: ${g.stock}`;
    $('#seats').innerHTML=s.players.map(p=>`<div class="seat-mini ${g.turn===p.id?'active':''}"><span class="avatar">${p.av}</span><b>${esc(p.name)}</b><small>${p.n} dona</small></div>`).join('');
    $('#chain').innerHTML=g.chain.map(t=>tileHTML(t.a,t.b)).join('');$('#left-end').textContent=g.ends.left;$('#right-end').textContent=g.ends.right;
    $('#note').textContent=meTurn?(g.can.length?'Mos dominoingizni tanlang.':'Mos domino yo‘q — zaxiradan torting.'):`${s.players.find(p=>p.id===g.turn)?.name||'O‘yinchi'} yurmoqda…`;
    $('#note').classList.toggle('mine',meTurn);
    const can=new Map(g.can.map(x=>[x.id,x]));$('#hand-count').textContent=`${s.hand.length} TA`;
    $('#hand').innerHTML=s.hand.map(t=>{const legal=can.get(t.id);return `<button class="piece hand-piece ${legal?'legal':''} ${selected===t.id?'selected':''}" data-id="${t.id}" ${!legal||!meTurn?'disabled':''} aria-label="${t.a} va ${t.b}">${tileFace(t.a)}<span class="divider"></span>${tileFace(t.b)}</button>`;}).join('');
    $('#draw').disabled=!meTurn||g.can.length>0||g.stock===0;$('#pass').disabled=!meTurn||g.can.length>0||g.stock>0;
    return;
  }
  if(s.phase==='over'){
    $('#lobby').hidden=true;$('#table').hidden=true;$('#result').hidden=false;
    const winner=s.players.find(p=>p.id===s.winner);$('#result-title').textContent=winner?`${winner.av} ${winner.id===s.me?'SIZ YUTDINGIZ':winner.name+' YUTDI'}`:'DURANG!';$('#result-sub').textContent=winner?`+${s.score} ochko. Keyingi davra tayyor!`:'O‘yin yopiq holatga keldi.';
    $('#scores').innerHTML=[...s.players].sort((a,b)=>(a.pips??999)-(b.pips??999)).map(p=>`<div class="score-row"><span>${p.av} ${esc(p.name)} ${p.id===s.winner?'🏆':''}</span><b>${p.pips??'—'} ochko</b></div>`).join('');$('#again').hidden=!host;$('#claim-result').hidden=host||!!s.players.find(p=>p.id===s.host)?.on;return;
  }
}
function tileFace(n){const m={0:[],1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};return `<span class="half"><span class="dots">${Array.from({length:9},(_,i)=>`<i class="${m[n].includes(i)?'on':''}"></i>`).join('')}</span></span>`;}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function share(){if(!code)return;const url=bot?`https://t.me/${bot}?startapp=${encodeURIComponent('d_'+code+(ME?'_'+ME:''))}`:`${location.origin}/domino.html?room=${code}`;const text=`Davra DOMINO xonasiga qo‘shil! Kod: ${code}`;if(TG?.openTelegramLink)TG.openTelegramLink('https://t.me/share/url?url='+encodeURIComponent(url)+'&text='+encodeURIComponent(text));else if(navigator.share)navigator.share({title:'Davra DOMINO',text,url}).catch(()=>{});else{navigator.clipboard?.writeText(url).then(()=>toast('Taklif havolasi nusxalandi')).catch(()=>prompt('Havola:',url));}}
$('#avatars').innerHTML=AV.slice(0,8).map(x=>`<button data-av="${x}" class="${x===av?'on':''}">${x}</button>`).join('');$('#avatars').addEventListener('click',e=>{const b=e.target.closest('[data-av]');if(!b)return;av=b.dataset.av;$('#avatars').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));});$('#name').value=name;$('#name').hidden=!!TG;$('#avatars').hidden=!!TG;
$('#create').onclick=create;$('#join').onclick=()=>{const c=$('#code').value.trim().toUpperCase();if(c.length!==4)return toast('4 harfli kodni kiriting');if(prof())join(c);};$('#code').onkeydown=e=>{if(e.key==='Enter')$('#join').click();};$('#name').onkeydown=e=>{if(e.key==='Enter')create();};$('#back').onclick=goHome;$('#share').onclick=share;
$('#players').onclick=e=>{const b=e.target.closest('[data-k]');if(b)send({t:'kick',id:b.dataset.k});};
$('#reactions').onclick=e=>{const b=e.target.closest('[data-react]');if(b)send({t:'react',e:b.dataset.react});};$('#start').onclick=()=>send({t:'start'});$('#claim').onclick=()=>send({t:'claim'});$('#again').onclick=()=>send({t:'again'});$('#claim-result').onclick=()=>send({t:'claim'});
$('#share-result').onclick=()=>{if(!state)return;const winner=state.players.find(p=>p.id===state.winner);const text=winner?`🏆 ${winner.name} Davra DOMINO o‘yinida g‘olib bo‘ldi!`:'Davra DOMINO davrasi yakunlandi!';const url=bot?`https://t.me/${bot}?startapp=${encodeURIComponent('d_'+code+(ME?'_'+ME:''))}`:location.href;if(TG?.openTelegramLink)TG.openTelegramLink('https://t.me/share/url?url='+encodeURIComponent(url)+'&text='+encodeURIComponent(text));else if(navigator.share)navigator.share({title:'Davra DOMINO',text,url}).catch(()=>{});else{navigator.clipboard?.writeText(url).then(()=>toast('Havola nusxalandi')).catch(()=>prompt('Havola:',url));}};
$('#hand').onclick=e=>{const b=e.target.closest('[data-id]');if(!b||!state?.g)return;const id=Number(b.dataset.id),entry=state.g.can.find(x=>x.id===id);if(!entry)return;selected=id;if(entry.sides.length===1)send({t:'play',id,side:entry.sides[0]});else{$('#choose-side').hidden=false;}};
$('#choose-side').onclick=e=>{const b=e.target.closest('[data-side]');if(b&&selected!==null){send({t:'play',id:selected,side:b.dataset.side});selected=null;$('#choose-side').hidden=true;}};$('#cancel-side').onclick=()=>{$('#choose-side').hidden=true;selected=null;};$('#draw').onclick=()=>send({t:'draw'});$('#pass').onclick=()=>send({t:'pass'});$('#exit').onclick=goHome;
$('#left-scroll').onclick=()=>$('#chain').scrollBy({left:-240,behavior:'smooth'});$('#right-scroll').onclick=()=>$('#chain').scrollBy({left:240,behavior:'smooth'});
fetch('/api/cfg').then(r=>r.json()).then(x=>bot=x.bot||'').catch(()=>{});
const params=new URLSearchParams(location.search),fromUrl=params.get('room');const start=(TG?.initDataUnsafe?.start_param)||'';const dl=start.match(/^d_([A-Z]{4})(?:_\d+)?$/);const codeFrom=fromUrl||dl?.[1];if(codeFrom)join(codeFrom);
setInterval(()=>ws?.readyState===1&&ws.send('ping'),25000);addEventListener('online',()=>{if(!dead&&(!ws||ws.readyState>1))connect();});
