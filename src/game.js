// Davra — server-authoritative UNO-style game rules.
// Card IDs: 0-99 are four 25-card colour suits; 100-107 are wild cards.
const COLORS = 'rygb';

export const AV = ['🦊', '🐼', '🦁', '🐸', '🐙', '🦄', '🐯', '🐵'];

export const info = id => {
  if (!Number.isInteger(id) || id < 0 || id >= 108) return null;
  if (id >= 100) return { c: 'w', v: id < 104 ? 'w' : 'f' };
  const r = id % 25;
  return {
    c: COLORS[(id / 25) | 0],
    v: r === 0 ? '0' : r < 19 ? String(1 + ((r - 1) >> 1)) : 'ssrrdd'[r - 19]
  };
};

const rnd = n => {
  const range = 0x1_0000_0000;
  const limit = range - (range % n);
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= limit);
  return a[0] % n;
};

const shuffle = cards => {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
};

export const create = code => ({
  code,
  phase: 'lobby',
  host: null,
  players: [],
  // Stacking is an optional house rule. It is OFF by default, as in classic UNO.
  rules: { stack: false, challenge: true },
  g: null,
  winner: null,
  seq: 0,
  ev: []
});

export const P = (s, id) => s.players.find(p => p.id === id);
export const curId = s => s.g?.order?.[s.g.turn] ?? null;

const nextIndex = (g, steps = 1) =>
  ((g.turn + g.dir * steps) % g.order.length + g.order.length) % g.order.length;
const nextId = (g, steps = 1) => g.order[nextIndex(g, steps)];

const take = (s, player, count) => {
  const g = s.g;
  const cards = [];
  while (count-- > 0) {
    if (!g.deck.length) {
      // Keep the visible top card; shuffle the rest back into the draw pile.
      if (g.disc.length < 2) break;
      const top = g.disc.pop();
      g.deck = shuffle(g.disc);
      g.disc = [top];
    }
    cards.push(g.deck.pop());
  }
  if (cards.length) {
    player.hand.push(...cards);
    player.uno = false;
  }
  return cards;
};

export const canPlay = (s, pid, id) => {
  const g = s.g;
  const player = P(s, pid);
  const c = info(id);
  if (!g || !player || !c || s.phase !== 'play' || curId(s) !== pid || g.challenge) return false;
  if (!player.hand.includes(id)) return false;
  if (g.drew != null && id !== g.drew) return false;
  if (g.pend) return !!s.rules.stack && c.v === g.pk;
  const top = info(g.disc[g.disc.length - 1]);
  return c.c === 'w' || c.c === g.color || (top && top.c !== 'w' && c.v === top.v);
};

const finishRound = (s, pid, events) => {
  const winner = P(s, pid);
  if (!winner) return;
  winner.wins = (winner.wins || 0) + 1;
  s.phase = 'over';
  s.winner = pid;
  s.g.pendingWinner = null;
  events.push({ k: 'win', p: pid });
};

export const start = s => {
  if (s.players.length < 2) return false;
  s.players.forEach(p => {
    p.hand = [];
    p.uno = false;
  });

  const g = s.g = {
    deck: shuffle([...Array(108).keys()]),
    disc: [],
    color: 'r',
    turn: 0,
    dir: 1,
    pend: 0,
    pk: null,
    drew: null,
    unoCall: null,
    unoMissed: null,
    challenge: null,
    pendingWinner: null,
    order: s.players.map(p => p.id)
  };

  s.players.forEach(p => take(s, p, 7));

  // Start on a number card. This avoids ambiguous opening-action handling
  // and keeps the first turn consistent across every room.
  let top;
  do {
    top = g.deck.pop();
    if (!/^[0-9]$/.test(info(top).v)) g.deck.unshift(top);
  } while (!/^[0-9]$/.test(info(top).v));

  g.disc.push(top);
  g.color = info(top).c;
  g.turn = rnd(g.order.length);
  s.phase = 'play';
  s.winner = null;
  delete s._unoWasCalled;
  s.ev = [{ k: 'start' }];
  return true;
};

export const callUno = (s, pid) => {
  const g = s.g;
  const p = P(s, pid);
  if (s.phase !== 'play' || !p || curId(s) !== pid || p.hand.length !== 2 || g.challenge) {
    return 'UNO! faqat navbatingizda, qo‘lingizda 2 ta karta qolganda aytiladi';
  }
  if (g.unoCall === pid) return null;
  g.unoMissed = null;
  g.unoCall = pid;
  s.ev = [{ k: 'unoCall', p: pid }];
  return null;
};

export const play = (s, pid, id, color) => {
  const g = s.g;
  const p = P(s, pid);
  const c = info(id);

  if (!canPlay(s, pid, id)) return 'Bu kartani hozir tashlab bo‘lmaydi';
  if (c.c === 'w' && !COLORS.includes(color)) return 'Rangni tanlang';

  const previousColor = g.color;
  const pendingBeforePlay = g.pend;
  g.unoMissed = null;
  p.hand.splice(p.hand.indexOf(id), 1);
  p.uno = false;
  g.disc.push(id);
  g.drew = null;
  g.unoCall = null;
  g.color = c.c === 'w' ? color : c.c;

  const ev = s.ev = [{ k: 'p', p: pid, c: id }];
  let step = 1;

  if (c.v === 's') {
    step = 2;
    ev.push({ k: 'skip', p: nextId(g) });
  } else if (c.v === 'r') {
    g.dir *= -1;
    ev.push({ k: 'rev' });
    // In a two-player game, Reverse behaves like Skip.
    if (g.order.length === 2) step = 2;
  }

  if (c.v === 'd' || c.v === 'f') {
    const penalty = c.v === 'd' ? 2 : 4;
    if (s.rules.stack) {
      g.pend += penalty;
      g.pk = c.v;
    } else if (c.v === 'd') {
      const target = P(s, nextId(g));
      const cards = take(s, target, penalty);
      ev.push({ k: 'draw', p: target.id, n: cards.length, pen: 1 });
      step = 2;
    } else {
      // The next player may accept the +4 or challenge it.
      const targetId = nextId(g);
      const legal = !p.hand.some(cardId => info(cardId)?.c === previousColor);
      g.challenge = { offender: pid, target: targetId, legal, color: previousColor };
    }
  }

  // A missed UNO call stays catchable until the next player begins an action.
  // This mirrors the real-game catch window instead of penalizing automatically.
  if (p.hand.length === 1) {
    if (s._unoWasCalled === pid) {
      p.uno = true;
    } else {
      g.unoMissed = pid;
      ev.push({ k: 'unoMissed', p: pid });
    }
  }
  delete s._unoWasCalled;

  if (!p.hand.length) {
    // A final +4 remains challengeable. The round is decided only after the
    // next player accepts it or makes an unsuccessful challenge.
    if (c.v === 'f' && !s.rules.stack) {
      g.pendingWinner = pid;
      g.turn = nextIndex(g, step);
      return null;
    }

    // A final +2 (or a stacked draw card) still resolves its penalty first.
    if (c.v === 'd' || c.v === 'f') {
      const target = P(s, nextId(g));
      const count = s.rules.stack ? pendingBeforePlay + (c.v === 'd' ? 2 : 4) : (c.v === 'd' ? 2 : 4);
      if (count > 0) {
        const cards = take(s, target, count);
        ev.push({ k: 'draw', p: target.id, n: cards.length, pen: 1 });
      }
    }
    g.pend = 0;
    g.pk = null;
    g.challenge = null;
    finishRound(s, pid, ev);
    return null;
  }

  g.turn = nextIndex(g, step);
  return null;
};

// Record the explicit UNO call for the action immediately following it.
// This is kept separately from the visible one-card status.
export const markUnoCall = (s, pid) => {
  const err = callUno(s, pid);
  if (!err) s._unoWasCalled = pid;
  return err;
};

export const draw = (s, pid) => {
  const g = s.g;
  const p = P(s, pid);
  if (s.phase !== 'play' || !p || curId(s) !== pid || g.drew != null || g.challenge) return 'Hozir karta tortib bo‘lmaydi';

  s.ev = [];
  g.unoCall = null;
  g.unoMissed = null;
  delete s._unoWasCalled;

  if (g.pend) {
    const cards = take(s, p, g.pend);
    s.ev.push({ k: 'draw', p: pid, n: cards.length, pen: 1 });
    g.pend = 0;
    g.pk = null;
    g.turn = nextIndex(g);
    return null;
  }

  const cards = take(s, p, 1);
  s.ev.push({ k: 'draw', p: pid, n: cards.length });
  if (cards.length && canPlay(s, pid, cards[0])) {
    g.drew = cards[0];
  } else {
    g.turn = nextIndex(g);
  }
  return null;
};

export const pass = (s, pid) => {
  const g = s.g;
  if (s.phase !== 'play' || curId(s) !== pid || g.drew == null || g.challenge) return 'Hozir navbatni o‘tkazib bo‘lmaydi';
  g.drew = null;
  g.unoCall = null;
  g.unoMissed = null;
  delete s._unoWasCalled;
  s.ev = [];
  g.turn = nextIndex(g);
  return null;
};

export const catchUno = (s, pid) => {
  const g = s.g;
  if (s.phase !== 'play' || !g?.unoMissed || g.unoMissed === pid || !P(s, pid)) {
    return 'Hozir UNO demagan o‘yinchini ushlab qolib bo‘lmaydi';
  }
  const offender = P(s, g.unoMissed);
  const offenderId = offender.id;
  const cards = take(s, offender, 2);
  offender.uno = false;
  g.unoMissed = null;
  s.ev = [{ k: 'catchUno', p: pid, offender: offenderId, n: cards.length }];
  return null;
};

export const acceptDrawFour = (s, pid) => {
  const g = s.g;
  if (s.phase !== 'play' || !g.challenge || g.challenge.target !== pid || curId(s) !== pid) return 'Hozir +4 ni qabul qilib bo‘lmaydi';
  const { offender } = g.challenge;
  const p = P(s, pid);
  const pendingWinner = g.pendingWinner;
  g.unoMissed = null;
  const cards = take(s, p, 4);
  g.challenge = null;
  s.ev = [{ k: 'draw', p: pid, n: cards.length, pen: 1 }, { k: 'accept4', p: pid, offender }];
  if (pendingWinner) finishRound(s, pendingWinner, s.ev);
  else g.turn = nextIndex(g);
  return null;
};

export const challengeDrawFour = (s, pid) => {
  const g = s.g;
  if (s.phase !== 'play' || !g.challenge || g.challenge.target !== pid || curId(s) !== pid) return 'Hozir +4 ga e’tiroz bildira olmaysiz';

  const { offender, legal } = g.challenge;
  const challenger = P(s, pid);
  g.unoMissed = null;
  const offenderPlayer = P(s, offender);
  g.challenge = null;

  if (legal) {
    const cards = take(s, challenger, 6);
    s.ev = [{ k: 'draw', p: pid, n: cards.length, pen: 1 }, { k: 'challenge', p: pid, offender, success: false }];
    if (g.pendingWinner) finishRound(s, g.pendingWinner, s.ev);
    else g.turn = nextIndex(g);
  } else {
    const cards = take(s, offenderPlayer, 4);
    // A successful challenge lets the challenger keep the turn. If the +4
    // was played as the last card, the offender must take four and stay in.
    g.pendingWinner = null;
    s.ev = [{ k: 'draw', p: offender, n: cards.length, pen: 1 }, { k: 'challenge', p: pid, offender, success: true }];
  }
  return null;
};

// Host may skip a disconnected player's turn. Pending penalties and an
// unanswered +4 are resolved as accepted, so a room cannot become stuck.
export const skip = s => {
  const g = s.g;
  const pid = curId(s);
  const p = P(s, pid);
  s.ev = [];
  g.drew = null;
  g.unoCall = null;
  g.unoMissed = null;
  delete s._unoWasCalled;

  if (g.challenge) {
    const pendingWinner = g.pendingWinner;
    const cards = take(s, p, 4);
    s.ev.push({ k: 'draw', p: pid, n: cards.length, pen: 1 }, { k: 'accept4', p: pid, offender: g.challenge.offender });
    g.challenge = null;
    if (pendingWinner) {
      finishRound(s, pendingWinner, s.ev);
      return;
    }
  } else if (g.pend) {
    const cards = take(s, p, g.pend);
    s.ev.push({ k: 'draw', p: pid, n: cards.length, pen: 1 });
    g.pend = 0;
    g.pk = null;
  }

  g.turn = nextIndex(g);
};

export const view = (s, pid, online) => {
  const g = s.g;
  const me = P(s, pid);
  const live = g && s.phase !== 'lobby';
  return {
    t: 'st',
    code: s.code,
    phase: s.phase,
    host: s.host,
    rules: s.rules,
    me: pid,
    seq: s.seq,
    ev: s.ev,
    winner: s.winner,
    players: s.players.map(p => ({
      id: p.id,
      name: p.name,
      av: p.av,
      n: p.hand.length,
      uno: !!p.uno,
      wins: p.wins,
      on: online.has(p.id)
    })),
    hand: me ? me.hand : [],
    g: live ? {
      top: g.disc[g.disc.length - 1],
      color: g.color,
      turn: curId(s),
      dir: g.dir,
      pend: g.pend,
      pk: g.pk,
      drew: g.drew != null && curId(s) === pid ? g.drew : null,
      deck: g.deck.length,
      challenge: g.challenge ? {
        offender: g.challenge.offender,
        target: g.challenge.target,
        color: g.challenge.color
      } : null,
      unoCall: g.unoCall,
      unoMissed: g.unoMissed
    } : null
  };
};
