import { DurableObject } from 'cloudflare:workers';
import * as G from './game.js';
import { check, tu } from './tg.js';
import { onUpdate, api } from './bot.js';
export { Hub } from './hub.js';
const L = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const gen = () => { const a = new Uint8Array(4); crypto.getRandomValues(a); return [...a].map(x => L[x % L.length]).join(''); };
const room = (env, code) => env.ROOM.get(env.ROOM.idFromName(code));
const hub = env => env.HUB.get(env.HUB.idFromName('main'));
const newRoom = async env => { for (let i = 0; i < 8; i++) { const c = gen(); if (await room(env, c).make(c)) return c; } };
export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url), m = u.pathname.match(/^\/api\/(ws|has)\/([A-Z]{4})$/);
    if (u.pathname === '/api/new') { const code = await newRoom(env); return code ? Response.json({ code }) : new Response('busy', { status: 503 }); }
    if (u.pathname === '/api/cfg') return Response.json({ bot: env.BOT_USERNAME || '' });
    if (u.pathname === '/api/me' && req.method === 'POST') { const t = await check(await req.text(), env.BOT_TOKEN || ''); if (!t) return Response.json({ refs: 0 }); await hub(env).touch(tu(t.u), t.sp); return Response.json(await hub(env).me(t.u.id)); }
    if (u.pathname === '/api/tg' && req.method === 'POST') { if (!env.WEBHOOK_SECRET || req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return new Response('no', { status: 403 }); const up = await req.json(); ctx.waitUntil(onUpdate(up, env, u.origin, newRoom).catch(() => {})); return new Response('ok'); }
    if (env.WEBHOOK_SECRET && u.searchParams.get('key') === env.WEBHOOK_SECRET) {
      if (u.pathname === '/api/stats') return Response.json(await hub(env).stats());
      if (u.pathname === '/api/setup') return Response.json({ webhook: await api(env, 'setWebhook', { url: u.origin + '/api/tg', secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message', 'my_chat_member'] }), commands: await api(env, 'setMyCommands', { commands: [{ command: 'uno', description: 'Yangi xona ochish' }, { command: 'start', description: 'Boshlash' }, { command: 'help', description: 'Yordam' }] }) });
    }
    if (m && m[1] === 'has') return Response.json({ ok: await room(env, m[2]).has() });
    if (m && m[1] === 'ws' && req.headers.get('Upgrade') === 'websocket') return room(env, m[2]).fetch(req);
    return new Response('Not found', { status: 404 });
  }
};
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.s = (await ctx.storage.get('s')) || null; });
  }
  async make(code) { if (this.s) return false; this.s = G.create(code); await this.save(); await this.ctx.storage.setAlarm(Date.now() + 864e5); return true; }
  has() { return !!this.s; }
  save() { return this.ctx.storage.put('s', this.s); }
  online() { return new Set(this.ctx.getWebSockets().filter(w => w.readyState === 1).map(w => (w.deserializeAttachment() || {}).pid)); }
  pub() { const on = this.online(); for (const w of this.ctx.getWebSockets()) { const a = w.deserializeAttachment(); if (a && w.readyState === 1) try { w.send(JSON.stringify(G.view(this.s, a.pid, on))); } catch {} } }
  async fetch(req) {
    if (!this.s) return new Response('yo\'q', { status: 404 });
    const [c, sv] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(sv);
    return new Response(null, { status: 101, webSocket: c });
  }
  fail(ws, m) { try { ws.send(JSON.stringify({ t: 'err', m })); } catch {} }
  async webSocketMessage(ws, raw) {
    let m; try { if (typeof raw !== 'string' || raw.length > 4096) return; m = JSON.parse(raw); } catch { return; }
    const s = this.s; if (!s) return; const was = s.phase; const a = ws.deserializeAttachment(); let pid = a && a.pid, err = null;
    if (m.t === 'hi') {
      if (m.init && this.env.BOT_TOKEN) { const t = await check(String(m.init), this.env.BOT_TOKEN); if (t) { const v = tu(t.u); m.tok = 'tg' + t.u.id; m.name = v.name; try { await hub(this.env).touch(v, t.sp); } catch {} } }
      let p = s.players.find(x => x.tok === m.tok);
      if (!p) {
        if (s.phase === 'play') { this.fail(ws, 'O\'yin ketyapti. Keyingi raundni kuting va qayta kiring.'); return ws.close(4001, 'busy'); }
        if (s.players.length >= 10) { this.fail(ws, 'Xona to\'la (10 kishi).'); return ws.close(4001, 'full'); }
        let nm = String(m.name || '').trim().slice(0, 14) || 'Mehmon'; const base = nm; let k = 2; while (s.players.some(x => x.name === nm)) nm = base + ' ' + k++;
        p = { id: crypto.randomUUID().slice(0, 8), tok: String(m.tok).slice(0, 60), name: nm, av: G.AV.includes(m.av) ? m.av : G.AV[0], hand: [], wins: 0 };
        s.players.push(p); if (!s.host) s.host = p.id;
      }
      for (const w of this.ctx.getWebSockets()) { const b = w.deserializeAttachment(); if (b && b.pid === p.id && w !== ws) try { w.close(4000, 'replaced'); } catch {} }
      ws.serializeAttachment({ pid: p.id }); pid = p.id;
    } else if (!pid) return;
    else if (m.t === 'start') { if (pid === s.host && s.players.length > 1 && s.phase !== 'play') G.start(s); }
    else if (m.t === 'rule') { if (pid === s.host && s.phase !== 'play') s.rules.stack = !!m.stack; }
    else if (m.t === 'play') err = G.play(s, pid, m.c | 0, m.col, !!m.u);
    else if (m.t === 'draw') err = G.draw(s, pid);
    else if (m.t === 'pass') err = G.pass(s, pid);
    else if (m.t === 'skip') { if (pid === s.host && s.phase === 'play' && !this.online().has(G.curId(s))) G.skip(s); }
    else if (m.t === 'emo') s.ev = [{ k: 'emo', p: pid, e: (m.e | 0) % 6 }];
    else return;
    if (err) return this.fail(ws, err);
    if (s.phase === 'over' && was !== 'over') { try { await hub(this.env).game(s.players.map(p => p.tok).filter(t => t.startsWith('tg')).map(t => +t.slice(2))); } catch {} }
    s.seq++; await this.save(); this.pub();
  }
  async webSocketClose(ws) { try { ws.close(); } catch {} this.pub(); if (!this.online().size) await this.ctx.storage.setAlarm(Date.now() + 432e5); }
  async webSocketError() { this.pub(); }
  async alarm() { if (this.online().size) await this.ctx.storage.setAlarm(Date.now() + 432e5); else { await this.ctx.storage.deleteAll(); this.s = null; } }
}
