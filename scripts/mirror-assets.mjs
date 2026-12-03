// Copies every legacy www.netigate.com image referenced by catalog.json into
// public/legacy/ and rewrites the catalog to use the local copies, so the new
// site no longer depends on the old host.   node scripts/mirror-assets.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const CAT = new URL('../src/data/catalog.json', import.meta.url);
const PUB = new URL('../public/', import.meta.url);
let text = readFileSync(CAT, 'utf8');
const urls = [...new Set(text.match(/https:\/\/www\.netigate\.com\/file\/[^"\\\s)]+\.(?:jpe?g|png|gif|webp|svg)/gi) ?? [])];
console.log('images:', urls.length);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0;
for (const u of urls) {
  const rel = 'legacy' + new URL(u).pathname.replace(/^\/file/, '');
  const dest = new URL(rel, PUB);
  if (!existsSync(dest)) {
    let done = false;
    for (let i = 0; i < 3 && !done; i++) {
      try {
        const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (netigate-site importer)' } });
        const ct = r.headers.get('content-type') || '';
        if (!r.ok || !ct.startsWith('image/')) throw new Error(`${r.status} ${ct}`);
        mkdirSync(dirname(dest.pathname), { recursive: true });
        writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
        done = true;
      } catch (e) { console.log('retry', u, String(e)); await sleep(2500); }
    }
    if (!done) { console.log('FAILED', u); continue; }
    await sleep(300);
  }
  text = text.split(u).join('/' + rel);
  ok++;
}
writeFileSync(CAT, text);
console.log('mirrored', ok, 'of', urls.length);
