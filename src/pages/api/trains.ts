import type { APIRoute } from 'astro';
import { trains } from '../../lib/visitorGuide';
import { parseIncidents } from '../../lib/trainNews.mjs';
import { cached } from '../../lib/cachedFetch';

export const prerender = false;

// GET /api/trains: delays and planned works for the town's trains, for the day planner.
// Notes typed in the admin always show. Live ones need two settings in Cloudflare, both from the
// "Incidents" product on the Rail Data Marketplace (raildata.org.uk, free account):
//   RAIL_INCIDENTS_URL   the address shown on its Specification page
//   RAIL_INCIDENTS_KEY   the Consumer key (a secret)
type Note = { from: string; to?: string | null; text: string; link?: string };
export const GET: APIRoute = async ({ locals }) => {
  const env = ((locals as any).runtime?.env ?? {}) as Record<string, any>;
  const url: string | undefined = env.RAIL_INCIDENTS_URL;
  const key: string | undefined = env.RAIL_INCIDENTS_KEY;
  let live: Note[] | null = null;
  if (trains && url?.startsWith('https://') && key) {
    live = await cached(env.MESSAGE_LIMITS, 'planner:trains', 600, async () => {
      const r = await fetch(url, { headers: { 'x-apikey': key }, signal: AbortSignal.timeout(8000) });
      const xml = await r.text();
      if (!r.ok || !/Incidents/.test(xml)) throw new Error(`National Rail ${r.status}`);
      return parseIncidents(xml, trains!) as Note[];
    });
  }
  const typed = (trains?.notices ?? []).filter((n) => n.from && n.text) as Note[];
  const notes = [...(live ?? []), ...typed.filter((n) => !live?.some((l) => l.link && l.link === n.link))];
  return new Response(JSON.stringify({ live: !!live, notes }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
};
