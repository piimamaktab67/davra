// Davra — o'yin qoidalari (server tomonda ishlaydi, shuning uchun aldab bo'lmaydi)
const C = 'rygb';
export const AV = ['🦊', '🐼', '🦁', '🐸', '🐙', '🦄', '🐯', '🐵'];
export const info = id => { if (id >= 100) return { c: 'w', v: id < 104 ? 'w' : 'f' }; const r = id % 25; return { c: C[(id / 25) | 0], v: r == 0 ? '0' : r < 19 ? String(1 + ((r - 1) >> 1)) : 'ssrrdd'[r - 19] }; };
const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const create = code => ({ code, phase: 'lobby', host: null, players: [], rules: { stack: true }, g: null, winner: null, seq: 0, ev: [] });
export const P = (s, id) => s.players.find(p => p.id === id);
export const curId = s => s.g.order[s.g.turn];
const nx = (g, k = 1) => (((g.turn + g.dir * k) % g.order.length) + g.order.length) % g.order.length;
const take = (s, p, n) => { const g = s.g, got = []; while (n-- > 0) { if (!g.deck.length) { if (g.disc.length < 2) break; const t = g.disc.pop(); g.deck = shuf(g.disc); g.disc = [t]; } got.push(g.deck.pop()); } p.hand.push(...got); return got; };
export const ok = (s, id) => { const g = s.g, c = info(id), t = info(g.disc[g.disc.length - 1]); if (g.drew != null && id !== g.drew) return false; if (g.pend) return s.rules.stack && c.v === g.pk; return c.c === 'w' || c.c === g.color || (t.c !== 'w' && c.v === t.v); };
export const start = s => {
  s.players.forEach(p => p.hand = []);
  const g = s.g = { deck: shuf([...Array(108).keys()]), disc: [], color: 'r', turn: 0, dir: 1, pend: 0, pk: null, drew: null, order: s.players.map(p => p.id) };
  s.players.forEach(p => take(s, p, 7));
  let t; for (;;) { t = g.deck.pop(); if (/\d/.test(info(t).v)) break; g.deck.unshift(t); }
  g.disc.push(t); g.color = info(t).c; g.turn = rnd(g.order.length); s.phase = 'play'; s.winner = null; s.ev = [];
};
export const play = (s, pid, id, color, uno) => {
  const g = s.g, p = P(s, pid);
  if (s.phase !== 'play' || curId(s) !== pid || !p.hand.includes(id) || !ok(s, id)) return 'Bu kartani hozir tashlab bo\'lmaydi';
  const c = info(id); if (c.c === 'w' && !C.includes(color)) return 'Rangni tanlang';
  p.hand.splice(p.hand.indexOf(id), 1); g.disc.push(id); g.drew = null; g.color = c.c === 'w' ? color : c.c;
  const ev = s.ev = [{ k: 'p', p: pid, c: id }]; let step = 1;
  if (c.v === 's') { step = 2; ev.push({ k: 'skip', p: g.order[nx(g)] }); }
  if (c.v === 'r') { g.dir *= -1; ev.push({ k: 'rev' }); if (g.order.length === 2) step = 2; }
  if (c.v === 'd' || c.v === 'f') { const n = c.v === 'd' ? 2 : 4; if (s.rules.stack) { g.pend += n; g.pk = c.v; } else { const v = P(s, g.order[nx(g)]); const got = take(s, v, n); ev.push({ k: 'draw', p: v.id, n: got.length, pen: 1 }); step = 2; } }
  if (!p.hand.length) {
    if (g.pend) { const v = P(s, g.order[nx(g)]); const got = take(s, v, g.pend); ev.push({ k: 'draw', p: v.id, n: got.length, pen: 1 }); g.pend = 0; g.pk = null; }
    p.wins++; s.phase = 'over'; s.winner = pid; ev.push({ k: 'win', p: pid }); return null;
  }
  if (p.hand.length === 1 && !uno) { take(s, p, 2); ev.push({ k: 'pen', p: pid }); }
  g.turn = nx(g, step); return null;
};
export const draw = (s, pid) => {
  const g = s.g, p = P(s, pid);
  if (s.phase !== 'play' || curId(s) !== pid || g.drew != null) return 'Hozir tortib bo\'lmaydi';
  s.ev = [];
  if (g.pend) { const got = take(s, p, g.pend); s.ev.push({ k: 'draw', p: pid, n: got.length, pen: 1 }); g.pend = 0; g.pk = null; g.turn = nx(g); return null; }
  const got = take(s, p, 1); s.ev.push({ k: 'draw', p: pid, n: got.length });
  if (got.length && ok(s, got[0])) g.drew = got[0]; else g.turn = nx(g);
  return null;
};
export const pass = (s, pid) => { const g = s.g; if (s.phase !== 'play' || curId(s) !== pid || g.drew == null) return 'Hozir o\'tkazib bo\'lmaydi'; g.drew = null; s.ev = []; g.turn = nx(g); return null; };
export const skip = s => { const g = s.g, p = P(s, curId(s)); s.ev = []; g.drew = null; if (g.pend) { const got = take(s, p, g.pend); s.ev.push({ k: 'draw', p: p.id, n: got.length, pen: 1 }); g.pend = 0; g.pk = null; } g.turn = nx(g); };
export const view = (s, pid, online) => {
  const g = s.g, me = P(s, pid), live = g && s.phase !== 'lobby';
  return { t: 'st', code: s.code, phase: s.phase, host: s.host, rules: s.rules, me: pid, seq: s.seq, ev: s.ev, winner: s.winner,
    players: s.players.map(p => ({ id: p.id, name: p.name, av: p.av, n: p.hand.length, wins: p.wins, on: online.has(p.id) })),
    hand: me ? me.hand : [],
    g: live ? { top: g.disc[g.disc.length - 1], color: g.color, turn: curId(s), dir: g.dir, pend: g.pend, pk: g.pk, drew: g.drew != null && curId(s) === pid ? g.drew : null, deck: g.deck.length } : null };
};
