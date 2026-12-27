// Removes every page marked noindex (claim forms, thank-you pages, search, setup, past events...)
// from the built sitemap, so the sitemap only lists pages we want in search results.
// Runs after `astro build`, reading the built HTML, so it never drifts from the pages themselves.
// Also removes addresses that _redirects sends elsewhere, and the sign-in pages robots.txt blocks:
// Google reports both as sitemap pages it cannot index.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
const dist = new URL('../dist/', import.meta.url).pathname;
const skip = new Set(['_astro', 'pagefind', 'keystatic', '_worker.js']);
const noindex = new Set();
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.html')) {
      const html = readFileSync(p, 'utf8');
      if (/<meta name="robots" content="noindex/.test(html) || /http-equiv="refresh"/.test(html)) {
        noindex.add('/' + relative(dist, p).split(sep).join('/').replace(/index\.html$/, ''));
      }
    }
  }
};
walk(dist);
const redirected = new Set(
  readFileSync(join(dist, '_redirects'), 'utf8').split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((from) => from.startsWith('/') && !/[*:]/.test(from))
);
const PRIVATE = ['/admin/', '/account/', '/sponsor-stats/'];
const unwanted = (path) => noindex.has(path) || redirected.has(path) || PRIVATE.some((p) => path.startsWith(p));
let removed = 0;
for (const f of readdirSync(dist).filter((n) => /^sitemap-\d+\.xml$/.test(n))) {
  const xml = readFileSync(join(dist, f), 'utf8');
  const kept = xml.replace(/<url><loc>https?:\/\/[^/<]+(\/[^<]*)<\/loc>.*?<\/url>/g, (m, path) => (unwanted(path) ? (removed++, '') : m));
  writeFileSync(join(dist, f), kept);
}
console.log(`sitemap: removed ${removed} noindex, redirected and sign-in pages`);
