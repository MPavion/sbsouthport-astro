import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { suitable, pickStops, schedule, endOf, lunchAfter, foodNear, swapFor, openOn, clock, lasts, routeUrl, travel } from '../src/lib/dayPlan.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../src/${p}`, import.meta.url)));
const guide = read('data/visitor-guide.json');
const { start, walkMiles, stops: raw } = guide.planner;
const tags = new Map(guide.places.map((p) => [p.listing, p.tags ?? []]));
const stops = raw.map((s) => {
  const l = read(`content/listings/${s.listing}.json`);
  return { ...s, id: s.listing, lat: Number(l.lat), lng: Number(l.lng), tags: tags.get(s.listing) ?? s.tags };
});
const food = [{ id: 'a', lat: start.lat, lng: start.lng, shut: [0] }, { id: 'b', lat: start.lat + 0.001, lng: start.lng, shut: [] }];
const SAT_JAN = '2027-01-09', SUN_JAN = '2027-01-10', SAT_JUL = '2027-07-10';

test('every planner stop has a place on the map, a length and tags', () => {
  for (const s of stops) assert.ok(s.lat && s.lng && s.minutes > 0 && s.tags.length, s.id);
});

test('seasonal places and closing days are respected', () => {
  const by = (id) => stops.find((s) => s.id === id);
  assert.equal(openOn(by('southport-model-railway-village'), SAT_JAN), false);
  assert.equal(openOn(by('southport-model-railway-village'), SAT_JUL), true);
  assert.equal(openOn(by('the-atkinson'), SUN_JAN), false);
  assert.equal(openOn(by('the-atkinson'), SAT_JAN), true);
});

test('the common choices always give a plan that fits the day, all year', () => {
  for (const date of [SAT_JAN, SUN_JAN, SAT_JUL]) for (const who of ['any', 'family', 'grown-ups'])
    for (const weather of ['dry', 'wet']) for (const by of ['foot', 'car']) for (const length of ['half', 'full'])
      for (const seed of [1, 2, 3]) {
        const want = { date, who, weather, by, length, seed };
        const options = suitable(stops, want, start, walkMiles);
        const plan = pickStops(options, want, start);
        const label = JSON.stringify(want);
        assert.ok(plan.length >= 1, label);
        if (options.length > 2) assert.ok(plan.length >= 2, label);
        assert.equal(new Set(plan.map((p) => p.id)).size, plan.length, label);
        const rows = schedule(plan, foodNear(food, lunchAfter(plan, by, start), date)[0], by, start);
        assert.equal(rows.filter((r) => r.kind === 'lunch').length, 1, label);
        assert.ok(endOf(rows) <= 18 * 60, `${label} ends ${clock(endOf(rows))}`);
      }
});

test('soft play is only for families', () => {
  const ids = (who) => suitable(stops, { who, weather: 'wet', by: 'car' }, start, walkMiles).map((s) => s.id);
  assert.ok(!ids('any').includes('playtown-southport') && ids('family').includes('playtown-southport'));
});

test('same seed gives the same plan, other seeds vary', () => {
  const want = { date: SAT_JUL, who: 'any', weather: 'dry', by: 'foot', length: 'full' };
  const ids = (seed) => pickStops(suitable(stops, want, start, walkMiles), { ...want, seed }, start).map((s) => s.id).join();
  assert.equal(ids(5), ids(5));
  assert.ok(new Set([1, 2, 3, 4, 5, 6].map(ids)).size > 2);
});

test('swap gives something new; food closed that day is left out', () => {
  const plan = stops.slice(0, 3);
  const s = swapFor(stops, plan, plan[0]);
  assert.ok(s && !plan.includes(s));
  assert.notEqual(swapFor(stops, plan, plan[0], [s.id]).id, s.id);
  assert.equal(foodNear(food, start, SUN_JAN)[0].id, 'b');
  assert.equal(foodNear(food, start, SAT_JAN)[0].id, 'a');
});

test('words and links', () => {
  assert.equal(clock(630), '10.30am');
  assert.equal(clock(780), '1pm');
  assert.equal(lasts(75), 'about 1 hour 15 minutes');
  assert.equal(travel(start, stops.find((s) => s.id === 'botanic-gardens'), 'car').by, 'car');
  const u = new URL(routeUrl(schedule(stops.slice(0, 3), food[0], 'foot', start), 'foot', start));
  assert.equal(u.searchParams.get('travelmode'), 'walking');
  assert.equal(u.searchParams.get('waypoints').split('|').length, 3);
});

test('places nearby have a link, a drive time and only known tags', () => {
  const n = read('data/days-out-nearby.json');
  const known = new Set(n.tags.map((t) => t.id));
  const kinds = new Set(n.categories.map((c) => c.id));
  for (const p of [...n.places, ...n.more]) {
    assert.match(p.link, /^https?:\/\//, p.name);
    assert.ok(p.drive > 0 && p.drive <= Math.max(...n.distances), p.name);
    assert.ok(kinds.has(p.category), p.name);
    for (const t of p.tags) assert.ok(known.has(t), `${p.name}: ${t}`);
  }
  for (const p of n.more) assert.match(p.osm, /^(node|way|relation)\/\d+$/, p.name);
  for (const p of read('data/visitor-guide.json').places) assert.ok(kinds.has(p.category), p.listing);
});
