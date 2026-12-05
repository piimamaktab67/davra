import { DurableObject } from 'cloudflare:workers';
import * as G from './game.js';
const L = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const gen = () => { const a = new Uint8Array(4); crypto.getRandomValues(a); return [...a].map(x => L[x % L.length]).join(''); };
const room = (env, code) => env.ROOM.get(env.ROOM.idFromName(code));
export default {
  async fetch(req, env) {
    const u = new URL(req.url), m = u.pathname.match(/^\/api\/(ws|has)\/([A-Z]{4})$/);
    if (u.pathname === '/api/new') { for (let i = 0; i < 8; i++) { const code = gen(); if (await room(env, code).make(code)) return Response.json({ code }); } return new Response('busy', { status: 503 }); }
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
    let m; try { if (typeof raw !== 'string' || raw.length > 600) return; m = JSON.parse(raw); } catch { return; }
    const s = this.s; if (!s) return; const a = ws.deserializeAttachment(); let pid = a && a.pid, err = null;
    if (m.t === 'hi') {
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
    s.seq++; await this.save(); this.pub();
  }
  async webSocketClose(ws) { try { ws.close(); } catch {} this.pub(); if (!this.online().size) await this.ctx.storage.setAlarm(Date.now() + 432e5); }
  async webSocketError() { this.pub(); }
  async alarm() { if (this.online().size) await this.ctx.storage.setAlarm(Date.now() + 432e5); else { await this.ctx.storage.deleteAll(); this.s = null; } }
}
