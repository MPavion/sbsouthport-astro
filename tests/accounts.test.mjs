import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as acc from '../src/lib/accounts.mjs';
import { readEdit, applyEdit, saveEdit, savePhoto, getEdit, getPhoto, listEdits, dropEdit, commitEdit, cleanUrl, DAYS } from '../src/lib/listingEdits.mjs';
import { readAnnouncement, campaignBody, yeuk, yeukCall, ROLE } from '../src/lib/announcement.mjs';

const fakeKv = () => {
  const m = new Map();
  return {
    m, get: async (k, type) => { const v = m.get(k) ?? null; return v && type === 'arrayBuffer' ? v.buffer : v; },
    put: async (k, v) => void m.set(k, v), delete: async (k) => void m.delete(k),
    list: async ({ prefix }) => ({ list_complete: true, keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }),
  };
};
const index = { cafe: { n: 'Cosy Café', e: 'hello@cosy.co.uk', d: 'cosy.co.uk' }, bank: { n: 'Big Bank', e: 'info@bank.co.uk', d: 'bank.co.uk' }, plain: { n: 'No contact' } };
const setup = { name: 'Sam', termsText: 'terms', offersText: 'offers wording', version: 'v1' };

test('a session is known only by its cookie, and signing out ends it', async () => {
  const kv = fakeKv();
  const token = await acc.startSession(kv, 'Sam@Cosy.co.uk ');
  assert.equal(await acc.sessionEmail(kv, token), 'sam@cosy.co.uk');
  assert.ok(![...kv.m.keys()].some((k) => k.includes(token)));
  assert.equal(await acc.sessionEmail(kv, 'nope'), null);
  await acc.endSession(kv, token);
  assert.equal(await acc.sessionEmail(kv, token), null);
});

test('offers stay off unless ticked, and every choice keeps its wording and date', async () => {
  const kv = fakeKv();
  const a = await acc.createAccount(kv, { ...setup, email: 'a@x.com', offers: undefined });
  assert.equal(a.offers.on, false);
  assert.equal((await acc.createAccount(kv, { ...setup, email: 'b@x.com', offers: 'yes' })).offers.on, false);
  await acc.setOffers(kv, 'a@x.com', true, { text: 'new wording', version: 'v2' }, new Date('2027-01-02'));
  const off = await acc.setOffers(kv, 'a@x.com', false, { text: 'new wording', version: 'v2' }, new Date('2027-01-03'));
  assert.equal(off.offers.on, false);
  assert.deepEqual(off.offersHistory.map((h) => [h.on, h.text]), [[false, 'offers wording'], [true, 'new wording'], [false, 'new wording']]);
});

test('opening an account twice keeps the first one', async () => {
  const kv = fakeKv();
  await acc.createAccount(kv, { ...setup, email: 'a@x.com', offers: true });
  assert.equal((await acc.createAccount(kv, { ...setup, name: 'Other', email: 'A@x.com', offers: false })).name, 'Sam');
});

test('a listing is only linked to an address that proves the business', async () => {
  const kv = fakeKv();
  await acc.createAccount(kv, { ...setup, email: 'sam@cosy.co.uk' });
  assert.deepEqual(acc.matchingListings(index, 'sam@cosy.co.uk').map((x) => x.slug), ['cafe']);
  assert.equal((await acc.linkListing(kv, index, 'sam@cosy.co.uk', { slug: 'bank' })).ok, false);
  assert.equal((await acc.linkListing(kv, index, 'sam@cosy.co.uk', { slug: 'plain' })).ok, false);
  assert.equal((await acc.linkListing(kv, index, 'sam@cosy.co.uk', { slug: 'constructor' })).ok, false);
  assert.equal((await acc.linkListing(kv, index, 'sam@cosy.co.uk', { slug: 'cafe' })).method, 'domain-email');
  assert.equal(acc.owns(await acc.getAccount(kv, 'sam@cosy.co.uk'), 'cafe'), true);
  await acc.createAccount(kv, { ...setup, email: 'hello@cosy.co.uk' });
  assert.match((await acc.linkListing(kv, index, 'hello@cosy.co.uk', { slug: 'cafe' })).error, /Another account/);
});

test('a confirmed claim links its own listing once, whatever listing is asked for', async () => {
  const kv = fakeKv();
  await acc.createAccount(kv, { ...setup, email: 'sam@gmail.com' });
  await kv.put('claim:ok:abc', JSON.stringify({ slug: 'cafe', method: 'listing-email' }));
  const r = await acc.linkListing(kv, index, 'sam@gmail.com', { slug: 'bank', claimId: 'abc' });
  assert.equal(r.slug, 'cafe');
  assert.equal((await acc.linkListing(kv, index, 'sam@gmail.com', { claimId: 'abc' })).ok, false);
});

const listing = { name: 'Cosy Café', status: 'live', tagline: '', phone: '01704 111111', email: 'hello@cosy.co.uk', website: 'https://cosy.co.uk', paidUntil: '', claimed: true, hours: { Monday: 'Closed' } };

test('only real differences in allowed fields are kept', () => {
  const r = readEdit({ phone: '01704 111111', tagline: ' Best  scones ', website: 'cosy.co.uk/menu', paidUntil: '2099-01-01', status: 'closed', name: 'X', hours: { Monday: 'Closed', Tuesday: '09:00 AM - 05:00 PM' }, note: 'Hi' }, listing);
  assert.deepEqual(Object.keys(r.changes).sort(), ['hours', 'tagline', 'website']);
  assert.equal(r.changes.tagline, 'Best scones');
  assert.equal(r.changes.website, 'https://cosy.co.uk/menu');
  assert.deepEqual(Object.keys(r.changes.hours), DAYS);
  assert.deepEqual(readEdit({ ...listing }, listing).changes, {});
});

test('bad links, emails and phone numbers are refused', () => {
  for (const x of [{ website: 'javascript:alert(1)' }, { facebook: 'https://evil.com/facebook.com' }, { email: 'nope' }, { phone: '12' }]) assert.equal(readEdit(x, listing).ok, false);
  assert.equal(cleanUrl('https://m.facebook.com/x', 'facebook.com'), 'https://m.facebook.com/x');
  assert.equal(readEdit({ phone: '' }, listing).changes.phone, '');
});

test('approving never touches a field the business may not change', () => {
  const d = JSON.parse(applyEdit(JSON.stringify(listing), { tagline: 'New', email: 'new@cosy.co.uk', paidUntil: '2099-01-01', status: 'closed' }, { image: '/images/listings/a.jpg' }));
  assert.deepEqual([d.tagline, d.email, d.emailSource, d.paidUntil, d.status, d.image], ['New', 'new@cosy.co.uk', 'owner', '', 'live', '/images/listings/a.jpg']);
});

test('changes and photos wait, and go when dealt with', async () => {
  const kv = fakeKv();
  const id = await savePhoto(kv, 'cafe', new Uint8Array([1, 2, 3]));
  const e = await saveEdit(kv, { slug: 'cafe', by: 'sam@cosy.co.uk', changes: { tagline: 'x' }, note: '', photo: id });
  assert.equal((await listEdits(kv)).length, 1);
  assert.deepEqual([...await getPhoto(kv, 'cafe', id)], [1, 2, 3]);
  assert.equal(await getPhoto(kv, 'bank', id), null);
  await dropEdit(kv, e);
  assert.equal(await getEdit(kv, 'cafe'), null);
  assert.equal(kv.m.size, 0);
});

test('an approved change is one commit with the listing and photo', async () => {
  let input;
  const real = globalThis.fetch;
  globalThis.fetch = async (_u, init) => {
    const { query, variables } = JSON.parse(init.body);
    const reply = (data) => new Response(JSON.stringify({ data }));
    if (query.startsWith('mutation')) { input = variables.input; return reply({ createCommitOnBranch: { commit: { oid: 'def' } } }); }
    return reply({ repository: { ref: { target: { oid: 'abc' } }, file: { text: JSON.stringify(listing) } } });
  };
  try {
    await commitEdit({ token: 't', repo: 'o/r', edit: { id: '12345678-x', slug: 'cafe', changes: { tagline: 'New' } }, photo: new Uint8Array([1]) });
  } finally { globalThis.fetch = real; }
  assert.equal(input.expectedHeadOid, 'abc');
  assert.deepEqual(input.fileChanges.additions.map((a) => a.path), ['src/content/listings/cafe.json', 'public/images/listings/cafe-12345678.jpg']);
  assert.ok(!JSON.stringify(input.message).includes('@'));
});

const answers = { what: 'We bake bread every morning', special: 'New sourdough from January', photos: 2, mayUse: true, rights: true };
test('an announcement needs both permissions, a photo and an offer date that has not passed', () => {
  const now = new Date('2027-01-10');
  assert.equal(readAnnouncement(answers, now).ok, true);
  for (const x of [{ mayUse: false }, { rights: 'yes' }, { photos: 0 }, { photos: 6 }, { offerEnds: '2027-01-09' }, { link: 'javascript:1' }, { what: 'Hi' }]) assert.equal(readAnnouncement({ ...answers, ...x }, now).ok, false);
});

test('YEUK is not told who sent it, and is off without its settings', () => {
  const r = readAnnouncement({ ...answers, name: 'Sam', email: 'sam@cosy.co.uk' });
  const b = campaignBody({ slug: 'cafe', name: 'Cosy Café', paidUntil: '2027-12-01', answers: r.answers, siteName: 'SB Southport', siteUrl: 'https://s.com', town: 'Southport' });
  assert.ok(!JSON.stringify(b).includes('sam@'));
  assert.equal(b.subject.ref, 'listing:cafe:2027-12-01');
  assert.equal(yeuk({ YEUK_URL: 'https://y' }), null);
  assert.ok(ROLE.test('photo-5') && !ROLE.test('photo-6') && !ROLE.test('../x'));
});

test('YEUK calls carry the key and fail loudly', async () => {
  const y = yeuk({ YEUK_URL: 'https://y/', YEUK_KEY: 'k', YEUK_BRAND: 'sb' });
  let seen;
  await yeukCall(y, 'POST', 'campaigns', { a: 1 }, undefined, async (u, i) => { seen = [u, i.headers['x-intake-key']]; return new Response('{}'); });
  assert.deepEqual(seen, ['https://y/api/intake/sb/campaigns', 'k']);
  await assert.rejects(yeukCall(y, 'POST', 'campaigns', {}, undefined, async () => new Response('no', { status: 401 })), /401/);
});
