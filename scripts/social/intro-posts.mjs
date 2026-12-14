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
import { art, artNameFor } from '../../src/lib/categoryArt.ts';
import { areaFor } from '../../src/lib/listing-filters.mjs';

// Two folders up from this file, or the working folder when the site build has bundled it.
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ROOT = fs.existsSync(path.join(HERE, 'site.config.json')) ? HERE : process.cwd();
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
    if (!d.categories?.length || !/\p{L}{2}/u.test(d.name || '')) continue;
    if (/^%|[\u0080-\u009f]/.test(slug + d.name)) continue; // garbled imports: fix the name first
    rows.push({ slug, d });
  }
  return rows.sort((a, b) => a.d.enrichedAt.localeCompare(b.d.enrichedAt) || a.slug.localeCompare(b.slug));
}

// Categories whose names are stored as plurals, with the word for one business.
const ONE = { bars: 'bar', cafes: 'café', hotels: 'hotel', restaurants: 'restaurant', attractions: 'attraction',
  doctor: 'doctor', therapists: 'therapist', cleaners: 'cleaner', 'travel-agents': 'travel agent',
  'lawyers-solicitors': 'solicitor', 'coffee-shops': 'coffee shop', museums: 'museum or gallery', 'watch-repairs': 'watch repairer' };

export function postFor({ slug, d }) {
  const cat = categoryName(d.categories[0]);
  const one = ONE[d.categories[0]] ?? (/[^s]s$/i.test(cat) ? '' : lowerCat(cat));
  const catLower = one || lowerCat(cat);
  const isA = one ? `${aOrAn(one)} ${one}` : `listed under ${lowerCat(cat)}`;
  const lookingFor = one ? `${aOrAn(one)} ${one}` : lowerCat(cat);
  const area = d.registeredOfficeOnly || d.basedIn ? '' : areaFor(d, config.areas);
  const where = !area || area === town ? town : /centre$/i.test(area) ? `${town} ${area.toLowerCase()}` : `${area}, ${town}`;
  const hasHours = Object.values(d.hours || {}).some(Boolean);
  const bits = [d.phone || d.mobile ? 'phone number' : '', d.website ? 'website' : '', hasHours ? 'opening hours' : ''].filter(Boolean);
  const details = bits.length ? `Their ${listWords(bits)} ${bits.length > 1 ? 'are' : 'is'}` : 'Their details are';
  const url = `${SITE}/listing/${slug}/`;
  const name = d.name.trim();

  const templates = [
    `Say hello to ${name}, ${isA} in ${where}.\n\n${details} on SB ${town}: ${url}`,
    `Looking for ${lookingFor} in ${where}? ${name} is listed on SB ${town}, with ${hasHours ? 'contact details and opening hours' : 'their contact details'} in one place.\n\n${url}`,
    `Another local business for your list: ${name} (${catLower}, ${where}).\n\nSee their SB ${town} listing: ${url}`,
    `${name} is ${isA} in ${where}, and you'll find them on SB ${town}.\n\nHow to get in touch: ${url}`,
  ];
  const owner = `If it's your business, you can claim the listing for free from that page and keep it up to date.`;
  const tags = [`#${town}`, `#${tag(town)}Business`, `#${tag(cat)}`].filter((t, i, a) => t.length > 2 && a.indexOf(t) === i);

  const caption = `${templates[hash(slug) % templates.length]}\n\n${owner}\n\n${tags.join(' ')}`;
  return { slug, name, category: one ? one[0].toUpperCase() + one.slice(1) : cat, area: where, url, caption, art: artNameFor(d.categories[0]) };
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

// Colourways: times of day on the front. Each card gets one by hash, so the feed varies.
const WAYS = {
  morning: { sky: c.sky, sun: c.sun, card: c.background, band: c.button, sea: c.primary, deep: c.primaryDark, text: '#1b2a38', sub: c.primaryDark },
  sunset: { sky: '#f6c99a', sun: '#f08a5d', card: '#fff6e2', band: c.primaryDark, sea: '#2a6f8f', deep: '#1b3f5a', text: '#1b2a38', sub: '#8a3a22' },
  tide: { sky: c.primary, sun: c.sun, card: '#fff6e2', band: c.button, sea: c.primaryDark, deep: '#0a3550', text: '#1b2a38', sub: c.primaryDark },
};

function nameBlock(name, x, y, width, anchor, big, small) {
  let size = big;
  let lines = wrap(name, size, width, 2);
  if (lines.some((l) => l.endsWith('…')) || (lines.length > 1 && name.length > 34)) { size = small; lines = wrap(name, size, width, 3); }
  const tsp = lines.map((l, i) => `<tspan x="${x}" dy="${i ? size * 1.08 : 0}">${esc(l)}</tspan>`).join('');
  return { size, lines, svg: (fill) => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Bricolage Grotesque" font-size="${size}" fill="${fill}">${tsp}</text>`, bottom: y + (lines.length - 1) * size * 1.08 };
}

const gulls = (x, y, s = 1) => `<g fill="none" stroke="#1b2a38" stroke-width="${5 / s}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${x} ${y}) scale(${s})"><path d="M0 52q24-22 44 0 20-22 44 0"/><path d="M112 0q16-14 30 0 14-14 30 0"/></g>`;
const waves = (w, top) => `<path d="M0 ${top} ${Array.from({ length: 12 }, () => 'q45-30 90 0').join(' ')} V1080H0Z" fill="${w.sea}"/><path d="M0 ${top + 45} ${Array.from({ length: 12 }, () => 'q45-24 90 0').join(' ')} V1080H0Z" fill="${w.deep}"/>`;
const footer = (label) => `<text x="70" y="1043" font-family="Bricolage Grotesque" font-size="40" fill="#ffffff">${esc(config.logoFirst)} <tspan fill="${c.highlight}">${esc(config.logoSecond)}</tspan></text>
  <text x="1010" y="1043" text-anchor="end" font-family="Bricolage Grotesque" font-size="30" fill="#ffffff">${label}</text>`;
const scallops = (x, y, n, gap, r, fill) => `<g fill="${fill}">${Array.from({ length: n }, (_, i) => `<circle cx="${x + i * gap}" cy="${y}" r="${r}"/>`).join('')}</g>`;
const LABELS = ['Now listed', 'Local business', `Find it on SB ${town}`];

// Layout 1: a pier-kiosk card in the sky, drawing above the name.
function kiosk(post, w, ill, label) {
  const n = nameBlock(post.name, 540, 690, 900, 'middle', 84, 66);
  const sub = esc(`${post.category} · ${post.area}`);
  return `<rect width="1080" height="1080" fill="${w.sky}"/>
  <circle cx="905" cy="150" r="74" fill="${w.sun}"/>${gulls(150, 118)}
  <rect x="70" y="250" width="940" height="640" rx="28" fill="${w.card}" stroke="#1b2a38" stroke-width="5"/>
  <path d="M70 286 q0-36 36-36 h868 q36 0 36 36 v14 H70Z" fill="${w.band}"/>${scallops(92, 300, 24, 39, 13, w.card)}
  <svg x="390" y="330" width="300" height="300" viewBox="0 0 64 64">${ill}</svg>
  ${n.svg(w.text)}
  <text x="540" y="${n.bottom + 72}" text-anchor="middle" font-family="Bricolage Grotesque" font-size="${sub.length > 46 ? 32 : 38}" fill="${w.sub}">${sub}</text>
  ${waves(w, 940)}${footer(label)}`;
}

// Layout 2: a beach hut. Striped awning, drawing in the doorway, name on the board below.
function beachHut(post, w, ill, label) {
  const stripes = Array.from({ length: 10 }, (_, i) => `<path d="M${190 + i * 70} 230h35l${i < 5 ? -10 : 10} 120h-35Z" fill="${i % 2 ? w.card : w.band}"/>`).join('');
  const n = nameBlock(post.name, 540, 745, 860, 'middle', 76, 60);
  const sub = esc(`${post.category} · ${post.area}`);
  return `<rect width="1080" height="1080" fill="${w.sky}"/>
  <circle cx="170" cy="140" r="64" fill="${w.sun}"/>${gulls(700, 90, 0.9)}
  <path d="M150 230 540 110 930 230Z" fill="${w.band}" stroke="#1b2a38" stroke-width="5" stroke-linejoin="round"/>
  <rect x="190" y="230" width="700" height="430" fill="${w.card}" stroke="#1b2a38" stroke-width="5"/>
  ${stripes}<path d="M190 350h700" stroke="#1b2a38" stroke-width="5"/>
  <svg x="400" y="370" width="280" height="280" viewBox="0 0 64 64">${ill}</svg>
  <rect x="80" y="${660}" width="920" height="${n.bottom - 660 + 120}" rx="20" fill="#ffffff" stroke="#1b2a38" stroke-width="5"/>
  ${n.svg(w.text)}
  <text x="540" y="${n.bottom + 64}" text-anchor="middle" font-family="Bricolage Grotesque" font-size="${sub.length > 46 ? 30 : 36}" fill="${w.sub}">${sub}</text>
  <path d="M0 ${Math.max(n.bottom + 150, 900)} h1080 V1080H0Z" fill="#e6c98f"/>
  ${waves(w, Math.max(n.bottom + 175, 950))}${footer(label)}`;
}

// Layout 3: a seafront postcard. Drawing in a stamp on the right, name written on the left.
function postcard(post, w, ill, label) {
  const n = nameBlock(post.name, 110, 470, 540, 'start', 80, 60);
  const sub = wrap(`${post.category} · ${post.area}`, 38, 540, 2).map((l, i) => `<tspan x="110" dy="${i ? 44 : 0}">${esc(l)}</tspan>`).join('');
  return `<rect width="1080" height="1080" fill="${w.sky}"/>${gulls(760, 70, 0.8)}
  <g transform="rotate(-2 540 540)">
  <rect x="60" y="200" width="960" height="680" rx="12" fill="${w.card}" stroke="#1b2a38" stroke-width="5"/>
  <text x="110" y="300" font-family="Bricolage Grotesque" font-size="40" fill="${w.band}">Greetings from ${esc(town)}</text>
  <path d="M110 330h520" stroke="${w.band}" stroke-width="5" stroke-linecap="round"/>
  ${n.svg(w.text)}
   <text x="110" y="${n.bottom + 80}" font-family="Bricolage Grotesque" font-size="38" fill="${w.sub}">${sub}</text>
  <path d="M680 260v560" stroke="#1b2a38" stroke-width="3" stroke-dasharray="4 10" stroke-linecap="round"/>
  <rect x="720" y="250" width="250" height="300" fill="#ffffff" stroke="${w.band}" stroke-width="10" stroke-dasharray="2 14" stroke-linecap="round"/>
  <rect x="740" y="270" width="210" height="260" fill="${w === WAYS.tide ? c.sky : w.sky}"/>
  <svg x="755" y="310" width="180" height="180" viewBox="0 0 64 64">${ill}</svg>
  <g opacity="0.65" fill="none" stroke="${w.sub}" stroke-width="4"><circle cx="845" cy="680" r="80"/><circle cx="845" cy="680" r="62"/>
  <path d="M700 650q20-12 40 0t40 0M700 690q20-12 40 0t40 0M700 730q20-12 40 0t40 0"/></g>
  <text x="845" y="676" text-anchor="middle" font-family="Bricolage Grotesque" font-size="22" fill="${w.sub}" opacity="0.8">${esc(config.logoFirst)}</text>
  <text x="845" y="704" text-anchor="middle" font-family="Bricolage Grotesque" font-size="20" fill="${w.sub}" opacity="0.8">${esc(config.logoSecond.toUpperCase())}</text>
  </g>${waves(w, 940)}${footer(label)}`;
}

const LAYOUTS = { kiosk, beachHut, postcard };

/** Everything another tool (YEUK Marketing) needs to draw these cards itself. */
export function feedBrand() {
  return { siteName: config.siteName, town, logoFirst: config.logoFirst, logoSecond: config.logoSecond, colours: c, artCss: ART_CSS };
}

/** The drawing's inner SVG (64x64 viewBox), for the feed. */
export function artInner(name) {
  return art(name).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
}

/** Picks layout, colourway and footer label from the slug, so a card never changes. */
export function cardSvg(post, { layout, way } = {}) {
  const h = hash(post.slug);
  const L = layout || Object.keys(LAYOUTS)[h % 3];
  const W = way || Object.keys(WAYS)[Math.floor(h / 3) % 3];
  const ill = art(post.art).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
  <style>${ART_CSS}</style>${LAYOUTS[L](post, WAYS[W], ill, LABELS[Math.floor(h / 9) % LABELS.length])}</svg>`;
}

export async function cardPng(post, opts) {
  const lib = '@resvg/resvg-js'; // a variable keeps the site build from bundling the native module
  const { Resvg } = await import(/* @vite-ignore */ lib);
  return new Resvg(cardSvg(post, opts), {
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
  for (const p of posts) fs.writeFileSync(path.join(out, `${p.slug}.png`), await cardPng(p));
  fs.writeFileSync(path.join(out, 'posts.json'), JSON.stringify(posts, null, 2));
  console.log(`${all.length} eligible listings; wrote ${posts.length} posts to ${out}`);
  for (const p of posts) console.log(`\n--- ${p.slug}\n${p.caption}`);
}
