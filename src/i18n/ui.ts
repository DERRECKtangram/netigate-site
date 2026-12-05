// ---------------------------------------------------------------------------
// Translation runtime: dictionary loading, the t() helper (with fallback to
// the default locale), and URL/path helpers for building localized links.
// ---------------------------------------------------------------------------
import { DEFAULT_LOCALE, LOCALES } from './config.js';

import zhTW from './locales/zh-TW.json';
import zhCN from './locales/zh-CN.json';
import en from './locales/en.json';
import vi from './locales/vi.json';
import th from './locales/th.json';
import ja from './locales/ja.json';
import de from './locales/de.json';
import ms from './locales/ms.json';
import id from './locales/id.json';

export type Locale = (typeof LOCALES)[number];

const DICTS: Record<string, any> = {
  'zh-TW': zhTW,
  'zh-CN': zhCN,
  en,
  vi,
  th,
  ja,
  de,
  ms,
  id,
};

function getDeep(obj: any, path: string): any {
  return path.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

/**
 * Returns a translator bound to `lang`. Looks the key up in that language's
 * dictionary and FALLS BACK to the default locale (zh-TW) when a key is
 * missing — so a half-translated language still renders a complete page.
 * The key itself is returned as a last resort, which makes missing strings
 * obvious during development.
 *
 * Works for strings, arrays and objects, so list/section data can live in the
 * dictionaries too (e.g. t('solutions.categories')).
 */
export function useTranslations(lang: string) {
  const dict = DICTS[lang] ?? DICTS[DEFAULT_LOCALE];
  const fallback = DICTS[DEFAULT_LOCALE];
  return function t<T = any>(key: string): T {
    const v = getDeep(dict, key);
    if (v !== undefined && v !== null && v !== '') return v as T;
    const f = getDeep(fallback, key);
    if (f !== undefined) return f as T;
    return key as unknown as T;
  };
}

/** True when `lang` actually has its own value for `key` (not a fallback). */
export function hasOwnTranslation(lang: string, key: string): boolean {
  const v = getDeep(DICTS[lang], key);
  return v !== undefined && v !== null && v !== '';
}

/** Extract the locale from an Astro URL pathname. */
export function getLangFromUrl(url: URL): string {
  const [, maybeLang] = url.pathname.split('/');
  if (LOCALES.includes(maybeLang)) return maybeLang;
  return DEFAULT_LOCALE;
}

/**
 * Build a localized href for an internal route.
 *   localizePath('/solutions', 'zh-TW') -> '/solutions'
 *   localizePath('/solutions', 'en')    -> '/en/solutions'
 *   localizePath('/', 'ja')             -> '/ja/'
 */
// Pages are served as folders (/cases/), so links end with "/" to avoid a redirect on every click.
function withTrailingSlash(p: string): string {
  const m = p.match(/^([^?#]*)(.*)$/)!;
  const [, pathPart, rest] = m;
  if (pathPart.endsWith('/') || /\.[a-z0-9]{2,5}$/i.test(pathPart)) return p;
  return pathPart + '/' + rest;
}

export function localizePath(path: string, lang: string): string {
  const clean = withTrailingSlash('/' + path.replace(/^\/+/, ''));
  if (lang === DEFAULT_LOCALE) return clean;
  if (clean === '/') return `/${lang}/`;
  return `/${lang}${clean}`;
}

/** Strip the locale prefix from a pathname, returning the base route. */
export function unlocalizePath(pathname: string): string {
  const parts = pathname.split('/');
  if (LOCALES.includes(parts[1])) {
    const rest = '/' + parts.slice(2).join('/');
    return rest === '/' ? '/' : rest.replace(/\/$/, '');
  }
  return pathname === '/' ? '/' : pathname.replace(/\/$/, '');
}
