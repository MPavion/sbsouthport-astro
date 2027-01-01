// The visitor guide: hand-picked places for people visiting the town for the day.
// Edited in the admin under "Visitor guide" (saved to src/data/visitor-guide.json).
// Every place in the guide is shown on the guide's category page (Attractions), with a
// one-line "why go" and tags such as "For families" that visitors can filter by.
import guide from '../data/visitor-guide.json';
import { miles } from './dayPlan.mjs';

export type VisitorTag = { id: string; label: string };
// A photo from a free source such as Wikimedia Commons, shown with its credit as the licence requires.
export type GuidePhoto = { url: string; author?: string; licence?: string; licenceUrl?: string; source?: string };
export type GuidePlace = { listing: string; why?: string; category?: string; tags?: string[]; photo?: GuidePhoto | null };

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
export const milesBetween = (lat1: number, lng1: number, lat2: number, lng2: number): number => miles({ lat: lat1, lng: lng1 }, { lat: lat2, lng: lng2 });

// The "Plan my day" box on /day-out/. months and closedDays (0 = Sunday) hold numbers as text, as the admin saves them.
export type PlannerStop = { listing: string; minutes: number; months?: string[]; closedDays?: string[]; tags?: string[]; childrenOnly?: boolean; note?: string };
export type Planner = { start: { name: string; lat: number; lng: number }; walkMiles: number; stops: PlannerStop[] };
export const planner = (guide as { planner?: Planner }).planner;

// Train news beside a plan. checkUrl is the station's National Rail page; operators and words pick out the town's trains.
export type Trains = { checkUrl: string; operators: string[]; words: string[]; notices: { from: string; to?: string | null; text: string; link?: string }[] };
export const trains = (guide as { trains?: Trains }).trains;
