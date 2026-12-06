// NETIGATE daily visitor report.
// Cloudflare Worker (separate from the Pages site): every morning (cron) it reads yesterday's
// anonymous statistics from D1 and emails a summary to the addresses saved in the admin.
// Bindings: DB (D1 netigate-analytics), EMAIL (send_email). No public route: the admin calls it
// through a Pages service binding (REPORT) for test sends.
const TZ = 8 * 3600 * 1000;
const FROM = { email: 'report@neti-gate.com', name: 'NETIGATE 網站報表' };
const ADMIN = 'https://neti-gate.com/admin/';
const EX = '(SELECT vid FROM visitor_notes WHERE excluded = 1)';
const PV = `(SELECT * FROM pageviews WHERE vid NOT IN ${EX})`;
const CV = `(SELECT * FROM conversions WHERE vid NOT IN ${EX})`;
const KIND = { whatsapp: 'WhatsApp', line: 'LINE', zalo: 'Zalo', facebook: 'Facebook', email: 'Email', phone: '電話', contact: '聯絡我們', form: '詢問表單' };
const COUNTRY = { TW: '台灣', CN: '中國', HK: '香港', MO: '澳門', JP: '日本', KR: '韓國', US: '美國', VN: '越南', TH: '泰國', MY: '馬來西亞', ID: '印尼', SG: '新加坡', PH: '菲律賓', DE: '德國', AT: '奧地利', CH: '瑞士', GB: '英國', FR: '法國', NL: '荷蘭', IT: '義大利', IN: '印度', AU: '澳洲', CA: '加拿大' };
const NETS = [
  [/chunghwa|hinet/i, '中華電信', 'isp'], [/taiwan mobile/i, '台灣大哥大', 'isp'], [/far ?eastone/i, '遠傳電信', 'isp'],
  [/asia pacific telecom/i, '亞太電信', 'isp'], [/taiwan star/i, '台灣之星', 'isp'], [/seednet|digital united/i, 'Seednet', 'isp'],
  [/so-?net/i, 'So-net', 'isp'], [/kbro/i, '凱擘大寬頻', 'isp'], [/taiwan fixed network/i, '台灣固網', 'isp'], [/new century infocomm/i, '新世紀資通', 'isp'],
  [/taiwan broadband|homeplus/i, '台灣寬頻', 'isp'], [/china telecom|chinanet/i, '中國電信', 'isp'], [/china unicom/i, '中國聯通', 'isp'], [/china mobile/i, '中國移動', 'isp'],
  [/tanet|ministry of education/i, '學術網路（學校）', 'edu'],
  [/google|amazon|aws|microsoft|azure|cloudflare|apple|akamai|linode|digitalocean|ovh|hetzner|alibaba|tencent|oracle/i, '雲端／VPN', 'cloud'],
  [/telecom|telekom|mobile|broadband|cable|wireless|communications|internet|vodafone|viettel|vnpt|maxis|celcom|telkom|indosat|ntt|kddi|softbank/i, '', 'isp'],
];
const netInfo = (org) => {
  if (!org) return { name: '—', kind: 'none' };
  for (const [re, name, kind] of NETS) if (re.test(org)) return { name: name || org, kind };
  return { name: org, kind: 'org' };
};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dur = (ms) => { ms = Math.round((ms || 0) / 1000); if (!ms) return '—'; const m = Math.floor(ms / 60), s = ms % 60; return m ? `${m}分${s}秒` : `${s}秒`; };
const hhmm = (ts) => new Date(ts + TZ).toISOString().slice(11, 16);
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i;

async function settings(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)').run();
  const rows = (await db.prepare("SELECT k, v FROM settings WHERE k IN ('report_to','report_on')").all()).results;
  const m = Object.fromEntries(rows.map((r) => [r.k, r.v]));
  const to = (m.report_to || '').split(/[\s,;]+/).filter((e) => EMAIL_RE.test(e)).slice(0, 5);
  return { to, on: m.report_on !== '0' };
}

// Yesterday 00:00–24:00 Taiwan time
function yesterday(now = Date.now()) {
  const dayStart = Math.floor((now + TZ) / 86400000) * 86400000 - TZ;
  const from = dayStart - 86400000;
  return { from, to: dayStart, label: new Date(from + TZ).toISOString().slice(0, 10) };
}

async function collect(db, from, to) {
  await db.prepare('CREATE TABLE IF NOT EXISTS visitor_notes (vid TEXT PRIMARY KEY, label TEXT, excluded INTEGER NOT NULL DEFAULT 0, ts INTEGER)').run();
  const q = (sql, ...b) => db.prepare(sql).bind(...b).all().then((r) => r.results);
  const one = (sql, ...b) => db.prepare(sql).bind(...b).first();
  const [tot, cv, pages, refs, people, trails, convs] = await Promise.all([
    one(`SELECT COUNT(*) pv, COUNT(DISTINCT vid) visitors, COUNT(DISTINCT sid) sessions, AVG(NULLIF(dur,0)) avgdur FROM ${PV} WHERE ts >= ? AND ts < ?`, from, to),
    one(`SELECT COUNT(*) n, COUNT(DISTINCT vid) visitors FROM ${CV} WHERE ts >= ? AND ts < ?`, from, to),
    q(`SELECT path, MAX(title) title, COUNT(*) pv, AVG(NULLIF(dur,0)) avgdur FROM ${PV} WHERE ts >= ? AND ts < ? GROUP BY path ORDER BY pv DESC LIMIT 5`, from, to),
    q(`SELECT CASE WHEN ref = '' OR ref IS NULL THEN '直接進站' ELSE ref END ref, COUNT(DISTINCT sid) s FROM ${PV} WHERE ts >= ? AND ts < ? GROUP BY 1 ORDER BY s DESC LIMIT 5`, from, to),
    q(`SELECT p.vid, COUNT(*) pv, SUM(p.dur) dur, MIN(p.ts) first, MAX(p.country) country, MAX(p.city) city, MAX(p.device) device, MAX(p.org) org,
         (SELECT MIN(ts) FROM pageviews a WHERE a.vid = p.vid) first_ever,
         (SELECT label FROM visitor_notes n WHERE n.vid = p.vid) label
       FROM ${PV} p WHERE p.ts >= ? AND p.ts < ? GROUP BY p.vid ORDER BY first LIMIT 100`, from, to),
    q(`SELECT vid, path, dur FROM ${PV} WHERE ts >= ? AND ts < ? ORDER BY ts`, from, to),
    q(`SELECT vid, kind FROM ${CV} WHERE ts >= ? AND ts < ?`, from, to),
  ]);
  const trail = {}; for (const t of trails) (trail[t.vid] ||= []).push(t);
  const kinds = {}; for (const c of convs) (kinds[c.vid] ||= new Set()).add(c.kind);
  return { tot, cv, pages, refs, people: people.map((p) => ({ ...p, trail: trail[p.vid] || [], kinds: [...(kinds[p.vid] || [])] })) };
}

function render(d, label, test) {
  const t = d.tot || {};
  const visitors = t.visitors || 0;
  const rate = visitors ? ((d.cv.visitors || 0) / visitors * 100).toFixed(1) + '%' : '0%';
  const subject = `${test ? '【測試】' : ''}網站訪客日報 ${label}：${visitors} 位訪客${d.cv.n ? `，${d.cv.n} 次聯絡點擊` : ''}`;
  const td = 'padding:8px 10px;border-bottom:1px solid #eef2f5;vertical-align:top;font-size:14px';
  const th = 'padding:8px 10px;border-bottom:2px solid #dde5eb;text-align:left;font-size:13px;color:#5d7181';
  const kpi = (k, v) => `<td style="padding:12px;background:#f3f6f9;border-radius:10px;text-align:center"><div style="font-size:12px;color:#5d7181">${k}</div><div style="font-size:22px;font-weight:700;color:#0b1b29">${v}</div></td>`;
  let html = `<div style="font-family:'Noto Sans TC','Microsoft JhengHei',Arial,sans-serif;color:#1d2b36;max-width:760px;margin:0 auto">
  <div style="background:#0b1b29;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0"><div style="font-size:13px;color:#9cc9dc">網聯科技 neti-gate.com</div><div style="font-size:20px;font-weight:700">網站訪客日報　${label}</div></div>
  <div style="padding:18px 6px">`;
  if (!visitors) {
    html += `<p style="font-size:15px">昨天（${label}）沒有訪客紀錄。</p>`;
  } else {
    html += `<table cellspacing="8" style="width:100%"><tr>${kpi('訪客', visitors)}${kpi('瀏覽頁數', t.pv || 0)}${kpi('平均每頁停留', dur(t.avgdur))}${kpi('聯絡點擊', d.cv.n || 0)}${kpi('轉換率', rate)}</tr></table>`;
    html += `<h3 style="margin:22px 0 8px;font-size:16px">昨天的訪客</h3><table cellspacing="0" style="width:100%;border-collapse:collapse"><tr><th style="${th}">時間</th><th style="${th}">訪客</th><th style="${th}">網路／機構・地區</th><th style="${th}">看了哪些頁面（停留）</th></tr>`;
    for (const p of d.people) {
      const n = netInfo(p.org);
      const isNew = p.first_ever >= p.first;
      const who = `${p.label ? `<b>${esc(p.label)}</b><br>` : ''}<span style="color:#7a8c99">#${esc(p.vid.slice(0, 6))}</span>${isNew ? ' <span style="background:#e3f1fb;color:#0a6a99;border-radius:9px;padding:0 6px;font-size:12px">新</span>' : ' <span style="background:#eceff2;color:#55626d;border-radius:9px;padding:0 6px;font-size:12px">回訪</span>'}${p.kinds.length ? `<br><span style="background:#e6f6ec;color:#1f7a45;border-radius:9px;padding:0 6px;font-size:12px;font-weight:700">點了 ${p.kinds.map((k) => KIND[k] || esc(k)).join('、')}</span>` : ''}`;
      const net = n.kind === 'org' ? `<span style="background:#fff1d6;color:#8a5300;border-radius:9px;padding:0 6px;font-size:12px">可能是公司／機構</span><br><b>${esc(n.name)}</b>` : `<span style="color:#5d7181">${esc(n.name)}</span>`;
      const place = `${esc(COUNTRY[p.country] || p.country || '')}${p.city ? '・' + esc(p.city) : ''}・${esc(p.device || '')}`;
      const pathText = p.trail.slice(0, 12).map((x) => `${esc(x.path)} <span style="color:#7a8c99">${dur(x.dur)}</span>`).join(' → ') + (p.trail.length > 12 ? ' …' : '');
      html += `<tr><td style="${td};white-space:nowrap">${hhmm(p.first)}</td><td style="${td}">${who}</td><td style="${td}">${net}<br><span style="font-size:12px;color:#7a8c99">${place}</span></td><td style="${td};font-size:13px">${pathText}<br><span style="font-size:12px;color:#7a8c99">共 ${p.pv} 頁・${dur(p.dur)}</span></td></tr>`;
    }
    html += `</table>`;
    html += `<h3 style="margin:22px 0 8px;font-size:16px">熱門頁面</h3><table cellspacing="0" style="width:100%;border-collapse:collapse">${d.pages.map((x) => `<tr><td style="${td}">${esc(x.title || x.path)}<br><span style="font-size:12px;color:#7a8c99">${esc(x.path)}</span></td><td style="${td};text-align:right;white-space:nowrap">${x.pv} 次・${dur(x.avgdur)}</td></tr>`).join('')}</table>`;
    html += `<h3 style="margin:22px 0 8px;font-size:16px">流量來源</h3><p style="font-size:14px;margin:0">${d.refs.map((r) => `${esc(r.ref)}（${r.s}）`).join('、')}</p>`;
  }
  html += `<p style="margin:26px 0 6px"><a href="${ADMIN}" style="background:#0083ab;color:#fff;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:700;font-size:14px">打開流量後台</a></p>
  <p style="font-size:12px;color:#8a9aa6;margin-top:18px">訪客為匿名統計，不含姓名或 IP。已排除的訪客（例如自己）不列入。要停止或更改收件人，請到後台「帳號安全／設定」。</p></div></div>`;

  let text = `網站訪客日報 ${label}\n訪客 ${visitors}・瀏覽 ${t.pv || 0} 頁・平均停留 ${dur(t.avgdur)}・聯絡點擊 ${d.cv.n || 0}・轉換率 ${rate}\n\n`;
  for (const p of d.people) {
    const n = netInfo(p.org);
    text += `${hhmm(p.first)} ${p.label ? p.label + ' ' : ''}#${p.vid.slice(0, 6)}｜${n.name}｜${COUNTRY[p.country] || p.country || ''} ${p.city || ''}｜${p.trail.map((x) => x.path).join(' → ')}${p.kinds.length ? '｜點了 ' + p.kinds.map((k) => KIND[k] || k).join('、') : ''}\n`;
  }
  text += `\n後台：${ADMIN}\n`;
  return { subject, html, text };
}

async function run(env, { test = false, to: override } = {}) {
  const s = await settings(env.DB);
  const to = override && override.length ? override : s.to;
  if (!to.length) return { ok: false, error: '尚未設定收件信箱' };
  if (!test && !s.on) return { ok: false, error: '每日報表已關閉' };
  const y = yesterday();
  const d = await collect(env.DB, y.from, y.to);
  const mail = render(d, y.label, test);
  const results = [];
  for (const addr of to) {
    try {
      const r = await env.EMAIL.send({ from: FROM, to: addr, subject: mail.subject, html: mail.html, text: mail.text });
      results.push({ to: addr, ok: true, id: r?.messageId });
    } catch (e) {
      results.push({ to: addr, ok: false, error: String(e && e.message || e).slice(0, 200) });
    }
  }
  try {
    await env.DB.prepare('INSERT INTO sec_log (ts, event, detail) VALUES (?, ?, ?)')
      .bind(Date.now(), test ? 'report_test' : 'report', results.map((r) => `${r.to} ${r.ok ? '成功' : '失敗：' + r.error}`).join('；').slice(0, 200)).run();
  } catch {}
  return { ok: results.every((r) => r.ok), results, label: y.label };
}

// A message sent through the website's inquiry form (functions/api/inquiry.js): email it right away
// to the same recipients as the daily report.
const LANG_NAME = { 'zh-TW': '繁中', 'zh-CN': '簡中', en: '英文', de: '德文', vi: '越南文', th: '泰文', ms: '馬來文', id: '印尼文', ja: '日文' };
async function sendInquiry(env, q) {
  const { to } = await settings(env.DB);
  if (!to.length) return { sent: 0, error: 'no recipients' };
  const when = new Date((q.ts || Date.now()) + TZ).toISOString().slice(0, 16).replace('T', ' ');
  const rows = [['公司', q.company], ['姓名', q.name], ['Email', q.email], ['電話', q.phone], ['主旨', q.subject],
    ['語言', LANG_NAME[q.lang] || q.lang], ['國家', COUNTRY[q.country] || q.country], ['時間', when + '（台灣時間）']].filter((r) => r[1]);
  const td = 'padding:6px 10px;border-bottom:1px solid #eef2f5;font-size:14px;vertical-align:top';
  const html = `<div style="font-family:sans-serif;color:#1b2a36"><h2 style="margin:0 0 12px">官網詢問表單</h2>
<table style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="${td};color:#5d7181;white-space:nowrap">${k}</td><td style="${td}">${k === 'Email' ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : esc(v)}</td></tr>`).join('')}</table>
<h3 style="margin:18px 0 6px">內容</h3><div style="white-space:pre-wrap;font-size:14px;line-height:1.7;border-left:3px solid #0083ab;padding-left:12px">${esc(q.message)}</div>
<p style="color:#5d7181;font-size:12px;margin-top:20px">直接回覆客戶請寄到 ${esc(q.email)}。表單資料也存在網站資料庫（inquiries）。</p></div>`;
  const text = `官網詢問表單\n${rows.map(([k, v]) => `${k}：${v}`).join('\n')}\n\n內容：\n${q.message}`;
  const subject = `【官網詢問】${q.company}｜${q.name}（${LANG_NAME[q.lang] || q.lang}）`;
  let sent = 0;
  for (const addr of to) {
    try { await env.EMAIL.send({ from: FROM, to: addr, subject, html, text }); sent++; } catch {}
  }
  return { sent };
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(run(env));
  },
  // Only reachable through the Pages service binding (no public route).
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/test') {
      let body = {};
      try { body = await request.json(); } catch {}
      const to = Array.isArray(body.to) ? body.to.filter((e) => EMAIL_RE.test(e)).slice(0, 5) : undefined;
      return Response.json(await run(env, { test: true, to }));
    }
    if (request.method === 'POST' && url.pathname === '/inquiry') {
      let q = {};
      try { q = await request.json(); } catch {}
      if (!q.email || !q.message) return Response.json({ sent: 0, error: 'bad request' }, { status: 400 });
      return Response.json(await sendInquiry(env, q));
    }
    return new Response('Not found', { status: 404 });
  },
};
