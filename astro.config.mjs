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
  integrations: [
    sitemap({
      i18n: {
        defaultLocale: DEFAULT_LOCALE,
        locales: {
          'zh-TW': 'zh-Hant',
          'zh-CN': 'zh-Hans',
          en: 'en',
          vi: 'vi',
          th: 'th',
          ja: 'ja',
        },
      },
    }),
  ],
});
