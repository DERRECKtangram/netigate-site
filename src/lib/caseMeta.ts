import { getCase } from './cases';
import { localizePath } from '../i18n/ui';
import { breadcrumbs, clip, abs, withSlash, SITE_URL } from './seo';
import { LOCALE_HTML_LANG } from '../i18n/config.js';

export function caseMeta(slug: string, lang: string, t: (k: string) => any) {
  const c = getCase(slug, lang)!;
  const brand = t('site.companyShort');
  let title = `${c.title} | ${t('nav.cases')} | ${brand}`;
  if (title.length > 70) title = `${c.title} | ${brand}`;
  const description = clip([c.summary, ...c.results].join(' '), 155);
  const path = localizePath(`/cases/${slug}`, lang);
  const url = abs(withSlash(path));
  const image = c.images[0];
  const article = {
    '@type': 'Article', '@id': url + '#article', headline: c.title, url, description,
    inLanguage: LOCALE_HTML_LANG[lang as keyof typeof LOCALE_HTML_LANG] ?? lang,
    datePublished: c.year, about: c.industry,
    ...(image ? { image: [abs(image)] } : {}),
    author: { '@id': SITE_URL + '/#org' }, publisher: { '@id': SITE_URL + '/#org' }, mainEntityOfPage: url,
  };
  const crumbs = breadcrumbs([
    { name: t('nav.home'), url: localizePath('/', lang) },
    { name: t('nav.cases'), url: localizePath('/cases', lang) },
    { name: c.title, url: path },
  ]);
  return { title, description, image, jsonLd: [article, crumbs] };
}
