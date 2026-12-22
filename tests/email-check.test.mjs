import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startCode, checkCode, isVerified, codeEmail, MAX_TRIES, CODES_PER_EMAIL, CODES_PER_IP } from '../src/lib/emailCheck.mjs';

const fakeKv = () => {
  const m = new Map();
  return { m, get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), delete: async (k) => void m.delete(k) };
};
const who = { email: 'Sam@Example.com', ip: '1.2.3.4' };
const wrong = (code) => (code === '000000' ? '000001' : '000000');

test('the right code confirms the address, once, and only that address', async () => {
  const kv = fakeKv();
  const s = await startCode(kv, who);
  assert.match(s.code, /^\d{6}$/);
  const r = await checkCode(kv, { id: s.id, code: ` ${s.code} `, email: 'sam@example.com' });
  assert.equal(r.ok, true);
  assert.equal(await isVerified(kv, r.token, who.email), true);
  assert.equal(await isVerified(kv, r.token, 'someone@else.com'), false);
  assert.equal((await checkCode(kv, { id: s.id, code: s.code, email: who.email })).ok, false);
});

test('a code cannot be used for a different address', async () => {
  const kv = fakeKv();
  const s = await startCode(kv, who);
  assert.equal((await checkCode(kv, { id: s.id, code: s.code, email: 'other@example.com' })).ok, false);
});

test('wrong codes are refused and the code dies after the last try', async () => {
  const kv = fakeKv();
  const s = await startCode(kv, who);
  for (let i = 1; i < MAX_TRIES; i++) assert.equal((await checkCode(kv, { id: s.id, code: wrong(s.code), email: who.email })).expired, false);
  assert.equal((await checkCode(kv, { id: s.id, code: wrong(s.code), email: who.email })).expired, true);
  assert.equal((await checkCode(kv, { id: s.id, code: s.code, email: who.email })).ok, false);
});

test('codes per address and per visitor are limited each day', async () => {
  const kv = fakeKv();
  for (let i = 0; i < CODES_PER_EMAIL; i++) assert.equal((await startCode(kv, { ...who, ip: `9.9.9.${i}` })).ok, true);
  assert.equal((await startCode(kv, who)).ok, false);
  const kv2 = fakeKv();
  for (let i = 0; i < CODES_PER_IP; i++) assert.equal((await startCode(kv2, { email: `a${i}@x.com`, ip: '1.1.1.1' })).ok, true);
  assert.equal((await startCode(kv2, { email: 'new@x.com', ip: '1.1.1.1' })).ok, false);
});

test('no token, or a made-up one, is not confirmed', async () => {
  const kv = fakeKv();
  assert.equal(await isVerified(kv, '', who.email), false);
  assert.equal(await isVerified(kv, 'made-up', who.email), false);
});

test('the code email carries the code and says it can be ignored', () => {
  const m = codeEmail({ siteName: 'SB Southport', siteUrl: 'https://sbsouthport.com', name: 'Sam', code: '012345' });
  assert.match(m.subject, /012345/);
  assert.match(m.text, /012345/);
  assert.match(m.text, /ignore this email/);
});
