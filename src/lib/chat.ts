// Which chat channel to offer first in each language.
// Southeast Asian factory owners message rather than fill in forms, and each market has its own app:
// Vietnam → Zalo, Thailand → LINE, Malaysia / Indonesia → WhatsApp. Japanese B2B buyers expect an
// inquiry form, so the Japanese site leads with the form on /ja/contact/.
import social from '../data/social.json';
import { localizePath } from '../i18n/ui';

export interface Chan { key: string; label: string; url: string; color: string; external: boolean }

const APPS: Record<string, () => Chan | null> = {
  whatsapp: () => ({ key: 'whatsapp', label: 'WhatsApp', url: social.whatsapp.url, color: '#25d366', external: true }),
  line: () => ({ key: 'line', label: 'LINE', url: social.line.url, color: '#06c755', external: true }),
  // Shown only once a Zalo number is set in src/data/social.json.
  zalo: () => ((social as any).zalo?.url ? { key: 'zalo', label: 'Zalo', url: (social as any).zalo.url, color: '#0068ff', external: true } : null),
};

const ORDER: Record<string, string[]> = {
  'zh-TW': ['line', 'whatsapp'],
  'zh-CN': ['whatsapp', 'line'],
  en: ['whatsapp', 'line'],
  de: ['whatsapp'],
  vi: ['zalo', 'whatsapp'],
  th: ['line', 'whatsapp'],
  ms: ['whatsapp'],
  id: ['whatsapp'],
  ja: ['form', 'line'],
};

/** Button text, "{ch}" is the channel name. */
const VIA: Record<string, string> = {
  'zh-TW': '用 {ch} 傳給我們', 'zh-CN': '用 {ch} 发给我们', en: 'Send via {ch}', de: 'Per {ch} senden',
  vi: 'Gửi qua {ch}', th: 'ส่งทาง {ch}', ms: 'Hantar melalui {ch}', id: 'Kirim lewat {ch}', ja: '{ch} で送る',
};
const FORM_LABEL: Record<string, string> = { ja: 'フォームで送る' };

/** The chat channels for a language, most preferred first, with their button text. */
export function chatChannels(lang: string): (Chan & { cta: string })[] {
  const via = VIA[lang] ?? VIA.en;
  return (ORDER[lang] ?? ORDER.en)
    .map((k) => (k === 'form'
      ? { key: 'form', label: FORM_LABEL[lang] ?? 'Form', url: localizePath('/contact', lang) + '#inquiry', color: '#0083ab', external: false }
      : APPS[k]?.() ?? null))
    .filter((c): c is Chan => !!c)
    .map((c) => ({ ...c, cta: c.key === 'form' ? c.label : via.replace('{ch}', c.label) }));
}

/** Languages whose contact page carries the inquiry form. */
export const FORM_LANGS = ['ja'];
