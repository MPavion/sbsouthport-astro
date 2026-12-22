import type { APIRoute } from 'astro';
import { site, town } from '../../lib/site';
import claimIndex from '../../data/claim-index.json';
import { leadWebhook } from '../../lib/leadWebhook';
import { isPaid } from '../../lib/paid.mjs';
import { owns } from '../../lib/accounts.mjs';
import { isJpeg, MAX_PHOTO } from '../../lib/listingEdits.mjs';
import { ANNOUNCEMENT_VERSION, RIGHTS_TEXT, ROLE, USE_TEXT, campaignBody, getAnnouncement, readAnnouncement, saveAnnouncement, yeuk, yeukCall } from '../../lib/announcement.mjs';
import { json, sameSite, settings, signedIn, type IndexEntry } from '../../lib/accountServer';

export const prerender = false;

// The announcement form on /account/, for Featured listings. Sent in three steps so a slow phone can retry one photo:
//   POST { action: 'start', slug, ...answers }   opens the campaign in YEUK
//   PUT  ?listing=<id>&role=photo-1              one photo (JPEG), passed straight on
//   POST { action: 'finish', slug }              asks YEUK to draft the posts
const index = claimIndex as Record<string, IndexEntry>;
const SORRY = 'We could not send this just now. Your answers are still here, so please try again in a few minutes.';

async function open(ctx: Parameters<APIRoute>[0], slug: string) {
  const { env, kv } = settings(ctx.locals);
  const y = yeuk(env);
  if (!kv || !y) return { error: json({ error: 'not-set-up' }, 503) };
  const { account } = await signedIn(ctx, kv);
  if (!account) return { error: json({ error: 'signed-out' }, 401) };
  const l = Object.hasOwn(index, slug) ? index[slug] : undefined;
  if (!l || !owns(account, slug)) return { error: json({ error: 'That listing is not on your account.' }, 403) };
  if (!isPaid({ paidUntil: l.u })) return { error: json({ error: 'Announcements come with a Featured listing.' }, 403) };
  const saved = await getAnnouncement(kv, slug, l.u);
  if (saved?.status === 'sent') return { error: json({ error: 'We already have your announcement. Contact us if you need to change it.' }, 409) };
  return { env, kv, y, account, l, until: l.u!, saved };
}

export const POST: APIRoute = async (ctx) => {
  if (!sameSite(ctx.request, ctx.url)) return json({ error: 'Not allowed.' }, 403);
  let body: Record<string, any>;
  try { body = await ctx.request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const slug = String(body?.slug ?? '');
  const o = await open(ctx, slug);
  if ('error' in o) return o.error!;
  const { env, kv, y, account, l, until, saved } = o;

  if (body.action === 'start') {
    const r = readAnnouncement(body);
    if (!r.ok) return json({ error: r.error }, 400);
    try {
      const c = await yeukCall(y, 'POST', 'campaigns', campaignBody({ slug, name: l.n, paidUntil: until, answers: r.answers, siteName: site.siteName, siteUrl: site.siteUrl, town }));
      const at = new Date().toISOString();
      await saveAnnouncement(kv, slug, until, { status: 'started', campaign: c.id, by: account.email, at, consent: { at, version: ANNOUNCEMENT_VERSION, use: USE_TEXT(site.siteName), rights: RIGHTS_TEXT } });
      return json({ ok: true });
    } catch (e) {
      console.error('Announcement start', String(e).slice(0, 300));
      return json({ error: SORRY }, 502);
    }
  }
  if (body.action === 'finish') {
    if (!saved) return json({ error: SORRY }, 409);
    try {
      const r = await yeukCall(y, 'POST', `campaigns/${saved.campaign}/finish`);
      if (r.status === 'no_photo') return json({ error: 'Your photos did not arrive. Please try again.' }, 409);
      await saveAnnouncement(kv, slug, until, { ...saved, status: 'sent', sentAt: new Date().toISOString() });
      await leadWebhook(env)?.({
        kind: 'announcement', received: new Date().toISOString(), business: l.n, listing_slug: slug, name: account.name, email: account.email,
        consent_version: saved.consent.version, publish_consent: 'yes', publish_consent_at: saved.consent.at, publish_text: `${saved.consent.use} ${saved.consent.rights}`,
        message: r.status === 'failed' ? 'Their answers and photos are in YEUK, but the drafts were not made. Open the campaign there and press "Make the drafts".' : 'Their answers and photos are in YEUK. Check the drafts there before anything is posted.',
      }).catch(() => {});
      return json({ ok: true });
    } catch (e) {
      console.error('Announcement finish', String(e).slice(0, 300));
      return json({ error: SORRY }, 502);
    }
  }
  return json({ error: 'Bad request.' }, 400);
};

export const PUT: APIRoute = async (ctx) => {
  if (!sameSite(ctx.request, ctx.url)) return json({ error: 'Not allowed.' }, 403);
  const role = ctx.url.searchParams.get('role') ?? '';
  if (!ROLE.test(role)) return json({ error: 'Bad request.' }, 400);
  const o = await open(ctx, ctx.url.searchParams.get('listing') ?? '');
  if ('error' in o) return o.error!;
  if (!o.saved) return json({ error: SORRY }, 409);
  if (Number(ctx.request.headers.get('Content-Length') ?? 0) > MAX_PHOTO) return json({ error: 'That photo is too large.' }, 413);
  const bytes = new Uint8Array(await ctx.request.arrayBuffer());
  if (!isJpeg(bytes) || bytes.length > MAX_PHOTO) return json({ error: 'We could not read one of your photos. Please try another one.' }, 400);
  try {
    await yeukCall(o.y, 'PUT', `campaigns/${o.saved.campaign}/assets/${role}`, bytes, 'image/jpeg');
    return json({ ok: true });
  } catch (e) {
    console.error('Announcement photo', String(e).slice(0, 300));
    return json({ error: SORRY }, 502);
  }
};
