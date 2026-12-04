import { audit, clientKey } from '../../_lib/security.js';

// Name a visitor and/or exclude them (e.g. ourselves) from the statistics.
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: '來源不正確' }, 403);
  let b;
  try { b = await request.json(); } catch { return json({ error: '資料格式錯誤' }, 400); }
  const vid = String(b?.vid || '');
  if (!/^[a-z0-9]{8,32}$/.test(vid)) return json({ error: '訪客編號不正確' }, 400);
  const label = String(b?.label ?? '').trim().slice(0, 40);
  const excluded = b?.excluded ? 1 : 0;
  const db = env.DB;
  await db.prepare('CREATE TABLE IF NOT EXISTS visitor_notes (vid TEXT PRIMARY KEY, label TEXT, excluded INTEGER NOT NULL DEFAULT 0, ts INTEGER)').run();
  if (!label && !excluded) await db.prepare('DELETE FROM visitor_notes WHERE vid = ?').bind(vid).run();
  else await db.prepare('INSERT INTO visitor_notes (vid, label, excluded, ts) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(vid) DO UPDATE SET label = ?2, excluded = ?3, ts = ?4').bind(vid, label || null, excluded, Date.now()).run();
  await audit(db, request, excluded ? 'visitor_exclude' : 'visitor_note', `訪客 #${vid.slice(0, 6)}${label ? '（' + label + '）' : ''}${excluded ? ' 已排除' : ' 已更新'}`, await clientKey(request, env));
  return json({ ok: true });
}
