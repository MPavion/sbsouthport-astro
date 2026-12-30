// Runs on Cloudflare Pages for the addresses listed in public/_routes.json. See index.mjs.
import { env as settings } from 'cloudflare:workers';
import { createApp } from 'astro/app/entrypoint';
import { setGetEnv } from 'astro/env/setup';

setGetEnv((key) => {
  const value = settings[key];
  return ['string', 'number', 'boolean'].includes(typeof value) ? String(value) : undefined;
});

const app = createApp();

export default {
  async fetch(request, env, context) {
    const routeData = app.match(request);
    if (!routeData) {
      const file = await env.ASSETS.fetch(request);
      if (file.status !== 404) return file;
    }
    const response = await app.render(request, {
      routeData,
      clientAddress: request.headers.get('cf-connecting-ip') ?? undefined,
      waitUntil: context.waitUntil.bind(context),
      locals: { runtime: { env, cf: request.cf, caches, ctx: context } },
      prerenderedErrorPageFetch: (url) => env.ASSETS.fetch(url.replace(/\.html$/, '')),
    });
    const cookies = [...(app.setCookieHeaders?.(response) ?? [])];
    if (!cookies.length) return response;
    const withCookies = new Response(response.body, response);
    for (const cookie of cookies) withCookies.headers.append('Set-Cookie', cookie);
    return withCookies;
  },
};
