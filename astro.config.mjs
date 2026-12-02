import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { LOCALES, DEFAULT_LOCALE } from './src/i18n/config.js';

// Production URL — change to your real domain before deploying.
const SITE = 'https://www.netigate.com';

export default defineConfig({
  site: SITE,
  // i18n routing is handled manually via a [lang] dynamic segment
  // (default locale zh-TW is served at the site root, every other
  // locale under /<code>/ — mirroring the existing site).
  i18n: {
    defaultLocale: DEFAULT_LOCALE,
    locales: [...LOCALES],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  // Plain sitemap of all pages. Per-page hreflang alternates are emitted in
  // BaseLayout.astro, so SEO locale signalling is covered without the sitemap
  // i18n option (which crashed @astrojs/sitemap's build:done hook).
  integrations: [sitemap()],
});
