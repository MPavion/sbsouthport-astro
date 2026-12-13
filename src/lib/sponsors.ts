// Advertiser banners, edited in the admin (Keystatic → Advertisers). Each banner is one JSON file in src/content/sponsors.
// Read with import.meta.glob so the click counter at /go/<id>/ can use the same list on the server.
//
// A banner shows when its status is "live". Self-serve advertisers (the /advertise/ page) arrive as "unpaid",
// move to "pending" once Stripe confirms payment, and the site owner approves them by setting "live".
// When the subscription ends, the Stripe webhook sets "ended" and the banner disappears at the next build.
export type SponsorPage = 'home' | 'news' | 'whats-on' | 'categories';
export type SponsorStatus = 'live' | 'pending' | 'unpaid' | 'ended';
export type Sponsor = {
  id: string; name: string; status: SponsorStatus; active: boolean;
  image: string; logo: string; headline: string; subline: string; alt: string; url: string;
  pages: SponsorPage[]; startDate: string | null; endDate: string | null;
  plan: 'house' | 'paid'; stripeSubscription: string;
};

const files = import.meta.glob('../content/sponsors/*.json', { eager: true, import: 'default' }) as Record<string, any>;

const STATUSES: SponsorStatus[] = ['live', 'pending', 'unpaid', 'ended'];

export const sponsors: Sponsor[] = Object.entries(files).map(([path, d]) => {
  // Older entries had only a "Showing" tick box.
  const status: SponsorStatus = STATUSES.includes(d.status) ? d.status : d.active === false ? 'ended' : 'live';
  return {
    id: path.split('/').pop()!.replace(/\.json$/, ''),
    name: d.name ?? '',
    status,
    active: status === 'live',
    image: d.image ?? '',
    logo: d.logo ?? '',
    headline: d.headline ?? '',
    subline: d.subline ?? '',
    alt: d.alt ?? '',
    url: d.url ?? '',
    pages: (d.pages ?? []) as SponsorPage[],
    startDate: d.startDate || null,
    endDate: d.endDate || null,
    plan: d.plan === 'paid' ? 'paid' : 'house',
    stripeSubscription: d.stripeSubscription ?? '',
  };
});

/** How many banners each kind of page shows at once. Extra banners take turns at random. */
export const SLOTS: Record<SponsorPage, number> = { home: 2, news: 1, 'whats-on': 1, categories: 1 };

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());

/** A banner needs either its own picture, or a logo or headline to build one from. */
export const hasArtwork = (s: Sponsor) => Boolean(s.image || s.logo || s.headline);

/** Banners that could show on this page. Dates are checked again in the browser, since pages are built ahead of time. */
export function sponsorsFor(page: SponsorPage) {
  const t = today();
  return sponsors.filter((s) => s.active && hasArtwork(s) && s.url && s.pages.includes(page) && (!s.endDate || s.endDate >= t));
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
