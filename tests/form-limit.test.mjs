import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countForm, FORMS_PER_EMAIL, FORMS_PER_IP } from '../src/lib/formLimit.mjs';

const fakeKv = () => {
  const m = new Map();
  return { m, get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v) };
};

test('an address can send so many forms a day, however it is typed, then again the next day', async () => {
  const kv = fakeKv();
  const day = new Date('2026-12-24T10:00:00Z');
  for (let i = 0; i < FORMS_PER_EMAIL; i++) assert.equal(await countForm(kv, { email: 'Sam@Example.com ', ip: `1.1.1.${i}` }, day), true);
  assert.equal(await countForm(kv, { email: 'sam@example.com', ip: '2.2.2.2' }, day), false);
  assert.equal(await countForm(kv, { email: 'sam@example.com', ip: '2.2.2.2' }, new Date('2026-12-25T10:00:00Z')), true);
});

test('changing the email address does not get round the limit per visitor', async () => {
  const kv = fakeKv();
  for (let i = 0; i < FORMS_PER_IP; i++) assert.equal(await countForm(kv, { email: `a${i}@example.com`, ip: '1.2.3.4' }), true);
  assert.equal(await countForm(kv, { email: 'new@example.com', ip: '1.2.3.4' }), false);
  assert.equal(await countForm(kv, { email: 'new@example.com', ip: '5.6.7.8' }), true);
});

test('forms still go through when the storage is missing or failing', async () => {
  assert.equal(await countForm(undefined, { email: 'a@example.com', ip: '' }), true);
  assert.equal(await countForm({ get: async () => { throw new Error('down'); } }, { email: 'a@example.com', ip: '' }), true);
});
