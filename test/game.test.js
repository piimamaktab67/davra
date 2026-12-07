// Qoidalar testi: `npm test` (Node 20+). Server kodini o'zgartirgandan keyin ishga tushiring.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/game.js';

const mk = (n, rules = {}) => {
  const s = G.create('TEST'); Object.assign(s.rules, rules);
  for (let i = 0; i < n; i++) s.players.push({ id: 'p' + i, tok: 't' + i, name: 'P' + i, av: '🦊', hand: [], wins: 0, pts: 0 });
  s.host = 'p0'; G.start(s); return s;
};
const total = s => s.g.deck.length + s.g.disc.length + s.players.reduce((a, p) => a + p.hand.length, 0);
// id yasash: rang (r,y,g,b), qiymat
const R = { r: 0, y: 25, g: 50, b: 75 };
const num = (c, v) => R[c] + (v === 0 ? 0 : 2 * v - 1);
const SK = c => R[c] + 19, RV = c => R[c] + 21, D2 = c => R[c] + 23, W = 100, W4 = 104;
// Aniq vaziyat: turn = p0, tepada top, p0 qo'lida hand
const setup = (s, { top, color, hand, other }) => {
  const g = s.g; g.turn = g.order.indexOf('p0'); g.dir = 1; g.disc = [top]; g.color = color ?? G.info(top).c;
  g.pend = 0; g.pk = null; g.drew = null; g.uno = null; g.chal = null;
  s.players[0].hand = hand; if (other) s.players[1].hand = other;
};

test('kartalar: 108 ta, to\'g\'ri taqsimot', () => {
  const cnt = {}; for (let i = 0; i < 108; i++) { const c = G.info(i), k = c.c + c.v; cnt[k] = (cnt[k] || 0) + 1; }
  for (const c of 'rygb') { assert.equal(cnt[c + '0'], 1); for (let v = 1; v <= 9; v++) assert.equal(cnt[c + v], 2); for (const v of 'srd') assert.equal(cnt[c + v], 2); }
  assert.equal(cnt.ww, 4); assert.equal(cnt.wf, 4);
});

test('boshlash: har kimga 7 ta karta, birinchi karta rang tanlash emas', () => {
  for (let n = 2; n <= 10; n++) for (let i = 0; i < 30; i++) {
    const s = mk(n); assert.equal(total(s), 108);
    assert.notEqual(G.info(s.g.disc[0]).c, 'w');
    const base = s.players.map(p => p.hand.length);
    assert.ok(base.every(x => x === 7 || x === 9), 'faqat +2 bilan boshlanganda 9 bo\'lishi mumkin');
  }
});

test('tashlash: rangi yoki belgisi mos kelishi kerak', () => {
  const s = mk(3); setup(s, { top: num('r', 5), hand: [num('r', 1), num('b', 5), num('b', 3), W] });
  assert.deepEqual(G.playable(s, 'p0').sort(), [num('r', 1), num('b', 5), W].sort());
  assert.match(G.play(s, 'p0', num('b', 3), null, false), /tashlab bo'lmaydi/);
  assert.equal(G.play(s, 'p0', num('b', 5), null, false), null);
  assert.equal(s.g.color, 'b'); assert.equal(s.g.turn, 1);
});

test('rang tanlash: rang berilmasa xato', () => {
  const s = mk(3); setup(s, { top: num('r', 5), hand: [W, num('r', 1), num('r', 2)] });
  assert.match(G.play(s, 'p0', W, null, false), /Rangni tanlang/);
  assert.equal(G.play(s, 'p0', W, 'g', false), null); assert.equal(s.g.color, 'g');
});

test('skip: keyingi o\'yinchi o\'tkazib yuboriladi; 2 kishida o\'zi yana yuradi', () => {
  let s = mk(4); setup(s, { top: num('r', 5), hand: [SK('r'), num('r', 1), num('r', 2)] });
  G.play(s, 'p0', SK('r'), null, false); assert.equal(s.g.turn, 2);
  s = mk(2); setup(s, { top: num('r', 5), hand: [SK('r'), num('r', 1), num('r', 2)] });
  G.play(s, 'p0', SK('r'), null, false); assert.equal(s.g.turn, 0);
});

test('reverse: yo\'nalish almashadi; 2 kishida skip kabi', () => {
  let s = mk(4); setup(s, { top: num('r', 5), hand: [RV('r'), num('r', 1), num('r', 2)] });
  G.play(s, 'p0', RV('r'), null, false); assert.equal(s.g.dir, -1); assert.equal(s.g.turn, 3);
  s = mk(2); setup(s, { top: num('r', 5), hand: [RV('r'), num('r', 1), num('r', 2)] });
  G.play(s, 'p0', RV('r'), null, false); assert.equal(s.g.turn, 0);
});

test('+2 (ustiga qo\'yishsiz): keyingisi 2 ta oladi va navbatdan o\'tadi', () => {
  const s = mk(3); setup(s, { top: num('r', 5), hand: [D2('r'), num('r', 1), num('r', 2)], other: [num('y', 1)] });
  G.play(s, 'p0', D2('r'), null, false);
  assert.equal(s.players[1].hand.length, 3); assert.equal(s.g.turn, 2);
});

test('+2 ustiga +2: yoqilganda yig\'iladi, o\'chiq bo\'lsa ishlamaydi', () => {
  const s = mk(3, { stack: true }); setup(s, { top: num('r', 5), hand: [D2('r'), num('r', 1), num('r', 2)], other: [D2('y'), num('g', 1), num('g', 2)] });
  G.play(s, 'p0', D2('r'), null, false); assert.equal(s.g.pend, 2);
  assert.deepEqual(G.playable(s, 'p1'), [D2('y')]);
  assert.match(G.play(s, 'p1', num('g', 1), null, false), /tashlab bo'lmaydi/);
  G.play(s, 'p1', D2('y'), null, false); assert.equal(s.g.pend, 4);
  const before = s.players[2].hand.length; G.draw(s, 'p2');
  assert.equal(s.players[2].hand.length, before + 4); assert.equal(s.g.pend, 0); assert.equal(s.g.turn, 0);
});

test('+4: aldagan bo\'lsa e\'tiroz muvaffaqiyatli (u 4 ta oladi, e\'tirozchi yuradi)', () => {
  const s = mk(3, { chal: true }); setup(s, { top: num('r', 5), color: 'r', hand: [W4, num('r', 1), num('b', 2)], other: [num('y', 1), num('y', 2)] });
  assert.equal(G.play(s, 'p0', W4, 'b', false), null);
  assert.ok(s.g.chal.bad); assert.equal(s.g.turn, 1);
  assert.match(G.play(s, 'p1', num('y', 1), null, false), /javob bering/);
  const n0 = s.players[0].hand.length;
  assert.equal(G.challenge(s, 'p1'), null);
  assert.equal(s.players[0].hand.length, n0 + 4); assert.equal(s.players[1].hand.length, 2);
  assert.equal(s.g.turn, 1); assert.equal(s.g.chal, null);
});

test('+4: halol bo\'lsa e\'tirozchi 6 ta oladi va navbatdan o\'tadi', () => {
  const s = mk(3, { chal: true }); setup(s, { top: num('r', 5), color: 'r', hand: [W4, num('b', 1), num('b', 2)], other: [num('y', 1), num('y', 2)] });
  G.play(s, 'p0', W4, 'g', false); assert.equal(s.g.chal.bad, false);
  G.challenge(s, 'p1'); assert.equal(s.players[1].hand.length, 8); assert.equal(s.g.turn, 2);
});

test('+4: qabul qilinsa 4 ta olinadi, navbat o\'tadi', () => {
  const s = mk(3, { chal: true }); setup(s, { top: num('r', 5), color: 'r', hand: [W4, num('b', 1), num('b', 2)], other: [num('y', 1)] });
  G.play(s, 'p0', W4, 'g', false); G.accept(s, 'p1');
  assert.equal(s.players[1].hand.length, 5); assert.equal(s.g.turn, 2);
});

test('UNO: demasa ushlanadi (+2), aytsa xavfsiz, keyingi yurish oynani yopadi', () => {
  let s = mk(3); setup(s, { top: num('r', 5), hand: [num('r', 1), num('r', 2)], other: [num('y', 1), num('y', 2), num('y', 3)] });
  G.play(s, 'p0', num('r', 1), null, false); assert.equal(s.g.uno.p, 'p0');
  assert.equal(G.catchUno(s, 'p0'), 'Kech qoldingiz');
  assert.equal(G.catchUno(s, 'p2'), null); assert.equal(s.players[0].hand.length, 3);
  s = mk(3); setup(s, { top: num('r', 5), hand: [num('r', 1), num('r', 2)], other: [num('r', 3), num('y', 2), num('y', 3)] });
  G.play(s, 'p0', num('r', 1), null, true); assert.equal(s.g.uno, null);
  s = mk(3); setup(s, { top: num('r', 5), hand: [num('r', 1), num('r', 2)], other: [num('r', 3), num('y', 2), num('y', 3)] });
  G.play(s, 'p0', num('r', 1), null, false); assert.equal(G.callUno(s, 'p0'), null);
  s = mk(3); setup(s, { top: num('r', 5), hand: [num('r', 1), num('r', 2)], other: [num('r', 3), num('y', 2), num('y', 3)] });
  G.play(s, 'p0', num('r', 1), null, false); G.play(s, 'p1', num('r', 3), null, false);
  assert.equal(s.g.uno, null); assert.equal(G.catchUno(s, 'p2'), 'Kech qoldingiz');
});

test('tortish: mos kelsa tashlash yoki qoldirish mumkin, mos kelmasa navbat o\'tadi', () => {
  const s = mk(3); setup(s, { top: num('r', 5), hand: [num('b', 1)] });
  s.g.deck.push(num('r', 9)); G.draw(s, 'p0');
  assert.equal(s.g.drew, num('r', 9)); assert.equal(s.g.turn, 0);
  assert.deepEqual(G.playable(s, 'p0'), [num('r', 9)]);
  assert.equal(G.pass(s, 'p0'), null); assert.equal(s.g.turn, 1);
  setup(s, { top: num('r', 5), hand: [num('b', 1)] }); s.g.deck.push(num('g', 9)); G.draw(s, 'p0');
  assert.equal(s.g.drew, null); assert.equal(s.g.turn, 1);
});

test('g\'alaba va ochko: boshqalarning kartalari yig\'iladi', () => {
  const s = mk(3); setup(s, { top: num('r', 5), hand: [num('r', 1)], other: [num('y', 7), D2('y'), W4] });
  s.players[2].hand = [W, SK('g')];
  G.play(s, 'p0', num('r', 1), null, true);
  assert.equal(s.phase, 'over'); assert.equal(s.winner, 'p0');
  assert.equal(s.gain, 7 + 20 + 50 + 50 + 20); assert.equal(s.players[0].pts, s.gain);
});

test('+4 bilan g\'alaba: keyingi o\'yinchi 4 ta oladi va ochkoga kiradi', () => {
  const s = mk(3, { chal: true }); setup(s, { top: num('r', 5), hand: [W4], other: [num('y', 7)] });
  s.players[2].hand = [num('y', 1)];
  G.play(s, 'p0', W4, 'r', true); assert.equal(s.phase, 'over'); assert.equal(s.players[1].hand.length, 5);
});

test('500 ochkoga yetgan — match g\'olibi; keyingi boshlashda hisob nollanadi', () => {
  const s = mk(2); setup(s, { top: num('r', 5), hand: [num('r', 1)], other: [W4, W4, W4, W4, W4, W4, W4, W4, W4, W4] });
  s.players[0].pts = 120; G.play(s, 'p0', num('r', 1), null, true);
  assert.equal(s.matchWinner, 'p0'); G.start(s); assert.equal(s.matchWinner, null); assert.equal(s.players[0].pts, 0);
});

test('kartalar tugasa, tashlanganlar aralashadi', () => {
  const s = mk(2); setup(s, { top: num('r', 5), hand: [num('b', 1)] });
  s.g.disc = [1, 2, 3, num('r', 5)]; s.g.deck = []; const t = total(s);
  G.draw(s, 'p0'); assert.equal(total(s), t); assert.equal(s.g.disc.length, 1);
});

test('xato harakatlar holatni buzmaydi', () => {
  const s = mk(3); setup(s, { top: num('r', 5), hand: [num('r', 1), num('r', 2)] });
  const snap = JSON.stringify(s);
  for (const f of [() => G.play(s, 'p1', num('y', 1), null, false), () => G.draw(s, 'p1'), () => G.pass(s, 'p0'), () => G.accept(s, 'p0'), () => G.challenge(s, 'p0'), () => G.catchUno(s, 'p1'), () => G.callUno(s, 'p0'), () => G.play(s, 'p0', 999, null, false)])
    assert.equal(typeof f(), 'string');
  assert.equal(JSON.stringify(s), snap);
});

test('fuzz: botlar bilan 600 ta to\'liq o\'yin (hamma qoida kombinatsiyalari)', () => {
  let games = 0, steps = 0;
  for (let it = 0; it < 600; it++) {
    const n = 2 + (it % 9), rules = { stack: !!(it & 1), chal: !!(it & 2), match: true };
    const s = G.create('FUZZ'); Object.assign(s.rules, rules);
    for (let i = 0; i < n; i++) s.players.push({ id: 'p' + i, tok: 't' + i, name: 'P' + i, av: '🦊', hand: [], wins: 0, pts: 0, bot: true });
    G.start(s);
    for (let k = 0; k < 4000 && s.phase === 'play'; k++) {
      const cur = G.curId(s); assert.ok(G.P(s, cur));
      assert.ok(G.botAct(s, cur), 'bot harakat qilishi kerak'); steps++;
      assert.equal(total(s), 108, 'kartalar yo\'qolmasligi kerak');
      assert.ok(s.g.turn >= 0 && s.g.turn < n); assert.ok(s.g.pend >= 0);
      if (!s.rules.stack) assert.equal(s.g.pend, 0);
    }
    assert.equal(s.phase, 'over', 'o\'yin tugashi kerak'); games++;
    assert.ok(s.players.some(p => p.hand.length === 0));
  }
  console.log(`  ${games} o'yin, ${steps} harakat`);
});

test('bot qiyinligi: oson, o‘rtacha va qiyin rejimlar to‘liq raundni yakunlaydi', () => {
  for (const difficulty of ['easy', 'normal', 'hard']) {
    for (let round = 0; round < 8; round++) {
      const s = G.create('BOT-' + difficulty);
      for (let i = 0; i < 4; i++) s.players.push({ id: 'b' + i, tok: 'bot-' + i, name: 'Bot ' + i, av: '🐼', hand: [], wins: 0, pts: 0, bot: true });
      G.start(s);
      for (let k = 0; k < 4000 && s.phase === 'play'; k++) {
        const current = G.curId(s);
        assert.ok(G.botAct(s, current, difficulty), `${difficulty}: bot harakati bajarilishi kerak`);
        assert.equal(total(s), 108);
      }
      assert.equal(s.phase, 'over', `${difficulty}: raund yakunlanishi kerak`);
    }
  }
});

test('uzilgan 3+ o‘yinchi chiqarilganda qo‘lidagi kartalar kolodaga qaytadi va navbat saqlanadi', () => {
  const s = mk(4);
  // G.start randomizes the first turn; pin it here so the assertion tests
  // turn preservation rather than depending on random initial state.
  s.g.turn = s.g.order.indexOf('p0');
  const before = total(s);
  const result = G.removePlayer(s, 'p1');
  assert.equal(result.removed, true);
  assert.equal(s.players.some(p => p.id === 'p1'), false);
  assert.equal(s.g.order.includes('p1'), false);
  assert.equal(s.phase, 'play');
  assert.equal(total(s), before);
  assert.equal(G.curId(s), 'p0');
});

test('navbatdagi uzilgan o‘yinchi chiqarilganda navbat uning keyingi o‘yinchisiga o‘tadi', () => {
  const s = mk(4);
  s.g.turn = s.g.order.indexOf('p1');
  const result = G.removePlayer(s, 'p1');
  assert.equal(result.removed, true);
  assert.equal(G.curId(s), 'p2');
  assert.equal(s.g.order.length, 3);
});

test('2 o‘yinchili o‘yinda raqib 30 soniyalik uzilishdan keyin olib tashlansa qolgan o‘yinchi g‘olib bo‘ladi', () => {
  const s = mk(2);
  const result = G.removePlayer(s, 'p1');
  assert.equal(result.removed, true);
  assert.equal(result.winnerId, 'p0');
  assert.equal(s.phase, 'over');
  assert.equal(s.winner, 'p0');
  assert.equal(s.players.length, 1);
  assert.equal(s.players[0].wins, 1);
});

test('host chiqib ketganda xona hosti qolgan odamga o‘tadi', () => {
  const s = mk(3);
  const result = G.removePlayer(s, 'p0');
  assert.equal(result.removed, true);
  assert.equal(s.host, 'p1');
});
