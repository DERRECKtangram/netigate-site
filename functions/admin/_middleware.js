// Password gate for /admin (HTTP Basic auth; any user name, password = ADMIN_PASSWORD secret).
export async function onRequest({ request, env, next }) {
  const pw = env.ADMIN_PASSWORD;
  const h = request.headers.get('authorization') || '';
  let given = '';
  if (h.startsWith('Basic ')) {
    try { given = new TextDecoder().decode(Uint8Array.from(atob(h.slice(6)), (c) => c.charCodeAt(0))).split(':').slice(1).join(':'); } catch {}
  }
  if (!pw || given !== pw) {
    return new Response('需要密碼', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="NETIGATE 後台", charset="UTF-8"', 'Cache-Control': 'no-store' } });
  }
  const res = await next();
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'no-store');
  out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return out;
}
