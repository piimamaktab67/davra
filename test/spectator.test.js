import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/game.js';

test('tomoshabin rejimi: o‘yinchi qo‘liga kirish imkoni berilmaydi', () => {
  const s = G.create('WATCH');
  s.players.push({ id:'p1', tok:'tg1001', name:'Player One', av:'🦊', hand:[1,2,3], wins:0, pts:0 });
  s.players.push({ id:'p2', tok:'tg1002', name:'Player Two', av:'🐼', hand:[4,5,6,7], wins:0, pts:0 });
  s.host = 'p1';
  const view = G.view(s, '__spectator__', new Set(['p1','p2']));
  assert.equal(view.spectator, true);
  assert.deepEqual(view.hand, []);
  assert.equal(view.players[0].n, 3);
  assert.equal('tok' in view.players[0], false);
  assert.equal('hand' in view.players[0], false);
});
