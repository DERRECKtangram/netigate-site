// Admin login sessions: a signed cookie (HMAC-SHA256), valid 30 days.
// The signing key is derived from the current password hash, so changing the password logs out every device.
const enc = new TextEncoder();
export const COOKIE = 'ng_admin';
export const MAX_AGE = 30 * 86400; // seconds

async function secret(env) {
  let stored = null;
  try { stored = (await env.DB.prepare("SELECT v FROM settings WHERE k='admin_pw'").first())?.v || null; } catch {}
  return 'netigate-session|' + (stored || env.ADMIN_PASSWORD || '');
}
async function hmac(env, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(await secret(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

export async function makeCookie(env) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const nonce = [...crypto.getRandomValues(new Uint8Array(9))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const payload = `${exp}.${nonce}`;
  const value = `${payload}.${await hmac(env, payload)}`;
  return `${COOKIE}=${value}; Path=/admin; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Strict`;
}
export const clearCookie = () => `${COOKIE}=; Path=/admin; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

export async function validSession(request, env) {
  const m = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return false;
  const parts = m[1].split('.');
  if (parts.length !== 3) return false;
  const [exp, nonce, sig] = parts;
  if (!(Number(exp) > Date.now() / 1000)) return false;
  return same(sig, await hmac(env, `${exp}.${nonce}`));
}
