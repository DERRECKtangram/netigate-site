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

  async function load(days) {
    document.querySelectorAll('#range button').forEach((b) => b.classList.toggle('on', +b.dataset.d === days));
    const r = await fetch('/admin/api/stats?days=' + days, { cache: 'no-store' });
    const d = await r.json(); const t = d.totals;
    $('kpis').innerHTML = [
      ['訪客數', t.visitors || 0], ['造訪次數', t.sessions || 0], ['瀏覽頁數', t.pv || 0], ['平均每頁停留', fmtDur(t.avgdur)],
      ['回訪訪客', t.returning || 0], ['轉換次數', t.conversions || 0], ['轉換率', pct(t.convVisitors, t.visitors), 'hl'],
    ].map(([k, v, c]) => `<div class="kpi ${c || ''}"><span>${k}</span><b>${v}</b></div>`).join('');
    chart(d.daily, d.dailyCv, days);
    $('kinds').innerHTML = table(['方式', '次數', '人數'], barRows(d.kinds, (x) => KIND[x.kind] || x.kind, (x) => x.n, (x) => `<td class="n">${x.v}</td>`));
    $('refs').innerHTML = table(['來源', '造訪次數'], barRows(d.refs, (x) => esc(x.ref), (x) => x.s));
    $('pages').innerHTML = table(['頁面', '瀏覽', '訪客', '平均停留'], d.pages.map((p) => `<tr><td><a href="${esc(p.path)}" target="_blank" rel="noopener">${esc(p.title || p.path)}</a><div class="note" style="margin:2px 0 0">${esc(p.path)}</div></td><td class="n">${p.pv}</td><td class="n">${p.v}</td><td class="n">${fmtDur(p.avgdur)}</td></tr>`));
    $('places').innerHTML = table(['國家／城市', '訪客'], barRows(d.places, (x) => `${COUNTRY[x.country] || x.country}${x.city ? '・' + esc(x.city) : ''}`, (x) => x.v));
    $('devices').innerHTML = table(['裝置', '訪客'], barRows(d.devices, (x) => `${esc(x.device)}・${esc(x.browser)}`, (x) => x.v));
    $('langs').innerHTML = table(['語言', '瀏覽'], barRows(d.langs, (x) => LANG[x.lang] || esc(x.lang), (x) => x.pv));
    $('sessions').innerHTML = table(['時間', '訪客', '地區・裝置', '來源', '瀏覽路徑（停留）', '總停留'], d.sessions.map((s) => {
      const steps = (s.trail || '').split('¦').filter(Boolean).map((x) => x.split('|'));
      const ref = steps[0]?.[2] || '直接進站';
      return `<tr><td class="n">${fmtTime(s.start)}</td><td>#${esc(s.vid.slice(0, 6))}${s.converted ? ' <span class="tag">已轉換</span>' : ''}</td><td>${COUNTRY[s.country] || esc(s.country || '?')}${s.city ? '・' + esc(s.city) : ''}<div class="note" style="margin:2px 0 0">${esc(s.device)}・${esc(s.browser)}</div></td><td>${esc(ref)}</td><td class="trail">${steps.map(([p, ms]) => `<code>${esc(p)}</code> ${fmtDur(+ms)}`).join(' → ')}</td><td class="n">${fmtDur(s.dur)}</td></tr>`;
    }));
    $('convs').innerHTML = table(['時間', '方式', '在哪一頁點的', '連到'], d.convs.map((c) => `<tr><td class="n">${fmtTime(c.ts)}</td><td>${KIND[c.kind] || esc(c.kind)}</td><td>${esc(c.path)}</td><td class="note" style="margin:0">${esc(c.target)}</td></tr>`));
  }
  document.querySelectorAll('#range button').forEach((b) => b.addEventListener('click', () => load(+b.dataset.d)));
  load(7);
})();
