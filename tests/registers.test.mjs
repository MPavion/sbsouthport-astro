import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sameBusiness, normalisePostcode, indexByPostcode, matchByPostcode, parseCsv, ofstedRecords, localOfstedSettings,
  ofstedEntry, ofstedCategory, latestOfstedCsv, cqcEntry, cqcCategory, wasteItem, matchWaste, charityEntry, setRegister,
  wantsFca, wantsWaste, wantsCharity,
} from '../scripts/lib/registers.mjs';

const isLocal = (pc) => /^(PR8|PR9) \d[A-Z]{2}$/.test(normalisePostcode(pc));
const today = '2026-12-12';

test('postcodes are normalised', () => {
  assert.equal(normalisePostcode('pr89xp'), 'PR8 9XP');
  assert.equal(normalisePostcode(' PR9  9XP '), 'PR9 9XP');
  assert.equal(normalisePostcode('PR8'), '');
});

test('names match carefully', () => {
  assert.ok(sameBusiness('Cherubs Day Nursery Ltd', 'CHERUBS DAY NURSERY LIMITED'));
  assert.ok(!sameBusiness('Cherubs', 'Cherubs Day Nursery'));
  assert.ok(sameBusiness('Natterjacks Day Nursery', 'Natterjacks Day Nursery at St Johns', { samePostcode: true }));
  assert.ok(!sameBusiness('Spar', 'Sparkles Nursery', { samePostcode: true }), 'short names never match by containment');
});

test('register entries are matched to listings at the same postcode', () => {
  const listings = [
    { slug: 'cherubs', d: { name: 'Cherubs Day Nursery', postcode: 'PR8 6DX' } },
    { slug: 'other', d: { name: 'Cherubs Day Nursery', postcode: 'PR9 1AA' } },
  ];
  const idx = indexByPostcode(listings);
  const [a, b] = matchByPostcode([{ n: 'CHERUBS DAY NURSERY', pc: 'pr86dx' }, { n: 'Nobody', pc: 'PR8 6DX' }], idx, (e) => e.n, (e) => e.pc);
  assert.equal(a.listing.slug, 'cherubs');
  assert.equal(b.listing, null);
});

const OFSTED = [
  'Latest inspections of all registered providers as at 31 December 2025,,,',
  'This worksheet contains one table.,,,',
  'Provider URN,Provider Type,Provider Subtype,Provider Status,Registered Person Name,Provider Name,Provider Address Line 1,Provider Address Line 2,Provider Address Line 3,Provider Town,Provider Postcode,Most Recent Full: Inspection Date,Most Recent Full: Overall Effectiveness',
  'EY1,Childcare on non-domestic premises,Full day care,Active,"Smith, Jo",Cherubs Day Nursery,35a Poplar Street,,,Southport,PR8 6DX,09/03/2020,2',
  'EY2,Childminder,,Active,,REDACTED,REDACTED,,,REDACTED,REDACTED,01/01/2024,1',
  'EY3,Childcare on domestic premises,Full day care,Active,A Person,Home Nursery,1 House Road,,,Southport,PR8 1AA,01/01/2024,1',
  'EY4,Childcare on non-domestic premises,Out of school day care,Active,X Ltd,Kids Club,School Lane,,,Southport,PR9 0AA,,',
  'EY5,Childcare on non-domestic premises,Full day care,Active,Y Ltd,Far Away Nursery,1 Road,,,Leeds,LS1 1AA,01/01/2024,1',
  'EY6,Childcare on non-domestic premises,Full day care,Resigned,Z Ltd,Closed Nursery,1 Road,,,Southport,PR8 2BB,01/01/2024,1',
].join('\r\n');

test('Ofsted file: nurseries and clubs in town only, no childminders or homes, no personal names', () => {
  const s = localOfstedSettings(ofstedRecords(OFSTED), isLocal);
  assert.deepEqual(s.map((x) => x.urn), ['EY1', 'EY4']);
  assert.equal(s[0].grade, 'Good');
  assert.equal(s[0].inspected, '2020-03-09');
  assert.equal(s[1].grade, null);
  assert.ok(!JSON.stringify(s).includes('Smith'));
  const e = ofstedEntry(s[0], today);
  assert.equal(e.url, 'https://reports.ofsted.gov.uk/provider/16/EY1');
  assert.equal(ofstedCategory('Out-of-school day care'), 'after-school-program');
  assert.equal(ofstedCategory('Sessional day care'), 'preschool');
  assert.equal(ofstedCategory('Full day care'), 'day-care-centre');
});

test('CSV parser handles quotes and commas', () => {
  assert.deepEqual(parseCsv('a,"b, c","d ""e"""\n1,2,3'), [['a', 'b, c', 'd "e"'], ['1', '2', '3']]);
});

test('picks the newest Ofsted data file', () => {
  const att = latestOfstedCsv({ details: { attachments: [
    { title: 'Management information - most recent inspections data as at 31 December 2024', url: 'a.csv', content_type: 'text/csv' },
    { title: 'Management information - most recent inspections data as at 30 June 2025', url: 'b.csv', content_type: 'text/csv' },
    { title: 'Management information - as at 31 August 2025', url: 'c.ods', content_type: 'application/vnd.oasis.opendocument.spreadsheet' },
    { title: 'Management information - all inspections 1 April 2025 to 30 June 2025', url: 'd.csv', content_type: 'text/csv' },
  ] } });
  assert.equal(att.url, 'b.csv');
});

test('CQC entries keep only real ratings', () => {
  const e = cqcEntry({ locationId: '1-123', name: 'Sea View Care Home', currentRatings: { overall: { rating: 'Good', reportDate: '2025-04-01' } } }, today);
  assert.deepEqual([e.rating, e.ratingDate, e.url], ['Good', '2025-04-01', 'https://www.cqc.org.uk/location/1-123']);
  assert.equal(cqcEntry({ locationId: '1-9', name: 'New', currentRatings: { overall: { rating: 'No published rating' } } }, today).rating, null);
  assert.equal(cqcCategory({ careHome: 'Y' }), 'nursing-home');
  assert.equal(cqcCategory({ careHome: 'N', gacServiceTypes: [{ name: 'Dentist' }] }), 'dental-clinic');
  assert.equal(cqcCategory({ careHome: 'N', gacServiceTypes: [{ name: 'Homecare agencies' }] }), 'home-health-care-service');
});

test('waste carriers match on company number or on name at a local postcode, and expired ones are ignored', () => {
  const items = [
    { registrationNumber: 'CBDU1', holder: { name: 'JOE BLOGGS SKIPS LTD', companyNumber: '01234567' }, site: { siteAddress: { postcode: 'L1 1AA' } }, tier: { label: 'Upper' }, expiryDate: '2028-01-01' },
    { registrationNumber: 'CBDL2', holder: { name: 'Southport Gardens' }, site: { siteAddress: { postcode: 'PR8 2AA' } }, tier: { label: 'Lower' } },
    { registrationNumber: 'CBDU3', holder: { name: 'Old Firm Ltd' }, site: { siteAddress: { postcode: 'PR8 3AA' } }, expiryDate: '2020-01-01' },
  ].map(wasteItem);
  assert.equal(matchWaste({ name: 'Joe Bloggs Skip Hire', companyNumber: '01234567', postcode: 'PR9 1AA' }, items, isLocal, today).ref, 'CBDU1');
  const g = matchWaste({ name: 'Southport Gardens', postcode: 'PR9 9ZZ' }, items, isLocal, today);
  assert.equal(g.ref, 'CBDL2');
  assert.equal(g.tier, 'Lower');
  assert.equal(matchWaste({ name: 'Old Firm Ltd', postcode: 'PR8 3AA' }, items, isLocal, today), null);
  assert.equal(matchWaste({ name: 'Somebody Else', postcode: 'PR8 2AA' }, items, isLocal, today), null);
});

test('charity entries never keep trustees or the contact address', () => {
  const e = charityEntry({ reg_charity_number: 1234567, charity_name: 'Southport Sea Cadets', address_line_one: '1 Home Street', address_post_code: 'PR8 1AA', web: 'https://seacadets.example', charity_activities: 'Youth training.' }, today);
  assert.equal(e.ref, '1234567');
  assert.equal(e.about, 'Youth training.');
  assert.ok(!JSON.stringify(e).includes('Home Street'));
  assert.match(e.url, /charity-details\/1234567$/);
});

test('which listings are looked up', () => {
  assert.ok(wantsFca({ categories: ['mortgage-broker'] }));
  assert.ok(!wantsFca({ categories: ['restaurants'] }));
  assert.ok(wantsWaste({ categories: ['builder', null] }));
  assert.ok(wantsCharity({ categories: [], organisationType: 'charity' }));
});

test('setRegister replaces or removes one register', () => {
  let l = setRegister([], 'cqc', { register: 'cqc', ref: 'a' });
  l = setRegister(l, 'charity', { register: 'charity', ref: 'b' });
  l = setRegister(l, 'cqc', { register: 'cqc', ref: 'c' });
  assert.deepEqual(l.map((x) => x.ref), ['b', 'c']);
  assert.deepEqual(setRegister(l, 'cqc', null).map((x) => x.ref), ['b']);
});

test('prefers the closest name when several listings share a postcode', () => {
  const idx = indexByPostcode([
    { slug: 'ainsdale', d: { name: 'Ainsdale', postcode: 'PR8 2RF' } },
    { slug: 'kids-planet', d: { name: 'Kids Planet', postcode: 'PR8 2RF' } },
  ]);
  const [m] = matchByPostcode([{ n: 'Kids Planet Ainsdale', pc: 'PR8 2RF' }], idx, (e) => e.n, (e) => e.pc);
  assert.equal(m.listing.slug, 'kids-planet');
});
