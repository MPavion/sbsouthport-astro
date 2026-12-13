import type { APIRoute } from 'astro';
import { site, town } from '../../lib/site';
import categories from '../../data/search-categories.json';
import { aiSettings, normaliseQuery, buildMessages, parseTrades, matchCategories, PROMPT_VERSION } from '../../lib/aiSearch.mjs';

export const prerender = false;

// AI help when the normal search finds (almost) nothing: GET /api/suggest?q=aerial+fitter
// returns categories that could help, e.g. TV repair service, Electrician.
//
// Settings (Cloudflare → Pages project → Settings → Bindings). With none of them the site just
// keeps its normal search and this returns an empty list.
//   AI             Workers AI binding (set in wrangler.toml). Free plan: 10,000 neurons a day.
//   SEARCH_CACHE   optional KV namespace for the daily limits (MESSAGE_LIMITS is used if this is missing).
//                  Without either, there are no per-visitor limits; on the Workers free plan the
//                  free daily allowance is then the only cap (it stops, it never bills).
// Limits and the model are in site.config.json → aiSearch. Only the search words go to the model:
// no IP, no cookies, and searches that look like an email or phone number are never sent.

type Cat = { id: string; name: string; count: number };
const cats = categories as Cat[];
const names = cats.map((c) => c.name);

// Embeddings of the category names, made once per server instance (about 8 batched calls, a fraction of a penny).
let catVecs: Promise<number[][]> | null = null;
async function embed(ai: any, model: string, text: string[]) {
  const out: number[][] = [];
  for (let i = 0; i < text.length; i += 100) out.push(...((await ai.run(model, { text: text.slice(i, i + 100) })) as any).data);
  return out;
}
function categoryVectors(ai: any, model: string) {
  if (!catVecs) catVecs = embed(ai, model, names).catch((e) => { catVecs = null; throw e; });
  return catVecs;
}

const json = (body: unknown, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
    },
  });

const empty = (reason: string) => json({ suggestions: [], reason });

export const GET: APIRoute = async ({ request, locals }) => {
  const cfg = aiSettings(site);
  const env = ((locals as any).runtime?.env ?? {}) as Record<string, any>;
  if (!cfg.enabled || !env.AI) return empty('off');

  const q = normaliseQuery(new URL(request.url).searchParams.get('q'));
  if (!q) return empty('query');

  // Same question asked before: answer from Cloudflare's cache, free.
  const cache = (globalThis as any).caches?.default as Cache | undefined;
  const cacheKey = new Request(`https://ai-search.cache/v${PROMPT_VERSION}/${encodeURIComponent(cfg.model)}/${encodeURIComponent(q)}`);
  // (The Cache API does nothing on *.pages.dev, so answers are also kept in KV for 30 days.)
  const kv = env.SEARCH_CACHE ?? env.MESSAGE_LIMITS;
  const kvKey = `ai:answer:v${PROMPT_VERSION}:${cfg.model}:${q}`;
  const hit = (await cache?.match(cacheKey)) ?? null;
  if (hit) return json(await hit.json(), 86400);
  const kvHit = kv ? await kv.get(kvKey) : null;
  if (kvHit) return json(JSON.parse(kvHit), 86400);

  // Daily limits per IP and for the whole site, counted only when the model is actually asked.
  if (kv) {
    const day = new Date().toISOString().slice(0, 10);
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const kIp = `ai:${day}:ip:${ip}`;
    const kAll = `ai:${day}:all`;
    const [byIp, all] = await Promise.all([kv.get(kIp), kv.get(kAll)]);
    if (Number(byIp ?? 0) >= cfg.perIpDaily || Number(all ?? 0) >= cfg.dailyLimit) return empty('limit');
    const ttl = { expirationTtl: 60 * 60 * 26 };
    await Promise.all([kv.put(kIp, String(Number(byIp ?? 0) + 1), ttl), kv.put(kAll, String(Number(all ?? 0) + 1), ttl)]);
  }

  let body: { suggestions: { id: string; name: string; count: number; score: number }[]; trades: string[] };
  try {
    const r = await env.AI.run(cfg.model, { messages: buildMessages(q, town), max_tokens: 60, temperature: 0 });
    const trades = parseTrades((r as any)?.response);
    let found: (Cat & { score: number })[] = [];
    if (trades.length) {
      const [vecs, tradeVecs] = await Promise.all([categoryVectors(env.AI, cfg.embeddingModel), embed(env.AI, cfg.embeddingModel, trades)]);
      found = matchCategories(trades, tradeVecs, cats, vecs, cfg);
    }
    body = { suggestions: found.map((c) => ({ id: c.id, name: c.name, count: c.count, score: c.score })), trades };
  } catch (e) {
    console.log('AI SEARCH: model call failed', String(e));
    return empty('error');
  }
  const saved = JSON.stringify(body);
  await Promise.all([
    cache?.put(cacheKey, new Response(saved, { headers: { 'Cache-Control': 'public, max-age=2592000' } })),
    kv?.put(kvKey, saved, { expirationTtl: 60 * 60 * 24 * 30 }),
  ]);
  return json(body, 86400);
};
