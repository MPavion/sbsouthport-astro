// Introduction posts for listings: one per live, enriched listing, as a caption and a
// 1080x1080 card with the category's hand-drawn picture on a seaside background.
// No AI calls: captions come from a few templates, picked by a hash of the slug so a
// listing always gets the same wording.
//
//   node scripts/social/intro-posts.mjs --sample 5 --out /tmp/social      (preview)
//   node scripts/social/intro-posts.mjs --next 3 --out /tmp/social        (next unposted)
//
// Posted slugs are kept in src/data/social-posted.json so nothing is introduced twice.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { art, artNameFor } from '../../src/lib/categoryArt.ts';
import { areaFor } from '../../src/lib/listing-filters.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const FONT = path.join(ROOT, 'scripts/social/fonts/BricolageGrotesque.ttf');
const POSTED = path.join(ROOT, 'src/data/social-posted.json');
// The site's public address. Until the domain moves to the new site, set SOCIAL_SITE_URL.
const SITE = (process.env.SOCIAL_SITE_URL || config.siteUrl).replace(/\/$/, '');

const c = config.colours;
const town = config.town;

function readJsonDir(dir) {
  const out = new Map();
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    out.set(f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  }
  return out;
}

const categories = readJsonDir(path.join(ROOT, 'src/content/categories'));

export function categoryName(id) {
  return categories.get(id)?.name || id.replace(/-/g, ' ').replace(/^./, (m) => m.toUpperCase());
}

function hash(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

const aOrAn = (w) => (/^[aeiou]/i.test(w) && !/^(uni|eu|one|use)/i.test(w) ? 'an' : 'a');
// Lower-case a category name but keep acronyms (MOT, NHS) and proper nouns we know of.
const lowerCat = (s) => s.split(' ').map((w) => (/^[A-Z0-9]{2,}$/.test(w) || /^(British|English|Indian|Chinese|Italian|Thai|Turkish|Japanese|Greek|Mexican|Spanish|French|Polish|Christian|Catholic|Anglican|Methodist|Baptist)$/.test(w) ? w : w.toLowerCase())).join(' ');
const listWords = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const tag = (s) => s.replace(/&/g, 'and').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
  .map((w) => w[0].toUpperCase() + w.slice(1)).join('');

/** Listings that may be introduced, oldest enrichment first. */
export function eligible() {
  const listings = readJsonDir(path.join(ROOT, 'src/content/listings'));
  const rows = [];
  for (const [slug, d] of listings) {
    if (d.status !== 'live' || !d.enrichedAt) continue;
    if (d.socialOptOut || d.messagesOptOut) continue;
    if (!d.categories?.length || !d.name?.trim()) continue;
    if (/^%|[\u0080-\u009f]/.test(slug + d.name)) continue; // garbled imports: fix the name first
    rows.push({ slug, d });
  }
  return rows.sort((a, b) => a.d.enrichedAt.localeCompare(b.d.enrichedAt) || a.slug.localeCompare(b.slug));
}

export function postFor({ slug, d }) {
  const cat = categoryName(d.categories[0]);
  const catLower = lowerCat(cat);
  const area = d.registeredOfficeOnly ? '' : areaFor(d, config.areas);
  const where = !area || area === town ? town : /centre$/i.test(area) ? `${town} ${area.toLowerCase()}` : `${area}, ${town}`;
  const hasHours = Object.values(d.hours || {}).some(Boolean);
  const bits = [d.phone || d.mobile ? 'phone number' : '', d.website ? 'website' : '', hasHours ? 'opening hours' : ''].filter(Boolean);
  const details = bits.length ? `Their ${listWords(bits)} ${bits.length > 1 ? 'are' : 'is'}` : 'Their details are';
  const url = `${SITE}/listing/${slug}/`;
  const name = d.name.trim();

  const templates = [
    `Say hello to ${name}, ${aOrAn(catLower)} ${catLower} in ${where}.\n\n${details} on SB ${town}: ${url}`,
    `Looking for ${aOrAn(catLower)} ${catLower} in ${where}? ${name} is listed on SB ${town}, with ${hasHours ? 'contact details and opening hours' : 'their contact details'} in one place.\n\n${url}`,
    `Another local business for your list: ${name} (${catLower}, ${where}).\n\nSee their SB ${town} listing: ${url}`,
    `${name} is ${aOrAn(catLower)} ${catLower} in ${where}, and you'll find them on SB ${town}.\n\nHow to get in touch: ${url}`,
  ];
  const owner = `If it's your business, you can claim the listing for free from that page and keep it up to date.`;
  const tags = [`#${town}`, `#${tag(town)}Business`, `#${tag(cat)}`].filter((t, i, a) => t.length > 2 && a.indexOf(t) === i);

  const caption = `${templates[hash(slug) % templates.length]}\n\n${owner}\n\n${tags.join(' ')}`;
  return { slug, name, category: cat, area: where, url, caption, art: artNameFor(d.categories[0]) };
}

// ---------- the card ----------

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Greedy wrap by an average glyph width; good enough for a display face. */
function wrap(text, size, maxWidth, maxLines) {
  const per = Math.floor(maxWidth / (size * 0.56));
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length > per && line) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S*$/, '') + '…';
    return kept;
  }
  return lines;
}

const ART_CSS = `
  .fl * { fill: none; stroke: none; }
  .fl .sea { fill: ${c.primary}; } .fl .sky { fill: ${c.sky}; } .fl .sand { fill: #e6c98f; }
  .fl .cream { fill: #fff6e2; } .fl .red { fill: ${c.button}; } .fl .sun { fill: ${c.sun}; }
  .fl .ale { fill: #c98a2e; } .fl .leaf { fill: #7fa65a; } .fl .ink { fill: #1b2a38; }
  .fl .nl { transform: translate(-1.6px, -1.6px); }
  .ln * { fill: none; stroke: #1b2a38; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  .ln .nl { stroke: none; }`;

export function cardSvg(post) {
  const ill = art(post.art).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  let size = 84;
  let lines = wrap(post.name, size, 900, 2);
  if (lines.some((l) => l.endsWith('…')) || lines.length > 1 && post.name.length > 34) { size = 66; lines = wrap(post.name, size, 920, 3); }
  const nameY = 690;
  const nameSvg = lines.map((l, i) => `<tspan x="540" dy="${i ? size * 1.08 : 0}">${esc(l)}</tspan>`).join('');
  const subY = nameY + (lines.length - 1) * size * 1.08 + 72;
  const sub = esc(`${post.category} · ${post.area}`);
  const subSize = sub.length > 46 ? 32 : 38;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
  <style>${ART_CSS}</style>
  <rect width="1080" height="1080" fill="${c.sky}"/>
  <circle cx="905" cy="150" r="74" fill="${c.sun}"/>
  <g fill="none" stroke="#1b2a38" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M150 170q24-22 44 0 20-22 44 0"/><path d="M262 118q16-14 30 0 14-14 30 0"/>
  </g>
  <rect x="70" y="250" width="940" height="640" rx="28" fill="${c.background}" stroke="#1b2a38" stroke-width="5"/>
  <path d="M70 286 q0-36 36-36 h868 q36 0 36 36 v14 H70Z" fill="${c.button}"/>
  <g fill="${c.background}">${Array.from({ length: 24 }, (_, i) => `<circle cx="${92 + i * 39}" cy="300" r="13"/>`).join('')}</g>
  <svg x="390" y="330" width="300" height="300" viewBox="0 0 64 64">${ill}</svg>
  <text x="540" y="${nameY}" text-anchor="middle" font-family="Bricolage Grotesque" font-size="${size}" fill="#1b2a38">${nameSvg}</text>
  <text x="540" y="${subY}" text-anchor="middle" font-family="Bricolage Grotesque" font-size="${subSize}" fill="${c.primaryDark}">${sub}</text>
  <path d="M0 940 q45-30 90 0 t90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 V1080H0Z" fill="${c.primary}"/>
  <path d="M0 985 q45-24 90 0 t90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 90 0 V1080H0Z" fill="${c.primaryDark}"/>
  <text x="70" y="1043" font-family="Bricolage Grotesque" font-size="40" fill="#ffffff">${esc(config.logoFirst)} <tspan fill="${c.highlight}">${esc(config.logoSecond)}</tspan></text>
  <text x="1010" y="1043" text-anchor="end" font-family="Bricolage Grotesque" font-size="30" fill="#ffffff">Now listed</text>
</svg>`;
}

export function cardPng(post) {
  return new Resvg(cardSvg(post), {
    font: { fontFiles: [FONT], loadSystemFonts: false, defaultFontFamily: 'Bricolage Grotesque' },
  }).render().asPng();
}

export function readPosted() {
  return fs.existsSync(POSTED) ? JSON.parse(fs.readFileSync(POSTED, 'utf8')) : {};
}

// ---------- CLI ----------

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
  const out = opt('out', '/tmp/social');
  fs.mkdirSync(out, { recursive: true });
  const all = eligible();
  let pick;
  if (opt('slugs')) pick = opt('slugs').split(',').map((s) => all.find((r) => r.slug === s)).filter(Boolean);
  else if (opt('sample')) {
    const n = Number(opt('sample'));
    const seen = new Set();
    pick = [...all].sort((a, b) => hash(a.slug) - hash(b.slug)).filter((r) => { const a = artNameFor(r.d.categories[0]); if (seen.has(a)) return false; seen.add(a); return true; }).slice(0, n);
  } else {
    const posted = readPosted();
    pick = all.filter((r) => !posted[r.slug]).slice(0, Number(opt('next', 3)));
  }
  const posts = pick.map(postFor);
  for (const p of posts) fs.writeFileSync(path.join(out, `${p.slug}.png`), cardPng(p));
  fs.writeFileSync(path.join(out, 'posts.json'), JSON.stringify(posts, null, 2));
  console.log(`${all.length} eligible listings; wrote ${posts.length} posts to ${out}`);
  for (const p of posts) console.log(`\n--- ${p.slug}\n${p.caption}`);
}
