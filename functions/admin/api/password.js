// Change the admin password. The middleware has already verified the current one.
import { checkPassword, setPassword } from '../../_lib/adminpw.js';
import { audit, clientKey } from '../../_lib/security.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: '來源不正確' }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ error: '資料格式錯誤' }, 400); }
  const { current = '', next = '' } = body || {};
  if (!(await checkPassword(env, current))) { await audit(env.DB, request, 'pw_fail', '修改密碼時，目前密碼輸入錯誤', await clientKey(request, env)); return json({ error: '目前的密碼不正確' }, 400); }
  if (typeof next !== 'string' || next.length < 8) return json({ error: '新密碼至少要 8 個字元' }, 400);
  if (next.length > 128) return json({ error: '新密碼太長' }, 400);
  if (!/^[\x21-\x7e]+$/.test(next)) return json({ error: '新密碼請只用英文字母、數字和符號（不能有中文或空格）' }, 400);
  if (next.includes(':')) return json({ error: '新密碼不能包含冒號「:」' }, 400);
  if (next === current) return json({ error: '新密碼和目前的密碼相同' }, 400);
  await setPassword(env, next);
  await audit(env.DB, request, 'pw_change', '後台密碼已修改', await clientKey(request, env));
  return json({ ok: true });
}
