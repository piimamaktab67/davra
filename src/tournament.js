export const TOURNAMENT_SIZES = Object.freeze([4, 8, 16]);

export function isTournamentCapacity(value) {
  return TOURNAMENT_SIZES.includes(Number(value));
}

export function normalizeTournamentCapacity(value, fallback = 8) {
  const n = Number(value);
  return TOURNAMENT_SIZES.includes(n) ? n : fallback;
}

export function tournamentCanStart(capacity, playerCount) {
  return TOURNAMENT_SIZES.includes(Number(capacity)) && Number(playerCount) === Number(capacity);
}

export function pairTournamentPlayers(players) {
  if (!Array.isArray(players) || players.length < 2 || players.length % 2 !== 0) {
    throw new TypeError('Turnir juft sonli ishtirokchilar bilan tuziladi');
  }
  return Array.from({ length: players.length / 2 }, (_, i) => ({
    slot: i + 1,
    p1: players[i * 2],
    p2: players[i * 2 + 1],
  }));
}
