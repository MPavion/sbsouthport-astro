// Enriches live listings, oldest-checked first, and writes the results back to each listing file.
//
// For each listing:
//  1. Website: checks it still loads (dead or parked sites are flagged for review).
//  2. Email and social profiles: read from the homepage and up to 3 contact/about pages.
//  3. Companies House: matches by company number, or by exact name with a postcode in the site's districts, to record the
//     organisation type (company, LLP, CIC, co-op, charity) used for the PECR split in Martin's Leads,
//     and marks dissolved companies as closed.
//  4. Email check: the email domain must accept mail (MX record); Reoon or ZeroBounce are used if a key is set.
//
// Env: COMPANIES_HOUSE_API_KEY (optional but recommended), REOON_API_KEY or ZEROBOUNCE_API_KEY (optional),
//      ENRICH_LIMIT (default 800 listings per run), ENRICH_MAX_AGE_DAYS (default 90),
//      ENRICH_LISTING_TIMEOUT_SECONDS (default 120), ENRICH_DEADLINE_MINUTES (default 35),
//      HMRC_CLIENT_ID + HMRC_CLIENT_SECRET (optional: confirms VAT numbers found on websites with HMRC),
//      ENRICH_VAT_RECHECK=1 (look again at listings with a working website whose VAT number hasn't been looked for),
//      ENRICH_RECHECK_NO_EMAIL=1 (look again at listings with a website but no email, however recently checked).
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import {
  emailsFromHtml, bestEmail, socialsFromHtml, contactLinks, likelyContactPages, legalLinks, hasContactForm, phonesFromHtml, normaliseUkPhone, isMobile, activeOfficers, ownerFromHtml, feedLink, headlinesFromFeed, normaliseName, organisationTypeFor,
  isOwnSite, vatNumbersFromHtml, isPublicHttpUrl, PARKED,
} from './lib/enrich-core.mjs';
import { site, localPostcode } from './lib/site.mjs';

const DIR = 'src/content/listings';
const LIMIT = Number(process.env.ENRICH_LIMIT ?? 800);
const MAX_AGE = Number(process.env.ENRICH_MAX_AGE_DAYS ?? 90) * 864e5;
// Safety limits, so one bad website can't stall the job and burn Actions minutes:
// a listing that takes longer than this is skipped (left unchanged, retried next run),
const LISTING_TIMEOUT_MS = Number(process.env.ENRICH_LISTING_TIMEOUT_SECONDS ?? 120) * 1000;
// and after this long no new listings are started; the run finishes with what it has.
const DEADLINE = Date.now() + Number(process.env.ENRICH_DEADLINE_MINUTES ?? 35) * 60_000;
const RECHECK = process.env.ENRICH_RECHECK_NO_EMAIL === '1' || process.env.ENRICH_RECHECK_NO_EMAIL === 'true';
const CH_KEY = process.env.COMPANIES_HOUSE_API_KEY;
// VAT-only mode: look again at every live listing with a working website whose VAT number hasn't been checked yet.
const VAT_RECHECK = process.env.ENRICH_VAT_RECHECK === '1' || process.env.ENRICH_VAT_RECHECK === 'true';
const HMRC_ID = process.env.HMRC_CLIENT_ID, HMRC_SECRET = process.env.HMRC_CLIENT_SECRET;
const today = new Date().toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = `Mozilla/5.0 (compatible; ${site.siteName.replace(/\W/g, '')}Bot/1.0; +${site.siteUrl}/about/)`;

// Many small sites have a broken or missing https certificate: try plain http before giving up.
async function fetchPage(url) {
  const r = await fetchOnce(url);
  if (!r.ok && /^https:/i.test(url) && /CERT|TLS|SSL|ECONNREFUSED|ECONNRESET|EPROTO/i.test(String(r.status))) {
    const plain = await fetchOnce(url.replace(/^https:/i, 'http:'));
    if (plain.ok) return plain;
  }
  return r;
}

async function fetchOnce(url) {
  if (!isPublicHttpUrl(url)) return { ok: false, status: 'blocked' };
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    const type = r.headers.get('content-type') ?? '';
    const html = type.includes('html') ? (await r.text()).slice(0, 600_000) : '';
    return { ok: r.ok, status: r.status, html, finalUrl: r.url };
  } catch (e) {
    return { ok: false, status: e.cause?.code ?? e.name ?? 'error' };
  }
}

async function fetchFeed(url) {
  if (!isPublicHttpUrl(url)) return null;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    return r.ok ? (await r.text()).slice(0, 600_000) : null;
  } catch { return null; }
}

const mxCache = new Map();
async function hasMx(domain) {
  if (!mxCache.has(domain)) {
    mxCache.set(domain, dns.resolveMx(domain).then((r) => r.length > 0, () => false));
  }
  return mxCache.get(domain);
}

async function verifyEmail(email) {
  const domain = email.split('@')[1];
  if (!(await hasMx(domain))) return 'invalid';
  try {
    if (process.env.REOON_API_KEY) {
      const r = await fetch(`https://emailverifier.reoon.com/api/v1/verify?email=${encodeURIComponent(email)}&key=${process.env.REOON_API_KEY}&mode=power`, { signal: AbortSignal.timeout(60000) }).then((x) => x.json());
      return { safe: 'valid', valid: 'valid', catch_all: 'risky', role_account: 'risky', invalid: 'invalid', disabled: 'invalid', disposable: 'invalid', spamtrap: 'invalid' }[r.status] ?? 'unknown';
    }
    if (process.env.ZEROBOUNCE_API_KEY) {
      const r = await fetch(`https://api.zerobounce.net/v2/validate?api_key=${process.env.ZEROBOUNCE_API_KEY}&email=${encodeURIComponent(email)}&ip_address=`, { signal: AbortSignal.timeout(60000) }).then((x) => x.json());
      return { valid: 'valid', 'catch-all': 'risky', invalid: 'invalid', spamtrap: 'invalid', abuse: 'invalid', do_not_mail: 'invalid' }[r.status] ?? 'unknown';
    }
  } catch {}
  return 'domain-ok'; // the domain accepts mail; the mailbox itself is unchecked
}

// Companies House allows 600 requests per 5 minutes for the whole key, so every worker
// shares one queue: one call at most every 600 ms (100 a minute, safely under the limit).
let chNext = 0;
let chGate = Promise.resolve();
function chTurn() {
  chGate = chGate.then(async () => {
    const wait = chNext - Date.now();
    if (wait > 0) await sleep(wait);
    chNext = Date.now() + 600;
  });
  return chGate;
}

async function ch(url) {
  if (!CH_KEY) return null;
  for (let i = 0; i < 4; i++) {
    await chTurn();
    const r = await fetch('https://api.company-information.service.gov.uk' + url, {
      headers: { Authorization: 'Basic ' + Buffer.from(CH_KEY + ':').toString('base64') },
      signal: AbortSignal.timeout(20000),
    }).catch(() => null);
    if (!r) continue;
    if (r.status === 429) { chNext = Date.now() + 60000; continue; } // over the limit: everyone waits a minute
    if (r.status === 404) return null;
    if (r.ok) return r.json();
  }
  return null;
}

// HMRC "Check a UK VAT number" API v2 (application-restricted: client credentials token, scope read:vat).
// At most about 3 calls a second, so calls are spaced 400 ms apart.
let hmrcToken = null, hmrcTokenUntil = 0, hmrcNext = 0, hmrcGate = Promise.resolve(), hmrcBroken = false;
async function hmrcVat(vrn) {
  if (hmrcBroken) return null;
  hmrcGate = hmrcGate.then(async () => { const w = hmrcNext - Date.now(); if (w > 0) await sleep(w); hmrcNext = Date.now() + 400; });
  await hmrcGate;
  try {
    if (!hmrcToken || Date.now() > hmrcTokenUntil) {
      const t = await fetch('https://api.service.hmrc.gov.uk/oauth/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'read:vat', client_id: HMRC_ID, client_secret: HMRC_SECRET }),
        signal: AbortSignal.timeout(20000),
      });
      if (!t.ok) { hmrcBroken = true; console.log(`HMRC sign-in failed (${t.status}); VAT numbers left unconfirmed this run`); return null; }
      const j = await t.json();
      hmrcToken = j.access_token; hmrcTokenUntil = Date.now() + ((j.expires_in ?? 3600) - 300) * 1000;
    }
    const r = await fetch(`https://api.service.hmrc.gov.uk/organisations/vat/check-vat-number/lookup/${vrn}`, {
      headers: { Accept: 'application/vnd.hmrc.2.0+json', Authorization: `Bearer ${hmrcToken}` }, signal: AbortSignal.timeout(20000),
    });
    if (r.ok) return 'valid';
    if (r.status === 404) return 'not-found';
    return null;
  } catch { return null; }
}

async function companiesHouse(d) {
  if (!CH_KEY) return null;
  let co = d.companyNumber ? await ch(`/company/${encodeURIComponent(d.companyNumber)}`) : null;
  if (!co) {
    const res = await ch(`/search/companies?q=${encodeURIComponent(d.name)}&items_per_page=10`);
    const want = normaliseName(d.name);
    const hit = (res?.items ?? []).find((it) => normaliseName(it.title ?? '') === want && localPostcode.test((it.address?.postal_code ?? it.address_snippet?.match(/[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b/i)?.[0] ?? '').trim()));
    if (hit) co = await ch(`/company/${hit.company_number}`);
  }
  if (!co) return { organisationType: 'not-found' };
  const people = co.company_status === 'active'
    ? activeOfficers((await ch(`/company/${co.company_number}/officers?items_per_page=20`))?.items) : [];
  return {
    people,
    companyNumber: co.company_number,
    organisationType: organisationTypeFor(co.type, co.company_name, co.subtype) ?? `other:${co.type}`,
    companyStatus: co.company_status,
  };
}

async function enrich(d) {
  const notes = [];
  // 1-2. website, email, socials
  if (d.website && isOwnSite(d.website)) {
    const home = await fetchPage(d.website);
    if (!home.ok) {
      // Gone for good (no such domain, nothing listening, page removed) vs. probably fine but
      // refusing automated visits (403/429, firewalls, slow or fussy servers).
      const gone = ['ENOTFOUND', 'ECONNREFUSED', 'ERR_TLS_CERT_ALTNAME_INVALID', 404, 410].includes(home.status);
      d.websiteStatus = gone ? 'dead' : 'unreachable';
      if (gone) notes.push(`website ${home.status}`);
    } else if (PARKED.test(home.html)) {
      d.websiteStatus = 'parked';
    } else {
      d.websiteStatus = 'ok';
      let html = home.html;
      const pages = [];
      const linked = contactLinks(home.html, home.finalUrl);
      for (const link of linked.length ? linked : likelyContactPages(home.finalUrl)) {
        const p = await fetchPage(link);
        if (p.ok && p.html) { html += p.html; pages.push({ url: p.finalUrl, html: p.html }); }
      }
      pages.push({ url: home.finalUrl, html: home.html });
      // A contact form, for possible later use: contact pages first, then the homepage.
      const form = pages.find((p) => hasContactForm(p.html));
      if (form) d.contactFormUrl = form.url;
      // Their own news feed: headlines and links only, never the article text.
      const feed = feedLink(home.html, home.finalUrl);
      if (feed) {
        d.newsFeedUrl = feed;
        const f = await fetchFeed(feed);
        if (f) d.latestNews = headlinesFromFeed(f);
      }
      // Owner or manager named on the site (Companies House, below, takes priority for companies).
      const owner = ownerFromHtml(html);
      if (owner && d.contactSource !== 'companies-house') { d.contactName = owner.name; d.contactRole = owner.role; d.contactSource = 'website'; }
      // Extra phone numbers, mobiles kept apart from landlines.
      const known = new Set([d.phone, d.mobile].map((x) => x && normaliseUkPhone(x)).filter(Boolean));
      const extra = phonesFromHtml(html).filter((n) => !known.has(n));
      if (!d.mobile) { const mob = extra.find(isMobile); if (mob) { d.mobile = mob; known.add(mob); } }
      const others = extra.filter((n) => !known.has(n)).slice(0, 3);
      if (others.length) d.extraPhones = [...new Set([...(d.extraPhones ? d.extraPhones.split(/,\s*/) : []), ...others])].slice(0, 4).join(', ');
      let found = emailsFromHtml(html);
      let vats = vatNumbersFromHtml(html);
      // No email or VAT number yet: privacy and terms pages often name them.
      if (!found.length || !vats.length) {
        for (const link of legalLinks(home.html, home.finalUrl)) {
          const p = await fetchPage(link);
          if (!p.ok) continue;
          if (!found.length) { found = emailsFromHtml(p.html); if (found.length) notes.push('email from privacy/terms page'); }
          if (!vats.length) vats = vatNumbersFromHtml(p.html);
          if (found.length && vats.length) break;
        }
      }
      // VAT: a number printed on their own site means they're registered; none found means unknown, not "not registered".
      d.vatNumber = vats[0] ?? '';
      d.vatStatus = vats.length ? 'number-on-website' : 'none-found';
      d.vatCheckedAt = today;
      const email = bestEmail(found, home.finalUrl);
      if (email && email !== d.email) { d.email = email; d.emailSource = 'website'; d.emailStatus = ''; }
      for (const [k, v] of Object.entries(socialsFromHtml(html))) if (!d[k]) d[k] = v;
    }
  } else if (d.website) {
    for (const [k, v] of Object.entries(socialsFromHtml(`<a href="${d.website}">`))) if (!d[k]) d[k] = v;
  }
  // 3. Companies House
  const co = await companiesHouse(d);
  if (co) {
    if (co.companyNumber) d.companyNumber = co.companyNumber;
    if (co.people?.length) {
      d.contactName = co.people[0].name;
      d.contactRole = co.people[0].role;
      d.contactSource = 'companies-house';
      d.officers = co.people.slice(0, 4).map((p) => p.name).join(', ');
    }
    d.organisationType = co.organisationType;
    if (['dissolved', 'liquidation', 'converted-closed', 'removed'].includes(co.companyStatus)) {
      d.status = 'closed';
      notes.push(`company ${co.companyStatus}`);
    }
  }
  // 3b. VAT number confirmed with HMRC, when credentials are set
  if (d.vatNumber && HMRC_ID && HMRC_SECRET) {
    const r = await hmrcVat(d.vatNumber);
    if (r === 'valid') d.vatStatus = 'registered';
    else if (r === 'not-found') { d.vatStatus = 'not-at-hmrc'; notes.push(`VAT number ${d.vatNumber} not found at HMRC`); }
  }
  // 4. email check
  if (d.email && !d.emailStatus) d.emailStatus = await verifyEmail(d.email);
  d.enrichedAt = today;
  return notes;
}

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'))
  .map((f) => ({ f, d: JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) }))
  .filter(({ d }) => d.status === 'live' && (VAT_RECHECK
    ? d.website && isOwnSite(d.website) && !d.vatCheckedAt && !['dead', 'parked'].includes(d.websiteStatus)
    : RECHECK
    ? d.website && isOwnSite(d.website) && !d.email && d.websiteStatus !== 'parked'
    : !d.enrichedAt || Date.now() - Date.parse(d.enrichedAt) > MAX_AGE))
  .sort((a, b) => (a.d.enrichedAt ?? '').localeCompare(b.d.enrichedAt ?? ''))
  .slice(0, LIMIT);

const stats = { vat: 0, skipped: 0, notStarted: 0, checked: 0, emails: 0, deadSites: 0, unreachable: 0, closed: 0, incorporated: 0 };
const review = [];
const queue = [...files];
async function worker() {
  for (let item; (item = queue.shift()); ) {
    if (Date.now() > DEADLINE) { stats.notStarted += 1 + queue.length; queue.length = 0; break; }
    const before = JSON.stringify(item.d);
    const hadEmail = !!item.d.email;
    // Enrich a copy, so a listing that runs out of time is left exactly as it was.
    const copy = structuredClone(item.d);
    let timer;
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve('timeout'), LISTING_TIMEOUT_MS); });
    const notes = await Promise.race([enrich(copy).catch((e) => [`error ${e.message}`]), timeout]);
    clearTimeout(timer);
    if (notes === 'timeout') {
      stats.skipped++;
      review.push(`- ${item.d.name} (${item.f.replace('.json', '')}): skipped, took over ${LISTING_TIMEOUT_MS / 1000} s`);
      continue;
    }
    item.d = copy;
    stats.checked++;
    if (stats.checked % 50 === 0) console.log(`${new Date().toISOString().slice(11, 19)} checked ${stats.checked} of ${queue.length + stats.checked}`);
    if (!hadEmail && item.d.email) stats.emails++;
    if (item.d.vatNumber) stats.vat++;
    if (item.d.websiteStatus === 'dead' || item.d.websiteStatus === 'parked') stats.deadSites++;
    if (item.d.websiteStatus === 'unreachable') stats.unreachable++;
    if (item.d.status === 'closed') stats.closed++;
    if (['company', 'cic', 'coop', 'charity'].includes(item.d.organisationType)) stats.incorporated++;
    if (notes.length) review.push(`- ${item.d.name} (${item.f.replace('.json', '')}): ${notes.join(', ')}`);
    if (JSON.stringify(item.d) !== before) fs.writeFileSync(path.join(DIR, item.f), JSON.stringify(item.d, null, 2) + '\n');
  }
}
// Websites are fetched 6 at a time; Companies House calls share one paced queue (chTurn).
await Promise.all(Array.from({ length: 6 }, worker));

const summary = [
  ...(CH_KEY ? [] : ['**No Companies House key was found, so company types and directors were not checked.**', '']),
  `Enrichment ${today}: ${stats.checked} listings checked, ${stats.emails} new emails found, ` +
    `${stats.incorporated} confirmed incorporated, ${stats.deadSites} dead or parked websites, ${stats.unreachable} websites that block automated checks (left as they are), ${stats.closed} marked closed, ${stats.vat} with a VAT number on their website.`,
  ...(stats.skipped ? ['', `${stats.skipped} listings took too long and were skipped; they'll be tried again next run.`] : []),
  ...(stats.notStarted ? ['', `Time limit reached: ${stats.notStarted} listings were not started; they'll be first in line next run.`] : []),
  ...(review.length ? ['', 'Needs a look:', ...review.slice(0, 200)] : []),
].join('\n');
console.log(summary);
fs.writeFileSync('enrich-summary.md', summary + '\n');
