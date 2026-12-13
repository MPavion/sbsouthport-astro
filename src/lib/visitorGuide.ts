// The visitor guide: hand-picked places for people visiting the town for the day.
// Edited in the admin under "Visitor guide" (saved to src/data/visitor-guide.json).
// Every place in the guide is shown on the guide's category page (Attractions), with a
// one-line "why go" and tags such as "For families" that visitors can filter by.
import guide from '../data/visitor-guide.json';

export type VisitorTag = { id: string; label: string };
// A photo from a free source such as Wikimedia Commons, shown with its credit as the licence requires.
export type GuidePhoto = { url: string; author?: string; licence?: string; licenceUrl?: string; source?: string };
export type GuidePlace = { listing: string; why?: string; tags?: string[]; photo?: GuidePhoto | null };

export const guideCategory: string = (guide as { category?: string }).category ?? 'attractions';
export const visitorTags: VisitorTag[] = (guide.tags ?? []) as VisitorTag[];
const places = ((guide.places ?? []) as GuidePlace[]).filter((p) => p.listing);
const bySlug = new Map(places.map((p) => [p.listing, p]));

export const guideSlugs = (): string[] => places.map((p) => p.listing);
export const guidePlace = (slug: string): GuidePlace | undefined => bySlug.get(slug);
export const guidePhotos = () => places.filter((p) => p.photo?.url).map((p) => ({ listing: p.listing, photo: p.photo! }));
export const tagLabel = (id: string) => visitorTags.find((t) => t.id === id)?.label ?? id;

export type YearlyEvent = { name: string; when: string; where?: string; listing?: string; event?: string };
export const yearlyEvents: YearlyEvent[] = ((guide as { yearlyEvents?: YearlyEvent[] }).yearlyEvents ?? []).filter((e) => e.name);

type NearbyFood = { categories: string[]; maxMiles: number; count: number };
export const nearbyFood: NearbyFood = { categories: [], maxMiles: 0.6, count: 4, ...((guide as { nearbyFood?: Partial<NearbyFood> }).nearbyFood ?? {}) };

/** Straight-line distance in miles. */
export function milesBetween(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
