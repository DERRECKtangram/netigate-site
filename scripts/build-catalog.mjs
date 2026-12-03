// Turns src/data/legacy-raw.json (from import-legacy.mjs) into
// src/data/catalog.json, the content source for the detail pages.
//   node scripts/build-catalog.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const raw = JSON.parse(readFileSync(new URL('../src/data/legacy-raw.json', import.meta.url), 'utf8'));
const items = {};
const sections = {};

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const textOf = (html = '') => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const clip = (s = '', n = 110) => (s = s.replace(/㇠/g, '乙').replace(/㇐/g, '一').replace(/炭盤查/g, '碳盤查'), s.length > n ? s.slice(0, n).replace(/[，。,.\s]+$/, '') + '…' : s);
const firstImg = (html = '') => html.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null;
const teaserFrom = (t, title) => clip(String(t ?? '').replace(title ?? '', '').replace(/\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?/g, '').replace(/READ MORE/gi, '').replace(/\s+/g, ' ').trim());

function add(it) {
  // drop download links that the body already shows inline
  if (it.files && it.html) it.files = it.files.filter((f) => !it.html.includes(f.url.split('/').pop()));
  const key = `${it.section}/${it.slug}`;
  if (items[key]) { it.slug = `${it.slug}-2`; return add(it); }
  it.key = key; items[key] = it; return key;
}

// ---- Solutions --------------------------------------------------------------
const SOL = [
  ['machine-tool', '工具機 IoT 解決方案'],
  ['industrial-factory', '工業工廠 IoT 解決方案'],
  ['retail', '零售業、連鎖店解決方案'],
  ['tcloud', '雲市集工業館雲端解決方案'],
];
sections.solutions = { categories: SOL.map(([k, name]) => ({
  key: k, name,
  items: (raw.solutions[k]?.items ?? []).map((p) => add({
    section: 'solutions', category: k, slug: slugify(p.code || p.title),
    title: p.title, code: p.code, thumb: p.thumb ?? p.images?.[0] ?? null, images: p.images,
    teaser: clip(textOf(p.summary).replace(/^(產品介紹|購買)$/, '').replace(p.title, '').trim()) || undefined,
    summary: p.summary, tabs: p.tabs, files: p.files, source: p.url,
  })),
})) };

// ---- Hardware ---------------------------------------------------------------
const HW = [['devices', '物聯網裝置'], ['sensors', '感測器']];
sections.hardware = { categories: HW.map(([k, name]) => ({
  key: k, name,
  items: (raw.hardware[k]?.items ?? []).map((p) => add({
    section: 'hardware', category: k, slug: slugify(p.code || p.title),
    title: p.title, code: p.code !== p.title ? p.code : undefined,
    thumb: p.thumb ?? p.images?.[0] ?? null, images: p.images,
    teaser: clip(textOf(p.summary).replace(p.title, '').trim()) || teaserFrom(p.teaser, p.title), summary: p.summary, tabs: p.tabs, files: p.files, source: p.url,
  })),
})) };

// ---- Software ---------------------------------------------------------------
const SW_SLUG = { 31: 'sai-a-ai-agent', 30: 'pipedrive-crm', 29: 'sai-ems', 7: 'cloud-platform', 9: 'app' };
const swKeys = [];
for (const x of raw.softwareExtra ?? []) {
  swKeys.push(add({ section: 'software', slug: slugify(x.title) || 'demo', title: x.title, external: x.href,
    teaser: /demo/i.test(x.title) ? '依產業需求打造客製化軟體，並提供實際展示。' : undefined }));
}
for (const a of raw.software ?? []) {
  const id = a.url.match(/software-service\/(\d+)\//)?.[1];
  swKeys.push(add({ section: 'software', slug: SW_SLUG[id] ?? `item-${id}`, title: a.title, date: a.date,
    thumb: a.thumb ?? firstImg(a.html), teaser: teaserFrom(a.teaser, a.title), html: a.html, files: a.files, source: a.url }));
}
sections.software = { items: swKeys };

// ---- Support ----------------------------------------------------------------
const SUP = [['app', 'APP 相關文件'], ['vendor-app', 'Vendor APP 相關文件'], ['cloud', '平台相關文件'], ['installation', '硬體安裝與操作'], ['edm', 'EDM 型錄下載']];
sections.support = { categories: SUP.map(([k, name]) => {
  const c = raw.support[k] ?? { items: [], files: [] };
  const docItems = c.items;
  const files = (c.files ?? []).filter((f, i, arr) => arr.findIndex((x) => x.url === f.url) === i);
  return {
    key: k, name, files,
    items: docItems.map((a) => add({
      section: 'support', category: k, slug: a.url.match(/\/(\d+)\//)?.[1] ?? slugify(a.title),
      title: a.title, html: a.html, files: a.files, source: a.url,
    })),
  };
}) };

// ---- News -------------------------------------------------------------------
const newsKeys = (raw.newsList ?? []).map((n) => {
  const local = (raw.news ?? []).find((a) => decodeURI(n.href) === a.url || n.href === a.url || a.url.includes(n.href.split('/info/news/')[1]?.split('/')[0] + '/'));
  const id = n.href.match(/\/info\/news\/(\d+)\//)?.[1];
  return add({
    section: 'news', slug: id ?? (slugify(n.title).slice(0, 60) || 'news'), title: n.title, date: n.date,
    thumb: n.thumb ?? (local ? firstImg(local.html) : null), teaser: clip(n.teaser ?? '', 140),
    ...(local ? { html: local.html, files: local.files, source: local.url } : { external: n.href }),
  });
});
sections.news = { items: newsKeys };

// ---- About ------------------------------------------------------------------
const ABOUT_TEASER = {
  agentbrand: '網聯科技代理之國際品牌與產品。',
  tangramiot: 'TANGRAM 經銷夥伴與服務據點。',
  cooperation: '與設備製造商、系統整合商的合作模式。',
  certification: '網聯科技產品與服務取得之相關認證。',
  patent: 'TANGRAM 物聯網技術相關專利。',
};
sections.about = { items: (raw.about ?? []).filter((a) => a.html).map((a) => add({
  section: 'about', slug: a.slug, title: a.title, thumb: firstImg(a.html), teaser: ABOUT_TEASER[a.slug],
  html: a.html, files: a.files, source: a.url,
})) };

// ---- Localized bodies from the legacy /en/ and /cn/ pages ---------------------
for (const [lang, pages] of Object.entries(raw.localized ?? {})) {
  for (const it of Object.values(items)) {
    const p = it.source && pages[it.source];
    if (!p) continue;
    const body = {};
    if (p.title) body.title = p.title;
    for (const f of ['summary', 'html']) if (p[f]) body[f] = p[f];
    if (p.tabs?.length) body.tabs = p.tabs;
    if (p.images?.length) body.images = p.images;
    if (p.files?.length) body.files = p.files;
    it.l10n = { ...(it.l10n ?? {}), [lang]: body };
  }
}

writeFileSync(new URL('../src/data/catalog.json', import.meta.url), JSON.stringify({ sections, items }, null, 1) + '\n');
console.log('catalog:', Object.keys(items).length, 'items');
