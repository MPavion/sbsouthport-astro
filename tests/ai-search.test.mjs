import test from 'node:test';
import assert from 'node:assert/strict';
import { normaliseQuery, parseAnswer, buildMessages, aiSettings } from '../src/lib/aiSearch.mjs';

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

test('parseAnswer keeps only known categories, in order, no repeats', () => {
  const got = parseAnswer('1. Television repair service\n- electrician\nAerial fitters\nElectrician', cats);
  assert.deepEqual(got.map((c) => c.id), ['television-repair-service', 'electrician']);
  assert.deepEqual(parseAnswer('NONE', cats), []);
  assert.equal(parseAnswer('Electrician, Handyman services, Television repair service', cats, 2).length, 2);
});

test('buildMessages lists categories and the search', () => {
  const m = buildMessages('aerial fitter', cats.map((c) => c.name), 'Southport');
  assert.match(m[0].content, /Southport/);
  assert.match(m[1].content, /Handyman services[\s\S]*Search: aerial fitter/);
});

test('aiSettings merges site config over defaults', () => {
  const s = aiSettings({ aiSearch: { dailyLimit: 10 } });
  assert.equal(s.dailyLimit, 10);
  assert.equal(s.minResults, 3);
  assert.equal(aiSettings({}).enabled, true);
});
