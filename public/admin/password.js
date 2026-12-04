(() => {
  const $ = (id) => document.getElementById(id);
  const msg = (t, ok) => { $('msg').textContent = t; $('msg').className = 'msg ' + (ok ? 'ok' : 'err'); };
  $('pwform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const current = $('cur').value, next = $('nw').value;
    if (next !== $('nw2').value) return msg('兩次輸入的新密碼不一樣', false);
    if (!/^[\x21-\x7e]+$/.test(next)) return msg('新密碼請只用英文字母、數字和符號（不能有中文或空格）', false);
    if (next.length < 8) return msg('新密碼至少要 8 個字元', false);
    $('go').disabled = true; msg('儲存中…', true);
    try {
      const r = await fetch('/admin/api/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current, next }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) {
        $('pwform').reset();
        msg('密碼已更新！3 秒後會要求您用新密碼重新登入。', true);
        setTimeout(() => { location.href = '/admin/'; }, 3000);
      } else if (r.status === 401) {
        msg('登入已失效，請重新整理頁面後再試', false);
      } else {
        msg(j.error || '儲存失敗，請稍後再試', false);
      }
    } catch { msg('網路錯誤，請稍後再試', false); }
    $('go').disabled = false;
  });
})();
