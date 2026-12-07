/** Queue matching policy: prefer close ratings, relax gradually as people wait. */
export const QUEUE_TTL_MS = 3 * 60_000;
export const MATCH_ROOM_TTL_MS = 90_000;
export const HEARTBEAT_INTERVAL_MS = 25_000;

export function allowedRatingGap(waitMs) {
  return Math.min(800, 150 + Math.floor(Math.max(0, waitMs) / 15_000) * 100);
}

export function choosePair(queue, now = Date.now()) {
  const rows = queue
    .filter(x => Number.isSafeInteger(Number(x.user_id)) && Number(x.user_id) > 0)
    .sort((a, b) => Number(a.created) - Number(b.created));
  let best = null;
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i];
    for (let j = i + 1; j < rows.length; j++) {
      const b = rows[j];
      const waited = Math.max(now - Number(a.created), now - Number(b.created));
      const gap = Math.abs(Number(a.rating || 1000) - Number(b.rating || 1000));
      if (gap > allowedRatingGap(waited)) continue;
      const candidate = { a, b, gap, created: Math.max(Number(a.created), Number(b.created)) };
      if (!best || candidate.gap < best.gap || (candidate.gap === best.gap && candidate.created < best.created)) best = candidate;
    }
  }
  return best ? [best.a, best.b] : null;
}

export const lifecycle = Object.freeze({
  disconnectGraceMs: 30_000,
  emptyRoomGraceMs: 10_000,
  // Clients send an application heartbeat every 25s. 45s tolerates one
  // delayed heartbeat while still detecting a dead transport promptly.
  heartbeatTimeoutMs: 45_000,
  initialRoomTtlMs: 5 * 60_000,
  lobbyIdleTtlMs: 10 * 60_000,
  gameIdleTtlMs: 20 * 60_000,
  resultsIdleTtlMs: 5 * 60_000,
  matchmakingRoomTtlMs: MATCH_ROOM_TTL_MS,
});

export function heartbeatExpired(lastSeen, now = Date.now(), timeout = lifecycle.heartbeatTimeoutMs) {
  return Number.isFinite(Number(lastSeen)) && Number(lastSeen) > 0 && now - Number(lastSeen) >= timeout;
}

export function roomIdleWindow(phase) {
  if (phase === 'play') return lifecycle.gameIdleTtlMs;
  if (phase === 'over') return lifecycle.resultsIdleTtlMs;
  return lifecycle.lobbyIdleTtlMs;
}

// A room-setup deadline is only live while the random match is still in lobby.
// Keeping an already-passed deadline after play starts would cause a 1s alarm loop.
export function matchmakingSetupDeadline(matchmaking, phase) {
  if (!matchmaking || phase !== 'lobby') return 0;
  const deadline = Number(matchmaking.expires);
  return Number.isFinite(deadline) && deadline > 0 ? deadline : 0;
}
