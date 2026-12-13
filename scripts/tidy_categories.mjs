// One-off category list clean-up (2026-12). Run by hand: node scripts/tidy_categories.mjs
// - MERGES: near-duplicate categories. Their listings move to the target category, each move is logged in
//   the data check log (admin: Directory > Data check log) so it can be undone, and the old category gets
//   "mergedInto" so its old address redirects to the target (scripts/gone_redirects.mjs).
// - Names: UK spellings, a typo, apostrophes, and sentence case. Names can be changed back in the admin
//   (Directory > Categories); the category addresses don't change.
// Safe to run again: it only changes what still needs changing.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const catDir = join(root, 'src/content/categories');
const listDir = join(root, 'src/content/listings');
const logPath = join(root, 'src/data/data-check-log.json');
const today = new Date().toISOString().slice(0, 10);

export const MERGES = {
  hotel: 'hotels',
  'apartment-complex': 'apartment-building',
  apartments: 'apartment-building',
  'condominium-complex': 'apartment-building',
  soldador: 'welder',
  'salon-manicure-i-pedicure': 'nail-salon',
  'boxing-gym': 'boxing-club',
  'boxing-ring': 'boxing-club',
  'childrens-playground': 'playground',
  'day-spa': 'spa',
  'health-spa': 'spa',
  clothing: 'clothing-shop',
  flooring: 'flooring-shop',
  'tailor-shop': 'tailor',
  cleaners: 'cleaning-service',
  'accounting-firm': 'accountant',
  dentist: 'dental-clinic',
  'photo-studio': 'photographer',
  'photography-studio': 'photographer',
  'funeral-home': 'funeral-director',
  'moving-company': 'moving-and-storage-service',
  'storage-facility': 'self-storage-facility',
  'building-firm': 'builder',
  'bus-company': 'bus-and-coach-company',
  'holiday-apartment': 'holiday-apartment-rental',
  museum: 'museums',
  tobacconist: 'tobacco-shop',
  'tobacco-supplier': 'tobacco-shop',
  'vehicle-bodywork-mechanic': 'vehicle-body-shop',
  'elementary-school': 'primary-school',
  kindergarten: 'nursery-school',
  'family-practice-physician': 'doctor',
  'city-government-office': 'council',
  'local-government-office': 'council',
};

// Exact new names (spelling, wording). Everything else is put in sentence case.
const NAMES = {
  'addiction-treatment-center': 'Addiction treatment centre',
  'after-school-program': 'After-school club',
  'animal-protection-organization': 'Animal protection organisation',
  'arts-organization': 'Arts organisation',
  'association-organization': 'Associations and organisations',
  'non-profit-organization': 'Non-profit organisation',
  'youth-organization': 'Youth organisation',
  'birdge-club': 'Bridge club',
  'cell-phone-shop': 'Mobile phone shop',
  'tire-shop': 'Tyre shop',
  'wholesale-drugstore': 'Wholesale chemist',
  'estate-planning-attorney': 'Estate planning solicitor',
  'patent-lawyer': 'Patent attorney',
  'rv-park': 'Motorhome park',
  'rv-storage-facility': 'Caravan and motorhome storage',
  'recreational-vehicle-rental-agency': 'Motorhome hire',
  'church-supply-store': 'Church supplies shop',
  'vitamin-supplements-store': 'Vitamin and supplements shop',
  store: 'Shop',
  'equestrian-store': 'Equestrian shop',
  'off-license': 'Off licence',
  'kitchen-remodeller': 'Kitchen fitter',
  'hvac-contractor': 'Heating and air conditioning contractor',
  'real-estate-developer': 'Property developer',
  'commercial-real-estate-agency': 'Commercial property agent',
  'apartment-building': 'Flats and apartments',
  'department-shop': 'Department store',
  'trucking-company': 'Haulage company',
  'tuning-automobile': 'Car tuning',
  'national-forest': 'Forest',
  'moving-and-storage-service': 'Removals and storage',
  'unemployment-office': 'Jobcentre',
  'dental-clinic': 'Dentist',
  'childrens-clothing-shop': "Children's clothing shop",
  'childrens-club': "Children's club",
  'childrens-play-centre': "Children's play centre",
  'childrens-shop': "Children's shop",
  'mens-clothing-shop': "Men's clothing shop",
  'womens-clothing-shop': "Women's clothing shop",
  'social-services-organisation': 'Social services organisation',
  council: 'Council offices',
  'co-working-space': 'Co-working space',
  'butchers-shop': "Butcher's shop",
  'childrens-playground': "Children's playground",
};

// Words that keep their capitals in sentence case.
const KEEP = new Set(['ATM', 'BMW', 'DIY', 'DJ', 'MINI', 'Mercedes-Benz', 'Honda', 'Mazda', 'Toyota', 'Volkswagen', 'EMDR',
  'RV', '3D', 'British', 'Chinese', 'Indian', 'Thai', 'Asian', 'Anglican', 'Catholic', 'Baptist', 'Methodist', 'Pentecostal',
  'Quaker', 'Christian', 'Masonic', 'Commerce', 'Pilates', 'B2B']);
export const sentenceCase = (name) =>
  name.split(' ').map((w, i) => (i === 0 || KEEP.has(w) ? w : w.toLowerCase())).join(' ');

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const cats = Object.fromEntries(readdirSync(catDir).filter((f) => f.endsWith('.json'))
    .map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(catDir, f), 'utf8'))]));
  for (const [from, to] of Object.entries(MERGES)) if (!cats[from] || !cats[to]) throw new Error(`Unknown category ${from} -> ${to}`);

  let renamed = 0, merged = 0;
  for (const [id, c] of Object.entries(cats)) {
    const name = NAMES[id] ?? sentenceCase(c.name);
    const mergedInto = MERGES[id];
    if (name === c.name && (c.mergedInto ?? '') === (mergedInto ?? '')) continue;
    if (name !== c.name) renamed++;
    const out = { ...c, name };
    if (mergedInto) out.mergedInto = mergedInto;
    writeFileSync(join(catDir, `${id}.json`), JSON.stringify(out, null, 2) + '\n');
  }

  const log = JSON.parse(readFileSync(logPath, 'utf8'));
  const blocked = new Set(log.entries.filter((e) => e.undo).map((e) => `${e.listing}|${e.field}`));
  const added = [];
  for (const f of readdirSync(listDir).filter((n) => n.endsWith('.json'))) {
    const id = f.slice(0, -5);
    const p = join(listDir, f);
    const d = JSON.parse(readFileSync(p, 'utf8'));
    const before = (d.categories ?? []).filter(Boolean);
    if (!before.some((c) => MERGES[c]) || blocked.has(`${id}|categories`)) continue;
    const after = [...new Set(before.map((c) => MERGES[c] ?? c))];
    const names = before.filter((c) => MERGES[c]).map((c) => `${cats[c].name} into ${cats[MERGES[c]].name}`);
    added.push({ date: today, listing: id, name: d.name, field: 'categories', before: before.join(','), after: after.join(','),
      reason: `Category merged: ${names.join(', ')}`, undo: false });
    d.categories = after;
    writeFileSync(p, JSON.stringify(d, null, 2) + '\n');
    merged++;
  }
  log.entries = [...added, ...log.entries];
  writeFileSync(logPath, JSON.stringify(log, null, 2) + '\n');
  console.log(`${renamed} categories renamed, ${Object.keys(MERGES).length} merged, ${merged} listings moved.`);
}
