// Collects anonymous page-view, time-on-page and conversion events into D1.
// No IP addresses or personal data are stored (only the network operator / organisation name from Cloudflare); visitor ids are random browser tokens.
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|axios|monitor/i;
const clip = (s, n) => (typeof s === 'string' ? s.slice(0, n) : null);
const ID = /^[a-z0-9]{8,32}$/;

function device(ua) {
  if (/ipad|tablet/i.test(ua)) return '平板';
  if (/mobi|iphone|android/i.test(ua)) return '手機';
  return '電腦';
}
function browser(ua) {
  if (/line\//i.test(ua)) return 'LINE';
  if (/fban|fbav|instagram/i.test(ua)) return 'Facebook/IG';
  if (/micromessenger/i.test(ua)) return '微信';
  if (/edg\//i.test(ua)) return 'Edge';
  if (/chrome|crios/i.test(ua)) return 'Chrome';
  if (/safari/i.test(ua)) return 'Safari';
  if (/firefox|fxios/i.test(ua)) return 'Firefox';
  return '其他';
}

export async function onRequestPost({ request, env }) {
  const ok = new Response(null, { status: 204 });
  const ua = request.headers.get('user-agent') || '';
  if (!env.DB || BOT.test(ua)) return ok;
  const origin = request.headers.get('origin');
  if (origin && !/neti-gate\.com$|pages\.dev$|localhost/.test(new URL(origin).hostname)) return ok;
  if (Number(request.headers.get('content-length') || 0) > 4096) return ok;
  let e;
  try { e = JSON.parse((await request.text()).slice(0, 4096)); } catch { return ok; }
  if (!e || !ID.test(e.vid || '') || !ID.test(e.sid || '') || !ID.test(e.pvid || '')) return ok;
  const now = Date.now();
  const cf = request.cf || {};
  try {
    if (e.t === 'pv') {
      let ref = clip(e.ref, 300) || '';
      try { const h = new URL(ref).hostname; ref = /neti-gate\.com$/.test(h) ? '' : h.replace(/^www\./, ''); } catch { ref = ''; }
      await env.DB.prepare(
        'INSERT OR IGNORE INTO pageviews (pvid, ts, vid, sid, path, lang, title, ref, country, city, device, browser, dur, org, asn) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)'
      ).bind(e.pvid, now, e.vid, e.sid, clip(e.path, 300), clip(e.lang, 8), clip(e.title, 200), ref,
        clip(cf.country, 4), clip(cf.city, 60), device(ua), browser(ua), clip(cf.asOrganization, 100), Number(cf.asn) || null).run();
    } else if (e.t === 'dur') {
      const ms = Math.max(0, Math.min(Number(e.ms) || 0, 30 * 60 * 1000));
      if (ms) await env.DB.prepare('UPDATE pageviews SET dur = dur + ? WHERE pvid = ? AND vid = ?').bind(ms, e.pvid, e.vid).run();
    } else if (e.t === 'cv') {
      await env.DB.prepare('INSERT INTO conversions (ts, vid, sid, pvid, path, kind, target) VALUES (?,?,?,?,?,?,?)')
        .bind(now, e.vid, e.sid, e.pvid, clip(e.path, 300), clip(e.kind, 20), clip(e.target, 300)).run();
    }
  } catch (err) { /* never break the page */ }
  // Data retention: about once per 200 events, delete statistics older than 13 months and old security records.
  if (Math.random() < 0.005) {
    const cut = now - 395 * 86400000;
    try {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM pageviews WHERE ts < ?').bind(cut),
        env.DB.prepare('DELETE FROM conversions WHERE ts < ?').bind(cut),
      ]);
      await env.DB.prepare('DELETE FROM sec_log WHERE ts < ?').bind(cut).run().catch(() => {});
      await env.DB.prepare('DELETE FROM login_fail WHERE first < ?').bind(now - 86400000).run().catch(() => {});
    } catch {}
  }
  return ok;
}
