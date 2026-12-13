// Pure helpers for town news headlines (no Astro imports, so they can be tested with plain node).

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decode(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, e) => ENTITIES[e])
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]) : '';
};
const attr = (el, name) => el.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'))?.[1]?.replace(/&amp;/g, '&');

// Only a picture the source put in its feed for this item, never one taken from the article page.
function feedImage(item) {
  const els = item.match(/<(?:media:content|media:thumbnail|enclosure)\b[^>]*>/gi) ?? [];
  for (const el of els) {
    const url = attr(el, 'url');
    const type = attr(el, 'type') ?? '';
    const medium = attr(el, 'medium') ?? '';
    if (!url || !url.startsWith('https://')) continue;
    if (/^image\//i.test(type) || medium === 'image' || /^<media:thumbnail/i.test(el) || (!type && /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url))) return url;
  }
  return undefined;
}

function sourceFor(link, title, cfg) {
  let host = '';
  try { host = new URL(link).hostname.replace(/^www\./, ''); } catch {}
  // Google News headlines end with " - Publisher".
  if (host === 'news.google.com') {
    const i = title.lastIndexOf(' - ');
    if (i > 0) return { source: title.slice(i + 3).trim(), title: title.slice(0, i).trim() };
    return { source: 'Google News', title };
  }
  const known = cfg.sources?.find((s) => host === s.host || host.endsWith('.' + s.host));
  return { source: known?.name ?? host, title };
}

/** Headlines from an RSS feed: title, link, date, source name and the feed's own picture, if any. */
export function parseFeed(xml, cfg = {}) {
  const items = [];
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const it = m[1];
    const raw = tag(it, 'title');
    const url = tag(it, 'link');
    const when = new Date(tag(it, 'pubDate') || tag(it, 'dc:date'));
    if (!raw || !/^https?:\/\//.test(url) || isNaN(when.getTime())) continue;
    const { source, title } = sourceFor(url, raw, cfg);
    items.push({ title, url, date: when.toISOString(), source, image: feedImage(it) });
  }
  return items;
}

const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Drop hidden sources, old and duplicate stories; newest first. */
export function tidy(items, cfg = {}, now = Date.now()) {
  const hide = new Set((cfg.hideSources ?? []).map((s) => s.toLowerCase()));
  const oldest = now - (cfg.maxAgeDays ?? 45) * 864e5;
  const newest = now + 864e5; // ignore dates in the future
  const shown = items.filter((i) => !hide.has(i.source.toLowerCase()) && new Date(i.date).getTime() < newest);
  // Normally only recent news; if the feed has gone quiet, still show the newest dozen rather than nothing.
  const recent = shown.filter((i) => new Date(i.date).getTime() >= oldest);
  const pool = recent.length >= 6 ? recent : [...shown].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  const out = new Map();
  for (const i of pool) {
    const key = norm(i.title);
    const prev = out.get(key);
    // The same story can arrive direct and through Google News: keep the direct link (and any picture).
    if (!prev || (prev.url.includes('news.google.com') && !i.url.includes('news.google.com'))) out.set(key, { ...i, image: i.image ?? prev?.image });
  }
  return [...out.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, cfg.maxItems ?? 120);
}

/** Most of the list any one source may fill (Martin, Dec 2026: about 60/40). */
export const MAX_SHARE = 0.6;

/**
 * Reorder newest-first headlines so that, from the top down, no source fills more than `share`
 * of the list so far (while other sources still have stories to offer). Every page of /news/
 * is then a mix, and nothing is dropped: the busiest source's extra stories move further down.
 */
export function balance(items, share = MAX_SHARE) {
  const left = [...items];
  const out = [];
  const count = new Map();
  while (left.length) {
    const n = out.length + 1;
    let i = left.findIndex((x) => ((count.get(x.source) ?? 0) + 1) / n <= share);
    if (i < 0) i = 0; // only one source left (or the first item): take the newest
    const [x] = left.splice(i, 1);
    count.set(x.source, (count.get(x.source) ?? 0) + 1);
    out.push(x);
  }
  return out;
}

/**
 * The home page row: stories with a picture first, but no source fills more than `share` of the
 * row. The rest comes from other sources (with the plain placeholder card when they have no
 * picture). Newest first.
 */
export function pickForHome(items, count = 6, share = MAX_SHARE) {
  const cap = Math.max(1, Math.round(count * share));
  const seen = new Map();
  const out = [];
  const take = (pool) => {
    for (const i of pool) {
      if (out.length >= count) return;
      if (out.includes(i) || (seen.get(i.source) ?? 0) >= cap) continue;
      seen.set(i.source, (seen.get(i.source) ?? 0) + 1);
      out.push(i);
    }
  };
  take(items.filter((i) => i.image)); // pictures first
  take(items); // then the newest from other sources
  for (const i of items) { if (out.length >= count) break; if (!out.includes(i)) out.push(i); } // too few sources
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
