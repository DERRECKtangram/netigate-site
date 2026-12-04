// Password gate for /admin (HTTP Basic auth; any user name).
// Password = hash saved from the dashboard (D1), or the ADMIN_PASSWORD secret if none saved yet.
import { checkPassword, basicPassword } from '../_lib/adminpw.js';

export async function onRequest({ request, env, next }) {
  if (!(await checkPassword(env, basicPassword(request)))) {
    return new Response('需要密碼', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="NETIGATE 後台", charset="UTF-8"', 'Cache-Control': 'no-store' } });
  }
  const res = await next();
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'no-store');
  out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return out;
}
