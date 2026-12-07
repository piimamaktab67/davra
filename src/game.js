// Davra — UNO qoidalari. Hammasi server tomonda ishlaydi, shuning uchun aldab bo'lmaydi.
//
// Kartalar: 0..99 rangli (har rangga 25 ta), 100..103 rang tanlash, 104..107 +4.
// Rasmiy qoidalar: 7 ta karta, +4 ga e'tiroz, UNO deyish va "ushlash", ochko hisobi (500 gacha).

const C = 'rygb';
export const AV = ['🦊', '🐼', '🦁', '🐸', '🐙', '🦄', '🐯', '🐵', '🐻', '🐰', '🦉', '🐲'];
export const BOT_NAMES = ['Sardor', 'Madina', 'Jasur', 'Dilnoza', 'Bekzod', 'Nigora', 'Aziz', 'Zarina', 'Otabek'];
export const TARGET = 500;
export const MAX_PLAYERS = 10;

export const info = id => {
  if (id >= 100) return { c: 'w', v: id < 104 ? 'w' : 'f' };
  const r = id % 25;
  return { c: C[(id / 25) | 0], v: r === 0 ? '0' : r < 19 ? String(1 + ((r - 1) >> 1)) : 'ssrrdd'[r - 19] };
};
// Raund oxiridagi ochko: raqam — o'zi, ⊘ ⇄ +2 — 20, rang tanlash va +4 — 50.
export const pts = id => { const v = info(id).v; return /\d/.test(v) ? +v : v === 'w' || v === 'f' ? 50 : 20; };

const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export const create = code => ({
  code, phase: 'lobby', host: null, players: [],
  rules: { stack: false, chal: true, match: true },
  g: null, winner: null, gain: 0, matchWinner: null, seq: 0, evId: 0, ev: [], botAt: 0, exp: 0
});

export const P = (s, id) => s.players.find(p => p.id === id);
export const curId = s => s.g.order[s.g.turn];
const nx = (g, k = 1) => (((g.turn + g.dir * k) % g.order.length) + g.order.length) % g.order.length;

// Kartalar tugab qolsa, tashlanganlar aralashtiriladi (ustki karta joyida qoladi).
const take = (s, p, n) => {
  const g = s.g, got = [];
  while (n-- > 0) {
    if (!g.deck.length) { if (g.disc.length < 2) break; const t = g.disc.pop(); g.deck = shuf(g.disc); g.disc = [t]; }
    got.push(g.deck.pop());
  }
  p.hand.push(...got);
  return got;
};
const drawEv = (p, got, pen = 1) => ({ k: 'draw', p: p.id, n: got.length, pen });

// ---------- Ro'yxat ----------
export const addBot = s => {
  if (s.players.length >= MAX_PLAYERS) return false;
  const used = new Set(s.players.map(p => p.name));
  const free = BOT_NAMES.filter(n => !used.has(n));
  const name = free.length ? free[rnd(free.length)] : 'Bot ' + (s.players.length + 1);
  const id = crypto.randomUUID().slice(0, 8);
  const usedAv = new Set(s.players.map(p => p.av)), freeAv = AV.filter(a => !usedAv.has(a));
  s.players.push({ id, tok: 'bot-' + id, name, av: (freeAv.length ? freeAv : AV)[rnd(freeAv.length || AV.length)], hand: [], wins: 0, pts: 0, bot: true });
  return true;
};

// ---------- Qaysi kartani tashlash mumkin ----------
export const playable = (s, pid) => {
  const g = s.g, p = P(s, pid);
  if (!g || s.phase !== 'play' || !p || curId(s) !== pid || g.chal) return [];
  const t = info(g.disc[g.disc.length - 1]);
  return p.hand.filter(id => {
    if (g.drew != null && id !== g.drew) return false;
    const c = info(id);
    if (g.pend) return c.v === g.pk;                       // faqat "ustiga qo'yish" yoqilganda bo'ladi
    return c.c === 'w' || c.c === g.color || (t.c !== 'w' && c.v === t.v);
  });
};

// ---------- Boshlash ----------
export const start = s => {
  if (s.matchWinner) { s.players.forEach(p => { p.pts = 0; p.wins = 0; }); s.matchWinner = null; }
  s.players.forEach(p => { p.hand = []; p.w = false; });
  const n = s.players.length;
  const g = s.g = { deck: shuf([...Array(108).keys()]), disc: [], color: 'r', turn: 0, dir: 1, pend: 0, pk: null, drew: null, uno: null, chal: null, order: s.players.map(p => p.id) };
  s.players.forEach(p => take(s, p, 7));
  // Birinchi karta rang tanlash yoki +4 bo'lmaydi.
  let t; for (;;) { t = g.deck.pop(); if (info(t).c !== 'w') break; g.deck.unshift(t); }
  g.disc.push(t); g.color = info(t).c; g.turn = rnd(n);
  s.phase = 'play'; s.winner = null; s.gain = 0;
  const ev = s.ev = [{ k: 'deal' }], c = info(t);
  if (c.v === 's') { ev.push({ k: 'skip', p: g.order[g.turn] }); g.turn = nx(g); }
  else if (c.v === 'r') { g.dir = -1; ev.push({ k: 'rev' }); if (n === 2) g.turn = nx(g); }
  else if (c.v === 'd') { const v = P(s, g.order[g.turn]); ev.push(drawEv(v, take(s, v, 2))); g.turn = nx(g); }
};

// ---------- Raund tugashi ----------
const finish = (s, p) => {
  const g = s.g; let gain = 0;
  for (const q of s.players) if (q !== p) gain += q.hand.reduce((a, id) => a + pts(id), 0);
  p.pts += gain; p.wins++; s.phase = 'over'; s.winner = p.id; s.gain = gain; g.uno = null; g.chal = null;
  if (s.rules.match && p.pts >= TARGET) s.matchWinner = p.id;
  s.ev.push({ k: 'win', p: p.id, gain, mw: s.matchWinner === p.id });
};

// ---------- Harakatlar ----------
const mine = (s, pid) => {
  const p = P(s, pid);
  if (s.phase !== 'play' || !p || curId(s) !== pid) return "Hozir sizning navbatingiz emas";
  return null;
};

export const play = (s, pid, id, color, uno) => {
  const g = s.g, p = P(s, pid), e = mine(s, pid); if (e) return e;
  if (g.chal) return "Avval +4 ga javob bering";
  if (!p.hand.includes(id) || !playable(s, pid).includes(id)) return "Bu kartani hozir tashlab bo'lmaydi";
  const c = info(id);
  if (c.c === 'w' && !C.includes(color)) return "Rangni tanlang";
  const prev = g.color, n = g.order.length, vic = P(s, g.order[nx(g)]);
  g.uno = null;
  p.hand.splice(p.hand.indexOf(id), 1); g.disc.push(id); g.drew = null;
  g.color = c.c === 'w' ? color : c.c;
  const ev = s.ev = [{ k: 'p', p: pid, c: id, col: g.color }]; let step = 1;
  if (c.v === 's') { step = 2; ev.push({ k: 'skip', p: vic.id }); }
  else if (c.v === 'r') { g.dir *= -1; ev.push({ k: 'rev' }); if (n === 2) step = 2; }
  else if (c.v === 'd' || c.v === 'f') {
    const k = c.v === 'd' ? 2 : 4;
    if (s.rules.stack) { g.pend += k; g.pk = c.v; }
    else if (c.v === 'f' && s.rules.chal) g.chal = { by: pid, to: vic.id, bad: p.hand.some(h => info(h).c === prev) };
    else { ev.push(drawEv(vic, take(s, vic, k))); step = 2; }
  }
  if (!p.hand.length) {
    if (g.pend) { const v = P(s, g.order[nx(g)]); ev.push(drawEv(v, take(s, v, g.pend))); g.pend = 0; g.pk = null; }
    if (g.chal) { const v = P(s, g.chal.to); ev.push(drawEv(v, take(s, v, 4))); g.chal = null; }
    finish(s, p); return null;
  }
  if (p.hand.length === 1) { if (uno) ev.push({ k: 'uno', p: pid }); else g.uno = { p: pid }; }
  g.turn = nx(g, step);
  return null;
};

export const draw = (s, pid) => {
  const g = s.g, p = P(s, pid), e = mine(s, pid); if (e) return e;
  if (g.chal) return "Avval +4 ga javob bering";
  if (g.drew != null) return "Karta allaqachon tortilgan";
  g.uno = null; s.ev = [];
  if (g.pend) { s.ev.push(drawEv(p, take(s, p, g.pend))); g.pend = 0; g.pk = null; g.turn = nx(g); return null; }
  const got = take(s, p, 1); s.ev.push(drawEv(p, got, 0));
  if (got.length && playable(s, pid).includes(got[0])) g.drew = got[0]; else g.turn = nx(g);
  return null;
};

export const pass = (s, pid) => {
  const g = s.g, e = mine(s, pid); if (e) return e;
  if (g.drew == null) return "Hozir o'tkazib bo'lmaydi";
  g.drew = null; s.ev = []; g.turn = nx(g); return null;
};

// +4 ni qabul qilish: 4 ta karta olinadi va navbat o'tadi.
export const accept = (s, pid) => {
  const g = s.g, p = P(s, pid), e = mine(s, pid); if (e) return e;
  if (!g.chal) return "Qabul qiladigan narsa yo'q";
  g.uno = null; g.chal = null;
  s.ev = [drawEv(p, take(s, p, 4))]; g.turn = nx(g); return null;
};

// +4 ga e'tiroz: aybdor bo'lsa — u 4 ta oladi, aks holda e'tiroz bildirgan 6 ta oladi.
export const challenge = (s, pid) => {
  const g = s.g, p = P(s, pid), e = mine(s, pid); if (e) return e;
  if (!g.chal) return "E'tiroz bildiradigan narsa yo'q";
  const by = P(s, g.chal.by), bad = g.chal.bad; g.chal = null; g.uno = null;
  s.ev = [{ k: 'chal', p: pid, t: by.id, bad }];
  if (bad) s.ev.push(drawEv(by, take(s, by, 4)));
  else { s.ev.push(drawEv(p, take(s, p, 6))); g.turn = nx(g); }
  return null;
};

// Oxirgi karta qolgan o'yinchi "UNO" demagan bo'lsa, keyingi o'yinchi harakat qilguncha ushlash mumkin.
export const catchUno = (s, pid) => {
  const g = s.g;
  if (s.phase !== 'play' || !g.uno || g.uno.p === pid || !g.order.includes(pid)) return "Kech qoldingiz";
  const v = P(s, g.uno.p); g.uno = null;
  s.ev = [{ k: 'catch', p: pid, t: v.id }, drawEv(v, take(s, v, 2))]; return null;
};
export const callUno = (s, pid) => {
  const g = s.g;
  if (s.phase !== 'play' || !g.uno || g.uno.p !== pid) return "Hozir UNO deb bo'lmaydi";
  g.uno = null; s.ev = [{ k: 'uno', p: pid }]; return null;
};

// Aloqasi uzilgan o'yinchining navbatini xona egasi o'tkazib yuboradi.
export const skip = s => {
  const g = s.g, p = P(s, curId(s)); s.ev = []; g.drew = null; g.uno = null;
  if (g.chal) { g.chal = null; s.ev.push(drawEv(p, take(s, p, 4))); }
  else if (g.pend) { s.ev.push(drawEv(p, take(s, p, g.pend))); g.pend = 0; g.pk = null; }
  g.turn = nx(g);
};

// Remove a player after the reconnect grace period. In a two-player game the
// remaining player receives a forfeit win; in larger games play continues.
export const removePlayer = (s, pid) => {
  const p = P(s, pid);
  if (!p || p.bot) return { removed: false };
  const g = s.g;
  let winnerId = null;
  if (s.phase === 'play' && g && g.order.includes(pid)) {
    const index = g.order.indexOf(pid);
    const wasCurrent = curId(s) === pid;
    const nextId = g.order.length > 1 ? g.order[(index + (g.dir >= 0 ? 1 : -1) + g.order.length) % g.order.length] : null;
    if (g.order.length === 2 && nextId) {
      const survivor = P(s, nextId);
      if (survivor) {
        finish(s, survivor);
        winnerId = survivor.id;
        g.order = [survivor.id];
        g.turn = 0;
      }
    } else {
      g.order.splice(index, 1);
      if (wasCurrent) g.turn = Math.max(0, g.order.indexOf(nextId));
      else g.turn = Math.max(0, g.order.indexOf(curId(s)));
      if (g.drew != null && wasCurrent) g.drew = null;
      if (g.uno?.p === pid) g.uno = null;
      if (g.chal && (g.chal.by === pid || g.chal.to === pid)) { g.chal = null; g.pend = 0; g.pk = null; }
      p.hand.forEach(card => g.deck.push(card));
      shuf(g.deck);
    }
  }
  s.players = s.players.filter(x => x.id !== pid);
  if (s.host === pid) s.host = s.players.find(x => !x.bot)?.id || s.players[0]?.id || null;
  s.ev = [{ k: 'leave', p: pid }];
  return { removed: true, winnerId };
};

// ---------- Bot ----------
// Bitta chaqiruv — bitta harakat. true qaytarsa, harakat qilindi.
export const botAct = (s, pid, difficulty = 'normal') => {
  const g = s.g, p = P(s, pid);
  if (!g || s.phase !== 'play' || !p || curId(s) !== pid) return false;
  const level = ['easy', 'hard'].includes(difficulty) ? difficulty : 'normal';
  if (g.uno && g.uno.p !== pid && rnd(100) < (level === 'easy' ? 25 : level === 'hard' ? 85 : 60)) return !catchUno(s, pid);
  if (g.chal) return !(rnd(100) < (level === 'easy' ? 10 : level === 'hard' ? 42 : 25) ? challenge(s, pid) : accept(s, pid));
  const can = playable(s, pid);
  if (!can.length) return !(g.drew != null ? pass(s, pid) : draw(s, pid));
  const hand = p.hand, nxt = P(s, g.order[nx(g)]), cnt = { r: 0, y: 0, g: 0, b: 0 };
  for (const h of hand) { const c = info(h); if (c.c !== 'w') cnt[c.c]++; }
  const hasColor = hand.some(h => info(h).c === g.color);
  const best = Object.keys(cnt).reduce((a, b) => cnt[b] > cnt[a] ? b : a);
  const col = cnt[best] ? best : C[rnd(4)];
  if (level === 'easy') {
    const id = can[rnd(can.length)];
    return !play(s, pid, id, col, rnd(100) < 70);
  }
  const score = id => {
    const c = info(id); let v = level === 'hard' ? 0 : rnd(6);
    if (c.c === 'w') v += hand.length <= 2 ? (level === 'hard' ? 14 : 6) : (level === 'hard' ? -34 : -22);
    else v += cnt[c.c] * (level === 'hard' ? 3 : 2) + pts(id) / 10;
    if ('sdrf'.includes(c.v)) v += nxt.hand.length <= 2 ? (level === 'hard' ? 42 : 28) : (level === 'hard' ? 10 : 6);
    if (c.v === 'f' && hasColor) v -= level === 'hard' ? 24 : 12;
    if (level === 'hard' && c.c !== 'w' && cnt[c.c] === 1 && hand.length > 3) v -= 4;
    return v;
  };
  const id = can.reduce((a, b) => score(b) > score(a) ? b : a);
  return !play(s, pid, id, col, level === 'hard' || rnd(100) < 88);
};

// ---------- Har bir o'yinchiga ko'rinadigan holat ----------
export const view = (s, pid, online) => {
  const g = s.g, me = P(s, pid), live = g && s.phase !== 'lobby';
  const out = {
    t: 'st', code: s.code, phase: s.phase, host: s.host, rules: s.rules, me: pid, spectator: pid === '__spectator__', tournament: !!s.tournament, challenge: !!s.challenge, matchmaking: !!s.matchmaking, seq: s.seq, evId: s.evId, ev: s.ev,
    winner: s.winner, gain: s.gain, mw: s.matchWinner, target: TARGET,
    players: s.players.map(p => ({ id: p.id, name: p.name, av: p.av, n: p.hand.length, wins: p.wins, pts: p.pts, on: !!p.bot || online.has(p.id), offlineFor: p.disconnectedAt ? Math.max(0, Math.ceil((Date.now() - p.disconnectedAt) / 1000)) : 0, offlineUntil: p.disconnectedAt ? p.disconnectedAt + 30_000 : 0, bot: !!p.bot, w: !!p.w })),
    hand: me ? me.hand : [],
    g: live ? {
      top: g.disc[g.disc.length - 1], pile: g.disc.slice(-6), color: g.color, turn: curId(s), dir: g.dir, pend: g.pend, pk: g.pk,
      drew: g.drew != null && curId(s) === pid ? g.drew : null, deck: g.deck.length,
      chal: g.chal ? { by: g.chal.by, to: g.chal.to } : null, uno: g.uno ? g.uno.p : null,
      can: playable(s, pid), order: g.order
    } : null
  };
  if (s.phase === 'over') out.rest = Object.fromEntries(s.players.map(p => [p.id, p.hand.reduce((a, id) => a + pts(id), 0)]));
  return out;
};
