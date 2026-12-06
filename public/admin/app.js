(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtDur = (ms) => { ms = Math.round((ms || 0) / 1000); if (!ms) return '—'; const m = Math.floor(ms / 60), s = ms % 60; return m ? `${m} 分 ${s} 秒` : `${s} 秒`; };
  const fmtTime = (ts) => new Date(ts).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const pct = (a, b) => (b ? (a / b * 100).toFixed(1) + '%' : '0%');
  const KIND = { whatsapp: 'WhatsApp', line: 'LINE', zalo: 'Zalo', form: '詢問表單', facebook: 'Facebook', email: 'Email', phone: '電話', contact: '預約諮詢／聯絡我們' };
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

  // Network operator / organisation of the connection (from Cloudflare). Telecoms and clouds are flagged so real company networks stand out.
  const NETS = [
    [/chunghwa|hinet/i, '中華電信', 'isp'], [/taiwan mobile|twm/i, '台灣大哥大', 'isp'], [/far ?eastone|fetnet/i, '遠傳電信', 'isp'],
    [/asia pacific telecom|aptg/i, '亞太電信', 'isp'], [/taiwan star|t star/i, '台灣之星', 'isp'], [/seednet|digital united/i, 'Seednet 數位聯合', 'isp'],
    [/so-?net/i, 'So-net', 'isp'], [/kbro|kbt/i, '凱擘大寬頻', 'isp'], [/taiwan fixed network|tfn/i, '台灣固網', 'isp'], [/new century infocomm|ncic/i, '新世紀資通', 'isp'],
    [/homeplus|tbc|taiwan broadband/i, '台灣寬頻', 'isp'], [/china telecom|chinanet/i, '中國電信', 'isp'], [/china unicom/i, '中國聯通', 'isp'], [/china mobile/i, '中國移動', 'isp'],
    [/tanet|ministry of education/i, '台灣學術網路（學校）', 'edu'],
    [/google/i, 'Google', 'cloud'], [/amazon|aws/i, 'Amazon 雲端', 'cloud'], [/microsoft|azure/i, 'Microsoft 雲端', 'cloud'], [/cloudflare/i, 'Cloudflare', 'cloud'],
    [/apple/i, 'Apple（iCloud 私密轉送）', 'cloud'], [/akamai|linode|digitalocean|ovh|hetzner|alibaba|tencent|oracle/i, '雲端主機／VPN', 'cloud'],
    [/telecom|telekom|mobile|broadband|cable|wireless|communications|internet|vodafone|viettel|vnpt|true |ais|maxis|celcom|digi|telkom|indosat|ntt|kddi|softbank/i, '', 'isp'],
  ];
  const netInfo = (org) => {
    if (!org) return null;
    for (const [re, name, kind] of NETS) if (re.test(org)) return { name: name || org, kind };
    return { name: org, kind: 'org' };
  };
  const netCell = (org) => {
    const n = netInfo(org); if (!n) return '<span class="note">—</span>';
    if (n.kind === 'org') return `<span class="tag orgtag">可能是公司／機構</span><div>${esc(n.name)}</div>`;
    if (n.kind === 'edu') return `<span class="tag blue">學校</span><div>${esc(n.name)}</div>`;
    return `<span class="note" style="margin:0">${esc(n.name)}${n.kind === 'cloud' ? '（雲端／VPN）' : '（一般網路業者）'}</span>`;
  };

  let DATA = null, DAYS = 7, FILTER = null;
  const myVid = (() => { try { return localStorage.getItem('ng_vid'); } catch { return null; } })();
  const nameOf = (vid, label) => label ? `${esc(label)} <span class="note">#${esc(vid.slice(0, 6))}</span>` : `#${esc(vid.slice(0, 6))}`;
  const labels = () => Object.fromEntries((DATA?.notes || []).map((n) => [n.vid, n.label]));
  const place = (x) => `${COUNTRY[x.country] || esc(x.country || '?')}${x.city ? '・' + esc(x.city) : ''}<div class="note" style="margin:2px 0 0">${esc(x.device)}・${esc(x.browser)}</div>`;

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
    $('sessions').innerHTML = table(['時間', '訪客', '網路／機構', '地區・裝置', '來源', '瀏覽路徑（停留）', '總停留'], list.map((s) => {
      const steps = (s.trail || '').split('¦').filter(Boolean).map((x) => x.split('|'));
      const ref = steps[0]?.[2] || '直接進站';
      return `<tr><td class="n">${fmtTime(s.start)}</td><td><button class="lnk" data-act="filter" data-vid="${esc(s.vid)}">${nameOf(s.vid, L[s.vid])}</button>${s.converted ? ' <span class="tag">已轉換</span>' : ''}</td><td class="net">${netCell(s.org)}</td><td>${place(s)}</td><td>${esc(ref)}</td><td class="trail">${steps.map(([p, ms]) => `<code>${esc(p)}</code> ${fmtDur(+ms)}`).join(' → ')}</td><td class="n">${fmtDur(s.dur)}</td></tr>`;
    }));
  }

  function renderPeople() {
    const d = DATA, L = labels();
    const ex = d.notes.filter((n) => n.excluded);
    const meEx = myVid && ex.some((n) => n.vid === myVid);
    $('me').innerHTML = myVid
      ? `這台裝置的訪客編號是 <b>#${esc(myVid.slice(0, 6))}</b>${L[myVid] ? `（${esc(L[myVid])}）` : ''}。${meEx ? '已排除，您自己瀏覽官網不會算進統計。' : `<button class="btn2" data-act="exme">這是我，排除我自己的瀏覽</button>`}`
      : '這台裝置還沒瀏覽過官網，先打開官網任一頁，回來就能把自己排除。';
    $('people').innerHTML = table(['訪客', '網路／機構', '第一次來', '最近一次', '造訪次數', '瀏覽頁數', '總停留', '地區・裝置', '轉換', ''], d.people.map((p) => {
      const isNew = p.first_ever >= p.first_in_range && p.visits === 1;
      return `<tr><td><button class="lnk" data-act="filter" data-vid="${esc(p.vid)}">${nameOf(p.vid, p.label)}</button>${p.vid === myVid ? ' <span class="tag gray">我</span>' : ''}${isNew ? ' <span class="tag blue">新訪客</span>' : ''}</td>
        <td class="net">${netCell(p.org)}</td><td class="n">${fmtTime(p.first_ever)}</td><td class="n">${fmtTime(p.last)}</td><td class="n">${p.visits}</td><td class="n">${p.pv}</td><td class="n">${fmtDur(p.dur)}</td>
        <td>${place(p)}</td>
        <td>${p.kinds ? p.kinds.split(',').map((k) => `<span class="tag">${KIND[k] || esc(k)}</span>`).join(' ') : ''}</td>
        <td class="acts"><button class="lnk" data-act="name" data-vid="${esc(p.vid)}" data-label="${esc(p.label || '')}">命名</button> <button class="lnk" data-act="ex" data-vid="${esc(p.vid)}" data-label="${esc(p.label || '')}">排除</button></td></tr>`;
    }));
    $('excluded').innerHTML = ex.length ? `<h3 class="sub">已排除、不列入統計的訪客</h3>` + ex.map((n) => `<span class="chip">${nameOf(n.vid, n.label)} <button class="lnk" data-act="unex" data-vid="${esc(n.vid)}" data-label="${esc(n.label || '')}">恢復</button></span>`).join(' ') : '';
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const { act, vid, label } = b.dataset;
    if (act === 'filter') { FILTER = vid; renderSessions(); $('sessTitle').scrollIntoView({ behavior: 'smooth' }); }
    else if (act === 'clear') { FILTER = null; renderSessions(); }
    else if (act === 'name') { const v = prompt('幫這位訪客取個名稱（例如：OO公司、老客戶王先生）。留空＝清除名稱', label || ''); if (v !== null) saveVisitor(vid, v, false); }
    else if (act === 'ex') { if (confirm('排除後，這位訪客的所有瀏覽都不會算進統計（可隨時恢復）。確定？')) saveVisitor(vid, label || '', true); }
    else if (act === 'unex') saveVisitor(vid, label || '', false);
    else if (act === 'exme') { const L = labels(); saveVisitor(myVid, L[myVid] || '我自己', true); }
  });

  async function load(days) {
    DAYS = days;
    document.querySelectorAll('#range button').forEach((b) => b.classList.toggle('on', +b.dataset.d === days));
    const r = await fetch('/admin/api/stats?days=' + days, { cache: 'no-store' });
    if (r.status === 401) { location.replace('/admin/login'); return; }
    let d;
    try { d = await r.json(); } catch { $('kpis').innerHTML = `<div class="kpi"><span>讀取失敗</span><b>${r.status}</b></div>`; return; }
    if (d.error) { $('kpis').innerHTML = `<div class="kpi"><span>讀取失敗</span><b>${esc(d.error)}</b></div>`; return; }
    DATA = d; const t = d.totals;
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
    renderPeople(); renderSessions();
    const orgs = (d.orgs || []).map((o) => ({ ...o, n: netInfo(o.org) })).sort((a, b) => (b.n.kind === 'org') - (a.n.kind === 'org') || b.v - a.v);
    $('orgs').innerHTML = table(['網路／機構', '類型', '訪客', '瀏覽'], orgs.map((o) => `<tr><td>${esc(o.n.name)}${o.n.name !== o.org ? `<div class="note" style="margin:2px 0 0">${esc(o.org)}</div>` : ''}</td><td>${o.n.kind === 'org' ? '<span class="tag orgtag">可能是公司／機構</span>' : o.n.kind === 'edu' ? '<span class="tag blue">學校</span>' : o.n.kind === 'cloud' ? '雲端／VPN' : '一般網路業者'}</td><td class="n">${o.v}</td><td class="n">${o.pv}</td></tr>`));
    $('convs').innerHTML = table(['時間', '訪客', '方式', '在哪一頁點的', '連到'], d.convs.map((c) => `<tr><td class="n">${fmtTime(c.ts)}</td><td><button class="lnk" data-act="filter" data-vid="${esc(c.vid)}">${nameOf(c.vid, labels()[c.vid])}</button></td><td>${KIND[c.kind] || esc(c.kind)}</td><td>${esc(c.path)}</td><td class="note" style="margin:0">${esc(c.target)}</td></tr>`));
  }
  document.querySelectorAll('#range button').forEach((b) => b.addEventListener('click', () => load(+b.dataset.d)));
  load(7);
})();
