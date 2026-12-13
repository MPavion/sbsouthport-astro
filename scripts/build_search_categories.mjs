// Writes src/data/search-categories.json: every category with at least one live listing
// (id, name, count). Only /api/suggest reads it, to give the AI the list to choose from.
// Runs before every dev and build.
import fs from 'node:fs';
import path from 'node:path';
import { slug } from 'github-slugger';

const catDir = 'src/content/categories';
const listDir = 'src/content/listings';
const out = 'src/data/search-categories.json';

const names = new Map();
for (const f of fs.readdirSync(catDir).filter((f) => f.endsWith('.json'))) {
  const d = JSON.parse(fs.readFileSync(path.join(catDir, f), 'utf8'));
  names.set(slug(f.slice(0, -5)), d.name);
}
const counts = new Map();
for (const f of fs.readdirSync(listDir).filter((f) => f.endsWith('.json'))) {
  const d = JSON.parse(fs.readFileSync(path.join(listDir, f), 'utf8'));
  if ((d.status ?? 'live') !== 'live') continue;
  for (const c of d.categories ?? []) if (c && names.has(c)) counts.set(c, (counts.get(c) ?? 0) + 1);
}
const list = [...counts].map(([id, count]) => ({ id, name: names.get(id), count })).sort((a, b) => a.name.localeCompare(b.name));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(list) + '\n');
console.log(`search-categories: ${list.length} categories for AI search help`);
