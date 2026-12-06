import { DurableObject } from 'cloudflare:workers';
export class Hub extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);this.q=(s,...a)=>ctx.storage.sql.exec(s,...a).toArray();
    this.q('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT,username TEXT,lang TEXT,ref INTEGER,created INTEGER,seen INTEGER,games INTEGER DEFAULT 0)');
    this.q('CREATE TABLE IF NOT EXISTS chats(id INTEGER PRIMARY KEY,title TEXT,type TEXT,added INTEGER,active INTEGER DEFAULT 1)');
    for(const [name,definition] of [['banned','INTEGER DEFAULT 0'],['uno_games','INTEGER DEFAULT 0'],['domino_games','INTEGER DEFAULT 0'],['wins','INTEGER DEFAULT 0']]){try{this.q(`ALTER TABLE users ADD COLUMN ${name} ${definition}`);}catch{}}
    this.q('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,game TEXT,host INTEGER,players INTEGER DEFAULT 0,status TEXT,created INTEGER,updated INTEGER)');
    this.q('CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT,updated INTEGER)');
    this.q('CREATE TABLE IF NOT EXISTS admin_logs(id INTEGER PRIMARY KEY AUTOINCREMENT,admin_id INTEGER,action TEXT,target TEXT,detail TEXT,created INTEGER)');
    this.q('CREATE TABLE IF NOT EXISTS broadcasts(id TEXT PRIMARY KEY,text TEXT,total INTEGER DEFAULT 0,sent INTEGER DEFAULT 0,failed INTEGER DEFAULT 0,status TEXT,created INTEGER)');
    this.q('CREATE TABLE IF NOT EXISTS game_events(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER,game TEXT,won INTEGER DEFAULT 0,created INTEGER)');
    this.q('CREATE INDEX IF NOT EXISTS idx_game_events_created ON game_events(created)');
    this.q('CREATE INDEX IF NOT EXISTS idx_game_events_user_game_created ON game_events(user_id,game,created)');
    this.q('CREATE INDEX IF NOT EXISTS idx_users_ref ON users(ref)');
    this.q('CREATE INDEX IF NOT EXISTS idx_rooms_status_updated ON rooms(status,updated)');
  }
  touch(u,sp=''){
    const n=Date.now(),p=String(sp).split('_'),r=p[0]==='ref'?+p[1]:p[0]==='r'?+p[2]:0;
    const existing=this.q('SELECT ref FROM users WHERE id=?',u.id)[0];
    if(existing){this.q('UPDATE users SET seen=?,name=?,username=?,lang=? WHERE id=?',n,u.name,u.username||null,u.lang||null,u.id);const valid=r&&r!==u.id&&this.q('SELECT 1 FROM users WHERE id=?',r).length;if(existing.ref==null&&valid)this.q('UPDATE users SET ref=? WHERE id=? AND ref IS NULL',r,u.id);return;}
    const ok=r&&r!==u.id&&this.q('SELECT 1 FROM users WHERE id=?',r).length;
    this.q('INSERT INTO users(id,name,username,lang,ref,created,seen) VALUES(?,?,?,?,?,?,?)',u.id,u.name,u.username||null,u.lang||null,ok?r:null,n,n);
  }
  me(id){const u=this.q('SELECT id,name,username,games,uno_games,domino_games,wins,banned,created,seen FROM users WHERE id=?',id)[0]||{};const refs=this.q('SELECT COUNT(*) c FROM users WHERE ref=?',id)[0].c;const weekly=this.q('SELECT COUNT(*) games,COALESCE(SUM(won),0) wins FROM game_events WHERE user_id=? AND created>?',id,Date.now()-7*864e5)[0];return {...u,refs,weeklyGames:weekly.games,weeklyWins:weekly.wins,challenge:{label:'Haftada 5 ta o‘yin',progress:Math.min(5,weekly.games),target:5,done:weekly.games>=5}};}
  isBanned(id){return !!(this.q('SELECT banned FROM users WHERE id=?',id)[0]?.banned);}
  game(ids,type='uno',winner=null){const n=Date.now();for(const id of ids){const won=winner===id?1:0;this.q('UPDATE users SET games=games+1,uno_games=uno_games+?,domino_games=domino_games+?,wins=wins+? WHERE id=?',type==='uno'?1:0,type==='domino'?1:0,won,id);this.q('INSERT INTO game_events(user_id,game,won,created) VALUES(?,?,?,?)',id,type,won,n);}}
  leaderboard(period='week',game='all',limit=10){const since=period==='all'?0:Date.now()-7*864e5;const filter=game==='uno'||game==='domino'? ' AND e.game=?':'';const args=filter?[since,game,Math.min(50,Math.max(1,limit|0))]:[since,Math.min(50,Math.max(1,limit|0))];return this.q(`SELECT u.name,COUNT(*) games,COALESCE(SUM(e.won),0) wins FROM game_events e JOIN users u ON u.id=e.user_id WHERE e.created>?${filter} GROUP BY e.user_id ORDER BY wins DESC,games DESC,u.name ASC LIMIT ?`,...args);}
  chat(c,on){this.q('INSERT INTO chats(id,title,type,added,active) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,type=excluded.type,active=excluded.active',c.id,c.title||'',c.type,Date.now(),on?1:0);}
  trackRoom(code,game,host,players,status){const n=Date.now();this.q('INSERT INTO rooms(code,game,host,players,status,created,updated) VALUES(?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET host=excluded.host,players=excluded.players,status=excluded.status,updated=excluded.updated',String(code),game,Number(host)||null,players||0,status,n,n);}
  closeRoom(code){this.q("UPDATE rooms SET status='closed',players=0,updated=? WHERE code=?",Date.now(),String(code));}
  rooms(limit=50){return this.q("SELECT code,game,host,players,status,created,updated FROM rooms WHERE status IN ('lobby','play') ORDER BY updated DESC LIMIT ?",Math.min(100,Math.max(1,limit|0)));}
  stats(){
    const d=864e5,n=Date.now(),c=(w,...a)=>this.q('SELECT COUNT(*) c FROM users '+w,...a)[0].c;
    return {total:c(''),new1:c('WHERE created>?',n-d),new7:c('WHERE created>?',n-7*d),act1:c('WHERE seen>?',n-d),act7:c('WHERE seen>?',n-7*d),invited:c('WHERE ref IS NOT NULL'),banned:c('WHERE banned=1'),games:this.q('SELECT COALESCE(SUM(games),0) s FROM users')[0].s,uno:this.q('SELECT COALESCE(SUM(uno_games),0) s FROM users')[0].s,domino:this.q('SELECT COALESCE(SUM(domino_games),0) s FROM users')[0].s,chats:this.q('SELECT COUNT(*) c FROM chats WHERE active=1')[0].c,rooms:this.q("SELECT COUNT(*) c FROM rooms WHERE status IN ('lobby','play')")[0].c,top:this.q('SELECT u.id,u.name,u.username,COUNT(*) n FROM users r JOIN users u ON u.id=r.ref GROUP BY r.ref ORDER BY n DESC LIMIT 5'),recent:this.q('SELECT id,name,username,games,seen,banned FROM users ORDER BY seen DESC LIMIT 8')};
  }
  listUsers(search='',limit=30,offset=0){const q=String(search||'').trim();if(q){const like='%'+q.replace(/[\\%_]/g,'\\$&')+'%';const id=Number(q);return this.q("SELECT id,name,username,games,uno_games,domino_games,wins,refs,banned,created,seen FROM (SELECT u.*,(SELECT COUNT(*) FROM users r WHERE r.ref=u.id) refs FROM users u) WHERE name LIKE ? ESCAPE '\\' OR username LIKE ? ESCAPE '\\' OR id=? ORDER BY seen DESC LIMIT ? OFFSET ?",like,like,Number.isFinite(id)?id:-1,Math.min(100,Math.max(1,limit|0)),Math.max(0,offset|0));}return this.q('SELECT u.id,u.name,u.username,u.games,u.uno_games,u.domino_games,u.wins,(SELECT COUNT(*) FROM users r WHERE r.ref=u.id) refs,u.banned,u.created,u.seen FROM users u ORDER BY u.seen DESC LIMIT ? OFFSET ?',Math.min(100,Math.max(1,limit|0)),Math.max(0,offset|0));}
  setBan(id,banned,adminId){const n=Date.now();this.q('INSERT INTO users(id,name,created,seen,banned) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET banned=excluded.banned',id,'Foydalanuvchi',n,n,banned?1:0);this.log(adminId,banned?'user_ban':'user_unban',id,'');return this.isBanned(id);}
  getSetting(key,def=''){const x=this.q('SELECT value FROM settings WHERE key=?',key)[0];return x?x.value:def;}
  setSetting(key,value,adminId){this.q('INSERT INTO settings(key,value,updated) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated=excluded.updated',key,String(value),Date.now());this.log(adminId,'setting',key,String(value).slice(0,250));return true;}
  maintenance(){return {enabled:this.getSetting('maintenance','0')==='1',message:this.getSetting('maintenance_message','Davra tez orada qaytadi.')}}
  log(adminId,action,target='',detail=''){this.q('INSERT INTO admin_logs(admin_id,action,target,detail,created) VALUES(?,?,?,?,?)',adminId,action,String(target),String(detail).slice(0,500),Date.now());}
  logs(limit=30){return this.q('SELECT id,admin_id,action,target,detail,created FROM admin_logs ORDER BY id DESC LIMIT ?',Math.min(100,Math.max(1,limit|0)));}
  broadcastTargets(limit=1000){return this.q('SELECT id FROM users WHERE banned=0 ORDER BY seen DESC LIMIT ?',Math.min(5000,Math.max(1,limit|0))).map(x=>x.id);}
  createBroadcast(id,text,total,adminId){this.q('INSERT INTO broadcasts(id,text,total,status,created) VALUES(?,?,? ,?,?)',id,text,total,'queued',Date.now());this.log(adminId,'broadcast',id,`receptors=${total}`);}
  updateBroadcast(id,sent,failed,status){this.q('UPDATE broadcasts SET sent=?,failed=?,status=? WHERE id=?',sent,failed,status,id);}
  broadcast(id){return this.q('SELECT id,text,total,sent,failed,status,created FROM broadcasts WHERE id=?',id)[0]||null;}
  overview(){return {stats:this.stats(),maintenance:this.maintenance(),rooms:this.rooms(12),logs:this.logs(12),leaders:this.leaderboard('week','all',5)};}
}
