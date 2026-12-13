import test from 'node:test';
import assert from 'node:assert/strict';
import { normaliseQuery, parseTrades, matchCategories, buildMessages, aiSettings } from '../src/lib/aiSearch.mjs';

const cats = [
  { id: 'electrician', name: 'Electrician', count: 20 },
  { id: 'television-repair-service', name: 'Television repair service', count: 3 },
  { id: 'handyman-services', name: 'Handyman services', count: 5 },
];

test('normaliseQuery tidies and refuses personal-looking input', () => {
  assert.equal(normaliseQuery('  Aerial   Fitter!! '), 'aerial fitter');
  assert.equal(normaliseQuery('ab'), '');
  assert.equal(normaliseQuery('john@example.com'), '');
  assert.equal(normaliseQuery('call 07700 900123'), '');
  assert.equal(normaliseQuery('x'.repeat(61)), '');
});

test('parseTrades cleans the model lines', () => {
  assert.deepEqual(parseTrades('1. TV aerial installer\n- "Electrician"\n\nSatellite installer'), ['TV aerial installer', 'Electrician', 'Satellite installer']);
  assert.deepEqual(parseTrades('NONE'), []);
});

test('matchCategories: exact names first, then closest embedding above the threshold', () => {
  const catVecs = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const trades = ['TV aerial installer', 'Electrician', 'Dog walker'];
  const tradeVecs = [[0.1, 0.99, 0], [1, 0, 0], [0.5, 0.5, 0.5]];
  const got = matchCategories(trades, tradeVecs, cats, catVecs, { minSimilarity: 0.8, maxSuggestions: 6 });
  assert.deepEqual(got.map((c) => c.id), ['television-repair-service', 'electrician']);
});

test('buildMessages sends only the search, not a category list', () => {
  const m = buildMessages('aerial fitter', 'Southport');
  assert.match(m[0].content, /Southport/);
  assert.equal(m[1].content, 'aerial fitter');
});

test('aiSettings merges site config over defaults', () => {
  const s = aiSettings({ aiSearch: { dailyLimit: 10 } });
  assert.equal(s.dailyLimit, 10);
  assert.equal(s.minResults, 3);
  assert.equal(aiSettings({}).enabled, true);
});
