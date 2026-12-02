import { getCollection, type CollectionEntry } from 'astro:content';

export type Listing = CollectionEntry<'listings'>;
export type Category = CollectionEntry<'categories'>;

let _listings: Listing[] | null = null;
let _cats: Map<string, Category> | null = null;

export async function liveListings() {
  if (!_listings) {
    _listings = (await getCollection('listings', (l) => l.data.status === 'live')).sort((a, b) =>
      a.data.name.localeCompare(b.data.name)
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
  for (const l of listings) for (const c of l.data.categories) if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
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

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
