// AI help for searches that match nothing, e.g. "aerial fitter" → TV repair, electricians.
// Pure helpers, shared by /api/suggest and the tests. Settings live in site.config.json → aiSearch.

export const AI_DEFAULTS = {
  enabled: true,
  // Cloudflare Workers AI model. About 5,000 tokens in per new question ≈ $0.0015 (≈135 neurons).
  // The small 8B model was tried first and missed obvious trades (aerial → electricians) with a list this long.
  model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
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
export const PROMPT_VERSION = 2;

export function buildMessages(query, categoryNames, town) {
  return [
    {
      role: 'system',
      content:
        `You help people use a directory of local businesses in ${town}, UK. ` +
        'You are given what someone typed into the search box and the list of business categories in the directory. ' +
        'Choose up to 6 categories, best first. ' +
        'First work out what job or trade the person needs, then pick categories whose businesses do that job or closely related work. ' +
        'Reply in this format and nothing else:\n' +
        'Job: <a few words on the trade that does this>\n' +
        '<category name copied exactly from the list>\n' +
        '<category name>\n' +
        'Example for "wedding cake": Job: baker who makes celebration cakes, then Bakery, Cake shop, Wedding service. ' +
        'If nothing in the list fits, reply NONE.',
    },
    { role: 'user', content: `Categories:\n${categoryNames.join('\n')}\n\nSearch: ${query}` },
  ];
}

/** Turn the model's reply into known category ids (case-insensitive name match, extra punctuation ignored). */
export function parseAnswer(text, categories, max = AI_DEFAULTS.maxSuggestions) {
  const key = (s) => String(s).toLowerCase().replace(/^[\s\d.)*•-]+/, '').replace(/[^\p{L}\p{N}&]+/gu, ' ').trim();
  const byName = new Map(categories.map((c) => [key(c.name), c]));
  const out = [];
  for (const line of String(text ?? '').split(/\n|,|;/)) {
    const c = byName.get(key(line));
    if (c && !out.includes(c)) out.push(c);
    if (out.length >= max) break;
  }
  return out;
}
