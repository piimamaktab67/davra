import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedRatingGap, choosePair, heartbeatExpired, lifecycle, QUEUE_TTL_MS, MATCH_ROOM_TTL_MS, matchmakingSetupDeadline, roomIdleWindow } from '../src/matchmaking.js';

test('matchmaking rating tolerance grows gradually with queue wait', () => {
  assert.equal(allowedRatingGap(0), 150);
  assert.equal(allowedRatingGap(14_999), 150);
  assert.equal(allowedRatingGap(15_000), 250);
  assert.equal(allowedRatingGap(30_000), 350);
  assert.equal(allowedRatingGap(1_000_000), 800);
});

test('pairing prefers close ratings and does not match beyond current tolerance', () => {
  const now = 100_000;
  const queue = [
    { user_id: 1, rating: 1000, created: now - 2_000 },
    { user_id: 2, rating: 1200, created: now - 1_000 },
    { user_id: 3, rating: 1080, created: now - 1_000 },
  ];
  const pair = choosePair(queue, now);
  assert.deepEqual(pair.map(x => Number(x.user_id)), [1, 3]);
  assert.equal(choosePair([
    { user_id: 1, rating: 1000, created: now },
    { user_id: 2, rating: 1300, created: now },
  ], now), null);
});

test('long-waiting queue can match wider rating gap without exceeding cap', () => {
  const now = 1_000_000;
  const pair = choosePair([
    { user_id: 1, rating: 1000, created: now - 60_000 },
    { user_id: 2, rating: 1450, created: now - 60_000 },
  ], now);
  assert.ok(pair);
  assert.equal(Math.abs(pair[0].rating - pair[1].rating), 450);
});

test('room lifecycle has explicit reconnect, empty-room, heartbeat and TTL windows', () => {
  assert.equal(lifecycle.disconnectGraceMs, 30_000);
  assert.equal(lifecycle.emptyRoomGraceMs, 10_000);
  assert.equal(lifecycle.heartbeatTimeoutMs, 45_000);
  assert.equal(lifecycle.initialRoomTtlMs, 5 * 60_000);
  assert.equal(lifecycle.lobbyIdleTtlMs, 10 * 60_000);
  assert.equal(lifecycle.gameIdleTtlMs, 20 * 60_000);
  assert.equal(lifecycle.resultsIdleTtlMs, 5 * 60_000);
  assert.equal(QUEUE_TTL_MS, 3 * 60_000);
  assert.equal(MATCH_ROOM_TTL_MS, 90_000);
});

test('heartbeat is expired only after timeout boundary', () => {
  assert.equal(heartbeatExpired(10_000, 54_999, 45_000), false);
  assert.equal(heartbeatExpired(10_000, 55_000, 45_000), true);
  assert.equal(heartbeatExpired(0, 99_000, 45_000), false);
});

test('match setup deadline is removed once the room leaves lobby to avoid 1s alarm loops', () => {
  const match = { expires: 90_000 };
  assert.equal(matchmakingSetupDeadline(match, 'lobby'), 90_000);
  assert.equal(matchmakingSetupDeadline(match, 'play'), 0);
  assert.equal(matchmakingSetupDeadline(match, 'over'), 0);
  assert.equal(matchmakingSetupDeadline(null, 'lobby'), 0);
});


test('idle room timeout is shorter for lobby/results and longer during a live game', () => {
  assert.equal(roomIdleWindow('lobby'), 10 * 60_000);
  assert.equal(roomIdleWindow('play'), 20 * 60_000);
  assert.equal(roomIdleWindow('over'), 5 * 60_000);
  assert.equal(roomIdleWindow('unknown'), 10 * 60_000);
});
