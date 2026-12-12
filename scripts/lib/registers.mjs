// Pure helpers for the official-register checks (scripts/check_registers.mjs).
// Everything here works on plain data so it can be tested without the network.
import { normaliseName } from './enrich-core.mjs';

export const REGISTERS = {
  cqc: 'Care Quality Commission',
  ofsted: 'Ofsted',
  fca: 'Financial Conduct Authority',
  'waste-carrier': 'Environment Agency waste carriers register',
  charity: 'Charity Commission',
};

// Which listings are worth looking up on registers that are searched one name at a time.
// (CQC and Ofsted are read in bulk for the whole town, so they need no list.)
export const FCA_CATEGORIES = new Set([
  'mortgage-broker', 'insurance-agency', 'insurance-broker', 'home-insurance-broker', 'vehicle-insurance',
  'financial-planner', 'financial-consultant', 'finance-broker', 'financial-institution', 'loan-agency',
  'credit-union', 'building-society', 'bank', 'vehicle-broker',
]);
export const WASTE_CATEGORIES = new Set([
  'rubbish-collection-service', 'waste-management-service', 'scrap-metal-dealer', 'recycling-centre',
  'builder', 'building-firm', 'construction-company', 'contractor', 'landscaper', 'gardener', 'lawn-care-service',
  'roofing-contractor', 'plumber', 'home-builder', 'custom-home-builder', 'pressure-washing-service',
]);
export const CHARITY_CATEGORIES = new Set([
  'charity', 'non-profit-organization', 'social-services-organisation', 'community-centre', 'youth-club',
  'youth-organization', 'animal-protection-organization', 'arts-organization', 'association-organization',
  'housing-association', 'church', 'anglican-church', 'baptist-church', 'catholic-church', 'christian-church',
  'evangelical-church', 'methodist-church', 'pentecostal-church', 'quaker-church', 'social-club',
]);

const inAny = (cats, set) => (cats ?? []).some((c) => c && set.has(c));
export const wantsFca = (d) => inAny(d.categories, FCA_CATEGORIES);
export const wantsWaste = (d) => inAny(d.categories, WASTE_CATEGORIES);
export const wantsCharity = (d) => d.organisationType === 'charity' || inAny(d.categories, CHARITY_CATEGORIES);

export const normalisePostcode = (pc) => {
  const s = String(pc ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length >= 5 ? `${s.slice(0, -3)} ${s.slice(-3)}` : '';
};

/**
 * Same business? Names must match once "Ltd", "The", punctuation and the like are ignored, or one
 * name must contain the other (at least 6 letters) when both sit at the same full postcode.
 * Being careful matters more than finding everything: a wrong badge is worse than none.
 */
export function sameBusiness(a, b, { samePostcode = false } = {}) {
  const x = normaliseName(a ?? ''), y = normaliseName(b ?? '');
  if (!x || !y) return false;
  if (x === y) return true;
  if (!samePostcode) return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 6 && long.includes(short);
}

/** Finds the listing a register entry belongs to: same full postcode, matching name. */
export function matchByPostcode(entries, listingsByPostcode, nameOf, postcodeOf) {
  const out = [];
  for (const e of entries) {
    const pc = normalisePostcode(postcodeOf(e));
    const candidates = listingsByPostcode.get(pc) ?? [];
    // An exact name first, otherwise the longest name that fits ("Kids Planet" beats "Ainsdale").
    const want = normaliseName(nameOf(e) ?? '');
    const hit = candidates.find((l) => normaliseName(l.d.name) === want)
      ?? candidates.filter((l) => sameBusiness(l.d.name, nameOf(e), { samePostcode: true }))
        .sort((a, b) => normaliseName(b.d.name).length - normaliseName(a.d.name).length)[0];
    out.push({ entry: e, listing: hit ?? null });
  }
  return out;
}

export function indexByPostcode(items) {
  const m = new Map();
  for (const it of items) {
    const pc = normalisePostcode(it.d.postcode);
    if (!pc) continue;
    if (!m.has(pc)) m.set(pc, []);
    m.get(pc).push(it);
  }
  return m;
}

// ---------- CSV (Ofsted) ----------

/** Minimal RFC 4180 CSV parser (quoted fields, doubled quotes, newlines inside quotes). */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** Ofsted's CSV starts with title lines; the table starts at the row whose first cell is "Provider URN". */
export function ofstedRecords(text) {
  const rows = parseCsv(text);
  const h = rows.findIndex((r) => r[0]?.trim() === 'Provider URN');
  if (h < 0) throw new Error('Ofsted file: header row "Provider URN" not found');
  const head = rows[h].map((s) => s.trim());
  return rows.slice(h + 1).filter((r) => r[0]).map((r) => Object.fromEntries(head.map((k, i) => [k, (r[i] ?? '').trim()])));
}

export const OFSTED_GRADES = { 1: 'Outstanding', 2: 'Good', 3: 'Requires improvement', 4: 'Inadequate' };

/** UK date "09/03/2020" -> "2020-03-09". */
const ukDate = (s) => (/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s ?? '') ? s.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1') : null);

/**
 * Nurseries, pre-schools and out-of-school clubs in the town from Ofsted's file. Childminders and
 * anything run from a home are left out: their names and addresses are personal data (Ofsted
 * itself redacts them). The registered person's name is never kept.
 */
export function localOfstedSettings(records, isLocalPostcode) {
  return records
    .filter((r) => r['Provider Status'] === 'Active' && !/^(childminder|childcare on domestic premises)/i.test(r['Provider Type']))
    // Voluntary-register-only providers (tutors and the like) are not inspected, so they get no badge.
    .filter((r) => r['Individual Register Combinations'] !== 'VCR only')
    .filter((r) => r['Provider Name'] && r['Provider Name'] !== 'REDACTED' && isLocalPostcode(r['Provider Postcode']))
    .map((r) => ({
      urn: r['Provider URN'],
      name: r['Provider Name'],
      address: [r['Provider Address Line 1'], r['Provider Address Line 2'], r['Provider Address Line 3'], r['Provider Town']].filter(Boolean).join(', '),
      postcode: normalisePostcode(r['Provider Postcode']),
      subtype: r['Provider Subtype'] || r['Provider Type'],
      grade: OFSTED_GRADES[r['Most Recent Full: Overall Effectiveness']] ?? null,
      inspected: ukDate(r['Most Recent Full: Inspection Date']),
    }));
}

export const ofstedEntry = (s, today) => ({
  register: 'ofsted', ref: s.urn, name: s.name,
  rating: s.grade, ratingDate: s.inspected,
  url: `https://reports.ofsted.gov.uk/provider/16/${encodeURIComponent(s.urn)}`, checkedAt: today,
});

export const ofstedCategory = (subtype) =>
  /out.of.school|holiday/i.test(subtype) ? 'after-school-program' : /sessional/i.test(subtype) ? 'preschool' : 'day-care-centre';

/** Picks the newest "most recent inspections" CSV from the GOV.UK content API answer for Ofsted's data set. */
export function latestOfstedCsv(content) {
  const atts = (content?.details?.attachments ?? [])
    .filter((a) => /most recent inspections/i.test(a.title ?? '') && /csv/i.test(a.content_type ?? a.url ?? ''));
  const when = (t) => {
    const m = /as at (\d{1,2}) (\w+) (\d{4})/i.exec(t ?? '');
    return m ? Date.parse(`${m[1]} ${m[2]} ${m[3]}`) || 0 : 0;
  };
  return atts.sort((a, b) => when(b.title) - when(a.title))[0] ?? null;
}

// ---------- CQC ----------

export const CQC_RATINGS = new Set(['Outstanding', 'Good', 'Requires improvement', 'Inadequate']);

export function cqcEntry(loc, today) {
  const overall = loc.currentRatings?.overall;
  const rating = CQC_RATINGS.has(overall?.rating) ? overall.rating : null;
  return {
    register: 'cqc', ref: loc.locationId, name: loc.name,
    rating, ratingDate: rating ? (overall.reportDate ?? null) : null,
    url: `https://www.cqc.org.uk/location/${encodeURIComponent(loc.locationId)}`, checkedAt: today,
  };
}

/** A category for a CQC location that matches no listing (used for the new-listings review). */
export function cqcCategory(loc) {
  const services = JSON.stringify([loc.gacServiceTypes, loc.inspectionCategories, loc.type, loc.careHome]).toLowerCase();
  if (loc.careHome === 'Y' || /nursing home|care home/.test(services)) return 'nursing-home';
  if (/dentist|dental/.test(services)) return 'dental-clinic';
  if (/homecare|home care|domiciliary/.test(services)) return 'home-health-care-service';
  if (/gp|doctor|primary medical/.test(services)) return 'doctor';
  return 'medical-clinic';
}

// ---------- FCA, waste carriers, charities ----------

export function fcaEntry(hit, address, today) {
  const frn = String(hit['Reference Number'] ?? '');
  return {
    register: 'fca', ref: frn, name: hit.Name, status: hit.Status,
    url: `https://register.fca.org.uk/s/search?predefined=&q=${encodeURIComponent(frn)}&type=Companies`, checkedAt: today,
    postcode: normalisePostcode(address?.Postcode),
  };
}

const text = (v) => (Array.isArray(v) ? text(v[0]) : v && typeof v === 'object' ? text(v['@value'] ?? v.label ?? v.prefLabel) : v == null ? '' : String(v).trim());

/** One item from the Environment Agency register, flattened. */
export function wasteItem(i) {
  return {
    ref: text(i.registrationNumber),
    name: text(i.holder?.name ?? i.site?.siteAddress?.organization_name),
    companyNumber: text(i.holder?.companyNumber).toUpperCase(),
    postcode: normalisePostcode(text(i.site?.siteAddress?.postcode)),
    tier: text(i.tier?.label),
    expires: text(i.expiryDate) || null,
  };
}

/** The register entry for a listing, or null. Matched on company number, or on name at a local postcode. */
export function matchWaste(listing, items, isLocalPostcode, today) {
  const cn = String(listing.companyNumber ?? '').toUpperCase();
  const live = items.filter((w) => w.ref && (!w.expires || w.expires >= today));
  const hit = (cn && live.find((w) => w.companyNumber === cn))
    || live.find((w) => sameBusiness(w.name, listing.name, { samePostcode: w.postcode === normalisePostcode(listing.postcode) }) && isLocalPostcode(w.postcode));
  if (!hit) return null;
  return {
    register: 'waste-carrier', ref: hit.ref, name: hit.name, tier: hit.tier || null,
    url: `https://environment.data.gov.uk/public-register/waste-carriers-brokers/registration/${encodeURIComponent(hit.ref)}`, checkedAt: today,
  };
}

/** Charity Commission details -> register entry. Never keeps trustee names or the contact address. */
export function charityEntry(d, today) {
  const num = String(d.reg_charity_number);
  const activities = d.charity_activities ?? d.activities ?? null;
  return {
    register: 'charity', ref: num, name: d.charity_name,
    about: activities ? String(activities).trim().slice(0, 500) : null,
    website: d.web || null,
    url: `https://register-of-charities.charitycommission.gov.uk/charity-search/-/charity-details/${encodeURIComponent(num)}`, checkedAt: today,
  };
}

/** Replaces one register's entry in a list (or removes it when entry is null). */
export function setRegister(list = [], register, entry) {
  const rest = list.filter((r) => r.register !== register);
  return entry ? [...rest, entry].sort((a, b) => a.register.localeCompare(b.register)) : rest;
}
