// Inquiry form (currently only on the Japanese contact page, /ja/contact/#inquiry).
// Saves the message in D1 (table `inquiries`) and asks the netigate-daily-report Worker, through the
// REPORT service binding, to email it to the addresses set in the admin (the same ones that get the
// daily report). Works without JavaScript: a plain form POST, answered with a redirect back to the page.
import { clientKey } from '../_lib/security.js';

const LANGS = ['zh-TW', 'zh-CN', 'en', 'de', 'vi', 'th', 'ms', 'id', 'ja'];
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i;
const PER_HOUR = 5;
const clip = (v, n) => String(v ?? '').trim().slice(0, n);

export async function onRequestPost({ request, env, waitUntil }) {
  let lang = 'ja';
  const back = (q) => {
    const path = lang === 'zh-TW' ? '/contact/' : `/${lang}/contact/`;
    return Response.redirect(new URL(`${path}?${q}#inquiry`, request.url).toString(), 303);
  };
  const origin = request.headers.get('origin');
  if (origin && !/(^|\.)neti-gate\.com$|pages\.dev$|^localhost$/.test(new URL(origin).hostname)) return new Response('Forbidden', { status: 403 });
  if (Number(request.headers.get('content-length') || 0) > 20000) return back('err=1');

  let f;
  try { f = await request.formData(); } catch { return back('err=1'); }
  if (LANGS.includes(f.get('lang'))) lang = f.get('lang');
  // Honeypot: people never see this field, bots fill it in. Pretend it worked.
  if (clip(f.get('website'), 200)) return back('sent=1');

  const d = {
    company: clip(f.get('company'), 120),
    name: clip(f.get('name'), 80),
    email: clip(f.get('email'), 160),
    phone: clip(f.get('phone'), 40),
    subject: clip(f.get('subject'), 200),
    message: clip(f.get('message'), 3000),
  };
  if (!d.company || !d.name || !EMAIL_RE.test(d.email) || !d.message || f.get('agree') !== '1') return back('err=1');
  if (!env.DB) return back('err=1');

  const db = env.DB;
  await db.prepare(`CREATE TABLE IF NOT EXISTS inquiries (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, lang TEXT,
    company TEXT, name TEXT, email TEXT, phone TEXT, subject TEXT, message TEXT, country TEXT, k TEXT, notified INTEGER NOT NULL DEFAULT 0)`).run();
  const k = await clientKey(request, env);
  const now = Date.now();
  const recent = await db.prepare('SELECT COUNT(*) n FROM inquiries WHERE k = ? AND ts > ?').bind(k, now - 3600000).first();
  if ((recent?.n || 0) >= PER_HOUR) return back('err=1');

  const country = (request.cf && request.cf.country) || null;
  const r = await db.prepare('INSERT INTO inquiries (ts, lang, company, name, email, phone, subject, message, country, k) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .bind(now, lang, d.company, d.name, d.email, d.phone, d.subject, d.message, country, k).run();
  const id = r.meta?.last_row_id;

  if (env.REPORT) {
    const notify = env.REPORT.fetch('https://report/inquiry', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ts: now, lang, country, ...d }),
    }).then(async (res) => {
      const j = await res.json().catch(() => ({}));
      if (j.sent > 0 && id) await db.prepare('UPDATE inquiries SET notified = 1 WHERE id = ?').bind(id).run();
    }).catch(() => {});
    if (waitUntil) waitUntil(notify); else await notify;
  }
  return back('sent=1');
}
