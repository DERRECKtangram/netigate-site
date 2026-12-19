// Product promo landing pages (src/data/promos.json), 6 locales.
import data from '../data/promos.json';
import { DEFAULT_LOCALE } from '../i18n/config.js';
export const PROMO_SLUGS = Object.keys(data) as string[];
export function getPromo(slug: string, lang: string) {
  const p = (data as any)[slug];
  const c = p.i18n[lang] ?? p.i18n[DEFAULT_LOCALE];
  return {
    slug, image: p.image as string | null, related: p.related as string[],
    youtube: (p.youtube ?? null) as string | null,
    files: p.videos as string[], captions: c.videos as string[],
    cta2Href: p.cta2 as string | null, cta2Label: c.cta2 as string | null,
    eyebrow: c.eyebrow, title: c.title, lead: c.lead, cta: c.cta, videosTitle: c.videosTitle,
    sections: c.sections, closing: c.closing, metaTitle: c.metaTitle, metaDesc: c.metaDesc,
    offer: (c.offer ?? null) as [string, string] | null,
    stats: (c.stats ?? []) as [string, string][],
    faq: (c.faq ?? []) as { q: string; a: string }[],
  };
}
