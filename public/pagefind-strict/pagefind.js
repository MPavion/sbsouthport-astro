// Stricter search on top of Pagefind.
// When no indexed word starts with a search word, Pagefind falls back to the longest
// indexed word that the search word starts with. So "Pegasus" matched "PE" (and "PR9 7PE"
// postcodes) and returned 19 unrelated listings. Here each search word of 4+ letters is
// checked on its own: if its best result only matched a short fragment of it, the word
// is dropped. Endings still match ("plumbers" finds "plumber", "restaurants" finds
// "restaurant"), because a fragment that covers at least 3/4 of the word is kept.
// With no words left the search returns no results, and the AI help below the box takes over.
// The search UIs load this file through PagefindUI's bundlePath; everything else is Pagefind's own.
import * as pf from '/pagefind/pagefind.js';

export const { createInstance, debouncedSearch, destroy, filters, init, mergeIndex, options, preload } = pf;

const norm = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const checked = new Map(); // word -> Promise<boolean> (true = real matches exist)

// A matched word is real if it starts with the search word, or is a long enough start of it.
export function isRealMatch(word, term) {
  if (!word || !term) return false;
  if (word.startsWith(term)) return true;
  return term.startsWith(word) && word.length >= Math.max(4, Math.ceil(term.length * 0.75));
}

function marks(excerpt) {
  const out = [];
  const re = /<mark>(.*?)<\/mark>/g;
  let m;
  while ((m = re.exec(excerpt || ''))) out.push(norm(m[1]));
  return out.filter(Boolean);
}

async function wordHasRealMatches(raw) {
  const term = norm(raw);
  if (term.length < 4) return true; // too short to judge
  if (!checked.has(term)) {
    checked.set(term, (async () => {
      const res = await pf.search(raw);
      if (!res || !res.results.length) return false;
      const data = await res.results[0].data();
      const found = marks(data.excerpt);
      if (!found.length) return true; // nothing to judge on, keep the word
      return found.some((w) => isRealMatch(w, term));
    })().catch(() => true));
  }
  return checked.get(term);
}

export async function search(term, opts) {
  if (typeof term !== 'string' || !term.trim()) return pf.search(term, opts);
  const words = term.trim().split(/\s+/);
  const keep = await Promise.all(words.map(wordHasRealMatches));
  const kept = words.filter((_, i) => keep[i]);
  if (kept.length === words.length) return pf.search(term, opts);
  if (!kept.length) {
    // Still ask Pagefind (with the filters) so filter counts stay valid, but show nothing.
    const res = await pf.search(term, opts);
    return res ? { ...res, results: [], unfilteredResultCount: 0 } : res;
  }
  return pf.search(kept.join(' '), opts);
}
