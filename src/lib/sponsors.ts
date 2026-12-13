// Sponsor banners, edited in Keystatic (Sponsors). Each banner is one JSON file in src/content/sponsors.
// Read with import.meta.glob so the click counter at /go/<id>/ can use the same list on the server.
export type SponsorPage = 'home' | 'news' | 'whats-on' | 'categories';
export type Sponsor = {
  id: string; name: string; active: boolean; image: string; alt: string; url: string;
  pages: SponsorPage[]; startDate: string | null; endDate: string | null;
};

const files = import.meta.glob('../content/sponsors/*.json', { eager: true, import: 'default' }) as Record<string, Partial<Sponsor>>;

export const sponsors: Sponsor[] = Object.entries(files).map(([path, d]) => ({
  id: path.split('/').pop()!.replace(/\.json$/, ''),
  name: d.name ?? '',
  active: d.active !== false,
  image: d.image ?? '',
  alt: d.alt ?? '',
  url: d.url ?? '',
  pages: (d.pages ?? []) as SponsorPage[],
  startDate: d.startDate || null,
  endDate: d.endDate || null,
}));

/** How many banners each kind of page shows at once. Extra banners take turns at random. */
export const SLOTS: Record<SponsorPage, number> = { home: 2, news: 1, 'whats-on': 1, categories: 1 };

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());

/** Banners that could show on this page. Dates are checked again in the browser, since pages are built ahead of time. */
export function sponsorsFor(page: SponsorPage) {
  const t = today();
  return sponsors.filter((s) => s.active && s.image && s.url && s.pages.includes(page) && (!s.endDate || s.endDate >= t));
}

/** The sponsor's own address, tagged so they can see our visits in their own analytics. */
export function sponsorTarget(s: Sponsor, source: string) {
  try {
    const u = new URL(s.url);
    if (!u.searchParams.has('utm_source')) {
      u.searchParams.set('utm_source', source);
      u.searchParams.set('utm_medium', 'sponsor-banner');
    }
    return u.toString();
  } catch { return null; }
}
