// Daily email report settings + test send (via the REPORT service binding to the netigate-daily-report Worker).
import { audit, clientKey } from '../../_lib/security.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i;

// Cloudflare Email Routing destination addresses (verified recipients). Token: CF_EMAIL_TOKEN (Email Routing Addresses only).
async function cf(env, method, path, body) {
  if (!env.CF_EMAIL_TOKEN || !env.CF_ACCOUNT_ID) throw new Error('驗證功能尚未設定');
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/email/routing/addresses${path}`, {
    method, headers: { Authorization: `Bearer ${env.CF_EMAIL_TOKEN}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!j.success) throw new Error((j.errors && j.errors[0] && j.errors[0].message) || `Cloudflare 錯誤 ${r.status}`);
  return j.result;
}
async function addresses(env) {
  try { return await cf(env, 'GET', '?per_page=50'); } catch { return null; }
}
async function sendVerification(env, email) {
  const list = (await addresses(env)) || [];
  const found = list.find((a) => a.email.toLowerCase() === email.toLowerCase());
  if (found && found.verified) return 'verified';
  if (found) await cf(env, 'DELETE', `/${found.id}`); // re-create to resend the verification email
  await cf(env, 'POST', '', { email });
  return 'sent';
}
async function withStatus(env, to) {
  const list = await addresses(env);
  return to.map((email) => {
    if (!list) return { email, status: 'unknown' };
    const a = list.find((x) => x.email.toLowerCase() === email.toLowerCase());
    return { email, status: !a ? 'none' : a.verified ? 'verified' : 'pending' };
  });
}

async function load(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run();
  const rows = (await db.prepare("SELECT k, v FROM settings WHERE k IN ('report_to','report_on')").all()).results;
  const m = Object.fromEntries(rows.map((r) => [r.k, r.v]));
  return { to: (m.report_to || '').split(/[\s,;]+/).filter(Boolean), on: m.report_on !== '0' };
}

export async function onRequestGet({ env }) {
  const cfg = await load(env.DB);
  return json({ ...cfg, recipients: await withStatus(env, cfg.to), time: '每天早上 7:53（台灣時間）', bound: !!env.REPORT });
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

  if (b.action === 'verify') {
    const email = String(b.email || '').trim();
    if (!EMAIL_RE.test(email)) return json({ error: '信箱格式不正確' }, 400);
    try {
      const r = await sendVerification(env, email);
      await audit(db, request, 'report_verify', `${email} ${r === 'verified' ? '已是驗證過的信箱' : '已寄出驗證信'}`, await clientKey(request, env));
      return json({ ok: true, result: r });
    } catch (e) { return json({ error: '寄驗證信失敗：' + e.message }, 502); }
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
  // New recipients: ask Cloudflare to send them a verification email automatically.
  const status = await withStatus(env, list);
  const sent = [];
  for (const r of status) {
    if (r.status === 'none') { try { await cf(env, 'POST', '', { email: r.email }); sent.push(r.email); r.status = 'pending'; } catch {} }
  }
  return json({ ok: true, ...(await load(db)), recipients: status, verificationSent: sent });
}
