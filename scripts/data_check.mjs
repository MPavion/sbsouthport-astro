// Weekly listing data check. Run by .github/workflows/data-check.yml (or by hand: node scripts/data_check.mjs).
// Fixes are applied straight to the listing files and each one is logged in src/data/data-check-log.json
// with the old value. In the admin (Directory > Data check log) ticking "Undo" on an entry puts the old
// value back on the next run, and the check never makes that change again.
// Writes data-check-summary.md for the job summary.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { textFixes, findFixes } from './lib/data-check.mjs';

const root = new URL('../', import.meta.url).pathname;
const dir = join(root, 'src/content/listings');
const logPath = join(root, 'src/data/data-check-log.json');
const today = new Date().toISOString().slice(0, 10);
const MAX_LOG = 2000;

const listings = readdirSync(dir).filter((f) => f.endsWith('.json'))
  .map((f) => ({ id: f.slice(0, -5), file: join(dir, f), data: JSON.parse(readFileSync(join(dir, f), 'utf8')) }));
const byId = new Map(listings.map((l) => [l.id, l]));
const dirty = new Set();
const log = existsSync(logPath) ? JSON.parse(readFileSync(logPath, 'utf8')) : { entries: [] };
log.entries ??= [];
const show = (v) => (v === undefined || v === null ? '' : String(v));

// 1. Undo what the admin ticked, and remember not to make those changes again.
let undone = 0;
for (const e of log.entries) {
  if (!e.undo || e.undone) continue;
  const l = byId.get(e.listing);
  if (l && show(l.data[e.field]) === show(e.after)) {
    if (e.before === '' && e.field === 'duplicateOf') delete l.data[e.field];
    else l.data[e.field] = Array.isArray(l.data[e.field]) ? e.before.split(',').filter(Boolean) : e.before;
    dirty.add(l.id);
  }
  e.undone = today;
  undone++;
}
const blocked = new Set(log.entries.filter((e) => e.undo).map((e) => `${e.listing}|${e.field}`));

// 2. Fix and log.
const added = [];
const apply = (l, field, after, reason) => {
  if (blocked.has(`${l.id}|${field}`) || show(l.data[field]) === show(after)) return false;
  added.push({ date: today, listing: l.id, name: l.data.name, field, before: show(l.data[field]), after: show(after), reason, undo: false });
  l.data[field] = after;
  dirty.add(l.id);
  return true;
};
for (const l of listings) {
  if (l.data.status !== 'live') continue;
  for (const f of textFixes(l.data)) apply(l, f.field, f.after, f.reason);
}
for (const f of findFixes(listings)) {
  const l = byId.get(f.id);
  // A duplicate is only hidden when both fields can change (neither was undone before).
  if (Object.keys(f.set).some((k) => blocked.has(`${l.id}|${k}`))) continue;
  for (const [k, v] of Object.entries(f.set)) apply(l, k, v, f.reason);
}

for (const id of dirty) { const l = byId.get(id); writeFileSync(l.file, JSON.stringify(l.data, null, 2) + '\n'); }
log.entries = [...added, ...log.entries].slice(0, MAX_LOG);
writeFileSync(logPath, JSON.stringify(log, null, 2) + '\n');

const counts = {};
for (const a of added) counts[a.reason.replace(/ \(.*$/, '').replace(/^Duplicate of .*/, 'Duplicate hidden')] = (counts[a.reason.replace(/ \(.*$/, '').replace(/^Duplicate of .*/, 'Duplicate hidden')] ?? 0) + 1;
const summary = [`Data check ${today}: ${added.length} changes, ${undone} undone.`, '', ...Object.entries(counts).map(([k, n]) => `- ${k}: ${n}`)];
writeFileSync(join(root, 'data-check-summary.md'), summary.join('\n') + '\n');
console.log(summary.join('\n'));
