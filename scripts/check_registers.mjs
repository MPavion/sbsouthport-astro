// Monthly check of listings against official public registers (all free, Open Government Licence
// or the Environment Agency's conditional licence). Results go to src/data/registers.json, keyed
// by listing slug, so the listing files and the admin stay as they are. Shown on listing pages as
// "On official registers".
//
//   Ward (and map position for new listings)  postcodes.io                 no key
//   Care Quality Commission rating            CQC public API               CQC_API_KEY (free)
//   Ofsted (nurseries, pre-schools, clubs)    Ofsted's monthly data file   no key
//   FCA authorised (advisers, brokers)        FCA register API             FCA_API_EMAIL + FCA_API_KEY (free)
//   Registered waste carrier                  Environment Agency register  no key
//   Registered charity (listings and groups)  Charity Commission API       CHARITY_COMMISSION_API_KEY (free)
//
// Care services and childcare settings in town that match no listing are added as HIDDEN listings
// for review in the admin (each one only once; deleting it keeps it from coming back).
// A register that is not set up, or fails, is skipped and its earlier results are kept.
import fs from 'node:fs';
import path from 'node:path';
import { site, localPostcode } from './lib/site.mjs';
import {
  normalisePostcode, indexByPostcode, matchByPostcode, sameBusiness, wantsFca, wantsWaste, wantsCharity,
  ofstedRecords, localOfstedSettings, ofstedEntry, ofstedCategory, latestOfstedCsv,
  cqcEntry, cqcCategory, fcaEntry, wasteItem, matchWaste, charityEntry, setRegister,
} from './lib/registers.mjs';
import { hostOf, normaliseName } from './lib/enrich-core.mjs';

const LISTINGS = 'src/content/listings';
const GROUPS = 'src/content/groups';
const OUT = 'src/data/registers.json';
const today = new Date().toISOString().slice(0, 10);
const UA = `${site.siteName} directory (+${site.siteUrl})`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isLocal = (pc) => localPostcode.test(normalisePostcode(pc));
const only = (process.env.REGISTERS_ONLY ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const runs = (name) => !only.length || only.includes(name);

async function getJson(url, headers = {}, { tries = 3, method = 'GET', body } = {}) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, {
        method, body: body && JSON.stringify(body),
        headers: { 'User-Agent': UA, Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }), ...headers },
        signal: AbortSignal.timeout(60_000),
      });
      if (r.status === 404) return null;
      if ((r.status === 429 || r.status >= 500) && i < tries) { await sleep(i * 15_000); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i >= tries) throw new Error(`${e.message} (${new URL(url).host})`);
      await sleep(i * 5_000);
    }
  }
}

const readDir = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.json'))
  .map((f) => ({ slug: f.replace(/\.json$/, ''), file: path.join(dir, f), d: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }));
const listings = readDir(LISTINGS);
const live = listings.filter((l) => l.d.status === 'live');
const groups = readDir(GROUPS).filter((g) => g.d.status !== 'hidden');
const store = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
store.listings ??= {}; store.groups ??= {}; store.proposed ??= {};
const rec = (kind, slug) => (store[kind][slug] ??= {});
const setReg = (kind, slug, register, entry) => {
  const r = rec(kind, slug);
  r.registers = setRegister(r.registers, register, entry);
  if (!r.registers.length) delete r.registers;
};

const summary = [];
const counts = {};
const count = (k, n = 1) => { counts[k] = (counts[k] ?? 0) + n; };
const skip = (what, why) => summary.push(`- ${what}: skipped (${why}).`);

// ---------- new hidden listings for review ----------
const slugify = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const knownNames = new Set(listings.map((l) => normaliseName(l.d.name)));
const added = [];
function propose(source, ref, { name, address, postcode, category, phone = '', website = '' }) {
  store.proposed[source] ??= [];
  if (store.proposed[source].includes(ref) || knownNames.has(normaliseName(name))) return;
  store.proposed[source].push(ref);
  let slug = slugify(name), n = 2;
  while (fs.existsSync(path.join(LISTINGS, slug + '.json'))) slug = `${slugify(name)}-${n++}`;
  const d = {
    name, status: 'hidden', tagline: '', description: '', categories: [category],
    address, postcode, lat: '', lng: '', phone, email: '', website,
    facebook: '', instagram: '', twitter: '', linkedin: '', youtube: '',
    hours: { Monday: '', Tuesday: '', Wednesday: '', Thursday: '', Friday: '', Saturday: '', Sunday: '' },
    image: null, companyNumber: '', claimed: false, featured: false, source, lastChecked: today,
  };
  const item = { slug, file: path.join(LISTINGS, slug + '.json'), d };
  fs.writeFileSync(item.file, JSON.stringify(d, null, 2) + '\n');
  listings.push(item); added.push(item); knownNames.add(normaliseName(name));
  return item;
}

const byPostcode = indexByPostcode(live);

// ---------- Care Quality Commission ----------
async function cqc() {
  const key = process.env.CQC_API_KEY;
  if (!key) return skip('Care Quality Commission', 'no CQC_API_KEY secret');
  const base = 'https://api.service.cqc.org.uk/public/v1';
  const h = { 'Ocp-Apim-Subscription-Key': key };
  const councils = await localCouncils();
  const locs = [];
  for (const council of councils) {
    for (let page = 1, pages = 1; page <= pages; page++) {
      const res = await getJson(`${base}/locations?localAuthority=${encodeURIComponent(council)}&registrationStatus=Registered&perPage=1000&page=${page}`, h);
      pages = res?.totalPages ?? 1;
      for (const l of res?.locations ?? []) if (isLocal(l.postalCode)) locs.push(l);
    }
  }
  const details = [];
  for (const l of locs) {
    const d = await getJson(`${base}/locations/${encodeURIComponent(l.locationId)}`, h);
    if (d?.registrationStatus === 'Registered') details.push(d);
    await sleep(120);
  }
  const seen = new Set();
  for (const { entry, listing } of matchByPostcode(details, byPostcode, (d) => d.name, (d) => d.postalCode)) {
    if (listing) { setReg('listings', listing.slug, 'cqc', cqcEntry(entry, today)); seen.add(listing.slug); count('cqc'); continue; }
    if (propose('cqc', entry.locationId, {
      name: entry.name, postcode: normalisePostcode(entry.postalCode), category: cqcCategory(entry),
      address: [entry.postalAddressLine1, entry.postalAddressLine2, entry.postalAddressTownCity].filter(Boolean).join(', '),
      phone: entry.mainPhoneNumber ? String(entry.mainPhoneNumber) : '', website: entry.website ? (/^https?:/i.test(entry.website) ? entry.website : `https://${entry.website}`) : '',
    })) count('newCqc');
  }
  // A listing whose CQC registration has ended loses the badge.
  for (const [slug, r] of Object.entries(store.listings)) if (r.registers?.some((x) => x.register === 'cqc') && !seen.has(slug)) setReg('listings', slug, 'cqc', null);
  summary.push(`- Care Quality Commission: ${counts.cqc ?? 0} listings matched out of ${details.length} registered services in town; ${counts.newCqc ?? 0} new ones added as hidden.`);
}

/** The councils covering the town, worked out from listing postcodes (e.g. "Sefton"). */
let _councils;
async function localCouncils() {
  if (_councils) return _councils;
  const sample = [...byPostcode.keys()].slice(0, 100);
  const res = await getJson('https://api.postcodes.io/postcodes', {}, { method: 'POST', body: { postcodes: sample } });
  const tally = {};
  for (const r of res?.result ?? []) if (r.result?.admin_district) tally[r.result.admin_district] = (tally[r.result.admin_district] ?? 0) + 1;
  _councils = Object.entries(tally).filter(([, n]) => n >= 5).map(([c]) => c);
  if (!_councils.length) throw new Error('could not work out the local council from postcodes');
  return _councils;
}

// ---------- Ofsted ----------
async function ofsted() {
  const page = await getJson('https://www.gov.uk/api/content/government/statistical-data-sets/childcare-providers-and-inspections-management-information');
  const att = latestOfstedCsv(page);
  if (!att) throw new Error('no data file found on the GOV.UK page');
  const r = await fetch(att.url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(180_000) });
  if (!r.ok) throw new Error(`data file HTTP ${r.status}`);
  const settings = localOfstedSettings(ofstedRecords(await r.text()), isLocal);
  const seen = new Set();
  for (const { entry, listing } of matchByPostcode(settings, byPostcode, (s) => s.name, (s) => s.postcode)) {
    if (listing) { setReg('listings', listing.slug, 'ofsted', ofstedEntry(entry, today)); seen.add(listing.slug); count('ofsted'); continue; }
    if (propose('ofsted', entry.urn, { name: entry.name, address: entry.address, postcode: entry.postcode, category: ofstedCategory(entry.subtype) })) count('newOfsted');
  }
  for (const [slug, x] of Object.entries(store.listings)) if (x.registers?.some((y) => y.register === 'ofsted') && !seen.has(slug)) setReg('listings', slug, 'ofsted', null);
  summary.push(`- Ofsted (${att.title.replace(/^.*as at/i, 'data as at')}): ${counts.ofsted ?? 0} listings matched out of ${settings.length} nurseries, pre-schools and clubs in town; ${counts.newOfsted ?? 0} new ones added as hidden. Childminders are left out.`);
}

// ---------- FCA ----------
async function fca() {
  const email = process.env.FCA_API_EMAIL, key = process.env.FCA_API_KEY;
  if (!email || !key) return skip('Financial Conduct Authority', 'no FCA_API_EMAIL / FCA_API_KEY secrets');
  const base = 'https://register.fca.org.uk/services/V0.1';
  const h = { 'X-Auth-Email': email, 'X-Auth-Key': key };
  const todo = live.filter((l) => wantsFca(l.d));
  for (const l of todo) {
    const res = await getJson(`${base}/Search?q=${encodeURIComponent(l.d.name)}&type=firm`, h);
    await sleep(300);
    let entry = null;
    for (const hit of res?.Data ?? []) {
      if (!/^(EEA )?(Authorised|Registered)/i.test(String(hit.Status ?? '')) || !sameBusiness(hit.Name, l.d.name)) continue;
      const addr = (await getJson(`${base}/Firm/${encodeURIComponent(hit['Reference Number'])}/Address`, h))?.Data?.[0];
      await sleep(300);
      const e = fcaEntry(hit, addr, today);
      if (e.postcode === normalisePostcode(l.d.postcode) || isLocal(e.postcode)) { delete e.postcode; entry = e; break; }
    }
    setReg('listings', l.slug, 'fca', entry);
    if (entry) count('fca');
  }
  summary.push(`- Financial Conduct Authority: ${counts.fca ?? 0} of ${todo.length} financial listings confirmed as authorised or registered.`);
}

// ---------- Environment Agency waste carriers ----------
async function waste() {
  const todo = live.filter((l) => wantsWaste(l.d));
  const endpoint = 'https://environment.data.gov.uk/public-register/waste-carriers-brokers/registration.json';
  const stop = /^(ltd|limited|the|and|services?|uk|of|co)$/i;
  for (const l of todo) {
    const words = l.d.name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !stop.test(w)).slice(0, 3).join(' ');
    if (!words) continue;
    const res = await getJson(`${endpoint}?name-search=${encodeURIComponent(words)}&_limit=200`);
    await sleep(250);
    const entry = matchWaste(l.d, (res?.items ?? []).map(wasteItem), isLocal, today);
    setReg('listings', l.slug, 'waste-carrier', entry);
    if (entry) count('waste');
  }
  summary.push(`- Waste carriers: ${counts.waste ?? 0} of ${todo.length} trades and waste businesses found on the Environment Agency register.`);
}

// ---------- Charity Commission ----------
async function charities() {
  const key = process.env.CHARITY_COMMISSION_API_KEY;
  if (!key) return skip('Charity Commission', 'no CHARITY_COMMISSION_API_KEY secret');
  const base = 'https://api.charitycommission.gov.uk/register/api';
  const h = { 'Ocp-Apim-Subscription-Key': key };
  async function find(name, accept) {
    const hits = await getJson(`${base}/searchCharityName/${encodeURIComponent(name)}`, h);
    await sleep(200);
    for (const hit of Array.isArray(hits) ? hits : []) {
      if ((hit.reg_status ?? 'R') !== 'R' || Number(hit.group_subsid_suffix ?? 0) !== 0 || !sameBusiness(hit.charity_name, name)) continue;
      const d = await getJson(`${base}/allcharitydetailsV2/${hit.reg_charity_number}/0`, h);
      await sleep(200);
      if (d?.charity_name && accept(d)) return charityEntry(d, today);
    }
    return null;
  }
  const todo = live.filter((l) => wantsCharity(l.d));
  for (const l of todo) {
    const e = await find(l.d.name, (d) => isLocal(d.address_post_code) || (l.d.website && hostOf(d.web ?? '') === hostOf(l.d.website)));
    setReg('listings', l.slug, 'charity', e);
    if (e) count('charity');
  }
  for (const g of groups) {
    const e = await find(g.d.name, (d) => isLocal(d.address_post_code) || (g.d.website && hostOf(d.web ?? '') === hostOf(g.d.website)));
    setReg('groups', g.slug, 'charity', e);
    if (e) count('charityGroups');
  }
  summary.push(`- Charity Commission: ${counts.charity ?? 0} of ${todo.length} listings and ${counts.charityGroups ?? 0} of ${groups.length} community groups are registered charities.`);
}

// ---------- ward, and a map position for new listings (postcodes.io) ----------
async function wards() {
  const items = [...listings.filter((l) => l.d.status !== 'closed').map((l) => ['listings', l]), ...groups.map((g) => ['groups', g])]
    .filter(([, x]) => normalisePostcode(x.d.postcode));
  const all = [...new Set(items.map(([, x]) => normalisePostcode(x.d.postcode)))];
  const found = new Map();
  for (let i = 0; i < all.length; i += 100) {
    const res = await getJson('https://api.postcodes.io/postcodes', {}, { method: 'POST', body: { postcodes: all.slice(i, i + 100) } });
    for (const r of res?.result ?? []) if (r.result) found.set(normalisePostcode(r.query), r.result);
  }
  for (const [kind, x] of items) {
    const p = found.get(normalisePostcode(x.d.postcode));
    if (!p) continue;
    if (p.admin_ward) { rec(kind, x.slug).ward = p.admin_ward; count('ward'); }
    // Never pin a company's registered office (it can be a home) on the map.
    if (kind === 'listings' && !x.d.lat && !x.d.registeredOfficeOnly && p.latitude) {
      x.d.lat = String(p.latitude); x.d.lng = String(p.longitude);
      fs.writeFileSync(x.file, JSON.stringify(x.d, null, 2) + '\n');
    }
  }
  summary.push(`- Wards: filled in for ${counts.ward ?? 0} listings and groups from their postcodes.`);
}

for (const [name, label, fn] of [['cqc', 'Care Quality Commission', cqc], ['ofsted', 'Ofsted', ofsted], ['fca', 'Financial Conduct Authority', fca],
  ['waste', 'Waste carriers', waste], ['charity', 'Charity Commission', charities], ['wards', 'Wards', wards]]) {
  if (!runs(name)) continue;
  console.log(`${new Date().toISOString().slice(11, 19)} ${label}…`);
  try { await fn(); } catch (e) { summary.push(`- **${label}: failed (${e.message}); earlier results kept.**`); console.error(label, e); }
}

// Drop entries for listings and groups that no longer exist; write in a stable order.
const exists = { listings: new Set(listings.map((l) => l.slug)), groups: new Set(readDir(GROUPS).map((g) => g.slug)) };
const sorted = (o, kind) => Object.fromEntries(Object.entries(o).filter(([k, v]) => exists[kind].has(k) && Object.keys(v).length).sort(([a], [b]) => a.localeCompare(b)));
const out = {
  updatedAt: today,
  listings: sorted(store.listings, 'listings'),
  groups: sorted(store.groups, 'groups'),
  proposed: Object.fromEntries(Object.entries(store.proposed).map(([k, v]) => [k, [...new Set(v)].sort()])),
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');

const text = [
  `Official register check ${today}`, '', ...summary,
  ...(added.length ? ['', `**${added.length} new listings were added as hidden.** Open each in the admin (/keystatic), check it, and set it to Live if it belongs on the site:`, ...added.slice(0, 200).map((a) => `- ${a.d.name} (${a.slug}), ${a.d.postcode}, from ${a.d.source === 'cqc' ? 'the CQC register' : 'Ofsted'}`)] : []),
].join('\n');
console.log(text);
fs.writeFileSync('registers-summary.md', text + '\n');
