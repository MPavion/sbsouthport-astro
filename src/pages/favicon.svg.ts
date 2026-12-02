import { site } from '../lib/site';
export const GET = () =>
  new Response(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${site.colours.primary}"/><text x="16" y="22" font-family="Arial,sans-serif" font-size="15" font-weight="700" text-anchor="middle" fill="#fff">${site.logoFirst.slice(0, 2)}</text></svg>`,
    { headers: { 'Content-Type': 'image/svg+xml' } }
  );
