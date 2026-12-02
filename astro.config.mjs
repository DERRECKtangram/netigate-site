import { defineConfig } from 'astro/config';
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
  // No sitemap integration: @astrojs/sitemap's build:done hook crashed against
  // this project's i18n config. Per-page hreflang + canonical are emitted in
  // BaseLayout.astro, so locale signalling for SEO is already covered. A
  // sitemap.xml can be re-added later with a known-compatible setup.
  integrations: [],
});
