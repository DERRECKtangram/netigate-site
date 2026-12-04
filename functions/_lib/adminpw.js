// Admin password: a PBKDF2 hash stored in D1 (settings table) overrides the ADMIN_PASSWORD secret.
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s) => Uint8Array.from(s.match(/../g).map((h) => parseInt(h, 16)));
const ITER = 100000;

async function derive(pw, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256));
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function ensureTable(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run();
}

export async function checkPassword(env, given) {
  if (!given) return false;
  let stored = null;
  if (env.DB) {
    try { stored = (await env.DB.prepare("SELECT v FROM settings WHERE k='admin_pw'").first())?.v || null; } catch {}
  }
  if (stored) {
    const [salt, hash] = stored.split(':');
    return same(await derive(given, unhex(salt)), hash);
  }
  return !!env.ADMIN_PASSWORD && same(given, env.ADMIN_PASSWORD);
}

export async function setPassword(env, pw) {
  await ensureTable(env.DB);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const v = hex(salt) + ':' + (await derive(pw, salt));
  await env.DB.prepare("INSERT INTO settings (k, v) VALUES ('admin_pw', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(v).run();
}

export function basicPassword(request) {
  const h = request.headers.get('authorization') || '';
  if (!h.startsWith('Basic ')) return '';
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(h.slice(6)), (c) => c.charCodeAt(0))).split(':').slice(1).join(':');
  } catch { return ''; }
}
