import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryOrder } from '../src/lib/paid.mjs';

const now = new Date('2026-12-28T12:00:00Z');
const l = (id, data = {}) => ({ id, data });
const ids = (r) => r.sorted.map((x) => x.id).join('');

test('paid first, then small traders, then everyone else, A to Z in each', () => {
  const r = categoryOrder([l('a'), l('b', { soleTrader: true }), l('c', { paidUntil: '2027-01-01' }), l('d'), l('e', { soleTrader: true })], now);
  assert.equal(ids(r), 'cbead');
  assert.equal(r.top, 3);
});

test('no gap without small traders, or with nobody after them', () => {
  assert.equal(categoryOrder([l('a'), l('b', { paidUntil: '2027-01-01' })], now).top, 0);
  assert.equal(categoryOrder([l('a', { soleTrader: true })], now).top, 0);
});

test('an expired paid listing goes back to its own group, and a Companies House guess never counts', () => {
  const r = categoryOrder([l('a', { organisationType: 'not-found' }), l('b', { paidUntil: '2026-01-01', soleTrader: true })], now);
  assert.equal(ids(r), 'ba');
  assert.equal(r.top, 1);
});
