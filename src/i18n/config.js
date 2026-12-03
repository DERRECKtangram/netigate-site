// ---------------------------------------------------------------------------
// Central i18n configuration. Single source of truth for which languages the
// site supports, how they appear in the language switcher, and which one is
// the default (served at the site root with no path prefix).
// ---------------------------------------------------------------------------

/** The source language. All content is authored here first; everything else
 *  is translated from it (see scripts/translate.mjs). */
export const DEFAULT_LOCALE = 'zh-TW';

/** All supported locales, in the order they appear in the switcher. */
export const LOCALES = ['zh-TW', 'zh-CN', 'en', 'de', 'vi', 'th', 'ms', 'id', 'ja'];

/** How each locale is labelled in the language switcher (endonym). */
export const LOCALE_LABELS = {
  'zh-TW': '繁體中文',
  'zh-CN': '简体中文',
  en: 'English',
  vi: 'Tiếng Việt',
  th: 'ภาษาไทย',
  ja: '日本語',
  de: 'Deutsch',
  ms: 'Bahasa Melayu',
  id: 'Bahasa Indonesia',
};

/** BCP-47 / html lang + hreflang value for each locale. */
export const LOCALE_HTML_LANG = {
  'zh-TW': 'zh-Hant',
  'zh-CN': 'zh-Hans',
  en: 'en',
  vi: 'vi',
  th: 'th',
  ja: 'ja',
  de: 'de',
  ms: 'ms',
  id: 'id',
};

/** hreflang value used in <link rel="alternate">. */
export const HREFLANG = {
  'zh-TW': 'zh-Hant',
  'zh-CN': 'zh-Hans',
  en: 'en',
  vi: 'vi',
  th: 'th',
  ja: 'ja',
  de: 'de',
  ms: 'ms',
  id: 'id',
};

export const NON_DEFAULT_LOCALES = LOCALES.filter((l) => l !== DEFAULT_LOCALE);

export function isLocale(value) {
  return LOCALES.includes(value);
}
