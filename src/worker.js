import { DurableObject } from 'cloudflare:workers';
import * as G from './game.js';

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const makeCode = () => {
  const result = [];
  const limit = 256 - (256 % ALPHABET.length);
  while (result.length < 4) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte < limit) result.push(ALPHABET[byte % ALPHABET.length]);
      if (result.length === 4) break;
    }
  }
  return result.join('');
};
const room = (env, code) => env.ROOM.get(env.ROOM.idFromName(code));

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/api\/(ws|has)\/([A-Z]{4})$/);

    if (url.pathname === '/api/new') {
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = makeCode();
        if (await room(env, code).make(code)) return Response.json({ code });
      }
      return Response.json({ error: 'Xona yaratib bo‘lmadi. Qayta urinib ko‘ring.' }, { status: 503 });
    }

    if (match && match[1] === 'has') {
      return Response.json({ ok: await room(env, match[2]).has() });
    }

    if (match && match[1] === 'ws' && request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      return room(env, match[2]).fetch(request);
    }

    return new Response('Not found', { status: 404 });
  }
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.s = (await ctx.storage.get('s')) || null;
      if (this.s) {
        // Small state migration for rooms that were open during an update.
        this.s.rules = { stack: !!this.s.rules?.stack, challenge: true };
        for (const player of this.s.players || []) player.uno = !!player.uno;
        if (this.s.g) {
          if (!('unoCall' in this.s.g)) this.s.g.unoCall = null;
          if (!('unoMissed' in this.s.g)) this.s.g.unoMissed = null;
          if (!('challenge' in this.s.g)) this.s.g.challenge = null;
          if (!('pendingWinner' in this.s.g)) this.s.g.pendingWinner = null;
        }
        await ctx.storage.put('s', this.s);
      }
    });
  }

  async make(code) {
    if (this.s) return false;
    this.s = G.create(code);
    await this.save();
    await this.ctx.storage.setAlarm(Date.now() + 86_400_000);
    return true;
  }

  has() {
    return !!this.s;
  }

  save() {
    return this.ctx.storage.put('s', this.s);
  }

  online() {
    return new Set(
      this.ctx.getWebSockets()
        .filter(socket => socket.readyState === 1)
        .map(socket => (socket.deserializeAttachment() || {}).pid)
        .filter(Boolean)
    );
  }

  pub() {
    const online = this.online();
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = socket.deserializeAttachment();
      if (!attachment?.pid || socket.readyState !== 1) continue;
      try {
        socket.send(JSON.stringify(G.view(this.s, attachment.pid, online)));
      } catch {
        // A socket may close between readyState and send; the next publish fixes the view.
      }
    }
  }

  async fetch(request) {
    if (!this.s) return new Response('Xona topilmadi', { status: 404 });
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  fail(socket, message) {
    try {
      socket.send(JSON.stringify({ t: 'err', m: message }));
    } catch {}
  }

  async webSocketMessage(socket, raw) {
    let message;
    try {
      if (typeof raw !== 'string' || raw.length > 800) return;
      message = JSON.parse(raw);
    } catch {
      return;
    }

    const s = this.s;
    if (!s || !message || typeof message.t !== 'string') return;
    const attachment = socket.deserializeAttachment();
    let pid = attachment?.pid || null;
    let error = null;

    if (message.t === 'hi') {
      const token = typeof message.tok === 'string' ? message.tok.slice(0, 100) : '';
      if (token.length < 20) {
        this.fail(socket, 'Qayta kirish kaliti yaroqsiz. Sahifani yangilang.');
        return socket.close(4001, 'invalid token');
      }

      let player = s.players.find(item => item.tok === token);
      if (!player) {
        if (s.phase === 'play') {
          this.fail(socket, 'O‘yin boshlangan. Yangi o‘yinchi keyingi raundda kira oladi.');
          return socket.close(4001, 'busy');
        }
        if (s.players.length >= 10) {
          this.fail(socket, 'Xona to‘la (10 kishigacha).');
          return socket.close(4001, 'full');
        }

        const cleanName = String(message.name || '')
          .replace(/[\u0000-\u001f\u007f]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 14) || 'Mehmon';
        let name = cleanName;
        let suffix = 2;
        while (s.players.some(item => item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
          name = `${cleanName.slice(0, 11)} ${suffix++}`;
        }

        player = {
          id: crypto.randomUUID().slice(0, 8),
          tok: token,
          name,
          av: G.AV.includes(message.av) ? message.av : G.AV[0],
          hand: [],
          uno: false,
          wins: 0
        };
        s.players.push(player);
        if (!s.host) s.host = player.id;
      }

      // A reconnect replaces the previous tab using the same room token.
      for (const other of this.ctx.getWebSockets()) {
        const otherAttachment = other.deserializeAttachment();
        if (otherAttachment?.pid === player.id && other !== socket) {
          try { other.close(4000, 'replaced'); } catch {}
        }
      }
      socket.serializeAttachment({ pid: player.id });
      pid = player.id;
      // A room can recover its host after every participant has disconnected.
      if (!this.online().has(s.host)) {
        const replacement = s.players.find(item => this.online().has(item.id));
        if (replacement) s.host = replacement.id;
      }
    } else if (!pid) {
      return;
    } else if (message.t === 'start') {
      if (pid === s.host && this.online().size > 1 && s.phase !== 'play') G.start(s);
    } else if (message.t === 'rule') {
      if (pid === s.host && s.phase !== 'play') s.rules.stack = !!message.stack;
    } else if (message.t === 'play') {
      error = G.play(s, pid, Number(message.c), message.col);
    } else if (message.t === 'draw') {
      error = G.draw(s, pid);
    } else if (message.t === 'pass') {
      error = G.pass(s, pid);
    } else if (message.t === 'uno') {
      error = G.markUnoCall(s, pid);
    } else if (message.t === 'catchUno') {
      error = G.catchUno(s, pid);
    } else if (message.t === 'challenge') {
      error = G.challengeDrawFour(s, pid);
    } else if (message.t === 'accept') {
      error = G.acceptDrawFour(s, pid);
    } else if (message.t === 'skip') {
      if (pid === s.host && s.phase === 'play' && !this.online().has(G.curId(s))) G.skip(s);
    } else if (message.t === 'emo') {
      const emote = ((Number(message.e) | 0) % 6 + 6) % 6;
      s.ev = [{ k: 'emo', p: pid, e: emote }];
    } else {
      return;
    }

    if (error) return this.fail(socket, error);
    s.seq++;
    await this.save();
    this.pub();
  }

  async webSocketClose(socket) {
    try { socket.close(); } catch {}

    if (this.s) {
      const online = this.online();
      // If the host leaves, hand room controls to the first connected player.
      if (this.s.host && !online.has(this.s.host)) {
        const replacement = this.s.players.find(player => online.has(player.id));
        if (replacement) {
          this.s.host = replacement.id;
          this.s.seq++;
          await this.save();
        }
      }
      this.pub();
      if (!online.size) await this.ctx.storage.setAlarm(Date.now() + 43_200_000);
    }
  }

  async webSocketError() {
    this.pub();
  }

  async alarm() {
    if (this.online().size) {
      await this.ctx.storage.setAlarm(Date.now() + 43_200_000);
    } else {
      await this.ctx.storage.deleteAll();
      this.s = null;
    }
  }
}
