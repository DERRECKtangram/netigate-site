(() => {
  const $ = (id) => document.getElementById(id);
  const msg = (t, ok) => { $('msg').textContent = t; $('msg').className = 'msg ' + (ok ? 'ok' : 'err'); };
  const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const EV = { login: ['登入', ''], login_fail: ['密碼錯誤', 'warn'], lockout: ['暫停登入', 'bad'], pw_change: ['修改密碼', 'good'], pw_fail: ['改密碼失敗', 'warn'], visitor_exclude: ['排除訪客', ''], visitor_note: ['訪客備註', ''] };
  fetch('/admin/api/seclog', { cache: 'no-store' }).then((r) => r.json()).then(({ rows }) => {
    if (!rows.length) { $('seclog').innerHTML = '<div class="empty">目前沒有紀錄</div>'; return; }
    $('seclog').innerHTML = '<table><thead><tr><th>時間</th><th>事件</th><th>說明</th><th>國家</th><th>來源代號</th></tr></thead><tbody>' + rows.map((x) => {
      const [name, cls] = EV[x.event] || [x.event, ''];
      const t = new Date(x.ts).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false });
      return `<tr><td class="n">${esc(t)}</td><td><span class="ev ${cls}">${esc(name)}</span></td><td>${esc(x.detail)}</td><td>${esc(x.country || '')}</td><td class="note" style="margin:0">${esc((x.who || '').slice(0, 6))}</td></tr>`;
    }).join('') + '</tbody></table>';
  }).catch(() => { $('seclog').innerHTML = '<div class="empty">無法載入</div>'; });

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
