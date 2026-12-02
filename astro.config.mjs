import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import markdoc from '@astrojs/markdoc';
import keystatic from '@keystatic/astro';
import cloudflare from '@astrojs/cloudflare';
import site from './site.config.json' with { type: 'json' };

export default defineConfig({
  site: site.siteUrl,
  trailingSlash: 'always',
  output: 'static',
  adapter: cloudflare({ imageService: 'passthrough' }),
  integrations: [
    react(),
    markdoc(),
    keystatic(),
    sitemap({ filter: (page) => !page.includes('/keystatic') }),
  ],
});
