import test from 'node:test';
import assert from 'node:assert/strict';
import { compactDay, compactHours, isOpenAt, areaFor, unsureDays } from '../src/lib/listing-filters.mjs';

test('reads the opening-hours formats in the data', () => {
  assert.equal(compactDay('09:30 AM - 08:30 PM'), '570-1230');
  assert.equal(compactDay('24 hours open'), '0-1440');
  assert.equal(compactDay('06:00 PM - 02:00 AM'), '1080-120');
  assert.equal(compactDay('12:00 PM - 12:00 AM'), '720-0');
  assert.equal(compactDay('Closed'), '');
  assert.equal(compactDay(null), '');
  assert.equal(compactHours({}), '');
  assert.equal(compactHours({ Monday: '09:00 AM - 05:00 PM' }), '540-1020||||||');
});

test('works out open now, including past midnight', () => {
  const pub = compactHours({ Friday: '06:00 PM - 02:00 AM' });
  assert.equal(isOpenAt(pub, 4, 19 * 60), true); // Friday 7pm
  assert.equal(isOpenAt(pub, 5, 60), true); // Saturday 1am
  assert.equal(isOpenAt(pub, 5, 3 * 60), false); // Saturday 3am
  assert.equal(isOpenAt(pub, 4, 17 * 60), false);
  const shop = compactHours({ Monday: '09:00 AM - 05:00 PM' });
  assert.equal(isOpenAt(shop, 0, 17 * 60), false);
  assert.equal(isOpenAt(shop, 0, 9 * 60), true);
  assert.equal(isOpenAt(compactHours({ Sunday: '24 hours open' }), 6, 0), true);
  assert.equal(isOpenAt(compactHours({ Sunday: '24 hours open' }), 0, 0), false);
  assert.equal(isOpenAt('', 0, 600), false);
});

test('places a listing in an area', () => {
  const areas = [
    { name: 'Birkdale', lat: 53.631, lng: -3.0132 },
    { name: 'Ainsdale', lat: 53.6027, lng: -3.0368 },
  ];
  assert.equal(areaFor({ address: '1 Liverpool Rd, Birkdale, Southport PR8 4AA' }, areas), 'Birkdale');
  assert.equal(areaFor({ address: '2 Station Rd, Southport', lat: '53.603', lng: '-3.036' }, areas), 'Ainsdale');
  assert.equal(areaFor({ address: 'Far away', lat: '53.9', lng: '-2.5' }, areas), '');
  assert.equal(areaFor({ postcode: 'pr9 0aa' }, []), 'PR9');
});

test('a lone "24 hours open" day next to normal hours is treated as unknown', () => {
  const shop = { Monday: '09:00 AM - 05:00 PM', Saturday: '09:00 AM - 01:00 PM', Sunday: '24 hours open' };
  assert.deepEqual(unsureDays(shop), ['Sunday']);
  assert.equal(compactHours(shop), '540-1020|||||540-780|');
  assert.equal(isOpenAt(compactHours(shop), 6, 600), false);
  const allWeek = Object.fromEntries(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d) => [d, '24 hours open']));
  assert.deepEqual(unsureDays(allWeek), []);
  assert.equal(isOpenAt(compactHours(allWeek), 6, 600), true);
});

test('openStatus gives a short card line', async () => {
  const { openStatus, compactHours } = await import('../src/lib/listing-filters.mjs');
  const week = { Monday: '9 AM–5:30 PM', Tuesday: '9 AM–5:30 PM', Wednesday: '9 AM–5:30 PM', Thursday: '9 AM–5:30 PM', Friday: '9 AM–5:30 PM', Saturday: 'Closed', Sunday: 'Closed' };
  const c = compactHours(week);
  assert.equal(openStatus(c, 0, 600), 'Open until 5:30pm');
  assert.equal(openStatus(c, 0, 480), 'Closed, opens 9am');
  assert.equal(openStatus(c, 0, 1100), 'Closed, opens tomorrow 9am');
  assert.equal(openStatus(c, 4, 1100), 'Closed now');
  assert.equal(openStatus('', 0, 600), '');
  const late = compactHours({ Monday: '6 PM–2 AM' });
  assert.equal(openStatus(late, 1, 60), 'Open until 2am');
});

test('12 AM to 12 AM filler is never trusted', () => {
  const h = { Monday: '12:00 AM - 12:00 AM', Tuesday: '12:00 AM - 12:00 AM' };
  assert.deepEqual(unsureDays(h), ['Monday', 'Tuesday']);
  assert.equal(compactHours(h), '');
});
