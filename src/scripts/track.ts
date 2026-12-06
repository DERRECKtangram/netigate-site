// Anonymous first-party analytics: page views, active time on page, contact clicks.
// Sends to /api/t (Cloudflare Pages Function → D1). No cookies, no personal data.
const rid = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
const store = (s: Storage, k: string) => { try { let v = s.getItem(k); if (!v) { v = rid(); s.setItem(k, v); } return v; } catch { return rid(); } };

if (!/^\/admin/.test(location.pathname) && !navigator.webdriver) {
  const vid = store(localStorage, 'ng_vid');
  const sid = store(sessionStorage, 'ng_sid');
  const pvid = rid();
  const base = { vid, sid, pvid };
  const send = (data: object, beacon = false) => {
    const body = JSON.stringify({ ...base, ...data });
    if (beacon && navigator.sendBeacon) navigator.sendBeacon('/api/t', new Blob([body], { type: 'application/json' }));
    else fetch('/api/t', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {});
  };
  send({ t: 'pv', path: location.pathname, lang: document.documentElement.lang, title: document.title, ref: document.referrer });

  let shownAt = document.visibilityState === 'visible' ? Date.now() : 0;
  const flush = () => { if (shownAt) { const ms = Date.now() - shownAt; shownAt = 0; if (ms > 500) send({ t: 'dur', ms }, true); } };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); else shownAt = Date.now(); });
  addEventListener('pagehide', flush);

  const kindOf = (a: HTMLAnchorElement) => {
    const h = a.href;
    if (/wa\.me|whatsapp\.com/i.test(h)) return 'whatsapp';
    if (/line\.me|lin\.ee/i.test(h)) return 'line';
    if (/zalo\.me/i.test(h)) return 'zalo';
    if (/facebook\.com|fb\.me/i.test(h)) return 'facebook';
    if (h.startsWith('mailto:')) return 'email';
    if (h.startsWith('tel:')) return 'phone';
    if (/\/contact\/?(\?|$)/.test(new URL(h, location.href).pathname + new URL(h, location.href).search) && a.classList.contains('btn')) return 'contact';
    return null;
  };
  document.addEventListener('click', (ev) => {
    const a = (ev.target as Element)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a) return;
    const kind = kindOf(a);
    if (kind) send({ t: 'cv', kind, target: a.href.slice(0, 300), path: location.pathname }, true);
  }, { capture: true });
  // Inquiry form sent (the browser leaves the page right after, so use a beacon).
  document.addEventListener('submit', (ev) => {
    const f = ev.target as HTMLFormElement;
    if (f?.classList?.contains('inq') && f.checkValidity()) send({ t: 'cv', kind: 'form', target: '/api/inquiry', path: location.pathname }, true);
  }, { capture: true });
}
