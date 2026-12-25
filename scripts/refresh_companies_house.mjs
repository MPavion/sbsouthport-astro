// Monthly data refresh from Companies House (free API, Open Government Licence).
// 1. Marks listings whose company is dissolved/liquidated as "closed". If the listing's website still
//    works, the place may be trading under another company, so it stays live and is named in the summary.
// 2. Adds companies incorporated in the last 45 days with a registered address in the site's
//    postcode districts (site.config.json) as HIDDEN listings for review in the admin.
// Needs COMPANIES_HOUSE_API_KEY (create one free at developer.company-information.service.gov.uk).
import fs from 'node:fs';
import path from 'node:path';
import { site, localPostcode } from './lib/site.mjs';

const KEY = process.env.COMPANIES_HOUSE_API_KEY;
if (!KEY) { console.error('COMPANIES_HOUSE_API_KEY not set'); process.exit(1); }
const API = 'https://api.company-information.service.gov.uk';
const auth = 'Basic ' + Buffer.from(KEY + ':').toString('base64');
const DIR = 'src/content/listings';
const today = new Date().toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ch(url) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(API + url, { headers: { Authorization: auth }, signal: AbortSignal.timeout(30_000) }).catch(() => null);
    if (!r) { await sleep(5_000); continue; } // timed out or network error: try again
    if (r.status === 429) { await sleep(60_000); continue; }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    await sleep(600); // stay under 600 requests / 5 minutes
    return r.json();
  }
  throw new Error('rate limited: ' + url);
}

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'));
const known = new Set();
let closed = 0, added = 0;
const toCheck = [];

// 1. status check for listings that carry a company number
for (const f of files) {
  const p = path.join(DIR, f);
  const d = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (!d.companyNumber) continue;
  known.add(d.companyNumber);
  if (d.status !== 'live') continue;
  const co = await ch(`/company/${d.companyNumber}`);
  if (co && ['dissolved', 'liquidation', 'converted-closed', 'removed'].includes(co.company_status)) {
    if (d.website && d.websiteStatus === 'ok') { toCheck.push(d.name); continue; }
    d.status = 'closed'; d.lastChecked = today; closed++;
    fs.writeFileSync(p, JSON.stringify(d, null, 2) + '\n');
  }
}

// 2. new incorporations in the town
const from = process.env.INCORPORATED_SINCE ?? new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
const slugify = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
for (const loc of site.companiesHouseLocations) {
  let start = 0;
  while (true) {
    const res = await ch(`/advanced-search/companies?location=${loc}&company_status=active&incorporated_from=${from}&size=100&start_index=${start}`);
    const items = res?.items ?? [];
    for (const co of items) {
      const pc = co.registered_office_address?.postal_code ?? '';
      if (!localPostcode.test(pc.trim()) || known.has(co.company_number)) continue;
      const name = co.company_name.replace(/\bLIMITED\b|\bLTD\.?\b/gi, 'Ltd').replace(/\s+/g, ' ').trim()
        .toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
      let slug = slugify(name), n = 2;
      while (fs.existsSync(path.join(DIR, slug + '.json'))) slug = `${slugify(name)}-${n++}`;
      const a = co.registered_office_address ?? {};
      const rec = {
        name, status: 'hidden', tagline: '', description: '', categories: [],
        address: [a.address_line_1, a.address_line_2, a.locality].filter(Boolean).join(', '), postcode: pc.toUpperCase(),
        lat: '', lng: '', phone: '', email: '', website: '',
        facebook: '', instagram: '', twitter: '', linkedin: '', youtube: '',
        hours: { Monday: '', Tuesday: '', Wednesday: '', Thursday: '', Friday: '', Saturday: '', Sunday: '' },
        image: null, companyNumber: co.company_number, claimed: false, featured: false,
        source: 'companies-house', lastChecked: today, sicCodes: co.sic_codes ?? [],
        // The registered office can be a director's home: the listing shows only town + district until changed.
        registeredOfficeOnly: true,
      };
      fs.writeFileSync(path.join(DIR, slug + '.json'), JSON.stringify(rec, null, 2) + '\n');
      known.add(co.company_number); added++;
    }
    start += items.length;
    if (!items.length || start >= (res.hits ?? 0)) break;
  }
}
const summary = `Companies House refresh ${today}: ${closed} listings marked closed, ${added} new companies added as hidden for review.`
  + (toCheck.length ? ` Left live because the website still works, please check they are open: ${toCheck.join(', ')}.` : '');
console.log(summary);
fs.writeFileSync('refresh-summary.txt', summary + '\n');
