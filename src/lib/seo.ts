// Structured data (schema.org JSON-LD) and SEO helpers shared by the layout and pages.
import { LOCALE_HTML_LANG } from '../i18n/config.js';

export const SITE_URL = 'https://neti-gate.com';

/** Canonical form of a path: always ends with "/" (Cloudflare Pages serves /x/). */
export function withSlash(path: string) {
  if (!path || path === '/') return '/';
  const [p, q] = path.split('?');
  return (p.endsWith('/') ? p : p + '/') + (q ? '?' + q : '');
}
export const abs = (path: string) => (path.startsWith('http') ? path : SITE_URL + path);

export function organization(t: (k: string) => any) {
  const offices = t('contact.offices') ?? [];
  return {
    '@type': 'Organization',
    '@id': SITE_URL + '/#org',
    name: t('site.companyName'),
    alternateName: ['NETIGATE', 'NETIGATE CO., Ltd.', '網聯科技', 'TANGRAM'],
    url: SITE_URL + '/',
    logo: SITE_URL + '/icon-512.png',
    email: t('site.email'),
    sameAs: ['https://www.facebook.com/TANGRAMAIoT'],
    address: offices.map((o: any) => ({ '@type': 'PostalAddress', streetAddress: o.address, addressLocality: o.city })),
    contactPoint: offices.map((o: any) => ({ '@type': 'ContactPoint', telephone: o.phone, contactType: 'sales', areaServed: ['TW', 'CN', 'VN', 'TH', 'JP'] })),
  };
}

export function website(lang: string, t: (k: string) => any) {
  return {
    '@type': 'WebSite', '@id': SITE_URL + '/#website', url: SITE_URL + '/',
    name: t('site.companyName'), inLanguage: LOCALE_HTML_LANG[lang as keyof typeof LOCALE_HTML_LANG] ?? lang,
    publisher: { '@id': SITE_URL + '/#org' },
  };
}

export function breadcrumbs(items: { name: string; url: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(withSlash(it.url)) })),
  };
}

export const stripTags = (html = '') => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export function clip(s: string, n = 150) {
  if (!s) return s;
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  const at = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('. '), cut.lastIndexOf('，'), cut.lastIndexOf(', '));
  return (at > n * 0.6 ? cut.slice(0, at + 1) : cut.replace(/\s+\S*$/, '')) + '…';
}
