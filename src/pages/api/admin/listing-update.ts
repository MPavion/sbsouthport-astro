import type { APIRoute } from 'astro';
import { site } from '../../../lib/site';
import { adminToken } from '../../../lib/admin';
import { json, sameSite, settings } from '../../../lib/accountServer';
import { mailer } from '../../../lib/mailer.mjs';
import { commitEdit, dropEdit, getEdit, getPhoto } from '../../../lib/listingEdits.mjs';

export const prerender = false;

// Approve or decline the changes businesses send from their accounts (/admin/updates/).
// Approving saves them to the listing with the admin's own GitHub sign-in, which rebuilds the site.
export const GET: APIRoute = async ({ cookies, locals, url }) => {
  const { kv } = settings(locals);
  if (!kv || !(await adminToken(cookies))) return new Response('Please sign in.', { status: 401 });
  const photo = await getPhoto(kv, url.searchParams.get('listing') ?? '', url.searchParams.get('photo'));
  if (!photo) return new Response('Not found', { status: 404 });
  return new Response(photo, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
};

export const POST: APIRoute = async ({ request, cookies, locals, url }) => {
  if (!sameSite(request, url)) return json({ error: 'Not allowed.' }, 403);
  const token = await adminToken(cookies);
  if (!token) return json({ error: 'Your admin sign-in has run out. Open the admin (/keystatic) in another tab, then try again.' }, 401);
  const { env, kv } = settings(locals);
  if (!kv) return json({ error: 'The CLAIMS storage is not set up.' }, 503);
  let body: Record<string, any>;
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const edit = await getEdit(kv, String(body?.slug ?? ''));
  if (!edit || edit.id !== body.id) return json({ error: 'These changes have been replaced or already dealt with. Reload the page.' }, 409);
  const reason = String(body.reason ?? '').trim().slice(0, 1000);

  let text: string;
  if (body.action === 'approve') {
    try {
      const photo = edit.photo ? await getPhoto(kv, edit.slug, edit.photo) : null;
      if (edit.photo && !photo) return json({ error: 'The photo is missing. Decline this and ask them to send it again.' }, 409);
      await commitEdit({ token, repo: site.githubRepo, edit, photo });
    } catch (e) {
      return json({ error: (e as Error).message || 'Could not save.' }, 502);
    }
    text = `Your changes are approved and will show on your listing in a few minutes:\n${site.siteUrl}/listing/${edit.slug}/${edit.note ? "\n\nWe will look at your note separately." : ""}`;
  } else if (body.action === 'decline') {
    text = `We couldn't use the changes you sent for your listing.${reason ? `\n\n${reason}` : ''}\n\nYou can send them again from your account: ${site.siteUrl}/account/`;
  } else return json({ error: 'Bad request.' }, 400);

  await dropEdit(kv, edit);
  const send = mailer(env, site.siteName);
  const sent = send ? await send([{ id: edit.id, to: edit.by, subject: `Your ${site.siteName} listing`, text: `Hello,\n\n${text}\n\n${site.siteName}, ${site.siteUrl}` }]) : new Set();
  return json({ ok: true, emailed: sent.has(edit.id) });
};
