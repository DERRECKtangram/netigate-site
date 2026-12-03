// sitemap.xml with hreflang alternates for every page in every locale.
import { PAGES } from '../i18n/routes.js';
import { LOCALES, HREFLANG, DEFAULT_LOCALE } from '../i18n/config.js';
import { localizePath } from '../i18n/ui';
import { allItems } from '../lib/catalog';
import { allCases } from '../lib/cases';
import { SITE_URL, withSlash } from '../lib/seo';

export function GET() {
  const today = new Date().toISOString().slice(0, 10);
  const bases: { path: string; priority: string; lastmod?: string }[] = [
    ...PAGES.map((p) => ({ path: '/' + p.slug, priority: p.slug === '' ? '1.0' : '0.8' })),
    ...allItems().map((it) => ({
      path: `/${it.section}/${it.slug}`,
      priority: it.section === 'hardware' || it.section === 'solutions' ? '0.7' : '0.5',
      lastmod: it.date ?? undefined,
    })),
    ...allCases(DEFAULT_LOCALE).map((c) => ({ path: `/cases/${c.slug}`, priority: '0.7' })),
  ];
  const url = (path: string, lang: string) => SITE_URL + withSlash(localizePath(path, lang));
  const body = bases.flatMap((b) => LOCALES.map((lang) => `  <url>
    <loc>${url(b.path, lang)}</loc>
    <lastmod>${b.lastmod ?? today}</lastmod>
    <priority>${b.priority}</priority>
${LOCALES.map((l) => `    <xhtml:link rel="alternate" hreflang="${HREFLANG[l]}" href="${url(b.path, l)}"/>`).join('\n')}
    <xhtml:link rel="alternate" hreflang="x-default" href="${url(b.path, DEFAULT_LOCALE)}"/>
  </url>`)).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${body}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
