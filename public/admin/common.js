// Shared by the admin pages: logout button, session expiry, installable app.
(() => {
  document.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-logout]')) return;
    await fetch('/admin/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) }).catch(() => {});
    location.replace('/admin/login');
  });
  const f = window.fetch;
  window.fetch = async (...a) => {
    const r = await f(...a);
    if (r.status === 401 && String(a[0]).startsWith('/admin/api/') && !String(a[0]).includes('/login')) location.replace('/admin/login');
    return r;
  };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' }).catch(() => {});
})();
