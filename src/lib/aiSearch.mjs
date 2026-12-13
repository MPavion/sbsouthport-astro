// AI help for searches that match nothing, e.g. "aerial fitter" → TV repair, electricians.
// Two cheap steps: a small model names the trades that do the job (short prompt, no category list),
// then text embeddings match those trades to the site's own categories.
// Pure helpers, shared by /api/suggest and the tests. Settings live in site.config.json → aiSearch.

export const AI_DEFAULTS = {
  enabled: true,
  // Cloudflare Workers AI models. About 200 tokens per new question, far under $0.0001.
  model: '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
  embeddingModel: '@cf/baai/bge-base-en-v1.5',
  // How close (0 to 1) a trade must be to a category name to count as a match.
  minSimilarity: 0.8, // 0.78 let "aerial installer" match "Aerial photographer"
  // Ask the AI only when the normal search finds fewer results than this.
  minResults: 3,
  maxSuggestions: 6,
  // Model calls per visitor IP per day, and for the whole site per day (cached answers don't count).
  perIpDaily: 20,
  dailyLimit: 250, // also keeps KV within its free 1,000 writes a day (3 writes per new question)
};

export function aiSettings(config) {
  return { ...AI_DEFAULTS, ...(config?.aiSearch ?? {}) };
}

/**
 * Tidy a search into a cache key, or return '' if it should not go to the AI:
 * too short or long, or it looks like personal data (an email, a phone number, a postcode with house number).
 */
export function normaliseQuery(raw) {
  const q = String(raw ?? '').toLowerCase().replace(/[^\p{L}\p{N}&' -]+/gu, ' ').replace(/\s+/g, ' ').trim();
  if (q.length < 3 || q.length > 60) return '';
  if (/@/.test(String(raw))) return '';
  if ((q.match(/\d/g) ?? []).length > 3) return '';
  if (q.split(' ').length > 8) return '';
  return q;
}

// Bump when the prompt changes, so cached answers from the old prompt are not reused.
export const PROMPT_VERSION = 4;

export function buildMessages(query, town) {
  return [
    {
      role: 'system',
      content:
        `You help people search a directory of local businesses in ${town}, UK. ` +
        'Given what someone typed, list the kinds of local business that could do it for them, most likely first. ' +
        'Use short, common UK category names such as "Electrician", "Plumber", "Television repair service", "Bakery". ' +
        'Give 3 to 6, one per line, nothing else. If it is not something a local business does, reply NONE.',
    },
    { role: 'user', content: query },
  ];
}

/** The model's lines → clean trade names (no numbering, no NONE, at most 6). */
export function parseTrades(text) {
  return String(text ?? '')
    .split(/\n|,|;/)
    .map((l) => l.replace(/^[\s\d.)*•-]+/, '').replace(/["']/g, '').trim())
    .filter((l) => l && l.length <= 50 && !/^none\b/i.test(l))
    .slice(0, 6);
}

export function cosine(a, b) {
  let d = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return d / (Math.sqrt(x * y) || 1);
}

/**
 * For each trade (best first), the closest site category: an exact name match wins, otherwise
 * the most similar embedding above minSimilarity. No repeats, at most max.
 */
export function matchCategories(trades, tradeVecs, categories, catVecs, { minSimilarity, maxSuggestions }) {
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const out = [];
  const taken = new Set();
  trades.forEach((t, i) => {
    let best = categories.findIndex((c) => norm(c.name) === norm(t));
    let top = best >= 0 ? 1 : minSimilarity;
    if (best < 0 && tradeVecs?.[i]) {
      catVecs.forEach((v, j) => { const s = cosine(tradeVecs[i], v); if (s >= top && !taken.has(j)) { top = s; best = j; } });
    }
    if (best >= 0 && !taken.has(best)) { taken.add(best); out.push({ ...categories[best], score: Math.round(top * 100) / 100 }); }
  });
  return out.slice(0, maxSuggestions);
}
