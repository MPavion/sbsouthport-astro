// Town news headlines for the home page and /news/.
//
// At build time we read one RSS feed (NEWS_FEED_URL, for example a FreshRSS user query that gathers
// the town's news sources). We keep only the headline, the link, the date, the source's name and,
// when the source's own feed supplies one, its picture (media:content, media:thumbnail or an image
// enclosure). We never copy article text, and pictures are shown from the source's own address
// (not saved here), with the source named and linked.
//
// With no NEWS_FEED_URL (or if the feed is down) the build uses src/data/news-snapshot.json, the
// saved copy of headlines. On Cloudflare Pages the build cannot see dashboard secrets (wrangler.toml
// is in use), so the GitHub workflow news-headlines.yml keeps that file fresh a few times a day.
import site from '../../site.config.json';
import snapshot from '../data/news-snapshot.json';
import { publishedPosts } from './data';
import { parseFeed, tidy } from './newsFeed.mjs';
export { pickForHome, balance } from './newsFeed.mjs';

export interface NewsItem {
  title: string;
  url: string;
  date: string; // ISO
  source: string;
  image?: string;
  internal?: boolean; // our own post on this site
}

interface NewsConfig {
  sources?: { host: string; name: string }[];
  hideSources?: string[];
  maxAgeDays?: number;
  maxItems?: number;
}
const cfg: NewsConfig = (site as { news?: NewsConfig }).news ?? {};

let cache: Promise<NewsItem[]> | undefined;

async function feedItems(): Promise<NewsItem[]> {
  const url = process.env.NEWS_FEED_URL ?? import.meta.env.NEWS_FEED_URL;
  if (url) {
    try {
      const u = new URL(url);
      if (!u.searchParams.has('nb')) u.searchParams.set('nb', '150'); // FreshRSS: how many items
      const res = await fetch(u, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': `${site.siteName} news headlines` } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const items = parseFeed(await res.text(), cfg) as NewsItem[];
      if (items.length) return items;
      console.warn('[news] feed had no items; using the saved snapshot');
    } catch (e) {
      console.warn(`[news] could not read NEWS_FEED_URL (${(e as Error).message}); using the saved snapshot`);
    }
  }
  return snapshot as NewsItem[];
}

/** All news for the site: town headlines plus our own published posts, newest first. */
export function allNews(): Promise<NewsItem[]> {
  cache ??= (async () => {
    const own: NewsItem[] = (await publishedPosts()).map((p) => ({
      title: p.data.title, url: `/${p.id}/`, date: p.data.date.toISOString(), source: site.siteName, internal: true,
    }));
    return tidy([...own, ...(await feedItems())], cfg) as NewsItem[];
  })();
  return cache;
}

