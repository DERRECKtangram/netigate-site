// Password gate for /admin (HTTP Basic auth; any user name).
// Password = hash saved from the dashboard (D1), or the ADMIN_PASSWORD secret if none saved yet.
// Brute-force protection: after 8 wrong passwords from one connection within 15 minutes, login is blocked.
import { checkPassword, basicPassword } from '../_lib/adminpw.js';
import { ensureSecurityTables, clientKey, isLocked, recordFail, clearFails, audit, MAX_FAILS } from '../_lib/security.js';

const deny = (status, text) => new Response(text, {
  status,
  headers: {
    'WWW-Authenticate': 'Basic realm="NETIGATE Admin", charset="UTF-8"',
    'Cache-Control': 'no-store',
    'Content-Type': 'text/plain; charset=utf-8',
    ...(status === 429 ? { 'Retry-After': '900' } : {}),
  },
});

export async function onRequest({ request, env, next }) {
  const db = env.DB;
  if (!db) return deny(503, '後台暫時無法使用');
  await ensureSecurityTables(db);
  const key = await clientKey(request, env);
  if (await isLocked(db, key)) return deny(429, '密碼錯誤次數過多，請 15 分鐘後再試');

  const given = basicPassword(request);
  if (!(await checkPassword(env, given))) {
    if (given) {
      const n = await recordFail(db, key);
      if (n === MAX_FAILS) await audit(db, request, 'lockout', `連續 ${n} 次密碼錯誤，已暫停登入 15 分鐘`, key);
      else await audit(db, request, 'login_fail', `密碼錯誤（第 ${n} 次）`, key);
    }
    return deny(401, '需要密碼');
  }

  await clearFails(db, key);
  const path = new URL(request.url).pathname;
  if (path === '/admin/' || path === '/admin/index.html') await audit(db, request, 'login', '開啟流量後台', key);

  const res = await next();
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'no-store');
  out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  out.headers.set('Referrer-Policy', 'no-referrer');
  out.headers.delete('Access-Control-Allow-Origin');
  return out;
}
