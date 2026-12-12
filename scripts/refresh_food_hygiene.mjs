// Weekly refresh of Food Standards Agency (FSA) food hygiene ratings for listings.
//
// Data: FHRS API v2 (https://api.ratings.food.gov.uk), free under the Open Government Licence v3.0.
// The FSA terms say the current rating must be shown, or the date the data was updated, so this
// runs every week and the listing page shows "FSA data checked <date>". Listing pages hide the
// rating if the data file is more than 45 days old (see src/lib/hygiene.ts).
//
// Which local authorities to read comes from site.config.json "foodHygiene.localAuthorities"
// (ids from https://api.ratings.food.gov.uk/Authorities/basic). Only establishments in the
// site's postcodeDistricts are kept.
//
// Corrections: src/data/food-hygiene-overrides.json maps a listing slug to an FHRS id
// (force that match) or to null (never show a rating for that listing).
//
// Output: src/data/food-hygiene.json, plus food-hygiene-review.md for a person to check.
//
// With ADD_NEW_LISTINGS=1 it also writes FSA-registered restaurants, cafés, takeaways, pubs and
// hotels that match no listing (live, hidden or closed) as new *hidden* listings, for a person
// to check and set live. The workflow puts those in a pull request.
import fs from 'node:fs';
import path from 'node:path';
import { site } from './lib/site.mjs';
import { indexEstablishments, matchListing, postcodeDistrict, normalisePostcode, ratingRecord, ratingLabel } from './lib/hygiene-match.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const LISTINGS = path.join(ROOT, 'src/content/listings');
const OUT = path.join(ROOT, 'src/data/food-hygiene.json');
const OVERRIDES = path.join(ROOT, 'src/data/food-hygiene-overrides.json');
const REVIEW = path.join(ROOT, 'food-hygiene-review.md');
const API = 'https://api.ratings.food.gov.uk';

const cfg = site.foodHygiene ?? {};
const authorities = cfg.localAuthorities ?? [];
if (!authorities.length) {
  console.log('No foodHygiene.localAuthorities in site.config.json, nothing to do.');
  process.exit(0);
}
// The town name is filler in a business name ("Southport Fish Bar" vs "Fish Bar").
const extraFiller = [site.town, ...(cfg.extraNameFiller ?? [])];
const districts = new Set(site.postcodeDistricts.map((d) => d.toUpperCase()));

async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'x-api-version': '2', accept: 'application/json', 'user-agent': `${site.siteName} directory (${site.siteUrl})` },
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (err) {
      if (attempt >= 4) throw err;
      console.log(`  retry ${attempt}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 5000 * attempt));
    }
  }
}

async function establishmentsFor(la) {
  const id = typeof la === 'object' ? la.id : la;
  const all = [];
  let extractDate = null;
  for (let page = 1; ; page++) {
    const j = await getJson(`${API}/Establishments?localAuthorityId=${id}&pageNumber=${page}&pageSize=5000`);
    all.push(...j.establishments);
    extractDate = j.meta?.extractDate ?? extractDate;
    if (page >= (j.meta?.totalPages ?? 1)) break;
  }
  console.log(`Authority ${id}${la.name ? ` (${la.name})` : ''}: ${all.length} establishments`);
  return { all, extractDate };
}

const establishments = [];
let extractDate = null;
for (const la of authorities) {
  const r = await establishmentsFor(la);
  establishments.push(...r.all.filter((e) => districts.has(postcodeDistrict(e.PostCode))));
  extractDate = r.extractDate ?? extractDate;
}
console.log(`${establishments.length} establishments in ${site.postcodeDistricts.join('/')}`);
if (establishments.length < 50) throw new Error('Too few establishments returned, refusing to overwrite the ratings file.');
const byId = new Map(establishments.map((e) => [e.FHRSID, e]));
const index = indexEstablishments(establishments);

const overrides = fs.existsSync(OVERRIDES) ? JSON.parse(fs.readFileSync(OVERRIDES, 'utf8')) : {};
const previous = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).ratings ?? {} : {};

const ratings = {};
const ambiguous = [];
const nearby = [];
const forced = [];
let checked = 0;
const allListings = fs.readdirSync(LISTINGS).filter((f) => f.endsWith('.json')).sort()
  .map((file) => ({ slug: file.replace(/\.json$/, ''), l: JSON.parse(fs.readFileSync(path.join(LISTINGS, file), 'utf8')) }));
for (const { slug, l } of allListings) {
  if (l.status !== 'live') continue;
  checked++;
  if (slug in overrides || l.fhrsId) {
    const id = slug in overrides ? overrides[slug] : l.fhrsId;
    if (id === null) continue;
    const e = byId.get(Number(id));
    if (e) ratings[slug] = { ...ratingRecord(e), how: 'manual' };
    else forced.push(`- ${l.name} (\`${slug}\`): FHRS id ${id} in the overrides file is no longer listed by the FSA`);
    continue;
  }
  const m = matchListing(l, index, extraFiller);
  if (!m) continue;
  if (m.ambiguous) {
    ambiguous.push({ l, slug, cands: m.ambiguous });
    continue;
  }
  ratings[slug] = { ...ratingRecord(m.establishment), how: m.how };
  if (m.how !== 'postcode') nearby.push({ l, slug, e: m.establishment });
}

const prevIds = new Set(Object.keys(previous));
const added = Object.keys(ratings).filter((s) => !prevIds.has(s));
const removed = [...prevIds].filter((s) => !(s in ratings));
const changed = Object.keys(ratings).filter((s) => previous[s] && (previous[s].rating !== ratings[s].rating || previous[s].ratingDate !== ratings[s].ratingDate));

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const out = {
  source: 'Food Standards Agency, Food Hygiene Rating Scheme API v2. Contains public sector information licensed under the Open Government Licence v3.0.',
  fetched: new Date().toISOString().slice(0, 10),
  fsaExtractDate: extractDate ? String(extractDate).slice(0, 10) : null,
  localAuthorities: authorities,
  ratings: Object.fromEntries(Object.entries(ratings).sort(([a], [b]) => a.localeCompare(b))),
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');

// FSA food businesses that no listing of any status matches: candidates for new listings.
const NEW_TYPES = { 'Restaurant/Cafe/Canteen': 'restaurants', 'Takeaway/sandwich shop': 'restaurants', 'Pub/bar/nightclub': 'bars', 'Hotel/bed & breakfast/guest house': 'hotels' };
const knownIds = new Set(Object.values(ratings).map((r) => r.fhrsId));
for (const { l } of allListings) if (l.fhrsId) knownIds.add(Number(l.fhrsId));
for (const id of Object.values(overrides)) if (id) knownIds.add(Number(id));
for (const { l } of allListings) {
  if (l.status === 'live') continue; // live ones were matched above
  const m = matchListing({ ...l, categories: undefined }, index, extraFiller);
  if (m?.establishment) knownIds.add(m.establishment.FHRSID);
  for (const e of m?.ambiguous ?? []) knownIds.add(e.FHRSID);
}
for (const { cands } of ambiguous) for (const e of cands) knownIds.add(e.FHRSID);
const unmatched = establishments.filter((e) => !knownIds.has(e.FHRSID) && NEW_TYPES[e.BusinessType] && normalisePostcode(e.PostCode))
  .sort((a, b) => a.BusinessName.localeCompare(b.BusinessName));
const today = new Date().toISOString().slice(0, 10);
const slugify = (x) => x.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const newListings = [];
if (process.env.ADD_NEW_LISTINGS === '1') {
  for (const e of unmatched) {
    const base = slugify(e.BusinessName) || `fsa-${e.FHRSID}`;
    let slug = base;
    for (let n = 2; fs.existsSync(path.join(LISTINGS, slug + '.json')); n++) slug = `${base}-${n}`;
    const rec = {
      name: e.BusinessName.replace(/\s+/g, ' ').trim(), status: 'hidden', tagline: '', description: '', categories: [NEW_TYPES[e.BusinessType]],
      address: [e.AddressLine1, e.AddressLine2, e.AddressLine3, e.AddressLine4].filter(Boolean).join(', '), postcode: normalisePostcode(e.PostCode),
      lat: e.geocode?.latitude ?? '', lng: e.geocode?.longitude ?? '', phone: '', email: '', website: '',
      facebook: '', instagram: '', twitter: '', linkedin: '', youtube: '',
      hours: { Monday: '', Tuesday: '', Wednesday: '', Thursday: '', Friday: '', Saturday: '', Sunday: '' },
      image: null, companyNumber: '', claimed: false, featured: false,
      source: 'food-standards-agency', lastChecked: today, fhrsId: e.FHRSID, fsaBusinessType: e.BusinessType,
    };
    fs.writeFileSync(path.join(LISTINGS, slug + '.json'), JSON.stringify(rec, null, 2) + '\n');
    newListings.push({ slug, e });
  }
  fs.writeFileSync(path.join(ROOT, 'food-hygiene-new-listings.md'), [
    `${newListings.length} restaurants, cafés, takeaways, pubs and hotels are registered with the Food Standards Agency in ${site.town} but had no listing. They are added here as **hidden** listings.`,
    '',
    'Open each in the admin (/keystatic): fix the category, add the phone number or website if you know it, and set it to Live if it is still trading. Delete any that are staff canteens, school kitchens or not open to the public. Merge this pull request to keep them.',
    '',
    ...newListings.map(({ slug, e }) => `- ${e.BusinessName}, ${e.PostCode} (${e.BusinessType}, \`${slug}\`) [FSA record](https://ratings.food.gov.uk/business/${e.FHRSID})`),
  ].join('\n') + '\n');
}

const fhrsLink = (e) => `[${e.BusinessName}, ${e.PostCode}, ${ratingLabel(e.RatingValue)}](https://ratings.food.gov.uk/business/${e.FHRSID})`;
const lines = [
  `# Food hygiene ratings refresh`,
  '',
  `Checked ${checked} live listings against ${establishments.length} FSA establishments. ${Object.keys(ratings).length} listings now show a rating.`,
  `New: ${added.length}. Rating or inspection date changed: ${changed.length}. No longer matched: ${removed.length}.`,
  '',
  'To fix a wrong or missing match, add the listing to `src/data/food-hygiene-overrides.json`: `"listing-slug": 123456` (the number at the end of the FSA page link) forces a match, `"listing-slug": null` hides the rating.',
  '',
];
if (changed.length) lines.push('## Changed ratings', ...changed.map((s) => `- ${s}: ${previous[s].rating} (${previous[s].ratingDate}) → ${ratings[s].rating} (${ratings[s].ratingDate})`), '');
if (removed.length) lines.push('## No longer matched', ...removed.map((s) => `- ${s} (was ${previous[s].name})`), '');
if (ambiguous.length) lines.push('## Not shown: more than one possible match', ...ambiguous.map(({ l, slug, cands }) => `- ${l.name}, ${l.postcode} (\`${slug}\`): ${cands.map(fhrsLink).join('; ')}`), '');
if (nearby.length) lines.push('## Matched by location or by name only (postcodes differ), worth a glance', ...nearby.map(({ l, slug, e }) => `- ${l.name}, ${l.postcode} (\`${slug}\`) → ${fhrsLink(e)}`), '');
if (forced.length) lines.push('## Overrides that need attention', ...forced, '');
lines.push(`## FSA-listed restaurants, cafés, takeaways, pubs and hotels with no listing (${unmatched.length})`, '', process.env.ADD_NEW_LISTINGS === '1' ? 'Added as hidden listings in a separate pull request.' : 'Run with ADD_NEW_LISTINGS=1 to add them as hidden listings.', '');
lines.push(...unmatched.map((e) => `- ${fhrsLink(e)} (${e.BusinessType})`));
fs.writeFileSync(REVIEW, lines.join('\n') + '\n');

console.log(`${newListings.length} new hidden listings. ${Object.keys(ratings).length} listings matched (${nearby.length} by location), ${ambiguous.length} ambiguous; ${added.length} new, ${changed.length} changed, ${removed.length} removed.`);
