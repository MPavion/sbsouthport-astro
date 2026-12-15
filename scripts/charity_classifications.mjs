// Fills "who they help" and "how they help" on /charities/ from the Charity Commission's own
// classifications (the same "Who the charity helps" / "How the charity helps" shown on the register).
//
//   node scripts/charity_classifications.mjs            (downloads the public register extract)
//   node scripts/charity_classifications.mjs file.json  (uses an already downloaded extract)
//
// Source: Charity Commission register extract, charity_classification file (Open Government Licence),
// https://register-of-charities.charitycommission.gov.uk/register/full-register-download
// The download host is not reachable from Claude's cloud sessions, so the "Charity classifications"
// GitHub workflow runs this. CICs aren't on the register: they keep the keyword guesses from
// import_charities.mjs. A charity with `"whoHowEdited": true` is left alone.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// The storage host behind the download links has changed before, so read the link from the page.
const PAGE = 'https://register-of-charities.charitycommission.gov.uk/register/full-register-download';
const FALLBACK_ZIP = 'https://ccewuksprdoneregsadata1.blob.core.windows.net/data/json/publicextract.charity_classification.zip';
async function zipUrl() {
  try {
    const html = await (await fetch(PAGE)).text();
    return html.match(/https:\/\/[^"'\s]+\/json\/publicextract\.charity_classification\.zip/)?.[0] ?? FALLBACK_ZIP;
  } catch { return FALLBACK_ZIP; }
}
const dataFile = new URL('../src/data/charities.json', import.meta.url);

// Register wording → the labels on our filter chips (see WHO/HOW in import_charities.mjs).
const WHO = {
  'children/young people': 'Children and young people',
  'elderly/old people': 'Older people',
  'people with disabilities': 'Disabled people',
  'people of a particular ethnic or racial origin': 'Ethnic and minority communities',
  'other charities or voluntary bodies': 'Other charities and groups',
  'other defined groups': 'Other specific groups',
  'the general public/mankind': 'Everyone',
};
const HOW = {
  'makes grants to individuals': 'Grants to people',
  'makes grants to organisations': 'Grants to organisations',
  'provides other finance': 'Grants to organisations',
  'provides human resources': 'Volunteers and staff',
  'provides buildings/facilities/open space': 'Buildings and open spaces',
  'provides services': 'Services',
  'provides advocacy/advice/information': 'Advice and information',
  'sponsors or undertakes research': 'Research',
  'acts as an umbrella or resource body': 'Support for other groups',
  'other charitable activities': 'Other activities',
};

let file = process.argv[2];
if (!file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-'));
  const url = await zipUrl();
  console.log(`Downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
  fs.writeFileSync(path.join(dir, 'c.zip'), Buffer.from(await res.arrayBuffer()));
  execFileSync('unzip', ['-o', '-q', path.join(dir, 'c.zip'), '-d', dir]);
  file = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => path.join(dir, f))[0];
}
const rows = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
console.log(`${rows.length} classification rows in the extract. Fields: ${Object.keys(rows[0] ?? {}).join(', ')}`);

const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
const wanted = new Set(data.organisations.filter((o) => o.type === 'charity').map((o) => String(o.number)));
const found = new Map();
for (const r of rows) {
  const num = String(r.registered_charity_number ?? '');
  if (!wanted.has(num) || Number(r.linked_charity_number ?? 0) !== 0) continue;
  const type = String(r.classification_type ?? '').toLowerCase();
  const desc = String(r.classification_description ?? '').toLowerCase().trim();
  const f = found.get(num) ?? { who: new Set(), how: new Set() };
  if (type === 'who' && WHO[desc]) f.who.add(WHO[desc]);
  if (type === 'how' && HOW[desc]) f.how.add(HOW[desc]);
  found.set(num, f);
}
const order = (map) => [...new Set(Object.values(map))];
const sortBy = (list, set) => list.filter((x) => set.has(x));
let n = 0;
for (const o of data.organisations) {
  if (o.type !== 'charity' || o.whoHowEdited) continue;
  const f = found.get(String(o.number));
  if (!f) continue;
  o.who = sortBy(order(WHO), f.who);
  o.how = sortBy(order(HOW), f.how);
  o.whoHowSource = 'register';
  n++;
}
// The chip lists: register labels first, then any keyword-only labels still used by CICs.
const used = (k) => new Set(data.organisations.flatMap((o) => o[k] ?? []));
data.who = [...order(WHO), ...(data.who ?? []).filter((x) => !order(WHO).includes(x))].filter((x) => used('who').has(x));
data.how = [...order(HOW), ...(data.how ?? []).filter((x) => !order(HOW).includes(x))].filter((x) => used('how').has(x));
data.classifiedAt = new Date().toISOString().slice(0, 10);
fs.writeFileSync(dataFile, `${JSON.stringify(data, null, 2)}\n`);
console.log(`Register classifications applied to ${n} of ${wanted.size} charities.`);
if (n === 0) { console.error('No charity matched: has the extract format changed?'); process.exit(1); }
