// Feed of introduction posts for social media, one per live, enriched listing that has
// not opted out. YEUK Marketing (or any tool) reads it, draws the cards from `brand`
// and `arts`, and schedules the posts. The site's own script, scripts/social/intro-posts.mjs,
// can make the same cards without YEUK, so the feature stays with the site if it is sold.
import type { APIRoute } from 'astro';
// @ts-expect-error plain JS module
import { eligible, postFor, feedBrand, artInner } from '../../scripts/social/intro-posts.mjs';

export const GET: APIRoute = () => {
  const items = eligible().map(postFor);
  const arts: Record<string, string> = {};
  for (const p of items) arts[p.art] ??= artInner(p.art);
  return new Response(
    JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), brand: feedBrand(), arts, items }),
    { headers: { 'Content-Type': 'application/json; charset=utf-8' } },
  );
};
