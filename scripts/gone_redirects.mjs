// Sends addresses that no longer have a page to the nearest useful page, so links and search
// results pointing at the old site keep working (301s keep the search ranking).
//  - a closed or hidden listing  -> its first category that still has a page, else /categories/
//  - a category with no live listings -> /categories/
// Runs after `astro build` and appends to dist/_redirects, so it follows the data on every build
// (a listing closed next month gets its redirect automatically).
import { readdirSync, readFileSync, appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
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
  // A duplicate goes to the listing it repeats (set by scripts/data_check.mjs).
  if (d.duplicateOf && has(`/listing/${d.duplicateOf}/`)) { add(`/listing/${slug}/`, `/listing/${d.duplicateOf}/`); continue; }
  const cat = (d.categories ?? []).find((c) => c && has(`/listing-category/${c}/`));
  add(`/listing/${slug}/`, cat ? `/listing-category/${cat}/` : '/categories/');
}
for (const f of readdirSync(join(root, 'src/content/categories')).filter((n) => n.endsWith('.json'))) {
  const id = f.replace(/\.json$/, '');
  const into = JSON.parse(readFileSync(join(root, 'src/content/categories', f), 'utf8')).mergedInto;
  add(`/listing-category/${id}/`, into && has(`/listing-category/${into}/`) ? `/listing-category/${into}/` : '/categories/');
}
if (lines.length) appendFileSync(join(dist, '_redirects'), `\n# Closed listings and empty categories (added at build time by scripts/gone_redirects.mjs)\n${lines.join('\n')}\n`);
// Cloudflare Pages only honours about the first 100 lines of _redirects in practice (seen live on
// 2026-12-13: line 101 onwards was ignored), so every fixed one-to-one rule becomes a tiny HTML page
// instead: an instant meta refresh plus a canonical link, which Google treats as a permanent redirect.
// Only wildcard rules (with * or :name) stay in _redirects.
const site = JSON.parse(readFileSync(join(root, 'site.config.json'), 'utf8')).siteUrl.replace(/\/$/, '');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const keep = [];
let pages = 0;
for (const line of readFileSync(join(dist, '_redirects'), 'utf8').split('\n')) {
  const [from, to] = line.trim().split(/\s+/);
  if (!from || from.startsWith('#') || /[*:]/.test(from) || !from.startsWith('/') || has(from)) {
    keep.push(line);
    continue;
  }
  const dir = join(dist, decodeURIComponent(from));
  mkdirSync(dir, { recursive: true });
  const abs = to.startsWith('http') ? to : site + to;
  writeFileSync(
    join(dir, 'index.html'),
    `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>Moved</title><meta http-equiv="refresh" content="0;url=${esc(to)}"><link rel="canonical" href="${esc(abs)}"><meta name="robots" content="noindex"></head><body><p>This page has moved: <a href="${esc(to)}">${esc(abs)}</a></p></body></html>\n`
  );
  pages++;
}
writeFileSync(join(dist, '_redirects'), keep.join('\n'));
const wild = keep.filter((l) => l.trim() && !l.startsWith('#')).length;
console.log(`redirects: ${lines.length} added at build; ${pages} written as redirect pages; ${wild} wildcard rules left in _redirects (keep under 100)`);
if (wild > 90) console.warn('WARNING: close to the ~100 rule limit Cloudflare Pages honours in _redirects');
