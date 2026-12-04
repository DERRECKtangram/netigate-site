// Aggregated analytics for the admin dashboard.
const TZ = 8 * 3600 * 1000; // Taiwan time

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const days = Math.max(1, Math.min(Number(url.searchParams.get('days')) || 7, 365));
  const since = Date.now() - days * 86400000;
  const db = env.DB;
  if (!db) return Response.json({ error: 'DB not bound' }, { status: 500 });
  const q = (sql, ...b) => db.prepare(sql).bind(...b).all().then((r) => r.results);
  const one = (sql, ...b) => db.prepare(sql).bind(...b).first();

  const [tot, cvTot, returning, daily, dailyCv, pages, refs, places, devices, langs, kinds, sessions, convs] = await Promise.all([
    one('SELECT COUNT(*) pv, COUNT(DISTINCT vid) visitors, COUNT(DISTINCT sid) sessions, AVG(NULLIF(dur,0)) avgdur FROM pageviews WHERE ts >= ?', since),
    one('SELECT COUNT(*) n, COUNT(DISTINCT vid) visitors FROM conversions WHERE ts >= ?', since),
    one('SELECT COUNT(*) n FROM (SELECT vid FROM pageviews WHERE ts >= ? GROUP BY vid HAVING COUNT(DISTINCT sid) > 1)', since),
    q(`SELECT strftime('%Y-%m-%d', (ts + ${TZ})/1000, 'unixepoch') d, COUNT(*) pv, COUNT(DISTINCT vid) v FROM pageviews WHERE ts >= ? GROUP BY d ORDER BY d`, since),
    q(`SELECT strftime('%Y-%m-%d', (ts + ${TZ})/1000, 'unixepoch') d, COUNT(*) n FROM conversions WHERE ts >= ? GROUP BY d`, since),
    q('SELECT path, MAX(title) title, COUNT(*) pv, COUNT(DISTINCT vid) v, AVG(NULLIF(dur,0)) avgdur FROM pageviews WHERE ts >= ? GROUP BY path ORDER BY pv DESC LIMIT 30', since),
    q("SELECT CASE WHEN ref = '' OR ref IS NULL THEN '直接進站' ELSE ref END ref, COUNT(DISTINCT sid) s FROM pageviews WHERE ts >= ? GROUP BY 1 ORDER BY s DESC LIMIT 15", since),
    q("SELECT COALESCE(country,'?') country, COALESCE(city,'') city, COUNT(DISTINCT vid) v FROM pageviews WHERE ts >= ? GROUP BY 1,2 ORDER BY v DESC LIMIT 20", since),
    q('SELECT device, browser, COUNT(DISTINCT vid) v FROM pageviews WHERE ts >= ? GROUP BY 1,2 ORDER BY v DESC LIMIT 12', since),
    q('SELECT lang, COUNT(*) pv FROM pageviews WHERE ts >= ? GROUP BY 1 ORDER BY pv DESC', since),
    q('SELECT kind, COUNT(*) n, COUNT(DISTINCT vid) v FROM conversions WHERE ts >= ? GROUP BY 1 ORDER BY n DESC', since),
    q(`SELECT sid, MIN(vid) vid, MIN(ts) start, COUNT(*) pv, SUM(dur) dur, MAX(country) country, MAX(city) city, MAX(device) device, MAX(browser) browser,
        GROUP_CONCAT(path || '|' || dur || '|' || COALESCE(ref,''), '¦') trail
       FROM (SELECT * FROM pageviews WHERE ts >= ? ORDER BY ts) GROUP BY sid ORDER BY start DESC LIMIT 60`, since),
    q('SELECT ts, sid, path, kind, target FROM conversions WHERE ts >= ? ORDER BY ts DESC LIMIT 60', since),
  ]);
  const cvSids = new Set(convs.map((c) => c.sid));
  return Response.json({
    days, generated: Date.now(),
    totals: { ...tot, conversions: cvTot.n, convVisitors: cvTot.visitors, returning: returning.n },
    daily, dailyCv, pages, refs, places, devices, langs, kinds, convs,
    sessions: sessions.map((s) => ({ ...s, converted: cvSids.has(s.sid) })),
  });
}
