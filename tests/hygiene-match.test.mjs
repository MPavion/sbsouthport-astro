import test from 'node:test';
import assert from 'node:assert/strict';
import { normalisePostcode, nameScore, matchListing, indexEstablishments, ratingRecord, ratingLabel } from '../scripts/lib/hygiene-match.mjs';

const est = (id, name, pc, extra = {}) => ({ FHRSID: id, BusinessName: name, PostCode: pc, RatingValue: '5', RatingDate: '2025-04-28T00:00:00', BusinessType: 'Restaurant/Cafe/Canteen', geocode: { latitude: '53.645', longitude: '-3.005' }, ...extra });

test('normalises postcodes', () => {
  assert.equal(normalisePostcode('pr81aa'), 'PR8 1AA');
  assert.equal(normalisePostcode(' PR9  0QE '), 'PR9 0QE');
  assert.equal(normalisePostcode('PR8'), '');
});

test('scores business names', () => {
  assert.ok(nameScore('The Sir Henry Segrave JD Wetherspoon', 'Sir Henry Segrave') >= 0.9);
  assert.ok(nameScore('Mc Donalds', "McDonald's") >= 0.0); // apostrophes and spacing do not crash
  assert.ok(nameScore('Caffe Nero', 'Caffè Nero') >= 0.9);
  assert.ok(nameScore('Fish & Chips Ltd', 'Fish and Chips') >= 0.9);
  assert.ok(nameScore('Southport Fish Bar', 'Fish Bar', ['Southport']) >= 0.9);
  assert.ok(nameScore('Bar', 'Bar Med') < 0.8, 'one short common word is not enough');
  assert.ok(nameScore('Toni and Guy', 'Tony Rome Diner') < 0.8);
});

test('matches on postcode and name', () => {
  const idx = indexEstablishments([est(1, 'The Sandgrounder', 'PR8 1AA'), est(2, 'Pizza Palace', 'PR8 1AA')]);
  const m = matchListing({ name: 'The Sandgrounder Traditional Fish & Chips', postcode: 'pr8 1aa' }, idx);
  assert.equal(m.establishment.FHRSID, 1);
  assert.equal(m.how, 'postcode');
});

test('no match when the name differs', () => {
  const idx = indexEstablishments([est(1, 'Pizza Palace', 'PR8 1AA')]);
  assert.equal(matchListing({ name: 'Joe Bloggs Plumbing', postcode: 'PR8 1AA' }, idx), null);
});

test('reads the postcode from the address when the field is empty', () => {
  const idx = indexEstablishments([est(1, 'Pizza Palace', 'PR8 1AA')]);
  assert.equal(matchListing({ name: 'Pizza Palace', postcode: '', address: '1 Lord St, Southport PR8 1AA' }, idx).establishment.FHRSID, 1);
});

test('two different close names on one postcode are left for a person', () => {
  const idx = indexEstablishments([est(1, 'Costa Coffee Lord Street', 'PR8 1AA'), est(2, 'Costa Coffee Kiosk', 'PR8 1AA')]);
  const m = matchListing({ name: 'Costa Coffee', postcode: 'PR8 1AA' }, idx);
  assert.ok(m.ambiguous);
});

test('the same name registered twice on one site takes the latest inspection', () => {
  const idx = indexEstablishments([
    est(1, 'The Old Ship', 'PR8 1AA', { RatingDate: '2022-01-01T00:00:00' }),
    est(2, 'Old Ship', 'PR8 1AA', { RatingDate: '2025-01-01T00:00:00' }),
  ]);
  assert.equal(matchListing({ name: 'The Old Ship', postcode: 'PR8 1AA' }, idx).establishment.FHRSID, 2);
});

test('falls back to location only for a near-exact name', () => {
  const idx = indexEstablishments([est(1, 'Pizza Palace', 'PR9 9ZZ')]);
  const near = { postcode: 'PR8 1AA', lat: '53.6451', lng: '-3.0051' };
  assert.equal(matchListing({ ...near, name: 'Pizza Palace' }, idx).how, 'nearby');
  assert.equal(matchListing({ ...near, name: 'Palace Hair' }, idx), null);
  assert.equal(matchListing({ name: 'Pizza Palace', postcode: 'PR8 1AA', lat: '53.70', lng: '-3.0' }, idx), null, 'too far away');
});

test('stores the fields the page shows', () => {
  const r = ratingRecord(est(7, 'X', 'PR8 1AA', { NewRatingPending: true }));
  assert.deepEqual(r, { fhrsId: 7, name: 'X', rating: '5', ratingDate: '2025-04-28', businessType: 'Restaurant/Cafe/Canteen', newRatingPending: true, scheme: 'FHRS' });
  assert.equal(ratingLabel('5'), 'Very good');
  assert.equal(ratingLabel('AwaitingInspection'), 'Awaiting inspection');
});

test('an exact name beats a longer one on the same postcode', () => {
  const idx = indexEstablishments([est(1, 'Costa Coffee', 'PR8 1AA'), est(2, 'Costa Coffee Kiosk', 'PR8 1AA')]);
  assert.equal(matchListing({ name: 'Costa Coffee', postcode: 'PR8 1AA' }, idx).establishment.FHRSID, 1);
});

test('listings outside food categories need the exact FSA name', () => {
  const idx = indexEstablishments([est(1, 'Tesco', 'PR8 1AA')]);
  assert.equal(matchListing({ name: 'Tesco Bank ATM', postcode: 'PR8 1AA', categories: ['atm'] }, idx), null);
  assert.equal(matchListing({ name: 'Tesco Express', postcode: 'PR8 1AA', categories: ['supermarket'] }, idx).establishment.FHRSID, 1);
  assert.equal(matchListing({ name: 'Tesco', postcode: 'PR8 1AA', categories: ['petrol-station'] }, idx).establishment.FHRSID, 1);
});

test('withheld addresses match on an exact name in the same district', () => {
  const idx = indexEstablishments([est(1, "Jo's Cake Kitchen", 'PR8 ', { geocode: {} }), est(2, 'Cakes', 'PR8 ')]);
  assert.equal(matchListing({ name: 'Jos Cake Kitchen', postcode: 'PR8 4AB', categories: ['cake-shop'] }, idx).how, 'name');
  assert.equal(matchListing({ name: 'Jos Cake Kitchen', postcode: 'PR9 4AB', categories: ['cake-shop'] }, idx), null);
  assert.equal(matchListing({ name: 'Cakes', postcode: 'PR8 4AB', categories: ['cake-shop'] }, idx), null, 'one word is too vague');
});

test('plurals, short brand names and exact names a little further away', () => {
  assert.equal(nameScore('Wetherspoons', 'The Sir Henry Segrave JD Wetherspoon'), 0.95);
  const idx = indexEstablishments([est(1, 'KFC', 'PR8 1DT'), est(2, 'Starbucks', 'PR8 1SQ', { geocode: { latitude: '53.653332', longitude: '-3.0143675' } })]);
  assert.equal(matchListing({ name: 'KFC Ocean Plaza', postcode: 'PR8 1DT', categories: ['restaurants'] }, idx).establishment.FHRSID, 1);
  assert.equal(matchListing({ name: 'Starbucks', postcode: 'PR8 1RY', lat: '53.6529215', lng: '-3.0133975', categories: ['coffee-shops'] }, idx).establishment.FHRSID, 2);
  assert.equal(matchListing({ name: 'Starbucks Coffee Lounge', postcode: 'PR8 1RY', lat: '53.6529215', lng: '-3.0133975', categories: ['coffee-shops'] }, idx), null, 'not exact, too far');
});

test('apostrophes and run-together words still count as the same name', () => {
  assert.equal(nameScore('Swimscool', "Swim's Cool"), 1);
});
