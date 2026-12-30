import { getCollection, type CollectionEntry } from 'astro:content';
import { town } from './site';
import { guideCategory, guideSlugs } from './visitorGuide';

export type Listing = CollectionEntry<'listings'>;
export type Category = CollectionEntry<'categories'>;

let _listings: Listing[] | null = null;
let _cats: Map<string, Category> | null = null;

export async function liveListings() {
  if (!_listings) {
    // Same name: in file order ("waterfields-2.json" before "waterfields.json"), so pages come out the same every build.
    _listings = (await getCollection('listings', (l) => l.data.status === 'live')).sort((a, b) =>
      a.data.name.localeCompare(b.data.name) || (`${a.id}.json` < `${b.id}.json` ? -1 : 1)
    );
  }
  return _listings;
}

export async function categoryMap() {
  if (!_cats) {
    _cats = new Map((await getCollection('categories')).map((c) => [c.id, c]));
  }
  return _cats;
}

/** Categories with at least one live listing, with counts, biggest first. */
export async function categoriesWithCounts() {
  const [listings, cats] = await Promise.all([liveListings(), categoryMap()]);
  const counts = new Map<string, number>();
  // Counts match what each category page lists: live listings filed there, plus, for the visitor
  // guide's category (Attractions), every guide place wherever else it is filed.
  const inGuide = new Set(guideSlugs());
  for (const l of listings) {
    const ids = new Set(l.data.categories.filter((c): c is string => !!c));
    if (inGuide.has(l.id)) ids.add(guideCategory);
    for (const c of ids) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([id]) => cats.has(id))
    .map(([id, count]) => ({ id, name: cats.get(id)!.data.name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export async function publishedPosts() {
  return (await getCollection('posts', (p) => !p.data.draft)).sort(
    (a, b) => b.data.date.getTime() - a.data.date.getTime()
  );
}

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function telHref(phone: string) {
  return 'tel:' + phone.replace(/[^\d+]/g, '');
}

/** Some imported web addresses hold "&" written as HTML code ("&#038;"), which breaks the link. */
export function cleanUrl(url: string) {
  return url.replace(/&(?:amp|#0*38);/g, '&');
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/**
 * The address to show. New companies from Companies House only have their registered office,
 * which can be a director's home or an accountant's office, so only the town and postcode
 * district are shown until a trading address is confirmed.
 * Call-out trades based outside the town (basedIn) show where they are based and that they cover the town.
 */
export function displayAddress(d: Listing['data']) {
  if (d.basedIn) return `Based in ${d.basedIn}, covers ${town}`;
  if (d.registeredOfficeOnly) return [town, d.postcode?.trim().split(/\s+/)[0]].filter(Boolean).join(' ');
  return d.address ?? '';
}

/** Google Maps directions to a listing: by name and street address when we show one, otherwise by map pin. */
export function directionsUrl(d: Listing['data']): string | null {
  if (d.basedIn) return null; // call-out trade: they come to you
  const base = 'https://www.google.com/maps/dir/?api=1&destination=';
  if (d.address && !d.registeredOfficeOnly) return base + encodeURIComponent(`${d.name}, ${d.address}`);
  if (Number(d.lat) && Number(d.lng)) return `${base}${d.lat},${d.lng}`;
  return null;
}
