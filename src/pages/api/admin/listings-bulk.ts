import type { APIRoute } from 'astro';
import { site } from '../../../lib/site';
import { adminToken } from '../../../lib/admin';
import { adminRow } from '../../../lib/adminRow.mjs';
import { json, sameSite } from '../../../lib/accountServer';
import data from '../../../data/admin-table.json';
import { changeError, changeListings, MAX_BATCH } from '../../../lib/listingBulk.mjs';

export const prerender = false;

// Used by the tick boxes on /admin/businesses/: makes one change (status, category, featured...) to many
// listings in one commit to the site's repository, which then rebuilds the site (a few minutes).
// Only for people signed in to the admin (/keystatic) who can edit the repository: the save is made
// with their own GitHub sign-in, so GitHub itself also checks their access.
const table = data as unknown as { cats: Record<string, string>; merged: string[]; rows: { s: string }[] };
const known = new Set(table.rows.map((r) => r.s));
const merged = new Set(table.merged);
const categories = new Set(Object.keys(table.cats).filter((id) => !merged.has(id)));

export const POST: APIRoute = async ({ request, cookies, url }) => {
  if (!sameSite(request, url)) return json({ error: 'Not allowed.' }, 403);
  if (!request.headers.get('Content-Type')?.includes('application/json')) return json({ error: 'Bad request.' }, 400);
  const token = await adminToken(cookies);
  if (!token) return json({ error: 'signed-out' }, 401);

  let body: { slugs?: unknown; change?: any } = {};
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }
  const slugs = Array.isArray(body?.slugs) ? [...new Set(body.slugs.map(String))] : [];
  const { field, value, op } = body?.change ?? {};
  const change = { field, value, op };
  const wrong = changeError(change, categories);
  if (wrong) return json({ error: wrong }, 400);
  if (!slugs.length || slugs.length > MAX_BATCH) return json({ error: `Tick between 1 and ${MAX_BATCH} businesses.` }, 400);
  if (slugs.some((s) => !known.has(s))) return json({ error: 'Some of these businesses are not in the table. Reload the page.' }, 400);

  try {
    const { data: now, ...out } = await changeListings({ token, repo: site.githubRepo, slugs, change });
    return json({ ...out, rows: Object.entries(now).map(([s, d]) => adminRow(s, d, (site as any).areas)) });
  } catch (e) {
    return json({ error: (e as Error).message || 'Could not save.' }, 502);
  }
};
