import test from 'node:test';
import assert from 'node:assert/strict';
import { newestListings } from '../src/lib/newest.mjs';

const own = (name, addedAt, more) => ({ id: name, data: { name, status: 'live', source: 'owner', addedAt, ...more } });
const names = (ls) => newestListings(ls).map((l) => l.id);

test('nothing shows until three businesses have asked to be listed', () => {
  const two = [own('a', '2026-12-01'), own('b', '2026-12-02')];
  assert.deepEqual(names([]), []);
  assert.deepEqual(names(two), []);
  assert.deepEqual(names([...two, own('imported', '2026-12-03', { source: 'companies-house' })]), []);
  assert.deepEqual(names([...two, own('hidden', '2026-12-03', { status: 'hidden' })]), []);
  assert.deepEqual(names([...two, own('c', '2026-12-03')]), ['c', 'b', 'a']);
});

test('only the newest five show, and undated ones go last', () => {
  const six = ['1', '2', '3', '4', '5', '6'].map((n) => own(n, `2027-01-0${n}`));
  assert.deepEqual(names(six), ['6', '5', '4', '3', '2']);
  assert.deepEqual(names([own('undated'), own('claimed', undefined, { claimedAt: '2027-01-05' }), own('dated', '2027-01-04')]), ['claimed', 'dated', 'undated']);
});
