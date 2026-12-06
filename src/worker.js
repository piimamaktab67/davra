import { DurableObject } from 'cloudflare:workers';
import * as G from './game.js';

const L = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const gen = () => { const a = new Uint8Array(4); crypto.getRandomValues(a); return [...a].map(x => L[x % L.length]).join(''); };
const room = (env, code) => env.ROOM.get(env.ROOM.idFromName(code));
const DAY = 864e5;

export default {
  async fetch(req, env) {
    const u = new URL(req.url), m = u.pathname.match(/^\/api\/(ws|has)\/([A-Z]{4})$/);
    if (u.pathname === '/api/new') {
      for (let i = 0; i < 8; i++) { const code = gen(); if (await room(env, code).make(code)) return Response.json({ code }); }
      return new Response('busy', { status: 503 });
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

  async make(code) {
    if (this.s) return false;
    this.s = G.create(code); this.s.exp = Date.now() + DAY;
    await this.save(); await this.arm();
    return true;
  }
  has() { return !!this.s; }
  save() { return this.ctx.storage.put('s', this.s); }

  // Hozir ulanib turgan o'yinchilar (botlar bu ro'yxatda emas — ular doim "onlayn").
  online() {
    const on = new Set();
    for (const w of this.ctx.getWebSockets()) { const a = w.deserializeAttachment(); if (a && a.pid && w.readyState === 1) on.add(a.pid); }
    return on;
  }
  pub() {
    const on = this.online();
    for (const w of this.ctx.getWebSockets()) {
      const a = w.deserializeAttachment();
      if (a && a.pid && w.readyState === 1) try { w.send(JSON.stringify(G.view(this.s, a.pid, on))); } catch {}
    }
  }
  fail(ws, m) { try { ws.send(JSON.stringify({ t: 'err', m })); } catch {} }

  // Botning navbati kelganini aniqlab, signal (alarm) qo'yadi. Hech kim ulanmagan bo'lsa botlar to'xtab turadi.
  sched() {
    const s = this.s; s.botAt = 0;
    if (s.phase !== 'play' || !this.online().size) return;
    const c = G.P(s, G.curId(s));
    if (c && c.bot) s.botAt = Date.now() + 1100 + Math.floor(Math.random() * 800);
  }
  async arm() {
    const t = [this.s.exp, this.s.botAt].filter(Boolean);
    if (t.length) await this.ctx.storage.setAlarm(Math.min(...t));
  }

  // Holatni o'zgartiruvchi har qanday harakat shu yerdan o'tadi: xato bo'lsa hech narsa o'zgarmaydi.
  async commit(fn) {
    const s = this.s, prev = s.ev; s.ev = null;
    const err = fn();
    if (err) { s.ev = prev; return err; }
    if (s.ev) s.evId++; else s.ev = [];          // yangi animatsiya hodisalari bo'lsagina evId oshadi
    s.seq++; s.exp = Date.now() + DAY;
    this.sched(); await this.save(); await this.arm(); this.pub();
    return null;
  }

  async fetch(req) {
    if (!this.s) return new Response("yo'q", { status: 404 });
    const [c, sv] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(sv);
    return new Response(null, { status: 101, webSocket: c });
  }

  async webSocketMessage(ws, raw) {
    let m; try { if (typeof raw !== 'string' || raw.length > 600) return; m = JSON.parse(raw); } catch { return; }
    const s = this.s; if (!s || !m || typeof m !== 'object') return;
    const a = ws.deserializeAttachment(); let pid = a && a.pid, err = null;
    const host = pid === s.host, idle = s.phase !== 'play';

    if (m.t === 'hi') {
      if (typeof m.tok !== 'string' || m.tok.length < 8) return ws.close(4003, 'bad');
      const tok = m.tok.slice(0, 60);
      let p = s.players.find(x => x.tok === tok);
      if (!p) {
        if (s.players.length >= G.MAX_PLAYERS) { this.fail(ws, "Xona to'la (10 kishi)."); return ws.close(4001, 'full'); }
        let nm = String(m.name || '').trim().slice(0, 14) || 'Mehmon', k = 2; const base = nm;
        while (s.players.some(x => x.name === nm)) nm = base + ' ' + k++;
        // O'yin ketayotgan paytda kirganlar tomosha qiladi va keyingi raundda qo'shiladi.
        p = { id: crypto.randomUUID().slice(0, 8), tok, name: nm, av: G.AV.includes(m.av) ? m.av : G.AV[0], hand: [], wins: 0, pts: 0, w: s.phase === 'play' };
        s.players.push(p); if (!s.host) s.host = p.id;
      }
      for (const w of this.ctx.getWebSockets()) { const b = w.deserializeAttachment(); if (b && b.pid === p.id && w !== ws) try { w.close(4000, 'replaced'); } catch {} }
      ws.serializeAttachment({ pid: p.id }); pid = p.id;
      err = await this.commit(() => null);
    } else if (!pid || !G.P(s, pid)) return;
    else {
      err = await this.commit(() => {
        switch (m.t) {
          case 'start': if (host && idle && s.players.length > 1) G.start(s); return null;
          case 'rule':
            if (host && idle) for (const k of ['stack', 'chal', 'match']) if (k in m) s.rules[k] = !!m[k];
            return null;
          case 'bot': if (host && idle) G.addBot(s); return null;
          case 'kick': {
            if (!host || !idle || typeof m.id !== 'string' || m.id === s.host) return null;
            const i = s.players.findIndex(x => x.id === m.id); if (i < 0) return null;
            s.players.splice(i, 1);
            for (const w of this.ctx.getWebSockets()) { const b = w.deserializeAttachment(); if (b && b.pid === m.id) try { w.close(4002, 'kicked'); } catch {} }
            return null;
          }
          case 'claim': if (s.host !== pid && !this.online().has(s.host)) s.host = pid; return null;
          case 'play': return G.play(s, pid, m.c | 0, m.col, !!m.u);
          case 'draw': return G.draw(s, pid);
          case 'pass': return G.pass(s, pid);
          case 'accept': return G.accept(s, pid);
          case 'challenge': return G.challenge(s, pid);
          case 'uno': return G.callUno(s, pid);
          case 'catch': return G.catchUno(s, pid);
          case 'skip': {
            if (host && s.phase === 'play' && !G.P(s, G.curId(s)).bot && !this.online().has(G.curId(s))) G.skip(s);
            return null;
          }
          case 'emo': s.ev = [{ k: 'emo', p: pid, e: Math.min(5, Math.max(0, m.e | 0)) }]; return null;
          default: return null;
        }
      });
    }
    if (err) this.fail(ws, err);
  }

  async webSocketClose(ws) { try { ws.close(); } catch {} this.pub(); }
  async webSocketError() { this.pub(); }

  async alarm() {
    const s = this.s; if (!s) return;
    const now = Date.now();
    if (s.botAt && now >= s.botAt) {
      s.botAt = 0;
      const c = s.phase === 'play' && this.online().size ? G.P(s, G.curId(s)) : null;
      if (c && c.bot) { await this.commit(() => G.botAct(s, c.id) ? null : 'bot'); return; }
    }
    if (now >= s.exp) {
      if (this.online().size) s.exp = now + DAY / 2;
      else { await this.ctx.storage.deleteAll(); this.s = null; return; }
    }
    await this.save(); await this.arm();
  }
}
