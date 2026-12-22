import type { APIRoute } from 'astro';
import { site } from '../../../lib/site';
import data from '../../../data/admin-table.json';
import { setListingStatus, STATUSES, MAX_BATCH } from '../../../lib/listingStatus.mjs';

export const prerender = false;

// Used by the tick boxes on /admin/businesses/: sets many listings to Live, Hidden or Closed in one
// commit to the site's repository, which then rebuilds the site (a few minutes).
// Only for people signed in to the admin (/keystatic) who can edit the repository: the save is made
// with their own GitHub sign-in, so GitHub itself also checks their access.
const known = new Set((data as { rows: { s: string }[] }).rows.map((r) => r.s));
const json = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const POST: APIRoute = async ({ request, cookies, url }) => {
  // Only from this site's own admin page.
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json({ error: 'Not allowed.' }, 403);
  if (!request.headers.get('Content-Type')?.includes('application/json')) return json({ error: 'Bad request.' }, 400);

  const token = cookies.get('keystatic-gh-access-token')?.value ?? '';
  if (!token) return json({ error: 'signed-out' }, 401);
  try {
    const r = await fetch(`https://api.github.com/repos/${site.githubRepo}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'site-admin-table' },
    });
    if (!r.ok || !(await r.json() as any).permissions?.push) return json({ error: 'signed-out' }, 401);
  } catch {
    return json({ error: 'Could not reach GitHub. Please try again.' }, 502);
  }

  let body: { slugs?: unknown; status?: unknown } = {};
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const status = String(body.status ?? '');
  const slugs = Array.isArray(body.slugs) ? [...new Set(body.slugs.map(String))] : [];
  if (!STATUSES.includes(status)) return json({ error: 'Unknown status.' }, 400);
  if (!slugs.length || slugs.length > MAX_BATCH) return json({ error: `Tick between 1 and ${MAX_BATCH} businesses.` }, 400);
  if (slugs.some((s) => !known.has(s))) return json({ error: 'Some of these businesses are not in the table. Reload the page.' }, 400);

  try {
    const out = await setListingStatus({ token, repo: site.githubRepo, slugs, status });
    return json(out);
  } catch (e) {
    return json({ error: (e as Error).message || 'Could not save.' }, 502);
  }
};
