#!/usr/bin/env node
/* ===========================================================================
 * Auto-translation for the NETIGATE multilingual site.
 *
 * Source of truth:  src/i18n/locales/zh-TW.json
 * Targets:          every other locale in src/i18n/config.js
 *
 * What it does
 *   - Walks the source tree. For every translatable string that the target is
 *     MISSING, it calls a translation provider and fills it in.
 *   - Existing target strings are kept (human edits are never overwritten),
 *     unless you pass --force. Even with --force, any key listed in
 *     src/i18n/locales/_locks.json for that locale is preserved.
 *   - Brand / technical terms in src/data/glossary.json are protected: the
 *     provider is told to keep them verbatim.
 *   - Pure non-text values (dates, phone numbers, emails, product codes) are
 *     copied from the source as-is, never sent to the API.
 *
 * Usage
 *   TRANSLATE_PROVIDER=openai OPENAI_API_KEY=sk-...  node scripts/translate.mjs
 *   TRANSLATE_PROVIDER=deepl  DEEPL_API_KEY=...       node scripts/translate.mjs
 *   node scripts/translate.mjs --check          # report missing keys, no API
 *   node scripts/translate.mjs --locale vi      # only one target
 *   node scripts/translate.mjs --force          # retranslate (respects _locks)
 *
 * Requires Node 18+ (global fetch).
 * ===========================================================================*/
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const LOCALES_DIR = resolve(ROOT, 'src/i18n/locales');

// --- config (kept in sync with src/i18n/config.js) ---
const DEFAULT_LOCALE = 'zh-TW';
const TARGETS = ['zh-CN', 'en', 'vi', 'th', 'ja'];
const LANG_NAMES = {
  'zh-CN': 'Simplified Chinese',
  en: 'English',
  vi: 'Vietnamese',
  th: 'Thai',
  ja: 'Japanese',
};

// --- CLI args ---
const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const FORCE = args.includes('--force');
const onlyIdx = args.indexOf('--locale');
const ONLY = onlyIdx !== -1 ? args[onlyIdx + 1] : null;

const glossary = JSON.parse(readFileSync(resolve(ROOT, 'src/data/glossary.json'), 'utf8'));
const KEEP = glossary.keep || [];
const KEEP_SET = new Set(KEEP.map((s) => s.toLowerCase()));

const readJSON = (p) => JSON.parse(readFileSync(p, 'utf8'));
const writeJSON = (p, o) => writeFileSync(p, JSON.stringify(o, null, 2) + '\n', 'utf8');

// Walk helpers: flatten string leaves to dotted paths (arrays use [i]).
function flatten(obj, prefix = '', out = {}) {
  if (typeof obj === 'string') { out[prefix] = obj; return out; }
  if (Array.isArray(obj)) { obj.forEach((v, i) => flatten(v, `${prefix}[${i}]`, out)); return out; }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  }
  return out;
}
function getPath(obj, path) {
  const parts = path.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
  return parts.reduce((a, k) => (a == null ? undefined : a[k]), obj);
}
function setPath(obj, path, value) {
  const parts = path.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    const nextIsIdx = /^\d+$/.test(parts[i + 1]);
    if (cur[k] == null) cur[k] = nextIsIdx ? [] : {};
    cur = cur[k];
  }
  cur[parts[parts.length - 1]] = value;
}

// A value is "not text" (copy as-is, don't translate) when it has no letters,
// is an exact glossary term, or looks like a url/email.
function isNonText(s) {
  if (!/\p{L}/u.test(s)) return true;               // dates, phones, codes
  if (KEEP_SET.has(s.toLowerCase())) return true;    // exact brand term
  if (/^(https?:|mailto:)/i.test(s)) return true;
  return false;
}

// --- providers -------------------------------------------------------------
async function translateBatch(texts, targetLang) {
  const provider = (process.env.TRANSLATE_PROVIDER || 'openai').toLowerCase();
  if (provider === 'openai') return openai(texts, targetLang);
  if (provider === 'deepl') return deepl(texts, targetLang);
  if (provider === 'google') return google(texts, targetLang);
  throw new Error(`Unknown TRANSLATE_PROVIDER: ${provider}`);
}

async function openai(texts, targetLang) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('OPENAI_API_KEY not set');
  const model = process.env.TRANSLATE_MODEL || 'gpt-4o-mini';
  const sys =
    `You are a professional technical translator for an industrial IoT company. ` +
    `Translate each item from Traditional Chinese into ${LANG_NAMES[targetLang] || targetLang}. ` +
    `Keep a professional B2B marketing tone. ` +
    `NEVER translate these terms, keep them verbatim: ${KEEP.join(', ')}. ` +
    `Preserve any placeholder like {year} exactly. ` +
    `Return ONLY a JSON array of translated strings, same length and order as the input.`;
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: JSON.stringify(texts) },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  const data = await res.json();
  let content = data.choices[0].message.content.trim();
  content = content.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const arr = JSON.parse(content);
  if (!Array.isArray(arr) || arr.length !== texts.length)
    throw new Error('OpenAI returned wrong array length');
  return arr;
}

async function deepl(texts, targetLang) {
  const key = process.env.DEEPL_API_KEY;
  if (!key) throw new Error('DEEPL_API_KEY not set');
  const map = { 'zh-CN': 'ZH', en: 'EN', vi: 'VI', th: 'TH', ja: 'JA' };
  const host = key.endsWith(':fx') ? 'api-free.deepl.com' : 'api.deepl.com';
  const body = new URLSearchParams();
  body.set('target_lang', map[targetLang] || targetLang.toUpperCase());
  body.set('source_lang', 'ZH');
  body.set('tag_handling', 'xml');
  body.set('ignore_tags', 'x');
  // protect glossary terms with <x> tags
  const protect = (s) => {
    let out = s;
    for (const term of KEEP) out = out.split(term).join(`<x>${term}</x>`);
    return out;
  };
  for (const t of texts) body.append('text', protect(t));
  const res = await fetch(`https://${host}/v2/translate`, {
    method: 'POST',
    headers: { Authorization: `DeepL-Auth-Key ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) throw new Error(`DeepL ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.translations.map((t) => t.text.replace(/<\/?x>/g, ''));
}

async function google(texts, targetLang) {
  const key = process.env.GOOGLE_API_KEY;
  if (!key) throw new Error('GOOGLE_API_KEY not set');
  const map = { 'zh-CN': 'zh-CN', en: 'en', vi: 'vi', th: 'th', ja: 'ja' };
  const res = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: texts, source: 'zh-TW', target: map[targetLang], format: 'text' }),
  });
  if (!res.ok) throw new Error(`Google ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.data.translations.map((t) => t.translatedText);
}

// --- main ------------------------------------------------------------------
async function run() {
  const source = readJSON(resolve(LOCALES_DIR, `${DEFAULT_LOCALE}.json`));
  const srcFlat = flatten(source);
  const targets = (ONLY ? [ONLY] : TARGETS).filter((l) => l !== DEFAULT_LOCALE);

  for (const locale of targets) {
    const file = resolve(LOCALES_DIR, `${locale}.json`);
    const target = existsSync(file) ? readJSON(file) : {};
    const locksFile = resolve(LOCALES_DIR, '_locks.json');
    const locks = existsSync(locksFile) ? (readJSON(locksFile)[locale] || []) : [];
    const lockSet = new Set(locks);

    // decide which paths need translation
    const todo = [];
    for (const [path, srcVal] of Object.entries(srcFlat)) {
      const existing = getPath(target, path);
      const hasExisting = existing !== undefined && existing !== null && existing !== '';
      if (hasExisting && (!FORCE || lockSet.has(path))) continue;
      if (isNonText(srcVal)) { setPath(target, path, srcVal); continue; }
      todo.push([path, srcVal]);
    }

    if (CHECK) {
      console.log(`${locale}: ${todo.length} string(s) need translation`);
      continue;
    }
    if (todo.length === 0) { console.log(`${locale}: up to date`); continue; }

    console.log(`${locale}: translating ${todo.length} string(s)…`);
    const BATCH = 40;
    for (let i = 0; i < todo.length; i += BATCH) {
      const slice = todo.slice(i, i + BATCH);
      const out = await translateBatch(slice.map(([, v]) => v), locale);
      slice.forEach(([path], j) => setPath(target, path, out[j]));
      process.stdout.write(`  ${Math.min(i + BATCH, todo.length)}/${todo.length}\r`);
    }
    writeJSON(file, target);
    console.log(`\n${locale}: written → ${file}`);
  }
  if (CHECK) console.log('\n(check only — no files written)');
}

run().catch((e) => { console.error(e); process.exit(1); });
