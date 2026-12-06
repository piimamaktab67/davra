// Davra Domino — server-authoritative double-six draw/block domino.
export const AV = ['🦊','🐼','🦁','🐸','🐙','🦄','🐯','🐵','🐻','🐰','🦉','🐲'];
export const MAX_PLAYERS = 4;
const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const shuffle = a => { for (let i=a.length-1;i>0;i--) { const j=rnd(i+1); [a[i],a[j]]=[a[j],a[i]]; } return a; };
export const tileById = id => { for (let a=0;a<=6;a++) for(let b=a;b<=6;b++) if(a*7+b===id) return {id,a,b}; return null; };
export const makeSet = () => { const out=[]; for(let a=0;a<=6;a++) for(let b=a;b<=6;b++) out.push({id:a*7+b,a,b}); return out; };
export const pip = hand => hand.reduce((n,t)=>n+t.a+t.b,0);
export const create = code => ({ code, game:'domino', phase:'lobby', host:null, players:[], g:null, winner:null, score:0, seq:0, evId:0, ev:[], exp:0 });
export const P = (s,id) => s.players.find(p=>p.id===id);
export const currentId = s => s.g?.order?.[s.g.turn] || null;
export const legalSides = (g,tile) => {
  if(!g?.chain?.length) return ['right'];
  const out=[];
  if(tile.a===g.ends.left || tile.b===g.ends.left) out.push('left');
  if(tile.a===g.ends.right || tile.b===g.ends.right) out.push('right');
  return out;
};
export const legal = (s,pid) => {
  const p=P(s,pid), g=s.g;
  if(!p || s.phase!=='play' || !g || currentId(s)!==pid) return [];
  return p.hand.map(t=>({id:t.id,sides:legalSides(g,t)})).filter(x=>x.sides.length);
};
const next = g => (g.turn+1)%g.order.length;
const drawStock = (g,p) => { if(!g.stock.length) return null; const t=g.stock.pop(); p.hand.push(t); return t; };
const finish = (s, winner, blocked=false) => {
  const g=s.g; s.phase='over'; s.winner=winner?.id || null;
  if(winner){ s.score=s.players.filter(p=>p.id!==winner.id).reduce((n,p)=>n+pip(p.hand),0); winner.wins=(winner.wins||0)+1; winner.pts=(winner.pts||0)+s.score; }
  else s.score=0;
  g.passes=0; s.ev=[{k:'over',p:s.winner,score:s.score,blocked}];
};
export const start = s => {
  if(s.players.length<2 || s.players.length>MAX_PLAYERS) return 'Kamida 2, ko‘pi bilan 4 o‘yinchi kerak';
  for(const p of s.players){p.hand=[];p.w=false;}
  const bag=shuffle(makeSet());
  for(const p of s.players) for(let i=0;i<7;i++) p.hand.push(bag.pop());
  // Highest double starts; if no one has a double, the highest pip total starts.
  let starter=null, chosen=null;
  for(const p of s.players) for(const t of p.hand){
    const score=(t.a===t.b?100:0)+t.a+t.b;
    const best=chosen?(chosen.a===chosen.b?100:0)+chosen.a+chosen.b:-1;
    if(score>best){chosen=t;starter=p;}
  }
  starter.hand=starter.hand.filter(t=>t.id!==chosen.id);
  const idx=s.players.findIndex(p=>p.id===starter.id);
  const order=s.players.map(p=>p.id);
  s.g={chain:[{...chosen,by:starter.id}],ends:{left:chosen.a,right:chosen.b},stock:bag,order,turn:(idx+1)%order.length,passes:0,drawn:null};
  s.phase='play';s.winner=null;s.score=0;s.ev=[{k:'start',p:starter.id,tile:chosen,stock:bag.length}];
  if(!starter.hand.length) finish(s,starter);
  return null;
};
export const play = (s,pid,id,side) => {
  const g=s.g,p=P(s,pid);
  if(s.phase!=='play'||!g||!p) return 'O‘yin faol emas';
  if(currentId(s)!==pid) return 'Hozir sizning navbatingiz emas';
  const i=p.hand.findIndex(t=>t.id===id); if(i<0) return 'Bu domino sizning qo‘lingizda yo‘q';
  const t=p.hand[i], sides=legalSides(g,t); if(!sides.includes(side)) return 'Bu dominoni shu tomonga qo‘yib bo‘lmaydi';
  let oriented;
  if(side==='left'){
    oriented=t.b===g.ends.left?{...t,a:t.a,b:t.b}:{...t,a:t.b,b:t.a};
    g.chain.unshift({...oriented,by:pid});g.ends.left=oriented.a;
  } else {
    oriented=t.a===g.ends.right?{...t,a:t.a,b:t.b}:{...t,a:t.b,b:t.a};
    g.chain.push({...oriented,by:pid});g.ends.right=oriented.b;
  }
  p.hand.splice(i,1);g.drawn=null;g.passes=0;
  s.ev=[{k:'play',p:pid,tile:oriented,side,left:g.ends.left,right:g.ends.right}];
  if(!p.hand.length){finish(s,p);return null;}
  g.turn=next(g);
  return null;
};
export const draw = (s,pid) => {
  const g=s.g,p=P(s,pid); if(s.phase!=='play'||!g||!p) return 'O‘yin faol emas';
  if(currentId(s)!==pid) return 'Hozir sizning navbatingiz emas';
  if(legal(s,pid).length) return 'Yurish mumkin bo‘lgan domino bor';
  const t=drawStock(g,p);
  if(t){g.drawn=t.id;s.ev=[{k:'draw',p:pid,n:1,stock:g.stock.length}];return null;}
  return pass(s,pid);
};
export const pass = (s,pid) => {
  const g=s.g; if(s.phase!=='play'||!g||currentId(s)!==pid) return 'Hozir sizning navbatingiz emas';
  if(legal(s,pid).length || g.stock.length) return 'Avval domino torting';
  g.passes++;g.turn=next(g);g.drawn=null;s.ev=[{k:'pass',p:pid}];
  if(g.passes>=g.order.length){
    const order=g.order.map(id=>P(s,id)).filter(Boolean);
    order.sort((a,b)=>pip(a.hand)-pip(b.hand));finish(s,order[0],true);
  }
  return null;
};
export const addBot = s => {
  if(s.players.length>=MAX_PLAYERS || s.phase!=='lobby') return false;
  const names=['Sardor','Madina','Jasur','Dilnoza','Bekzod','Nigora'];
  const used=new Set(s.players.map(p=>p.name));const name=names.find(n=>!used.has(n))||`Bot ${s.players.length+1}`;
  const id=crypto.randomUUID().slice(0,8);
  s.players.push({id,tok:'bot-'+id,name,av:AV[s.players.length%AV.length],hand:[],wins:0,pts:0,bot:true});return true;
};
export const view = (s,pid,online) => {
  const me=P(s,pid),g=s.g;
  return {t:'st',game:'domino',code:s.code,phase:s.phase,host:s.host,me:pid,seq:s.seq,evId:s.evId,ev:s.ev,winner:s.winner,score:s.score,
    players:s.players.map(p=>({id:p.id,name:p.name,av:p.av,n:p.hand.length,wins:p.wins||0,pts:p.pts||0,on:online.has(p.id),w:!!p.w,bot:!!p.bot,pips:s.phase==='over'?pip(p.hand):null})),
    hand:me?me.hand:[],g:g?{chain:g.chain,ends:g.ends,stock:g.stock.length,turn:currentId(s),order:g.order,passes:g.passes,can:legal(s,pid)}:null};
};
