import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canMessage, validateMessage, businessEmail, visitorEmail, remainingToday, MAX_RECIPIENTS, EMAIL_DAILY_LIMIT } from '../src/lib/messaging.mjs';

const list = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`b${i}`, { name: `Business ${i}`, email: `b${i}@example.co.uk`, phone: '01704 000000', contactFormUrl: '' }]));
const good = { name: 'Sam Jones', email: 'sam@example.com', message: 'Could you quote for a new fence in Birkdale?', consent: 'yes', businesses: ['b1', 'b2'] };

test('canMessage needs a live listing with a usable email and no opt-out', () => {
  assert.equal(canMessage({ status: 'live', email: 'a@b.co.uk', emailStatus: 'domain-ok' }), true);
  assert.equal(canMessage({ status: 'live', email: '' }), false);
  assert.equal(canMessage({ status: 'live', email: 'a@b.co.uk', emailStatus: 'invalid' }), false);
  assert.equal(canMessage({ status: 'closed', email: 'a@b.co.uk' }), false);
  assert.equal(canMessage({ status: 'live', email: 'a@b.co.uk', messagesOptOut: true }), false);
  assert.equal(canMessage({ status: 'live', email: 'a@b.co.uk', publicPlace: true }), false);
  assert.equal(canMessage({ status: 'live', email: 'not an email' }), false);
});

test('a normal message passes and keeps only known businesses', () => {
  const r = validateMessage({ ...good, businesses: ['b1', 'b1', 'gone'] }, list);
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.slugs, ['b1', 'gone']);
  assert.deepEqual(r.data.unknown, ['gone']);
});

test('rejects missing consent, bad email, too many links, too many businesses', () => {
  assert.equal(validateMessage({ ...good, consent: '' }, list).ok, false);
  assert.equal(validateMessage({ ...good, email: 'sam' }, list).ok, false);
  assert.equal(validateMessage({ ...good, message: 'see https://a.com and https://b.com' }, list).ok, false);
  assert.equal(validateMessage({ ...good, businesses: Object.keys(list).slice(0, MAX_RECIPIENTS + 1) }, list).ok, false);
  assert.equal(validateMessage({ ...good, businesses: Object.keys(list).slice(0, MAX_RECIPIENTS) }, list).ok, true);
  assert.equal(validateMessage({ ...good, businesses: ['nope'] }, list).ok, false);
});

test('header injection is flattened out of one-line fields', () => {
  const r = validateMessage({ ...good, name: 'Sam\r\nBcc: x@y.com' }, list);
  assert.equal(r.ok, true);
  assert.equal(r.data.name.includes('\n'), false);
});

test('daily limit is 10 businesses per sender email, and per IP', () => {
  assert.equal(EMAIL_DAILY_LIMIT, 10);
  assert.equal(remainingToday({ email: 0, ip: 0 }), 10);
  assert.equal(remainingToday({ email: 7, ip: 7 }), 3);
  assert.equal(remainingToday({ email: 10, ip: 10 }), 0);
  assert.equal(remainingToday({ email: 0, ip: 19 }), 1);
});

test('emails say who it is from, how many others got it, and how to stop', () => {
  const data = validateMessage(good, list).data;
  const b = businessEmail({ siteName: 'SB Southport', siteUrl: 'https://sbsouthport.com', business: 'Business 1', slug: 'b1', data, others: 1 });
  assert.match(b.subject, /Sam Jones/);
  assert.match(b.text, /1 other local business/);
  assert.match(b.text, /stop these messages/);
  assert.doesNotMatch(b.text, /b2@example/);
  const v = visitorEmail({ siteName: 'SB Southport', siteUrl: 'https://sbsouthport.com', data, sent: [list.b1], notSent: [list.b2] });
  assert.match(v.text, /Not sent/);
  assert.match(v.text, /do not add you to any mailing list/);
});

import { isPaid } from '../src/lib/paid.mjs';
test('paid listings count until the end of their paid-until date', () => {
  const now = new Date('2027-03-01T12:00:00Z');
  assert.equal(isPaid({ paidUntil: '2027-03-01' }, now), true);
  assert.equal(isPaid({ paidUntil: '2027-02-28' }, now), false);
  assert.equal(isPaid({ paidUntil: '' }, now), false);
  assert.equal(isPaid({}, now), false);
});
