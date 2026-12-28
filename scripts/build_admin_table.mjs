// Writes src/data/admin-table.json (not committed): one short row per listing for the admin business
// table at /admin/businesses/. That page is served only to people signed in to the admin, so VAT and
// enrichment details stay off the public site. Runs before every build and dev start.
import fs from 'node:fs';
import path from 'node:path';
import { adminRow } from '../src/lib/adminRow.mjs';

const site = JSON.parse(fs.readFileSync('site.config.json', 'utf8'));
const DIR = 'src/content/listings';
const CAT_DIR = 'src/content/categories';

const catNames = {};
const merged = []; // merged into another category, so not offered when adding one
for (const f of fs.readdirSync(CAT_DIR).filter((x) => x.endsWith('.json'))) {
  const id = f.replace(/\.json$/, '');
  const c = JSON.parse(fs.readFileSync(path.join(CAT_DIR, f), 'utf8'));
  catNames[id] = c.name;
  if (c.mergedInto) merged.push(id);
}

const rows = [];
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.json'))) {
  const d = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  rows.push(adminRow(f.replace(/\.json$/, ''), d, site.areas));
}
rows.sort((x, y) => x.n.localeCompare(y.n));
fs.mkdirSync('src/data', { recursive: true });
fs.writeFileSync('src/data/admin-table.json', JSON.stringify({ cats: catNames, merged, rows }));
console.log(`admin-table.json: ${rows.length} listings`);
