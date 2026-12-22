// The announcement form for Featured businesses. The answers and photos go straight to YEUK, the marketing planner,
// which drafts the posts; nothing is published until the site owner approves it there. Photos are never kept here.
//
// Settings (Cloudflare → Pages project → Settings → Variables and secrets). Without all three the form says "coming soon":
//   YEUK_URL    the planner's web address
//   YEUK_KEY    a key made on the planner's Campaigns page for this site only
//   YEUK_BRAND  this site's brand there, e.g. sbsouthport
//
// KV: acct:a:<listing>:<paid until>   one set of posts for each paid year: { status, campaign, by, at, consent }
import { cleanUrl } from './listingEdits.mjs';

export const MAX_PHOTOS = 5;
export const ROLE = /^(photo-[1-5]|logo)$/;
export const USE_TEXT = (siteName) => `${siteName} may use my business name, logo, photos and these details in posts and videos on its social media pages. The posts will be marked as an ad.`;
export const RIGHTS_TEXT = 'The details are true. The photos and logo are mine to share, and everyone who can be recognised has agreed (for a child, their parent or guardian).';
export const ANNOUNCEMENT_VERSION = '2026-12-22';

export function yeuk(env) {
  const { YEUK_URL: url, YEUK_KEY: key, YEUK_BRAND: brand } = env;
  return url && key && brand ? { url: String(url).replace(/\/+$/, ''), key, brand } : null;
}
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);

export function readAnnouncement(input, now = new Date()) {
  const a = {
    what: text(input.what, 600), special: text(input.special, 600), offer: text(input.offer, 300),
    offerEnds: text(input.offerEnds, 10), link: text(input.link, 300), avoid: text(input.avoid, 300),
  };
  if (a.what.length < 15) return { ok: false, error: 'Please tell people a little about what you do.' };
  if (a.special.length < 15) return { ok: false, error: 'Please tell us what you would like people to know.' };
  if (a.offerEnds && !/^\d{4}-\d{2}-\d{2}$/.test(a.offerEnds)) return { ok: false, error: 'Please check the date your offer ends.' };
  if (a.offerEnds && a.offerEnds < now.toISOString().slice(0, 10)) return { ok: false, error: 'The date your offer ends has already passed.' };
  if (a.link) {
    a.link = cleanUrl(a.link);
    if (!a.link) return { ok: false, error: 'Please check the web link.' };
  }
  if (input.mayUse !== true || input.rights !== true) return { ok: false, error: 'Please tick both boxes so we can use your details and photos.' };
  const photos = Number(input.photos);
  if (!Number.isInteger(photos) || photos < 1 || photos > MAX_PHOTOS) return { ok: false, error: `Please add between 1 and ${MAX_PHOTOS} photos.` };
  return { ok: true, answers: { ...a, photos, logo: input.logo === true } };
}

/** What YEUK is told. The person's own name, email and phone are left out: the posts don't need them. */
export function campaignBody({ slug, name, paidUntil, answers, siteName, siteUrl, town }) {
  const listing = `${siteUrl}/listing/${slug}/`;
  const facts = {
    business_name: name, what_they_do: answers.what, what_they_want_people_to_know: answers.special,
    offer: answers.offer, offer_ends: answers.offerEnds, their_link: answers.link, listing_page: listing,
    please_avoid: answers.avoid, photos: answers.photos, logo: answers.logo, town, relationship: `The business pays ${siteName} for a Featured listing, so every post is an advert.`,
  };
  return {
    kind: 'announcement',
    subject: { ref: `listing:${slug}:${paidUntil}`, title: name.slice(0, 200), url: listing, facts: Object.fromEntries(Object.entries(facts).filter(([, v]) => v)) },
  };
}

const annKey = (slug, paidUntil) => `acct:a:${slug}:${paidUntil}`;
export async function getAnnouncement(kv, slug, paidUntil) {
  const raw = await kv.get(annKey(slug, paidUntil));
  return raw ? JSON.parse(raw) : null;
}
export const saveAnnouncement = (kv, slug, paidUntil, a) => kv.put(annKey(slug, paidUntil), JSON.stringify(a), { expirationTtl: 3 * 365 * 24 * 60 * 60 });

/** One call to YEUK. Throws with a short reason that is safe to log. */
export async function yeukCall(y, method, path, body, type = 'application/json', fetchFn = fetch) {
  const r = await fetchFn(`${y.url}/api/intake/${encodeURIComponent(y.brand)}/${path}`, {
    method, redirect: 'manual', signal: AbortSignal.timeout(90_000),
    headers: { 'x-intake-key': y.key, 'Content-Type': type },
    body: type === 'application/json' ? JSON.stringify(body ?? {}) : body,
  });
  if (!r.ok) throw new Error(`YEUK ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}
