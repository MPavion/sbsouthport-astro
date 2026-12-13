// Small helpers for page titles, descriptions and schema.org data.
import { site } from './site';

/** Shorten text to `max` characters at a word break, ending with "…" when cut. */
export function clip(text: string, max = 155): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return (at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:.\-–]+$/, '') + '…';
}

/** Absolute URL on the configured site (canonical domain, not the preview host). */
export const abs = (path: string) => new URL(path, site.siteUrl).href;

export type Crumb = { name: string; href: string };

export function breadcrumbLd(crumbs: Crumb[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: abs(c.href) })),
  };
}

// The more specific schema.org type for a listing, from its category ids.
// Anything not matched stays a plain LocalBusiness.
const TYPE_RULES: [RegExp, string][] = [
  [/^(restaurants?|takeaways?|.*-restaurant|pizza.*|fast-food.*|fish-and-chip.*|chinese.*|indian.*|italian.*)$/, 'Restaurant'],
  [/^(cafes?|cafe-.*|coffee.*|tea-room.*)$/, 'CafeOrCoffeeShop'],
  [/^(bars?|pubs?|.*-bar|.*-pub|wine-bar.*|cocktail.*)$/, 'BarOrPub'],
  [/^(hotels?|.*-hotel|guest-house.*|bed-and-breakfast.*|b-b)$/, 'LodgingBusiness'],
  [/^(hair.*|barber.*|beauty.*|nail.*|.*-salon)$/, 'HealthAndBeautyBusiness'],
  [/^(dentists?|dental.*)$/, 'Dentist'],
  [/^(pharmac.*|chemist.*)$/, 'Pharmacy'],
  [/^(plumbers?|plumbing.*)$/, 'Plumber'],
  [/^(electricians?|electrical-contractor.*)$/, 'Electrician'],
  [/^(estate-agents?|letting-agen.*|real-estate.*)$/, 'RealEstateAgent'],
  [/^(solicitors?|lawyers?|law-firm.*)$/, 'LegalService'],
  [/^(accountants?|accounting.*)$/, 'AccountingService'],
  [/^(car-repair.*|garage|mechanic.*|auto-repair.*|tyre.*)$/, 'AutoRepair'],
  [/^(gyms?|fitness-centre|.*-gym)$/, 'ExerciseGym'],
  [/^(museums?|art-galler.*|galler.*)$/, 'Museum'],
  [/^(attractions?|tourist-attraction.*|park.*)$/, 'TouristAttraction'],
  [/^(supermarkets?|grocery.*|convenience.*)$/, 'GroceryStore'],
  [/^(.*-shop|.*-store|shops?)$/, 'Store'],
];

export function businessType(categoryIds: (string | null | undefined)[]): string {
  for (const id of categoryIds) {
    if (!id) continue;
    for (const [re, type] of TYPE_RULES) if (re.test(id)) return type;
  }
  return 'LocalBusiness';
}
