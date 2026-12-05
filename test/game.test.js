import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/game.js';

function state({ stack = false, hands, top = 0, color = 'r', deck = Array.from({ length: 40 }, (_, i) => 60 + i) } = {}) {
  const s = G.create('TEST');
  s.rules.stack = stack;
  s.players = hands.map(([id, hand]) => ({
    id,
    tok: id,
    name: id.toUpperCase(),
    av: G.AV[0],
    hand: [...hand],
    uno: false,
    wins: 0
  }));
  s.host = s.players[0].id;
  s.phase = 'play';
  s.g = {
    deck: [...deck], disc: [top], color, turn: 0, dir: 1,
    pend: 0, pk: null, drew: null, unoCall: null, unoMissed: null, challenge: null, pendingWinner: null,
    order: s.players.map(p => p.id)
  };
  return s;
}

test('standard deck contains 108 cards with four colours and eight wild cards', () => {
  assert.equal(Array.from({ length: 108 }, (_, i) => G.info(i)).length, 108);
  assert.deepEqual(G.info(0), { c: 'r', v: '0' });
  assert.deepEqual(G.info(23), { c: 'r', v: 'd' });
  assert.deepEqual(G.info(100), { c: 'w', v: 'w' });
  assert.deepEqual(G.info(107), { c: 'w', v: 'f' });
  assert.equal(G.info(108), null);
});

test('new round deals seven cards to each player and opens on a number card', () => {
  const s = G.create('ABCD');
  s.players = ['a', 'b', 'c'].map((id, i) => ({ id, tok: id, name: id, av: G.AV[i], hand: [], uno: false, wins: 0 }));
  assert.equal(G.start(s), true);
  assert.equal(s.phase, 'play');
  assert.deepEqual(s.players.map(p => p.hand.length), [7, 7, 7]);
  assert.match(G.info(s.g.disc[0]).v, /^[0-9]$/);
  assert.equal(s.g.deck.length, 86);
});

test('UNO call is required and opponents can catch a missed call before their move', () => {
  const s = state({ hands: [['a', [1, 2]], ['b', [25]]] });
  assert.equal(G.play(s, 'a', 1), null);
  assert.equal(s.players[0].hand.length, 1, 'the player keeps one card until caught');
  assert.equal(s.g.unoMissed, 'a');
  assert.equal(G.catchUno(s, 'b'), null);
  assert.equal(s.players[0].hand.length, 3, 'a successful catch adds two cards');
  assert.equal(s.g.unoMissed, null);

  const uncaught = state({ hands: [['a', [1, 2]], ['b', [26, 27, 28]]] });
  assert.equal(G.play(uncaught, 'a', 1), null);
  assert.equal(G.play(uncaught, 'b', 26), null);
  assert.equal(uncaught.g.unoMissed, null, 'the catch window closes when the next player moves');

  const called = state({ hands: [['a', [1, 2]], ['b', [25]]] });
  assert.equal(G.markUnoCall(called, 'a'), null);
  assert.equal(G.play(called, 'a', 1), null);
  assert.equal(called.players[0].hand.length, 1);
  assert.equal(called.players[0].uno, true);
  assert.equal(called.g.unoMissed, null);
});

test('a +2 makes the next player draw two and lose the turn in classic mode', () => {
  const s = state({ hands: [['a', [23, 5]], ['b', [25, 26]]] });
  assert.equal(G.play(s, 'a', 23), null);
  assert.equal(s.players[1].hand.length, 4);
  assert.equal(G.curId(s), 'a', 'two-player +2 skips the next player');
});

test('two-player Reverse changes direction and gives the same player another turn', () => {
  const s = state({ hands: [['a', [21, 5]], ['b', [25, 26]]] });
  assert.equal(G.play(s, 'a', 21), null);
  assert.equal(s.g.dir, -1);
  assert.equal(G.curId(s), 'a');
});

test('a successful +4 challenge makes the offender draw four and keeps challenger turn', () => {
  const s = state({ hands: [['a', [104, 9]], ['b', [25, 26]]] });
  assert.equal(G.markUnoCall(s, 'a'), null);
  assert.equal(G.play(s, 'a', 104, 'b'), null);
  assert.equal(s.g.challenge.legal, false, 'red card remained in offender hand');
  assert.equal(G.curId(s), 'b');
  assert.equal(G.challengeDrawFour(s, 'b'), null);
  assert.equal(s.players[0].hand.length, 5);
  assert.equal(G.curId(s), 'b');
  assert.equal(s.g.challenge, null);
});

test('an unsuccessful +4 challenge makes the challenger draw six and lose the turn', () => {
  const s = state({ hands: [['a', [104, 25]], ['b', [26, 27]]] });
  assert.equal(G.markUnoCall(s, 'a'), null);
  assert.equal(G.play(s, 'a', 104, 'g'), null);
  assert.equal(s.g.challenge.legal, true);
  assert.equal(G.challengeDrawFour(s, 'b'), null);
  assert.equal(s.players[1].hand.length, 8);
  assert.equal(G.curId(s), 'a');
});

test('accepting +4 draws four and passes the turn', () => {
  const s = state({ hands: [['a', [104, 25]], ['b', [26, 27]]] });
  assert.equal(G.markUnoCall(s, 'a'), null);
  assert.equal(G.play(s, 'a', 104, 'y'), null);
  assert.equal(G.acceptDrawFour(s, 'b'), null);
  assert.equal(s.players[1].hand.length, 6);
  assert.equal(G.curId(s), 'a');
});


test('a final +4 can still be accepted before the round is awarded', () => {
  const s = state({ hands: [['a', [104]], ['b', [25, 26]]] });
  assert.equal(G.play(s, 'a', 104, 'g'), null);
  assert.equal(s.phase, 'play', 'the round stays open during the +4 response');
  assert.equal(s.g.pendingWinner, 'a');
  assert.equal(G.curId(s), 'b');
  assert.equal(G.acceptDrawFour(s, 'b'), null);
  assert.equal(s.players[1].hand.length, 6);
  assert.equal(s.phase, 'over');
  assert.equal(s.winner, 'a');
  assert.equal(s.players[0].wins, 1);
});

test('an unsuccessful challenge to a final +4 gives the challenger six and awards the round', () => {
  const s = state({ hands: [['a', [104]], ['b', [25, 26]]] });
  assert.equal(G.play(s, 'a', 104, 'g'), null);
  assert.equal(G.challengeDrawFour(s, 'b'), null);
  assert.equal(s.players[1].hand.length, 8);
  assert.equal(s.phase, 'over');
  assert.equal(s.winner, 'a');
  assert.equal(s.players[0].wins, 1);
});

test('stacking is off by default and when enabled only the same draw type stacks', () => {
  const classic = G.create('A');
  assert.equal(classic.rules.stack, false);

  const s = state({ stack: true, hands: [['a', [23, 5]], ['b', [48, 107, 25]]] });
  assert.equal(G.play(s, 'a', 23), null);
  assert.equal(s.g.pend, 2);
  assert.equal(G.canPlay(s, 'b', 48), true, 'matching +2 can stack');
  assert.equal(G.canPlay(s, 'b', 107), false, '+4 cannot stack on +2');
  assert.equal(G.canPlay(s, 'b', 25), false, 'non-draw card cannot evade pending penalty');
});


test('the +4 challenge result is hidden from every client view', () => {
  const s = state({ hands: [['a', [104, 9]], ['b', [25, 26]]] });
  assert.equal(G.markUnoCall(s, 'a'), null);
  assert.equal(G.play(s, 'a', 104, 'b'), null);
  const view = G.view(s, 'b', new Set(['a', 'b']));
  assert.deepEqual(view.g.challenge, { offender: 'a', target: 'b', color: 'r' });
  assert.equal(Object.hasOwn(view.g.challenge, 'legal'), false);
});


test('finishing a hand records a round win', () => {
  const s = state({ hands: [['a', [1]], ['b', [25, 26]]] });
  assert.equal(G.play(s, 'a', 1), null);
  assert.equal(s.phase, 'over');
  assert.equal(s.winner, 'a');
  assert.equal(s.players[0].wins, 1);
});
