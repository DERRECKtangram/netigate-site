(() => {
  const $ = (id) => document.getElementById(id);
  $('lf').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('go').disabled = true; $('msg').textContent = '';
    try {
      const r = await fetch('/admin/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('pw').value }), credentials: 'same-origin' });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { location.replace('/admin/'); return; }
      $('msg').textContent = j.error || '登入失敗';
    } catch { $('msg').textContent = '網路錯誤，請稍後再試'; }
    $('go').disabled = false;
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' }).catch(() => {});
})();
