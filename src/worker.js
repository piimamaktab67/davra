import { DurableObject } from 'cloudflare:workers';
import * as G from './game.js';
import { check, tu } from './tg.js';
import { onUpdate, api } from './bot.js';
export { Hub } from './hub.js';

const L = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const gen = () => { const a = new Uint8Array(4); crypto.getRandomValues(a); return [...a].map(x => L[x % L.length]).join(''); };
const room = (env, code) => env.ROOM.get(env.ROOM.idFromName(code));
const hub = env => env.HUB.get(env.HUB.idFromName('main'));
const DAY = 864e5;

const newRoom = async env => {
  for (let i = 0; i < 8; i++) {
    const code = gen();
    if (await room(env, code).make(code)) return code;
  }
  return null;
};

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    const m = u.pathname.match(/^\/api\/(ws|has)\/([A-Z]{4})$/);

    if (u.pathname === '/api/cfg') {
      return Response.json({ bot: env.BOT_USERNAME || '', telegram: !!(env.BOT_TOKEN && env.BOT_USERNAME) });
    }

    if (u.pathname === '/api/new' && req.method === 'GET') {
      const code = await newRoom(env);
      return code ? Response.json({ code }) : new Response('busy', { status: 503 });
    }

    if (u.pathname === '/api/me' && req.method === 'POST') {
      if (!env.BOT_TOKEN) return Response.json({ error: 'Telegram bot sozlanmagan' }, { status: 503 });
      const auth = await check(await req.text(), env.BOT_TOKEN);
      if (!auth) return Response.json({ error: 'Telegram tasdiqlashi muvaffaqiyatsiz' }, { status: 401 });
      const user = tu(auth.u);
      await hub(env).touch(user, auth.sp);
      return Response.json(await hub(env).me(auth.u.id));
    }

    if (u.pathname === '/api/tg' && req.method === 'POST') {
      if (!env.WEBHOOK_SECRET || req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) {
        return new Response('no', { status: 403 });
      }
      const update = await req.json();
      ctx.waitUntil(onUpdate(update, env, u.origin, newRoom).catch(err => console.error('Telegram update error:', err)));
      return new Response('ok');
    }

    if (env.WEBHOOK_SECRET && u.searchParams.get('key') === env.WEBHOOK_SECRET) {
      if (u.pathname === '/api/stats') return Response.json(await hub(env).stats());
      if (u.pathname === '/api/setup') {
        if (!env.BOT_TOKEN || !env.BOT_USERNAME) return Response.json({ ok: false, error: 'BOT_TOKEN va BOT_USERNAME secretlari kerak' }, { status: 400 });
        const [webhook, commands, menu] = await Promise.all([
          api(env, 'setWebhook', {
            url: u.origin + '/api/tg',
            secret_token: env.WEBHOOK_SECRET,
            allowed_updates: ['message', 'my_chat_member']
          }),
          api(env, 'setMyCommands', {
            commands: [
              { command: 'uno', description: 'Yangi UNO xona ochish' },
              { command: 'start', description: 'Davra ilovasini ochish' },
              { command: 'help', description: 'Yordam' }
            ]
          }),
          api(env, 'setChatMenuButton', {
            menu_button: { type: 'web_app', text: "O'ynash", web_app: { url: u.origin } }
          })
        ]);
        return Response.json({ webhook, commands, menu });
      }
    }

    if (m && m[1] === 'has') return Response.json({ ok: await room(env, m[2]).has() });
    if (m && m[1] === 'ws' && req.headers.get('Upgrade') === 'websocket') return room(env, m[2]).fetch(req);

    return new Response('Not found', { status: 404 });
  }
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.s = (await ctx.storage.get('s')) || null; });
  }

  async make(code) {
    if (this.s) return false;
    this.s = G.create(code);
    this.s.exp = Date.now() + DAY;
    await this.save();
    await this.arm();
    return true;
  }

  has() { return !!this.s; }
  save() { return this.ctx.storage.put('s', this.s); }

  // Connected human players only. Game bots are represented in game state, not WebSockets.
  online() {
    const on = new Set();
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && a.pid && ws.readyState === 1) on.add(a.pid);
    }
    return on;
  }

  pub() {
    const on = this.online();
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && a.pid && ws.readyState === 1) {
        try { ws.send(JSON.stringify(G.view(this.s, a.pid, on))); } catch {}
      }
    }
  }

  fail(ws, message) { try { ws.send(JSON.stringify({ t: 'err', m: message })); } catch {} }

  sched() {
    const s = this.s;
    s.botAt = 0;
    if (s.phase !== 'play' || !this.online().size) return;
    const current = G.P(s, G.curId(s));
    if (current && current.bot) s.botAt = Date.now() + 1100 + Math.floor(Math.random() * 800);
  }

  async arm() {
    const times = [this.s.exp, this.s.botAt].filter(Boolean);
    if (times.length) await this.ctx.storage.setAlarm(Math.min(...times));
  }

  async commit(fn) {
    const s = this.s, prev = s.ev;
    s.ev = null;
    const err = fn();
    if (err) { s.ev = prev; return err; }
    if (s.ev) s.evId++; else s.ev = [];
    s.seq++;
    s.exp = Date.now() + DAY;
    this.sched();
    await this.save();
    await this.arm();
    this.pub();
    return null;
  }

  async fetch(req) {
    if (!this.s) return new Response("yo'q", { status: 404 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    let m;
    try {
      if (typeof raw !== 'string' || raw.length > 8192) return;
      m = JSON.parse(raw);
    } catch { return; }

    const s = this.s;
    if (!s || !m || typeof m !== 'object') return;
    const attachment = ws.deserializeAttachment();
    let pid = attachment && attachment.pid;
    let err = null;
    const oldPhase = s.phase;

    if (m.t === 'hi') {
      // Telegram identity is accepted only after validating Telegram's signed initData.
      if (m.init) {
        if (!this.env.BOT_TOKEN) {
          this.fail(ws, "Telegram bot sozlanmagan. BOT_TOKEN secretini kiriting.");
          return ws.close(4003, 'telegram-not-configured');
        }
        const auth = await check(String(m.init), this.env.BOT_TOKEN);
        if (!auth) {
          this.fail(ws, "Telegram ma'lumotini tasdiqlab bo'lmadi. Ilovani bot ichidan qayta oching.");
          return ws.close(4003, 'bad-telegram-init');
        }
        const user = tu(auth.u);
        m.tok = 'tg' + auth.u.id;
        m.name = user.name;
        if (!G.AV.includes(m.av)) m.av = G.AV[auth.u.id % G.AV.length];
        try { await hub(this.env).touch(user, auth.sp); } catch (e) { console.error('Hub touch failed:', e); }
      }

      if (typeof m.tok !== 'string' || m.tok.length < 8) {
        this.fail(ws, "O'yinchi sessiyasi yaroqsiz. Sahifani yangilang.");
        return ws.close(4003, 'bad-session');
      }
      const tok = m.tok.slice(0, 60);
      let p = s.players.find(x => x.tok === tok);
      if (!p) {
        if (s.players.length >= G.MAX_PLAYERS) {
          this.fail(ws, "Xona to'la (10 kishi).");
          return ws.close(4001, 'full');
        }
        let playerName = String(m.name || '').trim().slice(0, 14) || 'Mehmon';
        const base = playerName;
        let n = 2;
        while (s.players.some(x => x.name === playerName)) playerName = base + ' ' + n++;
        // During an active round, late arrivals spectate and can join the next round.
        p = {
          id: crypto.randomUUID().slice(0, 8), tok, name: playerName,
          av: G.AV.includes(m.av) ? m.av : G.AV[0], hand: [], wins: 0, pts: 0,
          w: s.phase === 'play'
        };
        s.players.push(p);
        if (!s.host) s.host = p.id;
      }
      for (const other of this.ctx.getWebSockets()) {
        const a = other.deserializeAttachment();
        if (a && a.pid === p.id && other !== ws) {
          try { other.close(4000, 'replaced'); } catch {}
        }
      }
      ws.serializeAttachment({ pid: p.id });
      pid = p.id;
      err = await this.commit(() => null);
    } else if (!pid || !G.P(s, pid)) {
      return;
    } else {
      const host = pid === s.host;
      const idle = s.phase !== 'play';
      err = await this.commit(() => {
        switch (m.t) {
          case 'start': if (host && idle && s.players.length > 1) G.start(s); return null;
          case 'rule':
            if (host && idle) {
              for (const key of ['stack', 'chal', 'match']) if (key in m) s.rules[key] = !!m[key];
            }
            return null;
          case 'bot': if (host && idle) G.addBot(s); return null;
          case 'kick': {
            if (!host || !idle || typeof m.id !== 'string' || m.id === s.host) return null;
            const i = s.players.findIndex(x => x.id === m.id);
            if (i < 0) return null;
            s.players.splice(i, 1);
            for (const other of this.ctx.getWebSockets()) {
              const a = other.deserializeAttachment();
              if (a && a.pid === m.id) try { other.close(4002, 'kicked'); } catch {}
            }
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
            const current = G.P(s, G.curId(s));
            if (host && s.phase === 'play' && current && !current.bot && !this.online().has(current.id)) G.skip(s);
            return null;
          }
          case 'emo': s.ev = [{ k: 'emo', p: pid, e: Math.min(5, Math.max(0, m.e | 0)) }]; return null;
          default: return null;
        }
      });
    }

    if (err) this.fail(ws, err);
    if (!err && oldPhase !== 'over' && s.phase === 'over') {
      const ids = s.players.map(p => p.tok).filter(t => typeof t === 'string' && t.startsWith('tg')).map(t => Number(t.slice(2))).filter(Number.isFinite);
      if (ids.length) {
        try { await hub(this.env).game(ids); } catch (e) { console.error('Hub game counter failed:', e); }
      }
    }
  }

  async webSocketClose(ws) { try { ws.close(); } catch {} this.pub(); }
  async webSocketError() { this.pub(); }

  async alarm() {
    const s = this.s;
    if (!s) return;
    const now = Date.now();
    if (s.botAt && now >= s.botAt) {
      s.botAt = 0;
      const current = s.phase === 'play' && this.online().size ? G.P(s, G.curId(s)) : null;
      if (current && current.bot) {
        await this.commit(() => G.botAct(s, current.id) ? null : 'bot');
        return;
      }
    }
    if (now >= s.exp) {
      if (this.online().size) s.exp = now + DAY / 2;
      else { await this.ctx.storage.deleteAll(); this.s = null; return; }
    }
    await this.save();
    await this.arm();
  }
}


// New SQLite-backed room namespace for Workers Free plan.
// The historical Room class remains exported so the v1 migration history
// is preserved; all new game-room traffic uses RoomSQLite via env.ROOM.
export class RoomSQLite extends Room {}
