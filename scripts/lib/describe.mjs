// Helpers for scripts/describe_listings.mjs: pull a business's own words from its website, and check
// the one-line description the AI writes from them. Plain JS so the node tests can import it.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', hellip: '…' };
export const decode = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
const clean = (s) => decode(String(s ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function meta(html, name) {
  const re = new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*>`, 'i');
  const tag = re.exec(html)?.[0];
  return tag ? clean(/content=["']([^"']*)["']/i.exec(tag)?.[1]) : '';
}

/**
 * The text the AI may use: the page title, its own summary (meta or og description) and the first
 * few paragraphs and headings. Returns '' when the page says too little to describe the business.
 */
export function websiteText(html, max = 1500) {
  if (!html) return '';
  const body = html.replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ');
  const title = clean(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(body)?.[1]);
  const summary = meta(html, 'description') || meta(html, 'og:description');
  const blocks = [...body.matchAll(/<(h1|h2|p)[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => clean(m[2]))
    .filter((t) => t.length >= 25 && !/cookie|javascript|privacy|©|copyright|all rights reserved/i.test(t));
  const text = [title && `Title: ${title}`, summary && `Summary: ${summary}`, ...blocks].filter(Boolean).join('\n');
  return text.replace(/\n/g, '').length >= 60 ? text.slice(0, max) : '';
}

const SALES = /\b(best|leading|premier|number one|no\.? ?1|top[- ]rated|award[- ]winning|unrivalled|exceptional|amazing|finest|world[- ]class|trusted|friendly|affordable|competitive|quality|professional)\b/i;

/** Tidies the AI's answer. Returns '' when it should not be used (no answer, too long, salesy, a URL...). */
export function cleanLine(raw, name = '') {
  let s = String(raw ?? '').replace(/\s+/g, ' ').trim().replace(/^["'“‘]+|["'”’]+$/g, '').trim();
  if (!s || /\bNONE\b/.test(s) || /\b(I |I'm|sorry|cannot|can't|unable|the text|the website|provided|does not appear|doesn't appear|appears to be|not clear|unclear|this business)\b/i.test(s)) return '';
  if (/https?:|www\.|@|\d{5,}/.test(s)) return '';
  if (SALES.test(s)) return '';
  const words = s.split(' ').length;
  if (words < 4 || words > 28) return '';
  if (name && s.toLowerCase() === name.toLowerCase()) return '';
  s = s[0].toUpperCase() + s.slice(1);
  return /[.!?]$/.test(s) ? s.replace(/!$/, '.') : `${s}.`;
}

export const PROMPT = (name, category, text) => [
  {
    role: 'system',
    content:
      'You write one plain sentence for a local business directory saying what a business does or sells. ' +
      'Use only facts stated in the website text. No praise or sales words (best, quality, friendly, professional, affordable), ' +
      'no prices, no phone numbers, no web addresses, no claims about experience or awards. Do not start with the business name. ' +
      'At most 20 words, British English. If the text does not say what the business does, reply NONE.',
  },
  { role: 'user', content: `Business: ${name}\nDirectory category: ${category}\nWebsite text:\n${text}` },
];
