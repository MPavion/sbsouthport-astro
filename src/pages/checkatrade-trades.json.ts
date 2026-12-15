import { site } from '../lib/site';

// Word list for the "Or try Checkatrade" link (public/js/checkatrade-link.js), from
// site.config.json checkatradeSearch.trades. Built as a static file; loaded only when a search finds little.
type Trade = { words: string; slug: string; label: string };
const trades = ((site as { checkatradeSearch?: { trades?: Trade[] } }).checkatradeSearch?.trades ?? [])
  .filter((t) => t.words && t.slug)
  .map((t) => [t.words, t.slug, t.label || t.slug]);

export const GET = () => new Response(JSON.stringify(trades), { headers: { 'content-type': 'application/json' } });
