import { DurableObject } from 'cloudflare:workers';
export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.q = (s, ...a) => ctx.storage.sql.exec(s, ...a).toArray();
    this.q('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT,username TEXT,lang TEXT,ref INTEGER,created INTEGER,seen INTEGER,games INTEGER DEFAULT 0)');
    this.q('CREATE TABLE IF NOT EXISTS chats(id INTEGER PRIMARY KEY,title TEXT,type TEXT,added INTEGER,active INTEGER DEFAULT 1)');
  }
  touch(u, sp = '') {
    const n = Date.now(), p = String(sp).split('_'), r = p[0] === 'ref' ? +p[1] : p[0] === 'r' ? +p[2] : 0;
    const existing = this.q('SELECT ref FROM users WHERE id=?', u.id)[0];
    if (existing) {
      this.q('UPDATE users SET seen=?,name=?,username=? WHERE id=?', n, u.name, u.username || null, u.id);
      const validRef = r && r !== u.id && this.q('SELECT 1 FROM users WHERE id=?', r).length;
      if (existing.ref == null && validRef) this.q('UPDATE users SET ref=? WHERE id=? AND ref IS NULL', r, u.id);
      return;
    }
    const ok = r && r !== u.id && this.q('SELECT 1 FROM users WHERE id=?', r).length;
    this.q('INSERT INTO users(id,name,username,lang,ref,created,seen) VALUES(?,?,?,?,?,?,?)', u.id, u.name, u.username || null, u.lang || null, ok ? r : null, n, n);
  }
  me(id) { return { refs: this.q('SELECT COUNT(*) c FROM users WHERE ref=?', id)[0].c }; }
  game(ids) { for (const id of ids) this.q('UPDATE users SET games=games+1 WHERE id=?', id); }
  chat(c, on) { this.q('INSERT INTO chats(id,title,type,added,active) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,active=excluded.active', c.id, c.title || '', c.type, Date.now(), on ? 1 : 0); }
  stats() {
    const d = 864e5, n = Date.now(), c = (w, ...a) => this.q('SELECT COUNT(*) c FROM users ' + w, ...a)[0].c;
    return { total: c(''), new1: c('WHERE created>?', n - d), new7: c('WHERE created>?', n - 7 * d), act1: c('WHERE seen>?', n - d), act7: c('WHERE seen>?', n - 7 * d), invited: c('WHERE ref IS NOT NULL'),
      games: this.q('SELECT COALESCE(SUM(games),0) s FROM users')[0].s, chats: this.q('SELECT COUNT(*) c FROM chats WHERE active=1')[0].c,
      top: this.q('SELECT u.name name,COUNT(*) n FROM users r JOIN users u ON u.id=r.ref GROUP BY r.ref ORDER BY n DESC LIMIT 5') };
  }
}
