// Business accounts: sign in with an emailed 6-digit code (no password), then manage your own listings.
// Everything here is kept in the private KV store (the CLAIMS or MESSAGE_LIMITS binding), never in the
// repository, which is public. `kv` is passed in, so the tests can run this directly.
//
//   acct:u:<email>     the account: name, agreed terms, offers choice (with wording and dates), its listings
//   acct:s:<hash>      a signed-in browser. Only a hash of the cookie is stored, so the store can't be used to sign in
//   acct:l:<listing>   which account looks after a listing (one account per listing)
import { emailAtDomain } from '../../scripts/lib/claim.mjs';

export const COOKIE = 'sb_account';
export const SESSION_TTL = 30 * 24 * 60 * 60; // seconds
export const MAX_LISTINGS = 10;

export const normEmail = (e) => String(e ?? '').trim().toLowerCase();
const userKey = (email) => `acct:u:${normEmail(email)}`;
const listingKey = (slug) => `acct:l:${slug}`;

async function hash(token) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const read = async (kv, key) => { const raw = await kv.get(key); return raw ? JSON.parse(raw) : null; };

export const getAccount = (kv, email) => read(kv, userKey(email));
const save = (kv, a) => kv.put(userKey(a.email), JSON.stringify(a));

/** Signs a browser in. Call only after the emailed code was right. Returns the cookie value. */
export async function startSession(kv, email) {
  const token = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await kv.put(`acct:s:${await hash(token)}`, normEmail(email), { expirationTtl: SESSION_TTL });
  return token;
}
/** The email address this browser is signed in with, or null. There may be no account for it yet. */
export async function sessionEmail(kv, token) {
  if (!/^[0-9a-f]{64}$/.test(String(token ?? ''))) return null;
  return kv.get(`acct:s:${await hash(token)}`);
}
export async function endSession(kv, token) {
  if (token) await kv.delete(`acct:s:${await hash(String(token))}`);
}

/** Creates the account. Offers are off unless the box was ticked; the exact wording and time are kept either way. */
export async function createAccount(kv, { email, name, termsText, offers, offersText, version }, now = new Date()) {
  const had = await getAccount(kv, email);
  if (had) return had;
  const at = now.toISOString();
  const a = {
    email: normEmail(email), name: String(name ?? '').trim().slice(0, 120), createdAt: at, listings: [],
    terms: { at, text: termsText, version },
    offers: { on: offers === true, at, text: offersText, version },
    offersHistory: [{ on: offers === true, at, text: offersText, version }],
  };
  await save(kv, a);
  return a;
}

/** Turns offers on or off, keeping what was agreed and when. */
export async function setOffers(kv, email, on, { text, version }, now = new Date()) {
  const a = await getAccount(kv, email);
  if (!a) return null;
  if (a.offers.on === (on === true)) return a;
  a.offers = { on: on === true, at: now.toISOString(), text, version };
  a.offersHistory = [...(a.offersHistory ?? []), a.offers].slice(-50);
  await save(kv, a);
  return a;
}

/**
 * Listings this confirmed address can take on without another check, because the code already went to
 * the address we hold for the business ("listing-email") or one at its own website ("domain-email").
 */
export function matchingListings(index, email) {
  const me = normEmail(email);
  const out = [];
  for (const [slug, l] of Object.entries(index)) {
    if (l.e && l.e === me) out.push({ slug, name: l.n, method: 'listing-email' });
    else if (l.d && emailAtDomain(me, l.d)) out.push({ slug, name: l.n, method: 'domain-email' });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name)).slice(0, 20);
}

export const listingOwner = (kv, slug) => kv.get(listingKey(slug));

/**
 * Adds a listing to an account. `claimId` is the id of a claim confirmed on /claim/<listing>/, for people whose
 * account address isn't one we hold. Returns { ok, method } or { ok: false, error }.
 */
export async function linkListing(kv, index, email, { slug, claimId }) {
  const a = await getAccount(kv, email);
  if (!a) return { ok: false, error: 'Please finish setting up your account first.' };
  let method = '';
  if (claimId) {
    const claim = await read(kv, `claim:ok:${claimId}`);
    if (!claim) return { ok: false, error: 'That check has run out. Please claim the listing again.' };
    slug = claim.slug;
    method = claim.method;
  }
  if (!Object.hasOwn(index, String(slug))) return { ok: false, error: 'We could not find that listing.' };
  if (a.listings.includes(slug)) return { ok: true, slug, method, already: true };
  method ||= matchingListings({ [slug]: index[slug] }, email)[0]?.method ?? '';
  if (!method) return { ok: false, error: 'Please confirm you are from this business first.' };
  const owner = await listingOwner(kv, slug);
  if (owner && owner !== a.email) return { ok: false, error: 'Another account already looks after this listing. Please contact us and we will sort it out.' };
  if (a.listings.length >= MAX_LISTINGS) return { ok: false, error: `One account can look after up to ${MAX_LISTINGS} listings. Please contact us to add more.` };
  await kv.put(listingKey(slug), a.email);
  a.listings.push(slug);
  await save(kv, a);
  if (claimId) await kv.delete(`claim:ok:${claimId}`).catch(() => {});
  return { ok: true, slug, method };
}

export const owns = (account, slug) => !!account && account.listings.includes(slug);

export function signInEmail({ siteName, siteUrl, code }) {
  return {
    subject: `${code} is your ${siteName} code`,
    text: `Your code is ${code}\n\nType it on ${siteName} to sign in to your business account. It works for 30 minutes.\n\nIf you didn't ask for this, you can ignore this email. Nobody can sign in without the code.\n\n${siteName}, ${siteUrl}`,
  };
}
