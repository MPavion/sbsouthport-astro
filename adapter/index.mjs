// Lets Astro 7 run on Cloudflare Pages. The official @astrojs/cloudflare adapter stopped supporting Pages
// in v13 and only works on Cloudflare Workers, so this small one takes its place. Pages in the site are built
// ahead of time as before; the few live ones (admin, forms, accounts) go into dist/_worker.js/.
// public/_routes.json decides which addresses reach the live code.
import { getPlatformProxy } from 'wrangler';

export default function cloudflarePages() {
  return {
    name: 'cloudflare-pages',
    hooks: {
      'astro:config:setup': ({ config, updateConfig }) => {
        updateConfig({
          build: {
            client: config.outDir,
            server: new URL('./_worker.js/', config.outDir),
            serverEntry: 'index.js',
            redirects: false,
          },
          vite: {
            plugins: [
              {
                name: 'cloudflare-pages:imports',
                enforce: 'pre',
                resolveId(id) {
                  if (id.startsWith('cloudflare:')) return { id, external: true };
                },
              },
            ],
          },
        });
      },
      'astro:config:done': ({ setAdapter }) => {
        setAdapter({
          name: 'cloudflare-pages',
          entrypointResolution: 'auto',
          serverEntrypoint: new URL('./server.mjs', import.meta.url),
          adapterFeatures: { buildOutput: 'server', middlewareMode: 'classic' },
          supportedAstroFeatures: {
            serverOutput: 'stable',
            hybridOutput: 'stable',
            staticOutput: 'stable',
            sharpImageService: 'unsupported',
            envGetSecret: 'stable',
          },
        });
      },
      // `npm run dev`: gives pages the same storage and settings they get on Cloudflare, from wrangler.toml and .dev.vars.
      'astro:server:setup': async ({ server }) => {
        const { env, cf, caches, ctx, dispose } = await getPlatformProxy({ remoteBindings: false });
        server.httpServer?.on('close', dispose);
        // The admin asks for its data without the closing slash. Cloudflare adds it, but the local server answers "not found".
        server.httpServer?.prependListener('request', (req) => {
          if (/^\/api\/keystatic\/[^?]*[^/?](\?|$)/.test(req.url)) req.url = req.url.replace(/(\?|$)/, '/$1');
        });
        server.middlewares.use((req, _res, next) => {
          Reflect.set(req, Symbol.for('astro.locals'), { runtime: { env, cf, caches, ctx } });
          next();
        });
      },
      'astro:build:setup': ({ vite, target }) => {
        if (target !== 'server') return;
        // Pick the Cloudflare build of each package. The browser build of some of them needs a page to run in.
        const resolve = { conditions: ['workerd', 'worker', 'module', 'node', 'production'], noExternal: true };
        vite.environments = { ...vite.environments, ssr: { ...vite.environments?.ssr, resolve } };
        vite.define = { 'process.env': 'process.env', ...vite.define };
      },
    },
  };
}
