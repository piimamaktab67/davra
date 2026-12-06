import { DurableObject } from 'cloudflare:workers';
import * as D from './domino.js';
import { check, tu } from './tg.js';
const DAY=864e5;
const hub=env=>env.HUB.get(env.HUB.idFromName('main'));
export class DominoRoom extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.env=env;ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));ctx.blockConcurrencyWhile(async()=>{this.s=(await ctx.storage.get('s'))||null;});}
  async make(code,ownerTgId=0){if(this.s)return false;this.s=D.create(code);this.s.ownerTgId=Number(ownerTgId)||0;this.s.exp=Date.now()+DAY;await this.save();await this.arm();return true;}
  has(){return !!this.s;}
  save(){return this.ctx.storage.put('s',this.s);}
  online(){const set=new Set();for(const ws of this.ctx.getWebSockets()){const a=ws.deserializeAttachment();if(a?.pid&&ws.readyState===1)set.add(a.pid);}return set;}
  pub(){if(!this.s)return;const online=this.online();for(const ws of this.ctx.getWebSockets()){const a=ws.deserializeAttachment();if(a?.pid&&ws.readyState===1){try{ws.send(JSON.stringify(D.view(this.s,a.pid,online)));}catch{}}}}
  fail(ws,m){try{ws.send(JSON.stringify({t:'err',m}));}catch{}}
  async arm(){if(this.s?.exp)await this.ctx.storage.setAlarm(this.s.exp);}
  async commit(fn){const s=this.s,prev=s.ev;s.ev=null;const err=fn();if(err){s.ev=prev;return err;}if(s.ev)s.evId++;else s.ev=[];s.seq++;s.exp=Date.now()+DAY;await this.save();await this.arm();this.pub();return null;}
  async fetch(req){if(!this.s)return new Response('Xona topilmadi',{status:404});const [client,server]=Object.values(new WebSocketPair());this.ctx.acceptWebSocket(server);return new Response(null,{status:101,webSocket:client});}
  async webSocketMessage(ws,raw){let m;try{if(typeof raw!=='string'||raw.length>8192)return;m=JSON.parse(raw);}catch{return;}
    const s=this.s;if(!s||!m||typeof m!=='object')return;let att=ws.deserializeAttachment(),pid=att?.pid,err=null;const old=s.phase;
    if(m.t==='hi'){
      if(m.init){if(!this.env.BOT_TOKEN){this.fail(ws,'Telegram bot sozlanmagan');return ws.close(4003,'telegram-not-configured');}const auth=await check(String(m.init),this.env.BOT_TOKEN);if(!auth){this.fail(ws,'Telegram ma’lumotini tasdiqlab bo‘lmadi. Ilovani bot ichidan oching.');return ws.close(4003,'bad-telegram-init');}const user=tu(auth.u);m.tok='tg'+auth.u.id;m.name=user.name;if(!D.AV.includes(m.av))m.av=D.AV[auth.u.id%D.AV.length];await hub(this.env).touch(user,auth.sp);if(await hub(this.env).isBanned(auth.u.id)){this.fail(ws,'Hisobingiz vaqtincha cheklangan.');return ws.close(4003,'banned');}}
      if(!m.init&&String(m.tok||'').startsWith('tg')){this.fail(ws,'Telegram sessiyasi tasdiqlanmagan');return ws.close(4003,'unverified-telegram');}
      if(typeof m.tok!=='string'||m.tok.length<8){this.fail(ws,'O‘yinchi sessiyasi yaroqsiz');return ws.close(4003,'bad-session');}
      const tok=m.tok.slice(0,60);let p=s.players.find(x=>x.tok===tok);
      if(!p){if(s.players.length>=D.MAX_PLAYERS){this.fail(ws,'Xona to‘la (4 kishi)');return ws.close(4001,'full');}let n=String(m.name||'Mehmon').trim().slice(0,16)||'Mehmon',base=n,k=2;while(s.players.some(x=>x.name===n))n=base+' '+k++;p={id:crypto.randomUUID().slice(0,8),tok,name:n,av:D.AV.includes(m.av)?m.av:D.AV[0],hand:[],wins:0,pts:0,w:s.phase==='play'};s.players.push(p);}if(s.ownerTgId&&tok==='tg'+s.ownerTgId)s.host=p.id;else if(!s.host)s.host=p.id;
      for(const other of this.ctx.getWebSockets()){const a=other.deserializeAttachment();if(a?.pid===p.id&&other!==ws)try{other.close(4000,'replaced');}catch{}}
      ws.serializeAttachment({pid:p.id,tgId:tok.startsWith('tg')?Number(tok.slice(2)):0});pid=p.id;err=await this.commit(()=>null);
      try{const hp=D.P(s,s.host),hid=hp?.tok?.startsWith('tg')?Number(hp.tok.slice(2)):0;await hub(this.env).trackRoom(s.code,'domino',hid,s.players.filter(x=>!x.w).length,s.phase);}catch{}
      return err?this.fail(ws,err):undefined;
    }
    if(!pid||!D.P(s,pid))return;
    if(att?.tgId){try{if(await hub(this.env).isBanned(att.tgId)){this.fail(ws,'Hisobingiz vaqtincha cheklangan.');return ws.close(4003,'banned');}}catch{}}
    const host=pid===s.host,idle=s.phase!=='play';
    err=await this.commit(()=>{
      switch(m.t){
        case 'start':if(host&&idle)return D.start(s);return null;
        case 'again':if(host&&s.phase==='over')return D.start(s);return null;
        case 'kick':{if(!host||!idle||typeof m.id!=='string'||m.id===s.host)return null;const i=s.players.findIndex(x=>x.id===m.id);if(i<0)return null;s.players.splice(i,1);for(const o of this.ctx.getWebSockets()){const a=o.deserializeAttachment();if(a?.pid===m.id)try{o.close(4002,'kicked');}catch{}}return null;}
        case 'claim':if(s.host!==pid&&!this.online().has(s.host))s.host=pid;return null;
        case 'react':{const allowed=['👍','😂','🔥','🤝','😮'];const p=D.P(s,pid);if(!p||!allowed.includes(m.e))return null;const now=Date.now();if(p.reactAt&&now-p.reactAt<650)return null;p.reactAt=now;s.ev=[{k:'react',p:pid,e:m.e}];return null;}
        case 'play':return D.play(s,pid,m.id|0,m.side);
        case 'draw':return D.draw(s,pid);
        case 'pass':return D.pass(s,pid);
        default:return null;
      }
    });
    if(err)this.fail(ws,err);
    if(!err){try{const hp=D.P(s,s.host),hid=hp?.tok?.startsWith('tg')?Number(hp.tok.slice(2)):0;await hub(this.env).trackRoom(s.code,'domino',hid,s.players.filter(x=>!x.w).length,s.phase);}catch{}}
    if(!err&&old!=='over'&&s.phase==='over'){
      const ids=s.players.map(p=>p.tok).filter(t=>t?.startsWith('tg')).map(t=>Number(t.slice(2))).filter(Number.isFinite);
      const winner=s.winner?D.P(s,s.winner):null,wid=winner?.tok?.startsWith('tg')?Number(winner.tok.slice(2)):null;
      try{await hub(this.env).game(ids,'domino',wid);}catch(e){console.error('Domino stats failed',e);}
    }
  }
  async webSocketClose(ws){try{ws.close();}catch{}this.pub();}
  async webSocketError(){this.pub();}
  async adminClose(){if(!this.s)return false;for(const ws of this.ctx.getWebSockets()){try{ws.send(JSON.stringify({t:'err',m:'Admin tomonidan xona yopildi'}));ws.close(4003,'admin-closed');}catch{}}await this.ctx.storage.deleteAll();this.s=null;return true;}
  async alarm(){if(!this.s)return;if(this.online().size){this.s.exp=Date.now()+DAY;await this.save();await this.arm();}else{try{await hub(this.env).closeRoom(this.s.code);}catch{}await this.ctx.storage.deleteAll();this.s=null;}}
}
