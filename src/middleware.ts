import { defineMiddleware } from 'astro:middleware';

// Keystatic's own list can only open one entry at a time and its menu can't hold other links, so its home
// and Businesses screens get a button to the table where many businesses can be changed together.
// Keystatic changes screen without loading a new page, hence the check on a timer.
const BUTTON = `
<a id="edit-many" href="/admin/businesses/" hidden style="position:fixed;right:24px;bottom:24px;z-index:50;padding:12px 18px;border-radius:999px;background:#1a5f74;color:#fff;font:600 15px/1.2 system-ui,sans-serif;text-decoration:none;box-shadow:0 4px 16px rgba(0,0,0,.25)">Edit many at once</a>
<script>(() => {
  const a = document.getElementById('edit-many');
  const show = () => { a.hidden = !/^\\/keystatic(\\/branch\\/[^/]+)?(\\/collection\\/listings)?\\/?$/.test(location.pathname); };
  show();
  setInterval(show, 500);
})()</script>`;

// The site adds a closing slash to every address, but Keystatic says "Not found" when a screen's address has one
// (after a refresh, or from an Edit link in the business table). Take it off before Keystatic starts.
const NO_SLASH = `<script>/^\\/keystatic\\/.+\\/$/.test(location.pathname) && history.replaceState(null, '', location.pathname.replace(/\\/+$/, '') + location.search)</script>`;

export const onRequest = defineMiddleware(async ({ url }, next) => {
  const res = await next();
  if (!/^\/keystatic(\/|$)/.test(url.pathname) || !res.headers.get('Content-Type')?.includes('text/html')) return res;
  return new Response((await res.text()).replace(/^<!doctype html>/i, (d) => d + NO_SLASH) + BUTTON, res);
});
