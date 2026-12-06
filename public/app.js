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
let armed = false, pickId = null, srcRect = null, srcId = 0, srcAt = 0, autoSolo = false;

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
    if (!el) { box.insertAdjacentHTML('beforeend', `<div class="seat" id="${id}"><div class="char"><div class="hd"><span class="e"></span></div><div class="sh"></div><em class="cnt"></em></div><div class="fan"></div><div class="sname"></div></div>`); el = box.lastElementChild; }
    el.style.left = x.toFixed(2) + '%'; el.style.top = y.toFixed(2) + '%'; el.style.setProperty('--pc', pcol(p.id));
    el.classList.toggle('on', v.phase === 'play' && !!g && g.turn === p.id); el.classList.toggle('off', !p.on);
    el.classList.toggle('caught', !!(g && g.uno === p.id && v.phase === 'play'));
    el.querySelector('.char').classList.toggle('sad', v.phase === 'over' && v.winner !== p.id);
    el.querySelector('.e').textContent = p.av; el.querySelector('.sname').textContent = (p.bot ? '🤖 ' : '') + p.name;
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
  const inGame = !!(g && g.order.includes(me)), spec = !!(pl(me) && pl(me).w);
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

function renderLobby() {
  const v = V, ov = $('#lobby'); ov.hidden = v.phase !== 'lobby'; if (v.phase !== 'lobby') return;
  const c = $('#codes'); if (c.dataset.c !== v.code) { c.dataset.c = v.code; c.innerHTML = [...v.code].map((ch, i) => `<div class="kf" style="--d:${i * .16 + .15}s"><span>${ch}</span></div>`).join(''); }
  const host = v.host === v.me;
  $('#plist').innerHTML = v.players.map(p => `<div class="pl ${p.on ? '' : 'off'}"><div class="a" style="background:${pcol(p.id)}">${p.av}</div><div class="n">${esc(p.name)}${p.id === v.me ? '<small>(siz)</small>' : ''}${p.bot ? '<small>bot</small>' : ''}${p.id === v.host ? ' 👑' : ''}</div>${host && p.id !== v.me ? `<button class="x" data-k="${p.id}" aria-label="Chiqarish">×</button>` : ''}</div>`).join('');
  $('#stack').checked = v.rules.stack; $('#chalr').checked = v.rules.chal && !v.rules.stack; $('#match').checked = v.rules.match;
  $('#stack').disabled = $('#match').disabled = !host; $('#chalr').disabled = !host || v.rules.stack;
  $('#go').hidden = !host; $('#go').disabled = v.players.length < 2; $('#botb').hidden = !host; $('#botb').disabled = v.players.length >= 10;
  $('#wait2').textContent = host ? "Kamida 2 kishi kerak: do'st chaqiring yoki bot qo'shing" : "Xona egasi o'yinni boshlaydi…";
  $('#wait2').hidden = host && v.players.length >= 2;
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
  $('#again').hidden = !host; $('#again').textContent = mw ? 'Yangi match' : 'Keyingi raund'; $('#wait').hidden = host;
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
    $('#off').hidden = true;
    socket.send(JSON.stringify({ t: 'hi', tok, name, av, init: TG_INIT }));
  };
  socket.onmessage = e => {
    if (ws !== socket) return;
    if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { return; }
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
function enter(c) { code = c; dead = false; retry = 0; V = null; resetRoom(); history.pushState(null, '', '/xona/' + c); if (TG && TG.BackButton) TG.BackButton.show(); connect(); }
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
$('#avs').onclick = e => { const b = e.target.closest('button'); if (!b) return; av = b.dataset.a; [...$('#avs').children].forEach(x => x.classList.toggle('on', x === b)); sfx.tap(); };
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
const link = () => TG && BOT ? tgLink(`r_${code}_${ME}`) : location.origin + '/xona/' + code;
const shareTelegram = (url, text) => TG && TG.openTelegramLink
  ? TG.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text))
  : null;
async function shareResult() {
  const winner = V && V.players && V.players.find(p => p.id === V.winner);
  const text = winner ? `🏆 ${winner.name} Davra UNO o‘yinida g‘olib bo‘ldi!
Do‘stlaring bilan sen ham o‘yna.` : 'Davra UNO davrasi yakunlandi. Keyingi o‘yinda ko‘rishamiz!';
  if (TG && BOT) return shareTelegram(link(), text);
  if (navigator.share) { try { await navigator.share({ title: 'Davra UNO', text, url: link() }); return; } catch {} }
  copy();
}
$('#shareResult').onclick = shareResult;
async function loadLeaderboard() {
  const list = $('#leaderboard-list'); if (!list) return;
  list.innerHTML = '<small>Reyting yuklanmoqda…</small>';
  try {
    const period = $('#lb-period').value;
    const r = await fetch(`/api/leaderboard?period=${encodeURIComponent(period)}&limit=10`, { cache: 'no-store' });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Reyting yuklanmadi');
    list.innerHTML = d.rows.length ? d.rows.map((x,i) => `<div class="leader-row"><span class="leader-rank">${['🥇','🥈','🥉'][i] || (i+1)+'.'}</span><span class="leader-name"><b>${esc(x.name || 'O‘yinchi')}</b><small>${x.games} ta o‘yin · ${x.wins} g‘alaba</small></span><strong>${x.wins}</strong></div>`).join('') : '<small>Hali natijalar yo‘q. Birinchi bo‘lib reytingni boshlang!</small>';
  } catch { list.innerHTML = '<small>Reytingni hozir yuklab bo‘lmadi.</small>'; }
}
$('#lb-refresh').onclick = loadLeaderboard;
$('#lb-period').onchange = loadLeaderboard;

// The tab controller lives here (not in a competing module) so its first render cannot race handlers.
const tabButtons = [...document.querySelectorAll('#tabs [data-tab]')];
function showTab(tab, haptic = false) {
  tabButtons.forEach(b => { const active = b.dataset.tab === tab; b.classList.toggle('on', active); b.setAttribute('aria-current', active ? 'page' : 'false'); });
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === `pg-${tab}`));
  const pages = document.querySelector('.pages'); if (pages) pages.scrollTop = 0;
  SS('tab', tab);
  if (tab === 'top') loadLeaderboard();
  if (haptic && TG?.HapticFeedback) { try { TG.HapticFeedback.selectionChanged(); } catch {} }
}
tabButtons.forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab, true)));
let initialTab = SS('tab') || 'play'; if (!tabButtons.some(b => b.dataset.tab === initialTab)) initialTab = 'play';
showTab(initialTab);
// Public rankings are available without requiring a Telegram profile session.
loadLeaderboard();
function showSocial(m) {
  $('#profile-name').textContent = m.name || 'Davra o‘yinchisi';
  $('#profile-handle').textContent = m.username ? '@' + m.username : 'Davra a’zosi';
  $('#profile-avatar').textContent = AVS[Number(m.id || ME) % AVS.length];
  $('#p-games').textContent = Number(m.games || 0).toLocaleString('uz-UZ');
  $('#p-wins').textContent = Number(m.wins || 0).toLocaleString('uz-UZ');
  $('#p-refs').textContent = Number(m.refs || 0).toLocaleString('uz-UZ');
  const c = m.challenge || {progress:0,target:5,label:'Haftalik challenge'};
  $('#challenge-label').textContent = c.label || 'Haftalik challenge';
  $('#challenge-count').textContent = `${c.progress || 0}/${c.target || 5}`;
  $('#challenge-fill').style.width = `${Math.min(100, 100*(c.progress||0)/(c.target||5))}%`;
  loadLeaderboard();
}
const copy = async () => { try { await navigator.clipboard.writeText(link()); toast('Havola nusxalandi ✓'); } catch { prompt('Havola:', link()); } };
$('#cp').onclick = $('#cp2').onclick = copy;
$('#sh').onclick = () => {
  const text = `Davra xonasiga qo'shiling! Kod: ${code}`;
  if (TG && BOT) return shareTelegram(link(), text);
  if (navigator.share) navigator.share({ title: 'Davra', text, url: link() }).catch(() => {});
  else copy();
};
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
setInterval(() => ws && ws.readyState === 1 && ws.send('ping'), 25000);
addEventListener('popstate', () => { if (!dead) home(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !dead && (!ws || ws.readyState > 1)) connect(); });
if (TG?.onEvent) { try { TG.onEvent('activated', () => { if (!dead && (!ws || ws.readyState > 1)) connect(); }); } catch {} }
addEventListener('online', () => { if (!dead && (!ws || ws.readyState > 1)) connect(); });
let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (V) { renderSeats(); renderHand(false); } }, 120); });

// Telegram Mini App: identity comes from signed initData, never from initDataUnsafe alone.
fetch('/api/cfg').then(r => r.json()).then(c => { BOT = c.bot || ''; }).catch(() => {});
if (TG_INIT) {
  document.body.classList.add('tg');
  $('#nm').hidden = true;
  $('#avs').hidden = true;
  $('#invite').hidden = false;
  if (TG.BackButton) TG.BackButton.onClick(() => { if (!dead) home(); });
  $('#invite').onclick = () => {
    if (!BOT || !ME) return toast('Bot sozlanmagan');
    shareTelegram(tgLink('ref_' + ME), "Davra'ga qo'shiling — do'stlar bilan UNO o'ynang!");
  };
  fetch('/api/me', { method: 'POST', body: TG_INIT })
    .then(r => { if (!r.ok) throw new Error('Telegram auth failed'); return r.json(); })
    .then(m => { showSocial(m); if (m.refs) { $('#refs').textContent = 'Siz taklif qilganlar: ' + m.refs; $('#refs').hidden = false; } if (m.isAdmin) $('#adminOpen').hidden = false; })
    .catch(err => { console.warn('Telegram profile could not be loaded:', err); });
  const startParam = TG_INIT && (TG.initDataUnsafe && TG.initDataUnsafe.start_param) || '';
    if (startParam === 'admin') location.replace('/admin.html');
  const roomParam = startParam.match(/^r_([A-Z]{4})(?:_\d+)?$/);
  if (roomParam) join(roomParam[1]);
}
const mm = location.pathname.match(/^\/xona\/([A-Za-z]{4})/);
if (mm && !(TG && TG.initDataUnsafe && TG.initDataUnsafe.start_param)) {
  $('#cd').value = mm[1].toUpperCase();
  if (name || TG) join(mm[1].toUpperCase());
}
