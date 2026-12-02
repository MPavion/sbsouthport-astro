import { site } from '../lib/site';
export const GET = () =>
  new Response(`User-agent: *\nDisallow: /keystatic/\nDisallow: /api/\nDisallow: /setup/\nSitemap: ${site.siteUrl}/sitemap-index.xml\n`, { headers: { 'Content-Type': 'text/plain' } });
