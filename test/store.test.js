import test from 'node:test';
import assert from 'node:assert/strict';
import { COSMETICS, STORE_TERMS_VERSION, getCosmetic, makeInvoicePayload, validateStarPayment, validateStarPreCheckout } from '../src/store.js';

const now = 1_000_000;
const order = { status: 'pending', stars: 35, expires: now + 60_000 };

test('cosmetic catalogue includes frame, table and card skins across free, XP and Stars tiers', () => {
  assert.ok(COSMETICS.some(x => x.type === 'frame' && x.tier === 'stars'));
  assert.ok(COSMETICS.some(x => x.type === 'table' && x.tier === 'stars'));
  assert.ok(COSMETICS.some(x => x.type === 'card' && x.tier === 'stars'));
  assert.ok(COSMETICS.some(x => x.tier === 'free'));
  assert.ok(COSMETICS.some(x => x.tier === 'xp'));
  assert.equal(getCosmetic('table_midnight')?.priceStars, 59);
  assert.equal(getCosmetic('not-a-skin'), null);
});

test('pre-checkout accepts only pending, unexpired XTR orders with exact amount', () => {
  assert.deepEqual(validateStarPreCheckout(order, { currency: 'XTR', total: 35 }, now), { ok: true });
  assert.equal(validateStarPreCheckout(null, { currency: 'XTR', total: 35 }, now).ok, false);
  assert.equal(validateStarPreCheckout({ ...order, status: 'paid' }, { currency: 'XTR', total: 35 }, now).ok, false);
  assert.equal(validateStarPreCheckout({ ...order, expires: now }, { currency: 'XTR', total: 35 }, now).ok, false);
  assert.equal(validateStarPreCheckout(order, { currency: 'USD', total: 35 }, now).ok, false);
  assert.equal(validateStarPreCheckout(order, { currency: 'XTR', total: 34 }, now).ok, false);
});

test('successful payment additionally requires a Telegram charge identifier', () => {
  assert.deepEqual(validateStarPayment(order, { currency: 'XTR', total: 35, chargeId: 'charge-1' }, now), { ok: true });
  assert.equal(validateStarPayment(order, { currency: 'XTR', total: 35, chargeId: '' }, now).ok, false);
});

test('invoice payload is namespaced and strips unsafe order characters', () => {
  assert.equal(makeInvoicePayload('a b/12'), 'davra:shop:v1:ab12');
  assert.match(makeInvoicePayload('ORDER-123'), /^davra:shop:v1:/);
});

test('store consent uses a versioned terms identifier', () => {
  assert.match(STORE_TERMS_VERSION, /^\d{4}-\d{2}-\d{2}-v\d+$/);
});
