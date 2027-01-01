// Accessibility check: opens the built pages at desktop and phone size and fails if axe-core finds a problem
// (WCAG 2.2 A and AA, plus its good-practice rules) or a page scrolls sideways at 320px wide.
// Run `npm run build`, then `npm run a11y`. First time on a computer: `npx playwright install chromium`.
// It can't replace trying a page with a keyboard and a screen reader.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

// One page of each kind. Add a page here when a new kind is built.
const pages = [
  '/',
  '/categories/',
  '/listing-category/plumber/',
  '/listing/clean-cars/',
  '/claim/clean-cars/',
  '/search/',
  '/add-business/',
  '/for-businesses/',
  '/whats-on/',
  '/whats-on/submit/',
  '/community-groups/',
  '/day-out/',
  '/day-out/nearby/',
  '/charities/',
  '/mental-health-support/',
  '/news/',
  '/interesting/',
  '/about/',
  '/contact/',
  '/privacy/',
  '/accessibility/',
];

const dist = new URL('../dist/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  for (const file of extname(path) ? [path] : [`${path}/index.html`, `${path}.html`]) {
    try {
      const body = await readFile(join(dist, file));
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
      return res.end(body);
    } catch {}
  }
  res.writeHead(404).end();
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const problems = [];
const jobs = pages.flatMap((path) => [1280, 390].map((width) => ({ path, width })));
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let job; (job = jobs.shift()); ) {
    const { path, width } = job;
    const say = (text) => problems.push(`${path} (${width}px) ${text}`);
    const context = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: 'reduce' });
    try {
      // Only this site's own files: other websites must not decide whether the check passes.
      await context.route((url) => url.origin !== base, (route) => route.abort());
      const page = await context.newPage();
      const response = await page.goto(base + path, { waitUntil: 'load' });
      if (response.status() !== 200) { say(`did not open (${response.status()})`); continue; }
      // A faint page texture stops axe measuring text contrast, so take it off first.
      await page.addStyleTag({ content: 'html, body { background-image: none !important; }' });
      await page.waitForTimeout(500);
      // Map pins overlap when businesses are close together; the same businesses are in the list beside the map.
      const { violations } = await new AxeBuilder({ page }).exclude('.leaflet-marker-pane').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      for (const v of violations) for (const n of v.nodes.slice(0, 3)) say(`${v.help} [${v.id}]\n    ${n.html.slice(0, 160)}\n    ${(n.any[0] ?? n.all[0] ?? n.none[0])?.message ?? ''}`);
      if (width === 390) {
        await page.setViewportSize({ width: 320, height: 700 });
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (extra > 0) say(`scrolls sideways by ${extra}px on a 320px screen`);
      }
    } finally {
      await context.close();
    }
  }
}));
await browser.close();
server.close();

if (problems.length) {
  console.error(`${problems.length} accessibility problem(s):\n\n${problems.join('\n\n')}`);
  process.exit(1);
}
console.log(`Accessibility check passed: ${pages.length} pages, desktop and phone.`);
