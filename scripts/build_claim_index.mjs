// Writes src/data/claim-index.json (not committed): for each live listing, what the claim check needs
// on the server: the listing email, the website domain, Companies House officers and, for Featured listings, the paid-until date.
// Runs before every build and dev start (npm "prebuild" and "predev").
import fs from 'node:fs';
import path from 'node:path';
import { isOwnSite } from './lib/enrich-core.mjs';
import { claimDomain, isEmail } from './lib/claim.mjs';

const DIR = 'src/content/listings';
const out = {};
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.json'))) {
  const d = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  if (d.status !== 'live') continue;
  const e = isEmail(d.email) && d.emailStatus !== 'invalid' ? d.email.trim().toLowerCase() : '';
  const entry = { n: d.name, e, d: claimDomain(d.website, (u) => !isOwnSite(u)) ?? '', o: d.officers ?? '', p: d.phone ?? '', u: d.paidUntil ?? '' };
  out[f.replace(/\.json$/, '')] = Object.fromEntries(Object.entries(entry).filter(([, v]) => v)); // empty fields left out to keep the server bundle small
}
fs.mkdirSync('src/data', { recursive: true });
fs.writeFileSync('src/data/claim-index.json', JSON.stringify(out));
console.log(`claim-index.json: ${Object.keys(out).length} listings`);
