import { DurableObject } from 'cloudflare:workers';
import * as G from './game.js';
import { check, tu } from './tg.js';
import { onUpdate, api } from './bot.js';
import { buildStorySvg } from './story.js';
import { getCosmetic } from './store.js';
import { lifecycle, heartbeatExpired, matchmakingSetupDeadline, roomIdleWindow } from './matchmaking.js';
export { Hub } from './hub.js';

const ALPHABET='ABCDEFGHJKMNPQRSTUVWXYZ';
const gen=()=>{const a=new Uint8Array(4);crypto.getRandomValues(a);return [...a].map(x=>ALPHABET[x%ALPHABET.length]).join('');};
const room=(env,code)=>env.ROOM.get(env.ROOM.idFromName(code));
const hub=env=>env.HUB.get(env.HUB.idFromName('main'));
const adminIds=env=>(env.ADMIN_IDS||'').split(',').map(x=>x.trim()).filter(Boolean);
const DAY=864e5;
const TEN_MINUTES=10*60_000;

async function privateClientBucket(req) {
  const ip = req.headers.get('CF-Connecting-IP') || req.headers.get('True-Client-IP') || 'unavailable';
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`davra-rate-v1:${ip}`));
  return [...new Uint8Array(bytes)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
}

const newRoom=async(env,host=0)=>{
  try{if((await hub(env).maintenance()).enabled)return null;}catch(e){console.error('Maintenance check failed',e);return null;}
  if(Number(host)>0&&!(await hub(env).allowRateLimit(`room-user:${Number(host)}`,8,TEN_MINUTES)))return null;
  for(let i=0;i<8;i++){const code=gen();if(await room(env,code).make(code,host)){try{await hub(env).trackRoom(code,'uno',host,0,'lobby');}catch{}return code;}}
  return null;
};
async function userAuth(req,env,maxAge=86400){
  if(!env.BOT_TOKEN)return {error:'Telegram bot sozlanmagan',status:503};
  const init=req.headers.get('X-Telegram-Init-Data')||'';const auth=await check(init,env.BOT_TOKEN,maxAge);
  if(!auth)return {error:'Telegram sessiyasi yaroqsiz yoki eskirgan. Ilovani bot ichidan qayta oching.',status:401};
  const user=tu(auth.u);try{await hub(env).touch(user,auth.sp);if(await hub(env).isBanned(auth.u.id))return {error:'Hisobingiz vaqtincha cheklangan.',status:403};}catch(e){console.error('User auth persistence failed:',e);return {error:'Profil ma’lumotlarini yuklab bo‘lmadi',status:503};}
  return {user,auth};
}
async function adminAuth(req,env){
  const result=await userAuth(req,env,3600);if(result.error)return result;
  if(!adminIds(env).includes(String(result.user.id)))return {error:'Admin huquqi yo‘q',status:403};
  return result;
}
const roomInvite=(env,code)=>`https://t.me/${env.BOT_USERNAME}?startapp=${encodeURIComponent(`r_${code}`)}`;
async function makeTournamentRooms(env,h,matches,tournamentId){
  const out=[];
  for(const match of matches){
    const code=await newRoom(env,match.p1);if(!code)throw new Error('Turnir xonasi yaratilmadi');
    const tid=match.tournamentId||tournamentId||(await h.tournamentMatch(match.id))?.tournament_id;
    if(!tid)throw new Error('Turnir uchrashuvi topilmadi');
    await room(env,code).configureTournament(tid,match.id,match.p1,match.p2);
    await h.setTournamentRoom(match.id,code);
    out.push({...match,code,link:roomInvite(env,code)});
  }
  return out;
}
async function notifyTournamentPlayers(env,h,matches,title){
  if(!env.BOT_TOKEN||!env.BOT_USERNAME)return;
  for(const m of matches){
    for(const id of [m.p1,m.p2]){
      if(!await h.notificationsEnabled(id))continue;
      const link=roomInvite(env,m.code);
      await api(env,'sendMessage',{chat_id:id,text:`🏆 ${title} turniri: navbatdagi uchrashuvingiz tayyor.`,reply_markup:{inline_keyboard:[[{text:'🎴 O‘yinga kirish',url:link}]]}}).catch(()=>{});
    }
  }
}
async function createRandomMatchRoom(env,h,pair){
  if(!pair)return null;
  let code=null;
  try {
    code=await newRoom(env,pair.p1);
    if(!code)throw new Error('Match xonasi uchun limit yoki server xatosi');
    const configured=await room(env,code).configureMatchmaking(pair.id,pair.p1,pair.p2);
    if(!configured)throw new Error('Match xonasi sozlanmadi');
    const saved=await h.setMatchRoom(pair.id,code);
    if(!saved?.room_code)throw new Error('Match xonasi bazaga yozilmadi');
    return {id:pair.id,code};
  } catch(error) {
    console.error('Random match room creation failed:',error);
    if(code){try{await room(env,code).adminClose();await h.closeRoom(code);}catch{}}
    await h.cancelMatch(pair.id).catch(()=>{});
    return null;
  }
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
    if(path==='/api/cfg')return Response.json({bot:env.BOT_USERNAME||'',telegram:!!(env.BOT_TOKEN&&env.BOT_USERNAME),games:['uno']});
    if(path==='/api/health'&&req.method==='GET'){
      try{
        const maintenance=await hub(env).maintenance();
        return Response.json({ok:true,service:'davra',maintenance:maintenance.enabled},{headers:{'cache-control':'no-store'}});
      }catch(error){
        console.error('Health check failed:',error);
        return Response.json({ok:false,service:'davra'},{status:503,headers:{'cache-control':'no-store'}});
      }
    }
    if(path==='/api/story'&&req.method==='GET')return new Response(buildStorySvg(Object.fromEntries(u.searchParams)),{headers:{'content-type':'image/svg+xml; charset=utf-8','cache-control':'public, max-age=60','x-content-type-options':'nosniff'}});
    if(path==='/api/story/upload'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);
      if(!(req.headers.get('content-type')||'').toLowerCase().startsWith('image/png'))return jsonError('Faqat PNG poster qabul qilinadi',415);
      const buffer=await req.arrayBuffer();if(buffer.byteLength>1024*1024)return jsonError('Poster 1 MB dan kichik bo‘lishi kerak',413);
      const bytes=new Uint8Array(buffer);
      const signature=[137,80,78,71,13,10,26,10];
      if(bytes.length<24||!signature.every((v,i)=>bytes[i]===v))return jsonError('PNG fayl formati noto‘g‘ri');
      const view=new DataView(buffer);
      if(view.getUint32(16)!==1080||view.getUint32(20)!==1920)return jsonError('Poster o‘lchami 1080 × 1920 bo‘lishi kerak');
      const saved=await hub(env).saveStoryImage(a.user.id,bytes);return saved.error?jsonError(saved.error,429):Response.json({ok:true,id:saved.id,expiresAt:saved.expires});
    }
    const storyPng=path.match(/^\/api\/story\/([A-Z0-9]{20})\.png$/);
    if(storyPng&&req.method==='GET'){const bytes=await hub(env).storyImage(storyPng[1]);return bytes?new Response(bytes,{headers:{'content-type':'image/png','cache-control':'public, max-age=1200','x-content-type-options':'nosniff','content-disposition':'inline'}}):new Response('Not found',{status:404});}
    if(path==='/api/leaderboard'&&req.method==='GET'){
      const requested=u.searchParams.get('period');const period=['all','season'].includes(requested)?requested:'week';
      const game='uno';
      const limit=Math.min(20,Math.max(1,Number(u.searchParams.get('limit')||10)|0));
      return Response.json({ok:true,period,game,rows:await hub(env).leaderboard(period,game,limit)});
    }
    if(path==='/api/me'&&req.method==='POST'){
      if(!env.BOT_TOKEN)return jsonError('Telegram bot sozlanmagan',503);
      const raw=await req.text(),auth=await check(raw,env.BOT_TOKEN,86400);if(!auth)return jsonError('Telegram tasdiqlashi muvaffaqiyatsiz',401);
      const user=tu(auth.u);await hub(env).touch(user,auth.sp);if(await hub(env).isBanned(auth.u.id))return jsonError('Hisobingiz vaqtincha cheklangan.',403);
      const profile=await hub(env).me(auth.u.id);
      return Response.json({...profile,isAdmin:adminIds(env).includes(String(auth.u.id)),maintenance:await hub(env).maintenance()});
    }
    if(path==='/api/share-message'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);
      if(!env.BOT_TOKEN||!env.BOT_USERNAME)return jsonError('Telegram bot sozlanmagan',503);
      const body=await req.json().catch(()=>({})),profile=await hub(env).me(a.user.id);
      const safe=(v,max=48)=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,max);
      const kind=String(body.kind||'invite');let title='Davra — UNO o‘yinlari',message='🎮 Davra’ga qo‘shiling va do‘stlaringiz bilan UNO o‘ynang!',param='ref_'+profile.publicCode,button='🎮 Davra’ni ochish';
      if(kind==='profile'){title='Davra profilim';message=`👤 ${safe(profile.name,32)||'Davra o‘yinchisi'}ning Davra profilini ko‘ring!`;param='p_'+profile.publicCode;button='👤 Profilni ko‘rish';}
      else if(kind==='challenge'){
        const active=profile.activeChallenge;if(!active||!['open','accepted'].includes(active.status))return jsonError('Ulashish uchun faol challenge topilmadi',404);
        title='UNO dueliga taklif';message=`⚔️ ${safe(profile.name,32)||'Davra o‘yinchisi'} sizni UNO dueliga chaqiryapti. Qabul qiling va bellashing!`;param=`c_${active.token}_${profile.publicCode}`;button='⚔️ Challenge’ni qabul qilish';
      }else if(kind==='club'){
        if(!profile.club?.invite_code)return jsonError('Avval klubga qo‘shiling yoki klub yarating',404);
        title='Davra klubiga taklif';message=`🛡️ ${safe(profile.club.name,32)||'Davra klubi'} sizni kutmoqda. Klubga qo‘shiling va birga musobaqalashing!`;param=`g_${profile.club.invite_code}_${profile.publicCode}`;button='🛡️ Klubga qo‘shilish';
      }else if(kind==='tournament'){
        const tournamentId=String(body.tournamentId||'').toUpperCase();
        if(!/^[A-Z0-9-]{10}$/.test(tournamentId))return jsonError('Turnir ID noto‘g‘ri');
        const tournament=await hub(env).tournamentDetail(tournamentId);
        if(!tournament||tournament.status!=='open')return jsonError('Ulashish uchun ochiq turnir topilmadi',404);
        title='Davra UNO turniri';message=`🏆 ${safe(tournament.title,36)} turniriga qo‘shiling! Davra’da do‘stlaringiz bilan bellashing.`;param=`t_${tournament.id}_${profile.publicCode}`;button='🏆 Turnirga qo‘shilish';
      }else if(kind==='result'){
        const player=safe(body.player,32)||safe(profile.name,32)||'Davra o‘yinchisi',winner=safe(body.winner,32)||'Davra o‘yinchisi',rank=Math.max(0,Math.min(10,Number(body.rank)||0)),players=Math.max(2,Math.min(10,Number(body.players)||2)),score=Math.max(0,Math.min(9999,Number(body.score)||0));
        title='Davra UNO natijasi';message=`🏆 Davra UNO o‘yini yakunlandi!\nG‘olib: ${winner}\n${player}: ${rank?rank+' / '+players+'-o‘rin':'ishtirokchi'} · ${score} ochko\n\nSen ham davraga qo‘shil!`;param='home';button='🎴 UNO o‘ynash';
      }else if(kind!=='invite')return jsonError('Ulashish turi noto‘g‘ri');
      const url=`https://t.me/${env.BOT_USERNAME}?startapp=${encodeURIComponent(param)}`;
      const result={type:'article',id:`davra-${kind}-${crypto.randomUUID().slice(0,8)}`,title,description:message,input_message_content:{message_text:message},reply_markup:{inline_keyboard:[[{text:button,url}]]}};
      const saved=await api(env,'savePreparedInlineMessage',{user_id:a.user.id,result,allow_user_chats:true,allow_bot_chats:true,allow_group_chats:true,allow_channel_chats:true});
      if(!saved?.ok||!saved.result?.id){console.error('savePreparedInlineMessage failed:',saved?.description||'unknown error');return jsonError('Telegram xabarini tayyorlab bo‘lmadi. Oddiy havola orqali ulashib ko‘ring.',502);}
      return Response.json({ok:true,id:saved.result.id,expiresAt:saved.result.expiration_date});
    }
    if(path==='/api/events'&&req.method==='GET')return Response.json({ok:true,events:await hub(env).events(20)});
    if(path==='/api/profile'&&req.method==='GET'){const code=String(u.searchParams.get('code')||'').toUpperCase();if(!/^[A-HJ-NP-Z2-9]{8}$/.test(code))return jsonError('Davra ID noto‘g‘ri');const profile=await hub(env).publicProfileByCode(code);return profile?Response.json({ok:true,profile}):jsonError('Profil topilmadi',404);}
    if(path==='/api/clubs'&&req.method==='GET'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const own=await hub(env).clubForUser(a.user.id);if(own?.members)own.members=own.members.map(({id,...m})=>m);return Response.json({ok:true,club:own,popular:await hub(env).clubList(12)});
    }
    if(path==='/api/clubs/create'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const b=await req.json();const result=await hub(env).createClub(a.user.id,b.name);return result.error?jsonError(result.error):Response.json({ok:true,club:result});
    }
    if(path==='/api/clubs/join'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const b=await req.json();const result=await hub(env).joinClub(a.user.id,b.code);return result.error?jsonError(result.error):Response.json({ok:true,club:result});
    }
    if(path==='/api/clubs/leave'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const result=await hub(env).leaveClub(a.user.id);return result.error?jsonError(result.error):Response.json({ok:true});
    }
    if(path==='/api/clubs/close'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const result=await hub(env).closeClub(a.user.id);return result.error?jsonError(result.error,403):Response.json({ok:true});
    }
    if(path==='/api/clubs/kick'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const b=await req.json().catch(()=>({}));const target=await hub(env).userIdByPublicCode(String(b.publicCode||'').toUpperCase());if(!target)return jsonError('A’zo topilmadi',404);const result=await hub(env).kickClubMember(a.user.id,target);return result.error?jsonError(result.error,403):Response.json({ok:true});
    }
    if(path==='/api/challenge/create'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const body=await req.json().catch(()=>({}));let targetId=0;if(body.targetCode){targetId=await hub(env).userIdByPublicCode(String(body.targetCode).toUpperCase());if(!targetId)return jsonError('Raqib profili topilmadi yoki noto‘g‘ri');}if(targetId&&(targetId===a.user.id||!await hub(env).publicProfile(targetId)))return jsonError('Raqib profili topilmadi yoki noto‘g‘ri');const code=await newRoom(env,a.user.id);if(!code)return jsonError('Challenge xonasi yaratilmadi',503);
      const token=crypto.randomUUID().replace(/-/g,'').slice(0,16);const c=await hub(env).createChallenge(a.user.id,token,code,targetId);await room(env,code).configureChallenge(token,a.user.id,targetId);const ownerProfile=await hub(env).me(a.user.id);
      return Response.json({ok:true,...c,link:`https://t.me/${env.BOT_USERNAME}?startapp=${encodeURIComponent(`c_${token}_${ownerProfile.publicCode}`)}`});
    }
    if(path==='/api/challenge/accept'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const b=await req.json();const result=await hub(env).acceptChallenge(b.token,a.user.id);if(result.error)return jsonError(result.error,409);
      if(!await room(env,result.roomCode).has())return jsonError('Challenge xona yopilgan. Yangi challenge yarating.',410);
      await room(env,result.roomCode).configureChallenge(String(b.token),result.challengerId,result.targetId);return Response.json({ok:true,code:result.roomCode});
    }
    if(path==='/api/matchmaking/join'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);
      const maintenance=await hub(env).maintenance();if(maintenance.enabled)return jsonError(maintenance.message||'Texnik tanaffus',503);
      if(!(await hub(env).allowRateLimit(`matchmaking:${a.user.id}`,5,15_000)))return jsonError('Juda tez-tez qidiruv yuborildi. Biroz kuting.',429);
      await hub(env).queueJoin(a.user.id);
      const pair=await hub(env).claimMatchPair();if(pair)await createRandomMatchRoom(env,hub(env),pair);
      return Response.json({ok:true,...await hub(env).matchStatus(a.user.id)});
    }
    if(path==='/api/matchmaking/status'&&req.method==='GET'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);
      const h=hub(env);
      // Keep pairing alive as queue ratings become compatible over time, even
      // when no brand-new user arrives to trigger another join request.
      const maintenance=await h.maintenance();
      if(!maintenance.enabled){const pair=await h.claimMatchPair();if(pair)await createRandomMatchRoom(env,h,pair);}
      return Response.json({ok:true,...await h.matchStatus(a.user.id)});
    }
    if(path==='/api/matchmaking/leave'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);
      const result=await hub(env).leaveMatchQueue(a.user.id);if(result.error)return jsonError(result.error,409);
      if(result.code){try{await room(env,result.code).adminClose();await hub(env).closeRoom(result.code);}catch{}}
      return Response.json({ok:true,status:result.status||'idle'});
    }
    if(path==='/api/shop'&&req.method==='GET'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);
      const catalog=await hub(env).shopCatalog(a.user.id,adminIds(env).includes(String(a.user.id)));return Response.json({ok:true,...catalog});
    }
    if(path==='/api/shop/purchase'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);
      const b=await req.json().catch(()=>({})),h=hub(env),isAdmin=adminIds(env).includes(String(a.user.id));
      const itemId=String(b.id||''),item=getCosmetic(itemId);if(!item)return jsonError('Bezak topilmadi.',404);
      if(isAdmin||item.tier==='free'){const granted=await h.grantCosmetic(a.user.id,itemId,isAdmin?a.user.id:0);return granted.error?jsonError(granted.error):Response.json({ok:true,granted:true,already:granted.already,adminFree:true});}
      if(b.agreeTerms!==true)return jsonError('Xarid shartlarini tasdiqlash kerak.',400);
      const consent=await h.acceptStoreTerms(a.user.id,b.termsVersion);if(consent.error)return jsonError(consent.error);
      const order=await h.createStarOrder(a.user.id,itemId);if(order.error)return jsonError(order.error,409);
      if(!env.BOT_TOKEN){await h.cancelStarOrder(order.id,a.user.id);return jsonError('Telegram bot to‘lov tizimi sozlanmagan.',503);}
      const invoice=await api(env,'createInvoiceLink',{title:order.title,description:order.description,payload:order.payload,currency:'XTR',prices:[{label:order.title,amount:order.stars}]});
      if(!invoice?.ok||!invoice.result){await h.cancelStarOrder(order.id,a.user.id);return jsonError('Telegram Stars hisob oynasini yaratib bo‘lmadi.',503);}
      return Response.json({ok:true,invoiceUrl:invoice.result,stars:order.stars,orderId:order.id});
    }
    if(path==='/api/shop/cancel'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);
      const b=await req.json().catch(()=>({}));await hub(env).cancelStarOrder(String(b.orderId||''),a.user.id);
      return Response.json({ok:true});
    }
    if(path==='/api/tournaments'&&req.method==='GET'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);
      const h=hub(env),id=u.searchParams.get('id');
      if(id){const t=await h.tournamentDetail(id);if(!t)return jsonError('Turnir topilmadi',404);const myMatch=(t.matches||[]).find(m=>m.status==='playing'&&(Number(m.p1)===a.user.id||Number(m.p2)===a.user.id));return Response.json({ok:true,tournament:{id:t.id,title:t.title,creator:t.creator,status:t.status,capacity:Number(t.capacity)||16,created:t.created,started:t.started,finished:t.finished,players:t.players.map(p=>({name:p.name,seed:p.seed,eliminated:!!p.eliminated,rating:p.rating})),matches:t.matches.map(m=>({id:m.id,round:m.round,slot:m.slot,p1:m.p1_name||'O‘yinchi',p2:m.p2_name||'O‘yinchi',winner:m.winner_name||null,status:m.status})),isCreator:Number(t.creator_id)===a.user.id,isJoined:t.players.some(p=>Number(p.user_id)===a.user.id),myMatchCode:myMatch?.room_code||null}});}
      const tournaments=await h.tournamentList(20,a.user.id);return Response.json({ok:true,tournaments:tournaments.map(t=>({id:t.id,title:t.title,creator:t.creator,status:t.status,capacity:Number(t.capacity)||16,created:t.created,started:t.started,finished:t.finished,players:t.players,isJoined:!!t.is_joined,isCreator:Number(t.creator_id)===a.user.id}))});
    }
    if(path==='/api/tournaments/create'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const b=await req.json();const result=await hub(env).createTournament(a.user.id,b.title,b.capacity);return result.error?jsonError(result.error):Response.json({ok:true,tournament:result});
    }
    if(path==='/api/tournaments/join'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const b=await req.json();const result=await hub(env).joinTournament(b.id,a.user.id);return result.error?jsonError(result.error):Response.json({ok:true,...result});
    }
    if(path==='/api/tournaments/start'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const b=await req.json();const started=await hub(env).startTournament(b.id,a.user.id);if(started.error)return jsonError(started.error,409);
      const h=hub(env),matches=await makeTournamentRooms(env,h,started.matches,started.tournamentId),t=await h.tournamentDetail(started.tournamentId);await notifyTournamentPlayers(env,h,matches,t?.title||'Davra');return Response.json({ok:true,tournamentId:started.tournamentId,matches});
    }
    if(path==='/api/tournaments/cancel'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const b=await req.json().catch(()=>({}));const result=await hub(env).cancelTournament(b.id,a.user.id);return result.error?jsonError(result.error,403):Response.json({ok:true});
    }
    if(path==='/api/cosmetics/equip'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const b=await req.json();const result=await hub(env).equip(a.user.id,b.id);return result.error?jsonError(result.error,403):Response.json(result);
    }
    if(path==='/api/notifications'&&req.method==='POST'){
      const a=await userAuth(req,env);if(a.error)return jsonError(a.error,a.status);const b=await req.json();return Response.json({ok:true,enabled:await hub(env).setNotifications(a.user.id,!!b.enabled)});
    }
    if(path==='/api/new'&&req.method==='GET'){
      const mt=await hub(env).maintenance();if(mt.enabled)return jsonError(mt.message||'Texnik tanaffus',503);
      const bucket=await privateClientBucket(req);if(!(await hub(env).allowRateLimit(`room-ip:${bucket}`,4,TEN_MINUTES)))return jsonError('Juda ko‘p xona yaratildi. 10 daqiqadan keyin qayta urinib ko‘ring.',429);
      const code=await newRoom(env);return code?Response.json({code}):jsonError('Hozir xona ochilmadi',503);
    }
    if(path==='/api/tg'&&req.method==='POST'){
      if(!env.WEBHOOK_SECRET||req.headers.get('X-Telegram-Bot-Api-Secret-Token')!==env.WEBHOOK_SECRET)return new Response('no',{status:403});
      const update=await req.json();
      // Payment-critical updates are completed inside the webhook request. This avoids
      // acknowledging a successful payment before the durable item grant has finished.
      if(update?.pre_checkout_query || update?.message?.successful_payment){
        try{await onUpdate(update,env,u.origin,newRoom);return new Response('ok');}
        catch(error){console.error('Critical Telegram payment update failed; Telegram may retry:',error);return new Response('temporary payment processing error',{status:500});}
      }
      ctx.waitUntil(onUpdate(update,env,u.origin,newRoom).catch(err=>console.error('Telegram update error:',err)));
      return new Response('ok');
    }
    if(env.WEBHOOK_SECRET&&u.searchParams.get('key')===env.WEBHOOK_SECRET){
      if(path==='/api/stats')return Response.json(await hub(env).stats());
      if(path==='/api/setup'){
        if(!env.BOT_TOKEN||!env.BOT_USERNAME)return jsonError('BOT_TOKEN va BOT_USERNAME secretlari kerak',400);
        const publicCommands=[{command:'start',description:'Davra bosh menyusi'},{command:'games',description:'UNO o‘yini'},{command:'uno',description:'UNO xonasi ochish'},{command:'profile',description:'Profil va statistika'},{command:'leaderboard',description:'Haftalik reyting'},{command:'tournaments',description:'UNO turnirlari'},{command:'club',description:'Davra klublari'},{command:'challenge',description:'Do‘st bilan duel'},{command:'events',description:'Davra tadbirlari'},{command:'random',description:'Tasodifiy raqib topish'},{command:'shop',description:'Stol va karta bezaklari'},{command:'terms',description:'Xarid shartlari'},{command:'paysupport',description:'Stars xaridi bo‘yicha yordam'},{command:'help',description:'Yordam'}];
        const adminCommands=[...publicCommands,{command:'admin',description:'Administrator paneli'},{command:'stats',description:'Davra statistikasi'},{command:'ban',description:'Foydalanuvchini cheklash'},{command:'unban',description:'Cheklovni olib tashlash'},{command:'announce',description:'E’lon yuborish'},{command:'maintenance',description:'Texnik tanaffusni boshqarish'}];
        const adminScopes=adminIds(env).map(Number).filter(id=>Number.isSafeInteger(id)&&id>0);
        const results=await Promise.all([
          api(env,'setWebhook',{url:u.origin+'/api/tg',secret_token:env.WEBHOOK_SECRET,allowed_updates:['message','callback_query','my_chat_member','inline_query','pre_checkout_query']}),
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
      if(path==='/api/admin/game-settings'&&req.method==='GET')return Response.json({ok:true,settings:await h.gameSettings()});
      if(path==='/api/admin/game-settings'&&req.method==='POST'){
        const b=await req.json().catch(()=>({}));const settings=await h.setGameSettings(b,aid);return Response.json({ok:true,settings});
      }
      if(path==='/api/admin/maintenance'&&req.method==='POST'){
        const b=await req.json();await h.setSetting('maintenance',b.enabled?'1':'0',aid);await h.setSetting('maintenance_message',String(b.message||'Davra tez orada qaytadi.').slice(0,240),aid);
        return Response.json({ok:true,maintenance:await h.maintenance()});
      }
      if(path==='/api/admin/announce'&&req.method==='POST'){
        const b=await req.json(),text=String(b.text||'').trim();if(!text||text.length>900)return jsonError('Xabar 1–900 belgi oralig‘ida bo‘lishi kerak');
        const ids=await h.broadcastTargets(300),id=crypto.randomUUID();await h.createBroadcast(id,text,ids.length,aid);
        ctx.waitUntil(runBroadcast(env,h,id,text,ids).catch(async e=>{console.error('Broadcast failed',e);await h.updateBroadcast(id,0,ids.length,'failed');}));
        return Response.json({ok:true,id,total:ids.length,status:'queued'});
      }
      if(path==='/api/admin/broadcast'&&req.method==='GET'){
        const id=u.searchParams.get('id');return Response.json({ok:true,broadcast:await h.broadcast(id)});
      }
      if(path==='/api/admin/room/close'&&req.method==='POST'){
        const b=await req.json(),code=String(b.code||'').toUpperCase();if(!/^[A-Z]{4}$/.test(code))return jsonError('Xona kodi noto‘g‘ri');
        let closed=false;
        try{closed=await room(env,code).adminClose();}catch(e){console.error(e);}
        await h.closeRoom(code);await h.log(aid,'room_close',code,'uno');return Response.json({ok:true,closed});
      }
      if(path==='/api/admin/event'&&req.method==='POST'){
        const b=await req.json(),title=String(b.title||'').trim(),description=String(b.description||'').trim();const starts=Number(b.starts)||Date.now(),ends=Number(b.ends)||starts+7*DAY;if(title.length<3||title.length>64||description.length>240||ends<=starts||ends<Date.now())return jsonError('Nom 3–64, tavsif 240 belgigacha bo‘lsin; tugash vaqti boshlanishdan keyin bo‘lishi kerak');
        const id=await h.createEvent(title,description,starts,ends,aid);return Response.json({ok:true,id});
      }
      if(path==='/api/admin/event'&&req.method==='DELETE'){
        const id=u.searchParams.get('id');if(!id)return jsonError('Tadbir ID kerak');await h.deactivateEvent(id,aid);return Response.json({ok:true});
      }
      if(path==='/api/admin/shop'&&req.method==='GET'){const [enabled,orders,catalog]=await Promise.all([h.getSetting('stars_shop_enabled','0'),h.starOrders(30),h.shopCatalog(aid,true)]);return Response.json({ok:true,enabled:enabled==='1',orders,catalog:catalog.items});}
      if(path==='/api/admin/shop'&&req.method==='POST'){
        const b=await req.json().catch(()=>({}));await h.setSetting('stars_shop_enabled',b.enabled?'1':'0',aid);return Response.json({ok:true,enabled:b.enabled===true});
      }
      if(path==='/api/admin/shop/grant'&&req.method==='POST'){
        const b=await req.json().catch(()=>({})),target=Number(b.userId);if(!Number.isSafeInteger(target)||target<=0)return jsonError('Foydalanuvchi ID noto‘g‘ri');
        if(!(await h.userExists(target)))return jsonError('Bu Telegram ID bilan Davra foydalanuvchisi topilmadi.',404);
        const granted=await h.grantCosmetic(target,String(b.cosmeticId||''),aid);return granted.error?jsonError(granted.error):Response.json({ok:true,already:granted.already});
      }
      if(path==='/api/admin/shop/refund'&&req.method==='POST'){
        const b=await req.json().catch(()=>({})),row=await h.starRefundInfo(String(b.orderId||''));if(!row||row.refunded)return jsonError('To‘lov topilmadi yoki qaytarilgan.',404);
        const result=await api(env,'refundStarPayment',{user_id:Number(row.user_id),telegram_payment_charge_id:row.telegram_charge_id});
        if(!result?.ok)return jsonError(result?.description||'Telegram to‘lovni qaytara olmadi.',502);
        const done=await h.markStarRefunded(row.id,aid);return done.error?jsonError(done.error,409):Response.json({ok:true,refunded:true});
      }
      if(path==='/api/admin/analytics'&&req.method==='GET'){const [stats,events,tournaments,clubs]=await Promise.all([h.stats(),h.events(20),h.tournamentList(20),h.clubList(20)]);return Response.json({ok:true,stats,events,tournaments,clubs});}
      return jsonError('Admin API topilmadi',404);
    }
    const unoMatch=path.match(/^\/api\/(ws|has)\/([A-Z]{4})$/);
    if(unoMatch&&unoMatch[1]==='has')return Response.json({ok:await room(env,unoMatch[2]).has()});
    if(unoMatch&&unoMatch[1]==='ws'&&String(req.headers.get('Upgrade')||'').toLowerCase()==='websocket')return room(env,unoMatch[2]).fetch(req);
    return new Response('Not found',{status:404});
  }
};

class Room extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.env=env;ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));ctx.blockConcurrencyWhile(async()=>{this.s=(await ctx.storage.get('s'))||null;});}
  async make(code,ownerTgId=0){if(this.s)return false;this.s=G.create(code);try{const settings=await hub(this.env).gameSettings();this.s.rules={...this.s.rules,...settings.defaultRules};this.s.botDifficulty=settings.botDifficulty;}catch(e){console.error('Game defaults unavailable:',e);this.s.botDifficulty='normal';}this.s.ownerTgId=Number(ownerTgId)||0;this.s.exp=Date.now()+DAY;this.s.idleAt=Date.now()+lifecycle.initialRoomTtlMs;this.s.emptyAt=Date.now()+lifecycle.initialRoomTtlMs;await this.save();await this.arm();return true;}
  has(){return !!this.s;}
  save(){return this.ctx.storage.put('s',this.s);}
  online(){const on=new Set();for(const ws of this.ctx.getWebSockets()){const a=ws.deserializeAttachment();if(a?.pid&&ws.readyState===1)on.add(a.pid);}return on;}
  pub(){if(!this.s)return;const on=this.online();for(const ws of this.ctx.getWebSockets()){const a=ws.deserializeAttachment();if(ws.readyState===1)try{if(a?.watch)ws.send(JSON.stringify(G.view(this.s,'__spectator__',on)));else if(a?.pid)ws.send(JSON.stringify(G.view(this.s,a.pid,on)));}catch{}}}
  fail(ws,message){try{ws.send(JSON.stringify({t:'err',m:message}));}catch{}}
  sched(){const s=this.s;s.botAt=0;if(s.phase!=='play'||!this.online().size)return;const current=G.P(s,G.curId(s));if(current&&current.bot)s.botAt=Date.now()+1100+Math.floor(Math.random()*800);}
  async arm(){
    if(!this.s)return;
    const s=this.s,now=Date.now(),times=[s.exp,s.botAt,s.emptyAt,s.idleAt,s.closeAt,matchmakingSetupDeadline(s.matchmaking,s.phase)].filter(x=>Number(x)>0);
    for(const p of s.players||[])if(p.disconnectedAt)times.push(Number(p.disconnectedAt)+lifecycle.disconnectGraceMs);
    for(const ws of this.ctx.getWebSockets()){
      if(ws.readyState!==1)continue;const a=ws.deserializeAttachment();if(!a?.pid)continue;
      let stamp=null;try{stamp=this.ctx.getWebSocketAutoResponseTimestamp?.(ws)||null;}catch{}
      const last=stamp instanceof Date?stamp.getTime():Number(a.connectedAt)||now;
      times.push(last+lifecycle.heartbeatTimeoutMs);
    }
    if(times.length)await this.ctx.storage.setAlarm(Math.max(now+1000,Math.min(...times)));
  }
  async commit(fn){const s=this.s,prev=s.ev;s.ev=null;const err=fn();if(err){s.ev=prev;return err;}if(s.ev)s.evId++;else s.ev=[];s.seq++;const now=Date.now();s.exp=now+DAY;s.idleAt=now+roomIdleWindow(s.phase);this.sched();await this.save();await this.arm();this.pub();return null;}
  async fetch(req){if(!this.s)return new Response('Xona topilmadi',{status:404});const [client,server]=Object.values(new WebSocketPair());this.ctx.acceptWebSocket(server);return new Response(null,{status:101,webSocket:client});}
  async webSocketMessage(ws, raw) {
    let m; try { if (typeof raw !== 'string' || raw.length > 8192) return; m = JSON.parse(raw); } catch { return; }
    const s = this.s; if (!s || !m || typeof m !== 'object') return;
    const attachment = ws.deserializeAttachment(); let pid = attachment?.pid, err = null; const oldPhase = s.phase;
    if (m.t === 'hi') {
      let tgId = 0;
      if (m.init) {
        if (!this.env.BOT_TOKEN) { this.fail(ws, 'Telegram bot sozlanmagan'); return ws.close(4003, 'telegram-not-configured'); }
        const auth = await check(String(m.init), this.env.BOT_TOKEN, 86400);
        if (!auth) { this.fail(ws, 'Telegram ma’lumotini tasdiqlab bo‘lmadi. Ilovani bot ichidan qayta oching.'); return ws.close(4003, 'bad-telegram-init'); }
        const user = tu(auth.u); tgId = Number(auth.u.id); m.tok = 'tg' + tgId; m.name = user.name;
        if (!G.AV.includes(m.av)) m.av = G.AV[tgId % G.AV.length];
        try {
          await hub(this.env).touch(user, auth.sp);
          if (await hub(this.env).isBanned(tgId)) { this.fail(ws, 'Hisobingiz vaqtincha cheklangan.'); return ws.close(4003, 'banned'); }
        } catch (e) { console.error('Hub auth failed', e); }
      }
      if (m.watch) {
        if (s.matchmaking) { this.fail(ws, 'Tasodifiy match adolatli bo‘lishi uchun tomoshabin rejimi o‘chiq.'); return ws.close(4003, 'match-spectator-disabled'); }
        // Spectators receive only the public projection; they never occupy a player slot.
        ws.serializeAttachment({ watch: true, tgId });
        try { ws.send(JSON.stringify(G.view(s, '__spectator__', this.online()))); } catch {}
        return;
      }
      if ((s.tournament || s.challenge) && !tgId) { this.fail(ws, 'Bu maxsus xona uchun Telegram orqali kirish kerak.'); return ws.close(4003, 'telegram-required'); }
      if (s.tournament && !s.tournament.players.includes(tgId)) { this.fail(ws, 'Siz ushbu turnir uchrashuvi ishtirokchisi emassiz.'); return ws.close(4003, 'not-in-tournament'); }
      if (s.challenge) {
        const allowed = tgId === s.challenge.challengerId || (s.challenge.targetId && tgId === s.challenge.targetId);
        if (!allowed) { this.fail(ws, 'Bu challenge shaxsiy taklif orqali ochilgan.'); return ws.close(4003, 'not-in-challenge'); }
      }
      if (s.matchmaking && (!tgId || !s.matchmaking.players.includes(tgId))) { this.fail(ws, 'Bu tasodifiy match boshqa o‘yinchilar uchun yopiq.'); return ws.close(4003, 'not-in-match'); }
      if (!m.init && String(m.tok || '').startsWith('tg')) { this.fail(ws, 'Telegram sessiyasi tasdiqlanmagan'); return ws.close(4003, 'unverified-telegram'); }
      if (typeof m.tok !== 'string' || m.tok.length < 8) { this.fail(ws, 'O‘yinchi sessiyasi yaroqsiz'); return ws.close(4003, 'bad-session'); }
      const tok = m.tok.slice(0, 60); s.emptyAt = 0; let p = s.players.find(x => x.tok === tok);
      if (!p) {
        if (s.phase !== 'lobby') { this.fail(ws, 'O‘yin boshlangan. Yangi o‘yinchi qo‘shila olmaydi.'); return ws.close(4001, 'game-already-started'); }
        if (s.players.length >= G.MAX_PLAYERS) { this.fail(ws, 'Xona to‘la (10 kishi)'); return ws.close(4001, 'full'); }
        if (s.matchmaking && s.players.filter(x => !x.bot).length >= 2) { this.fail(ws, 'Tasodifiy match ishtirokchilari to‘la.'); return ws.close(4001, 'match-full'); }
        let playerName = String(m.name || '').trim().slice(0, 14) || 'Mehmon', base = playerName, n = 2;
        while (s.players.some(x => x.name === playerName)) playerName = base + ' ' + n++;
        p = { id: crypto.randomUUID().slice(0, 8), tok, name: playerName, av: G.AV.includes(m.av) ? m.av : G.AV[0], hand: [], wins: 0, pts: 0, w: false, disconnectedAt: 0 };
        s.players.push(p);
      }
      p.disconnectedAt = 0; p.lastConnectedAt = Date.now();
      if (tgId) { s.participantTgIds = [...new Set([...(s.participantTgIds || []), tgId])]; }
      if (s.ownerTgId && tok === 'tg' + s.ownerTgId) s.host = p.id; else if (!s.host) s.host = p.id;
      for (const other of this.ctx.getWebSockets()) {
        const a = other.deserializeAttachment();
        if (a?.pid === p.id && other !== ws) try { other.close(4000, 'replaced'); } catch {}
      }
      ws.serializeAttachment({ pid: p.id, tgId: tok.startsWith('tg') ? Number(tok.slice(2)) : 0, connectedAt: Date.now() }); pid = p.id;
      err = await this.commit(() => null);
      if (s.matchmaking && s.phase === 'lobby' && s.players.filter(x => !x.bot).length === 2 && this.online().size === 2) {
        await this.commit(() => { G.start(s); return null; });
        await hub(this.env).startMatch(s.matchmaking.id);
      }
      try { const hp = G.P(s, s.host), hid = hp?.tok?.startsWith('tg') ? Number(hp.tok.slice(2)) : 0; await hub(this.env).trackRoom(s.code, 'uno', hid, this.online().size, s.phase); } catch {}
      return;
    }
    if (attachment?.watch) return;
    if (!pid || !G.P(s, pid)) return;
    if (attachment?.tgId) {
      try { if (await hub(this.env).isBanned(attachment.tgId)) { this.fail(ws, 'Hisobingiz vaqtincha cheklangan.'); return ws.close(4003, 'banned'); } } catch {}
    }
    const host = pid === s.host, idle = s.phase !== 'play';
    err = await this.commit(() => {
      switch (m.t) {
        case 'start': if (!s.matchmaking && host && idle && s.players.length > 1 && s.players.every(p=>p.bot||this.online().has(p.id)) && !(s.tournament && s.phase === 'over') && !(s.challenge && s.phase === 'over')) G.start(s); return null;
        case 'rule': if (host && idle && !s.tournament && !s.challenge && !s.matchmaking) for (const k of ['stack', 'chal', 'match']) if (k in m) s.rules[k] = !!m[k]; return null;
        case 'bot': if (host && idle && !s.tournament && !s.challenge && !s.matchmaking) G.addBot(s); return null;
        case 'kick': {
          if (!host || !idle || s.tournament || s.challenge || typeof m.id !== 'string' || m.id === s.host) return null;
          const i = s.players.findIndex(x => x.id === m.id); if (i < 0) return null;
          s.players.splice(i, 1);
          for (const o of this.ctx.getWebSockets()) { const a = o.deserializeAttachment(); if (a?.pid === m.id) try { o.close(4002, 'kicked'); } catch {} }
          return null;
        }
        case 'claim': if (!s.tournament && !s.challenge && s.host !== pid && !this.online().has(s.host)) s.host = pid; return null;
        case 'play': return G.play(s, pid, m.c | 0, m.col, !!m.u);
        case 'draw': return G.draw(s, pid);
        case 'pass': return G.pass(s, pid);
        case 'accept': return G.accept(s, pid);
        case 'challenge': return G.challenge(s, pid);
        case 'uno': return G.callUno(s, pid);
        case 'catch': return G.catchUno(s, pid);
        case 'skip': { const cur = G.P(s, G.curId(s)); if (host && s.phase === 'play' && cur && !cur.bot && !this.online().has(cur.id)) G.skip(s); return null; }
        case 'emo': s.ev = [{ k: 'emo', p: pid, e: Math.min(5, Math.max(0, m.e | 0)) }]; return null;
        default: return null;
      }
    });
    if (err) this.fail(ws, err);
    if (!err) { try { const hp = G.P(s, s.host), hid = hp?.tok?.startsWith('tg') ? Number(hp.tok.slice(2)) : 0; await hub(this.env).trackRoom(s.code, 'uno', hid, this.online().size, s.phase); } catch {} }
    if (!err && oldPhase !== 'over' && s.phase === 'over') await this.settleIfFinished(oldPhase);
  }
  async settleIfFinished(oldPhase='play'){
    const s=this.s;if(!s||oldPhase==='over'||s.phase!=='over'||s.settledSeq===s.seq)return;
    s.settledSeq=s.seq;await this.save();
    const ids=[...new Set((s.participantTgIds||s.players.map(p=>p.tok).filter(t=>typeof t==='string'&&t.startsWith('tg')).map(t=>Number(t.slice(2)))).map(Number).filter(Number.isSafeInteger))];
    const winner=s.winner?G.P(s,s.winner):null,wid=winner?.tok?.startsWith('tg')?Number(winner.tok.slice(2)):null;
    if(ids.length){
      try{
        const matchKey=`${s.code}:${s.seq}`,gameResult=await hub(this.env).game(ids,wid,matchKey,!!s.matchmaking);
        for(const [userId,keys] of Object.entries(gameResult.unlocked||{}))for(const key of keys){
          const meta={first_game:'Birinchi o‘yin',first_win:'Birinchi g‘alaba',wins_5:'G‘alaba sari',games_10:'Faol o‘yinchi',social_5:'Davraning yuragi'}[key];
          if(meta&&await hub(this.env).notificationsEnabled(Number(userId)))api(this.env,'sendMessage',{chat_id:Number(userId),text:`🏅 Yangi yutuq ochildi: ${meta}!`}).catch(()=>{});
        }
        if(s.challenge?.token&&wid)await hub(this.env).finishChallenge(s.challenge.token,wid);
        if(s.tournament?.matchId&&wid){
          const progression=await hub(this.env).tournamentResult(s.tournament.matchId,wid);
          if(progression?.nextMatches?.length){const h=hub(this.env),matches=await makeTournamentRooms(this.env,h,progression.nextMatches,s.tournament.id);const t=await h.tournamentDetail(s.tournament.id);await notifyTournamentPlayers(this.env,h,matches,t?.title||'Davra');}
          else if(progression?.champion&&await hub(this.env).notificationsEnabled(progression.champion)){const t=await hub(this.env).tournamentDetail(s.tournament.id);api(this.env,'sendMessage',{chat_id:progression.champion,text:`👑 Tabriklaymiz! ${t?.title||'Davra'} turniri chempioni bo‘ldingiz!`}).catch(()=>{});}
        }
        if(s.matchmaking){await hub(this.env).finishMatch(s.matchmaking.id,wid);s.closeAt=Date.now()+60_000;await this.save();await this.arm();}
      }catch(e){console.error('Hub match settlement failed:',e);s.settledSeq=0;await this.save();}
    } else if(s.matchmaking){await hub(this.env).finishMatch(s.matchmaking.id,wid);s.closeAt=Date.now()+60_000;await this.save();await this.arm();}
  }
  async markDisconnected(pid, sourceWs=null){
    if(!this.s||!pid)return;
    const sockets=[...this.ctx.getWebSockets()].filter(ws=>ws!==sourceWs&&ws.readyState===1);
    const hasSamePlayer=sockets.some(ws=>ws.deserializeAttachment()?.pid===pid);
    if(hasSamePlayer)return; // another live tab still owns this player session
    const p=G.P(this.s,pid);if(!p||p.bot)return;
    if(!p.disconnectedAt)p.disconnectedAt=Date.now();
    const hasAnyPlayer=sockets.some(ws=>!!ws.deserializeAttachment()?.pid);
    this.s.emptyAt=hasAnyPlayer?0:Date.now()+lifecycle.emptyRoomGraceMs;
    await this.save();await this.arm();this.pub();await this.markRoomActivity();
  }
  async forceCloseRoom(reason='room-closed'){
    if(!this.s)return false;const code=this.s.code;
    if(this.s.matchmaking)try{await hub(this.env).abortMatch(this.s.matchmaking.id);}catch{}
    try{await hub(this.env).closeRoom(code);}catch{}
    for(const ws of this.ctx.getWebSockets())try{ws.send(JSON.stringify({t:'err',m:'Xona yopildi.'}));ws.close(4003,reason);}catch{}
    await this.ctx.storage.deleteAll();this.s=null;return true;
  }
  async markRoomActivity(){if(!this.s)return;try{const online=this.online();const hp=G.P(this.s,this.s.host),hid=hp?.tok?.startsWith('tg')?Number(hp.tok.slice(2)):0;await hub(this.env).trackRoom(this.s.code,'uno',hid,online.size,this.s.phase);}catch(e){console.error('Room activity update failed',e);}}
  async scheduleEmptyClose(){if(!this.s||this.online().size)return;this.s.emptyAt=Date.now()+lifecycle.emptyRoomGraceMs;await this.save();await this.arm();await this.markRoomActivity();}
  async closeEmptyRoom(){if(!this.s||this.online().size)return false;return this.forceCloseRoom('room-empty');}
  async webSocketClose(ws){const a=ws?.deserializeAttachment?.();if(a?.pid)await this.markDisconnected(a.pid,ws);else if(!this.online().size)await this.scheduleEmptyClose();}
  async webSocketError(ws){const a=ws?.deserializeAttachment?.();if(a?.pid)await this.markDisconnected(a.pid,ws);else if(!this.online().size)await this.scheduleEmptyClose();}
  async configureChallenge(token,challengerId,targetId=0){if(!this.s)return false;this.s.challenge={token:String(token),challengerId:Number(challengerId),targetId:Number(targetId)||0};this.s.rules.match=false;await this.save();return true;}
  async configureTournament(tournamentId,matchId,p1,p2){if(!this.s)return false;this.s.tournament={id:String(tournamentId),matchId:String(matchId),players:[Number(p1),Number(p2)]};this.s.rules.match=false;await this.save();return true;}
  async configureMatchmaking(matchId,p1,p2){if(!this.s||this.s.phase!=='lobby')return false;this.s.matchmaking={id:String(matchId),players:[Number(p1),Number(p2)],expires:Date.now()+lifecycle.matchmakingRoomTtlMs};this.s.rules.match=false;this.s.rules.stack=false;this.s.rules.chal=true;await this.save();await this.arm();return true;}
  async adminClose(){if(!this.s)return false;for(const ws of this.ctx.getWebSockets()){try{ws.send(JSON.stringify({t:'err',m:'Admin tomonidan xona yopildi'}));ws.close(4003,'admin-closed');}catch{}}await this.ctx.storage.deleteAll();this.s=null;return true;}
  async alarm(){
    const s=this.s;if(!s)return;const now=Date.now();
    // Backfill lifecycle deadlines for rooms created by older deployments.
    if(!Number(s.idleAt))s.idleAt=now+roomIdleWindow(s.phase);
    if(!Number(s.emptyAt)&&!this.online().size)s.emptyAt=now+lifecycle.emptyRoomGraceMs;
    // Detect dead transports even when the browser never completed a clean close handshake.
    for(const ws of this.ctx.getWebSockets()){
      const a=ws.deserializeAttachment();if(!a?.pid||ws.readyState!==1)continue;
      let stamp=null;try{stamp=this.ctx.getWebSocketAutoResponseTimestamp?.(ws)||null;}catch{}
      const last=stamp instanceof Date?stamp.getTime():Number(a.connectedAt)||now;
      if(heartbeatExpired(last,now,lifecycle.heartbeatTimeoutMs)){
        try{ws.close(4004,'heartbeat-timeout');}catch{}
        await this.markDisconnected(a.pid,ws);
      }
    }
    const online=this.online();
    for(const p of [...s.players])if(!p.bot&&p.disconnectedAt&&now>=Number(p.disconnectedAt)+lifecycle.disconnectGraceMs&&!online.has(p.id)){
      const oldPhase=s.phase;const result=G.removePlayer(s,p.id);
      if(result.removed){
        if(s.matchmaking&&s.phase==='lobby'){
          await hub(this.env).cancelMatch(s.matchmaking.id);
          await this.forceCloseRoom('match-player-timeout');return;
        }
        s.seq++;this.sched();await this.save();await this.arm();this.pub();
        if(oldPhase!=='over'&&s.phase==='over')await this.settleIfFinished(oldPhase);
        await this.markRoomActivity();
      }
    }
    if(s.emptyAt&&now>=s.emptyAt){if(!this.online().size){await this.closeEmptyRoom();return;}s.emptyAt=0;}
    if(s.idleAt&&now>=s.idleAt){await this.forceCloseRoom('room-idle-timeout');return;}
    if(s.matchmaking&&s.phase==='lobby'&&s.matchmaking.expires&&now>=s.matchmaking.expires){await this.forceCloseRoom('matchmaking-timeout');return;}
    if(s.closeAt&&now>=s.closeAt){await this.forceCloseRoom('match-complete');return;}
    if(s.botAt&&now>=s.botAt){s.botAt=0;const current=s.phase==='play'&&this.online().size?G.P(s,G.curId(s)):null;if(current&&current.bot){await this.commit(()=>G.botAct(s,current.id,s.botDifficulty||'normal')?null:'bot');return;}}
    if(now>=s.exp){if(this.online().size)s.exp=now+DAY/2;else{await this.closeEmptyRoom();return;}}
    await this.save();await this.arm();
  }
}
export class RoomSQLite extends Room {}
