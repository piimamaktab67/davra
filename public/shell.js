const $ = s => document.querySelector(s), TGW = window.Telegram && Telegram.WebApp;
const inTG = !!(TGW && TGW.initData);
document.body.classList.toggle('tg', inTG);
const tabs = [...document.querySelectorAll('#tabs button')], names = tabs.map(b => b.dataset.tab);
function show(t, user) {
  tabs.forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === 'pg-' + t));
  $('.pages').scrollTop = 0;
  try { sessionStorage.setItem('tab', t); } catch {}
  if (t === 'top') $('#lb-refresh').click();
  if (user) { try { TGW.HapticFeedback.selectionChanged(); } catch {} }
}
tabs.forEach(b => b.onclick = () => show(b.dataset.tab, true));
let t0 = 'play'; try { t0 = sessionStorage.getItem('tab') || 'play'; } catch {}
show(names.includes(t0) ? t0 : 'play');
