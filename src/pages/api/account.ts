import type { APIRoute } from 'astro';
import { site } from '../../lib/site';
import claimIndex from '../../data/claim-index.json';
import { mailer } from '../../lib/mailer.mjs';
import { leadWebhook } from '../../lib/leadWebhook';
import { contentEnv } from '../../lib/githubContent';
import { markClaimed } from '../../lib/markClaimed';
import { human } from '../../lib/turnstile';
import { startCode, checkCode } from '../../lib/emailCheck.mjs';
import { isEmail } from '../../../scripts/lib/claim.mjs';
import { isPaid } from '../../lib/paid.mjs';
import * as accounts from '../../lib/accounts.mjs';
import { FIELDS, DAYS, MAX_PHOTO, isJpeg, readEdit, savePhoto, getPhoto, saveEdit, getEdit } from '../../lib/listingEdits.mjs';
import { getAnnouncement, yeuk } from '../../lib/announcement.mjs';
import { ACCOUNT_CONSENT_VERSION, OFFERS_TEXT, TERMS_TEXT, cookieOptions, currentListing, json, sameSite, settings, signedIn, type IndexEntry } from '../../lib/accountServer';

export const prerender = false;

// Business accounts (/account/). Sign in with an emailed code, link your listings, send changes for approval
// and choose whether to get offers. Uses the same mail webhook and KV namespace as claiming a listing.
//   GET                 who is signed in and their listings;  ?listing=<id> adds the details to edit
//   PUT ?listing=<id>   a new photo for a listing (JPEG)
//   POST { action }     start, verify, setup, link, offers, save, signout
const index = claimIndex as Record<string, IndexEntry>;

async function overview(kv: any, env: Record<string, any>, email: string | null, account: any) {
  if (!email) return { signedIn: false };
  const suggestions: { slug: string; name: string }[] = accounts.matchingListings(index, email);
  if (!account) return { signedIn: true, email, account: null, suggestions: suggestions.map(({ slug, name }) => ({ slug, name })) };
  const listings = await Promise.all(account.listings.map(async (slug: string) => {
    const l = index[slug];
    const featured = isPaid({ paidUntil: l?.u });
    const [edit, sent] = await Promise.all([getEdit(kv, slug), featured ? getAnnouncement(kv, slug, l.u) : null]);
    return { slug, name: l?.n ?? slug, live: !!l, featured, waiting: !!edit, announcement: !featured ? (yeuk(env) ? 'featured-only' : '') : sent?.status === 'sent' ? 'sent' : yeuk(env) ? 'open' : 'soon' };
  }));
  return {
    signedIn: true, email, account: { name: account.name, offers: account.offers.on }, listings,
    suggestions: suggestions.filter((s) => !account.listings.includes(s.slug)).map(({ slug, name }) => ({ slug, name })),
  };
}

export const GET: APIRoute = async ({ cookies, locals, url }) => {
  const { env, kv } = settings(locals);
  if (!kv || !mailer(env, site.siteName)) return json({ error: 'not-set-up' }, 503);
  const { email, account } = await signedIn({ cookies }, kv);
  const slug = url.searchParams.get('listing');
  if (!slug) return json(await overview(kv, env, email, account));
  if (!accounts.owns(account, slug)) return json({ error: 'signed-out' }, 401);
  const [now, edit] = await Promise.all([currentListing(env, slug).catch(() => null), getEdit(kv, slug)]);
  if (!now) return json({ error: 'We could not open your listing just now. Please try again in a minute.' }, 502);
  const shown = { ...now, ...(edit?.changes ?? {}) };
  return json({
    name: now.name, image: now.image || '', waiting: edit ? { at: edit.at, photo: !!edit.photo } : null, note: edit?.note ?? '',
    fields: Object.fromEntries(Object.keys(FIELDS).map((k) => [k, shown[k] ?? ''])),
    hours: Object.fromEntries(DAYS.map((d) => [d, shown.hours?.[d] ?? ''])),
  });
};

export const PUT: APIRoute = async ({ request, cookies, locals, url }) => {
  if (!sameSite(request, url)) return json({ error: 'Not allowed.' }, 403);
  const { kv } = settings(locals);
  if (!kv) return json({ error: 'not-set-up' }, 503);
  const { account } = await signedIn({ cookies }, kv);
  const slug = url.searchParams.get('listing') ?? '';
  if (!accounts.owns(account, slug)) return json({ error: 'signed-out' }, 401);
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_PHOTO) return json({ error: 'That photo is too large.' }, 413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!isJpeg(bytes) || bytes.length > MAX_PHOTO) return json({ error: 'We could not read that photo. Please try another one.' }, 400);
  const day = new Date().toISOString().slice(0, 10);
  const key = `acct:n:photo:${account.email}:${day}`;
  const used = Number((await kv.get(key)) ?? 0);
  if (used >= 10) return json({ error: 'That is a lot of photos for one day. Please try again tomorrow.' }, 429);
  await kv.put(key, String(used + 1), { expirationTtl: 26 * 60 * 60 });
  return json({ photo: await savePhoto(kv, slug, bytes) });
};

export const POST: APIRoute = async ({ request, cookies, locals, url }) => {
  if (!sameSite(request, url)) return json({ error: 'Not allowed.' }, 403);
  const { env, kv } = settings(locals);
  let body: Record<string, any>;
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  if (!body || typeof body !== 'object' || body.company_website) return json({ error: 'Bad request.' }, 400); // honeypot
  const send = mailer(env, site.siteName);
  if (!kv || !send) return json({ error: 'not-set-up' }, 503);
  // The lead webhook emails the owner and keeps the consent record, as it does for the other forms.
  const tell = async (data: object) => { await leadWebhook(env)?.({ received: new Date().toISOString(), ...data }).catch(() => {}); };

  if (body.action === 'start') {
    const email = accounts.normEmail(body.email);
    if (!isEmail(email) || email.length > 120) return json({ error: 'Please check your email address.' }, 400);
    const ip = request.headers.get('cf-connecting-ip') ?? '';
    if ((await human(env, String(body.turnstile ?? ''), ip)) === false) return json({ error: 'The "are you human" check did not work. Please tick it again.' }, 400);
    const c = await startCode(kv, { email, ip });
    if (!c.ok) return json({ error: 'Too many codes have been asked for today. Please try again tomorrow or contact us.' }, 429);
    const sent = await send([{ id: c.id, to: email, ...accounts.signInEmail({ siteName: site.siteName, siteUrl: site.siteUrl, code: c.code }) }]);
    return sent.has(c.id) ? json({ id: c.id }) : json({ error: 'We could not send the code just now. Please try again later.' }, 502);
  }
  if (body.action === 'verify') {
    const email = accounts.normEmail(body.email);
    const r = await checkCode(kv, { id: String(body.id ?? ''), code: body.code, email });
    if (!r.ok) return json({ error: r.error, expired: r.expired }, 400);
    cookies.set(accounts.COOKIE, await accounts.startSession(kv, email), cookieOptions(url));
    return json(await overview(kv, env, email, await accounts.getAccount(kv, email)));
  }

  const { token, email, account } = await signedIn({ cookies }, kv);
  if (body.action === 'signout') {
    await accounts.endSession(kv, token);
    cookies.delete(accounts.COOKIE, { path: '/' });
    return json({ signedIn: false });
  }
  if (!email) return json({ error: 'signed-out' }, 401);

  if (body.action === 'setup') {
    const name = String(body.name ?? '').trim();
    if (!name) return json({ error: 'Please tell us your name.' }, 400);
    if (body.terms !== true) return json({ error: 'Please agree to the terms to open an account.' }, 400);
    const a = await accounts.createAccount(kv, { email, name, termsText: TERMS_TEXT, offers: body.offers === true, offersText: OFFERS_TEXT, version: ACCOUNT_CONSENT_VERSION });
    if (!account) {
      await tell({
        kind: 'account', name: a.name, email, consent_version: ACCOUNT_CONSENT_VERSION,
        terms_consent: 'yes', terms_text: TERMS_TEXT, terms_consent_at: a.terms.at,
        marketing_consent: a.offers.on ? 'yes' : 'no', marketing_text: a.offers.on ? OFFERS_TEXT : '', marketing_consent_at: a.offers.on ? a.offers.at : '',
      });
    }
    return json(await overview(kv, env, email, a));
  }
  if (!account) return json({ error: 'Please finish setting up your account first.' }, 400);

  if (body.action === 'link') {
    const r = await accounts.linkListing(kv, index, email, { slug: String(body.slug ?? ''), claimId: String(body.claimId ?? '') });
    if (!r.ok) return json({ error: r.error }, 400);
    if (!r.already) {
      const g = contentEnv(env);
      const marked = g ? await markClaimed(g, r.slug, r.method, new Date().toISOString().slice(0, 10)).catch(() => false) : false;
      await tell({ kind: 'claim-verified', business: index[r.slug]?.n, listing_slug: r.slug, name: account.name, email, claim_method: r.method, marked_claimed: marked ? 'yes' : 'no' });
    }
    return json(await overview(kv, env, email, await accounts.getAccount(kv, email)));
  }
  if (body.action === 'offers') {
    const a = await accounts.setOffers(kv, email, body.on === true, { text: OFFERS_TEXT, version: ACCOUNT_CONSENT_VERSION });
    if (a.offers.on !== account.offers.on) {
      await tell({ kind: 'account-offers', name: a.name, email, consent_version: ACCOUNT_CONSENT_VERSION, marketing_consent: a.offers.on ? 'yes' : 'no', marketing_text: a.offers.on ? OFFERS_TEXT : '', marketing_consent_at: a.offers.on ? a.offers.at : '', marketing_stopped_at: a.offers.on ? '' : a.offers.at });
    }
    return json({ offers: a.offers.on });
  }
  if (body.action === 'save') {
    const slug = String(body.slug ?? '');
    if (!accounts.owns(account, slug)) return json({ error: 'That listing is not on your account.' }, 403);
    const now = await currentListing(env, slug).catch(() => null);
    if (!now) return json({ error: 'We could not open your listing just now. Please try again in a minute.' }, 502);
    const r = readEdit(body, now);
    if (!r.ok) return json({ error: r.error }, 400);
    const before = await getEdit(kv, slug);
    if (body.photo && body.photoOk !== true) return json({ error: 'Please confirm we may use your photo.' }, 400);
    if (body.photo && !(await getPhoto(kv, slug, body.photo))) return json({ error: 'Please choose your photo again.' }, 400);
    const photo = body.photo ? String(body.photo) : before?.photo ?? '';
    if (!Object.keys(r.changes!).length && !r.note && !photo) return json({ error: 'Nothing has changed yet.' }, 400);
    await saveEdit(kv, { slug, by: email, changes: r.changes, note: r.note, photo });
    await tell({
      kind: 'listing-update', business: now.name, listing_slug: slug, name: account.name, email,
      message: `Waiting for your approval at ${site.siteUrl}/admin/updates/ : ${[...Object.keys(r.changes!), ...(photo ? ['photo'] : []), ...(r.note ? ['a note'] : [])].join(', ')}`,
    });
    return json({ ok: true });
  }
  return json({ error: 'Bad request.' }, 400);
};
