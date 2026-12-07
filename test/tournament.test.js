import test from 'node:test';
import assert from 'node:assert/strict';
import { isTournamentCapacity, normalizeTournamentCapacity, tournamentCanStart, pairTournamentPlayers } from '../src/tournament.js';

test('turnir sig‘imi faqat 4, 8 yoki 16 bo‘lishi mumkin', () => {
  assert.equal(normalizeTournamentCapacity(4), 4);
  assert.equal(normalizeTournamentCapacity(8), 8);
  assert.equal(normalizeTournamentCapacity(16), 16);
  assert.equal(normalizeTournamentCapacity(12), 8);
  assert.equal(normalizeTournamentCapacity('8'), 8);
  assert.equal(isTournamentCapacity(4), true);
  assert.equal(isTournamentCapacity('16'), true);
  assert.equal(isTournamentCapacity(12), false);
  assert.equal(isTournamentCapacity('invalid'), false);
});

test('turnir faqat belgilangan sig‘im to‘lganda boshlanadi', () => {
  for (const size of [4, 8, 16]) {
    assert.equal(tournamentCanStart(size, size), true);
    assert.equal(tournamentCanStart(size, size - 1), false);
    assert.equal(tournamentCanStart(size, size + 1), false);
  }
  assert.equal(tournamentCanStart(12, 12), false);
});

test('birinchi bosqichda ishtirokchilar tartib bilan juftlanadi', () => {
  const pairs = pairTournamentPlayers(['A', 'B', 'C', 'D']);
  assert.deepEqual(pairs, [
    { slot: 1, p1: 'A', p2: 'B' },
    { slot: 2, p1: 'C', p2: 'D' },
  ]);
  assert.throws(() => pairTournamentPlayers(['A', 'B', 'C']), /juft sonli/);
});
