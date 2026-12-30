import { defineConfig, passthroughImageService } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import markdoc from '@astrojs/markdoc';
import keystatic from '@keystatic/astro';
import cloudflarePages from './adapter/index.mjs';
import site from './site.config.json' with { type: 'json' };

export default defineConfig({
  site: site.siteUrl,
  trailingSlash: 'always',
  output: 'static',
  // Astro 7 drops the space between neighbouring links, badges and words by default. Keep them.
  compressHTML: true,
  adapter: cloudflarePages(),
  image: { service: passthroughImageService() },
  integrations: [
    react(),
    markdoc(),
    keystatic(),
    sitemap({ filter: (page) => !page.includes('/keystatic') }),
  ],
});
