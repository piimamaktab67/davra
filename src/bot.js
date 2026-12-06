const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export const api = (env, m, b) => fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${m}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
export async function onUpdate(u, env, origin, newRoom) {
  const hub = env.HUB.get(env.HUB.idFromName('main')), link = p => `https://t.me/${env.BOT_USERNAME}?startapp=${p}`, mc = u.my_chat_member;
  if (mc) {
    const c = mc.chat, on = ['member', 'administrator'].includes(mc.new_chat_member.status);
    if (c.type !== 'private') { await hub.chat(c, on); if (on) await api(env, 'sendMessage', { chat_id: c.id, text: "Salom! Men Davra — do'stlar bilan karta o'yinlari boti 🎴\nYangi xona ochish uchun /uno yozing.", reply_markup: { inline_keyboard: [[{ text: "🎴 O'ynash", url: link('g' + Math.abs(c.id)) }]] } }); }
    return;
  }
  const m = u.message; if (!m || !m.text || !m.from) return;
  const [c0, arg = ''] = m.text.trim().split(/\s+/), cmd = c0.split('@')[0].toLowerCase(), f = m.from, name = [f.first_name, f.last_name].filter(Boolean).join(' ').slice(0, 14);
  if (cmd === '/start') {
    await hub.touch({ id: f.id, name, username: f.username, lang: f.language_code }, arg.startsWith('ref_') ? arg : '');
    return api(env, 'sendMessage', { chat_id: m.chat.id, text: `Salom, ${esc(f.first_name)}! 🎴\nDavra — do'stlar bilan karta o'yinlari. Tugmani bosing, xona oching va havolani do'stlaringizga yuboring.\nGuruhda /uno yozsangiz, hamma bir bosishda qo'shiladi.`, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: "🎴 O'ynash", web_app: { url: origin } }]] } });
  }
  if (cmd === '/uno' || cmd === '/play') {
    await hub.touch({ id: f.id, name, username: f.username, lang: f.language_code });
    const code = await newRoom(env); if (!code) return;
    return api(env, 'sendMessage', { chat_id: m.chat.id, text: `🎴 <b>${esc(f.first_name)}</b> Davra xonasini ochdi!\nKod: <b>${code}</b>\nQo'shilish uchun tugmani bosing 👇`, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: "🎴 Qo'shilish", url: link(`r_${code}_${f.id}`) }]] } });
  }
  if (cmd === '/stat' && (env.ADMIN_IDS || '').split(',').map(x => x.trim()).includes(String(f.id))) {
    const s = await hub.stats();
    return api(env, 'sendMessage', { chat_id: m.chat.id, text: `📊 Statistika\nFoydalanuvchilar: ${s.total}\nYangi (24 soat / 7 kun): ${s.new1} / ${s.new7}\nFaol (24 soat / 7 kun): ${s.act1} / ${s.act7}\nTaklif orqali kelgan: ${s.invited}\nO'ynalgan o'yinlar: ${s.games}\nGuruhlar: ${s.chats}\nEng yaxshi taklif qiluvchilar:\n` + (s.top.map((t, i) => `${i + 1}. ${esc(t.name)} — ${t.n}`).join('\n') || '—'), parse_mode: 'HTML' });
  }
  if (cmd === '/help') return api(env, 'sendMessage', { chat_id: m.chat.id, text: "/uno — yangi xona ochish\n/start — boshlash" });
}
