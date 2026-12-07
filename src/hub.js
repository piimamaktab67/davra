import { DurableObject } from 'cloudflare:workers';
import { isTournamentCapacity, normalizeTournamentCapacity, tournamentCanStart, pairTournamentPlayers } from './tournament.js';
import { COSMETICS, getCosmetic, makeInvoicePayload, validateStarPayment, validateStarPreCheckout, STORE_TERMS_VERSION } from './store.js';
import { QUEUE_TTL_MS, MATCH_ROOM_TTL_MS, choosePair } from './matchmaking.js';

const DAY = 864e5;
const MAX_CLUB_MEMBERS = 30;
const ACHIEVEMENTS = {
  first_game: { title: 'Birinchi qadam', detail: 'Birinchi UNO o‘yinini yakunladingiz', xp: 20, icon: '🎴' },
  first_win: { title: 'Birinchi g‘alaba', detail: 'Birinchi g‘alabangizni qo‘lga kiritdingiz', xp: 30, icon: '🏆' },
  wins_5: { title: 'G‘alaba sari', detail: '5 ta g‘alaba', xp: 50, icon: '🔥' },
  games_10: { title: 'Faol o‘yinchi', detail: '10 ta o‘yinni yakunladingiz', xp: 40, icon: '⚡' },
  social_5: { title: 'Davraning yuragi', detail: '5 xil raqib bilan o‘ynadingiz', xp: 60, icon: '🤝' },
  first_referral: { title: 'Do‘st chaqiruvchi', detail: 'Taklif qilgan do‘stingiz ilk o‘yinini yakunladi', xp: 40, icon: '📨' },
  ref_3: { title: 'Davraning targ‘ibotchisi', detail: '3 ta taklif qilgan do‘stingiz o‘ynadi', xp: 60, icon: '📣' },
  ref_5: { title: 'Jamoa yig‘uvchi', detail: '5 ta taklif qilgan do‘stingiz o‘ynadi', xp: 90, icon: '🤝' },
  ref_10: { title: 'Davra elchisi', detail: '10 ta taklif qilgan do‘stingiz o‘ynadi', xp: 150, icon: '⭐' },
  ref_25: { title: 'Davra afsonasi', detail: '25 ta taklif qilgan do‘stingiz o‘ynadi', xp: 300, icon: '👑' },
  ref_50: { title: 'Davra legendasi', detail: '50 ta taklif qilgan do‘stingiz o‘ynadi', xp: 600, icon: '💎' },
  club_member: { title: 'Jamoaviy ruh', detail: 'Birinchi klubingizga qo‘shildingiz', xp: 25, icon: '🛡️' },
  tournament_win: { title: 'Turnir chempioni', detail: 'UNO turnirida g‘olib bo‘ldingiz', xp: 100, icon: '👑' },
};
const DAILY_TASKS = [
  { key: 'play1', title: 'Davrani boshlang', detail: '1 ta UNO o‘yinini yakunlang', metric: 'plays', target: 1, xp: 10, icon: '🎴' },
  { key: 'play3', title: 'Faol kun', detail: '3 ta UNO o‘yinini yakunlang', metric: 'plays', target: 3, xp: 20, icon: '⚡' },
  { key: 'win1', title: 'G‘alabaga erishing', detail: '1 ta o‘yinda g‘alaba qozoning', metric: 'wins', target: 1, xp: 15, icon: '🏆' },
];
const safeName = (s, max = 22) => String(s || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max);
const dayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const monthKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
const rand = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const makeCode = (len = 6) => { const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; const a = new Uint8Array(len); crypto.getRandomValues(a); return [...a].map(x => chars[x % chars.length]).join(''); };

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.q = (s, ...a) => ctx.storage.sql.exec(s, ...a).toArray();
    this.q('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT,username TEXT,lang TEXT,ref INTEGER,created INTEGER,seen INTEGER,games INTEGER DEFAULT 0)');
    this.q('CREATE TABLE IF NOT EXISTS chats(id INTEGER PRIMARY KEY,title TEXT,type TEXT,added INTEGER,active INTEGER DEFAULT 1)');
    for (const [name, definition] of [['banned', 'INTEGER DEFAULT 0'], ['uno_games', 'INTEGER DEFAULT 0'], ['wins', 'INTEGER DEFAULT 0'], ['ref_activated', 'INTEGER DEFAULT 0']]) { try { this.q(`ALTER TABLE users ADD COLUMN ${name} ${definition}`); } catch {} }
    this.q('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,game TEXT,host INTEGER,players INTEGER DEFAULT 0,status TEXT,created INTEGER,updated INTEGER)');
    this.q('CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT,updated INTEGER)');
    this.q('CREATE TABLE IF NOT EXISTS admin_logs(id INTEGER PRIMARY KEY AUTOINCREMENT,admin_id INTEGER,action TEXT,target TEXT,detail TEXT,created INTEGER)');
    this.q('CREATE TABLE IF NOT EXISTS broadcasts(id TEXT PRIMARY KEY,text TEXT,total INTEGER DEFAULT 0,sent INTEGER DEFAULT 0,failed INTEGER DEFAULT 0,status TEXT,created INTEGER)');
    this.q('CREATE TABLE IF NOT EXISTS game_events(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER,game TEXT,won INTEGER DEFAULT 0,created INTEGER)');
    try { this.q('ALTER TABLE game_events ADD COLUMN match_key TEXT'); } catch {}
    // Legacy rows stay ranked for continuity; new bot-practice games are stored as unranked.
    try { this.q('ALTER TABLE game_events ADD COLUMN ranked INTEGER DEFAULT 1'); } catch {}
    this.q('CREATE INDEX IF NOT EXISTS idx_game_events_created ON game_events(created)');
    this.q('CREATE INDEX IF NOT EXISTS idx_game_events_user_game_created ON game_events(user_id,game,created)');
    this.q('CREATE UNIQUE INDEX IF NOT EXISTS idx_game_events_match ON game_events(user_id,match_key)');
    this.q('CREATE INDEX IF NOT EXISTS idx_users_ref ON users(ref)');
    this.q('CREATE INDEX IF NOT EXISTS idx_rooms_status_updated ON rooms(status,updated)');

    // Additive schema: existing players and historical results remain intact.
    this.q('CREATE TABLE IF NOT EXISTS user_progress(user_id INTEGER PRIMARY KEY,xp INTEGER DEFAULT 0,rating INTEGER DEFAULT 1000,season_id TEXT,season_wins INTEGER DEFAULT 0,season_losses INTEGER DEFAULT 0,equipped_frame TEXT DEFAULT \'frame_default\',equipped_table TEXT DEFAULT \'table_teal\',equipped_card TEXT DEFAULT \'card_classic\',notify INTEGER DEFAULT 0,streak_day TEXT,streak_days INTEGER DEFAULT 0)');
    try { this.q('ALTER TABLE user_progress ADD COLUMN public_code TEXT'); } catch {}
    this.q('CREATE UNIQUE INDEX IF NOT EXISTS idx_user_progress_public_code ON user_progress(public_code)');
    this.q('CREATE TABLE IF NOT EXISTS activity_days(user_id INTEGER,day TEXT,PRIMARY KEY(user_id,day))');
    this.q('CREATE TABLE IF NOT EXISTS daily_progress(user_id INTEGER,day TEXT,plays INTEGER DEFAULT 0,wins INTEGER DEFAULT 0,social INTEGER DEFAULT 0,PRIMARY KEY(user_id,day))');
    this.q('CREATE TABLE IF NOT EXISTS mission_claims(user_id INTEGER,day TEXT,mission TEXT,xp INTEGER,PRIMARY KEY(user_id,day,mission))');
    this.q('CREATE TABLE IF NOT EXISTS user_achievements(user_id INTEGER,key TEXT,created INTEGER,PRIMARY KEY(user_id,key))');
    this.q('CREATE TABLE IF NOT EXISTS user_cosmetics(user_id INTEGER,cosmetic_id TEXT,unlocked INTEGER,PRIMARY KEY(user_id,cosmetic_id))');
    this.q('CREATE TABLE IF NOT EXISTS rival_stats(user_id INTEGER,opponent_id INTEGER,played INTEGER DEFAULT 0,wins INTEGER DEFAULT 0,updated INTEGER,PRIMARY KEY(user_id,opponent_id))');
    this.q('CREATE TABLE IF NOT EXISTS clubs(id TEXT PRIMARY KEY,name TEXT,owner_id INTEGER,invite_code TEXT UNIQUE,created INTEGER,member_count INTEGER DEFAULT 1)');
    this.q('CREATE TABLE IF NOT EXISTS club_members(club_id TEXT,user_id INTEGER,role TEXT,joined INTEGER,PRIMARY KEY(club_id,user_id),UNIQUE(user_id))');
    this.q('CREATE TABLE IF NOT EXISTS challenges(token TEXT PRIMARY KEY,challenger_id INTEGER,target_id INTEGER,status TEXT,room_code TEXT,created INTEGER,expires INTEGER,winner_id INTEGER)');
    this.q('CREATE TABLE IF NOT EXISTS tournaments(id TEXT PRIMARY KEY,title TEXT,creator_id INTEGER,status TEXT,created INTEGER,started INTEGER,finished INTEGER)');
    // Additive migration: legacy tournaments retain the previous 16-player capacity.
    try { this.q('ALTER TABLE tournaments ADD COLUMN capacity INTEGER DEFAULT 16'); } catch {}
    this.q('CREATE TABLE IF NOT EXISTS tournament_players(tournament_id TEXT,user_id INTEGER,seed INTEGER,joined INTEGER,eliminated INTEGER DEFAULT 0,PRIMARY KEY(tournament_id,user_id))');
    this.q('CREATE TABLE IF NOT EXISTS tournament_matches(id TEXT PRIMARY KEY,tournament_id TEXT,round INTEGER,slot INTEGER,p1 INTEGER,p2 INTEGER,winner INTEGER,room_code TEXT,status TEXT,created INTEGER,finished INTEGER)');
    this.q('CREATE INDEX IF NOT EXISTS idx_tournament_matches_round ON tournament_matches(tournament_id,round,status)');
    this.q('CREATE TABLE IF NOT EXISTS platform_events(id TEXT PRIMARY KEY,title TEXT,description TEXT,starts INTEGER,ends INTEGER,created_by INTEGER,created INTEGER,active INTEGER DEFAULT 1)');
    this.q('CREATE TABLE IF NOT EXISTS notifications_log(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER,kind TEXT,detail TEXT,created INTEGER)');
    this.q('CREATE TABLE IF NOT EXISTS story_images(id TEXT PRIMARY KEY,user_id INTEGER,png BLOB,created INTEGER,expires INTEGER)');
    this.q('CREATE INDEX IF NOT EXISTS idx_story_images_expiry ON story_images(expires)');
    this.q('CREATE TABLE IF NOT EXISTS star_orders(id TEXT PRIMARY KEY,user_id INTEGER,cosmetic_id TEXT,stars INTEGER,status TEXT,payload TEXT UNIQUE,created INTEGER,expires INTEGER,telegram_charge_id TEXT)');
    try { this.q('ALTER TABLE star_orders ADD COLUMN prechecked_at INTEGER'); } catch {}
    this.q('CREATE INDEX IF NOT EXISTS idx_star_orders_user ON star_orders(user_id,created)');
    this.q('CREATE TABLE IF NOT EXISTS star_payments(telegram_charge_id TEXT PRIMARY KEY,order_id TEXT,user_id INTEGER,stars INTEGER,currency TEXT,created INTEGER,refunded INTEGER DEFAULT 0)');
    this.q('CREATE TABLE IF NOT EXISTS store_consents(user_id INTEGER PRIMARY KEY,version TEXT,accepted INTEGER)');
    this.q('CREATE TABLE IF NOT EXISTS matchmaking_queue(user_id INTEGER PRIMARY KEY,rating INTEGER,created INTEGER,status TEXT,match_id TEXT)');
    this.q('CREATE INDEX IF NOT EXISTS idx_matchmaking_queue_status ON matchmaking_queue(status,created)');
    this.q('CREATE TABLE IF NOT EXISTS matchmaking_matches(id TEXT PRIMARY KEY,p1 INTEGER,p2 INTEGER,rating1 INTEGER,rating2 INTEGER,status TEXT,room_code TEXT,created INTEGER,updated INTEGER,winner_id INTEGER)');
    this.q('CREATE INDEX IF NOT EXISTS idx_matchmaking_matches_status ON matchmaking_matches(status,updated)');
    this.q('CREATE TABLE IF NOT EXISTS rate_limits(bucket TEXT PRIMARY KEY,hits INTEGER NOT NULL,reset_at INTEGER NOT NULL)');
  }

  _progress(id) {
    this.q('INSERT OR IGNORE INTO user_progress(user_id,season_id) VALUES(?,?)', id, monthKey());
    let p = this.q('SELECT * FROM user_progress WHERE user_id=?', id)[0];
    if (p.season_id !== monthKey()) this.q('UPDATE user_progress SET season_id=?,rating=1000,season_wins=0,season_losses=0 WHERE user_id=?', monthKey(), id);
    if (!p.public_code) {
      let code = makeCode(8);
      while (this.q('SELECT 1 FROM user_progress WHERE public_code=?', code).length) code = makeCode(8);
      this.q('UPDATE user_progress SET public_code=? WHERE user_id=? AND public_code IS NULL', code, id);
    }
    // Backfill free items and XP rewards for legacy users on every profile load.
    // This also unlocks new catalog additions for users who already crossed the XP threshold.
    for (const c of COSMETICS.filter(x => x.unlockXp === 0 || (x.unlockXp > 0 && x.unlockXp <= Number(p.xp || 0)))) {
      this.q('INSERT OR IGNORE INTO user_cosmetics(user_id,cosmetic_id,unlocked) VALUES(?,?,?)', id, c.id, Date.now());
    }
    return this.q('SELECT * FROM user_progress WHERE user_id=?', id)[0];
  }
  _xp(id, amount) {
    this._progress(id);
    this.q('UPDATE user_progress SET xp=MAX(0,xp+?) WHERE user_id=?', Math.max(0, amount | 0), id);
    const xp = this.q('SELECT xp FROM user_progress WHERE user_id=?', id)[0]?.xp || 0;
    for (const c of COSMETICS.filter(x => x.unlockXp > 0 && x.unlockXp <= xp)) this.q('INSERT OR IGNORE INTO user_cosmetics(user_id,cosmetic_id,unlocked) VALUES(?,?,?)', id, c.id, Date.now());
    return xp;
  }
  _unlock(id, key) {
    const a = ACHIEVEMENTS[key]; if (!a) return false;
    if (this.q('SELECT 1 FROM user_achievements WHERE user_id=? AND key=?', id, key).length) return false;
    this.q('INSERT INTO user_achievements(user_id,key,created) VALUES(?,?,?)', id, key, Date.now());
    this._xp(id, a.xp);
    return true;
  }
  _missions(id) {
    const day = dayKey();
    this.q('INSERT OR IGNORE INTO daily_progress(user_id,day) VALUES(?,?)', id, day);
    const p = this.q('SELECT * FROM daily_progress WHERE user_id=? AND day=?', id, day)[0] || { plays: 0, wins: 0, social: 0 };
    for (const task of DAILY_TASKS) {
      const value = Number(p[task.metric] || 0);
      if (value >= task.target) {
        const already = this.q('SELECT 1 FROM mission_claims WHERE user_id=? AND day=? AND mission=?', id, day, task.key).length;
        if (!already) { this.q('INSERT INTO mission_claims(user_id,day,mission,xp) VALUES(?,?,?,?)', id, day, task.key, task.xp); this._xp(id, task.xp); }
      }
    }
    const claimed = new Set(this.q('SELECT mission FROM mission_claims WHERE user_id=? AND day=?', id, day).map(x => x.mission));
    return DAILY_TASKS.map(t => ({ ...t, progress: Math.min(t.target, Number(p[t.metric] || 0)), done: Number(p[t.metric] || 0) >= t.target, claimed: claimed.has(t.key) }));
  }
  _rankLabel(rating) {
    if (rating >= 1800) return 'Legend'; if (rating >= 1600) return 'Diamond'; if (rating >= 1400) return 'Platinum'; if (rating >= 1200) return 'Gold'; if (rating >= 1050) return 'Silver'; return 'Bronze';
  }
  touch(u, sp = '') {
    const n = Date.now(), p = String(sp || '').split('_');
    const referralSource = value => {
      const v=String(value||'').toUpperCase();
      if (/^[A-HJ-NP-Z2-9]{8}$/.test(v)) return this.userIdByPublicCode(v);
      const legacy=Number(v);return Number.isSafeInteger(legacy)&&legacy>0?legacy:0;
    };
    // New invite links use opaque public Davra IDs. Numeric legacy links remain valid.
    const r = p[0] === 'ref' || p[0] === 'p' ? referralSource(p[1]) : (p[0] === 'r' || p[0] === 'c' || p[0] === 't' || p[0] === 'g') ? referralSource(p[2]) : 0;
    const existing = this.q('SELECT ref FROM users WHERE id=?', u.id)[0];
    if (existing) {
      this.q('UPDATE users SET seen=?,name=?,username=?,lang=? WHERE id=?', n, u.name, u.username || null, u.lang || null, u.id);
      if (existing.ref == null && r && r !== u.id && this.q('SELECT 1 FROM users WHERE id=?', r).length) this.q('UPDATE users SET ref=? WHERE id=? AND ref IS NULL', r, u.id);
    } else {
      const ok = r && r !== u.id && this.q('SELECT 1 FROM users WHERE id=?', r).length;
      this.q('INSERT INTO users(id,name,username,lang,ref,created,seen) VALUES(?,?,?,?,?,?,?)', u.id, u.name, u.username || null, u.lang || null, ok ? r : null, n, n);
    }
    this._progress(u.id);
    const today = dayKey(), progress = this._progress(u.id);
    this.q('INSERT OR IGNORE INTO activity_days(user_id,day) VALUES(?,?)', u.id, today);
    if (progress.streak_day !== today) { const streak = progress.streak_day === dayKeyOffset(1) ? (progress.streak_days || 0) + 1 : 1; this.q('UPDATE user_progress SET streak_day=?,streak_days=? WHERE user_id=?', today, streak, u.id); }
    this._missions(u.id);
  }
  me(id) {
    const u = this.q('SELECT id,name,username,uno_games AS games,uno_games,wins,banned,created,seen,ref_activated FROM users WHERE id=?', id)[0] || {};
    const refs = this.q('SELECT COUNT(*) c FROM users WHERE ref=? AND ref_activated=1', id)[0].c;
    const pendingRefs = this.q('SELECT COUNT(*) c FROM users WHERE ref=? AND ref_activated=0', id)[0].c;
    const weekly = this.q("SELECT COUNT(*) games,COALESCE(SUM(won),0) wins FROM game_events WHERE user_id=? AND game='uno' AND created>?", id, Date.now() - 7 * DAY)[0];
    const progress = this._progress(id), missions = this._missions(id);
    const achievements = this.q('SELECT key,created FROM user_achievements WHERE user_id=? ORDER BY created DESC', id).map(a => ({ key: a.key, ...(ACHIEVEMENTS[a.key] || {}), created: a.created }));
    const cosmetics = this.q('SELECT cosmetic_id FROM user_cosmetics WHERE user_id=?', id).map(x => x.cosmetic_id);
    const club = this.q('SELECT c.id,c.name,c.invite_code,cm.role FROM club_members cm JOIN clubs c ON c.id=cm.club_id WHERE cm.user_id=? LIMIT 1', id)[0] || null;
    const rivals = this.q('SELECT u.id,u.name,u.username,r.played,r.wins FROM rival_stats r JOIN users u ON u.id=r.opponent_id WHERE r.user_id=? ORDER BY r.played DESC,r.wins DESC LIMIT 3', id);
    const activeChallenge = this.q("SELECT token,room_code,status,created,expires FROM challenges WHERE challenger_id=? AND status IN ('open','accepted') AND expires>? ORDER BY created DESC LIMIT 1", id, Date.now())[0] || null;
    return {
      ...u, refs, pendingRefs, weeklyGames: weekly.games, weeklyWins: weekly.wins,
      challenge: { label: 'Haftalik 5 ta o‘yin', progress: Math.min(5, weekly.games), target: 5, done: weekly.games >= 5 },
      xp: progress.xp, level: Math.floor(progress.xp / 100) + 1, levelXp: progress.xp % 100,
      rating: progress.rating, league: this._rankLabel(progress.rating), seasonWins: progress.season_wins,
      seasonLosses: progress.season_losses, streakDays: progress.streak_days,
      missions, achievements, cosmetics, equipped: { frame: progress.equipped_frame, table: progress.equipped_table, card: progress.equipped_card },
      club, rivals, activeChallenge, notifications: !!progress.notify, publicCode: progress.public_code,
    };
  }
  publicProfile(id) {
    const u=this.q('SELECT id,name,uno_games AS games,wins FROM users WHERE id=?',id)[0];if(!u)return null;
    const progress=this._progress(id),achievements=this.q('SELECT key FROM user_achievements WHERE user_id=? ORDER BY created DESC LIMIT 8',id).map(x=>({title:ACHIEVEMENTS[x.key]?.title||'Yutuq',icon:ACHIEVEMENTS[x.key]?.icon||'🏅',detail:ACHIEVEMENTS[x.key]?.detail||''}));
    return {publicId:`DV-${progress.public_code}`,publicCode:progress.public_code,name:u.name||'Davra o‘yinchisi',games:u.games||0,wins:u.wins||0,xp:progress.xp||0,level:Math.floor((progress.xp||0)/100)+1,rating:progress.rating||1000,league:this._rankLabel(progress.rating||1000),achievements};
  }
  userIdByPublicCode(code) { return this.q('SELECT user_id FROM user_progress WHERE public_code=?', String(code || '').toUpperCase())[0]?.user_id || 0; }
  publicProfileByCode(code) { const id = this.userIdByPublicCode(code); return id ? this.publicProfile(id) : null; }
  isBanned(id) { return !!(this.q('SELECT banned FROM users WHERE id=?', id)[0]?.banned); }
  userExists(id) { return !!this.q('SELECT 1 FROM users WHERE id=?', Number(id))[0]; }
  allowRateLimit(bucket, limit = 5, windowMs = 60_000) {
    const key = String(bucket).slice(0, 160), now = Date.now();
    const row = this.q('SELECT hits,reset_at FROM rate_limits WHERE bucket=?', key)[0];
    if (!row || Number(row.reset_at) <= now) {
      this.q('INSERT INTO rate_limits(bucket,hits,reset_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=1,reset_at=excluded.reset_at', key, now + windowMs);
      return true;
    }
    if (Number(row.hits) >= limit) return false;
    this.q('UPDATE rate_limits SET hits=hits+1 WHERE bucket=?', key);
    return true;
  }

  game(ids, winner = null, matchKey = '', rankedMatch = false) {
    const n = Date.now(), unique = [...new Set(ids.map(Number).filter(x => Number.isSafeInteger(x) && x > 0))];
    const fresh = matchKey ? unique.filter(id => !this.q('SELECT 1 FROM game_events WHERE user_id=? AND match_key=?', id, matchKey).length) : unique;
    const humanGame = fresh.length >= 2, ranked = humanGame && rankedMatch === true, unlocked = {};
    for (const id of fresh) {
      const won = Number(winner) === id ? 1 : 0;
      this.q('UPDATE users SET games=games+1,uno_games=uno_games+1,wins=wins+? WHERE id=?', won, id);
      this.q('INSERT INTO game_events(user_id,game,won,created,match_key,ranked) VALUES(?,?,?,?,?,?)', id, 'uno', won, n, matchKey || null, ranked ? 1 : 0);
      const xp = (humanGame ? 20 : 8) + (won ? 10 : 0);
      this._xp(id, xp);
      this.q('INSERT OR IGNORE INTO daily_progress(user_id,day) VALUES(?,?)', id, dayKey());
      this.q('UPDATE daily_progress SET plays=plays+1,wins=wins+?,social=social+? WHERE user_id=? AND day=?', won, humanGame ? 1 : 0, id, dayKey());
      const row = this.q('SELECT uno_games,wins,ref,ref_activated FROM users WHERE id=?', id)[0] || {};
      const count = this._missions(id);
      const allAchievements = this.q('SELECT key FROM user_achievements WHERE user_id=?', id).map(x => x.key);
      if (row.uno_games >= 1 && !allAchievements.includes('first_game')) unlocked[id] ||= [], unlocked[id].push(...(this._unlock(id, 'first_game') ? ['first_game'] : []));
      if (row.wins >= 1 && !allAchievements.includes('first_win')) unlocked[id] ||= [], unlocked[id].push(...(this._unlock(id, 'first_win') ? ['first_win'] : []));
      if (row.wins >= 5 && !allAchievements.includes('wins_5')) unlocked[id] ||= [], unlocked[id].push(...(this._unlock(id, 'wins_5') ? ['wins_5'] : []));
      if (row.uno_games >= 10 && !allAchievements.includes('games_10')) unlocked[id] ||= [], unlocked[id].push(...(this._unlock(id, 'games_10') ? ['games_10'] : []));
      if (humanGame && row.ref && !row.ref_activated) {
        this.q('UPDATE users SET ref_activated=1 WHERE id=? AND ref_activated=0', id);
        this._xp(row.ref, 35); this._unlock(row.ref, 'first_referral');
        const activated = this.q('SELECT COUNT(*) c FROM users WHERE ref=? AND ref_activated=1', row.ref)[0].c;
        for (const [threshold, key] of [[3,'ref_3'],[5,'ref_5'],[10,'ref_10'],[25,'ref_25'],[50,'ref_50']]) if (activated >= threshold) this._unlock(row.ref, key);
      }
    }
    if (ranked) {
      // Multiplayer Elo: winner is scored against the average rating of all opponents.
      const current = fresh.map(id => ({ id, rating: this._progress(id).rating }));
      for (const p of current) {
        const won = p.id === Number(winner), opponents = current.filter(x => x.id !== p.id);
        const oppAvg = opponents.reduce((a, x) => a + x.rating, 0) / opponents.length;
        const expected = 1 / (1 + Math.pow(10, (oppAvg - p.rating) / 400));
        const delta = Math.round(24 * ((won ? 1 : 0) - expected));
        this.q('UPDATE user_progress SET rating=MAX(100, rating+?),season_wins=season_wins+?,season_losses=season_losses+? WHERE user_id=?', delta, won ? 1 : 0, won ? 0 : 1, p.id);
        for (const opp of opponents) {
          this.q('INSERT INTO rival_stats(user_id,opponent_id,played,wins,updated) VALUES(?,?,?,?,?) ON CONFLICT(user_id,opponent_id) DO UPDATE SET played=played+1,wins=wins+excluded.wins,updated=excluded.updated', p.id, opp.id, 1, won ? 1 : 0, n);
        }
        const rivals = this.q('SELECT COUNT(*) c FROM rival_stats WHERE user_id=?', p.id)[0].c;
        if (rivals >= 5 && this._unlock(p.id, 'social_5')) { unlocked[p.id] ||= []; unlocked[p.id].push('social_5'); }
      }
    }
    return { ok: true, ranked, unlocked };
  }
  leaderboard(period = 'week', game = 'uno', limit = 10) {
    const take = Math.min(50, Math.max(1, limit | 0));
    if (period === 'season') return this.q('SELECT p.public_code publicCode,u.name,COALESCE(p.rating,1000) rating,COALESCE(p.season_wins,0) wins,COALESCE(p.season_losses,0) losses FROM users u JOIN user_progress p ON p.user_id=u.id WHERE p.season_id=? AND (p.season_wins+p.season_losses)>0 ORDER BY p.rating DESC,p.season_wins DESC,u.name ASC LIMIT ?', monthKey(), take);
    const since = period === 'all' ? 0 : Date.now() - 7 * DAY;
    const rows=this.q(`SELECT p.public_code publicCode,u.id userId,u.name,COUNT(*) games,COALESCE(SUM(e.won),0) wins FROM game_events e JOIN users u ON u.id=e.user_id LEFT JOIN user_progress p ON p.user_id=u.id WHERE e.created>? AND e.game='uno' AND e.ranked=1 GROUP BY e.user_id ORDER BY wins DESC,games DESC,u.name ASC LIMIT ?`, since, take);
    return rows.map(({userId,...row})=>({...row,publicCode:row.publicCode||this._progress(userId).public_code}));
  }

  chat(c, on) { this.q('INSERT INTO chats(id,title,type,added,active) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,type=excluded.type,active=excluded.active', c.id, c.title || '', c.type, Date.now(), on ? 1 : 0); }
  trackRoom(code, game, host, players, status) { const n = Date.now(); this.q('INSERT INTO rooms(code,game,host,players,status,created,updated) VALUES(?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET game=excluded.game,host=excluded.host,players=excluded.players,status=excluded.status,updated=excluded.updated', String(code), game, Number(host) || null, players || 0, status, n, n); }
  closeRoom(code) { this.q("UPDATE rooms SET status='closed',players=0,updated=? WHERE code=?", Date.now(), String(code)); }
  rooms(limit = 50) { return this.q("SELECT code,game,host,players,status,created,updated FROM rooms WHERE status IN ('lobby','play','over') ORDER BY updated DESC LIMIT ?", Math.min(100, Math.max(1, limit | 0))); }
  stats() {
    const d = DAY, n = Date.now(), day = dayKey(), month = monthKey(), c = (w, ...a) => this.q('SELECT COUNT(*) c FROM users ' + w, ...a)[0].c;
    const events = this.q("SELECT COUNT(*) c FROM game_events WHERE game='uno'")[0].c;
    const completedRefs = this.q('SELECT COUNT(*) c FROM users WHERE ref IS NOT NULL AND ref_activated=1')[0].c;
    const allRefs = this.q('SELECT COUNT(*) c FROM users WHERE ref IS NOT NULL')[0].c;
    return {
      total: c(''), new1: c('WHERE created>?', n - d), new7: c('WHERE created>?', n - 7 * d), act1: this.q('SELECT COUNT(*) c FROM activity_days WHERE day=?', day)[0].c,
      act7: this.q('SELECT COUNT(DISTINCT user_id) c FROM activity_days WHERE day>=?', dayKeyOffset(6))[0].c,
      act30: this.q('SELECT COUNT(DISTINCT user_id) c FROM activity_days WHERE day>=?', dayKeyOffset(29))[0].c,
      invited: allRefs, activatedRefs: completedRefs, referralConversion: allRefs ? Math.round(completedRefs * 100 / allRefs) : 0,
      banned: c('WHERE banned=1'), games: events, uno: events, chats: this.q('SELECT COUNT(*) c FROM chats WHERE active=1')[0].c,
      rooms: this.q("SELECT COUNT(*) c FROM rooms WHERE status IN ('lobby','play','over')")[0].c,
      clubs: this.q('SELECT COUNT(*) c FROM clubs')[0].c, tournaments: this.q("SELECT COUNT(*) c FROM tournaments WHERE status IN ('open','running')")[0].c,
      top: this.q('SELECT u.id,u.name,u.username,COUNT(*) n FROM users r JOIN users u ON u.id=r.ref WHERE r.ref_activated=1 GROUP BY r.ref ORDER BY n DESC LIMIT 5'),
      recent: this.q('SELECT id,name,username,games,seen,banned FROM users ORDER BY seen DESC LIMIT 8'),
    };
  }
  listUsers(search = '', limit = 30, offset = 0) {
    const q = String(search || '').trim(), lim = Math.min(100, Math.max(1, limit | 0)), off = Math.max(0, offset | 0);
    if (q) { const like = '%' + q.replace(/[\\%_]/g, '\\$&') + '%', id = Number(q); return this.q("SELECT id,name,username,games,uno_games,wins,refs,banned,created,seen,xp,rating FROM (SELECT u.*,(SELECT COUNT(*) FROM users r WHERE r.ref=u.id AND r.ref_activated=1) refs,(SELECT xp FROM user_progress p WHERE p.user_id=u.id) xp,(SELECT rating FROM user_progress p WHERE p.user_id=u.id) rating FROM users u) WHERE name LIKE ? ESCAPE '\\' OR username LIKE ? ESCAPE '\\' OR id=? ORDER BY seen DESC LIMIT ? OFFSET ?", like, like, Number.isFinite(id) ? id : -1, lim, off); }
    return this.q('SELECT u.id,u.name,u.username,u.games,u.uno_games,u.wins,(SELECT COUNT(*) FROM users r WHERE r.ref=u.id AND r.ref_activated=1) refs,u.banned,u.created,u.seen,(SELECT xp FROM user_progress p WHERE p.user_id=u.id) xp,(SELECT rating FROM user_progress p WHERE p.user_id=u.id) rating FROM users u ORDER BY seen DESC LIMIT ? OFFSET ?', lim, off);
  }
  setBan(id, banned, adminId) { const n = Date.now(); this.q('INSERT INTO users(id,name,created,seen,banned) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET banned=excluded.banned', id, 'Foydalanuvchi', n, n, banned ? 1 : 0); this.log(adminId, banned ? 'user_ban' : 'user_unban', id, ''); return this.isBanned(id); }
  getSetting(key, def = '') { const x = this.q('SELECT value FROM settings WHERE key=?', key)[0]; return x ? x.value : def; }
  setSetting(key, value, adminId) { this.q('INSERT INTO settings(key,value,updated) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated', key, String(value), Date.now()); this.log(adminId, 'setting', key, String(value).slice(0, 250)); return true; }
  maintenance() { return { enabled: this.getSetting('maintenance', '0') === '1', message: this.getSetting('maintenance_message', 'Davra tez orada qaytadi.') }; }
  gameSettings() {
    let saved={};try{saved=JSON.parse(this.getSetting('game_settings','{}'))||{};}catch{}
    const rules=saved.defaultRules||{};
    return {botDifficulty:['easy','normal','hard'].includes(saved.botDifficulty)?saved.botDifficulty:'normal',defaultRules:{stack:!!rules.stack,chal:rules.chal!==false,match:rules.match!==false}};
  }
  setGameSettings(value,adminId) {
    const raw=value&&typeof value==='object'?value:{};const rules=raw.defaultRules&&typeof raw.defaultRules==='object'?raw.defaultRules:{};
    const settings={botDifficulty:['easy','normal','hard'].includes(raw.botDifficulty)?raw.botDifficulty:'normal',defaultRules:{stack:!!rules.stack,chal:rules.chal!==false,match:rules.match!==false}};
    this.setSetting('game_settings',JSON.stringify(settings),adminId);this.log(adminId,'game_settings','uno',JSON.stringify(settings));return settings;
  }
  log(adminId, action, target = '', detail = '') { this.q('INSERT INTO admin_logs(admin_id,action,target,detail,created) VALUES(?,?,?,?,?)', adminId, action, String(target), String(detail).slice(0, 500), Date.now()); }
  logs(limit = 30) { return this.q('SELECT id,admin_id,action,target,detail,created FROM admin_logs ORDER BY id DESC LIMIT ?', Math.min(100, Math.max(1, limit | 0))); }
  broadcastTargets(limit = 1000) { return this.q('SELECT id FROM users WHERE banned=0 ORDER BY seen DESC LIMIT ?', Math.min(5000, Math.max(1, limit | 0))).map(x => x.id); }
  createBroadcast(id, text, total, adminId) { this.q('INSERT INTO broadcasts(id,text,total,status,created) VALUES(?,?,? ,?,?)', id, text, total, 'queued', Date.now()); this.log(adminId, 'broadcast', id, `receptors=${total}`); }
  updateBroadcast(id, sent, failed, status) { this.q('UPDATE broadcasts SET sent=?,failed=?,status=? WHERE id=?', sent, failed, status, id); }
  broadcast(id) { return this.q('SELECT id,text,total,sent,failed,status,created FROM broadcasts WHERE id=?', id)[0] || null; }

  createChallenge(userId, token, roomCode, targetId = 0) {
    const now = Date.now();
    this.q('INSERT INTO challenges(token,challenger_id,target_id,status,room_code,created,expires) VALUES(?,?,?,?,?,?,?)', token, userId, Number(targetId)||null, 'open', roomCode, now, now + 2 * DAY);
    return { token, roomCode, status: 'open', targetId:Number(targetId)||0 };
  }
  acceptChallenge(token, userId) {
    const c = this.q('SELECT * FROM challenges WHERE token=?', String(token))[0];
    if (!c || c.expires < Date.now()) return { error: 'Challenge muddati tugagan yoki topilmadi' };
    if (c.challenger_id === userId) return { error: 'O‘zingizning challenge’ingizni qabul qila olmaysiz' };
    if (c.target_id && Number(c.target_id) !== Number(userId)) return { error: 'Bu challenge boshqa foydalanuvchiga yuborilgan' };
    if (c.status !== 'open' && !(c.status === 'accepted' && c.target_id === userId)) return { error: 'Bu challenge allaqachon qabul qilingan' };
    if (c.status === 'open') this.q("UPDATE challenges SET target_id=?,status='accepted' WHERE token=? AND status='open'", userId, token);
    return { roomCode: c.room_code, challengerId: c.challenger_id, targetId: userId, status: 'accepted' };
  }
  challengeByRoom(code) { return this.q("SELECT * FROM challenges WHERE room_code=? AND status IN ('open','accepted') ORDER BY created DESC LIMIT 1", code)[0] || null; }
  finishChallenge(token, winnerId) { this.q("UPDATE challenges SET status='finished',winner_id=? WHERE token=? AND status IN ('open','accepted')", winnerId, token); }
  rivalBoard(userId) { return this.q('SELECT u.id,u.name,r.played,r.wins,(r.played-r.wins) losses FROM rival_stats r JOIN users u ON u.id=r.opponent_id WHERE r.user_id=? ORDER BY r.played DESC,r.wins DESC LIMIT 8', userId); }

  createClub(userId, name) {
    const clubName = safeName(name, 24); if (clubName.length < 3) return { error: 'Klub nomi kamida 3 ta belgidan iborat bo‘lsin' };
    const existing = this.q('SELECT club_id FROM club_members WHERE user_id=?', userId)[0]; if (existing) return { error: 'Siz allaqachon klub a’zosisiz' };
    const id = crypto.randomUUID().slice(0, 8), invite = makeCode(6), now = Date.now();
    this.q('INSERT INTO clubs(id,name,owner_id,invite_code,created,member_count) VALUES(?,?,?,?,?,1)', id, clubName, userId, invite, now);
    this.q("INSERT INTO club_members(club_id,user_id,role,joined) VALUES(?,?,?,?)", id, userId, 'owner', now);
    this._unlock(userId, 'club_member');
    return { id, name: clubName, inviteCode: invite, role: 'owner', memberCount: 1 };
  }
  joinClub(userId, inviteCode) {
    const club = this.q('SELECT * FROM clubs WHERE invite_code=?', String(inviteCode || '').toUpperCase())[0];
    if (!club) return { error: 'Klub kodi topilmadi' };
    const existing = this.q('SELECT club_id FROM club_members WHERE user_id=?', userId)[0]; if (existing) return { error: 'Avvalgi klubdan chiqing' };
    if (club.member_count >= MAX_CLUB_MEMBERS) return { error: 'Klub to‘la (30 a’zo)' };
    this.q('INSERT INTO club_members(club_id,user_id,role,joined) VALUES(?,?,?,?)', club.id, userId, 'member', Date.now());
    this.q('UPDATE clubs SET member_count=member_count+1 WHERE id=?', club.id); this._unlock(userId, 'club_member');
    return { id: club.id, name: club.name, inviteCode: club.invite_code, role: 'member', memberCount: club.member_count + 1 };
  }
  leaveClub(userId) {
    const m = this.q('SELECT cm.club_id,cm.role FROM club_members cm WHERE cm.user_id=?', userId)[0];
    if (!m) return { ok: true };
    if (m.role === 'owner') return { error: 'Klub egasi klubni yopishi yoki sardorlikni topshirishi kerak' };
    this.q('DELETE FROM club_members WHERE club_id=? AND user_id=?', m.club_id, userId); this.q('UPDATE clubs SET member_count=MAX(0,member_count-1) WHERE id=?', m.club_id); return { ok: true };
  }
  closeClub(userId) {
    const c=this.q('SELECT id FROM clubs WHERE owner_id=?',userId)[0];if(!c)return {error:'Siz boshqaradigan klub topilmadi'};
    this.q('DELETE FROM club_members WHERE club_id=?',c.id);this.q('DELETE FROM clubs WHERE id=?',c.id);return {ok:true};
  }
  kickClubMember(ownerId,targetId) {
    const own=this.q("SELECT club_id FROM club_members WHERE user_id=? AND role='owner'",ownerId)[0];if(!own)return {error:'Faqat klub sardori a’zoni chiqarishi mumkin'};
    const target=this.q("SELECT role FROM club_members WHERE club_id=? AND user_id=?",own.club_id,targetId)[0];if(!target||target.role!=='member')return {error:'A’zo topilmadi yoki sardor chiqarilmaydi'};
    this.q('DELETE FROM club_members WHERE club_id=? AND user_id=?',own.club_id,targetId);this.q('UPDATE clubs SET member_count=MAX(1,member_count-1) WHERE id=?',own.club_id);return {ok:true};
  }
  clubForUser(userId) {
    const c = this.q('SELECT c.id,c.name,c.invite_code,c.member_count,cm.role FROM club_members cm JOIN clubs c ON c.id=cm.club_id WHERE cm.user_id=?', userId)[0];
    if (!c) return null;
    const members = this.q('SELECT u.id,u.name,cm.role,COALESCE(p.rating,1000) rating,COALESCE(p.xp,0) xp,p.public_code publicCode FROM club_members cm JOIN users u ON u.id=cm.user_id LEFT JOIN user_progress p ON p.user_id=u.id WHERE cm.club_id=? ORDER BY rating DESC,xp DESC LIMIT 30', c.id);
    const games = this.q("SELECT COUNT(*) c FROM game_events e JOIN club_members cm ON cm.user_id=e.user_id WHERE cm.club_id=? AND e.created>?", c.id, Date.now() - 7 * DAY)[0].c;
    return { ...c, members, weeklyGames: games };
  }
  clubList(limit = 20) { return this.q("SELECT c.id,c.name,c.member_count,c.invite_code,u.name owner,(SELECT COUNT(*) FROM game_events e JOIN club_members cm ON cm.user_id=e.user_id WHERE cm.club_id=c.id AND e.created>? AND e.ranked=1) weekly_games,(SELECT COALESCE(SUM(e.won),0) FROM game_events e JOIN club_members cm ON cm.user_id=e.user_id WHERE cm.club_id=c.id AND e.created>? AND e.ranked=1) weekly_wins FROM clubs c JOIN users u ON u.id=c.owner_id ORDER BY weekly_wins DESC,weekly_games DESC,c.member_count DESC LIMIT ?", Date.now()-7*DAY,Date.now()-7*DAY,Math.min(50,Math.max(1,limit|0))); }

  createTournament(userId, title, requestedCapacity = 8) {
    const name = safeName(title, 36);
    if (name.length < 3) return { error: 'Turnir nomi kamida 3 ta belgidan iborat bo‘lsin' };
    if (requestedCapacity !== undefined && !isTournamentCapacity(requestedCapacity)) return { error: 'Turnir sig‘imi 4, 8 yoki 16 bo‘lishi kerak' };
    const capacity = normalizeTournamentCapacity(requestedCapacity);
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase(), now = Date.now();
    this.q('INSERT INTO tournaments(id,title,creator_id,status,created,capacity) VALUES(?,?,?,?,?,?)', id, name, userId, 'open', now, capacity);
    this.q('INSERT INTO tournament_players(tournament_id,user_id,seed,joined) VALUES(?,?,?,?)', id, userId, 1, now);
    return { id, title: name, status: 'open', players: 1, capacity };
  }
  joinTournament(id, userId) {
    const t = this.q('SELECT * FROM tournaments WHERE id=?', String(id).toUpperCase())[0];
    if (!t || t.status !== 'open') return { error: 'Turnir topilmadi yoki ro‘yxatdan o‘tish yopilgan' };
    const capacity = normalizeTournamentCapacity(t.capacity, 16);
    const exists = this.q('SELECT 1 FROM tournament_players WHERE tournament_id=? AND user_id=?', t.id, userId).length;
    if (exists) return { error: 'Siz allaqachon qatnashyapsiz' };
    const count = this.q('SELECT COUNT(*) c FROM tournament_players WHERE tournament_id=?', t.id)[0].c;
    if (count >= capacity) return { error: `Turnir to‘la (${capacity} ishtirokchi)` };
    this.q('INSERT INTO tournament_players(tournament_id,user_id,seed,joined) VALUES(?,?,?,?)', t.id, userId, count + 1, Date.now());
    return { ok: true, count: count + 1, capacity, full: count + 1 === capacity };
  }
  startTournament(id, userId) {
    const t = this.q('SELECT * FROM tournaments WHERE id=?', String(id).toUpperCase())[0];
    if (!t || t.creator_id !== userId || t.status !== 'open') return { error: 'Faqat turnir tashkilotchisi boshlashi mumkin' };
    const capacity = normalizeTournamentCapacity(t.capacity, 16);
    const players = this.q('SELECT tp.user_id,u.name FROM tournament_players tp JOIN users u ON u.id=tp.user_id WHERE tp.tournament_id=? ORDER BY tp.joined,tp.seed', t.id);
    if (!tournamentCanStart(capacity, players.length)) return { error: `Turnirni boshlash uchun aynan ${capacity} ishtirokchi kerak (${players.length}/${capacity})` };
    this.q("UPDATE tournaments SET status='running',started=? WHERE id=? AND status='open'", Date.now(), t.id);
    const matches = [];
    for (const pair of pairTournamentPlayers(players)) {
      const mid = crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase();
      this.q("INSERT INTO tournament_matches(id,tournament_id,round,slot,p1,p2,status,created) VALUES(?,?,?,?,?,?,?,?)", mid, t.id, 1, pair.slot, pair.p1.user_id, pair.p2.user_id, 'pending', Date.now());
      matches.push({ id: mid, round: 1, p1: pair.p1.user_id, p2: pair.p2.user_id, p1Name: pair.p1.name, p2Name: pair.p2.name });
    }
    return { tournamentId: t.id, capacity, matches };
  }
  cancelTournament(id,userId) {
    const t=this.q("SELECT id FROM tournaments WHERE id=? AND creator_id=? AND status='open'",String(id).toUpperCase(),userId)[0];if(!t)return {error:'Faqat o‘z ochiq turniringizni bekor qilishingiz mumkin'};
    this.q('DELETE FROM tournament_matches WHERE tournament_id=?',t.id);this.q('DELETE FROM tournament_players WHERE tournament_id=?',t.id);this.q('DELETE FROM tournaments WHERE id=?',t.id);return {ok:true};
  }
  tournamentMatch(matchId) { return this.q('SELECT * FROM tournament_matches WHERE id=?', matchId)[0] || null; }
  setTournamentRoom(matchId, code) { this.q("UPDATE tournament_matches SET room_code=?,status='playing' WHERE id=? AND status='pending'", code, matchId); }
  tournamentResult(matchId, winnerId) {
    const m = this.q("SELECT * FROM tournament_matches WHERE id=? AND status='playing'", matchId)[0];
    if (!m || ![m.p1, m.p2].includes(Number(winnerId))) return null;
    this.q("UPDATE tournament_matches SET winner=?,status='done',finished=? WHERE id=?", Number(winnerId), Date.now(), matchId);
    this.q('UPDATE tournament_players SET eliminated=1 WHERE tournament_id=? AND user_id<>? AND user_id IN (?,?)', m.tournament_id, Number(winnerId), m.p1, m.p2);
    const remaining = this.q("SELECT COUNT(*) c FROM tournament_matches WHERE tournament_id=? AND round=? AND status<>'done'", m.tournament_id, m.round)[0].c;
    if (remaining) return { completed: true, nextMatches: [] };
    const winners = this.q('SELECT tm.winner,u.name FROM tournament_matches tm JOIN users u ON u.id=tm.winner WHERE tm.tournament_id=? AND tm.round=? ORDER BY tm.slot', m.tournament_id, m.round);
    if (winners.length === 1) {
      this.q("UPDATE tournaments SET status='finished',finished=? WHERE id=?", Date.now(), m.tournament_id);
      this._unlock(winners[0].winner, 'tournament_win');
      return { completed: true, champion: winners[0].winner, championName: winners[0].name, nextMatches: [] };
    }
    const nextMatches = [];
    for (let i = 0; i < winners.length; i += 2) {
      const mid = crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase();
      this.q("INSERT INTO tournament_matches(id,tournament_id,round,slot,p1,p2,status,created) VALUES(?,?,?,?,?,?,?,?)", mid, m.tournament_id, m.round + 1, i / 2 + 1, winners[i].winner, winners[i + 1].winner, 'pending', Date.now());
      nextMatches.push({ id: mid, round: m.round + 1, p1: winners[i].winner, p2: winners[i + 1].winner, p1Name: winners[i].name, p2Name: winners[i + 1].name });
    }
    return { completed: true, nextMatches };
  }
  tournamentList(limit = 15, userId = 0) {
    return this.q("SELECT t.id,t.title,t.creator_id,t.status,t.created,t.started,t.finished,COALESCE(t.capacity,16) capacity,u.name creator,(SELECT COUNT(*) FROM tournament_players p WHERE p.tournament_id=t.id) players,EXISTS(SELECT 1 FROM tournament_players me WHERE me.tournament_id=t.id AND me.user_id=?) is_joined FROM tournaments t JOIN users u ON u.id=t.creator_id WHERE t.status IN ('open','running','finished') ORDER BY CASE t.status WHEN 'running' THEN 0 WHEN 'open' THEN 1 ELSE 2 END,t.created DESC LIMIT ?", Number(userId) || 0, Math.min(30, Math.max(1, limit | 0)));
  }
  tournamentDetail(id) {
    const t = this.q('SELECT t.*,u.name creator FROM tournaments t JOIN users u ON u.id=t.creator_id WHERE t.id=?', String(id).toUpperCase())[0]; if (!t) return null;
    const players = this.q('SELECT tp.user_id,tp.seed,tp.eliminated,u.name,COALESCE(p.rating,1000) rating FROM tournament_players tp JOIN users u ON u.id=tp.user_id LEFT JOIN user_progress p ON p.user_id=tp.user_id WHERE tp.tournament_id=? ORDER BY tp.seed', t.id);
    const matches = this.q('SELECT tm.id,tm.tournament_id,tm.round,tm.slot,tm.p1,tm.p2,tm.winner,tm.room_code,tm.status,tm.created,tm.finished,u1.name p1_name,u2.name p2_name,uw.name winner_name FROM tournament_matches tm LEFT JOIN users u1 ON u1.id=tm.p1 LEFT JOIN users u2 ON u2.id=tm.p2 LEFT JOIN users uw ON uw.id=tm.winner WHERE tm.tournament_id=? ORDER BY tm.round,tm.slot', t.id);
    return { ...t, players, matches };
  }

  saveStoryImage(userId, png) {
    const bytes = png instanceof Uint8Array ? png : new Uint8Array(png);
    if (bytes.byteLength < 64 || bytes.byteLength > 1024 * 1024) return { error: 'Poster hajmi noto‘g‘ri' };
    const now = Date.now();
    this.q('DELETE FROM story_images WHERE expires<=?', now);
    const recent = this.q('SELECT COUNT(*) c FROM story_images WHERE user_id=? AND created>?', userId, now - 10 * 60 * 1000)[0].c;
    if (recent >= 5) return { error: 'Juda ko‘p poster yaratildi. Birozdan keyin urinib ko‘ring.' };
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase();
    const expires = now + 20 * 60 * 1000;
    this.q('INSERT INTO story_images(id,user_id,png,created,expires) VALUES(?,?,?,?,?)', id, userId, bytes, now, expires);
    return { id, expires };
  }
  storyImage(id) {
    const now = Date.now();
    this.q('DELETE FROM story_images WHERE expires<=?', now);
    const row = this.q('SELECT png FROM story_images WHERE id=? AND expires>?', String(id), now)[0];
    if (!row?.png) return null;
    return row.png instanceof Uint8Array ? row.png : new Uint8Array(row.png);
  }
  setNotifications(userId, enabled) { this._progress(userId); this.q('UPDATE user_progress SET notify=? WHERE user_id=?', enabled ? 1 : 0, userId); return !!enabled; }
  notificationsEnabled(userId) { return !!this.q('SELECT notify FROM user_progress WHERE user_id=?', userId)[0]?.notify; }
  equip(userId, cosmeticId) {
    const owned = this.q('SELECT 1 FROM user_cosmetics WHERE user_id=? AND cosmetic_id=?', userId, String(cosmeticId))[0]; if (!owned) return { error: 'Bu bezak hali ochilmagan' };
    const c = COSMETICS.find(x => x.id === cosmeticId); if (!c) return { error: 'Bezak topilmadi' };
    const col = c.type === 'frame' ? 'equipped_frame' : c.type === 'table' ? 'equipped_table' : 'equipped_card';
    this.q(`UPDATE user_progress SET ${col}=? WHERE user_id=?`, cosmeticId, userId); return { ok: true, equipped: cosmeticId };
  }

  shopCatalog(userId, isAdmin = false) {
    const p = this._progress(userId);
    const owned = new Set(this.q('SELECT cosmetic_id FROM user_cosmetics WHERE user_id=?', userId).map(x => x.cosmetic_id));
    const equipped = { frame: p.equipped_frame, table: p.equipped_table, card: p.equipped_card };
    return {
      enabled: this.getSetting('stars_shop_enabled', '0') === '1',
      termsVersion: STORE_TERMS_VERSION,
      isAdmin: !!isAdmin,
      items: COSMETICS.map(c => ({ ...c, owned: owned.has(c.id), equipped: equipped[c.type] === c.id })),
    };
  }
  acceptStoreTerms(userId, version) {
    if (String(version) !== STORE_TERMS_VERSION) return { error: 'Do‘kon shartlari yangilangan. Sahifani yangilang.' };
    this.q('INSERT INTO store_consents(user_id,version,accepted) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET version=excluded.version,accepted=excluded.accepted', userId, STORE_TERMS_VERSION, Date.now());
    return { ok: true };
  }
  grantCosmetic(userId, cosmeticId, adminId = 0) {
    const c = getCosmetic(cosmeticId); if (!c) return { error: 'Bezak topilmadi.' };
    this._progress(userId);
    const already = this.q('SELECT 1 FROM user_cosmetics WHERE user_id=? AND cosmetic_id=?', userId, c.id).length > 0;
    this.q('INSERT OR IGNORE INTO user_cosmetics(user_id,cosmetic_id,unlocked) VALUES(?,?,?)', userId, c.id, Date.now());
    if (adminId) this.log(adminId, 'shop_grant', userId, c.id);
    return { ok: true, already, item: c };
  }
  createStarOrder(userId, cosmeticId) {
    const item = getCosmetic(cosmeticId);
    if (!item || item.tier !== 'stars' || !Number.isSafeInteger(item.priceStars) || item.priceStars < 1) return { error: 'Bu mahsulot Stars orqali sotilmaydi.' };
    const now = Date.now();
    this.q("UPDATE star_orders SET status='expired' WHERE user_id=? AND cosmetic_id=? AND status='pending' AND expires<=?", userId, item.id, now);
    if (this.q('SELECT 1 FROM user_cosmetics WHERE user_id=? AND cosmetic_id=?', userId, item.id).length) return { error: 'Bu bezak sizda allaqachon bor.' };
    const pending = this.q("SELECT id,payload,stars,expires FROM star_orders WHERE user_id=? AND cosmetic_id=? AND status='pending' AND expires>? LIMIT 1", userId, item.id, now)[0];
    // A cancelled invoice window does not prove that payment failed. Reuse the
    // same pending order so a second tap cannot strand or duplicate a purchase.
    if (pending) return { ok: true, reused: true, id: pending.id, payload: pending.payload, stars: Number(pending.stars), title: item.title, description: item.detail, expires: Number(pending.expires) };
    const enabled = this.getSetting('stars_shop_enabled', '0') === '1';
    if (!enabled) return { error: 'Stars do‘koni hozircha yopiq.' };
    const accepted = this.q('SELECT version FROM store_consents WHERE user_id=?', userId)[0];
    if (accepted?.version !== STORE_TERMS_VERSION) return { error: 'Xarid qilishdan oldin do‘kon shartlarini tasdiqlang.' };
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 24), payload = makeInvoicePayload(id), expires = now + 15 * 60_000;
    this.q("INSERT INTO star_orders(id,user_id,cosmetic_id,stars,status,payload,created,expires) VALUES(?,?,?,?, 'pending',?,?,?)", id, userId, item.id, item.priceStars, payload, now, expires);
    return { ok: true, id, payload, stars: item.priceStars, title: item.title, description: item.detail, expires };
  }
  validateStarOrder(userId, payload, currency, total) {
    const order = this.q('SELECT * FROM star_orders WHERE payload=? AND user_id=?', String(payload), Number(userId))[0];
    const result = validateStarPreCheckout(order && { ...order, stars: Number(order.stars), expires: Number(order.expires) }, { currency, total });
    if (!result.ok) return result;
    const now = Date.now();
    this.q("UPDATE star_orders SET prechecked_at=?,expires=MAX(expires,?) WHERE id=? AND status='pending'", now, now + 15 * 60_000, order.id);
    return { ok: true, order: this.q('SELECT * FROM star_orders WHERE id=?', order.id)[0] };
  }
  completeStarOrder(userId, payload, currency, total, chargeId) {
    const order = this.q('SELECT * FROM star_orders WHERE payload=? AND user_id=?', String(payload), Number(userId))[0];
    if (!order) return { error: 'Buyurtma topilmadi.' };
    const charge = String(chargeId || '');
    const item = getCosmetic(order.cosmetic_id);
    if (!item) return { error: 'Mahsulot katalogda topilmadi.' };

    // Telegram retries successful_payment updates. Repair a partially completed
    // fulfilment when the charge was already recorded for this exact order.
    // This also covers a transient failure between payment insertion and grant.
    const recorded = charge ? this.q('SELECT * FROM star_payments WHERE telegram_charge_id=?', charge)[0] : null;
    if (recorded) {
      const sameOrder = String(recorded.order_id) === String(order.id)
        && Number(recorded.user_id) === Number(userId)
        && Number(recorded.stars) === Number(order.stars)
        && String(recorded.currency) === 'XTR';
      if (!sameOrder) return { error: 'Bu Telegram to‘lovi avval boshqa buyurtmada ishlatilgan.' };
      if (Number(recorded.refunded) || order.status === 'refunded') return { error: 'Bu to‘lov qaytarilgan; bezak qayta berilmaydi.' };
      this.q("UPDATE star_orders SET status='paid',telegram_charge_id=? WHERE id=? AND status IN ('pending','paid')", charge, order.id);
      this.grantCosmetic(userId, item.id);
      return { ok: true, duplicate: true, item, stars: Number(order.stars), orderId: order.id };
    }
    if (order.status === 'paid' && order.telegram_charge_id === charge) {
      this.grantCosmetic(userId, item.id);
      return { ok: true, duplicate: true, item, stars: Number(order.stars), orderId: order.id };
    }
    if (!Number(order.prechecked_at)) return { error: 'Telegram oldindan to‘lov tekshiruvini topa olmadim.' };
    const check = validateStarPayment({ ...order, stars: Number(order.stars), expires: Number(order.expires) }, { currency, total, chargeId: charge });
    if (!check.ok) return { error: check.error };
    const now = Date.now();
    this.q("INSERT INTO star_payments(telegram_charge_id,order_id,user_id,stars,currency,created,refunded) VALUES(?,?,?,?,?,?,0)", charge, order.id, userId, Number(order.stars), 'XTR', now);
    this.q("UPDATE star_orders SET status='paid',telegram_charge_id=? WHERE id=? AND status='pending'", charge, order.id);
    this.grantCosmetic(userId, item.id);
    return { ok: true, item, stars: Number(order.stars), orderId: order.id };
  }
  cancelStarOrder(id, userId = 0) {
    if (Number(userId) > 0) this.q("UPDATE star_orders SET status='cancelled' WHERE id=? AND user_id=? AND status='pending'", String(id), Number(userId));
    else this.q("UPDATE star_orders SET status='cancelled' WHERE id=? AND status='pending'", String(id));
  }
  starOrders(limit = 30) {
    return this.q('SELECT o.id,o.user_id,u.name,u.username,o.cosmetic_id,o.stars,o.status,o.created,o.expires,o.telegram_charge_id,p.refunded FROM star_orders o LEFT JOIN users u ON u.id=o.user_id LEFT JOIN star_payments p ON p.telegram_charge_id=o.telegram_charge_id ORDER BY o.created DESC LIMIT ?', Math.min(100, Math.max(1, limit | 0))).map(x => ({ ...x, refunded: !!x.refunded }));
  }
  starRefundInfo(orderId) {
    return this.q("SELECT o.id,o.user_id,o.cosmetic_id,o.stars,o.telegram_charge_id,p.refunded FROM star_orders o JOIN star_payments p ON p.order_id=o.id WHERE o.id=? AND o.status='paid'", String(orderId))[0] || null;
  }
  markStarRefunded(orderId, adminId) {
    const row = this.starRefundInfo(orderId); if (!row || row.refunded) return { error: 'Qaytarish uchun to‘lov topilmadi yoki allaqachon qaytarilgan.' };
    this.q('UPDATE star_payments SET refunded=1 WHERE telegram_charge_id=?', row.telegram_charge_id);
    this.q("UPDATE star_orders SET status='refunded' WHERE id=?", row.id);
    const item = getCosmetic(row.cosmetic_id);
    this.q('DELETE FROM user_cosmetics WHERE user_id=? AND cosmetic_id=?', row.user_id, row.cosmetic_id);
    if (item) {
      const col = item.type === 'frame' ? 'equipped_frame' : item.type === 'table' ? 'equipped_table' : 'equipped_card';
      const fallback = item.type === 'frame' ? 'frame_default' : item.type === 'table' ? 'table_teal' : 'card_classic';
      this.q(`UPDATE user_progress SET ${col}=? WHERE user_id=? AND ${col}=?`, fallback, row.user_id, row.cosmetic_id);
    }
    this.log(adminId, 'shop_refund', row.user_id, row.id); return { ok: true };
  }
  expireOrphanMatches(now = Date.now()) {
    const cutoff = now - MATCH_ROOM_TTL_MS;
    const stale = this.q("SELECT id FROM matchmaking_matches WHERE status='matched' AND room_code IS NULL AND updated<?", cutoff);
    for (const row of stale) {
      this.q("UPDATE matchmaking_matches SET status='cancelled',updated=? WHERE id=? AND status='matched' AND room_code IS NULL", now, row.id);
      this.q("UPDATE matchmaking_queue SET status='expired',match_id=NULL WHERE match_id=? AND status='matched'", row.id);
    }
    return stale.length;
  }
  queueJoin(userId) {
    const now = Date.now();
    this.expireOrphanMatches(now);
    this.q("UPDATE matchmaking_queue SET status='expired',match_id=NULL WHERE status='queued' AND created<?", now - QUEUE_TTL_MS);
    const existing = this.q('SELECT * FROM matchmaking_queue WHERE user_id=?', userId)[0];
    if (existing?.status === 'queued' && Number(existing.created) > now - QUEUE_TTL_MS) return this.matchStatus(userId);
    if (existing && ['matched','playing'].includes(existing.status) && existing.match_id) {
      const m = this.q('SELECT * FROM matchmaking_matches WHERE id=?', existing.match_id)[0];
      if (m && ['matched','playing'].includes(m.status)) return this.matchStatus(userId);
    }
    const rating = Number(this._progress(userId).rating) || 1000;
    this.q("INSERT INTO matchmaking_queue(user_id,rating,created,status,match_id) VALUES(?,?,?,'queued',NULL) ON CONFLICT(user_id) DO UPDATE SET rating=excluded.rating,created=excluded.created,status='queued',match_id=NULL", userId, rating, now);
    return { status: 'queued', rating, created: now };
  }
  claimMatchPair() {
    const now = Date.now();
    this.expireOrphanMatches(now);
    this.q("UPDATE matchmaking_queue SET status='expired' WHERE status='queued' AND created<?", now - QUEUE_TTL_MS);
    const rows = this.q("SELECT user_id,rating,created FROM matchmaking_queue WHERE status='queued' ORDER BY created ASC LIMIT 40");
    const pair = choosePair(rows, now); if (!pair) return null;
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase();
    const p1 = Number(pair[0].user_id), p2 = Number(pair[1].user_id);
    this.q("INSERT INTO matchmaking_matches(id,p1,p2,rating1,rating2,status,created,updated) VALUES(?,?,?,?,?,'matched',?,?)", id, p1, p2, Number(pair[0].rating), Number(pair[1].rating), now, now);
    this.q("UPDATE matchmaking_queue SET status='matched',match_id=? WHERE user_id IN (?,?) AND status='queued'", id, p1, p2);
    return { id, p1, p2, rating1: Number(pair[0].rating), rating2: Number(pair[1].rating), status: 'matched' };
  }
  setMatchRoom(matchId, code) {
    this.q("UPDATE matchmaking_matches SET room_code=?,status='matched',updated=? WHERE id=? AND status='matched'", String(code), Date.now(), String(matchId));
    return this.q('SELECT * FROM matchmaking_matches WHERE id=?', String(matchId))[0] || null;
  }
  startMatch(matchId) {
    const now = Date.now();
    this.q("UPDATE matchmaking_matches SET status='playing',updated=? WHERE id=? AND status='matched'", now, String(matchId));
    this.q("UPDATE matchmaking_queue SET status='playing' WHERE match_id=? AND status='matched'", String(matchId));
    return true;
  }
  matchStatus(userId) {
    const now = Date.now();
    this.expireOrphanMatches(now);
    this.q("UPDATE matchmaking_queue SET status='expired',match_id=NULL WHERE user_id=? AND status='queued' AND created<?", Number(userId), now - QUEUE_TTL_MS);
    const q = this.q('SELECT * FROM matchmaking_queue WHERE user_id=?', userId)[0];
    if (!q) return { status: 'idle' };
    if (q.status === 'queued') {
      const pos = this.q("SELECT COUNT(*) c FROM matchmaking_queue WHERE status='queued' AND created<=?", q.created)[0]?.c || 1;
      return { status: 'queued', position: pos, waitedMs: Math.max(0, Date.now() - Number(q.created)), rating: Number(q.rating) };
    }
    if (q.match_id) {
      const m = this.q('SELECT * FROM matchmaking_matches WHERE id=?', q.match_id)[0];
      if (m) {
        const opponentId = Number(m.p1) === Number(userId) ? Number(m.p2) : Number(m.p1);
        const opponent = this.q('SELECT name FROM users WHERE id=?', opponentId)[0];
        return { status: m.status, code: m.room_code || null, opponent: opponent?.name || 'Raqib', rating: Number(q.rating), created: Number(m.created) };
      }
    }
    return { status: q.status || 'idle' };
  }
  leaveMatchQueue(userId) {
    const q = this.q('SELECT * FROM matchmaking_queue WHERE user_id=?', userId)[0];
    if (!q || q.status === 'idle') return { ok: true, status: 'idle' };
    if (q.status === 'playing') return { error: 'O‘yin boshlangan. Xonadan chiqish uchun o‘yin sahifasidan foydalaning.' };
    if (q.match_id) {
      const m = this.q('SELECT * FROM matchmaking_matches WHERE id=?', q.match_id)[0];
      if (m?.status === 'playing') return { error: 'O‘yin boshlangan. Xonadan chiqish uchun o‘yin sahifasidan foydalaning.' };
      this.q("UPDATE matchmaking_matches SET status='cancelled',updated=? WHERE id=? AND status='matched'", Date.now(), q.match_id);
      this.q("UPDATE matchmaking_queue SET status='cancelled',match_id=NULL WHERE match_id=? AND status IN ('queued','matched')", q.match_id);
      return { ok: true, status: 'cancelled', code: m?.room_code || null };
    }
    this.q("UPDATE matchmaking_queue SET status='cancelled',match_id=NULL WHERE user_id=? AND status='queued'", userId);
    return { ok: true, status: 'cancelled' };
  }
  cancelMatch(matchId) {
    const m = this.q('SELECT * FROM matchmaking_matches WHERE id=?', String(matchId))[0];
    if (!m || !['matched','queued'].includes(m.status)) return false;
    this.q("UPDATE matchmaking_matches SET status='cancelled',updated=? WHERE id=?", Date.now(), String(matchId));
    this.q("UPDATE matchmaking_queue SET status='cancelled',match_id=NULL WHERE match_id=? AND status IN ('matched','queued')", String(matchId));
    return true;
  }
  finishMatch(matchId, winnerId) {
    if (!matchId) return false;
    this.q("UPDATE matchmaking_matches SET status='complete',winner_id=?,updated=? WHERE id=? AND status='playing'", Number(winnerId) || null, Date.now(), String(matchId));
    this.q("UPDATE matchmaking_queue SET status='complete' WHERE match_id=? AND status='playing'", String(matchId));
    return true;
  }
  abortMatch(matchId) {
    if (!matchId) return false;
    this.q("UPDATE matchmaking_matches SET status='abandoned',updated=? WHERE id=? AND status IN ('matched','playing')", Date.now(), String(matchId));
    this.q("UPDATE matchmaking_queue SET status='abandoned' WHERE match_id=? AND status IN ('matched','playing')", String(matchId));
    return true;
  }
  matchById(matchId) { return this.q('SELECT * FROM matchmaking_matches WHERE id=?', String(matchId))[0] || null; }

  createEvent(title, description, starts, ends, adminId) {
    const id = crypto.randomUUID().slice(0, 12).toUpperCase(), now = Date.now();
    this.q('INSERT INTO platform_events(id,title,description,starts,ends,created_by,created,active) VALUES(?,?,?,?,?,?,?,1)', id, safeName(title, 64), safeName(description, 240), Number(starts) || now, Number(ends) || now + 7 * DAY, adminId, now);
    this.log(adminId, 'event_create', id, title); return id;
  }
  events(limit = 12) { return this.q('SELECT id,title,description,starts,ends FROM platform_events WHERE active=1 AND ends>? ORDER BY starts ASC LIMIT ?', Date.now(), Math.min(30, Math.max(1, limit | 0))); }
  deactivateEvent(id, adminId) { this.q('UPDATE platform_events SET active=0 WHERE id=?', id); this.log(adminId, 'event_deactivate', id, ''); }
  overview() { return { stats: this.stats(), maintenance: this.maintenance(), rooms: this.rooms(12), logs: this.logs(12), leaders: this.leaderboard('week', 'uno', 5), tournaments: this.tournamentList(8), clubs: this.clubList(8), events: this.events(8) }; }
}

function dayKeyOffset(days) {
  const d = new Date(Date.now() - days * DAY);
  // Date keys are computed in Tashkent; this avoids UTC midnight shifting the daily active count.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
