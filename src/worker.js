import { DurableObject } from 'cloudflare:workers';
import * as G from './game.js';
import * as D from './domino.js';
import { check, tu } from './tg.js';
import { onUpdate, api } from './bot.js';
export { Hub } from './hub.js';
export { DominoRoom } from './domino-room.js';

const ALPHABET='ABCDEFGHJKMNPQRSTUVWXYZ';
const gen=()=>{const a=new Uint8Array(4);crypto.getRandomValues(a);return [...a].map(x=>ALPHABET[x%ALPHABET.length]).join('');};
const room=(env,code)=>env.ROOM.get(env.ROOM.idFromName(code));
const dominoRoom=(env,code)=>env.DOMINO.get(env.DOMINO.idFromName(code));
const hub=env=>env.HUB.get(env.HUB.idFromName('main'));
const adminIds=env=>(env.ADMIN_IDS||'').split(',').map(x=>x.trim()).filter(Boolean);
const DAY=864e5;

const newRoom=async(env,host=0)=>{
  for(let i=0;i<8;i++){const code=gen();if(await room(env,code).make(code,host)){try{await hub(env).trackRoom(code,'uno',host,0,'lobby');}catch{}return code;}}
  return null;
};
const newDominoRoom=async(env,host=0)=>{
  for(let i=0;i<8;i++){const code=gen();if(await dominoRoom(env,code).make(code,host)){try{await hub(env).trackRoom(code,'domino',host,0,'lobby');}catch{}return code;}}
  return null;
};
async function adminAuth(req,env){
  if(!env.BOT_TOKEN)return {error:'Telegram bot sozlanmagan',status:503};
  const init=req.headers.get('X-Telegram-Init-Data')||'';const auth=await check(init,env.BOT_TOKEN,3600);
  if(!auth)return {error:'Telegram sessiyasi yaroqsiz yoki eskirgan. Admin panelni bot ichidan qayta oching.',status:401};
  if(!adminIds(env).includes(String(auth.u.id)))return {error:'Admin huquqi yo‘q',status:403};
  return {user:tu(auth.u)};
}
const jsonError=(message,status=400)=>Response.json({ok:false,error:message},{status});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function runBroadcast(env,h,bid,text,ids){
  let sent=0,failed=0;
  for(let i=0;i<ids.length;i+=15){
    const batch=ids.slice(i,i+15);
    const results=await Promise.all(batch.map(id=>api(env,'sendMessage',{chat_id:id,text,disable_web_page_preview:true}).catch(()=>({ok:false}))));
    sent+=results.filter(x=>x.ok).length;failed+=results.length-results.filter(x=>x.ok).length;
    await h.updateBroadcast(bid,sent,failed,i+15>=ids.length?'done':'sending');
    if(i+15<ids.length)await delay(800);
  }
  if(!ids.length)await h.updateBroadcast(bid,0,0,'done');
}

export default {
  async fetch(req,env,ctx){
    const u=new URL(req.url),path=u.pathname;
    if(path==='/api/cfg')return Response.json({bot:env.BOT_USERNAME||'',telegram:!!(env.BOT_TOKEN&&env.BOT_USERNAME),games:['uno','domino']});
    if(path==='/api/leaderboard'&&req.method==='GET'){
      const period=u.searchParams.get('period')==='all'?'all':'week';
      const game=['uno','domino'].includes(u.searchParams.get('game'))?u.searchParams.get('game'):'all';
      const limit=Math.min(20,Math.max(1,Number(u.searchParams.get('limit')||10)|0));
      return Response.json({ok:true,period,game,rows:await hub(env).leaderboard(period,game,limit)});
    }
    if(path==='/api/me'&&req.method==='POST'){
      if(!env.BOT_TOKEN)return jsonError('Telegram bot sozlanmagan',503);
      const auth=await check(await req.text(),env.BOT_TOKEN);if(!auth)return jsonError('Telegram tasdiqlashi muvaffaqiyatsiz',401);
      const user=tu(auth.u);await hub(env).touch(user,auth.sp);const profile=await hub(env).me(auth.u.id);
      return Response.json({...profile,isAdmin:adminIds(env).includes(String(auth.u.id)),maintenance:await hub(env).maintenance()});
    }
    if(path==='/api/new'&&req.method==='GET'){
      const mt=await hub(env).maintenance();if(mt.enabled)return jsonError(mt.message||'Texnik tanaffus',503);
      const code=await newRoom(env);return code?Response.json({code}):jsonError('Hozir xona ochilmadi',503);
    }
    if(path==='/api/domino/new'&&req.method==='GET'){
      const mt=await hub(env).maintenance();if(mt.enabled)return jsonError(mt.message||'Texnik tanaffus',503);
      const code=await newDominoRoom(env);return code?Response.json({code}):jsonError('Hozir xona ochilmadi',503);
    }
    if(path==='/api/tg'&&req.method==='POST'){
      if(!env.WEBHOOK_SECRET||req.headers.get('X-Telegram-Bot-Api-Secret-Token')!==env.WEBHOOK_SECRET)return new Response('no',{status:403});
      const update=await req.json();ctx.waitUntil(onUpdate(update,env,u.origin,newRoom,newDominoRoom).catch(err=>console.error('Telegram update error:',err)));
      return new Response('ok');
    }
    if(env.WEBHOOK_SECRET&&u.searchParams.get('key')===env.WEBHOOK_SECRET){
      if(path==='/api/stats')return Response.json(await hub(env).stats());
      if(path==='/api/setup'){
        if(!env.BOT_TOKEN||!env.BOT_USERNAME)return jsonError('BOT_TOKEN va BOT_USERNAME secretlari kerak',400);
        const publicCommands=[{command:'start',description:'Davra bosh menyusi'},{command:'games',description:'O‘yinlar katalogi'},{command:'uno',description:'UNO xonasi ochish'},{command:'domino',description:'DOMINO xonasi ochish'},{command:'profile',description:'Profil va statistika'},{command:'leaderboard',description:'Haftalik reyting'},{command:'help',description:'Yordam'}];
        const adminCommands=[...publicCommands,{command:'admin',description:'Administrator paneli'},{command:'stats',description:'Davra statistikasi'},{command:'ban',description:'Foydalanuvchini cheklash'},{command:'unban',description:'Cheklovni olib tashlash'},{command:'announce',description:'E’lon yuborish'},{command:'maintenance',description:'Texnik tanaffusni boshqarish'}];
        const adminScopes=adminIds(env).map(Number).filter(id=>Number.isSafeInteger(id)&&id>0);
        const results=await Promise.all([
          api(env,'setWebhook',{url:u.origin+'/api/tg',secret_token:env.WEBHOOK_SECRET,allowed_updates:['message','callback_query','my_chat_member']}),
          api(env,'setMyCommands',{commands:publicCommands}),
          ...adminScopes.map(chatId=>api(env,'setMyCommands',{scope:{type:'chat',chat_id:chatId},commands:adminCommands})),
          api(env,'setChatMenuButton',{menu_button:{type:'web_app',text:'Davra',web_app:{url:u.origin}}})
        ]);
        return Response.json({webhook:results[0],commands:results[1],adminCommands:results.slice(2,-1),menu:results[results.length-1]});
      }
    }
    // Authenticated admin API. All authorization is based on signed Telegram initData.
    if(path.startsWith('/api/admin/')){
      const auth=await adminAuth(req,env);if(auth.error)return jsonError(auth.error,auth.status);
      const h=hub(env),aid=auth.user.id;
      if(path==='/api/admin/overview'&&req.method==='GET')return Response.json({ok:true,...await h.overview()});
      if(path==='/api/admin/users'&&req.method==='GET'){
        const q=u.searchParams.get('q')||'',limit=Number(u.searchParams.get('limit')||30),offset=Number(u.searchParams.get('offset')||0);
        return Response.json({ok:true,users:await h.listUsers(q,limit,offset)});
      }
      if(path==='/api/admin/rooms'&&req.method==='GET')return Response.json({ok:true,rooms:await h.rooms(100)});
      if(path==='/api/admin/logs'&&req.method==='GET')return Response.json({ok:true,logs:await h.logs(100)});
      if(path==='/api/admin/user'&&req.method==='POST'){
        const b=await req.json(),id=Number(b.id);if(!Number.isSafeInteger(id)||id<=0||id===aid||adminIds(env).includes(String(id)))return jsonError('Foydalanuvchi ID noto‘g‘ri');
        await h.setBan(id,!!b.banned,aid);return Response.json({ok:true,banned:await h.isBanned(id)});
      }
      if(path==='/api/admin/maintenance'&&req.method==='POST'){
        const b=await req.json();await h.setSetting('maintenance',b.enabled?'1':'0',aid);await h.setSetting('maintenance_message',String(b.message||'Davra tez orada qaytadi.').slice(0,240),aid);
        return Response.json({ok:true,maintenance:await h.maintenance()});
      }
      if(path==='/api/admin/announce'&&req.method==='POST'){
        const b=await req.json(),text=String(b.text||'').trim();if(!text||text.length>900)return jsonError('Xabar 1–900 belgi oralig‘ida bo‘lishi kerak');
        const ids=await h.broadcastTargets(300),id=crypto.randomUUID();await h.createBroadcast(id,text,ids.length,aid);
        ctx.waitUntil(runBroadcast(env,h,id,text,ids).catch(e=>{console.error('Broadcast failed',e);h.updateBroadcast(id,0,ids.length,'failed');}));
        return Response.json({ok:true,id,total:ids.length,status:'queued'});
      }
      if(path==='/api/admin/broadcast'&&req.method==='GET'){
        const id=u.searchParams.get('id');return Response.json({ok:true,broadcast:await h.broadcast(id)});
      }
      if(path==='/api/admin/room/close'&&req.method==='POST'){
        const b=await req.json(),code=String(b.code||'').toUpperCase();if(!/^[A-Z]{4}$/.test(code))return jsonError('Xona kodi noto‘g‘ri');
        const game=b.game==='domino'?'domino':'uno';let closed=false;
        try{closed=game==='domino'?await dominoRoom(env,code).adminClose():await room(env,code).adminClose();}catch(e){console.error(e);}
        await h.closeRoom(code);h.log(aid,'room_close',code,game);return Response.json({ok:true,closed});
      }
      return jsonError('Admin API topilmadi',404);
    }
    const unoMatch=path.match(/^\/api\/(ws|has)\/([A-Z]{4})$/);
    const dominoMatch=path.match(/^\/api\/domino\/(ws|has)\/([A-Z]{4})$/);
    if(unoMatch&&unoMatch[1]==='has')return Response.json({ok:await room(env,unoMatch[2]).has()});
    if(unoMatch&&unoMatch[1]==='ws'&&req.headers.get('Upgrade')==='websocket')return room(env,unoMatch[2]).fetch(req);
    if(dominoMatch&&dominoMatch[1]==='has')return Response.json({ok:await dominoRoom(env,dominoMatch[2]).has()});
    if(dominoMatch&&dominoMatch[1]==='ws'&&req.headers.get('Upgrade')==='websocket')return dominoRoom(env,dominoMatch[2]).fetch(req);
    return new Response('Not found',{status:404});
  }
};

class Room extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.env=env;ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));ctx.blockConcurrencyWhile(async()=>{this.s=(await ctx.storage.get('s'))||null;});}
  async make(code,ownerTgId=0){if(this.s)return false;this.s=G.create(code);this.s.ownerTgId=Number(ownerTgId)||0;this.s.exp=Date.now()+DAY;await this.save();await this.arm();return true;}
  has(){return !!this.s;}
  save(){return this.ctx.storage.put('s',this.s);}
  online(){const on=new Set();for(const ws of this.ctx.getWebSockets()){const a=ws.deserializeAttachment();if(a?.pid&&ws.readyState===1)on.add(a.pid);}return on;}
  pub(){if(!this.s)return;const on=this.online();for(const ws of this.ctx.getWebSockets()){const a=ws.deserializeAttachment();if(a?.pid&&ws.readyState===1)try{ws.send(JSON.stringify(G.view(this.s,a.pid,on)));}catch{}}}
  fail(ws,message){try{ws.send(JSON.stringify({t:'err',m:message}));}catch{}}
  sched(){const s=this.s;s.botAt=0;if(s.phase!=='play'||!this.online().size)return;const current=G.P(s,G.curId(s));if(current&&current.bot)s.botAt=Date.now()+1100+Math.floor(Math.random()*800);}
  async arm(){const times=[this.s.exp,this.s.botAt].filter(Boolean);if(times.length)await this.ctx.storage.setAlarm(Math.min(...times));}
  async commit(fn){const s=this.s,prev=s.ev;s.ev=null;const err=fn();if(err){s.ev=prev;return err;}if(s.ev)s.evId++;else s.ev=[];s.seq++;s.exp=Date.now()+DAY;this.sched();await this.save();await this.arm();this.pub();return null;}
  async fetch(req){if(!this.s)return new Response('Xona topilmadi',{status:404});const [client,server]=Object.values(new WebSocketPair());this.ctx.acceptWebSocket(server);return new Response(null,{status:101,webSocket:client});}
  async webSocketMessage(ws,raw){
    let m;try{if(typeof raw!=='string'||raw.length>8192)return;m=JSON.parse(raw);}catch{return;}
    const s=this.s;if(!s||!m||typeof m!=='object')return;const attachment=ws.deserializeAttachment();let pid=attachment?.pid,err=null;const oldPhase=s.phase;
    if(m.t==='hi'){
      if(m.init){if(!this.env.BOT_TOKEN){this.fail(ws,'Telegram bot sozlanmagan');return ws.close(4003,'telegram-not-configured');}const auth=await check(String(m.init),this.env.BOT_TOKEN);if(!auth){this.fail(ws,'Telegram ma’lumotini tasdiqlab bo‘lmadi. Ilovani bot ichidan qayta oching.');return ws.close(4003,'bad-telegram-init');}const user=tu(auth.u);m.tok='tg'+auth.u.id;m.name=user.name;if(!G.AV.includes(m.av))m.av=G.AV[auth.u.id%G.AV.length];try{await hub(this.env).touch(user,auth.sp);if(await hub(this.env).isBanned(auth.u.id)){this.fail(ws,'Hisobingiz vaqtincha cheklangan.');return ws.close(4003,'banned');}}catch(e){console.error('Hub auth failed',e);}}
      if(!m.init&&String(m.tok||'').startsWith('tg')){this.fail(ws,'Telegram sessiyasi tasdiqlanmagan');return ws.close(4003,'unverified-telegram');}
      if(typeof m.tok!=='string'||m.tok.length<8){this.fail(ws,'O‘yinchi sessiyasi yaroqsiz');return ws.close(4003,'bad-session');}
      const tok=m.tok.slice(0,60);let p=s.players.find(x=>x.tok===tok);
      if(!p){if(s.players.length>=G.MAX_PLAYERS){this.fail(ws,'Xona to‘la (10 kishi)');return ws.close(4001,'full');}let playerName=String(m.name||'').trim().slice(0,14)||'Mehmon',base=playerName,n=2;while(s.players.some(x=>x.name===playerName))playerName=base+' '+n++;p={id:crypto.randomUUID().slice(0,8),tok,name:playerName,av:G.AV.includes(m.av)?m.av:G.AV[0],hand:[],wins:0,pts:0,w:s.phase==='play'};s.players.push(p);}if(s.ownerTgId&&tok==='tg'+s.ownerTgId)s.host=p.id;else if(!s.host)s.host=p.id;
      for(const other of this.ctx.getWebSockets()){const a=other.deserializeAttachment();if(a?.pid===p.id&&other!==ws)try{other.close(4000,'replaced');}catch{}}
      ws.serializeAttachment({pid:p.id,tgId:tok.startsWith('tg')?Number(tok.slice(2)):0});pid=p.id;err=await this.commit(()=>null);
      try{const hp=G.P(s,s.host),hid=hp?.tok?.startsWith('tg')?Number(hp.tok.slice(2)):0;await hub(this.env).trackRoom(s.code,'uno',hid,s.players.filter(x=>!x.w).length,s.phase);}catch{}
    }else if(!pid||!G.P(s,pid))return;
    else{if(attachment?.tgId){try{if(await hub(this.env).isBanned(attachment.tgId)){this.fail(ws,'Hisobingiz vaqtincha cheklangan.');return ws.close(4003,'banned');}}catch{}}const host=pid===s.host,idle=s.phase!=='play';err=await this.commit(()=>{switch(m.t){
      case 'start':if(host&&idle&&s.players.length>1)G.start(s);return null;
      case 'rule':if(host&&idle)for(const k of ['stack','chal','match'])if(k in m)s.rules[k]=!!m[k];return null;
      case 'bot':if(host&&idle)G.addBot(s);return null;
      case 'kick':{if(!host||!idle||typeof m.id!=='string'||m.id===s.host)return null;const i=s.players.findIndex(x=>x.id===m.id);if(i<0)return null;s.players.splice(i,1);for(const o of this.ctx.getWebSockets()){const a=o.deserializeAttachment();if(a?.pid===m.id)try{o.close(4002,'kicked');}catch{}}return null;}
      case 'claim':if(s.host!==pid&&!this.online().has(s.host))s.host=pid;return null;
      case 'play':return G.play(s,pid,m.c|0,m.col,!!m.u);
      case 'draw':return G.draw(s,pid);
      case 'pass':return G.pass(s,pid);
      case 'accept':return G.accept(s,pid);
      case 'challenge':return G.challenge(s,pid);
      case 'uno':return G.callUno(s,pid);
      case 'catch':return G.catchUno(s,pid);
      case 'skip':{const cur=G.P(s,G.curId(s));if(host&&s.phase==='play'&&cur&&!cur.bot&&!this.online().has(cur.id))G.skip(s);return null;}
      case 'emo':s.ev=[{k:'emo',p:pid,e:Math.min(5,Math.max(0,m.e|0))}];return null;
      default:return null;
    }});}
    if(err)this.fail(ws,err);
    if(!err){try{const hp=G.P(s,s.host),hid=hp?.tok?.startsWith('tg')?Number(hp.tok.slice(2)):0;await hub(this.env).trackRoom(s.code,'uno',hid,s.players.filter(x=>!x.w).length,s.phase);}catch{}}
    if(!err&&oldPhase!=='over'&&s.phase==='over'){
      const ids=s.players.map(p=>p.tok).filter(t=>typeof t==='string'&&t.startsWith('tg')).map(t=>Number(t.slice(2))).filter(Number.isFinite);
      const winner=s.winner?G.P(s,s.winner):null,wid=winner?.tok?.startsWith('tg')?Number(winner.tok.slice(2)):null;
      if(ids.length)try{await hub(this.env).game(ids,'uno',wid);}catch(e){console.error('Hub game counter failed:',e);}
    }
  }
  async webSocketClose(ws){try{ws.close();}catch{}this.pub();}
  async webSocketError(){this.pub();}
  async adminClose(){if(!this.s)return false;for(const ws of this.ctx.getWebSockets()){try{ws.send(JSON.stringify({t:'err',m:'Admin tomonidan xona yopildi'}));ws.close(4003,'admin-closed');}catch{}}await this.ctx.storage.deleteAll();this.s=null;return true;}
  async alarm(){const s=this.s;if(!s)return;const now=Date.now();if(s.botAt&&now>=s.botAt){s.botAt=0;const current=s.phase==='play'&&this.online().size?G.P(s,G.curId(s)):null;if(current&&current.bot){await this.commit(()=>G.botAct(s,current.id)?null:'bot');return;}}if(now>=s.exp){if(this.online().size)s.exp=now+DAY/2;else{try{await hub(this.env).closeRoom(s.code);}catch{}await this.ctx.storage.deleteAll();this.s=null;return;}}await this.save();await this.arm();}
}
export class RoomSQLite extends Room {}
