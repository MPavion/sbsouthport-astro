// One-off: convert WordPress posts (REST dump) to Markdoc files.
// Usage: node scripts/import_posts.mjs /path/to/export/posts.json
import fs from 'node:fs';
import TurndownService from 'turndown';
const posts = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-' });
td.remove(['script', 'style', 'iframe']);
const dec = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&hellip;/g, '…');
const reserved = new Set(['about', 'add-business', 'categories', 'claim', 'contact', 'listing', 'listing-category', 'map', 'news', 'privacy', 'search', 'terms', 'thanks', 'keystatic', 'api']);
fs.mkdirSync('src/content/posts', { recursive: true });
let n = 0;
for (const p of posts) {
  if (reserved.has(p.slug)) continue;
  const html = p.content.rendered;
  const src = '';
  let body = td.turndown(html).replace(/\{%/g, '{\\%');
  const excerpt = dec(p.excerpt.rendered.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim().slice(0, 300);
  const fm = [
    '---',
    `title: ${JSON.stringify(dec(p.title.rendered))}`,
    `date: ${p.date.slice(0, 10)}`,
    `excerpt: ${JSON.stringify(excerpt)}`,
    ...(src ? [`sourceUrl: ${JSON.stringify(src)}`] : []),
    'draft: false',
    '---',
  ].join('\n');
  fs.writeFileSync(`src/content/posts/${p.slug}.mdoc`, `${fm}\n${body}\n`);
  n++;
}
console.log(`${n} posts written`);
