// Writes src/data/admin-table.json (not committed): one short row per listing for the admin business
// table at /admin/businesses/. That page is served only to people signed in to the admin, so VAT and
// enrichment details stay off the public site. Runs before every build and dev start.
import fs from 'node:fs';
import path from 'node:path';
import { areaFor } from '../src/lib/listing-filters.mjs';

const site = JSON.parse(fs.readFileSync('site.config.json', 'utf8'));
const DIR = 'src/content/listings';
const CAT_DIR = 'src/content/categories';

const catNames = {};
for (const f of fs.readdirSync(CAT_DIR).filter((x) => x.endsWith('.json'))) {
  catNames[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(CAT_DIR, f), 'utf8')).name;
}

const rows = [];
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.json'))) {
  const d = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  const row = {
    s: f.replace(/\.json$/, ''),
    n: d.name,
    st: d.status ?? 'live',
    c: (d.categories ?? []).filter(Boolean),
    a: areaFor(d, site.areas ?? []),
    cl: d.claimed ? 1 : 0,
    e: d.email ?? '',
    es: d.emailStatus ?? '',
    p: d.phone || d.mobile || '',
    w: d.website ?? '',
    v: d.vatStatus ?? '',
    vn: d.vatNumber ?? '',
    en: d.enrichedAt ?? '',
    t: d.soleTrader ? 'sole-trader' : d.organisationType && d.organisationType !== 'not-found' ? d.organisationType : '',
    co: d.companyNumber ?? '',
    f: d.featured || d.paidUntil ? 1 : 0,
    src: d.source ?? '',
    ad: d.basedIn ? `Based in ${d.basedIn}` : d.address ?? '',
  };
  rows.push(Object.fromEntries(Object.entries(row).filter(([, v]) => v !== '' && v !== 0 && !(Array.isArray(v) && !v.length))));
}
rows.sort((x, y) => x.n.localeCompare(y.n));
fs.mkdirSync('src/data', { recursive: true });
fs.writeFileSync('src/data/admin-table.json', JSON.stringify({ cats: catNames, rows }));
console.log(`admin-table.json: ${rows.length} listings`);
