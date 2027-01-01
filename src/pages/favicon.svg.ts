import { readFileSync } from 'node:fs';
import { site } from '../lib/site';
// The town's own icon when it has one (brand.icon), otherwise the first two letters of its logo.
const own = (site as { brand?: { icon?: string } }).brand?.icon;
export const GET = () =>
  new Response(
    own ? readFileSync(`public${own}`, 'utf8') : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${site.colours.primary}"/><text x="16" y="22" font-family="Arial,sans-serif" font-size="15" font-weight="700" text-anchor="middle" fill="#fff">${site.logoFirst.slice(0, 2)}</text></svg>`,
    { headers: { 'Content-Type': 'image/svg+xml' } }
  );
