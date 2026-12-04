(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtDur = (ms) => { ms = Math.round((ms || 0) / 1000); if (!ms) return '—'; const m = Math.floor(ms / 60), s = ms % 60; return m ? `${m} 分 ${s} 秒` : `${s} 秒`; };
  const fmtTime = (ts) => new Date(ts).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const pct = (a, b) => (b ? (a / b * 100).toFixed(1) + '%' : '0%');
  const KIND = { whatsapp: 'WhatsApp', line: 'LINE', facebook: 'Facebook', email: 'Email', phone: '電話', contact: '預約諮詢／聯絡我們' };
  const LANG = { 'zh-TW': '繁中', 'zh-CN': '簡中', en: '英文', de: '德文', vi: '越南文', th: '泰文', ms: '馬來文', id: '印尼文', ja: '日文' };
  const COUNTRY = { TW: '台灣', CN: '中國', HK: '香港', MO: '澳門', JP: '日本', KR: '韓國', US: '美國', VN: '越南', TH: '泰國', MY: '馬來西亞', ID: '印尼', SG: '新加坡', PH: '菲律賓', DE: '德國', AT: '奧地利', CH: '瑞士', GB: '英國', FR: '法國', NL: '荷蘭', IT: '義大利', ES: '西班牙', IN: '印度', AU: '澳洲', CA: '加拿大' };
  const table = (head, rows) => rows.length ? `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>` : '<div class="empty">目前還沒有資料</div>';
  const barRows = (items, label, val, extra = () => '') => { const max = Math.max(1, ...items.map(val)); return items.map((x) => `<tr><td>${label(x)}<div class="bar" style="width:${val(x) / max * 100}%"></div></td><td class="n">${val(x)}</td>${extra(x)}</tr>`); };

  function chart(daily, dailyCv, days) {
    const map = new Map(daily.map((d) => [d.d, d])); const cv = new Map(dailyCv.map((d) => [d.d, d.n]));
    const pts = []; for (let i = days - 1; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5 + 8 * 3600e3).toISOString().slice(0, 10); pts.push({ d, pv: map.get(d)?.pv || 0, v: map.get(d)?.v || 0, c: cv.get(d) || 0 }); }
    const W = 1000, H = 200, P = 30, max = Math.max(4, ...pts.map((p) => p.pv)); const x = (i) => P + (W - 2 * P) * (pts.length === 1 ? 0.5 : i / (pts.length - 1)); const y = (v) => H - P + 10 - (H - P - 10) * v / max;
    const line = (k, col) => `<polyline fill="none" stroke="${col}" stroke-width="2.5" points="${pts.map((p, i) => `${x(i)},${y(p[k])}`).join(' ')}"/>`;
    const bars = pts.map((p, i) => p.c ? `<rect x="${x(i) - 4}" y="${y(p.c)}" width="8" height="${H - P + 10 - y(p.c)}" fill="#2e9e5b" opacity=".8"/>` : '').join('');
    const step = Math.ceil(pts.length / 8); const labels = pts.map((p, i) => i % step === 0 || i === pts.length - 1 ? `<text x="${x(i)}" y="${H + 8}" font-size="12" text-anchor="middle" fill="#7a8c99">${p.d.slice(5)}</text>` : '').join('');
    $('chart').innerHTML = `<svg viewBox="0 0 ${W} ${H + 14}"><text x="4" y="${y(max) + 4}" font-size="11" fill="#9aa">${max}</text><line x1="${P}" x2="${W - P}" y1="${H - P + 10}" y2="${H - P + 10}" stroke="#dde5eb"/>${bars}${line('pv', '#9cc9dc')}${line('v', '#0083ab')}${labels}</svg>
      <div class="legend"><i style="background:#0083ab"></i>訪客<i style="background:#9cc9dc"></i>瀏覽量<i style="background:#2e9e5b"></i>轉換</div>`;
  }

  let DATA = null, DAYS = 7, FILTER = null;
  const myVid = (() => { try { return localStorage.getItem('ng_vid'); } catch { return null; } })();
  const nameOf = (vid, label) => label ? `${esc(label)} <span class="note">#${esc(vid.slice(0, 6))}</span>` : `#${esc(vid.slice(0, 6))}`;
  const labels = () => Object.fromEntries((DATA?.notes || []).map((n) => [n.vid, n.label]));

  async function saveVisitor(vid, label, excluded) {
    const r = await fetch('/admin/api/visitor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vid, label, excluded }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error || '儲存失敗'); return; }
    load(DAYS);
  }

  function renderSessions() {
    const L = labels();
    const list = DATA.sessions.filter((s) => !FILTER || s.vid === FILTER);
    $('sessTitle').textContent = FILTER ? '這位訪客的每一次造訪' : '最近的訪客（每一次造訪）';
    $('sessFilter').innerHTML = FILTER ? `<p class="note" style="margin:0 0 10px">只顯示 ${nameOf(FILTER, L[FILTER])} 的紀錄　<button class="lnk" data-act="clear">顯示全部</button></p>` : '';
    renderPeople(); renderSessions();
    $('convs').innerHTML = table(['時間', '訪客', '方式', '在哪一頁點的', '連到'], d.convs.map((c) => `<tr><td class="n">${fmtTime(c.ts)}</td><td><button class="lnk" data-act="filter" data-vid="${esc(c.vid)}">${nameOf(c.vid, labels()[c.vid])}</button></td><td>${KIND[c.kind] || esc(c.kind)}</td><td>${esc(c.path)}</td><td class="note" style="margin:0">${esc(c.target)}</td></tr>`));
  }
  document.querySelectorAll('#range button').forEach((b) => b.addEventListener('click', () => load(+b.dataset.d)));
  load(7);
})();
