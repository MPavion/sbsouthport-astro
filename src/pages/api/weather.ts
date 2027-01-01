import type { APIRoute } from 'astro';
import { site } from '../../lib/site';
import { planner } from '../../lib/visitorGuide';
import { dailyForecast } from '../../lib/forecast.mjs';
import { cached } from '../../lib/cachedFetch';

export const prerender = false;

// GET /api/weather: the next nine or so days for the town, for the day planner. From MET Norway, free with a
// credit, no key. Their terms ask for a name and contact in User-Agent, answers kept locally, and no more than
// four decimals. Nothing about the visitor is sent.
export const GET: APIRoute = async ({ locals }) => {
  const env = ((locals as any).runtime?.env ?? {}) as Record<string, any>;
  const at = planner?.start ?? site.map;
  const days = await cached(env.MESSAGE_LIMITS, 'planner:weather', 3600, async () => {
    const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${Number(at.lat).toFixed(4)}&lon=${Number(at.lng).toFixed(4)}`, {
      headers: { 'User-Agent': `${new URL(site.siteUrl).host} ${site.siteUrl}/contact/` }, signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw new Error(`MET Norway ${r.status}`);
    const list = dailyForecast(await r.json());
    if (!list.length) throw new Error('empty forecast');
    return list;
  });
  return new Response(JSON.stringify({ days: days ?? [] }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': days ? 'public, max-age=1800' : 'no-store' } });
};
