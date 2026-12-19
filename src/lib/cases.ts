// Customer case studies (from the TANGRAM AIoT Facebook page), written per locale in src/data/cases.json.
import data from '../data/cases.json';
import { getItem } from './catalog';
import { DEFAULT_LOCALE } from '../i18n/config.js';

export type Case = {
  slug: string; year: string; images: string[]; related: string[];
  title: string; customer: string; industry: string; summary: string;
  challenge: string[]; solution: string[]; results: string[]; video?: string | null;
};

const pick = <T,>(m: Record<string, T>, lang: string) => m[lang] ?? m[DEFAULT_LOCALE];

export function allCases(lang: string): Case[] {
  return (data as any).cases.filter((c: any) => !c.hidden).map((c: any) => {
    const images = c.images.length ? c.images : c.related.map((k: string) => getItem(k, lang)?.thumb).filter(Boolean).slice(0, 1);
    return { slug: c.slug, year: c.year, related: c.related, images, video: c.video ?? null, ...pick(c.i18n, lang) } as Case;
  });
}
export const getCase = (slug: string, lang: string) => allCases(lang).find((c) => c.slug === slug);

export function milestones(lang: string) {
  return (data as any).milestones.map((m: any) => ({ date: m.date, image: m.image, ...pick(m.i18n, lang) })) as
    { date: string; image: string | null; title: string; text: string }[];
}
