import { sprite, cardHTML, backHTML, COLORS, info, rank, cardName } from '/cards.js';

const $ = s => document.querySelector(s);
const AVS = ['🦊', '🐼', '🦁', '🐸', '🐙', '🦄', '🐯', '🐵', '🐻', '🐰', '🦉', '🐲'];
const EMO = ['👍', '😂', '😡', '🔥', '😭', '🤝'];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} };
const SS = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch {} };
const TG = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
const TG_INIT = TG && typeof TG.initData === 'string' ? TG.initData : '';
const TG_USER = TG_INIT && TG && TG.initDataUnsafe ? TG.initDataUnsafe.user : null;
const ME = TG_USER && TG_USER.id ? Number(TG_USER.id) : 0;
let BOT = '';
if (TG) {
  try { TG.ready(); TG.expand(); TG.setHeaderColor('#04191e'); TG.setBackgroundColor('#04191e'); } catch {}
}
// Har bir oyna o'z "shaxsi"ga ega (sessionStorage): ikki oynada yonma-yon sinash mumkin, yangilansa joyiga qaytadi.
const tok = SS('tok') || (() => { const t = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)) + Date.now(); SS('tok', t); return t; })();

let name = TG_USER ? ([TG_USER.first_name, TG_USER.last_name].filter(Boolean).join(' ').slice(0, 14) || 'Mehmon') : (LS('name') || ''), av = TG_USER ? AVS[ME % AVS.length] : (LS('av') || AVS[0]), ws, code, V, mute = LS('mute') === '1', retry = 0, dead = true, fresh = true;
let armed = false, pickId = null, srcRect = null, srcId = 0, srcAt = 0, autoSolo = false, watchMode = false, profileData = null;
let matchmakingTimer = 0, matchmakingBusy = false, lastPongAt = 0, shopCatalogData = null, shopFilter = 'all';

document.body.classList.toggle('cb', LS('cb') === '1');
$('#cbt').checked = LS('cb') === '1';
$('#sprite').innerHTML = sprite;

// ======================= OVOZ =======================
let ac, nb;
const AC = () => { if (mute) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; } catch { return null; } };
function tone(f, d = .1, type = 'sine', v = .07, at = 0, to) {
  try {
    const a = AC(); if (!a) return; const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + .03);
  } catch {}
}
function noise(d = .08, v = .1, at = 0, f1 = 1200, f2 = 7000) {
  try {
    const a = AC(); if (!a) return;
    if (!nb) { nb = a.createBuffer(1, a.sampleRate, a.sampleRate); const c = nb.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; }
    const t = a.currentTime + at, s = a.createBufferSource(), hp = a.createBiquadFilter(), lp = a.createBiquadFilter(), g = a.createGain();
    s.buffer = nb; hp.type = 'highpass'; hp.frequency.value = f1; lp.type = 'lowpass'; lp.frequency.value = f2;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(a.destination); s.start(t, Math.random() * .5, d + .02);
  } catch {}
}
const sfx = {
  tap: () => tone(620, .05, 'triangle', .05),
  slap: () => { noise(.09, .16, 0, 700, 5000); tone(150, .12, 'sine', .12, 0, 70); },
  whoosh: () => noise(.28, .06, 0, 400, 3200),
  deal: () => noise(.05, .08, 0, 1800, 9000),
  turn: () => { tone(660, .12, 'sine', .07); tone(990, .16, 'sine', .05, .1); },
  nope: () => tone(140, .14, 'sawtooth', .05, 0, 90),
  uno: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .16, 'square', .04, i * .07)),
  skip: () => { tone(300, .25, 'sawtooth', .05, 0, 120); noise(.2, .08); },
  rev: () => { tone(300, .32, 'triangle', .06, 0, 900); tone(900, .32, 'triangle', .04, 0, 300); },
  plus: () => { tone(200, .35, 'sawtooth', .06, 0, 90); noise(.25, .1, 0, 200, 2000); },
  wild: () => [392, 494, 587, 784].forEach((f, i) => tone(f, .2, 'triangle', .06, i * .06)),
  catch: () => { tone(880, .12, 'square', .06); tone(440, .25, 'square', .06, .1); },
  win: () => [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, .3, 'triangle', .07, i * .12)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, .3, 'triangle', .05, i * .16)),
};
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };

// ======================= YORDAMCHILAR =======================
const send = o => ws && ws.readyState === 1 && ws.send(JSON.stringify(o));
const pl = id => V && V.players.find(p => p.id === id);
const nm = id => id === V.me ? 'Siz' : (pl(id) ? pl(id).name : '?');
const pcol = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 52% 40%)`; };
const fxl = $('#fx');
const ctr = el => { const r = el.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width }; };
const charEl = id => id === V.me ? $('#me .char') : (document.querySelector(`#s-${id} .char`));
const headPos = id => { const c = charEl(id), h = c && c.querySelector('.hd'); return h && h.offsetWidth ? ctr(h) : { cx: innerWidth / 2, cy: id === V.me ? innerHeight - 150 : 120, w: 50 }; };
const rotOf = id => ((id * 53) % 41) - 20;
const pileStyle = id => `style="--ox:${((id * 29) % 17) - 8}px;--oy:${((id * 13) % 15) - 7}px;--rot:${rotOf(id)}deg"`;
const pulse = (el, cls, ms = 900) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); };
const safe = f => async (...a) => { try { await f(...a); } catch (e) { console.error(e); } };

function toast(t) {
  const e = $('#toast'); e.textContent = t; e.hidden = false; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = '';
  clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 2000);
}
function splash(text, { color = '#fcd116', sm = false } = {}) {
  const old = document.getElementById('splash'); if (old) old.remove();
  const e = document.createElement('div'); e.id = 'splash'; if (sm) e.className = 'sm'; e.style.setProperty('--sc', color); e.textContent = text;
  fxl.appendChild(e); setTimeout(() => e.remove(), 1500);
}
function flash(color) { const e = document.createElement('div'); e.className = 'flash'; e.style.setProperty('--fc', color); document.body.appendChild(e); setTimeout(() => e.remove(), 700); }
function shake() { pulse($('#stage'), 'shake', 500); }
function floatText(text, p, color) {
  const e = document.createElement('div'); e.className = 'fnum'; e.textContent = text; e.style.left = p.cx + 'px'; e.style.top = p.cy + 'px'; if (color) e.style.color = color;
  fxl.appendChild(e); setTimeout(() => e.remove(), 1300);
}
function sparks(p, color, n = 12) {
  for (let i = 0; i < n; i++) {
    const e = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 70;
    e.className = 'spark'; e.style.cssText = `left:${p.cx}px;top:${p.cy}px;--c:${color};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;--rr:${Math.random() * 360}deg`;
    fxl.appendChild(e); setTimeout(() => e.remove(), 750);
  }
}
function burst(p, color, scale = 6) {
  const e = document.createElement('div'); e.className = 'burst'; e.style.cssText = `left:${p.cx}px;top:${p.cy}px;--bc:${color};--bs:${scale}`;
  fxl.appendChild(e); setTimeout(() => e.remove(), 900);
}
function stamp(p) {
  const e = document.createElement('div'); e.className = 'stamp'; e.style.cssText = `left:${p.cx}px;top:${p.cy}px`;
  const sh = (w, c) => `<g fill="none" stroke="${c}" stroke-width="${w}"><circle r="54"/><line x1="-38" y1="-38" x2="38" y2="38"/></g>`;
  e.innerHTML = `<svg viewBox="-70 -70 140 140">${sh(34, '#101010')}${sh(20, '#e0282e')}</svg>`;
  fxl.appendChild(e); setTimeout(() => e.remove(), 1150);
}

// Karta bir joydan ikkinchi joyga uchadi. Nima bo'lsa ham "ruh" element oxirida albatta olib tashlanadi.
async function flight(html, from, to, { dur = 520, delay = 0, arc = 70, spin = 0 } = {}) {
  const e = document.createElement('div'); e.className = 'ghost';
  e.style.cssText = `left:${from.cx - from.w / 2}px;top:${from.cy - from.w * .75}px;width:${from.w}px;--w:${from.w}px`; e.innerHTML = html; fxl.appendChild(e);
  try {
    const dx = to.cx - from.cx, dy = to.cy - from.cy, s = to.w / from.w, r0 = from.rot || 0, r1 = to.rot || 0;
    if (!e.animate) { await sleep(delay + dur); return; }
    const a = e.animate([
      { transform: `translate(0px,0px) rotate(${r0}deg) scale(1)` },
      { transform: `translate(${dx * .5}px,${dy * .5 - arc}px) rotate(${(r0 + r1) / 2 + spin}deg) scale(${(1 + s) / 2 * 1.12})`, offset: .5 },
      { transform: `translate(${dx}px,${dy}px) rotate(${r1}deg) scale(${s})` }
    ], { duration: dur, delay, easing: 'cubic-bezier(.3,.7,.25,1)', fill: 'both' });
    await new Promise(res => { let d = 0; const f = () => { if (!d) { d = 1; res(); } }; a.onfinish = f; a.oncancel = f; setTimeout(f, dur + delay + 600); });
  } finally { e.remove(); }
}

let cfRaf = 0;
function confetti(n = 190) {
  const cv = $('#cf'), x = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = [...Object.values(COLORS), '#fffdf7', '#f6b93b'];
  const P = Array.from({ length: n }, (_, i) => ({ x: innerWidth * (i % 2 ? .15 : .85), y: innerHeight * .75, vx: (i % 2 ? 1 : -1) * (Math.random() * 9 + 2), vy: -Math.random() * 18 - 8, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[Math.random() * cols.length | 0], s: Math.random() * 9 + 6 }));
  cancelAnimationFrame(cfRaf); let f = 0;
  (function t() {
    x.clearRect(0, 0, innerWidth, innerHeight);
    P.forEach(p => { p.vy += .38; p.vx *= .992; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.fillStyle = p.c; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.scale(1, Math.abs(Math.cos(p.r * 2)) + .2); x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); });
    if (++f < 240) cfRaf = requestAnimationFrame(t); else x.clearRect(0, 0, innerWidth, innerHeight);
  })();
}

// ======================= RENDER =======================
const hold = new Set();           // animatsiya tugaguncha yashirin turadigan stol kartalari
const handEls = new Map();
const showing = v => v.phase === 'play' || v.phase === 'over';

function dirSVG(dir) {
  const arrows = [30, 150, 210, 330].map(a => {
    const r = a * Math.PI / 180, x = 50 * Math.cos(r), y = 32 * Math.sin(r), ang = Math.atan2(32 * Math.cos(r), -50 * Math.sin(r)) * 180 / Math.PI + (dir < 0 ? 180 : 0);
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${ang.toFixed(1)})"><path d="M-5 -6L3 0L-5 6" fill="none" style="stroke:var(--cur)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }).join('');
  return `<svg viewBox="-60 -40 120 80" preserveAspectRatio="none"><ellipse rx="50" ry="32" fill="none" style="stroke:var(--cur)" stroke-opacity=".5" stroke-width="1.6" stroke-dasharray="3 5"/>${arrows}</svg>`;
}

function render(first) {
  const v = V;
  $('#home').hidden = true; $('#room').hidden = false; $('#tabs').hidden = true; $('#code').textContent = v.code;
  $('#table').classList.toggle('lob', v.phase === 'lobby');
  renderSeats(); renderPile(); renderHand(first); renderMe(); renderHUD(); renderLobby(); renderOver();
}

function renderSeats() {
  const v = V, list = v.players.filter(p => !p.w), n = list.length, k = list.findIndex(p => p.id === v.me), g = v.g;
  const others = k >= 0 ? [...list.slice(k + 1), ...list.slice(0, k)] : list;
  const box = $('#seats'), keep = new Set(), tw = Math.min(innerWidth * 1.2, 880, innerHeight * .82), R = Math.min(37, (innerWidth / 2 - 62) / tw * 100);
  others.forEach((p, i) => {
    const a = Math.PI / 2 + 2 * Math.PI * (i + (k >= 0 ? 1 : 0)) / n, x = 50 + R * Math.cos(a), y = 50 + 41 * Math.sin(a);
    const id = 's-' + p.id; keep.add(id);
    let el = document.getElementById(id);
    if (!el) { box.insertAdjacentHTML('beforeend', `<div class="seat" id="${id}"><div class="char"><div class="hd"><span class="e"></span></div><div class="sh"></div><em class="cnt"></em></div><div class="fan"></div><div class="sname"><span class="seat-name"></span><small class="seat-offline-count" hidden></small></div></div>`); el = box.lastElementChild; }
    el.style.left = x.toFixed(2) + '%'; el.style.top = y.toFixed(2) + '%'; el.style.setProperty('--pc', pcol(p.id));
    el.classList.toggle('on', v.phase === 'play' && !!g && g.turn === p.id); el.classList.toggle('off', !p.on);
    el.classList.toggle('caught', !!(g && g.uno === p.id && v.phase === 'play'));
    el.querySelector('.char').classList.toggle('sad', v.phase === 'over' && v.winner !== p.id);
    el.querySelector('.e').textContent = p.av; el.querySelector('.seat-name').textContent = (p.bot ? '🤖 ' : '') + p.name;
    const offlineLabel=el.querySelector('.seat-offline-count');offlineLabel.hidden=!!p.on||!p.offlineUntil;if(!offlineLabel.hidden)offlineLabel.dataset.offlineUntil=String(p.offlineUntil);else delete offlineLabel.dataset.offlineUntil;
    const c = el.querySelector('.cnt'); c.textContent = p.n || ''; c.hidden = !p.n;
    if (c.dataset.n !== undefined && c.dataset.n !== String(p.n)) pulse(c, 'bump', 420); c.dataset.n = p.n;
    const f = el.querySelector('.fan'), m = Math.min(p.n, 7);
    while (f.children.length > m) f.lastElementChild.remove();
    while (f.children.length < m) f.insertAdjacentHTML('beforeend', backHTML(f.dataset.i ? 'pop' : ''));
    f.dataset.i = '1';
    [...f.children].forEach((cd, j) => { cd.style.setProperty('--x', ((j - (m - 1) / 2) * 9) + 'px'); cd.style.setProperty('--r', ((j - (m - 1) / 2) * 7) + 'deg'); });
  });
  [...box.children].forEach(e => { if (!keep.has(e.id)) e.remove(); });
}

function renderMe() {
  const v = V, p = pl(v.me), el = $('#me'), show = !!p && !p.w && v.phase !== 'lobby';
  el.hidden = !show; if (!show) return;
  el.style.setProperty('--pc', pcol(p.id)); el.querySelector('.e').textContent = p.av; el.querySelector('.sname').textContent = p.name;
  el.classList.toggle('on', v.phase === 'play' && !!v.g && v.g.turn === v.me);
  el.querySelector('.char').classList.toggle('sad', v.phase === 'over' && v.winner !== v.me);
}

function renderPile() {
  if (!V) return;
  const g = V.g, disc = $('#disc'), deck = $('#deck'), tb = $('#table');
  if (!g) { disc.innerHTML = ''; deck.innerHTML = ''; return; }
  const ids = g.pile, have = new Map();
  for (const e of [...disc.children]) { if (e.dataset.id) have.set(+e.dataset.id, e); else e.remove(); }
  for (const [id, e] of have) if (!ids.includes(id)) e.remove();
  ids.forEach((id, i) => {
    let e = have.get(id);
    if (!e) { disc.insertAdjacentHTML('beforeend', cardHTML(id, hold.has(id) ? 'hold' : '', pileStyle(id))); e = disc.lastElementChild; }
    e.style.zIndex = i;
  });
  if (info(g.top).c === 'w' && !hold.has(g.top)) disc.insertAdjacentHTML('beforeend', `<i class="pick" style="--pc:${COLORS[g.color]}"></i>`);
  if (!deck.firstChild) deck.innerHTML = backHTML() + backHTML() + backHTML() + '<small></small>';
  deck.querySelector('small').textContent = g.deck;
  if (tb.dataset.col !== g.color) { tb.dataset.col = g.color; tb.style.setProperty('--cur', COLORS[g.color]); tb.style.setProperty('--cur-a', COLORS[g.color] + '77'); pulse($('#glow'), 'p', 700); }
  const d = $('#dir'); if (d.dataset.d !== String(g.dir)) { d.dataset.d = g.dir; d.innerHTML = dirSVG(g.dir); }
}

function renderHand(first) {
  const hd = $('#hand'), v = V, g = v.g;
  const ids = showing(v) ? [...v.hand].sort((a, b) => rank(a) - rank(b)) : [];
  const n = ids.length, mid = (n - 1) / 2, cw = Math.min(108, Math.max(72, innerWidth * .23));
  const sp = Math.min(64, (innerWidth - cw - 44) / Math.max(n - 1, 1));
  const myTurn = v.phase === 'play' && g && g.turn === v.me, okSet = new Set(myTurn ? g.can : []);
  for (const [id, el] of handEls) if (!ids.includes(id)) { el.remove(); handEls.delete(id); }
  ids.forEach((id, i) => {
    let el = handEls.get(id);
    if (!el) {
      hd.insertAdjacentHTML('beforeend', `<div class="slot" data-id="${id}" tabindex="0" role="button" aria-label="${cardName(id)}">${cardHTML(id)}</div>`);
      el = hd.lastElementChild; handEls.set(id, el);
      if (first) { const c = el.querySelector('.card'); if (c.animate) c.animate([{ opacity: 0, transform: 'translateY(140px) scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: i * 40, easing: 'cubic-bezier(.2,.9,.3,1.1)', fill: 'backwards' }); }
      else el.classList.add('arrive');
    }
    const o = i - mid;
    el.style.setProperty('--x', (o * sp).toFixed(1) + 'px'); el.style.setProperty('--y', (Math.abs(o) ** 1.7 * (n > 12 ? 1.1 : 2.2)).toFixed(1) + 'px');
    el.style.setProperty('--r', (o * Math.min(6, 40 / Math.max(n, 1))).toFixed(1) + 'deg'); el.style.setProperty('--z', i);
    el.classList.toggle('ok', myTurn && okSet.has(id)); el.classList.toggle('no', myTurn && !okSet.has(id));
  });
}

function renderHUD() {
  const v = V, g = v.g, play = v.phase === 'play' && g, me = v.me;
  const inGame = !!(g && g.order.includes(me)), spec = !!v.spectator || !!(pl(me) && pl(me).w);
  const mine = play && inGame && g.turn === me, cur = play ? pl(g.turn) : null;
  if (!mine || v.hand.length !== 2) armed = armed && mine && v.hand.length === 2;
  const t = $('#turn'); t.hidden = !play; t.className = mine ? 'mine' : '';
  t.textContent = !play ? '' : spec ? "Tomosha qilyapsiz — keyingi raundda qo'shilasiz"
    : mine ? (g.pend ? `Ustiga qo'ying yoki +${g.pend} oling` : g.drew != null ? 'Tortilgan kartani tashlang yoki qoldiring' : 'Sizning navbatingiz')
    : g.chal ? `${cur.av} ${cur.name} +4 ga javob bermoqda…` : `${cur.av} ${cur.name} o'ynayapti…`;
  const canDraw = !!(mine && !g.chal && g.drew == null);
  $('#deck').classList.toggle('can', canDraw);
  const db = $('#drawb'); db.textContent = g && g.pend ? `+${g.pend} olish` : 'Tortish'; db.classList.toggle('idle', !canDraw);
  $('#pass').hidden = !(mine && g.drew != null);
  const late = !!(play && g.uno === me), canArm = mine && v.hand.length === 2 && !g.chal;
  const ub = $('#unob'); ub.hidden = !(late || canArm); ub.classList.toggle('on', armed && !late); ub.classList.toggle('urgent', late);
  ub.textContent = armed && !late ? 'UNO ✓' : 'UNO!';
  const cb = $('#catchb'), tgt = play && g.uno && g.uno !== me && inGame ? pl(g.uno) : null; cb.hidden = !tgt;
  if (tgt) cb.textContent = `Ushla! ${tgt.name} UNO demadi`;
  const ch = $('#chal'), mineChal = play && g.chal && g.chal.to === me; ch.hidden = !mineChal;
  if (mineChal) $('#chalt').textContent = `${nm(g.chal.by)} rang tanladi. Ishonmasangiz, e'tiroz bildiring.`;
  const hostOff = pl(v.host) && !pl(v.host).on;
  $('#skipb').hidden = !(play && v.host === me && cur && !cur.on && !cur.bot);
  $('#claim').hidden = $('#claim2').hidden = !(hostOff && v.host !== me && !spec);
  $('#hand').style.display = showing(v) ? '' : 'none';
  $('#acts').hidden = !showing(v) || spec;
}

function updateOfflineCountdowns() {
  document.querySelectorAll('[data-offline-until]').forEach(el => {
    const seconds = Math.max(0, Math.ceil((Number(el.dataset.offlineUntil) - Date.now()) / 1000));
    el.textContent = seconds > 0 ? `Qayta ulanish: ${seconds}s` : 'Chiqarilmoqda…';
  });
}
setInterval(updateOfflineCountdowns, 1000);

function renderLobby() {
  const v = V, ov = $('#lobby'); ov.hidden = v.phase !== 'lobby'; if (v.phase !== 'lobby') return;
  const c = $('#codes'); if (c.dataset.c !== v.code) { c.dataset.c = v.code; c.innerHTML = [...v.code].map((ch, i) => `<div class="kf" style="--d:${i * .16 + .15}s"><span>${ch}</span></div>`).join(''); }
  const host = v.host === v.me;
  $('#plist').innerHTML = v.players.map(p => `<div class="pl ${p.on ? '' : 'off'}"><div class="a" style="background:${pcol(p.id)}">${p.av}</div><div class="n">${esc(p.name)}${p.id === v.me ? '<small>(siz)</small>' : ''}${p.bot ? '<small>bot</small>' : ''}${p.id === v.host ? ' 👑' : ''}${!p.on && p.offlineUntil ? `<small class="offline-note" data-offline-until="${Number(p.offlineUntil)}"></small>` : ''}</div>${host && p.id !== v.me && !v.matchmaking ? `<button class="x" data-k="${p.id}" aria-label="Chiqarish">×</button>` : ''}</div>`).join('');
  updateOfflineCountdowns();
  $('#stack').checked = v.rules.stack; $('#chalr').checked = v.rules.chal && !v.rules.stack; $('#match').checked = v.rules.match;
  $('#stack').disabled = $('#match').disabled = !host; $('#chalr').disabled = !host || v.rules.stack;
  const offlinePlayers=v.players.filter(p=>!p.on&&!p.bot);$('#go').hidden = !host; $('#go').disabled = v.players.length < 2 || offlinePlayers.length > 0; $('#botb').hidden = !host; $('#botb').disabled = v.players.length >= 10;
  $('#wait2').textContent = v.spectator ? 'Tomoshabin rejimi — o‘yinchilarni kutyapsiz. Kartalar qo‘llari maxfiy qoladi.' : v.matchmaking ? 'Raqib topildi. Ikkala o‘yinchi ulanganida o‘yin avtomatik boshlanadi.' : v.tournament ? 'Turnir uchrashuvi — faqat belgilangan ikki ishtirokchi o‘ynaydi.' : v.challenge ? 'Challenge — raqibingizni kutyapsiz.' : host ? "Kamida 2 kishi kerak: do'st chaqiring yoki bot qo'shing" : "Xona egasi o'yinni boshlaydi…";
  $('#wait2').hidden = !v.spectator && host && v.players.length >= 2 && offlinePlayers.length === 0;
  if (!v.spectator && host && offlinePlayers.length) $('#wait2').textContent = `${offlinePlayers.length} o‘yinchi uzilgan. Ular qayta ulanishi uchun 30 soniya berilgan.`;
  $('#go').hidden = v.spectator || !host || !!v.matchmaking; $('#botb').hidden = v.spectator || !host || !!v.tournament || !!v.challenge || !!v.matchmaking; $('#claim').hidden = v.spectator || $('#claim').hidden;
  document.querySelector('.rules').hidden = !!v.spectator || !!v.tournament || !!v.challenge || !!v.matchmaking;
}

function renderOver() {
  const v = V, ov = $('#over'); ov.hidden = v.phase !== 'over'; if (v.phase !== 'over') return;
  const w = pl(v.winner), host = v.host === v.me, mw = v.mw, d = mw ? '3.4s' : '2.7s';
  ov.style.animationDelay = d; ov.querySelector('.pan').style.animationDelay = d;
  $('#trophy').hidden = !mw;
  $('#ovt').textContent = mw ? (w.id === v.me ? "Siz o'yinni yutdingiz!" : `${w.av} ${w.name} o'yinni yutdi!`) : (w.id === v.me ? 'Siz yutdingiz! 🎉' : `${w.av} ${w.name} yutdi!`);
  $('#ovs').textContent = `Raund ochkosi: +${v.gain}${v.rules.match ? ` · maqsad ${v.target}` : ''}`;
  const max = v.rules.match ? v.target : Math.max(1, ...v.players.map(p => p.pts));
  $('#score').innerHTML = [...v.players].sort((a, b) => b.pts - a.pts).map(p => `<div class="bar ${p.id === v.winner ? 'win' : ''}"><i class="fill" style="--p:${Math.min(100, p.pts / max * 100)}%"></i><div class="a" style="background:${pcol(p.id)}">${p.av}</div><div>${esc(p.name)}${p.id === v.winner ? `<span class="g">+${v.gain}</span>` : ''}<small>${p.id === v.winner ? 'kartalarini tugatdi' : p.w ? 'tomosha qildi' : `qo'lida ${p.n} karta · ${v.rest[p.id] || 0} ochko`}</small></div><b>${p.pts}</b></div>`).join('');
  $('#again').hidden = !host || !!v.tournament || !!v.challenge || !!v.matchmaking; $('#again').textContent = mw ? 'Yangi match' : 'Keyingi raund'; $('#wait').hidden = host;
  if (v.tournament) $('#wait').textContent = 'Turnir natijasi qayd etildi. Keyingi bosqich havolasi Turnir bo‘limida ko‘rinadi.';
  else if (v.challenge) $('#wait').textContent = 'Challenge yakunlandi. Natijangizni ulashing yoki yangi duel yarating.';
  else if (v.matchmaking) $('#wait').textContent = 'Tasodifiy match yakunlandi. Yangi raqib uchun bosh sahifadan yana qidiruv boshlang.';
}

// ======================= ANIMATSIYALAR =======================
let chain = Promise.resolve(), backlog = 0;
function enqueue(evs) {
  backlog++;
  chain = chain.then(async () => {
    const fast = backlog > 3 || document.hidden;   // juda ko'p navbat to'planib qolsa, animatsiya tezlashadi
    for (const e of evs) { const h = E[e.k]; if (h) { try { await h(e, fast); } catch (err) { console.error(err); } } }
    for (const e of evs) if (e.k === 'p') release(e.c); else if (e.k === 'deal' && V && V.g) release(V.g.top);
    if (--backlog === 0) idle();
  });
}
function release(id) {
  if (id == null || !V) return; hold.delete(id); const c = $(`#disc .card[data-id="${id}"]`); if (c) c.classList.remove('hold'); renderPile();
}
function idle() {
  $('#table').classList.remove('dealing');
  for (const el of $('#hand').querySelectorAll('.slot.arrive')) el.classList.remove('arrive');
}
async function arrive(slot, from, delay, fast) {
  if (fast) { slot.classList.remove('arrive'); return; }
  const card = slot.querySelector('.card'), t = ctr(card), rot = parseFloat(slot.style.getPropertyValue('--r')) || 0;
  setTimeout(sfx.deal, delay);
  await flight(backHTML(), from, { cx: t.cx, cy: t.cy, w: slot.offsetWidth, rot }, { dur: 480, delay, arc: 50 });
  slot.classList.remove('arrive');
  const svg = card.querySelector('svg'); if (svg && svg.animate) svg.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 190, easing: 'ease-out' });
}
const deckFrom = () => { const d = $('#deck'), c = ctr(d); return { cx: c.cx, cy: c.cy, w: d.offsetWidth * .92 }; };

const E = {
  async deal(e, fast) {
    const g = V.g, order = g.order, n = order.length, mine = [...$('#hand').querySelectorAll('.slot.arrive')];
    if (fast) { idle(); return; }
    $('#table').classList.add('dealing'); sfx.whoosh(); noise(.5, .06, .05, 600, 4000);
    const step = Math.max(38, Math.min(100, 2600 / (7 * n))), from = deckFrom(), jobs = [];
    let k = 0;
    for (let r = 0; r < 7; r++) order.forEach(pid => {
      const delay = k++ * step;
      if (pid === V.me) { const el = mine[r]; if (el) jobs.push(arrive(el, from, delay, false)); }
      else jobs.push(flight(backHTML(), from, { ...headPos(pid), w: 28 }, { dur: 400, delay, arc: 40 }));
    });
    await Promise.all(jobs);
    $('#table').classList.remove('dealing'); sfx.deal();
    const top = $(`#disc .card[data-id="${g.top}"]`);
    if (top) { const t = ctr(top); await flight(cardHTML(g.top), from, { cx: t.cx, cy: t.cy, w: top.offsetWidth, rot: rotOf(g.top) }, { dur: 500, arc: 50 }); sfx.slap(); }
  },
  async p(e, fast) {
    const card = $(`#disc .card[data-id="${e.c}"]`), me = e.p === V.me;
    pulse(charEl(e.p), 'cheer', 700);
    let from;
    if (me && srcRect && srcId === e.c && Date.now() - srcAt < 4000) from = { cx: srcRect.left + srcRect.width / 2, cy: srcRect.top + srcRect.height / 2, w: srcRect.width };
    else { const h = headPos(e.p); from = { cx: h.cx, cy: h.cy + (me ? -40 : 40), w: me ? 80 : 34 }; }
    srcRect = null; srcId = 0;
    if (card && !fast) { const t = ctr(card); sfx.whoosh(); await flight(cardHTML(e.c), from, { cx: t.cx, cy: t.cy, w: card.offsetWidth, rot: rotOf(e.c) }, { dur: 480, arc: 80, spin: (Math.random() - .5) * 50 }); }
    release(e.c);
    const c2 = $(`#disc .card[data-id="${e.c}"]`), t = c2 ? ctr(c2) : { cx: innerWidth / 2, cy: innerHeight / 2 };
    if (c2) pulse(c2, 'land', 420);
    pulse($('#ring'), 'hit', 560);
    sfx.slap(); const col = COLORS[e.col]; sparks(t, col, 10);
    const c = info(e.c);
    if (c.c === 'w') { burst(t, col, 7); sfx.wild(); flash(col + '66'); }
    if (c.v === 'f') { shake(); buzz(80); }
    if (!fast) await sleep(c.c === 'w' ? 400 : 160);
  },
  async draw(e, fast) {
    if (!e.n) return;
    const from = deckFrom(), me = e.p === V.me;
    if (me) {
      const els = [...$('#hand').querySelectorAll('.slot.arrive')].slice(0, e.n);
      await Promise.all(els.map((el, i) => arrive(el, from, i * 140, fast)));
    } else if (!fast) {
      const to = { ...headPos(e.p), w: 28 }, m = Math.min(e.n, 5);
      sfx.whoosh(); await Promise.all(Array.from({ length: m }, (_, i) => flight(backHTML(), from, to, { dur: 440, delay: i * 130, arc: 50 })));
    }
    if (e.pen) { pulse(charEl(e.p), 'hurt', 600); if (e.n >= 2) sfx.plus(); floatText(`+${e.n}`, headPos(e.p), '#ff6b6b'); if (me) buzz(120); if (!fast) await sleep(300); }
  },
  async skip(e, fast) { stamp(headPos(e.p)); pulse(charEl(e.p), 'dizzy', 1000); sfx.skip(); if (e.p === V.me) buzz(100); if (!fast) await sleep(550); },
  async rev(e, fast) { pulse($('#dir'), 'x', 1100); sfx.rev(); toast("Yo'nalish almashdi"); if (!fast) await sleep(350); },
  async uno(e) { splash('UNO!'); sfx.uno(); pulse(charEl(e.p), 'cheer', 700); if (e.p !== V.me) buzz(40); },
  async catch(e, fast) {
    splash('Ushlandi!', { color: '#ff5a5f', sm: true }); flash('#e0282e88'); sfx.catch(); pulse(charEl(e.p), 'cheer', 700); pulse(charEl(e.t), 'hurt', 600);
    toast(`${nm(e.p)} ${nm(e.t)}ni ushladi`); if (!fast) await sleep(500);
  },
  async chal(e, fast) {
    splash(e.bad ? 'Aldagan!' : 'Halol!', { color: e.bad ? '#fcd116' : '#ff5a5f', sm: true }); sfx.catch();
    pulse(charEl(e.bad ? e.p : e.t), 'cheer', 700); pulse(charEl(e.bad ? e.t : e.p), 'hurt', 600);
    toast(e.bad ? `${nm(e.t)} qoidani buzgan edi: +4 oladi` : `${nm(e.t)} halol ekan: ${nm(e.p)} +6 oladi`);
    if (!fast) await sleep(750);
  },
  // G'alaba: g'olib personaj markazga chiqadi, tojli, konfetti va ovoz bilan
  async win(e) {
    const p = pl(e.p); if (!p) return; const me = e.p === V.me;
    me ? sfx.win() : sfx.lose(); if (me) buzz([80, 60, 80, 60, 160]);
    const h = document.createElement('div'); h.className = 'hero'; h.style.setProperty('--pc', pcol(p.id));
    h.innerHTML = `<div class="cr">👑</div><div class="hd">${p.av}</div><b>${me ? 'Siz yutdingiz!' : esc(p.name) + ' yutdi!'}</b>`;
    fxl.appendChild(h); setTimeout(() => h.remove(), 2700);
    confetti(); setTimeout(() => confetti(150), 900); if (e.mw) setTimeout(() => confetti(150), 1800);
    await sleep(300);
  },
  async emo(e) {
    const p = headPos(e.p), f = document.createElement('div');
    f.className = 'fl'; f.textContent = EMO[e.e]; f.style.left = p.cx + 'px'; f.style.top = p.cy + 'px'; fxl.appendChild(f); setTimeout(() => f.remove(), 1700);
  }
};

// ======================= ALOQA =======================
function onState(m) {
  const old = V, first = fresh; fresh = false; V = m;
  const evs = !first && old && m.evId !== old.evId ? m.ev : [];
  for (const e of evs) { if (e.k === 'p') hold.add(e.c); if (e.k === 'deal' && m.g) hold.add(m.g.top); }
  render(first);
  if (evs.length) enqueue(evs);
  if (m.phase === 'play' && m.g.turn === m.me && (!old || old.phase !== 'play' || old.g.turn !== m.me) && !first) { sfx.turn(); buzz(60); }
  if (autoSolo && m.phase === 'lobby' && m.host === m.me) { autoSolo = false; for (let i = 0; i < 3; i++) send({ t: 'bot' }); send({ t: 'start' }); }
}
function connect() {
  fresh = true;
  if (dead || !code) return;
  if (ws && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN)) return;
  const endpoint = new URL(`/api/ws/${encodeURIComponent(code)}`, location.origin);
  endpoint.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(endpoint.toString());
  ws = socket;
  const connectionTimer = setTimeout(() => { if (socket.readyState === WebSocket.CONNECTING) socket.close(); }, 12000);
  socket.onopen = () => {
    clearTimeout(connectionTimer);
    if (ws !== socket || dead) return socket.close(1000, 'stale-connection');
    $('#off').hidden = true; lastPongAt = Date.now();
    socket.send(JSON.stringify({ t: 'hi', tok, name, av, init: TG_INIT, watch: watchMode }));
  };
  socket.onmessage = e => {
    if (ws !== socket) return;
    if (e.data === 'pong') { lastPongAt = Date.now(); return; } let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'err') { toast(m.m); sfx.nope(); if (!V) home(); return; }
    if (m.t === 'st') { retry = 0; $('#off').hidden = true; try { onState(m); } catch (err) { console.error(err); } }
  };
  socket.onerror = () => { if (ws === socket && !dead) $('#off').hidden = false; };
  socket.onclose = e => {
    clearTimeout(connectionTimer);
    if (ws !== socket || dead) return;
    ws = null;
    if (e.code === 4000) return home('Bu akkaunt boshqa oynada ochildi.');
    if (e.code === 4001) return home('Xona to‘la.');
    if (e.code === 4002) return home('Xonadan chiqarildingiz.');
    if (e.code === 4003) return home('Telegram sessiyasi tasdiqlanmadi. Ilovani Telegram ichidan qayta oching.');
    if (retry > 8 && !V) return home('Serverga ulanish amalga oshmadi. Internetni tekshirib, qayta urinib ko‘ring.');
    $('#off').hidden = false;
    setTimeout(() => { if (!dead && (!ws || ws.readyState > 1)) connect(); }, Math.min(700 + retry++ * 550, 5000));
  };
}
function resetRoom() {
  handEls.clear(); hold.clear(); $('#hand').innerHTML = ''; $('#seats').innerHTML = ''; $('#disc').innerHTML = ''; $('#deck').innerHTML = ''; $('#codes').dataset.c = '';
  $('#dir').dataset.d = ''; $('#table').dataset.col = ''; fxl.innerHTML = '';
  for (const id of ['#lobby', '#pick', '#over']) $(id).hidden = id !== '#lobby'; $('#table').classList.add('lob'); armed = false;
}
function home(msg) {
  dead = true; V = null; try { ws && ws.close(1000, 'leave-room'); } catch {} resetRoom(); $('#room').hidden = true; $('#home').hidden = false; $('#tabs').hidden = false; history.replaceState(null, '', '/'); if (TG && TG.BackButton) TG.BackButton.hide(); if (msg) toast(msg);
}
function enter(c, watch = false) { code = c; watchMode = !!watch; dead = false; retry = 0; V = null; resetRoom(); history.pushState(null, '', '/xona/' + c + (watch ? '?watch=1' : '')); if (TG && TG.BackButton) TG.BackButton.show(); connect(); }
async function join(c) {
  try { const r = await (await fetch('/api/has/' + c)).json(); if (!r.ok) return toast('Bunday xona topilmadi'); enter(c); } catch { toast("Server bilan aloqa yo'q"); }
}
async function create(solo) {
  if (!prof()) return;
  try { autoSolo = solo; const r = await fetch('/api/new'); const j = await r.json(); if (!r.ok || !j.code) throw new Error(j.error || 'Xona yaratilmadi'); enter(j.code); } catch (e) { autoSolo = false; toast(e.message || "Server bilan aloqa yo'q"); }
}
function prof() {
  if (TG_INIT) return true;
  name = $('#nm').value.trim();
  if (!name) { toast('Avval ismingizni yozing'); $('#nm').focus(); return false; }
  LS('name', name); LS('av', av); return true;
}

// ======================= BOSHQARUV =======================
$('#fan').innerHTML = [[13, -30], [44, -15], [100, 0], [73, 15], [96, 30]].map(([id, a], i) => cardHTML(id, '', `style="--a:${a}deg;--d:${i * .08}s"`)).join('');
$('#avs').innerHTML = AVS.map(a => `<button data-a="${a}" class="${a === av ? 'on' : ''}" aria-label="Personaj ${a}">${a}</button>`).join('');
if ($('#topbar-avatar')) $('#topbar-avatar').textContent = av;
$('#avs').onclick = e => { const b = e.target.closest('button'); if (!b) return; av = b.dataset.a; [...$('#avs').children].forEach(x => x.classList.toggle('on', x === b)); if ($('#topbar-avatar')) $('#topbar-avatar').textContent = av; sfx.tap(); };
$('#nm').value = name;
$('#mk').onclick = () => { AC(); create(false); };
$('#adminOpen').onclick = () => { location.href = '/admin.html'; };
$('#solo').onclick = () => { AC(); create(true); };
$('#jn').onclick = () => { AC(); const c = $('#cd').value.trim().toUpperCase(); if (!prof()) return; if (c.length !== 4) return toast('4 harfli kodni yozing'); join(c); };
$('#cd').onkeydown = e => { if (e.key === 'Enter') $('#jn').click(); };
$('#nm').onkeydown = e => { if (e.key === 'Enter') $('#mk').click(); };

function playCard(slot) {
  if (!slot || !V || V.phase !== 'play' || !V.g) return;
  const id = +slot.dataset.id, card = slot.querySelector('.card');
  if (V.g.turn !== V.me || !V.g.can.includes(id)) {
    if (card.animate) card.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 300 });
    sfx.nope(); buzz(30); return;
  }
  srcRect = card.getBoundingClientRect(); srcId = id; srcAt = Date.now();
  if (info(id).c === 'w') { pickId = id; $('#pick').hidden = false; return; }
  send({ t: 'play', c: id, u: armed }); armed = false;
}
$('#hand').onclick = e => playCard(e.target.closest('.slot'));
$('#hand').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); playCard(e.target.closest('.slot')); } };
$('#pick').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; $('#pick').hidden = true;
  if (b.dataset.c) { send({ t: 'play', c: pickId, col: b.dataset.c, u: armed }); armed = false; }
};
const drawAct = () => { if (V && V.phase === 'play' && V.g.turn === V.me && V.g.drew == null && !V.g.chal) send({ t: 'draw' }); };
$('#drawb').onclick = drawAct; $('#deck').onclick = drawAct;
$('#pass').onclick = () => send({ t: 'pass' }); $('#skipb').onclick = () => send({ t: 'skip' });
$('#accb').onclick = () => send({ t: 'accept' }); $('#chb').onclick = () => send({ t: 'challenge' });
$('#catchb').onclick = () => send({ t: 'catch' });
$('#unob').onclick = () => { if (V.g && V.g.uno === V.me) send({ t: 'uno' }); else { armed = !armed; sfx.tap(); renderHUD(); } };
$('#claim').onclick = $('#claim2').onclick = () => send({ t: 'claim' });
$('#go').onclick = () => { AC(); send({ t: 'start' }); }; $('#again').onclick = () => { AC(); send({ t: 'start' }); };
$('#botb').onclick = () => send({ t: 'bot' });
$('#stack').onchange = e => send({ t: 'rule', stack: e.target.checked });
$('#chalr').onchange = e => send({ t: 'rule', chal: e.target.checked });
$('#match').onchange = e => send({ t: 'rule', match: e.target.checked });
$('#plist').onclick = e => { const b = e.target.closest('button[data-k]'); if (b) send({ t: 'kick', id: b.dataset.k }); };
const tgLink = param => BOT ? `https://t.me/${BOT}?startapp=${encodeURIComponent(param)}` : location.origin;
const link = () => TG && BOT ? tgLink(`r_${code}${profileData?.publicCode ? '_'+profileData.publicCode : ''}`) : location.origin + '/xona/' + code;
const shareTelegram = (url, text) => TG && TG.openTelegramLink
  ? TG.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text))
  : null;
async function sharePrepared(kind,payload={}) {
  if (!TG || typeof TG.shareMessage !== 'function' || !TG.isVersionAtLeast?.('8.0')) return false;
  try { const d=await postUser('/api/share-message',{kind,...payload}); if(!d.id)return false; TG.shareMessage(d.id,ok=>{if(ok)toast('Telegram orqali ulashildi ✓');else toast('Ulashish bekor qilindi');}); return true; }
  catch(e) { console.warn('Prepared share unavailable:',e); return false; }
}
async function createStoryPng(svgUrl) {
  const svgResponse=await fetch(svgUrl,{cache:'no-store'});
  if(!svgResponse.ok)throw new Error('Poster tayyorlanmadi');
  const svgBlob=await svgResponse.blob(),objectUrl=URL.createObjectURL(svgBlob);
  try {
    const img=new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('Poster tasvirini o‘qib bo‘lmadi'));img.src=objectUrl;});
    const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1920;
    const context=canvas.getContext('2d');if(!context)throw new Error('Poster canvas mavjud emas');
    context.drawImage(img,0,0,1080,1920);
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG yaratilmadi')),'image/png'));
  } finally { URL.revokeObjectURL(objectUrl); }
}
async function uploadStoryPng(svgUrl) {
  if(!TG?.initData)throw new Error('Telegram sessiyasi topilmadi');
  const png=await createStoryPng(svgUrl);
  const response=await fetch('/api/story/upload',{method:'POST',headers:{'X-Telegram-Init-Data':TG.initData,'Content-Type':'image/png'},body:png});
  const data=await response.json().catch(()=>({error:'Poster serverga yuborilmadi'}));
  if(!response.ok||!data.id)throw new Error(data.error||'Poster yuklanmadi');
  return new URL(`/api/story/${data.id}.png`,location.origin).toString();
}
async function shareResult() {
  const winner = V && V.players && V.players.find(p => p.id === V.winner);
  const mine = V && V.players && V.players.find(p => p.id === V.me);
  const myRank = mine && V?.players ? [...V.players].sort((a,b)=>b.pts-a.pts).findIndex(p=>p.id===mine.id)+1 : 0;
  const text = winner ? `🏆 ${winner.name} Davra UNO o‘yinida g‘olib bo‘ldi!\nMen ${mine?.name || 'o‘yinchi'} sifatida ${myRank ? `${myRank}-o‘rinni` : 'qatnashuvni'} qayd etdim.\n\nDo‘stlaring bilan sen ham o‘yna.` : 'Davra UNO davrasi yakunlandi. Keyingi o‘yinda ko‘rishamiz!';
  const destination = TG && BOT ? tgLink('home') : location.origin;
  if (TG && typeof TG.shareToStory === 'function' && TG.isVersionAtLeast?.('7.8')) {
    try {
      const poster = new URL('/api/story', location.origin);
      poster.searchParams.set('player', mine?.name || 'Davra o‘yinchisi');
      poster.searchParams.set('winner', winner?.name || 'Davra o‘yinchisi');
      poster.searchParams.set('result', winner?.id === V?.me ? 'G‘ALABA!' : 'O‘YIN YAKUNLANDI');
      poster.searchParams.set('rank', String(myRank || 0));
      poster.searchParams.set('players', String(V?.players?.length || 0));
      poster.searchParams.set('score', String(mine?.pts || 0));
      const mediaUrl=await uploadStoryPng(poster.toString());
      TG.shareToStory(mediaUrl, { text, widget_link: { url: destination, name: 'Davra' } }); return;
    } catch (e) { console.warn('Story share fallback:', e); }
  }
  if (TG && BOT) {
    const sent=await sharePrepared('result',{player:mine?.name||'O‘yinchi',winner:winner?.name||'Davra o‘yinchisi',rank:myRank||0,players:V?.players?.length||0,score:mine?.pts||0});
    if(sent)return;shareTelegram(destination,text);return;
  }
  if (navigator.share) { try { await navigator.share({ title: 'Davra UNO', text, url: destination }); return; } catch {} }
  try { await navigator.clipboard.writeText(`${text}\n${destination}`); toast('Natija matni nusxalandi ✓'); } catch { prompt('Natija havolasi:', destination); }
}
$('#shareResult').onclick = shareResult;

async function loadLeaderboard() {
  const list = $('#leaderboard-list'); if (!list) return;
  list.innerHTML = '<small>Reyting yuklanmoqda…</small>';
  try {
    const period = $('#lb-period').value;
    const r = await fetch(`/api/leaderboard?period=${encodeURIComponent(period)}&limit=10`, { cache: 'no-store' });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Reyting yuklanmadi');
    list.innerHTML = d.rows.length ? d.rows.map((x,i) => { const season=period==='season'; const title=esc(x.name || 'O‘yinchi'); return `<div class="leader-row"><span class="leader-rank">${['🥇','🥈','🥉'][i] || (i+1)+'.'}</span><span class="leader-name"><button class="link leader-profile" data-public-code="${esc(x.publicCode||'')}">${title}</button><small>${season ? `${x.wins||0} mavsum g‘alabasi · ${x.losses||0} mag‘lubiyat` : `${x.games||0} ta o‘yin · ${x.wins||0} g‘alaba`}</small></span><strong>${season ? `${x.rating||1000}` : x.wins||0}</strong></div>`; }).join('') : '<small>Hali natijalar yo‘q. Birinchi bo‘lib reytingni boshlang!</small>';
  } catch { list.innerHTML = '<small>Reytingni hozir yuklab bo‘lmadi.</small>'; }
}
$('#lb-refresh').onclick = loadLeaderboard;
$('#lb-period').onchange = loadLeaderboard;
$('#leaderboard-list').onclick = e => { const b=e.target.closest('[data-public-code]'); if(b?.dataset.publicCode) openPublicProfile(b.dataset.publicCode); };

// The tab controller lives here (not in a competing module) so its first render cannot race handlers.
const tabButtons = [...document.querySelectorAll('#tabs [data-tab]')];
const tabTitles = { play: 'O‘yin maydoni', top: 'Reyting', friends: 'Do‘stlar va klublar', tournaments: 'Turnirlar', shop: 'Bezaklar do‘koni', me: 'Profil' };
function showTab(tab, haptic = false) {
  if (!tabTitles[tab]) tab = 'play';
  tabButtons.forEach(b => { const active = b.dataset.tab === tab; b.classList.toggle('on', active); b.setAttribute('aria-current', active ? 'page' : 'false'); });
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === `pg-${tab}`));
  const pages = document.querySelector('.pages'); if (pages) pages.scrollTop = 0;
  if ($('#topbar-section')) $('#topbar-section').textContent = tabTitles[tab];
  SS('tab', tab);
  if (tab === 'top') loadLeaderboard();
  if (tab === 'friends') { loadClubs().catch(e => toast(e.message)); }
  if (tab === 'tournaments') { loadTournaments().catch(e => toast(e.message)); loadEvents(); }
  if (tab === 'shop') loadShop().catch(e => toast(e.message));
  if (tab === 'me' && profileData && $('#topbar-avatar')) $('#topbar-avatar').textContent = AVS[Number(profileData.id || ME) % AVS.length];
  if (haptic && TG?.HapticFeedback) { try { TG.HapticFeedback.selectionChanged(); } catch {} }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b && !b.closest('#tabs')) showTab(b.dataset.tab, true); });
tabButtons.forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab, true)));
let initialTab = new URLSearchParams(location.search).get('tab') || SS('tab') || 'play'; if (!tabButtons.some(b => b.dataset.tab === initialTab)) initialTab = 'play';
showTab(initialTab);
// Public rankings are available without requiring a Telegram profile session.
loadLeaderboard();
async function userApi(path, options = {}) {
  if (!TG_INIT) throw new Error('Bu funksiya uchun Telegram ichidan kirish kerak.');
  const headers = { 'X-Telegram-Init-Data': TG_INIT, ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, { ...options, headers, cache: 'no-store' });
  const data = await response.json().catch(() => ({ error: 'Server javobi noto‘g‘ri' }));
  if (!response.ok || data.ok === false) throw new Error(data.error || `Server xatosi: ${response.status}`);
  return data;
}
const postUser = (path, body = {}) => userApi(path, { method: 'POST', body: JSON.stringify(body) });
const dateText = n => n ? new Date(Number(n)).toLocaleString('uz-UZ', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const shopTypeNames = { frame: 'PROFIL RAMKASI', table: 'O‘YIN STOLI', card: 'KARTA DIZAYNI' };
const shopTypeIcons = { frame: '◉', table: '▦', card: '▤' };
const shopLabels = { frame_default:'Classic ramka',frame_gold:'Gold ramka',frame_legend:'Legend ramka',frame_aurora:'Aurora ramka',frame_obsidian:'Obsidian ramka',table_teal:'Teal stol',table_night:'Night stol',table_royal:'Royal stol',table_midnight:'Midnight stol',table_sakura:'Sakura stol',table_arcade:'Arcade stol',card_classic:'Classic karta',card_sunset:'Sunset karta',card_neon:'Neon karta',card_minimal:'Minimal karta',card_royal:'Royal karta' };
async function refreshProfile() {
  if (!TG_INIT) return;
  const r = await fetch('/api/me', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: TG_INIT, cache: 'no-store' });
  if (r.ok) { const data = await r.json(); showSocial(data); }
}
function renderShop() {
  const d = shopCatalogData; if (!d) return;
  const grid = $('#shop-grid');
  const items = (d.items || []).filter(x => shopFilter === 'all' || x.type === shopFilter);
  grid.innerHTML = items.map(item => {
    const canStars = item.tier === 'stars';
    const action = item.owned
      ? `<button class="shop-action owned" data-shop-equip="${esc(item.id)}" ${item.equipped?'disabled':''}>${item.equipped?'✓ Taqilgan':'Taqish'}</button>`
      : item.tier === 'xp' && !d.isAdmin
        ? `<span class="shop-locked">🔒 ${Number(item.unlockXp).toLocaleString('uz-UZ')} XP</span>`
        : `<button class="shop-action" data-shop-buy="${esc(item.id)}" ${canStars && !d.enabled && !d.isAdmin?'disabled':''}>${d.isAdmin?'Admin uchun bepul':canStars?`⭐ ${item.priceStars} Stars`:'Bepul olish'}</button>`;
    const preview = item.type === 'frame' ? `<div class="cosmetic-preview preview-frame ${esc(item.id)}"><span>DV</span></div>` : item.type === 'table' ? `<div class="cosmetic-preview preview-table ${esc(item.id)}"><i></i><b>UNO</b><i></i></div>` : `<div class="cosmetic-preview preview-card ${esc(item.id)}"><b>7</b><span>UNO</span><b>7</b></div>`;
    const tier = item.tier === 'stars' ? `${item.priceStars} ⭐` : item.tier === 'xp' ? `${item.unlockXp} XP` : 'Bepul';
    return `<article class="shop-item ${item.owned?'is-owned':''}">${preview}<div class="shop-item-body"><small>${shopTypeNames[item.type]||'BEZAK'}</small><b>${esc(item.title||shopLabels[item.id]||item.id)}</b><p>${esc(item.detail||'Davra profilingiz uchun maxsus bezak.')}</p><div class="shop-item-foot"><span>${tier}</span>${action}</div></div></article>`;
  }).join('') || '<article class="social-card"><small class="soft">Bu turda mahsulotlar yo‘q.</small></article>';
  $('#shop-status').textContent = d.isAdmin ? 'Admin hisobida katalogdagi barcha bezaklar — jumladan Stars va XP mahsulotlari — bepul. Sovg‘alar va xaridlar admin uchun hisoblanmaydi.' : d.enabled ? 'Stars do‘koni faol. XTR to‘lovi Telegram ichida tasdiqlanadi; bezak faqat tasdiqdan keyin beriladi.' : 'Stars savdosi admin tomonidan yoqilmagan. Bepul va XP orqali ochiladigan bezaklar ochiq.';
  $('#shop-consent').closest('.shop-terms-card').hidden = !!d.isAdmin;
}
async function loadShop() {
  const d = await userApi('/api/shop'); shopCatalogData = d; renderShop();
}
async function purchaseShopItem(id) {
  if (!shopCatalogData) await loadShop();
  const item = shopCatalogData.items.find(x => x.id === id); if (!item) throw new Error('Mahsulot topilmadi.');
  if (shopCatalogData.isAdmin) {
    await postUser('/api/shop/purchase', { id }); toast(item.owned ? 'Bu bezak avvaldan sizda bor.' : 'Admin uchun bepul qo‘shildi ✓');
    await loadShop(); await refreshProfile(); return;
  }
  if (!TG_INIT) throw new Error('Stars do‘koni uchun Telegram Mini App ichidan kiring.');
  if (!$('#shop-consent').checked) throw new Error('Avval xarid shartlari va ota-ona/vasiy ruxsati haqidagi tasdiqni belgilang.');
  if (!TG?.openInvoice) throw new Error('Telegram ilovangizda Stars hisob oynasi qo‘llab-quvvatlanmayapti. Bot ichidan qayta oching.');
  const data = await postUser('/api/shop/purchase', { id, agreeTerms: true, termsVersion: shopCatalogData.termsVersion });
  TG.openInvoice(data.invoiceUrl, async status => {
    if (status === 'paid') {
      toast('Telegram to‘lovni qabul qildi. Bezak tasdiqlanmoqda…');
      for (let i = 0; i < 6; i++) { await sleep(1200); try { await loadShop(); if (shopCatalogData.items.find(x => x.id === id)?.owned) { toast('Bezak kolleksiyangizga qo‘shildi ✓'); await refreshProfile(); return; } } catch {} }
      toast('To‘lov tasdiqlandi. Bezak ko‘rinmasa /paysupport orqali yordam so‘rang.');
    } else if (status === 'cancelled') toast('Xarid bekor qilindi. Keyinroq yana urinishingiz mumkin.');
    else if (status === 'failed') toast('To‘lov amalga oshmadi. Buyurtmani qayta ochib ko‘ring.');
  });
}
$('#shop-grid').addEventListener('click', async e => {
  const buy = e.target.closest('[data-shop-buy]'), equip = e.target.closest('[data-shop-equip]');
  try { if (buy) await purchaseShopItem(buy.dataset.shopBuy); else if (equip) { await postUser('/api/cosmetics/equip',{id:equip.dataset.shopEquip}); await loadShop(); await refreshProfile(); toast('Bezak taqildi ✓'); } }
  catch (err) { toast(err.message || 'Amal bajarilmadi.'); }
});
document.querySelectorAll('[data-shop-filter]').forEach(b => b.addEventListener('click', () => { shopFilter=b.dataset.shopFilter;document.querySelectorAll('[data-shop-filter]').forEach(x=>x.classList.toggle('on',x===b));renderShop(); }));
function matchmakingWaitLabel(waitedMs=0){const used=Math.max(0,Math.floor(Number(waitedMs)/1000)),left=Math.max(0,180-used);return `Qidiruv ${Math.floor(used/60)}:${String(used%60).padStart(2,'0')} · ${Math.floor(left/60)}:${String(left%60).padStart(2,'0')} qoldi`;}
async function pollMatchmaking() {
  try {
    const d=await userApi('/api/matchmaking/status');
    if (d.status==='queued') { $('#matchmaking-panel').hidden=false;$('#matchmaking-panel').classList.add('is-searching');$('#matchmaking-state').textContent=`Raqib qidirilmoqda · navbat ${d.position||1} · ${matchmakingWaitLabel(d.waitedMs)}`;return; }
    if (d.status==='matched' && !d.code) { $('#matchmaking-panel').hidden=false;$('#matchmaking-panel').classList.remove('is-searching');$('#matchmaking-state').textContent='Raqib topildi. Xona serverda tayyorlanmoqda…';return; }
    if (d.status==='matched' && d.code || d.status==='playing' && d.code) { clearInterval(matchmakingTimer);matchmakingTimer=0;$('#matchmaking-panel').hidden=true;toast(`${d.opponent||'Raqib'} topildi!`);enter(d.code);return; }
    if (['cancelled','expired','complete','abandoned'].includes(d.status)) { clearInterval(matchmakingTimer);matchmakingTimer=0;$('#matchmaking-panel').hidden=true;$('#matchmaking-panel').classList.remove('is-searching');toast(d.status==='expired'?'3 daqiqada raqib topilmadi. Qayta qidirishingiz mumkin.':d.status==='cancelled'?'Qidiruv bekor qilindi.':'Match yakunlangan.'); }
  } catch (e) { clearInterval(matchmakingTimer);matchmakingTimer=0;$('#matchmaking-panel').hidden=true;toast(e.message); }
}
$('#random-match').onclick = async () => {
  if (!TG_INIT) return toast('Tasodifiy raqib topish uchun Telegram profilingiz bilan kiring.');
  if (matchmakingBusy) return; matchmakingBusy=true;showTab('play');$('#matchmaking-panel').hidden=false;$('#matchmaking-state').textContent='Raqib qidirilmoqda…';$('#matchmaking-panel').classList.add('is-searching');$('#random-match').disabled=true;
  try { const d=await postUser('/api/matchmaking/join',{});if(d.code&&(d.status==='matched'||d.status==='playing')){ $('#matchmaking-panel').hidden=true;enter(d.code); }
    else { $('#matchmaking-state').textContent='Raqib qidirilmoqda… reytingga yaqin o‘yinchi topilmoqda.';clearInterval(matchmakingTimer);matchmakingTimer=setInterval(pollMatchmaking,2500);await pollMatchmaking(); }
  } catch(e) { $('#matchmaking-panel').hidden=true;toast(e.message); }
  finally { matchmakingBusy=false;$('#random-match').disabled=false; }
};
$('#matchmaking-cancel').onclick = async () => { clearInterval(matchmakingTimer);matchmakingTimer=0;try{await postUser('/api/matchmaking/leave',{});}catch(e){return toast(e.message);}$('#matchmaking-panel').hidden=true;$('#matchmaking-panel').classList.remove('is-searching');toast('Qidiruv to‘xtatildi.'); };

async function restoreMatchmaking() {
  if (!TG_INIT || V || code) return;
  const d = await userApi('/api/matchmaking/status');
  if (d.status === 'queued' || (d.status === 'matched' && !d.code)) {
    showTab('play'); $('#matchmaking-panel').hidden=false;
    $('#matchmaking-state').textContent=d.status==='queued'?`Raqib qidirilmoqda · navbat ${d.position||1}`:'Raqib topildi. Xona tayyorlanmoqda…';
    if (!matchmakingTimer) matchmakingTimer=setInterval(pollMatchmaking,2500);
  } else if ((d.status === 'matched' || d.status === 'playing') && d.code) {
    showTab('play'); $('#matchmaking-panel').hidden=true; enter(d.code);
  }
}

function showSocial(m) {
  profileData = m;
  $('#profile-name').textContent = m.name || 'Davra o‘yinchisi';
  $('#profile-handle').textContent = m.username ? '@' + m.username : `Davra ID: DV-${m.publicCode || '--------'}`;
  $('#share-profile').hidden = !m.publicCode;
  $('#profile-avatar').textContent = AVS[Number(m.id || ME) % AVS.length];
  if ($('#topbar-avatar')) $('#topbar-avatar').textContent = AVS[Number(m.id || ME) % AVS.length];
  $('#p-games').textContent = Number(m.games || 0).toLocaleString('uz-UZ');
  $('#p-wins').textContent = Number(m.wins || 0).toLocaleString('uz-UZ');
  $('#p-refs').textContent = Number(m.refs || 0).toLocaleString('uz-UZ');
  $('#ref-active').textContent = Number(m.refs || 0).toLocaleString('uz-UZ');
  $('#ref-pending').textContent = Number(m.pendingRefs || 0).toLocaleString('uz-UZ');
  $('#ref-total').textContent = (Number(m.refs || 0) + Number(m.pendingRefs || 0)).toLocaleString('uz-UZ');
  const milestones=[[3,60,'📣','3 do‘st'],[5,90,'🤝','5 do‘st'],[10,150,'⭐','10 do‘st'],[25,300,'👑','25 do‘st'],[50,600,'💎','50 do‘st']];
  $('#ref-milestones').innerHTML=milestones.map(([target,xp,icon,label])=>`<div class="milestone"><span>${icon}</span><div><b>${label}</b><small>${Math.min(Number(m.refs||0),target)}/${target} · +${xp} XP yutug‘i</small><i class="mission-track"><em style="width:${Math.min(100,100*Number(m.refs||0)/target)}%"></em></i></div><strong>${Number(m.refs||0)>=target?'✓':'🔒'}</strong></div>`).join('');
  $('#refs').textContent = `Tasdiqlangan: ${m.refs || 0} · Kutilmoqda: ${m.pendingRefs || 0}`; $('#refs').hidden = false;
  $('#profile-rank').textContent = `${m.league || 'Bronze'} · ${Number(m.rating || 1000).toLocaleString('uz-UZ')} reyting`;
  $('#profile-level').textContent = `LVL ${m.level || 1}`;
  $('#xp-count').textContent = `${m.levelXp || 0} / 100 XP · Jami ${Number(m.xp || 0).toLocaleString('uz-UZ')}`;
  $('#xp-fill').style.width = `${Math.min(100, Number(m.levelXp || 0))}%`;
  $('#streak-line').textContent = `🔥 ${m.streakDays || 0} kunlik faollik seriyasi`;
  const c = m.challenge || { progress:0,target:5,label:'Haftalik challenge' };
  $('#challenge-label').textContent = c.label || 'Haftalik challenge';
  $('#challenge-count').textContent = `${c.progress || 0}/${c.target || 5}`;
  $('#challenge-fill').style.width = `${Math.min(100, 100*(c.progress||0)/(c.target||5))}%`;
  $('#notify-toggle').checked = !!m.notifications;
  const tasks = m.missions || [];
  $('#daily-missions').innerHTML = tasks.map(t => `<div class="mission-row"><span>${t.icon || '🎯'}</span><div><b>${esc(t.title)}</b><small>${esc(t.detail)} · ${t.progress}/${t.target}</small><i class="mission-track"><em style="width:${Math.min(100,100*t.progress/t.target)}%"></em></i></div><strong>${t.claimed ? '✓' : `+${t.xp} XP`}</strong></div>`).join('') || '<small class="soft">Bugungi vazifalar yo‘q.</small>';
  const ach = m.achievements || [];
  $('#achievement-list').innerHTML = ach.length ? ach.map(a => `<div class="achievement"><span>${a.icon || '🏅'}</span><b>${esc(a.title || a.key)}</b><small>${esc(a.detail || '')}</small></div>`).join('') : '<small class="soft">Yangi yutuqlarni UNO o‘ynab oching.</small>';
  const labels = { frame_default:'Classic ramka',frame_gold:'Gold ramka',frame_legend:'Legend ramka',frame_aurora:'Aurora ramka',frame_obsidian:'Obsidian ramka',table_teal:'Teal stol',table_night:'Night stol',table_royal:'Royal stol',table_midnight:'Midnight stol',table_sakura:'Sakura stol',table_arcade:'Arcade stol',card_classic:'Classic karta',card_sunset:'Sunset karta',card_neon:'Neon karta',card_minimal:'Minimal karta',card_royal:'Royal karta' };
  applyCosmetics(m.equipped || {});
  for (const [type, key] of [['frame','frame'],['table','table'],['card','card']]) {
    const sel = $(`#cos-${type}`), ids = (m.cosmetics || []).filter(id => id.startsWith(type + '_'));
    sel.innerHTML = ids.map(id => `<option value="${id}">${labels[id] || id}</option>`).join('');
    sel.value = m.equipped?.[key] || ids[0] || '';
    sel.disabled = !ids.length;
  }
  $('#rivals-list').innerHTML = (m.rivals || []).length ? m.rivals.map(r => `<div class="mini-row"><b>${esc(r.name)}</b><small>${r.played} uchrashuv · ${r.wins} g‘alaba</small></div>`).join('') : '<small class="soft">Bir necha xil do‘st bilan o‘ynaganingizdan keyin raqiblar tarixi paydo bo‘ladi.</small>';
  if (m.isAdmin) $('#adminOpen').hidden = false;
  loadLeaderboard();
  loadClubs().catch(() => {});
  loadTournaments().catch(() => {});
}
const labels = { frame_default:'Classic ramka',frame_gold:'Gold ramka',frame_legend:'Legend ramka',frame_aurora:'Aurora ramka',frame_obsidian:'Obsidian ramka',table_teal:'Teal stol',table_night:'Night stol',table_royal:'Royal stol',table_midnight:'Midnight stol',table_sakura:'Sakura stol',table_arcade:'Arcade stol',card_classic:'Classic karta',card_sunset:'Sunset karta',card_neon:'Neon karta',card_minimal:'Minimal karta',card_royal:'Royal karta' };
function applyCosmetics(equipped={}) { document.body.dataset.frame=equipped.frame||'frame_default'; document.body.dataset.table=equipped.table||'table_teal'; document.body.dataset.card=equipped.card||'card_classic'; }
async function openPublicProfile(code) {
  const modal=$('#public-profile'); modal.hidden=false; $('#pp-name').textContent='Yuklanmoqda…'; $('#pp-achievements').innerHTML='';
  try {
    const r=await fetch('/api/profile?code='+encodeURIComponent(code),{cache:'no-store'}),d=await r.json(); if(!r.ok||!d.profile)throw new Error(d.error||'Profil topilmadi');
    const p=d.profile; $('#pp-name').textContent=p.name; $('#pp-id').textContent=p.publicId; $('#pp-league').textContent=`${p.league} · ${Number(p.rating||1000).toLocaleString('uz-UZ')} reyting`; $('#pp-level').textContent=`LVL ${p.level}`; $('#pp-avatar').textContent=AVS[Number(p.xp||0)%AVS.length]; $('#pp-games').textContent=Number(p.games||0).toLocaleString('uz-UZ'); $('#pp-wins').textContent=Number(p.wins||0).toLocaleString('uz-UZ'); $('#pp-xp').textContent=Number(p.xp||0).toLocaleString('uz-UZ');
    $('#pp-achievements').innerHTML=(p.achievements||[]).map(a=>`<div class="achievement"><span>${a.icon||'🏅'}</span><b>${esc(a.title||'Yutuq')}</b><small>${esc(a.detail||'')}</small></div>`).join('')||'<small class="soft">Hali ochilgan yutuqlar yo‘q.</small>';
    $('#pp-challenge').hidden=!TG_INIT||p.publicCode===profileData?.publicCode; $('#pp-challenge').onclick=()=>createChallenge(p.publicCode);
  } catch(e) { $('#pp-name').textContent=e.message; $('#pp-id').textContent=''; $('#pp-league').textContent=''; $('#pp-challenge').hidden=true; }
}
$('#pp-close').onclick=()=>$('#public-profile').hidden=true;
$('#public-profile').onclick=e=>{if(e.target===$('#public-profile'))$('#public-profile').hidden=true;};
$('#share-profile').onclick=async()=>{if(!profileData?.publicCode)return;const url=tgLink('p_'+profileData.publicCode);const text=`👤 ${profileData.name||'Men'}ning Davra profilini ko‘ring!`;if(TG&&BOT){if(await sharePrepared('profile'))return;shareTelegram(url,text);}else if(navigator.share)navigator.share({title:'Davra profilim',text,url}).catch(()=>{});else {navigator.clipboard?.writeText(url);toast('Profil havolasi nusxalandi');}};
async function loadClubs() {
  if (!TG_INIT) return;
  const box = $('#my-club'); box.innerHTML = '<small class="soft">Klublar yuklanmoqda…</small>';
  const d = await userApi('/api/clubs'); const c = d.club;
  if (c) {
    const owner=c.role==='owner';
    box.innerHTML = `<div class="club-own"><div><b>🛡 ${esc(c.name)}</b><small>${c.member_count} a’zo · ${c.weeklyGames || 0} haftalik o‘yin</small></div><div class="club-code">${esc(c.invite_code)}</div><div class="social-actions"><button class="btn tiny" id="club-share">Taklifni ulashish</button>${owner ? '<button class="btn tiny danger" id="club-close">Klubni yopish</button>' : '<button class="btn tiny" id="club-leave">Klubdan chiqish</button>'}</div></div><div class="mini-list">${(c.members||[]).map(m=>`<div class="mini-row"><div><b>${esc(m.name)}</b><small>${esc(m.role)} · ${m.rating} reyting</small></div>${owner&&m.role==='member'&&m.publicCode?`<button class="btn tiny danger" data-kick-club="${esc(m.publicCode)}">Chiqarish</button>`:''}</div>`).join('')}</div>`;
    $('#club-share').onclick=async()=>{const url=tgLink(`g_${c.invite_code}${profileData?.publicCode?'_'+profileData.publicCode:''}`),text=`🛡 ${c.name} klubiga qo‘shiling!`;if(TG&&BOT){const shared=await sharePrepared('club');if(!shared)shareTelegram(url,text);}else if(navigator.share)navigator.share({title:'Davra klubi',text,url}).catch(()=>{});else {navigator.clipboard?.writeText(url);toast('Klub taklif havolasi nusxalandi');}};
  } else box.innerHTML = '<small class="soft">Siz hali klubga qo‘shilmagansiz.</small>';
  $('#club-list').innerHTML = (d.popular||[]).map(x=>`<div class="mini-row"><div><b>${esc(x.name)}</b><small>${x.member_count} a’zo · ${x.weekly_wins||0} haftalik g‘alaba · sardor ${esc(x.owner)}</small></div><button class="btn tiny" data-join-club="${esc(x.invite_code)}">Qo‘shilish</button></div>`).join('') || '<small class="soft">Hozircha klublar yo‘q. Birinchi bo‘lib o‘zingiznikini yarating.</small>';
}
$('#club-create').onclick = async () => { try { const name=$('#club-name').value.trim(); await postUser('/api/clubs/create',{name}); $('#club-name').value=''; toast('Klub yaratildi ✓'); await loadClubs(); } catch(e) { toast(e.message); } };
$('#club-join').onclick = async () => { try { const code=$('#club-code').value.trim(); await postUser('/api/clubs/join',{code}); $('#club-code').value=''; toast('Klubga qo‘shildingiz ✓'); await loadClubs(); } catch(e) { toast(e.message); } };
$('#club-list').onclick = async e => { const b=e.target.closest('[data-join-club]'); if(!b)return; try { await postUser('/api/clubs/join',{code:b.dataset.joinClub}); toast('Klubga qo‘shildingiz ✓'); await loadClubs(); } catch(x) { toast(x.message); } };
$('#my-club').onclick = async e => {
  const leave=e.target.closest('#club-leave'), close=e.target.closest('#club-close'), kick=e.target.closest('[data-kick-club]');
  try {
    if(leave){await postUser('/api/clubs/leave');toast('Klubdan chiqdingiz');}
    else if(close){if(!confirm('Klubni butunlay yopishni tasdiqlaysizmi? Bu amalni ortga qaytarib bo‘lmaydi.'))return;await postUser('/api/clubs/close',{});toast('Klub yopildi');}
    else if(kick){if(!confirm('Ushbu a’zoni klubdan chiqarasizmi?'))return;await postUser('/api/clubs/kick',{publicCode:kick.dataset.kickClub});toast('A’zo chiqarildi');}
    else return;
    await loadClubs();
  } catch(x) { toast(x.message); }
};
async function createChallenge(targetCode='') {
  try {
    const d = await postUser('/api/challenge/create',{targetCode});
    $('#challenge-status').textContent = `Challenge tayyor · xona ${d.roomCode} · havola yuborildi`;
    const shared=await sharePrepared('challenge');if(!shared)shareTelegram(d.link, '⚔️ Men bilan UNO dueliga kir! Kim kuchli ekanini ko‘ramiz.');
    enter(d.roomCode);
  } catch(e) { toast(e.message); }
}
$('#create-challenge').onclick = createChallenge;
$('#inline-share').onclick = () => {
  if (TG?.switchInlineQuery) { try { TG.switchInlineQuery('', ['users','groups','channels']); } catch { toast('Inline ulashish mavjud emas'); } }
  else toast('Bu imkoniyatni Telegram ichida oching.');
};
function tournamentState(status) {
  return status === 'open' ? 'Ro‘yxat ochiq' : status === 'running' ? 'Davom etmoqda' : 'Yakunlangan';
}
function tournamentRoundName(round, capacity) {
  const totalRounds = Math.log2(Number(capacity) || 8);
  const remaining = totalRounds - Number(round);
  if (remaining === 0) return 'Final';
  if (remaining === 1) return 'Yarim final';
  if (remaining === 2) return 'Chorak final';
  return `1/${2 ** remaining} final`;
}
async function loadTournaments() {
  const list = $('#tournament-list');
  if (!TG_INIT) { list.innerHTML='<div class="empty-state"><span>🏆</span><b>Turnirlar Telegram ichida</b><small>Ro‘yxatdan o‘tish va uchrashuvlarni boshqarish uchun botdagi Davra ilovasini oching.</small></div>'; return; }
  list.innerHTML='<div class="loading-state"><i></i> Turnirlar yuklanmoqda…</div>';
  const d = await userApi('/api/tournaments');
  list.innerHTML = (d.tournaments||[]).map(t => {
    const capacity = [4,8,16].includes(Number(t.capacity)) ? Number(t.capacity) : 16;
    const count = Number(t.players)||0, pct = Math.min(100, Math.round(count/capacity*100));
    const full = count === capacity;
    return `<article class="tournament-row"><div class="tourney-head"><b>${esc(t.title)}</b><span class="status-pill ${esc(t.status)}">${tournamentState(t.status)}</span></div><div class="tournament-meta"><span>👤 ${count}/${capacity} ishtirokchi</span><span>Yaratuvchi: ${esc(t.creator)}</span></div><div class="tournament-progress tournament-list-progress"><div><i style="width:${pct}%"></i></div><small>${pct}%</small></div><div class="social-actions">${t.status==='open'&&!t.isJoined&&!full?`<button class="btn tiny" data-tour-join="${esc(t.id)}">Qatnashish</button>`:''}${t.isCreator&&t.status==='open'&&full?`<button class="btn tiny p" data-tour-start="${esc(t.id)}">Turnirni boshlash</button>`:''}${t.isCreator&&t.status==='open'&&!full?`<span class="tournament-hint">Yana ${capacity-count} ishtirokchi kerak</span>`:''}<button class="btn tiny" data-tour-detail="${esc(t.id)}">Tafsilotlar</button></div></article>`;
  }).join('') || '<div class="empty-state"><span>♧</span><b>Hali turnir yo‘q</b><small>Birinchi turnirni yarating va do‘stlaringizni taklif qiling.</small></div>';
}
async function loadTournamentDetail(id) {
  const d = await userApi('/api/tournaments?id='+encodeURIComponent(id)), t=d.tournament, box=$('#tournament-detail');
  const capacity = [4,8,16].includes(Number(t.capacity)) ? Number(t.capacity) : 16;
  const count = t.players.length, pct = Math.min(100, Math.round(count/capacity*100));
  const rounds = [...new Set((t.matches||[]).map(m=>Number(m.round)))].sort((a,b)=>a-b);
  const bracket = rounds.length ? `<div class="bracket">${rounds.map(round => `<section class="bracket-round"><h4>${tournamentRoundName(round,capacity)}</h4>${t.matches.filter(m=>Number(m.round)===round).map(m => {
    const live = m.status==='playing', p1win = m.winner && m.winner===m.p1, p2win = m.winner && m.winner===m.p2;
    return `<article class="bracket-match ${live?'is-live':''}"><div class="bracket-match-top"><small>UCHRASHUV ${m.slot}</small><span>${live?'LIVE':m.status==='done'?'YAKUN':'KUTILMOQDA'}</span></div><div class="bracket-player ${p1win?'winner':''}"><b>${esc(m.p1)}</b>${p1win?'<small>G‘OLIB</small>':''}</div><div class="bracket-player ${p2win?'winner':''}"><b>${esc(m.p2)}</b>${p2win?'<small>G‘OLIB</small>':''}</div></article>`;
  }).join('')}</section>`).join('')}</div>` : '<div class="empty-state compact"><span>⚔</span><b>Juftliklar hali shakllanmagan</b><small>Turnir to‘lgach tashkilotchi uni boshlaydi va birinchi uchrashuvlar yaratiladi.</small></div>';
  box.hidden=false;
  box.innerHTML=`<div class="social-kicker">DAVRA COMPETITION · ${esc(t.id)}</div><div class="leader-head"><b>${esc(t.title)}</b><span class="status-pill ${esc(t.status)}">${tournamentState(t.status)}</span></div><div class="tournament-summary"><div><b>${count} / ${capacity} o‘yinchi</b><small>Tashkilotchi: ${esc(t.creator)} · Yaratilgan: ${dateText(t.created)}</small></div><div class="tournament-progress"><div><i style="width:${pct}%"></i></div><small>${pct}% to‘ldi</small></div></div>${t.status==='finished'&&t.matches.length?`<div class="champion-banner"><span>🏆</span><div><small>TURNIR CHEMPIONI</small><b>${esc(t.matches.filter(m=>Number(m.round)===Math.log2(capacity)).at(-1)?.winner||'G‘olib')}</b></div></div>`:''}<div class="tournament-detail-grid"><section><div class="subsection-heading"><b>Ishtirokchilar</b><small>${count} / ${capacity}</small></div><div class="mini-list">${t.players.map((p,i)=>`<div class="mini-row"><b><span class="seed-number">${i+1}</span>${esc(p.name)}</b><small>${p.eliminated?'Musobaqani tark etdi':'Faol'} · ${Number(p.rating||1000)} reyting</small></div>`).join('')}</div></section><section><div class="subsection-heading"><b>Musobaqa jadvali</b><small>${t.matches.length} uchrashuv</small></div>${bracket}</section></div><div class="social-actions">${t.myMatchCode?'<button class="btn p" id="enter-my-match">🎴 Uchrashuvimga kirish</button>':''}${t.status==='open'&&!t.isJoined&&count<capacity?'<button class="btn p" id="join-tourney-detail">Qatnashish</button>':''}${t.status==='open'&&t.isJoined?'<button class="btn" id="share-tourney">Taklif havolasini ulashish</button>':''}${t.status==='open'&&t.isCreator&&count===capacity?'<button class="btn p" id="start-tourney-detail">Turnirni boshlash</button>':''}${t.status==='open'&&t.isCreator?'<button class="btn danger" id="cancel-tourney">Turnirni bekor qilish</button>':''}<button class="btn" id="close-tourney-detail">Yopish</button></div>`;
  $('#close-tourney-detail').onclick=()=>box.hidden=true;
  if(t.myMatchCode)$('#enter-my-match').onclick=()=>enter(t.myMatchCode);
  if($('#join-tourney-detail'))$('#join-tourney-detail').onclick=async()=>{try{await postUser('/api/tournaments/join',{id:t.id});toast('Turnirga qo‘shildingiz');await loadTournaments();await loadTournamentDetail(t.id);}catch(e){toast(e.message);}};
  if($('#start-tourney-detail'))$('#start-tourney-detail').onclick=async()=>{try{await startTournamentAndEnter(t.id);}catch(e){toast(e.message);}};
  if($('#share-tourney'))$('#share-tourney').onclick=async()=>{const url=tgLink(`t_${t.id}${profileData?.publicCode?'_'+profileData.publicCode:''}`),text=`🏆 ${t.title} turniriga qo‘shiling! Davra UNO turniri.`;if(TG&&BOT){const shared=await sharePrepared('tournament',{tournamentId:t.id});if(!shared)shareTelegram(url,text);}else if(navigator.share)navigator.share({title:'Davra turniri',text,url}).catch(()=>{});else {navigator.clipboard?.writeText(url);toast('Turnir havolasi nusxalandi');}};
  if($('#cancel-tourney'))$('#cancel-tourney').onclick=async()=>{if(!confirm('Turnirni bekor qilasizmi? Barcha ro‘yxatdan o‘tganlar chiqariladi.'))return;try{await postUser('/api/tournaments/cancel',{id:t.id});box.hidden=true;toast('Turnir bekor qilindi');await loadTournaments();}catch(e){toast(e.message);}};
}
async function startTournamentAndEnter(id) {
  const d=await postUser('/api/tournaments/start',{id});toast('Turnir boshlandi!');await loadTournaments();
  const mine=(d.matches||[]).find(m=>Number(m.p1)===ME||Number(m.p2)===ME);
  if(mine)enter(mine.code);else await loadTournamentDetail(id);
}
$('#tournament-create').onclick = async () => {
  const button=$('#tournament-create');
  try {
    const title=$('#tournament-title').value.trim(), capacity=Number($('#tournament-capacity').value);
    button.disabled=true;button.textContent='Yaratilmoqda…';
    const d=await postUser('/api/tournaments/create',{title,capacity});
    $('#tournament-title').value='';toast('Turnir yaratildi: '+d.tournament.id);await loadTournaments();await loadTournamentDetail(d.tournament.id);
  } catch(e) { toast(e.message); }
  finally { button.disabled=false;button.innerHTML='Turnir yaratish <span>→</span>'; }
};
$('#tournament-refresh').onclick=()=>loadTournaments().catch(e=>toast(e.message));
$('#tournament-list').onclick=async e=>{
  const j=e.target.closest('[data-tour-join]'), st=e.target.closest('[data-tour-start]'), dt=e.target.closest('[data-tour-detail]');
  try {
    if(j){await postUser('/api/tournaments/join',{id:j.dataset.tourJoin});toast('Turnirga qo‘shildingiz');await loadTournaments();}
    if(st)await startTournamentAndEnter(st.dataset.tourStart);
    if(dt)await loadTournamentDetail(dt.dataset.tourDetail);
  } catch(x) { toast(x.message); }
};
async function loadEvents() {
  try { const d=await fetch('/api/events',{cache:'no-store'}).then(r=>r.json()); $('#event-list').innerHTML=(d.events||[]).map(x=>`<div class="mini-row"><b>${esc(x.title)}</b><small>${esc(x.description)} · ${dateText(x.starts)}</small></div>`).join('')||'<small class="soft">Hozircha tadbirlar yo‘q.</small>'; } catch { $('#event-list').innerHTML='<small class="soft">Tadbirlar yuklanmadi.</small>'; }
}
$('#notify-toggle').onchange = async e => { try { await postUser('/api/notifications',{enabled:e.target.checked}); toast('Bildirishnoma sozlamasi saqlandi'); } catch(x) { e.target.checked=!e.target.checked; toast(x.message); } };
for (const type of ['frame','table','card']) $(`#cos-${type}`).onchange = async e => { try { await postUser('/api/cosmetics/equip',{id:e.target.value}); toast('Profil bezagi yangilandi'); } catch(x) { toast(x.message); } };
$('#fullscreen').onclick = async () => { try { if (TG?.requestFullscreen) await TG.requestFullscreen(); else toast('To‘liq ekran Telegram ichida ishlaydi.'); } catch { toast('To‘liq ekran rejimi hozir mavjud emas.'); } };
$('#add-home').onclick = async () => { try { if (TG?.addToHomeScreen) await TG.addToHomeScreen(); else toast('Bosh ekranga qo‘shish ushbu Telegram versiyasida mavjud emas.'); } catch { toast('Bosh ekranga qo‘shib bo‘lmadi.'); } };
const copy = async () => { try { await navigator.clipboard.writeText(link()); toast('Havola nusxalandi ✓'); } catch { prompt('Havola:', link()); } };
$('#cp').onclick = $('#cp2').onclick = copy;
$('#sh').onclick = () => {
  const text = `Davra xonasiga qo'shiling! Kod: ${code}`;
  if (TG && BOT) return shareTelegram(link(), text);
  if (navigator.share) navigator.share({ title: 'Davra', text, url: link() }).catch(() => {});
  else copy();
};
$('#watchShare').onclick = () => { const url=TG&&BOT?tgLink(`s_${code}`):location.origin+'/xona/'+code+'?watch=1'; if(TG&&BOT)shareTelegram(url,'👀 Davra UNO o‘yinini tomosha qiling!'); else if(navigator.share)navigator.share({title:'Davra tomoshasi',url}).catch(()=>{});else {navigator.clipboard?.writeText(url);toast('Tomosha havolasi nusxalandi');} };
$('#bk').onclick = () => home();
const icon = m => `<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/>${m ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>'}</svg>`;
$('#mu').innerHTML = icon(mute); $('#mu').onclick = () => { mute = !mute; LS('mute', mute ? '1' : '0'); $('#mu').innerHTML = icon(mute); if (!mute) sfx.tap(); };
$('#tray').innerHTML = EMO.map((e, i) => `<button data-e="${i}">${e}</button>`).join(''); $('#em').onclick = () => $('#tray').hidden = !$('#tray').hidden;
$('#tray').onclick = e => { const b = e.target.closest('button'); if (b) { send({ t: 'emo', e: +b.dataset.e }); $('#tray').hidden = true; } };
$('#cbt').onchange = e => { LS('cb', e.target.checked ? '1' : '0'); document.body.classList.toggle('cb', e.target.checked); };
const rulesOpen = () => $('#rules').hidden = false;
$('#rl').onclick = $('#rl0').onclick = rulesOpen; $('#rlx').onclick = () => $('#rules').hidden = true;
$('#rules').onclick = e => { if (e.target === $('#rules')) $('#rules').hidden = true; };
addEventListener('keydown', e => { if (e.key === 'Escape') { $('#rules').hidden = true; $('#pick').hidden = true; } });
setInterval(() => { if (!ws || ws.readyState !== 1) return; if (Date.now() - lastPongAt > 105000) { try { ws.close(4005, 'heartbeat-timeout'); } catch {} return; } try { ws.send('ping'); } catch {} }, 25000);
addEventListener('popstate', () => { if (!dead) home(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !dead && (!ws || ws.readyState > 1)) connect(); });
if (TG?.onEvent) { try { TG.onEvent('activated', () => { if (!dead && (!ws || ws.readyState > 1)) connect(); }); } catch {} }
addEventListener('online', () => { if (!dead && (!ws || ws.readyState > 1)) connect(); });
let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (V) { renderSeats(); renderHand(false); } }, 120); });

async function openTournamentInvite(id) {
  showTab('tournaments');
  try {
    let d=await userApi('/api/tournaments?id='+encodeURIComponent(id));
    if(d.tournament.status==='open'&&!d.tournament.isJoined){
      await postUser('/api/tournaments/join',{id});
      toast('Turnirga muvaffaqiyatli qo‘shildingiz!');
    }
    await loadTournaments();
    await loadTournamentDetail(id);
    const t=(await userApi('/api/tournaments?id='+encodeURIComponent(id))).tournament;
    if(t.myMatchCode)enter(t.myMatchCode);
  } catch(e) { toast(e.message||'Turnir havolasi ishlamadi'); await loadTournaments().catch(()=>{}); }
}

// Telegram Mini App: identity comes from signed initData, never from initDataUnsafe alone.
fetch('/api/cfg').then(r => r.json()).then(c => { BOT = c.bot || ''; }).catch(() => {});
async function refreshServerStatus() {
  const el = $('#server-status'); if (!el) return;
  try {
    const response = await fetch('/api/health', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error('health unavailable');
    el.classList.toggle('is-off', false);
    el.classList.toggle('is-maintenance', !!data.maintenance);
    el.innerHTML = `<i></i> ${data.maintenance ? 'Texnik tanaffus' : 'Server aloqasi faol'}`;
    el.setAttribute('aria-label', data.maintenance ? 'Texnik tanaffus' : 'Server aloqasi faol');
  } catch {
    el.classList.add('is-off'); el.classList.remove('is-maintenance');
    el.innerHTML = '<i></i> Server bilan aloqa yo‘q';
    el.setAttribute('aria-label', 'Server bilan aloqa yo‘q');
  }
}
refreshServerStatus();
setInterval(() => { if (!document.hidden) refreshServerStatus(); }, 30_000);
let startParam = '';
if (TG_INIT) {
  document.body.classList.add('tg');
  $('#nm').hidden = true; $('#avs').hidden = true; $('#invite').hidden = false;
  if (TG.BackButton) TG.BackButton.onClick(() => { if (!dead) home(); });
  $('#invite').onclick = () => {
    if (!BOT || !ME) return toast('Bot sozlanmagan');
    if (!profileData?.publicCode) return toast('Taklif havolasi tayyorlanmoqda. Qayta urinib ko‘ring.');
    const url=tgLink('ref_' + profileData.publicCode),text="Davra'ga qo'shiling — do'stlar bilan UNO o'ynang!";
    sharePrepared('invite').then(ok=>{if(!ok)shareTelegram(url,text);});
  };
  fetch('/api/me', { method: 'POST', body: TG_INIT })
    .then(r => { if (!r.ok) throw new Error('Telegram auth failed'); return r.json(); })
    .then(m => { showSocial(m); restoreMatchmaking().catch(err => console.warn('Matchmaking holati tiklanmadi:', err)); })
    .catch(err => { console.warn('Telegram profile could not be loaded:', err); toast('Profil yuklanmadi. Bot ichidan qayta oching.'); });
  startParam = TG.initDataUnsafe?.start_param || '';
  if (startParam === 'admin') location.replace('/admin.html');
  else if (startParam === 'create') create(false);
  else if (startParam === 'challenge') showTab('friends');
  else if (startParam === 'profile') showTab('me');
  else if (startParam === 'tournaments') showTab('tournaments');
  else if (startParam === 'clubs') showTab('friends');
  else if (startParam === 'shop') showTab('shop');
  else if (startParam === 'random' || startParam === 'matchmaking') { showTab('play'); setTimeout(() => $('#random-match').click(), 80); }
  else if (startParam === 'home') showTab('play');
  else {
    const roomParam = startParam.match(/^r_([A-Z]{4})(?:_([A-Z0-9]{8}|\d+))?$/i);
    const watchParam = startParam.match(/^s_([A-Z]{4})$/);
    const challengeParam = startParam.match(/^c_([a-f0-9]{8,32})(?:_([A-Z0-9]{8}|\d+))?$/i);
    const profileParam = startParam.match(/^p_([A-HJ-NP-Z2-9]{8})$/i);
    const tournamentParam = startParam.match(/^t_([A-Z0-9-]{10})(?:_([A-Z0-9]{8}))?$/i);
    const clubParam = startParam.match(/^g_([A-Z0-9]{6})(?:_([A-Z0-9]{8}))?$/i);
    if (profileParam) openPublicProfile(profileParam[1].toUpperCase());
    else if (tournamentParam) openTournamentInvite(tournamentParam[1].toUpperCase());
    else if (clubParam) postUser('/api/clubs/join',{code:clubParam[1].toUpperCase()}).then(()=>{showTab('friends');toast('Klubga qo‘shildingiz ✓');loadClubs();}).catch(e=>{showTab('friends');toast(e.message);});
    else if (roomParam) join(roomParam[1]);
    else if (watchParam) { watchMode=true; enter(watchParam[1],true); }
    else if (challengeParam) postUser('/api/challenge/accept',{token:challengeParam[1]}).then(d=>{toast('Challenge qabul qilindi!');enter(d.code);}).catch(e=>{toast(e.message);showTab('friends');});
  }
}
const mm = location.pathname.match(/^\/xona\/([A-Za-z]{4})/);
if (mm && !(TG && TG.initDataUnsafe && TG.initDataUnsafe.start_param)) {
  $('#cd').value = mm[1].toUpperCase();
  if (new URLSearchParams(location.search).get('watch')==='1') { watchMode=true; enter(mm[1].toUpperCase(),true); }
  else if (name || TG) join(mm[1].toUpperCase());
}
