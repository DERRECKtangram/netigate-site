// Sign in / sign out for the admin.
import { checkPassword } from '../../_lib/adminpw.js';
import { clientKey, isLocked, recordFail, clearFails, audit, MAX_FAILS } from '../../_lib/security.js';
import { makeCookie, clearCookie } from '../../_lib/session.js';

const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: '來源不正確' }, 403);
  let b = {};
  try { b = await request.json(); } catch {}
  const db = env.DB;

  if (b.action === 'logout') {
    await audit(db, request, 'logout', '登出後台', await clientKey(request, env));
    return json({ ok: true }, 200, { 'Set-Cookie': clearCookie() });
  }

  const key = await clientKey(request, env);
  if (await isLocked(db, key)) return json({ error: '密碼錯誤次數過多，請 15 分鐘後再試' }, 429);
  const pw = String(b.password || '');
  if (!pw || !(await checkPassword(env, pw))) {
    if (pw) {
      const n = await recordFail(db, key);
      if (n >= MAX_FAILS) { await audit(db, request, 'lockout', `連續 ${n} 次密碼錯誤，已暫停登入 15 分鐘`, key); return json({ error: '密碼錯誤次數過多，請 15 分鐘後再試' }, 429); }
      await audit(db, request, 'login_fail', `密碼錯誤（第 ${n} 次）`, key);
    }
    return json({ error: '密碼不正確' }, 401);
  }
  await clearFails(db, key);
  const ua = request.headers.get('user-agent') || '';
  const dev = /iphone|ipad|android|mobi/i.test(ua) ? '手機' : '電腦';
  await audit(db, request, 'login', `登入後台（${dev}）`, key);
  return json({ ok: true }, 200, { 'Set-Cookie': await makeCookie(env) });
}
