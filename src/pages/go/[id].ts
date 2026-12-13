import type { APIRoute } from 'astro';
import { sponsors, sponsorTarget } from '../../lib/sponsors';
import { site } from '../../lib/site';

export const prerender = false;

// Sponsor banner clicks: count the click, then send the visitor on to the sponsor.
// Only addresses from the Sponsors list in Keystatic are used, so this can't be used to redirect anywhere else.
//
// Settings (Cloudflare → Pages project → Settings → Bindings):
//   SPONSOR_CLICKS  KV namespace for the counts (falls back to MESSAGE_LIMITS). Without one, clicks still go through but aren't counted.
// Counts are kept per sponsor per month under keys "sp:YYYY-MM:<id>" and shown at /sponsor-stats/.

const BOT = /bot|crawl|spider|slurp|preview|fetch|monitor|headless|curl|wget|python|http/i;

export const GET: APIRoute = async ({ params, request, locals }) => {
  const s = sponsors.find((x) => x.id === params.id && x.active);
  const target = s && sponsorTarget(s, new URL(site.siteUrl).hostname.replace(/^www\./, ''));
  if (!s || !target) return Response.redirect(new URL('/', request.url).toString(), 302);

  const env = ((locals as any).runtime?.env ?? {}) as Record<string, any>;
  const kv = env.SPONSOR_CLICKS ?? env.MESSAGE_LIMITS;
  const ua = request.headers.get('user-agent') ?? '';
  if (kv && ua && !BOT.test(ua)) {
    const key = `sp:${new Date().toISOString().slice(0, 7)}:${s.id}`;
    // KV is eventually consistent, so two clicks in the same second may count as one. Fine for banner stats.
    const count = (async () => {
      const n = Number((await kv.get(key)) ?? 0);
      await kv.put(key, String(n + 1));
    })().catch(() => {});
    const ctx = (locals as any).runtime?.ctx;
    if (ctx?.waitUntil) ctx.waitUntil(count); else await count;
  }
  return new Response(null, { status: 302, headers: { Location: target, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
};
