// Aggregated analytics for the admin dashboard.
const TZ = 8 * 3600 * 1000; // Taiwan time
// Visitors marked "excluded" (e.g. ourselves) are left out of every number.
const EX = '(SELECT vid FROM visitor_notes WHERE excluded = 1)';
const PV = `(SELECT * FROM pageviews WHERE vid NOT IN ${EX})`;
const CV = `(SELECT * FROM conversions WHERE vid NOT IN ${EX})`;

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const days = Math.max(1, Math.min(Number(url.searchParams.get('days')) || 7, 365));
  const since = Date.now() - days * 86400000;
  const db = env.DB;
  if (!db) return Response.json({ error: 'DB not bound' }, { status: 500 });
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS visitor_notes (vid TEXT PRIMARY KEY, label TEXT, excluded INTEGER NOT NULL DEFAULT 0, ts INTEGER)'),
  ]);
  const q = (sql, ...b) => db.prepare(sql).bind(...b).all().then((r) => r.results);
  const one = (sql, ...b) => db.prepare(sql).bind(...b).first();

  const [tot, cvTot, returning, daily, dailyCv, pages, refs, places, devices, langs, kinds, sessions, convs, people, notes, orgs] = await Promise.all([
    one(`SELECT COUNT(*) pv, COUNT(DISTINCT vid) visitors, COUNT(DISTINCT sid) sessions, AVG(NULLIF(dur,0)) avgdur FROM ${PV} WHERE ts >= ?`, since),
    one(`SELECT COUNT(*) n, COUNT(DISTINCT vid) visitors FROM ${CV} WHERE ts >= ?`, since),
    one(`SELECT COUNT(*) n FROM (SELECT vid FROM ${PV} WHERE ts >= ? GROUP BY vid HAVING COUNT(DISTINCT sid) > 1)`, since),
    q(`SELECT strftime('%Y-%m-%d', (ts + ${TZ})/1000, 'unixepoch') d, COUNT(*) pv, COUNT(DISTINCT vid) v FROM ${PV} WHERE ts >= ? GROUP BY d ORDER BY d`, since),
    q(`SELECT strftime('%Y-%m-%d', (ts + ${TZ})/1000, 'unixepoch') d, COUNT(*) n FROM ${CV} WHERE ts >= ? GROUP BY d`, since),
    q(`SELECT path, MAX(title) title, COUNT(*) pv, COUNT(DISTINCT vid) v, AVG(NULLIF(dur,0)) avgdur FROM ${PV} WHERE ts >= ? GROUP BY path ORDER BY pv DESC LIMIT 30`, since),
    q(`SELECT CASE WHEN ref = '' OR ref IS NULL THEN '直接進站' ELSE ref END ref, COUNT(DISTINCT sid) s FROM ${PV} WHERE ts >= ? GROUP BY 1 ORDER BY s DESC LIMIT 15`, since),
    q(`SELECT COALESCE(country,'?') country, COALESCE(city,'') city, COUNT(DISTINCT vid) v FROM ${PV} WHERE ts >= ? GROUP BY 1,2 ORDER BY v DESC LIMIT 20`, since),
    q(`SELECT device, browser, COUNT(DISTINCT vid) v FROM ${PV} WHERE ts >= ? GROUP BY 1,2 ORDER BY v DESC LIMIT 12`, since),
    q(`SELECT lang, COUNT(*) pv FROM ${PV} WHERE ts >= ? GROUP BY 1 ORDER BY pv DESC`, since),
    q(`SELECT kind, COUNT(*) n, COUNT(DISTINCT vid) v FROM ${CV} WHERE ts >= ? GROUP BY 1 ORDER BY n DESC`, since),
    q(`SELECT sid, MIN(vid) vid, MIN(ts) start, COUNT(*) pv, SUM(dur) dur, MAX(country) country, MAX(city) city, MAX(device) device, MAX(browser) browser, MAX(org) org, MAX(asn) asn,
        GROUP_CONCAT(path || '|' || dur || '|' || COALESCE(ref,''), '¦') trail
       FROM (SELECT * FROM ${PV} WHERE ts >= ? ORDER BY ts) GROUP BY sid ORDER BY start DESC LIMIT 200`, since),
    q(`SELECT ts, sid, vid, path, kind, target FROM ${CV} WHERE ts >= ? ORDER BY ts DESC LIMIT 100`, since),
    // One row per person (anonymous browser ID), with first visit ever and activity in range.
    q(`SELECT p.vid, COUNT(DISTINCT p.sid) visits, COUNT(*) pv, SUM(p.dur) dur, MIN(p.ts) first_in_range, MAX(p.ts) last,
         (SELECT MIN(ts) FROM pageviews a WHERE a.vid = p.vid) first_ever,
         MAX(p.country) country, MAX(p.city) city, MAX(p.device) device, MAX(p.browser) browser, MAX(p.org) org, MAX(p.asn) asn,
         (SELECT GROUP_CONCAT(DISTINCT kind) FROM conversions c WHERE c.vid = p.vid AND c.ts >= ?) kinds,
         (SELECT label FROM visitor_notes n WHERE n.vid = p.vid) label
       FROM ${PV} p WHERE p.ts >= ? GROUP BY p.vid ORDER BY last DESC LIMIT 300`, since, since),
    q('SELECT vid, label, excluded FROM visitor_notes ORDER BY ts DESC'),
    q(`SELECT org, MAX(asn) asn, COUNT(DISTINCT vid) v, COUNT(*) pv FROM ${PV} WHERE ts >= ? AND org IS NOT NULL GROUP BY org ORDER BY v DESC LIMIT 40`, since),
  ]);
  const cvSids = new Set(convs.map((c) => c.sid));
  return Response.json({
    days, generated: Date.now(),
    totals: { ...tot, conversions: cvTot.n, convVisitors: cvTot.visitors, returning: returning.n },
    daily, dailyCv, pages, refs, places, devices, langs, kinds, convs,
    people, notes, orgs,
    sessions: sessions.map((s) => ({ ...s, converted: cvSids.has(s.sid) })),
  });
}
