// Saves the town news headlines into src/data/news-snapshot.json, which the site builds from.
//
// Run by .github/workflows/news-headlines.yml a few times a day. It reads the FreshRSS feed in the
// repository secret NEWS_FEED_URL. Only headline, link, date, source name and the source's own
// picture address are saved (never article text), so the feed address and its token stay secret
// while the headlines themselves are public anyway.
//
// Why not read the feed during the Cloudflare build? Since wrangler.toml was added (Workers AI),
// Cloudflare Pages only passes wrangler.toml [vars] to the build, and dashboard secrets reach the
// running site only, so the build could no longer see NEWS_FEED_URL and showed old headlines.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseFeed, tidy } from '../src/lib/newsFeed.mjs';

const FILE = new URL('../src/data/news-snapshot.json', import.meta.url);
const site = JSON.parse(readFileSync(new URL('../site.config.json', import.meta.url), 'utf8'));
const cfg = site.news ?? {};

const url = process.env.NEWS_FEED_URL;
if (!url) { console.log('NEWS_FEED_URL not set, nothing to do'); process.exit(0); }

const u = new URL(url);
if (!u.searchParams.has('nb')) u.searchParams.set('nb', '150'); // FreshRSS: how many items
const res = await fetch(u, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': `${site.siteName} news headlines` } });
if (!res.ok) throw new Error(`Feed answered HTTP ${res.status}`);
const items = tidy(parseFeed(await res.text(), cfg), cfg).map(({ image, ...i }) => (image ? { ...i, image } : i));
if (items.length < 3) throw new Error(`Feed had only ${items.length} usable headlines; keeping the saved ones`);

const before = readFileSync(FILE, 'utf8');
const after = JSON.stringify(items, null, 1) + '\n';
if (before === after) console.log('Headlines unchanged');
else {
  writeFileSync(FILE, after);
  console.log(`Saved ${items.length} headlines, newest ${items[0].date.slice(0, 10)}: ${items[0].title}`);
}
