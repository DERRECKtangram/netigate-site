// ---------------------------------------------------------------------------
// One-off / repeatable importer: crawls the legacy www.netigate.com site and
// writes the raw third-level content to src/data/legacy-raw.json.
// Then `node scripts/build-catalog.mjs` turns it into src/data/catalog.json.
//
//   npm i --no-save linkedom && node scripts/import-legacy.mjs
//
// The legacy CMS refuses requests closer than ~1 s apart, so this is slow on
// purpose (~2–3 minutes).
// ---------------------------------------------------------------------------
import { writeFileSync } from 'node:fs';
import { DOMParser, parseHTML } from 'linkedom';

const ABS = 'https://www.netigate.com';
const { document } = parseHTML('<!doctype html><html><body></body></html>');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const absu = (u) => { if (!u) return u; try { return new URL(u, ABS).href; } catch { return u; } };
const dec = (u) => { try { return decodeURIComponent(u); } catch { return u; } };

async function get(u) {
  for (let i = 0; i < 4; i++) {
    await sleep(1400);
    const r = await fetch(absu(u), { headers: { 'User-Agent': 'Mozilla/5.0 (netigate-site importer)', 'Accept-Language': 'zh-TW' } });
    const t = await r.text();
    if (!t.includes('請不要在1秒內連續重整')) return { t, url: r.url };
    await sleep(4000);
  }
  throw new Error('rate limited: ' + u);
}
const parse = (t) => new DOMParser().parseFromString(t, 'text/html');

const ALLOWED = new Set(['H2','H3','H4','H5','P','UL','OL','LI','BR','STRONG','B','EM','I','A','IMG','FIGURE','FIGCAPTION','TABLE','THEAD','TBODY','TR','TH','TD','IFRAME','SPAN','DIV','HR','SUP','SUB']);
function clean(node) {
  const out = document.createElement('div');
  function walk(src, dst) {
    for (const n of [...src.childNodes]) {
      if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.textContent)); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName.toUpperCase();
      if (['SCRIPT','STYLE','NOSCRIPT','BUTTON','FORM','INPUT','SVG'].includes(tag)) continue;
      const cls = n.getAttribute('class') || '';
      if (/prod-social/.test(cls)) continue;
      if (!ALLOWED.has(tag)) { walk(n, dst); continue; }
      let el;
      if (tag === 'DIV') {
        if (/\brow\b/.test(cls)) { el = document.createElement('div'); el.setAttribute('class', 'row'); }
        else if (/\bcol(-|\b)/.test(cls)) { el = document.createElement('div'); el.setAttribute('class', 'col'); }
        else { walk(n, dst); continue; }
      } else if (tag === 'SPAN' || (tag === 'I' && !n.textContent.trim())) { walk(n, dst); continue; }
      else el = document.createElement(tag.toLowerCase());
      if (tag === 'A') {
        const h = n.getAttribute('href');
        if (!h || h === '#' || h.startsWith('javascript')) { walk(n, dst); continue; }
        el.setAttribute('href', absu(h));
        if (/^https?:/.test(h) && !h.includes('netigate.com')) el.setAttribute('target', '_blank');
        if (/\bbtn\b/.test(cls)) el.setAttribute('class', 'btn');
      }
      if (tag === 'IMG') {
        const s = n.getAttribute('data-src') || n.getAttribute('src'); if (!s) continue;
        el.setAttribute('src', absu(s)); el.setAttribute('alt', n.getAttribute('alt') || ''); el.setAttribute('loading', 'lazy');
      }
      if (tag === 'IFRAME') {
        const s = n.getAttribute('src') || n.getAttribute('data-src'); if (!s) continue;
        el.setAttribute('src', absu(s)); el.setAttribute('allowfullscreen', ''); el.setAttribute('loading', 'lazy');
      }
      if (tag === 'TD' || tag === 'TH') for (const a of ['colspan', 'rowspan']) if (n.getAttribute(a)) el.setAttribute(a, n.getAttribute(a));
      dst.appendChild(el); walk(n, el);
    }
  }
  walk(node, out);
  let changed = true;
  while (changed) {
    changed = false;
    for (const e of [...out.querySelectorAll('div,p,li,ul,figure,h2,h3,h4,strong,b,em')]) {
      if (!e.textContent.trim() && !e.querySelector('img,iframe,br,hr')) { e.remove(); changed = true; }
    }
  }
  for (const e of [...out.querySelectorAll('div.row,div.col')]) {
    if (e.children.length === 1 && e.firstElementChild.matches('div.row,div.col')) e.replaceWith(...e.childNodes);
  }
  return out.innerHTML.replace(/ /g, ' ').replace(/\s+/g, ' ').replace(/> </g, '><').trim();
}
const files = (d) => [...d.querySelectorAll('a')]
  .filter((a) => /file-download/.test(a.getAttribute('href') || a.getAttribute('data-href') || ''))
  .map((a) => ({ name: a.textContent.replace(/\s+/g, ' ').trim(), url: absu(a.getAttribute('href') || a.getAttribute('data-href')) }))
  .filter((f, i, arr) => f.name && arr.findIndex((x) => x.url === f.url) === i);

// Download links, read from the raw HTML (more robust than the DOM here).
// Returns { [serviceId]: [{name,url}] } for FAQ-style listing pages, plus '_' for the page.
function filesByEntry(html) {
  const out = { _: [] };
  const parts = html.split(/data-html="\/vt-load-html\/service\/(\d+)"/);
  const grab = (chunk) => [...chunk.matchAll(/<a[^>]+href="([^"]*file-download[^"]+)"[^>]*title="([^"]+)"/g)]
    .map((m) => ({ name: m[2].replace(/&amp;/g, '&').trim(), url: new URL(m[1].replace(/^\/?(service\/)?file-download/, '/file-download'), ABS).href }))
    .filter((f, i, arr) => arr.findIndex((x) => x.url === f.url) === i);
  out._ = grab(html);
  for (let i = 1; i < parts.length; i += 2) out[parts[i]] = grab(parts[i + 1] ?? '');
  return out;
}

async function productPage(u) {
  const { t, url } = await get(u); const d = parse(t);
  const info = d.querySelector('.sm-prod-info');
  const it = {
    url: dec(url), title: info?.querySelector('h2')?.textContent.trim(),
    code: info?.querySelector('.prod-no')?.textContent.replace(/[()\s]/g, '').trim(),
    images: [...new Set([...d.querySelectorAll('#product-photo [data-path]')].map((e) => absu(e.getAttribute('data-path'))))],
    summary: clean(d.querySelector('.ib-product-dt .col-12.border') || document.createElement('div')),
    tabs: [], files: files(d),
  };
  for (const tab of d.querySelectorAll('.vt-tabs .d-flex > .vt-tab[data-html]')) {
    const h = (await get(tab.getAttribute('data-html'))).t;
    const x = document.createElement('div'); x.innerHTML = h;
    it.tabs.push({ name: tab.textContent.trim(), html: clean(x) });
  }
  return it;
}
async function articlePage(u) {
  const { t, url } = await get(u); const d = parse(t); const m = d.querySelector('main') || d.body;
  m.querySelectorAll('.vt-banner,.prod-social').forEach((e) => e.remove());
  return {
    url: dec(url), title: m.querySelector('.title-bg h2')?.textContent.trim(),
    date: m.querySelector('time')?.getAttribute('datetime')?.slice(0, 10) || null,
    html: [...m.querySelectorAll('.vt-html')].map(clean).join(''), files: files(d),
  };
}
async function listing(u, re) {
  const { t, url } = await get(u); const d = parse(t); const m = d.querySelector('main') || d.body;
  const seen = new Map();
  for (const a of m.querySelectorAll('a[href]')) {
    const h = dec(a.getAttribute('href')); if (!re.test(h)) continue;
    const full = absu(h);
    let card = a; for (let i = 0; i < 6 && card.parentElement; i++) { card = card.parentElement; if (/\bcol/.test(card.getAttribute('class') || '')) break; }
    const img = card.querySelector('[data-path],img');
    const prev = seen.get(full) || {};
    const txt = card.textContent.replace(/\s+/g, ' ').trim();
    seen.set(full, { href: full, thumb: prev.thumb || absu(img?.getAttribute('data-path') || img?.getAttribute('data-src') || img?.getAttribute('src')), text: prev.text && prev.text.length > txt.length ? prev.text : txt });
  }
  return { url: dec(url), items: [...seen.values()], page: d, raw: t };
}

const data = { importedAt: new Date().toISOString(), solutions: {}, hardware: {}, software: [], support: {}, news: [], newsList: [], about: [], log: [] };
const log = (s) => { data.log.push(s); console.log(s); };

for (const [k, u] of [['machine-tool', '/solution-product/machine-tool-iot-solutions'], ['industrial-factory', '/solution-product/industrial-factory-iot-solutions'], ['retail', '/solution-product/retail-iot-solutions'], ['tcloud', '/solution-product/tcloud-industry-solution']]) {
  const L = await listing(u, /\/no\./);
  let urls = L.items.map((i) => i.href);
  if (L.url.includes('/no.')) urls.unshift(absu(L.url.replace(/^https?:\/\/[^/]+/, '')));
  urls = [...new Set(urls.map(dec).filter((x) => x.includes(u)))];
  data.solutions[k] = { items: [] }; log(`${k}: ${urls.length}`);
  for (const x of urls) {
    try { const it = await productPage(x); it.thumb = L.items.find((i) => dec(i.href) === x)?.thumb ?? it.images[0] ?? null; data.solutions[k].items.push(it); }
    catch (e) { log('ERR ' + x + ' ' + e); }
  }
}
for (const [k, u] of [['devices', '/product/devices'], ['sensors', '/product/sensors']]) {
  const L = await listing(u, /\/no\./); data.hardware[k] = { items: [] }; log(`${k}: ${L.items.length}`);
  for (const i of L.items) {
    try { const it = await productPage(i.href); it.thumb = i.thumb; it.teaser = i.text; data.hardware[k].items.push(it); }
    catch (e) { log('ERR ' + i.href + ' ' + e); }
  }
}
{
  const L = await listing('/software-service-info', /software-service\/\d+/); log(`software: ${L.items.length}`);
  for (const i of L.items) {
    try { const it = await articlePage(i.href); it.thumb = i.thumb; it.teaser = i.text; data.software.push(it); }
    catch (e) { log('ERR ' + i.href + ' ' + e); }
  }
  data.softwareExtra = [...L.page.querySelectorAll('main a[href]')]
    .map((a) => ({ href: a.getAttribute('href'), title: a.textContent.trim() }))
    .filter((x) => !/software-service\/\d+/.test(x.href) && x.title && /^https?:/.test(x.href) && !x.href.includes('netigate.com'));
}
for (const [k, u] of [['app', '/service/tangram-app-related-document'], ['vendor-app', '/service/tangram-iiot-vendor-app-deocument'], ['cloud', '/service/tangram-cloud-doc'], ['installation', '/service/iot-device-installation-setup'], ['edm', '/service/tangram-iot-edm']]) {
  const L = await listing(u, /\/service\/[^/]+\/\d+\//);
  const name = L.page.querySelector('.vt-banner h2 .vt-value, .vt-banner h2 span')?.textContent.trim() || null;
  const fb = filesByEntry(L.raw);
  data.support[k] = { name, files: [], items: [] };
  let urls = L.items.map((i) => i.href);
  if (!urls.length && /\/\d+\//.test(L.url)) urls = [L.url];
  log(`${k}: ${urls.length} (files: ${fb._.length})`);
  for (const x of urls) {
    try {
      const a = await articlePage(x);
      const id = dec(x).match(/\/(\d+)\//)?.[1];
      const extra = [...(fb[id] ?? []), ...filesByEntry((await get(x)).t)._];
      a.files = [...a.files, ...extra].filter((f, i, arr) => arr.findIndex((y) => y.url === f.url) === i);
      data.support[k].items.push(a);
    } catch (e) { log('ERR ' + x + ' ' + e); }
  }
}
{
  const L = await listing('/info', /./);
  const m = L.page.querySelector('main');
  for (const a of m.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href'); const title = a.textContent.trim();
    if (!title || /READ MORE/i.test(title) || data.newsList.find((o) => o.href === href)) continue;
    let c = a; for (let i = 0; i < 6 && c.parentElement; i++) { c = c.parentElement; if (c.querySelector('time') && c.querySelectorAll('a[href]').length <= 3) break; }
    if (!c.querySelector('time')) continue;
    const img = c.querySelector('[data-path],img[data-src],img[src]');
    data.newsList.push({ href: absu(href), title, date: c.querySelector('time')?.getAttribute('datetime')?.slice(0, 10), thumb: img ? absu(img.getAttribute('data-path') || img.getAttribute('data-src') || img.getAttribute('src')) : null, teaser: c.querySelector('p')?.textContent.replace(/\s+/g, ' ').trim() });
  }
  log(`news list: ${data.newsList.length}`);
  for (const n of data.newsList) {
    if (!n.href.includes('netigate.com/info/news/')) continue;
    try { data.news.push({ ...(await articlePage(n.href)), thumb: n.thumb, teaser: n.teaser }); } catch (e) { log('ERR ' + n.href + ' ' + e); }
  }
}
for (const s of ['about-tangram', 'agentbrand', 'tangramiot', 'cooperation', 'certification', 'patent']) {
  try { const it = await articlePage('/about/' + s); it.slug = s; data.about.push(it); } catch (e) { log('ERR about ' + s + ' ' + e); }
}
try { data.privacy = await articlePage('/privacy'); } catch (e) { log('ERR privacy ' + e); }

// ---- Localized versions on the legacy site (/en/, /cn/) ----------------------
data.localized = { en: {}, 'zh-CN': {} };
const allPages = [
  ...Object.values(data.solutions).flatMap((c) => c.items.map((i) => ['product', i.url])),
  ...Object.values(data.hardware).flatMap((c) => c.items.map((i) => ['product', i.url])),
  ...data.software.map((i) => ['article', i.url]),
  ...Object.values(data.support).flatMap((c) => c.items.map((i) => ['article', i.url])),
  ...data.news.map((i) => ['article', i.url]),
  ...data.about.map((i) => ['article', i.url]),
];
for (const [lang, pre] of [['en', '/en'], ['zh-CN', '/cn']]) {
  let n = 0;
  for (const [kind, url] of allPages) {
    const path = new URL(encodeURI(url)).pathname;
    try {
      const probe = await get(pre + path);
      const landed = new URL(probe.url).pathname;
      if (/^\/(en|cn)\/?\/?$/.test(landed)) continue; // page has no translation → redirected home
      const page = kind === 'product' ? await productPage(pre + path) : await articlePage(pre + path);
      if (!page.title) continue;
      data.localized[lang][url] = page; n++;
    } catch (e) { log(`ERR ${lang} ${url} ${e}`); }
  }
  log(`localized ${lang}: ${n}`);
}

writeFileSync(new URL('../src/data/legacy-raw.json', import.meta.url), JSON.stringify(data, null, 1) + '\n');
console.log('done', data.log.filter((l) => l.startsWith('ERR')).length, 'errors');
