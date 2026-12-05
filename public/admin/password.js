(() => {
  const $ = (id) => document.getElementById(id);
  const msg = (t, ok) => { $('msg').textContent = t; $('msg').className = 'msg ' + (ok ? 'ok' : 'err'); };
  const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const EV = { login: ['登入', ''], login_fail: ['密碼錯誤', 'warn'], lockout: ['暫停登入', 'bad'], pw_change: ['修改密碼', 'good'], pw_fail: ['改密碼失敗', 'warn'], visitor_exclude: ['排除訪客', ''], visitor_note: ['訪客備註', ''], report_verify: ['寄驗證信', ''], logout: ['登出', ''], report: ['寄出日報', 'good'], report_test: ['測試日報', ''], report_settings: ['日報設定', ''] };
  fetch('/admin/api/seclog', { cache: 'no-store' }).then((r) => r.json()).then(({ rows }) => {
    if (!rows.length) { $('seclog').innerHTML = '<div class="empty">目前沒有紀錄</div>'; return; }
    $('seclog').innerHTML = '<table><thead><tr><th>時間</th><th>事件</th><th>說明</th><th>國家</th><th>來源代號</th></tr></thead><tbody>' + rows.map((x) => {
      const [name, cls] = EV[x.event] || [x.event, ''];
      const t = new Date(x.ts).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false });
      return `<tr><td class="n">${esc(t)}</td><td><span class="ev ${cls}">${esc(name)}</span></td><td>${esc(x.detail)}</td><td>${esc(x.country || '')}</td><td class="note" style="margin:0">${esc((x.who || '').slice(0, 6))}</td></tr>`;
    }).join('') + '</tbody></table>';
  }).catch(() => { $('seclog').innerHTML = '<div class="empty">無法載入</div>'; });

  const rpmsg = (t, ok) => { $('rpmsg').textContent = t; $('rpmsg').className = 'msg ' + (ok ? 'ok' : 'err'); };
  const ST = { verified: ['已驗證', 'good'], pending: ['等待驗證：請到信箱點驗證信', 'warn'], none: ['尚未寄驗證信', 'bad'], unknown: ['狀態不明', ''] };
  const showList = (recips) => {
    $('rplist').innerHTML = (recips || []).length ? recips.map((r) => {
      const [t, c] = ST[r.status] || ST.unknown;
      return `<div class="rprow"><span>${esc(r.email)}</span> <span class="ev ${c}">${t}</span>${r.status !== 'verified' ? ` <button type="button" class="lnkbtn" data-verify="${esc(r.email)}">重寄驗證信</button>` : ''}</div>`;
    }).join('') + '<button type="button" class="lnkbtn" id="rprefresh">重新整理狀態</button>' : '';
  };
  const loadReport = () => fetch('/admin/api/report', { cache: 'no-store' }).then((r) => r.json()).then((d) => { $('rpto').value = (d.to || []).join(', '); $('rpon').checked = d.on !== false; showList(d.recipients); }).catch(() => {});
  loadReport();
  $('rplist').addEventListener('click', async (e) => {
    if (e.target.id === 'rprefresh') { rpmsg('更新中…', true); await loadReport(); rpmsg('狀態已更新', true); return; }
    const email = e.target.dataset && e.target.dataset.verify; if (!email) return;
    e.target.disabled = true; rpmsg('寄送驗證信中…', true);
    const r = await fetch('/admin/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'verify', email }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) rpmsg(j.result === 'verified' ? `${email} 已經驗證過了` : `已寄驗證信到 ${email}，請到信箱點「Verify email address」`, true);
    else rpmsg(j.error || '寄送失敗', false);
    loadReport();
  });
  $('rpform').addEventListener('submit', async (e) => {
    e.preventDefault(); rpmsg('儲存中…', true);
    const r = await fetch('/admin/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: $('rpto').value, on: $('rpon').checked }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return rpmsg(j.error || '儲存失敗', false);
    showList(j.recipients);
    rpmsg(!j.to.length ? '已儲存（沒有收件人，不會寄送）' : `已儲存，每天早上寄到：${j.to.join('、')}${j.on ? '' : '（目前關閉）'}${j.verificationSent && j.verificationSent.length ? `。已寄驗證信到 ${j.verificationSent.join('、')}，請先點信中的驗證按鈕` : ''}`, true);
  });
  $('rptest').addEventListener('click', async () => {
    $('rptest').disabled = true; rpmsg('寄送中…（會寄昨天的報表，標題有【測試】）', true);
    try {
      const r = await fetch('/admin/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'test' }) });
      const j = await r.json().catch(() => ({}));
      if (j.ok) rpmsg(`已寄出：${j.results.map((x) => x.to).join('、')}，請到信箱查看（也看一下垃圾郵件匣）`, true);
      else if (j.results) rpmsg(j.results.map((x) => x.ok ? `${x.to} 成功` : `${x.to} 失敗：${/verif|destination/i.test(x.error) ? '這個信箱還沒驗證' : x.error}`).join('；'), false);
      else rpmsg(j.error || '寄送失敗', false);
    } catch { rpmsg('網路錯誤', false); }
    $('rptest').disabled = false;
  });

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
        msg('密碼已更新！3 秒後請用新密碼重新登入。', true);
        setTimeout(() => { location.replace('/admin/login'); }, 3000);
      } else if (r.status === 401) {
        location.replace('/admin/login');
      } else {
        msg(j.error || '儲存失敗，請稍後再試', false);
      }
    } catch { msg('網路錯誤，請稍後再試', false); }
    $('go').disabled = false;
  });
})();
