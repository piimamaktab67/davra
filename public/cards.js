// Davra — kartalar. Hammasi SVG, shuning uchun istalgan o'lchamda aniq ko'rinadi.
// Karta raqami (id) server bilan bir xil: src/game.js

export const COLORS = { r: '#e0282e', y: '#fcd116', g: '#0e9f4f', b: '#1a6fc9' };
export const COLOR_NAME = { r: 'Qizil', y: 'Sariq', g: 'Yashil', b: "Ko'k" };

export const info = id => {
  if (id >= 100) return { c: 'w', v: id < 104 ? 'w' : 'f' };
  const r = id % 25;
  return { c: 'rygb'[(id / 25) | 0], v: r === 0 ? '0' : r < 19 ? String(1 + ((r - 1) >> 1)) : 'ssrrdd'[r - 19] };
};

const VALUE_NAME = { s: "o'tkazish", r: "yo'nalish almashtirish", d: '+2', w: 'rang tanlash', f: '+4 va rang tanlash' };
export const cardName = id => { const c = info(id); return (c.c === 'w' ? '' : COLOR_NAME[c.c] + ' ') + (VALUE_NAME[c.v] || c.v); };

// Tartiblash: rang, keyin raqam/belgi
const VORDER = '0123456789srdwf';
export const rank = id => { const c = info(id); return ('rygbw'.indexOf(c.c)) * 20 + VORDER.indexOf(c.v); };

// Umumiy SVG qismlar (bir marta sahifaga qo'yiladi)
export const sprite = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
<clipPath id="wclip"><ellipse cx="120" cy="180" rx="84" ry="142" transform="rotate(30 120 180)"/></clipPath>
<pattern id="ikat" width="34" height="34" patternUnits="userSpaceOnUse">
<path d="M17 2 L32 17 L17 32 L2 17Z" fill="none" stroke="#f6b93b" stroke-opacity=".42" stroke-width="1.6"/>
<path d="M17 10 L24 17 L17 24 L10 17Z" fill="#f6b93b" fill-opacity=".3"/>
<path d="M0 0h4v4H0zM30 0h4v4h-4zM0 30h4v4H0zM30 30h4v4h-4z" fill="#f6b93b" fill-opacity=".25"/>
</pattern>
</defs></svg>`;

const INK = '#101010';
const quad = (r, i) => { const a = i * Math.PI / 2, b = a + Math.PI / 2; return `M0 0 L${r * Math.cos(a)} ${r * Math.sin(a)} A${r} ${r} 0 0 1 ${r * Math.cos(b)} ${r * Math.sin(b)}Z`; };
const SEQ = ['r', 'y', 'g', 'b'];

// ---- Markaziy belgilar (0,0 — markaz) ----
const kfill = 'style="fill:var(--k)"', kstroke = 'style="stroke:var(--k)"';
const filled = (shape, extra = '') => `<g transform="translate(6 8)" fill="${INK}" stroke="${INK}" stroke-width="9" stroke-linejoin="round">${shape}</g><g ${kfill} stroke="${INK}" stroke-width="9" stroke-linejoin="round" paint-order="stroke" ${extra}>${shape}</g>`;
const skipShape = (sw, col, st = '') => `<g fill="none" ${st ? kstroke : `stroke="${col}"`} stroke-width="${sw}"><circle r="54"/><line x1="-38" y1="-38" x2="38" y2="38"/></g>`;
const skipIcon = () => `<g transform="translate(6 8)">${skipShape(36, INK)}</g>${skipShape(36, INK)}${skipShape(22, '', 1)}`;
const arrow = '<path d="M-50 -11H8V-26L48 0L8 26V11H-50Z"/>';
const revIcon = () => filled(`<g transform="rotate(-35)"><g transform="translate(0 -28)">${arrow}</g><g transform="translate(0 28) rotate(180)">${arrow}</g></g>`);
const cardShape = '<rect x="-31" y="-44" width="62" height="88" rx="10"/>';
const drawIcon = () => filled(`<g transform="translate(-20 -8) rotate(-16)">${cardShape}</g><g transform="translate(20 8) rotate(14)">${cardShape}</g>`);
const plus4Icon = () => SEQ.map((c, i) => {
  const rot = -39 + i * 26, tx = -36 + i * 24, ty = 10 - Math.sin((i / 3) * Math.PI) * 14;
  return `<g transform="translate(${tx} ${ty}) rotate(${rot})"><rect x="-27" y="-40" width="54" height="80" rx="9" fill="${COLORS[c]}" stroke="#fffdf7" stroke-width="5"/></g>`;
}).join('');

const num = v => {
  const t = (cls, x, y) => `<text class="nm ${cls}" x="${x}" y="${y}">${v}</text>`;
  const ul = (v === '6' || v === '9') ? `<rect x="-34" y="76" width="68" height="11" rx="4" ${kfill} stroke="${INK}" stroke-width="4" paint-order="stroke"/>` : '';
  return `<g transform="translate(120 180)">${t('sh', 6, 74)}${t('', 0, 66)}${ul}</g>`;
};

// Burchak belgisi (chap yuqori, va 180° burilgani o'ng pastki)
const corner = (c, v) => {
  const at = '<g transform="translate(46 64)">', end = '</g>';
  if (/\d/.test(v)) return `<text class="cn" x="46" y="82">${v}</text>`;
  if (v === 'd') return `<text class="cn" x="48" y="80" style="font-size:42px">+2</text>`;
  if (v === 'f') return `<text class="cn" x="48" y="80" style="font-size:42px">+4</text>`;
  if (v === 's') return `${at}<g transform="scale(.33)">${skipIcon()}</g>${end}`;
  if (v === 'r') return `${at}<g transform="scale(.34)">${revIcon()}</g>${end}`;
  return `${at}<g stroke="#fffdf7" stroke-width="2.5">${SEQ.map((k, i) => `<path d="${quad(17, i)}" fill="${COLORS[k]}"/>`).join('')}</g>${end}`;
};

// Rang ko'rligi uchun belgilar (ixtiyoriy)
const cbMark = c => {
  const m = { r: '<circle r="14"/>', y: '<path d="M0-16L16 12H-16Z"/>', g: '<rect x="-13" y="-13" width="26" height="26"/>', b: '<path d="M0-17L15 0L0 17L-15 0Z"/>' }[c];
  return `<g class="cbm" transform="translate(120 318)" fill="#fffdf7" stroke="${INK}" stroke-width="3" paint-order="stroke">${m}</g>`;
};

const cache = new Map();
const faceSVG = id => {
  const { c, v } = info(id), wild = c === 'w';
  let s = '<rect class="bd" x="2" y="2" width="236" height="356" rx="28"/><rect class="fd" x="14" y="14" width="212" height="332" rx="20"/>';
  if (!wild) s += '<ellipse cx="120" cy="180" rx="80" ry="142" transform="rotate(30 120 180)" fill="#fffdf7"/>';
  if (wild && v === 'w') s += `<ellipse cx="120" cy="180" rx="90" ry="150" transform="rotate(30 120 180)" fill="#fffdf7"/><g clip-path="url(#wclip)"><g transform="rotate(30 120 180)" stroke="none"><rect x="0" y="0" width="120" height="180" fill="${COLORS.r}"/><rect x="120" y="0" width="120" height="180" fill="${COLORS.y}"/><rect x="0" y="180" width="120" height="180" fill="${COLORS.b}"/><rect x="120" y="180" width="120" height="180" fill="${COLORS.g}"/></g></g>`;
  else if (wild) s += `<g transform="translate(120 184) scale(1.28)">${plus4Icon()}</g>`;
  else if (/\d/.test(v)) s += num(v);
  else s += `<g transform="translate(120 180)">${v === 's' ? skipIcon() : v === 'r' ? revIcon() : drawIcon()}</g>`;
  s += corner(c, v) + `<g transform="rotate(180 120 180)">${corner(c, v)}</g>`;
  if (!wild) s += cbMark(c);
  return s;
};

const backSVG = '<rect class="bd" x="2" y="2" width="236" height="356" rx="28"/><rect x="14" y="14" width="212" height="332" rx="20" fill="#17110f"/><rect x="14" y="14" width="212" height="332" rx="20" fill="url(#ikat)"/>' +
  '<ellipse cx="120" cy="180" rx="92" ry="148" transform="rotate(30 120 180)" fill="#e0282e" stroke="#fcd116" stroke-width="5"/>' +
  `<g transform="rotate(-24 120 184)"><text class="logo" x="124" y="204">DAVRA</text><text class="logo top" x="120" y="199">DAVRA</text></g>`;

const wrap = (cls, id, inner, extra = '', label = '') =>
  `<div class="card ${cls}"${id != null ? ` data-id="${id}"` : ''}${label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'} ${extra}><svg viewBox="0 0 240 360" focusable="false">${inner}</svg><i class="gloss"></i></div>`;

export const cardHTML = (id, cls = '', extra = '') => {
  let f = cache.get(id); if (!f) cache.set(id, f = faceSVG(id));
  return wrap(`${info(id).c} ${cls}`.trim(), id, f, extra, cardName(id));
};
export const backHTML = (cls = '', extra = '') => wrap(`bk ${cls}`.trim(), null, backSVG, extra);
