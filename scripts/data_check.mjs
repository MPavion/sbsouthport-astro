// Weekly listing data check. Run by .github/workflows/data-check.yml (or by hand: node scripts/data_check.mjs).
//  1. Safe fixes are written to the listing files: odd characters from the 2024 import, "&" lost
//     from names, and exact duplicates (same name and address) hidden with "duplicateOf" set,
//     so their old addresses redirect to the listing kept. The workflow puts these in a pull request.
//  2. Things a person should check go to Martin's brain as to-dos (BRAIN_MCP_URL + BRAIN_MCP_TOKEN),
//     at most MAX_TODOS new ones a run, never the same one twice (src/data/data-check-sent.json).
// Writes data-check-report.md (pull request text) and data-check-summary.md (job summary).
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fixListing, findProblems } from './lib/data-check.mjs';
import { brainClient } from './lib/brain.mjs';

const root = new URL('../', import.meta.url).pathname;
const dir = join(root, 'src/content/listings');
const site = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8'));
const origin = site.siteUrl.replace(/\/$/, '');
const sentPath = join(root, 'src/data/data-check-sent.json');
const MAX_TODOS = Number(process.env.MAX_TODOS ?? 15);
const today = new Date().toISOString().slice(0, 10);

const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const listings = files.map((f) => ({ id: f.slice(0, -5), file: join(dir, f), raw: readFileSync(join(dir, f), 'utf8') }))
  .map((l) => ({ ...l, data: JSON.parse(l.raw) }));
const write = (l) => writeFileSync(l.file, JSON.stringify(l.data, null, 2) + '\n');

// 1. Safe fixes.
const fixed = [];
for (const l of listings) {
  if (l.data.status !== 'live') continue;
  const changes = fixListing(l.data);
  if (changes.length) { fixed.push({ id: l.id, name: l.data.name, changes }); write(l); }
}
const { duplicates, suggestions } = findProblems(listings);
const byId = new Map(listings.map((l) => [l.id, l]));
for (const dup of duplicates) {
  for (const id of dup.hide) {
    const l = byId.get(id);
    Object.assign(l.data, { status: 'hidden', duplicateOf: dup.keep });
    write(l);
  }
}

// 2. Suggestions to the brain.
const sent = existsSync(sentPath) ? JSON.parse(readFileSync(sentPath, 'utf8')) : {};
const fresh = suggestions.filter((s) => !sent[s.key]);
const link = (id) => `[${byId.get(id)?.data.name ?? id}](${origin}/listing/${id}/) ([edit](${origin}/keystatic/branch/main/collection/listings/item/${id}))`;
let posted = 0;
const url = process.env.BRAIN_MCP_URL;
const token = process.env.BRAIN_MCP_TOKEN;
if (url && token && fresh.length) {
  const brain = brainClient(url, token);
  for (const s of fresh.slice(0, MAX_TODOS)) {
    await brain.call('create-item', {
      type: 'task',
      title: `${site.siteName}: ${s.title}`,
      body_md: `${s.body}\n\n${s.ids.map((id) => `- ${link(id)}`).join('\n')}\n\nFrom the weekly data check (${today}).`,
      tags: ['sbsouthport', 'data-check'],
      source_name: `${site.siteName} weekly data check`,
    });
    sent[s.key] = today;
    posted++;
  }
  writeFileSync(sentPath, JSON.stringify(Object.fromEntries(Object.entries(sent).sort()), null, 2) + '\n');
}

// Reports.
const lines = [`Weekly data check, ${today}.`, ''];
if (duplicates.length) {
  lines.push(`## Duplicates hidden (${duplicates.reduce((n, d) => n + d.hide.length, 0)})`, 'Same name and same address. The fuller listing is kept; the others are hidden and their pages redirect to it.', '');
  for (const d of duplicates) lines.push(`- Kept ${link(d.keep)}; hid ${d.hide.map((id) => `\`${id}\``).join(', ')}`);
  lines.push('');
}
if (fixed.length) {
  lines.push(`## Names and characters fixed (${fixed.length})`, '');
  for (const f of fixed) lines.push(`- \`${f.id}\`: ${f.changes.join('; ')}`);
  lines.push('');
}
if (!duplicates.length && !fixed.length) lines.push('No safe fixes this week.', '');
const summary = [
  ...lines,
  `## To check (${suggestions.length} found, ${fresh.length} not sent before, ${posted} sent to the brain this run)`,
  ...(!url || !token ? ['', 'BRAIN_MCP_URL or BRAIN_MCP_TOKEN is not set, so nothing was sent to the brain.'] : []),
  '', ...fresh.slice(0, 40).map((s) => `- ${s.title}`),
];
writeFileSync(join(root, 'data-check-report.md'), lines.join('\n') + '\n');
writeFileSync(join(root, 'data-check-summary.md'), summary.join('\n') + '\n');
console.log(`Fixed ${fixed.length}, duplicates hidden ${duplicates.reduce((n, d) => n + d.hide.length, 0)}, suggestions ${suggestions.length} (${fresh.length} new, ${posted} sent).`);
