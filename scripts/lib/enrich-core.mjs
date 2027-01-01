// Pure helpers for listing enrichment (no network), so they can be tested.

/** Sites that list businesses but are not the business's own website. */
export const NOT_OWN_SITE = [
  'company-information.service.gov.uk', 'companieshouse.gov.uk', 'gov.uk', 'linkedin.com', 'facebook.com',
  'instagram.com', 'twitter.com', 'x.com', 'yell.com', 'endole.co.uk', 'opencorporates.com', 'yelp.co.uk',
  'tripadvisor.co.uk', 'tripadvisor.com', 'youtube.com', 'wikipedia.org', 'trustpilot.com', 'google.com',
  'business.site', 'checkatrade.com', 'mybuilder.com', 'ratedpeople.com', 'bark.com', 'freeindex.co.uk',
];

/** Companies House company types that may be cold emailed (PECR: incorporated bodies). */
export const CH_TYPES = {
  company: ['ltd', 'llp', 'plc', 'private-limited-guarant-nsc', 'private-limited-guarant-nsc-limited-exemption',
    'private-limited-shares-section-30-exemption'],
  charity: ['charitable-incorporated-organisation', 'scottish-charitable-incorporated-organisation'],
  coop: ['registered-society-non-jurisdictional', 'industrial-and-provident-society'],
};

export function organisationTypeFor(chType, name = '', subtype = null) {
  if (subtype === 'community-interest-company' || /\b(CIC|community interest company)\b/i.test(name)) return 'cic';
  for (const [org, types] of Object.entries(CH_TYPES)) if (types.includes(chType)) return org;
  return null;
}

export function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return null; }
}

export function isOwnSite(url) {
  const h = hostOf(url);
  return !!h && !NOT_OWN_SITE.some((d) => h === d || h.endsWith('.' + d));
}

/** "TRUE POT LIMITED" and "True Pot Ltd" compare equal. */
export function normaliseName(name) {
  return String(name).toLowerCase().replace(/&/g, 'and')
    .replace(/\b(limited|ltd|llp|plc|cic|the|uk)\b/g, '').replace(/[^a-z0-9]/g, '');
}

const JUNK_EMAIL = /(example\.|sentry|wixpress|godaddy|domain\.com|yourdomain|yoursite|mysite\.com|email\.com|@sentry|\.(png|jpe?g|gif|webp|svg|css|js)$|^[0-9a-f]{16,}@)/i;
// Mailboxes never worth emailing (from Martin's Leads): no-reply, data protection, jobs, placeholders.
const NEVER_BOX = /^(noreply|no-reply|donotreply|do-not-reply|postmaster|abuse|webmaster|hostmaster|privacy|gdpr|dpo|dataprotection|jobs|careers|recruitment|vacancies|complaints|unsubscribe|example|test|user|name|email|youremail|your\.name|yourname)@/i;

/** Cloudflare "email protection" hides addresses as hex (data-cfemail="..." or /cdn-cgi/l/email-protection#...). */
export function decodeCfEmail(hex) {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length < 4) return null;
  const key = parseInt(hex.slice(0, 2), 16);
  let out = '';
  for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  return out;
}
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}/gi;

/** Emails on a page: mailto links first, then any visible addresses (incl. simple "[at]" obfuscation). */
export function emailsFromHtml(html) {
  const out = new Set();
  for (const m of html.matchAll(/(?:data-cfemail=["']|email-protection#)([0-9a-f]{4,})/gi)) {
    const v = decodeCfEmail(m[1])?.toLowerCase();
    if (v && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}$/.test(v)) out.add(v);
  }
  // schema.org data in <script type="application/ld+json"> (removed with the other scripts below)
  for (const m of html.matchAll(/<script[^>]+ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    for (const e of m[1].matchAll(/"email"\s*:\s*"(?:mailto:)?([^"\s]+@[^"\s]+)"/gi)) out.add(e[1].toLowerCase());
  }
  for (const m of html.matchAll(/href=["']mailto:([^"'?#]+)/gi)) {
    let v = m[1];
    try { v = decodeURIComponent(v); } catch {}
    v = v.trim().toLowerCase();
    if (/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}$/.test(v)) out.add(v); // skips "mailto:" with no or broken address
  }
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/\s*(\[at\]|\(at\)|\{at\}|\sat\s)\s*/gi, (m) => (/at/i.test(m) && /[\[({]/.test(m) ? '@' : m))
    .replace(/\s*(\[dot\]|\(dot\)|\{dot\})\s*/gi, '.');
  for (const m of text.matchAll(EMAIL_RE)) out.add(m[0].toLowerCase().replace(/\.$/, ''));
  return [...out].filter((e) => !JUNK_EMAIL.test(e) && !NEVER_BOX.test(e) && e.length < 80);
}

/** Pick the best address: same domain as the website first, then a role address (info@, hello@...), then any. */
export function bestEmail(emails, website) {
  if (!emails.length) return null;
  const host = hostOf(website ?? '') ?? '';
  const domain = host.split('.').slice(-3).join('.');
  const sameDomain = emails.filter((e) => host && e.includes('@') && (e.endsWith('@' + host) || e.split('@')[1].endsWith(domain)));
  const pool = sameDomain.length ? sameDomain : emails;
  const role = pool.find((e) => /^(info|hello|enquiries|enquiry|contact|office|admin|sales|bookings?|reception)@/.test(e));
  return role ?? pool[0];
}

const SOCIAL = {
  facebook: /^https?:\/\/(www\.|m\.)?facebook\.com\/(?!sharer|share|dialog|plugins|tr\b)[^"'\s<>]+/i,
  instagram: /^https?:\/\/(www\.)?instagram\.com\/(?!p\/|explore)[^"'\s<>]+/i,
  twitter: /^https?:\/\/(www\.)?(twitter|x)\.com\/(?!intent|share|home)[^"'\s<>]+/i,
  linkedin: /^https?:\/\/(\w+\.)?linkedin\.com\/(company|in)\/[^"'\s<>]+/i,
  youtube: /^https?:\/\/(www\.)?youtube\.com\/(channel|c|user|@)[^"'\s<>]*/i,
};

export function socialsFromHtml(html) {
  const found = {};
  for (const m of html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)) {
    for (const [k, re] of Object.entries(SOCIAL)) if (!found[k] && re.test(m[1])) found[k] = m[1].replace(/[?#].*$/, '');
  }
  return found;
}

/** Same-site links that probably hold contact details. */
export function contactLinks(html, base) {
  const out = new Set();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = (m[1] + ' ' + m[2].replace(/<[^>]+>/g, '')).toLowerCase();
    if (!/contact|get[ -]?in[ -]?touch|about|find[ -]us|enquir|team|our people|location/.test(label)) continue;
    try {
      const u = new URL(m[1], base);
      if (hostOf(u.href) === hostOf(base) && /^https?:$/.test(u.protocol)) out.add(u.href.split('#')[0]);
    } catch {}
  }
  // contact pages first
  return [...out].sort((a, b) => Number(!/contact|touch|enquir/i.test(a)) - Number(!/contact|touch|enquir/i.test(b))).slice(0, 4);
}

/** Usual contact page addresses, tried when the home page links to none (from Martin's Leads). */
export function likelyContactPages(base) {
  try {
    const root = new URL(base).origin;
    return ['/contact', '/contact-us', '/about', '/about-us'].map((p) => root + p);
  } catch { return []; }
}

/** Same-site privacy, terms and legal pages: a fallback place to find an email address. */
export function legalLinks(html, base) {
  const out = new Set();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = (m[1] + ' ' + m[2].replace(/<[^>]+>/g, '')).toLowerCase();
    if (!/privacy|gdpr|terms|legal|imprint|data protection/.test(label)) continue;
    try {
      const u = new URL(m[1], base);
      if (hostOf(u.href) === hostOf(base) && /^https?:$/.test(u.protocol)) out.add(u.href.split('#')[0]);
    } catch {}
  }
  return [...out].slice(0, 2);
}

const FORM_EMBED = /wpcf7|gform_wrapper|wpforms|ninja-forms|elementor-form|formspree\.io|hsforms|js\.hsforms|typeform\.com|jotform|forms\.zohopublic|fluentform|forminator|cognitoforms|tally\.so|google\.com\/forms|forms\.gle|wufoo|123formbuilder/i;

/** True when the page has a contact form: a form with a message box, or a known form builder's embed. Search and newsletter-only forms don't count. */
export function hasContactForm(html) {
  if (FORM_EMBED.test(html)) return true;
  for (const m of html.matchAll(/<form\b[\s\S]*?<\/form>/gi)) {
    if (/<textarea\b/i.test(m[0])) return true;
  }
  return false;
}

/** Writes a UK number as 01704 123456 / 07700 900123, or returns null if it isn't one. */
export function normaliseUkPhone(raw) {
  let n = String(raw).replace(/[^\d+]/g, '');
  if (n.startsWith('+44')) n = '0' + n.slice(3).replace(/^0/, '');
  else if (n.startsWith('0044')) n = '0' + n.slice(4).replace(/^0/, '');
  if (!/^0(1|2|3|7|8)\d{9}$/.test(n)) return null;
  if (/^07/.test(n) && !/^07[1-9]/.test(n)) return null; // 070 is personal numbering, not mobile
  return n.startsWith('02') ? `${n.slice(0, 3)} ${n.slice(3, 7)} ${n.slice(7)}` : `${n.slice(0, 5)} ${n.slice(5)}`;
}

export const isMobile = (n) => /^07[1-9]/.test(String(n).replace(/\s/g, ''));

/** UK phone numbers from tel: links and visible text, normalised, de-duplicated. */
export function phonesFromHtml(html) {
  const out = new Set();
  for (const m of html.matchAll(/href=["']tel:([^"']+)["']/gi)) {
    const n = normaliseUkPhone(decodeURIComponent(m[1])); if (n) out.add(n);
  }
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
  for (const m of text.matchAll(/(?:\+44\s?\(0\)\s?|\+44\s?|0044\s?|\b0)\d[\d\s-]{8,12}\d/g)) {
    const n = normaliseUkPhone(m[0]); if (n) out.add(n);
  }
  return [...out];
}

/** "SMITH, John Paul" (Companies House style) -> "John Paul Smith". */
export function officerName(raw) {
  const [last, first] = String(raw).split(',').map((x) => x.trim());
  const cap = (w) => w.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase());
  return first ? `${cap(first.replace(/^(mr|mrs|ms|miss|dr)\.?\s+/i, ''))} ${cap(last)}` : cap(last);
}

/** Active people in charge, from a Companies House officers list: directors, LLP members and the like, never companies. */
export function activeOfficers(items = []) {
  return items
    .filter((o) => !o.resigned_on && !/corporate|secretary/.test(o.officer_role ?? ''))
    .map((o) => ({ name: officerName(o.name), role: (o.officer_role ?? '').replace(/-/g, ' ') }));
}

// Roles match in any case; names must be capitalised, so the name part of the pattern stays case-sensitive.
const ROLE = 'owner|co-owner|founder|co-founder|proprietor|managing director|director|manager|principal|practice manager'
  .replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`);
const NAME = "([A-Z][a-z'\\-]+(?:\\s[A-Z][a-z'\\-]+){1,2})";

/** An owner or manager named on the website, e.g. "Owner: Jane Smith" or "Jane Smith, Managing Director". */
export function ownerFromHtml(html) {
  // Separator runs are matched without nested quantifiers: the old (\s*(sep)\s*)+ form backtracked
  // exponentially on pages with many empty tags and froze the whole enrichment job.
  // Tag boundaries become "|" so a name in one heading and a role in the next still pair up.
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<\/?(?:b|strong|em|i|span|a)\b[^>]*>/gi, '').replace(/<[^>]+>/g, ' | ').replace(/&nbsp;|&amp;/g, ' ').replace(/\s+/g, ' ').slice(0, 300_000);
  const a = text.match(new RegExp(`\\b(${ROLE})\\s*(?:[:\\-–|,]|\\bis\\b)(?:[\\s:\\-–|,]|\\bis\\b){0,40}${NAME}`));
  if (a && !/^(The|Our|Your|And|Of)\b/.test(a[2])) return { name: a[2], role: a[1].toLowerCase() };
  const b = text.match(new RegExp(`${NAME}\\s*(?:[,\\-–|(]|is (?:the |our )?)(?:[\\s,\\-–|(]|is (?:the |our )?){0,40}(${ROLE})\\b`));
  if (b && !/^(The|Our|Your|Meet|About|Contact)\b/.test(b[1])) return { name: b[1], role: b[2].toLowerCase() };
  return null;
}

/** The site's own news feed (RSS or Atom), from the homepage's <link rel="alternate">. */
export function feedLink(html, base) {
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/rel=["']alternate["']/i.test(tag) || !/type=["']application\/(rss|atom)\+xml["']/i.test(tag)) continue;
    if (/comments/i.test(tag)) continue; // WordPress also lists a comments feed
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    try { const u = new URL(href.replace(/&amp;/g, '&'), base); if (hostOf(u.href) === hostOf(base)) return u.href; } catch {}
  }
  return null;
}

const unescapeXml = (t) => t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#0*38;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&#8217;/g, "'").replace(/&#8211;/g, '–').replace(/\s+/g, ' ').trim();

/** Headlines only (title, link, date) from an RSS or Atom feed: newest first, last 12 months, at most `max`. */
export function headlinesFromFeed(xml, max = 3, now = Date.now()) {
  const out = [];
  for (const m of xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)) {
    const it = m[0];
    const title = unescapeXml(it.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const link = unescapeXml(it.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1] ?? '') || (it.match(/<link\b[^>]*href=["']([^"']+)["']/i)?.[1] ?? '');
    const raw = it.match(/<(pubDate|published|updated|dc:date)\b[^>]*>([\s\S]*?)<\/\1>/i)?.[2];
    const t = raw ? Date.parse(raw.trim()) : NaN;
    if (!title || !/^https?:\/\//.test(link) || Number.isNaN(t) || now - t > 365 * 864e5) continue;
    out.push({ title: title.slice(0, 160), url: link, date: new Date(t).toISOString().slice(0, 10) });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, max);
}

/** Blocks private and local addresses, so a listing's website can't point the job at internal hosts. */
export function isPublicHttpUrl(url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return false;
    const h = u.hostname;
    if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.includes(':')) return false;
    return h.includes('.');
  } catch { return false; }
}

export const PARKED = /domain (is )?for sale|buy this domain|this domain (may be|is) for sale|parked free|godaddy\.com\/domainsearch|sedoparking|hugedomains/i;

/** True when a 9-digit UK VAT number passes HMRC's check-digit rule (old mod-97 or the newer 9755 variant). */
export function ukVatChecksumOk(vrn) {
  if (!/^\d{9}$/.test(vrn) || /^0+$/.test(vrn)) return false;
  const base = vrn.slice(0, 7), check = Number(vrn.slice(7));
  const sum = [...base].reduce((s, c, i) => s + Number(c) * (8 - i), 0);
  const b = Number(base);
  if ((sum + check) % 97 === 0) return !(b >= 100000 && b <= 999999) && !(b >= 9490001 && b <= 9700000) && !(b >= 9990001);
  if ((sum + 55 + check) % 97 === 0) return b > 1000000;
  return false;
}

/** UK VAT numbers printed on a page ("VAT No: GB 123 4567 89", "VAT Reg. 123456789"), check-digit valid, de-duplicated. */
export function vatNumbersFromHtml(html) {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').slice(0, 1_000_000);
  const out = new Set();
  // Next to the word VAT (with or without GB), or any GB-prefixed number.
  const res = [/\bVAT\b[^0-9]{0,40}?(?:GB)?\s?(\d{3})[\s.-]?(\d{4})[\s.-]?(\d{2})(?![\d])/gi, /\bGB\s?(\d{3})[\s.-]?(\d{4})[\s.-]?(\d{2})(?![\d])/g];
  for (const re of res) for (const m of text.matchAll(re)) {
    const vrn = m[1] + m[2] + m[3];
    if (ukVatChecksumOk(vrn)) out.add(vrn);
  }
  return [...out];
}
