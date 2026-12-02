import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { publishedPosts } from '../lib/data';
import { site, town } from '../lib/site';
export async function GET(context: APIContext) {
  const posts = (await publishedPosts()).slice(0, 50);
  return rss({
    title: `${site.siteName} news`,
    description: `News and new businesses in ${town}`,
    site: context.site!,
    items: posts.map((p) => ({ title: p.data.title, pubDate: p.data.date, description: p.data.excerpt ?? '', link: `/${p.id}/` })),
  });
}
