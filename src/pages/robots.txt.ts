import { site } from '../lib/site';
export const GET = () =>
  new Response(`User-agent: *\nDisallow: /keystatic/\nDisallow: /api/\nDisallow: /setup/\nDisallow: /go/\nDisallow: /sponsor-stats/\nSitemap: ${site.siteUrl}/sitemap-index.xml\n`, { headers: { 'Content-Type': 'text/plain' } });
