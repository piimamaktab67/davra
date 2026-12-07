const esc=s=>String(s).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));
export const api=(env,method,body)=>fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(async r=>{const data=await r.json();if(!data.ok)console.error('Telegram API',method,data.description);return data;});
const isAdmin=(env,id)=>(env.ADMIN_IDS||'').split(',').map(x=>x.trim()).includes(String(id));
const userOf=f=>({id:f.id,name:[f.first_name,f.last_name].filter(Boolean).join(' ').slice(0,16)||'Mehmon',username:f.username,lang:f.language_code});
const appLink=(env,param='home')=>`https://t.me/${env.BOT_USERNAME}?startapp=${encodeURIComponent(param)}`;
const send=(env,chat,text,extra={})=>api(env,'sendMessage',{chat_id:chat,text,disable_web_page_preview:true,...extra});
const delay=ms=>new Promise(r=>setTimeout(r,ms));

async function showProfile(env,chat,user,hub){
  await hub.touch(user);const p=await hub.me(user.id);
  const challenge=p.challenge||{progress:0,target:5};
  const body=`👤 <b>${esc(p.name||user.name)}</b>\n\n🎴 UNO o‘yinlari: <b>${p.games||0}</b>\n🏆 G‘alabalar: ${p.wins||0}\n✨ Daraja: <b>${p.level||1}</b> · ${p.xp||0} XP\n🏅 Liga: <b>${esc(p.league||'Bronze')}</b> · ${p.rating||1000} reyting\n🤝 Faol takliflar: ${p.refs||0}\n\n📅 Haftalik faollik: <b>${p.weeklyGames||0}</b> ta o‘yin\n🎯 Challenge: ${challenge.progress}/${challenge.target} — ${challenge.done?'bajarildi ✓':'yana o‘ynang!'}`;
  return send(env,chat,body,{parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:'👤 Profilni ochish',url:appLink(env,`p_${p.publicCode}`)}],[{text:'🏆 Haftalik reyting',callback_data:'leaderboard'}]]}});
}
async function showLeaderboard(env,chat,hub,period='week'){
  const rows=await hub.leaderboard(period,'uno',10);
  const label=period==='all'?'Umumiy':period==='season'?'Mavsumiy':'Haftalik';
  const body=rows.length?rows.map((r,i)=>`${['🥇','🥈','🥉'][i]||`${i+1}.`} <b>${esc(r.name||'O‘yinchi')}</b> — ${period==='season'?`${r.rating} reyting · ${r.wins} g‘alaba`:`${r.wins} g‘alaba / ${r.games} o‘yin`}`).join('\n'):'Hali reyting uchun natijalar yo‘q. Birinchi bo‘lib o‘ynang!';
  return send(env,chat,`🏆 <b>${label} UNO reytingi</b>\n\n${body}\n\nDavra'da o‘ynang va reytingda yuqoriga ko‘tariling!`,{parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:'📅 Haftalik',callback_data:'leaderboard'},{text:'♾ Umumiy',callback_data:'lb_all'},{text:'🏅 Mavsum',callback_data:'lb_season'}]]}});
}
async function callback(update,env,origin,newRoom,hub){
  const cb=update.callback_query;if(!cb)return false;
  await api(env,'answerCallbackQuery',{callback_query_id:cb.id});
  const chat=cb.message?.chat?.id,action=String(cb.data||'');if(!chat)return true;
  await hub.touch(userOf(cb.from));
  if(action==='game_uno'){
    if(await hub.isBanned(cb.from.id))return send(env,chat,'Hisobingiz vaqtincha cheklangan.');
    const maintenance=await hub.maintenance();if(maintenance.enabled)return send(env,chat,`🛠 Davra vaqtincha texnik tanaffusda.\n${esc(maintenance.message)}`);
    const code=await newRoom(env,cb.from.id);
    if(code){const profile=await hub.me(cb.from.id);await send(env,chat,`🎴 UNO xona yaratildi!\n\n🔑 Kod: <code>${code}</code>\nDo‘stlaringizga taklif havolasini yuboring.`,{parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:'Xonaga qo‘shilish',url:appLink(env,`r_${code}_${profile.publicCode}`)}]]}});}
    else await send(env,chat,'Xona yaratilmadi. Birozdan keyin qayta urinib ko‘ring.');
  }else if(action==='profile')await showProfile(env,chat,userOf(cb.from),hub);
  else if(action==='leaderboard')await showLeaderboard(env,chat,hub,'week');
  else if(action==='lb_all')await showLeaderboard(env,chat,hub,'all');
  else if(action==='lb_season')await showLeaderboard(env,chat,hub,'season');
  else if(action==='help')await send(env,chat,'Davra yordam 🎮\n/start — bosh menyu\n/games — UNO haqida\n/uno — UNO xonasi\n/profile — profil\n/leaderboard — reyting\n/help — yordam');
  else if(action==='admin_maintenance'&&isAdmin(env,cb.from.id)){
    const current=await hub.maintenance(),enabled=!current.enabled;await hub.setSetting('maintenance',enabled?'1':'0',cb.from.id);await send(env,chat,enabled?'🛠 Texnik tanaffus yoqildi. Yangi xonalar yaratilmaydi.':'✅ Texnik tanaffus o‘chirildi. Davra yana faol.');
  }else if(action==='admin_stats'&&isAdmin(env,cb.from.id)){
    const s=await hub.stats();await send(env,chat,`📊 <b>Davra</b>\nFoydalanuvchilar: ${s.total}\nFaol xonalar: ${s.rooms}\nJami o‘yinlar: ${s.games}\nUNO: ${s.uno}`,{parse_mode:'HTML'});
  }
  return true;
}

async function inlineQuery(update, env, origin) {
  const q = update.inline_query; if (!q) return;
  const link = param => appLink(env, param);
  const h=env.HUB.get(env.HUB.idFromName('main'));
  const sender=userOf(q.from);await h.touch(sender);const profile=await h.me(sender.id);const profileLink=profile.publicCode?`p_${profile.publicCode}`:'home';
  const results = [
    { type: 'article', id: 'uno-room', title: '🎴 UNO xona ochish', description: 'Do‘stlaringizga ulashish uchun yangi xona yarating', input_message_content: { message_text: '🎴 Davra’da yangi UNO davrasini boshlaymiz!\n\n👇 Havolani oching va o‘yinga qo‘shiling.' }, reply_markup: { inline_keyboard: [[{ text: 'Xona yaratish', url: link('create') }]] } },
    { type: 'article', id: 'challenge', title: '⚔️ UNO challenge yaratish', description: 'Davra’da duel yarating va do‘stingizni taklif qiling', input_message_content: { message_text: '⚔️ Davra’da UNO duelini boshlaylik! Challenge yarating va do‘stingizni bellashuvga chaqiring.' }, reply_markup: { inline_keyboard: [[{ text: 'Challenge yaratish', url: link('challenge') }]] } },
    { type: 'article', id: 'profile', title: '🏆 Davra profilim', description: 'Profil, daraja va yutuqlarni ko‘rish', input_message_content: { message_text: `🏆 ${esc(sender.name)}ning Davra profili. Darajam va natijalarimni ko‘ring!` }, reply_markup: { inline_keyboard: [[{ text: 'Profilni ko‘rish', url: link(profileLink) }]] } },
  ];
  await api(env, 'answerInlineQuery', { inline_query_id: q.id, results, cache_time: 10, is_personal: true });
}

export async function onUpdate(update,env,origin,newRoom){
  const hub=env.HUB.get(env.HUB.idFromName('main'));
  if(update.pre_checkout_query){
    const q=update.pre_checkout_query;
    try{
      const checked=await hub.validateStarOrder(Number(q.from?.id),q.invoice_payload,q.currency,q.total_amount);
      await api(env,'answerPreCheckoutQuery',{pre_checkout_query_id:q.id,ok:!!checked.ok,...(!checked.ok?{error_message:String(checked.error||'Buyurtma tekshirilmadi.').slice(0,200)}:{})});
    }catch(e){console.error('Stars pre-checkout validation failed:',e);await api(env,'answerPreCheckoutQuery',{pre_checkout_query_id:q.id,ok:false,error_message:'To‘lovni tekshirishda xatolik. Qayta urinib ko‘ring.'}).catch(()=>{});}
    return;
  }
  if(update.inline_query){await inlineQuery(update,env,origin);return;}
  const member=update.my_chat_member;
  if(member){const c=member.chat,enabled=['member','administrator'].includes(member.new_chat_member.status);if(c.type!=='private'){await hub.chat(c,enabled);if(enabled)await send(env,c.id,'Salom! Men Davra — do‘stlar bilan onlayn UNO o‘yinlari maydoni. 🎮\n\n🎴 UNO: /uno\n🏆 Reyting: /leaderboard',{reply_markup:{inline_keyboard:[[{text:'🎮 Davrani ochish',url:appLink(env,'home')}]]}});}return;}
  if(update.callback_query){await callback(update,env,origin,newRoom,hub);return;}
  const msg=update.message;if(!msg||!msg.from)return;
  const f=msg.from,who=userOf(f),chat=msg.chat;
  if(msg.successful_payment){
    const payment=msg.successful_payment;
    try{
      const result=await hub.completeStarOrder(Number(f.id),payment.invoice_payload,payment.currency,payment.total_amount,payment.telegram_payment_charge_id);
      if(result.ok){await send(env,chat.id,`✅ <b>Xarid muvaffaqiyatli!</b>\n\n${esc(result.item?.title||'Kosmetik bezak')} profilingizga qo‘shildi.\nTo‘lov: ${Number(payment.total_amount)} ⭐`,{parse_mode:'HTML'});}
      else {console.error('Successful Stars payment could not be fulfilled',result);await send(env,chat.id,'To‘lov Telegram tomonidan tasdiqlandi, ammo buyurtma avtomatik yakunlanmadi. /paysupport orqali yordam so‘rang.');}
    }catch(e){console.error('Stars payment fulfillment failed; allowing Telegram webhook retry:',e);await send(env,chat.id,'To‘lov qaydi tekshirilmoqda. Telegram tasdig‘i qayta ishlanmoqda; zarur bo‘lsa /paysupport orqali yordam so‘rang.').catch(()=>{});throw e;}
    return;
  }
  const raw=String(msg.text||'').trim();if(!raw)return;
  const [first,...rest]=raw.split(/\s+/),cmd=first.split('@')[0].toLowerCase(),arg=rest.join(' '),privateChat=chat.type==='private';
  const menu=()=>({inline_keyboard:[[{text:'🎮 Davrani ochish',...(privateChat?{web_app:{url:origin}}:{url:appLink(env,'home')})}],[{text:'🎴 UNO xona',callback_data:'game_uno'},{text:'⚡ Random raqib',url:appLink(env,'random')}],[{text:'👤 Profilim',callback_data:'profile'},{text:'🏆 Reyting',callback_data:'leaderboard'}],[{text:'🛍 Do‘kon',url:appLink(env,'shop')},{text:'❔ Yordam',callback_data:'help'}],[{text:'↗ Do‘stlar chatida Davra',switch_inline_query:''}]]});
  if(cmd==='/start'){
    await hub.touch(who,rest[0]||'');if(await hub.isBanned(f.id))return send(env,chat.id,'Hisobingiz vaqtincha cheklangan. Qo‘llab-quvvatlash bilan bog‘laning.');
    const body=`Salom, <b>${esc(f.first_name||'do‘stim')}</b>! 👋\n\nDavra — do‘stlaring bilan uchrashib, onlayn UNO o‘ynaydigan platforma.\n\n🎴 <b>UNO</b> — tezkor karta jangi.\n\nXona yarat, havolani ulash va davrani boshlang!`;
    return send(env,chat.id,body,{parse_mode:'HTML',reply_markup:menu()});
  }
  if(cmd==='/uno'||cmd==='/play'){
    await hub.touch(who);if(await hub.isBanned(f.id))return send(env,chat.id,'Hisobingiz vaqtincha cheklangan.');const maintenance=await hub.maintenance();if(maintenance.enabled)return send(env,chat.id,`🛠 Davra vaqtincha texnik tanaffusda.\n${esc(maintenance.message)}`);
    const code=await newRoom(env,f.id);if(!code)return send(env,chat.id,'Hozir xona ochilmadi. Qayta urinib ko‘ring.');
    const profile=await hub.me(f.id);
    return send(env,chat.id,`🎴 <b>${esc(f.first_name||'O‘yinchi')}</b> UNO xonasini ochdi!\n\n🔑 Kod: <code>${code}</code>\nDo‘stlaringni qo‘shish uchun tugmani bosing.`,{parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:'🎴 Xonaga qo‘shilish',url:appLink(env,`r_${code}_${profile.publicCode}`)}],[{text:'🎮 Davra katalogi',...(privateChat?{web_app:{url:origin}}:{url:appLink(env,'home')})}]]}});
  }
  if(cmd==='/shop')return send(env,chat.id,'🛍 <b>Davra do‘koni</b>\n\nStol, karta va profil ramkalarini ko‘rish uchun Mini App do‘konini oching. Xaridlar Telegram Stars orqali amalga oshiriladi.',{parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:'🛍 Do‘konni ochish',...(privateChat?{web_app:{url:origin+'/?tab=shop'}}:{url:appLink(env,'shop')})}]]}});
  if(cmd==='/random')return send(env,chat.id,'⚡ <b>Tasodifiy raqib qidirish</b>\n\nDavra reytingingizga yaqin o‘yinchini topishga harakat qiladi. Qidiruv 3 daqiqagacha davom etadi; istalgan vaqtda bekor qilishingiz mumkin.',{parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:'⚡ Raqib qidirish',url:appLink(env,'random')}]]}});
  if(cmd==='/terms')return send(env,chat.id,'Davra raqamli mahsulotlari va xarid shartlari:',{reply_markup:{inline_keyboard:[[{text:'📄 Xarid shartlari',url:origin+'/terms.html'}]]}});
  if(cmd==='/paysupport'){
    if(!arg){return send(env,chat.id,'⭐ <b>Stars xaridi bo‘yicha yordam</b>\n\nMuammoingizni qisqacha yozing: /paysupport To‘lovdan keyin bezak ko‘rinmadi.\nXarid bo‘yicha yordam so‘rovingiz administratorlarga yuboriladi.',{parse_mode:'HTML'});}
    const ticket=`⭐ DAVRA TO‘LOV YORDAMI\nFoydalanuvchi: ${f.id} ${f.username?'@'+f.username:''}\nIsm: ${f.first_name||''}\nXabar: ${arg.slice(0,700)}`;
    const admins=(env.ADMIN_IDS||'').split(',').map(x=>x.trim()).filter(Boolean);
    if(!admins.length)return send(env,chat.id,'Yordam kanali hozir sozlanmagan. Keyinroq qayta urinib ko‘ring.');
    const sent=await Promise.all(admins.map(id=>send(env,id,ticket).catch(()=>({ok:false}))));
    return send(env,chat.id,sent.some(x=>x?.ok)?'✅ Yordam so‘rovingiz yuborildi.':'So‘rovni yuborib bo‘lmadi. Keyinroq urinib ko‘ring.');
  }
  if(cmd==='/games'){await hub.touch(who);return send(env,chat.id,'Davra o‘yini 🎮\n\n🎴 UNO — rang va karta strategiyasi.\n\nXonani oching va do‘stlaringizni taklif qiling.',{reply_markup:{inline_keyboard:[[{text:'🎴 UNO boshlash',callback_data:'game_uno'}],[{text:'🎮 Ilovani ochish',...(privateChat?{web_app:{url:origin}}:{url:appLink(env,'home')})}]]}});}
  if(cmd==='/profile')return showProfile(env,chat.id,who,hub);
  if(cmd==='/leaderboard')return showLeaderboard(env,chat.id,hub,'week');
  if(cmd==='/tournaments')return send(env,chat.id,'🏆 Davra turnirlari Mini App ichida. Turnirlar bo‘limini ochib, ro‘yxatdan o‘ting.',{reply_markup:{inline_keyboard:[[{text:'🏆 Turnirlarni ko‘rish',url:appLink(env,'tournaments')}]]}});
  if(cmd==='/club')return send(env,chat.id,'🛡 Davra klubini Mini App ichida yarating yoki klub kodi bilan qo‘shiling.',{reply_markup:{inline_keyboard:[[{text:'Klublarni ochish',url:appLink(env,'clubs')}]]}});
  if(cmd==='/challenge')return send(env,chat.id,'⚔️ Do‘stingiz bilan UNO duelini boshlang.',{reply_markup:{inline_keyboard:[[{text:'Challenge yaratish',url:appLink(env,'challenge')}]]}});
  if(cmd==='/events')return send(env,chat.id,'📅 Davra tadbirlari va maxsus vazifalarni Mini App ichidagi Turnir bo‘limidan ko‘ring.',{reply_markup:{inline_keyboard:[[{text:'Tadbirlarni ko‘rish',url:appLink(env,'tournaments')}]]}});
  if(cmd==='/help')return send(env,chat.id,'Davra yordam 🎮\n/start — bosh menyu\n/games — o‘yin katalogi\n/uno — UNO xonasi ochish\n/random — tasodifiy raqib\n/profile — profilingiz\n/leaderboard — reyting\n/challenge — duel yaratish\n/tournaments — turnirlar\n/club — klublar\n/events — tadbirlar\n/shop — do‘kon\n/terms — xarid shartlari\n/paysupport — to‘lov yordami\n/help — yordam\n\nGuruhga botni qo‘shib, /uno yozing.');
  if(cmd==='/admin'){
    if(!isAdmin(env,f.id))return send(env,chat.id,'⛔ Bu bo‘lim administratorlar uchun.');if(!privateChat)return send(env,chat.id,'Admin panelni bot bilan shaxsiy chatda oching.');
    return send(env,chat.id,'🛡 <b>Davra Admin Panel</b>\n\nFoydalanuvchilar, xonalar, e’lonlar va platforma holatini boshqaring.',{parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:'🛡 Admin panelni ochish',web_app:{url:origin+'/admin.html'}}],[{text:'📊 Tezkor statistika',callback_data:'admin_stats'},{text:'🛠 Tanaffusni almashtirish',callback_data:'admin_maintenance'}]]}});
  }
  if(cmd==='/stats'||cmd==='/stat'){
    if(!isAdmin(env,f.id))return send(env,chat.id,'⛔ Ruxsat yo‘q.');const s=await hub.stats();return send(env,chat.id,`📊 <b>Davra statistikasi</b>\n\n👥 Foydalanuvchilar: ${s.total}\n🆕 Yangi (24 soat / 7 kun): ${s.new1} / ${s.new7}\n🟢 Faol (24 soat / 7 kun): ${s.act1} / ${s.act7}\n🎮 O‘yin ishtiroklari: ${s.games}\n🎴 UNO: ${s.uno}\n👥 Guruhlar: ${s.chats}\n🏠 Faol xonalar: ${s.rooms}\n🚫 Cheklanganlar: ${s.banned}`,{parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:'Batafsil admin panel',url:appLink(env,'admin')}]]}});
  }
  if(cmd==='/maintenance'){
    if(!isAdmin(env,f.id))return send(env,chat.id,'⛔ Ruxsat yo‘q.');
    const current=await hub.maintenance();
    if(!arg){return send(env,chat.id,`Texnik tanaffus: ${current.enabled?'YOQILGAN':'o‘chiq'}\nBoshqarish: /maintenance on yoki /maintenance off [xabar]`);}
    const [mode,...message]=arg.split(/\s+/);if(!['on','off'].includes(mode.toLowerCase()))return send(env,chat.id,'Foydalanish: /maintenance on yoki /maintenance off [xabar]');
    const enabled=mode.toLowerCase()==='on';await hub.setSetting('maintenance',enabled?'1':'0',f.id);if(message.length)await hub.setSetting('maintenance_message',message.join(' ').slice(0,240),f.id);
    return send(env,chat.id,enabled?'🛠 Texnik tanaffus yoqildi.':'✅ Texnik tanaffus o‘chirildi.');
  }
  if(cmd==='/ban'||cmd==='/unban'){
    if(!isAdmin(env,f.id))return send(env,chat.id,'⛔ Ruxsat yo‘q.');const id=Number(arg);if(!Number.isSafeInteger(id)||id<=0||id===f.id||isAdmin(env,id))return send(env,chat.id,`Foydalanish: ${cmd} TELEGRAM_ID`);const banned=cmd==='/ban';await hub.setBan(id,banned,f.id);return send(env,chat.id,`${banned?'🚫 Foydalanuvchi cheklab qo‘yildi':'✅ Cheklov olib tashlandi'}: <code>${id}</code>`,{parse_mode:'HTML'});
  }
  if(cmd==='/announce'){
    if(!isAdmin(env,f.id))return send(env,chat.id,'⛔ Ruxsat yo‘q.');if(!arg||arg.length>900)return send(env,chat.id,'Foydalanish: /announce xabar matni (900 belgigacha).');
    const ids=await hub.broadcastTargets(300),bid=crypto.randomUUID();await hub.createBroadcast(bid,arg,ids.length,f.id);let sent=0,failed=0;
    for(let i=0;i<ids.length;i+=15){const batch=await Promise.all(ids.slice(i,i+15).map(id=>api(env,'sendMessage',{chat_id:id,text:arg,disable_web_page_preview:true}).catch(()=>({ok:false}))));sent+=batch.filter(x=>x.ok).length;failed+=batch.length-batch.filter(x=>x.ok).length;await hub.updateBroadcast(bid,sent,failed,i+15>=ids.length?'done':'sending');if(i+15<ids.length)await delay(800);}
    return send(env,chat.id,`📣 E’lon yakunlandi.\n✅ Yetkazildi: ${sent}\n⚠️ Yetkazilmadi: ${failed}\nJami: ${ids.length}`);
  }
}
