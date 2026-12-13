// The visitor guide: hand-picked places for people visiting the town for the day.
// Edited in the admin under "Visitor guide" (saved to src/data/visitor-guide.json).
// Every place in the guide is shown on the guide's category page (Attractions), with a
// one-line "why go" and tags such as "For families" that visitors can filter by.
import guide from '../data/visitor-guide.json';

export type VisitorTag = { id: string; label: string };
export type GuidePlace = { listing: string; why?: string; tags?: string[] };

export const guideCategory: string = (guide as { category?: string }).category ?? 'attractions';
export const visitorTags: VisitorTag[] = (guide.tags ?? []) as VisitorTag[];
const places = ((guide.places ?? []) as GuidePlace[]).filter((p) => p.listing);
const bySlug = new Map(places.map((p) => [p.listing, p]));

export const guideSlugs = (): string[] => places.map((p) => p.listing);
export const guidePlace = (slug: string): GuidePlace | undefined => bySlug.get(slug);
export const tagLabel = (id: string) => visitorTags.find((t) => t.id === id)?.label ?? id;
