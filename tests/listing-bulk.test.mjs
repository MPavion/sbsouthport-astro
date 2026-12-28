import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChange, changeError, changeListings, headline } from '../src/lib/listingBulk.mjs';
import { adminRow } from '../src/lib/adminRow.mjs';

const make = (more) => JSON.stringify({ name: 'Café Ü', status: 'live', categories: ['cafes'], ...more }, null, 2) + '\n';
const file = (status) => make({ status });
const cats = new Set(['cafes', 'bars']);

test('applyChange keeps the Keystatic layout and only changes what was asked', () => {
  assert.equal(applyChange(file('hidden'), { field: 'status', value: 'live' }).text, file('live'));
  assert.deepEqual(applyChange(file('live'), { field: 'status', value: 'live' }), {});
});

test('a business that asked to be listed is dated the first time it goes live', () => {
  const live = (more) => JSON.parse(applyChange(make({ status: 'hidden', ...more }), { field: 'status', value: 'live' }, '2027-01-05').text).addedAt;
  assert.equal(live({ source: 'owner' }), '2027-01-05');
  assert.equal(live({ source: 'owner', addedAt: '2026-12-28' }), '2026-12-28');
  assert.equal(live({ source: 'companies-house' }), undefined);
});

test('categories: add keeps the first one first, replace leaves one, nothing is added twice', () => {
  const c = (op, value, from = {}) => { const { text } = applyChange(make(from), { field: 'categories', op, value }); return text && JSON.parse(text).categories; };
  assert.deepEqual(c('add', 'bars'), ['cafes', 'bars']);
  assert.equal(c('add', 'cafes'), undefined);
  assert.deepEqual(c('remove', 'cafes', { categories: ['cafes', 'bars'] }), ['bars']);
  assert.deepEqual(c('replace', 'bars', { categories: ['cafes', 'bars'] }), ['bars']);
  assert.deepEqual(c('add', 'bars', { categories: [] }), ['bars']);
});

test('a listing never loses its only category', () => {
  assert.deepEqual(applyChange(make(), { field: 'categories', op: 'remove', value: 'cafes' }), { skipped: true });
  assert.deepEqual(applyChange(make(), { field: 'categories', op: 'remove', value: 'bars' }), {});
  assert.deepEqual(applyChange(make({ categories: [] }), { field: 'categories', op: 'remove', value: 'bars' }), {});
});

test('yes/no and dates: a missing value counts as no or empty, and an emptied date leaves the file', () => {
  assert.deepEqual(applyChange(make(), { field: 'featured', value: false }), {});
  assert.equal(applyChange(make(), { field: 'featured', value: true }).text, make({ featured: true }));
  assert.deepEqual(applyChange(make(), { field: 'paidUntil', value: '' }), {});
  assert.equal(applyChange(make({ paidUntil: '2027-01-31' }), { field: 'paidUntil', value: '' }).text, make());
});

test('changeError lets through only known fields with sensible values', () => {
  const ok = [{ field: 'status', value: 'closed' }, { field: 'featured', value: true }, { field: 'paidUntil', value: '' }, { field: 'paidUntil', value: '2027-02-28' },
    { field: 'categories', op: 'add', value: 'bars' }, { field: 'categories', op: 'remove', value: 'merged-one' }];
  const bad = [undefined, {}, { field: 'status', value: 'deleted' }, { field: 'claimed', value: true }, { field: 'constructor', value: true }, { field: 'featured', value: 'yes' },
    { field: 'paidUntil', value: '2027-02-31' }, { field: 'lastChecked', value: '' }, { field: 'categories', op: 'add', value: 'merged-one' }, { field: 'categories', value: 'bars' }];
  for (const c of ok) assert.equal(changeError(c, cats), '', JSON.stringify(c));
  for (const c of bad) assert.notEqual(changeError(c, cats), '', JSON.stringify(c));
});

test('commit headlines say what changed', () => {
  assert.equal(headline({ field: 'categories', op: 'add', value: 'bars' }, 2), 'Add category bars to 2 listings (admin table)');
  assert.equal(headline({ field: 'paidUntil', value: '' }, 1), 'Set "Paid listing until" to empty on 1 listing (admin table)');
});

test('adminRow leaves empty values out', () => {
  assert.deepEqual(adminRow('a', JSON.parse(make({ featured: true, email: '' }))), { s: 'a', n: 'Café Ü', st: 'live', c: ['cafes'], f: 1 });
});

test('changeListings reads the branch, the files, and writes one commit', async () => {
  const calls = [];
  const files = { a: file('hidden'), b: file('live') };
  globalThis.fetch = async (url, init) => {
    const { query, variables } = JSON.parse(init.body);
    calls.push(query);
    const reply = (data) => new Response(JSON.stringify({ data }), { status: 200 });
    if (query.includes('ref(qualifiedName')) return reply({ repository: { ref: { target: { oid: 'abc' } } } });
    if (query.startsWith('mutation')) {
      const { input } = variables;
      assert.equal(input.expectedHeadOid, 'abc');
      assert.equal(input.fileChanges.additions.length, 1);
      assert.equal(input.fileChanges.additions[0].path, 'src/content/listings/a.json');
      const text = new TextDecoder().decode(Uint8Array.from(atob(input.fileChanges.additions[0].contents), (c) => c.charCodeAt(0)));
      assert.equal(text, file('live'));
      assert.match(input.message.headline, /Set 1 listing to Live/);
      return reply({ createCommitOnBranch: { commit: { oid: 'def', url: 'u' } } });
    }
    assert.match(query, /"abc:src\/content\/listings\/a.json"/);
    return reply({ repository: { f0: { text: files.a }, f1: { text: files.b }, f2: null } });
  };
  const out = await changeListings({ token: 't', repo: 'o/r', slugs: ['a', 'b', 'gone'], change: { field: 'status', value: 'live' } });
  assert.deepEqual(out.changed, ['a']);
  assert.deepEqual(out.unchanged, ['b']);
  assert.deepEqual(out.missing, ['gone']);
  assert.deepEqual(out.skipped, []);
  assert.equal(out.data.a.status, 'live');
  assert.equal(out.commit.oid, 'def');
  assert.equal(calls.length, 3);
});
