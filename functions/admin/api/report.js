// Daily email report settings + test send (via the REPORT service binding to the netigate-daily-report Worker).
import { audit, clientKey } from '../../_lib/security.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i;

async function load(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run();
  const rows = (await db.prepare("SELECT k, v FROM settings WHERE k IN ('report_to','report_on')").all()).results;
  const m = Object.fromEntries(rows.map((r) => [r.k, r.v]));
  return { to: (m.report_to || '').split(/[\s,;]+/).filter(Boolean), on: m.report_on !== '0' };
}

export async function onRequestGet({ env }) {
  return json({ ...(await load(env.DB)), time: '每天早上 7:53（台灣時間）', bound: !!env.REPORT });
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: '來源不正確' }, 403);
  let b;
  try { b = await request.json(); } catch { return json({ error: '資料格式錯誤' }, 400); }
  const db = env.DB;

  if (b.action === 'test') {
    if (!env.REPORT) return json({ error: '寄信服務尚未連線，請稍後再試' }, 503);
    const r = await env.REPORT.fetch('https://report/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
    const res = await r.json().catch(() => ({ ok: false, error: '寄信服務沒有回應' }));
    return json(res);
  }

  const list = String(b.to || '').split(/[\s,;]+/).filter(Boolean);
  const bad = list.filter((e) => !EMAIL_RE.test(e));
  if (bad.length) return json({ error: `信箱格式不正確：${bad.join('、')}` }, 400);
  if (list.length > 5) return json({ error: '最多 5 個收件信箱' }, 400);
  await load(db);
  await db.batch([
    db.prepare("INSERT INTO settings (k, v) VALUES ('report_to', ?1) ON CONFLICT(k) DO UPDATE SET v = ?1").bind(list.join(',')),
    db.prepare("INSERT INTO settings (k, v) VALUES ('report_on', ?1) ON CONFLICT(k) DO UPDATE SET v = ?1").bind(b.on === false ? '0' : '1'),
  ]);
  await audit(db, request, 'report_settings', `每日報表${b.on === false ? '已關閉' : '已開啟'}，收件：${list.join('、') || '（無）'}`, await clientKey(request, env));
  return json({ ok: true, ...(await load(db)) });
}
