// Login gate for /admin. Signed-in browsers carry a session cookie (see _lib/session.js);
// everyone else gets the login page. Works in installed (PWA / home-screen) mode, where the
// browser's built-in password box is not shown.
import { validSession } from '../_lib/session.js';
import { ensureSecurityTables } from '../_lib/security.js';

// Files and endpoints reachable without signing in.
const PUBLIC = new Set([
  '/admin/login', '/admin/login.html', '/admin/login/', '/admin/login.js', '/admin/app.css',
  '/admin/manifest.webmanifest', '/admin/icon-192.png', '/admin/icon-512.png', '/admin/apple-touch-icon.png',
  '/admin/api/login', '/admin/sw.js',
]);

const secure = (res) => {
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'no-store');
  out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  out.headers.set('Referrer-Policy', 'no-referrer');
  out.headers.delete('Access-Control-Allow-Origin');
  return out;
};

export async function onRequest({ request, env, next }) {
  if (!env.DB) return new Response('後台暫時無法使用', { status: 503 });
  await ensureSecurityTables(env.DB);
  const path = new URL(request.url).pathname;

  if (PUBLIC.has(path) || (await validSession(request, env))) return secure(await next());

  if (path.startsWith('/admin/api/')) {
    return new Response(JSON.stringify({ error: '請重新登入', login: true }), { status: 401, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  return new Response(null, { status: 302, headers: { Location: '/admin/login', 'Cache-Control': 'no-store' } });
}
