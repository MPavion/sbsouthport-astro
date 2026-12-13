// Sends addresses that no longer have a page to the nearest useful page, so links and search
// results pointing at the old site keep working (301s keep the search ranking).
//  - a closed or hidden listing  -> its first category that still has a page, else /categories/
//  - a category with no live listings -> /categories/
// Runs after `astro build` and appends to dist/_redirects, so it follows the data on every build
// (a listing closed next month gets its redirect automatically).
// Cloudflare Pages reads at most 2,000 fixed and 100 wildcard rules: we warn when close.
import { readdirSync, readFileSync, appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const root = new URL('../', import.meta.url).pathname;
const dist = join(root, 'dist');
const has = (path) => existsSync(join(dist, path, 'index.html'));
const existing = new Set(
  readFileSync(join(dist, '_redirects'), 'utf8').split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((s) => s && !s.startsWith('#'))
);
const lines = [];
const add = (from, to) => {
  if (existing.has(from) || has(from)) return;
  existing.add(from);
  lines.push(`${from} ${to} 301`);
};
const listingsDir = join(root, 'src/content/listings');
for (const f of readdirSync(listingsDir).filter((n) => n.endsWith('.json'))) {
  const slug = f.replace(/\.json$/, '');
  const d = JSON.parse(readFileSync(join(listingsDir, f), 'utf8'));
  if (d.status === 'live') continue;
  const cat = (d.categories ?? []).find((c) => c && has(`/listing-category/${c}/`));
  add(`/listing/${slug}/`, cat ? `/listing-category/${cat}/` : '/categories/');
}
for (const f of readdirSync(join(root, 'src/content/categories')).filter((n) => n.endsWith('.json'))) {
  add(`/listing-category/${f.replace(/\.json$/, '')}/`, '/categories/');
}
if (lines.length) appendFileSync(join(dist, '_redirects'), `\n# Closed listings and empty categories (added at build time by scripts/gone_redirects.mjs)\n${lines.join('\n')}\n`);
const all = readFileSync(join(dist, '_redirects'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
const wild = all.filter((l) => /[*:]/.test(l.split(/\s+/)[0])).length;
console.log(`redirects: added ${lines.length}; total ${all.length - wild} fixed (limit 2000), ${wild} wildcard (limit 100)`);
if (all.length - wild > 1900 || wild > 95) console.warn('WARNING: close to the Cloudflare Pages _redirects limit; move old rules to a Bulk Redirect list');
