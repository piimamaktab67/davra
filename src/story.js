const escapeXml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' }[c]));
const clean = (value, max = 28) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
const number = value => Math.max(0, Math.min(9999, Number.parseInt(value, 10) || 0));

export function buildStorySvg(params = {}) {
  const player = escapeXml(clean(params.player, 24) || 'Davra o‘yinchisi');
  const winner = escapeXml(clean(params.winner, 24) || 'Davra o‘yinchisi');
  const result = escapeXml(clean(params.result, 22) || 'O‘YIN YAKUNLANDI');
  const rank = number(params.rank);
  const players = Math.max(2, number(params.players));
  const score = number(params.score);
  const rankText = rank ? `${rank} / ${players}` : `${players} O‘YINCHI`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920" role="img" aria-label="Davra UNO match result">
 <defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#04171d"/><stop offset=".52" stop-color="#0a3940"/><stop offset="1" stop-color="#031216"/></linearGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0ad"/><stop offset=".45" stop-color="#f3c65f"/><stop offset="1" stop-color="#ad7623"/></linearGradient>
  <radialGradient id="halo"><stop stop-color="#f4c45d" stop-opacity=".28"/><stop offset="1" stop-color="#f4c45d" stop-opacity="0"/></radialGradient>
  <pattern id="grid" width="72" height="72" patternUnits="userSpaceOnUse"><path d="M72 0H0V72" fill="none" stroke="#d4f0e8" stroke-opacity=".045" stroke-width="1"/></pattern>
  <filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur in="SourceAlpha" stdDeviation="22"/><feOffset dy="15"/><feComponentTransfer><feFuncA type="linear" slope=".4"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 </defs>
 <rect width="1080" height="1920" fill="url(#bg)"/><rect width="1080" height="1920" fill="url(#grid)"/>
 <circle cx="540" cy="700" r="540" fill="url(#halo)"/><circle cx="540" cy="700" r="340" fill="none" stroke="#f3c65f" stroke-opacity=".13" stroke-width="2"/><circle cx="540" cy="700" r="410" fill="none" stroke="#f3c65f" stroke-opacity=".08" stroke-width="2"/>
 <g transform="translate(540 175)"><rect x="-78" y="-52" width="70" height="104" rx="14" fill="#e0282e" stroke="#fff" stroke-width="6" transform="rotate(-17 -43 0)"/><rect x="-4" y="-52" width="70" height="104" rx="14" fill="#f3c65f" stroke="#fff" stroke-width="6" transform="rotate(12 31 0)"/><ellipse cx="-41" cy="0" rx="17" ry="33" fill="#fff" transform="rotate(-17 -41 0)"/><ellipse cx="30" cy="0" rx="17" ry="33" fill="#fff" transform="rotate(12 30 0)"/></g>
 <text x="540" y="310" text-anchor="middle" fill="#fff" font-family="Arial,sans-serif" font-size="88" font-weight="900" letter-spacing="7">DAVRA</text>
 <text x="540" y="370" text-anchor="middle" fill="#b4d5d0" font-family="Arial,sans-serif" font-size="27" font-weight="700" letter-spacing="8">PLAY WITH FRIENDS</text>
 <rect x="125" y="485" width="830" height="560" rx="46" fill="#061d23" fill-opacity=".82" stroke="#f3c65f" stroke-opacity=".55" stroke-width="3" filter="url(#shadow)"/>
 <rect x="165" y="525" width="750" height="480" rx="32" fill="none" stroke="#e3f6ed" stroke-opacity=".12" stroke-width="2"/>
 <text x="540" y="645" text-anchor="middle" fill="#f3c65f" font-family="Arial,sans-serif" font-size="28" font-weight="800" letter-spacing="6">UNO MATCH RESULT</text>
 <text x="540" y="785" text-anchor="middle" fill="url(#gold)" font-family="Arial Black,Arial,sans-serif" font-size="76" font-weight="900">${result}</text>
 <text x="540" y="875" text-anchor="middle" fill="#fff" font-family="Arial,sans-serif" font-size="34" font-weight="700">${player}</text>
 <text x="540" y="940" text-anchor="middle" fill="#b4d5d0" font-family="Arial,sans-serif" font-size="25">G‘olib: ${winner}</text>
 <g transform="translate(125 1120)"><rect width="390" height="225" rx="30" fill="#ffffff" fill-opacity=".07" stroke="#ffffff" stroke-opacity=".12"/><text x="195" y="90" text-anchor="middle" fill="#b4d5d0" font-family="Arial,sans-serif" font-size="25" font-weight="700">O‘RIN</text><text x="195" y="165" text-anchor="middle" fill="#fff" font-family="Arial Black,Arial,sans-serif" font-size="58" font-weight="900">${rankText}</text></g>
 <g transform="translate(565 1120)"><rect width="390" height="225" rx="30" fill="#ffffff" fill-opacity=".07" stroke="#ffffff" stroke-opacity=".12"/><text x="195" y="90" text-anchor="middle" fill="#b4d5d0" font-family="Arial,sans-serif" font-size="25" font-weight="700">SENING OCHKO</text><text x="195" y="165" text-anchor="middle" fill="#fff" font-family="Arial Black,Arial,sans-serif" font-size="58" font-weight="900">${score}</text></g>
 <text x="540" y="1510" text-anchor="middle" fill="#f3c65f" font-family="Arial Black,Arial,sans-serif" font-size="50" font-weight="900">SEN HAM DAVRAGA QO‘SHIL!</text>
 <text x="540" y="1580" text-anchor="middle" fill="#d0e4df" font-family="Arial,sans-serif" font-size="28">Do‘stlaring bilan o‘yna. O‘z natijangni yarat.</text>
 <rect x="220" y="1665" width="640" height="110" rx="28" fill="url(#gold)"/><text x="540" y="1735" text-anchor="middle" fill="#08272b" font-family="Arial Black,Arial,sans-serif" font-size="38" font-weight="900" letter-spacing="4">DAVRA BOT</text>
 <text x="540" y="1850" text-anchor="middle" fill="#86aaa5" font-family="Arial,sans-serif" font-size="22" letter-spacing="4">PLAY • COMPETE • REPEAT</text>
</svg>`;
}
