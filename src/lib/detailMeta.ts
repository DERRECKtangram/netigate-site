import { getItem, getCategories } from './catalog';
import { localizePath } from '../i18n/ui';
import { breadcrumbs, stripTags, clip, abs, withSlash, SITE_URL } from './seo';
import { LOCALE_HTML_LANG } from '../i18n/config.js';

/** Title, description, image and JSON-LD for a catalog detail page. */
export function detailMeta(itemKey: string, lang: string, t: (k: string) => any) {
  const it = getItem(itemKey, lang)!;
  const section = t('nav.' + it.section);
  const brand = t('site.companyShort');
  const body = stripTags([it.summary, it.html, ...(it.tabs ?? []).map((x) => x.html)].join(' '));
  const sameLang = it.bodyLang === lang;
  // teaser first, then body text in the same language, to reach a useful snippet length
  const parts = [it.teaser, sameLang ? body : ''].filter(Boolean) as string[];
  let desc = parts.join(' ').trim();
  if (desc.length < 70) desc = [desc, `${it.title} — ${section} | ${t('site.companyName')}`].filter(Boolean).join(' · ');
  const description = clip(desc, 155);
  const codePart = it.code && it.section === 'hardware' && it.code !== it.title ? ` ${it.code}` : '';
  let title = `${it.title}${codePart} | ${section} | ${brand}`;
  if (title.length > 65) title = `${it.title}${codePart} | ${brand}`;
  const url = abs(withSlash(localizePath(`/${it.section}/${it.slug}`, lang)));
  const image = it.images?.[0] ?? it.thumb ?? undefined;
  const cat = it.category ? getCategories(it.section, lang).find((c) => c.key === it.category) : undefined;
  const crumbs = [
    { name: t('nav.home'), url: localizePath('/', lang) },
    { name: section, url: localizePath('/' + it.section, lang) },
    { name: it.title, url: localizePath(`/${it.section}/${it.slug}`, lang) },
  ];
  const inLanguage = LOCALE_HTML_LANG[lang as keyof typeof LOCALE_HTML_LANG] ?? lang;
  let main: any;
  if (it.section === 'hardware' || it.section === 'solutions') {
    // B2B hardware/solutions have no public price or reviews, so they are described as a product
    // page (ItemPage) rather than schema.org Product: Google requires offers/review/aggregateRating
    // on Product and reports it as a critical "product snippet" error otherwise.
    main = {
      '@type': 'ItemPage', '@id': url + '#page', name: it.title, url, description, inLanguage,
      ...(image ? { primaryImageOfPage: { '@type': 'ImageObject', url: abs(image) }, image: [abs(image)] } : {}),
      isPartOf: { '@id': SITE_URL + '/#website' },
      publisher: { '@id': SITE_URL + '/#org' },
      about: {
        '@type': 'Thing', name: it.title, description,
        ...(it.code ? { identifier: it.code } : {}),
        ...(image ? { image: abs(image) } : {}),
      },
      ...(cat ? { keywords: cat.name } : {}),
    };
  } else {
    main = {
      '@type': it.section === 'news' ? 'NewsArticle' : it.section === 'support' ? 'TechArticle' : 'Article',
      '@id': url + '#article', headline: it.title, url, description, inLanguage,
      ...(it.date ? { datePublished: it.date } : {}),
      ...(image ? { image: [abs(image)] } : {}),
      author: { '@id': SITE_URL + '/#org' }, publisher: { '@id': SITE_URL + '/#org' },
      mainEntityOfPage: url,
    };
  }
  return {
    title, description, image,
    type: main['@type'] === 'ItemPage' ? 'website' : 'article',
    jsonLd: [main, breadcrumbs(crumbs)],
  };
}
