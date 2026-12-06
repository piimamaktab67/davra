import { sprite, cardHTML, backHTML, COLORS, info, rank } from '/cards.js';

const $ = s => document.querySelector(s);
const AVS = ['🦊', '🐼', '🦁', '🐸', '🐙', '🦄', '🐯', '🐵'];
const EMO = ['👍', '😂', '😡', '🔥', '😭', '🤝'];
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} };
const SS = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch {} };
// Har bir oyna o'z "shaxsi"ga ega (sessionStorage): ikki oynada yonma-yon sinash mumkin, yangilansa joyiga qaytadi.
const tok = SS('tok') || (() => { const t = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)) + Date.now(); SS('tok', t); return t; })();

let name = LS('name') || '', av = LS('av') || AVS[0], ws, code, V, mute = LS('mute') === '1', retry = 0, dead = true, fresh = true;
let armed = false, pickId = null, srcRect = null, srcId = null, autoSolo = false;

document.body.classList.toggle('cb', LS('cb') === '1');
$('#sprite').innerHTML = sprite;

// ======================= OVOZ =======================
let ac, nb;
const AC = () => { if (mute) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; } catch { return null; } };
function tone(f, d = .1, type = 'sine', v = .07, at = 0, to) {
  const a = AC(); if (!a) return; const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + .03);
}
function noise(d = .08, v = .1, at = 0, f1 = 1200, f2 = 7000) {
  const a = AC(); if (!a) return;
  if (!nb) { nb = a.createBuffer(1, a.sampleRate, a.sampleRate); const c = nb.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; }
  const t = a.currentTime + at, s = a.createBufferSource(), hp = a.createBiquadFilter(), lp = a.createBiquadFilter(), g = a.createGain();
  s.buffer = nb; hp.type = 'highpass'; hp.frequency.value = f1; lp.type = 'lowpass'; lp.frequency.value = f2;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  s.connect(hp).connect(lp).connect(g).connect(a.destination); s.start(t, Math.random() * .5, d + .02);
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
  win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, .28, 'triangle', .07, i * .12)),
};
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };

// ======================= YORDAMCHILAR =======================
const send = o => ws && ws.readyState === 1 && ws.send(JSON.stringify(o));
const pl = id => V && V.players.find(p => p.id === id);
const nm = id => id === V.me ? 'Siz' : (pl(id) ? pl(id).name : '?');
const fxl = $('#fx');
const ctr = el => { const r = el.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width }; };
const seatEl = id => document.getElementById('s-' + id);
const seatPos = id => { const e = seatEl(id); return e ? ctr(e.querySelector('.pf')) : { cx: innerWidth / 2, cy: 110, w: 40 }; };
const handPos = () => ({ cx: innerWidth / 2, cy: innerHeight - 90, w: 80 });
const rotOf = id => ((id * 53) % 41) - 20;
const pileStyle = id => `style="--ox:${((id * 29) % 17) - 8}px;--oy:${((id * 13) % 15) - 7}px;--rot:${rotOf(id)}deg"`;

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
function shake() { const s = $('#stage'); s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); }
function floatText(text, p, color) {
  const e = document.createElement('div'); e.className = 'fnum'; e.textContent = text; e.style.left = p.cx + 'px'; e.style.top = p.cy + 'px'; if (color) e.style.color = color;
  fxl.appendChild(e); setTimeout(() => e.remove(), 1300);
}
function sparks(p, color, n = 12) {
  if (reduce) return;
  for (let i = 0; i < n; i++) {
    const e = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 70;
    e.className = 'spark'; e.style.cssText = `left:${p.cx}px;top:${p.cy}px;--c:${color};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;--rr:${Math.random() * 360}deg`;
    fxl.appendChild(e); setTimeout(() => e.remove(), 750);
  }
}
function burst(p, color, size = 520) {
  if (reduce) return; const e = document.createElement('div'); e.className = 'burst'; e.style.cssText = `left:${p.cx}px;top:${p.cy}px;--bc:${color};--bs:${size}px`;
  fxl.appendChild(e); setTimeout(() => e.remove(), 900);
}
function stamp(p) {
  if (reduce) return;
  const e = document.createElement('div'); e.className = 'stamp'; e.style.cssText = `left:${p.cx}px;top:${p.cy}px`;
  const sh = (w, c) => `<g fill="none" stroke="${c}" stroke-width="${w}"><circle r="54"/><line x1="-38" y1="-38" x2="38" y2="38"/></g>`;
  e.innerHTML = `<svg viewBox="-70 -70 140 140">${sh(34, '#101010')}${sh(20, '#e0282e')}</svg>`;
  fxl.appendChild(e); setTimeout(() => e.remove(), 1150);
}

// Karta bir joydan ikkinchi joyga uchadi
async function flight(html, from, to, { dur = 520, delay = 0, arc = 70, spin = 0 } = {}) {
  if (reduce) return;
  const e = document.createElement('div'); e.className = 'ghost';
  e.style.cssText = `left:${from.cx - from.w / 2}px;top:${from.cy - from.w * .75}px;width:${from.w}px;--w:${from.w}px`; e.innerHTML = html; fxl.appendChild(e);
  const dx = to.cx - from.cx, dy = to.cy - from.cy, s = to.w / from.w, r0 = from.rot || 0, r1 = to.rot || 0;
  const a = e.animate([
    { transform: `translate(0,0) rotate(${r0}deg) scale(1)` },
    { transform: `translate(${dx * .5}px,${dy * .5 - arc}px) rotate(${(r0 + r1) / 2 + spin}deg) scale(${(1 + s) / 2 * 1.12})`, offset: .5 },
    { transform: `translate(${dx}px,${dy}px) rotate(${r1}deg) scale(${s})` }
  ], { duration: dur, delay, easing: 'cubic-bezier(.3,.7,.25,1)', fill: 'both' });
  await Promise.race([a.finished.catch(() => {}), sleep(dur + delay + 400)]);
  e.remove();
}

let cfRaf = 0;
function confetti() {
  if (reduce) return;
  const cv = $('#cf'), x = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; x.scale(dpr, dpr);
  const cols = [...Object.values(COLORS), '#fffdf7', '#f6b93b'];
  const P = Array.from({ length: 190 }, (_, i) => ({ x: innerWidth * (i % 2 ? .2 : .8), y: innerHeight * .7, vx: (i % 2 ? 1 : -1) * (Math.random() * 9 + 2), vy: -Math.random() * 17 - 8, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[Math.random() * cols.length | 0], s: Math.random() * 9 + 6 }));
  cancelAnimationFrame(cfRaf); let f = 0;
  (function t() {
    x.clearRect(0, 0, innerWidth, innerHeight);
    P.forEach(p => { p.vy += .38; p.vx *= .992; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.fillStyle = p.c; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.scale(1, Math.abs(Math.cos(p.r * 2)) + .2); x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); });
    if (++f < 230) cfRaf = requestAnimationFrame(t); else x.clearRect(0, 0, innerWidth, innerHeight);
  })();
}

// ======================= RENDER =======================
const hold = new Set();           // animatsiya tugaguncha yashirin turadigan stol kartalari
const handEls = new Map();

function dirSVG() {
  return `<svg viewBox="-60 -60 120 120"><circle r="52" fill="none" style="stroke:var(--cur)" stroke-opacity=".55" stroke-width="1.8" stroke-dasharray="3 5"/>${[0, 120, 240].map(a => `<g transform="rotate(${a}) translate(52 0)"><path d="M-6 -5L0 4L6 -5" fill="none" style="stroke:var(--cur)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`).join('')}</svg>`;
}
$('#dir').innerHTML = dirSVG();

function render(first) {
  const v = V;
  $('#home').hidden = true; $('#room').hidden = false; $('#code').textContent = v.code;
  $('#tbl').classList.toggle('lob', v.phase === 'lobby');
  renderSeats(); renderPile(); renderHand(first); renderHUD(); renderLobby(); renderOver();
}

function renderSeats() {
  const v = V, list = v.players.filter(p => !p.w), n = list.length, k = list.findIndex(p => p.id === v.me), g = v.g;
  const others = k >= 0 ? [...list.slice(k + 1), ...list.slice(0, k)] : list;
  const box = $('#seats'), keep = new Set(), tw = Math.min(innerWidth * 1.2, 880, innerHeight * .82), R = Math.min(37, (innerWidth / 2 - 58) / tw * 100);
  others.forEach((p, i) => {
    const a = Math.PI / 2 + 2 * Math.PI * (i + (k >= 0 ? 1 : 0)) / n, x = 50 + R * Math.cos(a), y = 50 + 41 * Math.sin(a);
    const id = 's-' + p.id; keep.add(id);
    let el = document.getElementById(id);
    if (!el) { box.insertAdjacentHTML('beforeend', `<div class="seat" id="${id}"><div class="fan"></div><div class="pf"><span class="e"></span><em class="cnt"></em></div><div class="sname"></div></div>`); el = box.lastElementChild; }
    el.style.left = x + '%'; el.style.top = y + '%';
    const on = v.phase === 'play' && g && g.turn === p.id;
    el.classList.toggle('on', on); el.classList.toggle('off', !p.on); el.classList.toggle('caught', !!(g && g.uno === p.id && v.phase === 'play'));
    el.querySelector('.e').textContent = p.av; el.querySelector('.sname').textContent = (p.bot ? '🤖 ' : '') + p.name;
    const c = el.querySelector('.cnt'); c.textContent = p.n || ''; c.hidden = !p.n;
    const f = el.querySelector('.fan'), m = Math.min(p.n, 7);
    if (f.dataset.m !== String(m)) { f.dataset.m = m; f.innerHTML = Array.from({ length: m }, (_, j) => backHTML('', `style="--x:${(j - (m - 1) / 2) * 9}px;--r:${(j - (m - 1) / 2) * 7}deg"`)).join(''); }
  });
  [...box.children].forEach(e => { if (!keep.has(e.id)) e.remove(); });
}

function renderPile() {
  if (!V) return;
  const g = V.g, disc = $('#disc'), deck = $('#deck');
  if (!g) { disc.innerHTML = ''; deck.innerHTML = ''; return; }
  const ids = g.pile, have = new Map();
  for (const e of [...disc.children]) { if (e.dataset.id) have.set(+e.dataset.id, e); else e.remove(); }
  for (const [id, e] of have) if (!ids.includes(id)) e.remove();
  ids.forEach((id, i) => {
    let e = have.get(id);
    if (!e) { disc.insertAdjacentHTML('beforeend', cardHTML(id, hold.has(id) ? 'hold' : '', pileStyle(id))); e = disc.lastElementChild; }
    e.style.zIndex = i;
  });
  if (info(g.top).c === 'w' && !hold.has(g.top)) disc.insertAdjacentHTML('beforeend', `<i class="pick" style="--pc:${COLORS[g.color]};z-index:9"></i>`);
  if (!deck.firstChild) deck.innerHTML = backHTML() + backHTML() + backHTML() + '<small></small>';
  deck.querySelector('small').textContent = g.deck;
  const stage = $('#stage'); stage.style.setProperty('--cur', COLORS[g.color]); $('#tbl').style.setProperty('--cur', COLORS[g.color]);
  $('#dir').classList.toggle('ccw', g.dir < 0);
}

function renderHand(first) {
  const hd = $('#hand'), v = V, g = v.g, showing = v.phase === 'play' || v.phase === 'over';
  const ids = showing ? [...v.hand].sort((a, b) => rank(a) - rank(b)) : [];
  const n = ids.length, mid = (n - 1) / 2, cw = Math.min(108, Math.max(72, innerWidth * .23));
  const sp = Math.min(64, (innerWidth - cw - 44) / Math.max(n - 1, 1));
  const myTurn = v.phase === 'play' && g && g.turn === v.me, okSet = new Set(myTurn ? g.can : []);
  for (const [id, el] of handEls) if (!ids.includes(id)) { el.remove(); handEls.delete(id); }
  ids.forEach((id, i) => {
    let el = handEls.get(id);
    if (!el) {
      hd.insertAdjacentHTML('beforeend', cardHTML(id, '', 'tabindex="0"')); el = hd.lastElementChild; handEls.set(id, el);
      if (first) { el.classList.add('enter'); el.style.setProperty('--ed', i * .04 + 's'); } else el.classList.add('arrive');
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
  $('#deck').classList.toggle('can', !!(mine && !g.chal && g.drew == null));
  $('#drawb').hidden = !(mine && !g.chal && g.drew == null); $('#drawb').textContent = g && g.pend ? `+${g.pend} olish` : 'Tortish';
  $('#pass').hidden = !(mine && g.drew != null);
  // UNO tugmasi: 2 ta kartada oldindan bosiladi; 1 ta qolib unutilgan bo'lsa, kechikib ham aytish mumkin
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
const showing = v => v.phase === 'play' || v.phase === 'over';

function renderLobby() {
  const v = V, ov = $('#lobby'); ov.hidden = v.phase !== 'lobby'; if (v.phase !== 'lobby') return;
  const c = $('#codes'); if (c.dataset.c !== v.code) { c.dataset.c = v.code; c.innerHTML = [...v.code].map((ch, i) => `<div class="kf" style="--d:${i * .16 + .15}s"><span>${ch}</span></div>`).join(''); }
  const host = v.host === v.me;
  $('#plist').innerHTML = v.players.map(p => `<div class="pl ${p.on ? '' : 'off'}"><div class="a">${p.av}</div><div class="n">${esc(p.name)}${p.id === v.me ? '<small>(siz)</small>' : ''}${p.bot ? '<small>bot</small>' : ''}${p.id === v.host ? ' 👑' : ''}</div>${host && p.id !== v.me ? `<button class="x" data-k="${p.id}" aria-label="Chiqarish">×</button>` : ''}</div>`).join('');
  $('#stack').checked = v.rules.stack; $('#chalr').checked = v.rules.chal && !v.rules.stack; $('#match').checked = v.rules.match;
  $('#stack').disabled = $('#match').disabled = !host; $('#chalr').disabled = !host || v.rules.stack;
  $('#go').hidden = !host; $('#go').disabled = v.players.length < 2; $('#botb').hidden = !host; $('#botb').disabled = v.players.length >= 10;
  $('#wait2').hidden = host; $('#wait2').textContent = v.players.length < 2 && host ? "Kamida 2 kishi kerak: do'st chaqiring yoki bot qo'shing" : 'Xona egasi o\'yinni boshlaydi…';
  $('#wait2').hidden = host && v.players.length >= 2;
}

function renderOver() {
  const v = V, ov = $('#over'); ov.hidden = v.phase !== 'over'; if (v.phase !== 'over') return;
  const w = pl(v.winner), host = v.host === v.me, mw = v.mw;
  ov.style.animationDelay = reduce ? '0s' : '1.7s'; ov.querySelector('.pan').style.animationDelay = reduce ? '0s' : '1.7s';
  $('#trophy').hidden = !mw;
  $('#ovt').textContent = mw ? (w.id === v.me ? "Siz o'yinni yutdingiz!" : `${w.av} ${w.name} o'yinni yutdi!`) : (w.id === v.me ? 'Siz yutdingiz! 🎉' : `${w.av} ${w.name} yutdi!`);
  $('#ovs').textContent = `Raund ochkosi: +${v.gain}${v.rules.match ? ` · maqsad ${v.target}` : ''}`;
  const max = v.rules.match ? v.target : Math.max(1, ...v.players.map(p => p.pts));
  $('#score').innerHTML = [...v.players].sort((a, b) => b.pts - a.pts).map(p => `<div class="bar ${p.id === v.winner ? 'win' : ''}"><i class="fill" style="--p:${Math.min(100, p.pts / max * 100)}%"></i><div class="a">${p.av}</div><div>${esc(p.name)}${p.id === v.winner ? `<span class="g">+${v.gain}</span>` : ''}<small>${p.id === v.winner ? 'kartalarini tugatdi' : p.w ? 'tomosha qildi' : `qo'lida ${p.n} karta · ${v.rest[p.id] || 0} ochko`}</small></div><b>${p.pts}</b></div>`).join('');
  $('#again').hidden = !host; $('#again').textContent = mw ? 'Yangi match' : 'Keyingi raund'; $('#wait').hidden = host;
}

// ======================= ANIMATSIYALAR =======================
let chain = Promise.resolve(), backlog = 0;
function enqueue(evs) {
  backlog++;
  chain = chain.then(async () => {
    const fast = backlog > 2 || document.hidden || reduce;
    try { for (const e of evs) { const h = E[e.k]; if (h) await h(e, fast); } } catch (err) { console.error(err); }
    for (const e of evs) if (e.k === 'p' || e.k === 'deal') release(e.k === 'p' ? e.c : V && V.g && V.g.top);
    if (--backlog === 0) idle();
  });
}
function release(id) {
  if (id == null || !V) return; hold.delete(id); const c = $(`#disc .card[data-id="${id}"]`); if (c) c.classList.remove('hold'); renderPile();
}
function idle() {
  $('#tbl').classList.remove('dealing');
  for (const el of $('#hand').querySelectorAll('.card.arrive')) el.classList.remove('arrive');
}
async function arrive(el, from, delay, fast) {
  if (fast || reduce) { el.classList.remove('arrive'); return; }
  const t = ctr(el), rot = parseFloat(el.style.getPropertyValue('--r')) || 0;
  setTimeout(sfx.deal, delay);
  await flight(backHTML(), from, { cx: t.cx, cy: t.cy, w: el.offsetWidth, rot }, { dur: 460, delay, arc: 50 });
  el.classList.remove('arrive'); el.animate([{ scale: '0 1' }, { scale: '1 1' }], { duration: 170, easing: 'ease-out' });
}
const deckFrom = () => { const d = $('#deck'); const c = ctr(d); return { cx: c.cx, cy: c.cy, w: d.offsetWidth * .92 }; };

const E = {
  async deal(e, fast) {
    const g = V.g, order = g.order, n = order.length, mineCards = [...$('#hand').querySelectorAll('.card.arrive')];
    if (fast || reduce) { idle(); return; }
    $('#tbl').classList.add('dealing'); sfx.whoosh(); noise(.5, .06, .05, 600, 4000);
    const step = Math.max(38, Math.min(100, 2600 / (7 * n))), from = deckFrom(), jobs = [];
    let k = 0;
    for (let r = 0; r < 7; r++) order.forEach(pid => {
      const delay = k++ * step;
      if (pid === V.me) { const el = mineCards[r]; if (el) jobs.push(arrive(el, from, delay, false)); }
      else jobs.push(flight(backHTML(), from, { ...seatPos(pid), w: 28 }, { dur: 380, delay, arc: 40 }));
    });
    await Promise.all(jobs);
    $('#tbl').classList.remove('dealing'); sfx.deal();
    // birinchi karta ochiladi
    const top = $(`#disc .card[data-id="${g.top}"]`);
    if (top) { const t = ctr(top); await flight(cardHTML(g.top), from, { cx: t.cx, cy: t.cy, w: top.offsetWidth, rot: rotOf(g.top) }, { dur: 480, arc: 50 }); sfx.slap(); }
  },
  async p(e, fast) {
    const card = $(`#disc .card[data-id="${e.c}"]`), me = e.p === V.me;
    let from;
    if (me && srcRect && srcId === e.c) from = { cx: srcRect.left + srcRect.width / 2, cy: srcRect.top + srcRect.height / 2, w: srcRect.width };
    else if (me) from = handPos(); else from = { ...seatPos(e.p), w: 34 };
    srcRect = null; srcId = null;
    if (card && !fast && !reduce) { const t = ctr(card); sfx.whoosh(); await flight(cardHTML(e.c), from, { cx: t.cx, cy: t.cy, w: card.offsetWidth, rot: rotOf(e.c) }, { dur: 470, arc: 80, spin: (Math.random() - .5) * 50 }); }
    release(e.c);
    const c2 = $(`#disc .card[data-id="${e.c}"]`), t = c2 ? ctr(c2) : { cx: innerWidth / 2, cy: innerHeight / 2 };
    if (c2) { c2.classList.add('land'); setTimeout(() => c2.classList.remove('land'), 420); }
    const rg = $('#ring'); rg.classList.remove('hit'); void rg.offsetWidth; rg.classList.add('hit');
    sfx.slap(); const col = COLORS[e.col]; sparks(t, col, 10);
    const c = info(e.c);
    if (c.c === 'w') { burst(t, col, 640); sfx.wild(); flash(col + '66'); }
    if (c.v === 'f') { shake(); buzz(80); }
    if (!fast) await sleep(c.c === 'w' ? 380 : 150);
  },
  async draw(e, fast) {
    if (!e.n) return;
    const from = deckFrom(), me = e.p === V.me;
    if (me) {
      const els = [...$('#hand').querySelectorAll('.card.arrive')].slice(0, e.n);
      await Promise.all(els.map((el, i) => arrive(el, from, i * 130, fast)));
    } else if (!fast && !reduce) {
      const to = { ...seatPos(e.p), w: 28 }, m = Math.min(e.n, 5);
      sfx.whoosh(); await Promise.all(Array.from({ length: m }, (_, i) => flight(backHTML(), from, to, { dur: 420, delay: i * 120, arc: 50 })));
    }
    if (e.pen) { if (e.n >= 2) sfx.plus(); floatText(`+${e.n}`, me ? { cx: innerWidth / 2, cy: innerHeight - 190 } : seatPos(e.p), '#ff6b6b'); if (me) buzz(120); if (!fast) await sleep(300); }
  },
  async skip(e, fast) {
    const p = e.p === V.me ? { cx: innerWidth / 2, cy: innerHeight - 200 } : seatPos(e.p);
    stamp(p); sfx.skip(); if (e.p === V.me) buzz(100); if (!fast) await sleep(500);
  },
  async rev(e, fast) {
    const d = $('#dir'); d.classList.add('x'); setTimeout(() => d.classList.remove('x'), 1100); sfx.rev(); toast("Yo'nalish almashdi");
    if (!fast) await sleep(350);
  },
  async uno(e) { splash('UNO!'); sfx.uno(); if (e.p !== V.me) buzz(40); },
  async catch(e, fast) { splash('Ushlandi!', { color: '#ff5a5f', sm: true }); flash('#e0282e88'); sfx.catch(); toast(`${nm(e.p)} ${nm(e.t)}ni ushladi`); if (!fast) await sleep(450); },
  async chal(e, fast) {
    splash(e.bad ? 'Aldagan!' : 'Halol!', { color: e.bad ? '#fcd116' : '#ff5a5f', sm: true }); sfx.catch();
    toast(e.bad ? `${nm(e.t)} qoidani buzgan edi: +4 oladi` : `${nm(e.t)} halol ekan: ${nm(e.p)} +6 oladi`);
    if (!fast) await sleep(700);
  },
  async win(e, fast) {
    sfx.win(); if (e.p === V.me) buzz([80, 60, 80]); if (!fast) await sleep(350); confetti(); if (e.mw) { setTimeout(confetti, 900); }
  },
  async emo(e) {
    const p = e.p === V.me ? { cx: innerWidth / 2, cy: innerHeight - 160 } : seatPos(e.p), f = document.createElement('div');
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
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/ws/' + code);
  ws.onopen = () => { $('#off').hidden = true; ws.send(JSON.stringify({ t: 'hi', tok, name, av })); };
  ws.onmessage = e => {
    if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'err') { toast(m.m); sfx.nope(); if (!V) home(); return; }
    if (m.t === 'st') { retry = 0; onState(m); }
  };
  ws.onclose = e => {
    if (dead) return;
    if (e.code === 4000) return home('Boshqa oynada ochildi');
    if (e.code === 4001 || e.code === 4003) return home();
    if (e.code === 4002) return home('Xonadan chiqarildingiz');
    if (retry > 6 && !V) return home('Xona topilmadi');
    $('#off').hidden = false; setTimeout(() => { if (!dead) connect(); }, Math.min(500 + retry++ * 600, 4000));
  };
}
function resetRoom() {
  handEls.clear(); hold.clear(); $('#hand').innerHTML = ''; $('#seats').innerHTML = ''; $('#disc').innerHTML = ''; $('#deck').innerHTML = ''; $('#codes').dataset.c = '';
  for (const id of ['#lobby', '#pick', '#over']) $(id).hidden = id !== '#lobby'; $('#tbl').classList.add('lob'); armed = false;
}
function home(msg) {
  dead = true; V = null; try { ws.close(); } catch {} resetRoom(); $('#room').hidden = true; $('#home').hidden = false; history.replaceState(null, '', '/'); if (msg) toast(msg);
}
function enter(c) { code = c; dead = false; retry = 0; V = null; resetRoom(); history.pushState(null, '', '/xona/' + c); connect(); }
async function join(c) {
  try { const r = await (await fetch('/api/has/' + c)).json(); if (!r.ok) return toast('Bunday xona topilmadi'); enter(c); } catch { toast("Server bilan aloqa yo'q"); }
}
async function create(solo) {
  if (!prof()) return;
  try { autoSolo = solo; enter((await (await fetch('/api/new')).json()).code); } catch { autoSolo = false; toast("Server bilan aloqa yo'q"); }
}
function prof() {
  name = $('#nm').value.trim();
  if (!name) { toast('Avval ismingizni yozing'); $('#nm').focus(); return false; }
  LS('name', name); LS('av', av); return true;
}

// ======================= BOSHQARUV =======================
$('#fan').innerHTML = [[13, -30], [44, -15], [100, 0], [73, 15], [96, 30]].map(([id, a], i) => cardHTML(id, '', `style="--a:${a}deg;--d:${i * .08}s"`)).join('');
$('#avs').innerHTML = AVS.map(a => `<button data-a="${a}" class="${a === av ? 'on' : ''}" aria-label="Rasm ${a}">${a}</button>`).join('');
$('#avs').onclick = e => { const b = e.target.closest('button'); if (!b) return; av = b.dataset.a; [...$('#avs').children].forEach(x => x.classList.toggle('on', x === b)); sfx.tap(); };
$('#nm').value = name;
$('#mk').onclick = () => { AC(); create(false); };
$('#solo').onclick = () => { AC(); create(true); };
$('#jn').onclick = () => { AC(); const c = $('#cd').value.trim().toUpperCase(); if (!prof()) return; if (c.length !== 4) return toast('4 harfli kodni yozing'); join(c); };
$('#cd').onkeydown = e => { if (e.key === 'Enter') $('#jn').click(); };
$('#nm').onkeydown = e => { if (e.key === 'Enter') $('#mk').click(); };

function playCard(c) {
  if (!c || !V || V.phase !== 'play' || !V.g) return;
  const id = +c.dataset.id;
  if (V.g.turn !== V.me || !V.g.can.includes(id)) { c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); sfx.nope(); buzz(30); return; }
  srcRect = c.getBoundingClientRect(); srcId = id;
  if (info(id).c === 'w') { pickId = id; $('#pick').hidden = false; return; }
  send({ t: 'play', c: id, u: armed }); armed = false;
}
$('#hand').onclick = e => playCard(e.target.closest('.card'));
$('#hand').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); playCard(e.target.closest('.card')); } };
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
const link = () => location.origin + '/xona/' + code;
const copy = async () => { try { await navigator.clipboard.writeText(link()); toast('Havola nusxalandi ✓'); } catch { prompt('Havola:', link()); } };
$('#cp').onclick = $('#cp2').onclick = copy;
$('#sh').onclick = () => navigator.share ? navigator.share({ title: 'Davra', text: `Davra xonasiga qo'shiling! Kod: ${code}`, url: link() }).catch(() => {}) : copy();
$('#bk').onclick = () => home();
const icon = m => `<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/>${m ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>'}</svg>`;
$('#mu').innerHTML = icon(mute); $('#mu').onclick = () => { mute = !mute; LS('mute', mute ? '1' : '0'); $('#mu').innerHTML = icon(mute); if (!mute) sfx.tap(); };
$('#tray').innerHTML = EMO.map((e, i) => `<button data-e="${i}">${e}</button>`).join(''); $('#em').onclick = () => $('#tray').hidden = !$('#tray').hidden;
$('#tray').onclick = e => { const b = e.target.closest('button'); if (b) { send({ t: 'emo', e: +b.dataset.e }); $('#tray').hidden = true; } };
const rulesOpen = () => $('#rules').hidden = false;
$('#rl').onclick = $('#rl0').onclick = rulesOpen; $('#rlx').onclick = () => $('#rules').hidden = true;
$('#rules').onclick = e => { if (e.target === $('#rules')) $('#rules').hidden = true; };
addEventListener('keydown', e => { if (e.key === 'Escape') { $('#rules').hidden = true; $('#pick').hidden = true; } });
setInterval(() => ws && ws.readyState === 1 && ws.send('ping'), 25000);
addEventListener('popstate', () => { if (!dead) home(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !dead && (!ws || ws.readyState > 1)) connect(); });
addEventListener('online', () => { if (!dead && (!ws || ws.readyState > 1)) connect(); });
addEventListener('resize', () => { if (V) renderHand(false); });

// Sichqoncha yoki telefon qiyaligiga qarab stol biroz og'adi
let px = 0, py = 0, cx = 0, cy = 0, raf = 0;
function loop() {
  cx += (px - cx) * .08; cy += (py - cy) * .08; const T = $('#tbl');
  T.style.setProperty('--rz', (cx * 7).toFixed(2) + 'deg'); T.style.setProperty('--ry', (cy * -4).toFixed(2) + 'deg'); $('#hand').style.setProperty('--hx', (cx * 14).toFixed(1) + 'px');
  raf = Math.abs(px - cx) + Math.abs(py - cy) > .002 ? requestAnimationFrame(loop) : 0;
}
if (!reduce) addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5; if (!raf) raf = requestAnimationFrame(loop); });

const mm = location.pathname.match(/^\/xona\/([A-Za-z]{4})/);
if (mm) { $('#cd').value = mm[1].toUpperCase(); if (name) join(mm[1].toUpperCase()); }
