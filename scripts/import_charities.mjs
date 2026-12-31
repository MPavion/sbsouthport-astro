// Builds src/data/charities.json (the /charities/ page) from a regional charities + CICs CSV export.
//
//   node scripts/import_charities.mjs path/to/NW_Charities_and_CICs.csv
//
// Keeps only organisations with a registered postcode in this town's districts
// (site.config.json postcodeDistricts), drops dormant CICs, and drops charities that are only
// administered from the town (an accountant's or solicitor's address) but work somewhere else.
// The source CSV comes from the Charity Commission register extract and Companies House basic
// company data (both Open Government Licence). Trustees, directors and street addresses are
// left out on purpose: the page shows what each organisation does and how to reach it.
// Re-running keeps any hand edits to `about`, `who`, `how`, `topics` or `hidden` for the same register number.
import fs from 'node:fs';
import { site, localPostcode } from './lib/site.mjs';

const file = process.argv[2];
if (!file) { console.error('Usage: node scripts/import_charities.mjs <csv>'); process.exit(1); }
const out = new URL('../src/data/charities.json', import.meta.url);

function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  const keys = head.map((h) => h.replace(/^﻿/, '').trim());
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

// Three sets of filters. "Who" and "how" use the Charity Commission's own classification labels
// (scripts/charity_classifications.mjs fills them from the register for charities); these keyword
// rules are the first guess, and all CICs get (CICs describe themselves only by business type).
// "Topics" are our own keyword groups. Order = order of the filter chips.
const WHO = [
  ['Children and young people', /\b(child|children|young|youth|kids?\b|school|pupil|scouts?\b|guides?\b|brownie|cadet|nursery|pre-?school|playgroup|teen|students?\b|sixth form|boys|girls)/i],
  ['Older people', /\b(older|elderly|old age|aged\b|retire|pensioner|later life|dementia|housebound|lunch(eon)? club)/i],
  ['Disabled people', /\b(disab|deaf|blind|sight\b|visually|hearing|autis|learning difficult|special needs|wheelchair|talking newspaper)/i],
  ['Ethnic and minority communities', /\b(refugee|asylum|migrant|bangladeshi|ethnic|minorit|immigra|african|polish|eastern european)/i],
];
const HOW = [
  ['Grants to people', /\b(grants? to (individuals|people|students)|bursar|scholarship|relief of (those in )?need|hardship grants?)/i],
  ['Grants to organisations', /\b(grants? to (other )?(charities|organisations|groups|causes)|trust fund|bounty|distribut(es|ing) funds|donations? to|charitable purposes)/i],
  ['Buildings and open spaces', /\b(building|halls?\b|premises|community centre|venue|facilit|playing fields?|open space|parks?\b|allotment|museum|library)/i],
  ['Services', /\b(care\b|caring|support(s|ing)?\b|befriend|respite|residential|nursing|social work|outreach|meals|lunch(eon)? club|delivery service|rescue|rehom|hospice|accommodation|housing|food ?bank|soup kitchen|activit|clubs?\b|sessions?\b|classes|courses?\b|training|educat|teach|tuition|therap|health|sports?\b|fitness|recreation)/i],
  ['Advice and information', /\b(advice|advise|advocacy|information|guidance|signpost|counsell|helpline|consultancy)/i],
  ['Research', /\b(research)/i],
];
const TOPICS = [
  ['Health and wellbeing', /\b(health|disab|hospice|hospital|patient|cancer|deaf|blind|sight\b|hearing|autis|medical|nurs|mental|wellbeing|well-being|therap|carer|stroke|heart\b|recovery|addiction|alcohol|drug)/i],
  ['Poverty, housing and food', /\b(poverty|hardship|homeless|housing|accommodation|food ?bank|food|relief of need|almshouse|debt|unemploy)/i],
  ['Education and skills', /\b(educat|learning|training|skills|employab|literacy|tuition|college|university|bursar|scholarship|apprentice)/i],
  ['Arts, music and heritage', /\b(arts?\b|music|theatre|choir|orchestra|band\b|drama|film\b|motion picture|cultur|heritage|museum|history|historic|preservation|festival|dance|gallery|literature|creative)/i],
  ['Sport and leisure', /\b(sport|football|cricket|rugby|golf|tennis|bowling|swim|boxing|athlet|running|cycling|sailing|rowing|fitness|gymnastic|recreation|physical activit)/i],
  ['Faith', /\b(church|chapel|parish|christian|methodist|baptist|catholic|anglican|diocese|mosque|islam|muslim|synagogue|jewish|religio|faith|gospel|ministry|evangel|worship|quaker|salvation army)/i],
  ['Animals', /\b(animal|pets?\b|dogs?\b|cats?\b|kittens?\b|horses?\b|donkey|wildlife|birds?\b|veterinar)/i],
  ['Environment and nature', /\b(environment|conservation|nature\b|green space|garden|allotment|climate|recycl|beach|coast|trees?\b|parks?\b|flower)/i],
  ['Armed forces', /\b(armed forces|veteran|ex-service|military|navy|army\b|raf\b|royal british legion)/i],
  ['Community', /\b(community|village|residents|neighbourhood|social club|community centre|volunteer|lifeboat)/i],
];
const match = (list, text) => list.filter(([, re]) => re.test(text)).map(([t]) => t);

const titleCase = (s) => s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\bCic\b/g, 'CIC').replace(/\bC\.i\.c\./gi, 'C.I.C.');
// The source title-cases names letter by letter ("62Nd", "Bebe'S"): put those back.
const cleanName = (s) => s.replace(/^'+/, '').replace(/\s+/g, ' ').replace(/\s+\)/g, ')').trim()
  .replace(/\bC[Ii][Cc]\b/g, 'CIC').replace(/(\d)(St|Nd|Rd|Th)\b/g, (m, d, x) => d + x.toLowerCase()).replace(/(\w['’])S\b/g, '$1s');
// CIC rows describe themselves by SIC code ("88990 - Other social work ..."): drop codes, join several.
const cicAbout = (s) => s.split(/;\s*/).map((x) => x.replace(/^\d{4,5}\s*-\s*/, '').trim()).filter(Boolean)
  .map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join('; ').replace(/ n\.e\.c\.?/g, '');
const tidyUrl = (u) => (!u ? '' : /^https?:\/\//i.test(u) ? u : `https://${u}`);
const district = (pc) => pc.toUpperCase().replace(/\s+/g, ' ').split(' ')[0];

const rows = parseCsv(fs.readFileSync(file, 'utf8'));
const previous = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : { organisations: [] };
const kept = new Map(previous.organisations.map((o) => [`${o.type}:${o.number}`, o]));
const skipped = { otherPlace: 0, notLocal: 0, dormant: 0 };
// Organisations registered outside the town that people asked us to include, keyed by register
// number: { "basedIn": "Formby", "name"?, "about"?, "website"? }. Edit in src/data/charities.json.
const alsoInclude = previous.alsoInclude ?? {};
// Organisations added by hand that aren't on either register yet (e.g. a CIC being set up).
// They keep their place on every re-import; edit them under "manual" in src/data/charities.json.
const manual = previous.manual ?? [];

const organisations = [];
for (const r of rows) {
  const pc = (r['Registered Postcode'] ?? '').toUpperCase().replace(/\s+/g, ' ');
  const type = r['Org Type'] === 'CIC' ? 'cic' : 'charity';
  const number = type === 'cic' ? r['Company Number'] : r['Reg Number'];
  const extra = alsoInclude[number];
  if (!localPostcode.test(pc) && !extra) { skipped.notLocal++; continue; }
  if (type === 'cic' && /DORMANT/i.test(r['Size Band'])) { skipped.dormant++; continue; }
  // Charities registered at a local accountant's or solicitor's office that work elsewhere.
  if (type === 'charity' && /contact postcode only/i.test(r['NW Location Basis']) && !r['NW Areas']) { skipped.otherPlace++; continue; }
  const name = extra?.name ?? cleanName(r['Name']);
  let about = type === 'cic' ? cicAbout(r['What They Do']) : r['What They Do'].replace(/\s+/g, ' ').trim();
  if (/^(n\/?a\b|none|tbc|-|\.)/i.test(about) || about.length < 4) about = ''; // "N/A for now" and similar
  // "Social work activities without accommodation" is a business type, not a housing service.
  const text = `${name} ${extra?.about ?? about}`.replace(/without accommodation/gi, '');
  const prev = kept.get(`${type}:${number}`);
  organisations.push({
    name: /^[A-Z0-9 .,'&()\-/]+$/.test(name) ? cleanName(titleCase(name)) : name,
    type,
    number,
    about: prev?.about ?? extra?.about ?? about,
    who: prev?.who ?? match(WHO, text),
    how: prev?.how ?? match(HOW, text),
    topics: prev?.topics ?? match(TOPICS, text),
    since: (r['Date Established'] ?? '').slice(0, 4),
    size: type === 'charity' ? (r['Size Band'].match(/^(Micro|Small|Medium|Large|Major)/)?.[1] ?? '') : '',
    district: extra ? '' : district(pc),
    ...(extra?.basedIn ? { basedIn: extra.basedIn } : {}),
    phone: r['Phone'] ?? '',
    email: r['Email'] ?? '',
    website: tidyUrl(r['Website']) || extra?.website || '',
    ...(prev?.whoHowSource ? { whoHowSource: prev.whoHowSource } : {}),
    ...(prev?.hidden ? { hidden: true } : {}),
  });
}
organisations.push(...manual);
organisations.sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));

const source = [...new Set(rows.map((r) => r['Source']).filter(Boolean))];
// Chip lists: keep the register labels the classification script added, then our keyword labels.
const chips = (old, list) => [...new Set([...(old ?? []), ...list.map(([t]) => t)])].filter((t) => organisations.some((o) => (o.who ?? []).includes(t) || (o.how ?? []).includes(t) || (o.topics ?? []).includes(t)));
fs.writeFileSync(out, `${JSON.stringify({
  updatedAt: new Date().toISOString().slice(0, 10), town: site.town, source,
  ...(previous.classifiedAt ? { classifiedAt: previous.classifiedAt } : {}),
  who: chips(previous.who, WHO), how: chips(previous.how, HOW), topics: chips(previous.topics, TOPICS),
  alsoInclude, manual, organisations,
}, null, 2)}\n`);
const n = (t) => organisations.filter((o) => o.type === t).length;
console.log(`${organisations.length} organisations (${n('charity')} charities, ${n('cic')} CICs) written to src/data/charities.json.`);
console.log(`Skipped: ${skipped.notLocal} outside ${site.postcodeDistricts.join('/')}, ${skipped.dormant} dormant CICs, ${skipped.otherPlace} charities only administered here.`);
