export const COSMETICS = Object.freeze([
  { id: 'frame_default', type: 'frame', title: 'Classic ramka', unlockXp: 0, priceStars: 0, tier: 'free', detail: 'Sodda va toza profil ramkasi.' },
  { id: 'frame_gold', type: 'frame', title: 'Gold ramka', unlockXp: 500, priceStars: 0, tier: 'xp', detail: '500 XP bilan ochiladi.' },
  { id: 'frame_legend', type: 'frame', title: 'Legend ramka', unlockXp: 1500, priceStars: 0, tier: 'xp', detail: '1500 XP bilan ochiladi.' },
  { id: 'table_teal', type: 'table', title: 'Teal stol', unlockXp: 0, priceStars: 0, tier: 'free', detail: 'Davra klassik stoli.' },
  { id: 'table_night', type: 'table', title: 'Night stol', unlockXp: 900, priceStars: 0, tier: 'xp', detail: '900 XP bilan ochiladi.' },
  { id: 'table_royal', type: 'table', title: 'Royal stol', unlockXp: 2000, priceStars: 0, tier: 'xp', detail: '2000 XP bilan ochiladi.' },
  { id: 'card_classic', type: 'card', title: 'Classic karta', unlockXp: 0, priceStars: 0, tier: 'free', detail: 'Klassik karta ko‘rinishi.' },
  { id: 'card_sunset', type: 'card', title: 'Sunset karta', unlockXp: 1200, priceStars: 0, tier: 'xp', detail: '1200 XP bilan ochiladi.' },
  { id: 'frame_aurora', type: 'frame', title: 'Aurora ramka', unlockXp: null, priceStars: 35, tier: 'stars', detail: 'Yorqin aurora effektli ramka.' },
  { id: 'frame_obsidian', type: 'frame', title: 'Obsidian ramka', unlockXp: null, priceStars: 49, tier: 'stars', detail: 'To‘q, premium profil ramkasi.' },
  { id: 'table_midnight', type: 'table', title: 'Midnight stol', unlockXp: null, priceStars: 59, tier: 'stars', detail: 'Tungi ranglar bilan maxsus stol.' },
  { id: 'table_sakura', type: 'table', title: 'Sakura stol', unlockXp: null, priceStars: 69, tier: 'stars', detail: 'Yumshoq sakura rangidagi stol.' },
  { id: 'table_arcade', type: 'table', title: 'Arcade stol', unlockXp: null, priceStars: 79, tier: 'stars', detail: 'Arcade ruhidagi maxsus stol.' },
  { id: 'card_neon', type: 'card', title: 'Neon karta', unlockXp: null, priceStars: 49, tier: 'stars', detail: 'Neon konturli karta dizayni.' },
  { id: 'card_minimal', type: 'card', title: 'Minimal karta', unlockXp: null, priceStars: 39, tier: 'stars', detail: 'Minimal, kontrastli karta ko‘rinishi.' },
  { id: 'card_royal', type: 'card', title: 'Royal karta', unlockXp: null, priceStars: 89, tier: 'stars', detail: 'Maxsus royal karta dizayni.' },
]);

export const STORE_TERMS_VERSION = '2026-12-07-v1';
export const getCosmetic = id => COSMETICS.find(x => x.id === String(id)) || null;

export function validateStarPayment(order, payment, now = Date.now()) {
  const pre = validateStarPreCheckout(order, payment, now);
  if (!pre.ok) return pre;
  if (!String(payment.chargeId || '').trim()) return { ok: false, error: 'Telegram to‘lov identifikatori topilmadi.' };
  return { ok: true };
}

export function validateStarPreCheckout(order, payment, now = Date.now()) {
  if (!order || order.status !== 'pending') return { ok: false, error: 'Buyurtma faol emas yoki allaqachon ishlatilgan.' };
  if (!Number.isFinite(Number(order.expires)) || Number(order.expires) <= now) return { ok: false, error: 'Buyurtma muddati tugagan.' };
  if (String(payment.currency) !== 'XTR') return { ok: false, error: 'To‘lov valyutasi mos emas.' };
  if (Number(payment.total) !== Number(order.stars)) return { ok: false, error: 'To‘lov miqdori mos emas.' };
  return { ok: true };
}

export function makeInvoicePayload(orderId) {
  return `davra:shop:v1:${String(orderId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)}`;
}
