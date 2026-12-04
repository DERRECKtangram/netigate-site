// Security helpers for the admin area: login lockout and an audit log.
// IP addresses are never stored in clear: only a salted SHA-256 prefix is kept, for counting failures.
const enc = new TextEncoder();
const MAX_FAILS = 8;               // failed passwords allowed …
const WINDOW = 15 * 60 * 1000;     // … within 15 minutes, then locked for the rest of the window

export async function ensureSecurityTables(db) {
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS login_fail (k TEXT PRIMARY KEY, n INTEGER NOT NULL, first INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS sec_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, event TEXT NOT NULL, detail TEXT, who TEXT, country TEXT)'),
    db.prepare('CREATE INDEX IF NOT EXISTS sec_log_ts ON sec_log(ts)'),
  ]);
}

export async function clientKey(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const salt = env.ADMIN_PASSWORD || 'netigate';
  const d = await crypto.subtle.digest('SHA-256', enc.encode(salt + '|' + ip));
  return [...new Uint8Array(d)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
}

export async function isLocked(db, key) {
  const r = await db.prepare('SELECT n, first FROM login_fail WHERE k = ?').bind(key).first();
  return !!r && r.n >= MAX_FAILS && Date.now() - r.first < WINDOW;
}

export async function recordFail(db, key) {
  const now = Date.now();
  await db.prepare(`INSERT INTO login_fail (k, n, first) VALUES (?1, 1, ?2)
    ON CONFLICT(k) DO UPDATE SET n = CASE WHEN ?2 - first > ${WINDOW} THEN 1 ELSE n + 1 END,
                                 first = CASE WHEN ?2 - first > ${WINDOW} THEN ?2 ELSE first END`).bind(key, now).run();
  const r = await db.prepare('SELECT n FROM login_fail WHERE k = ?').bind(key).first();
  return r?.n || 1;
}

export async function clearFails(db, key) {
  await db.prepare('DELETE FROM login_fail WHERE k = ?').bind(key).run();
}

export async function audit(db, request, event, detail, who) {
  try {
    await db.prepare('INSERT INTO sec_log (ts, event, detail, who, country) VALUES (?, ?, ?, ?, ?)')
      .bind(Date.now(), event, detail ? String(detail).slice(0, 200) : null, who || null, (request.cf && request.cf.country) || null).run();
  } catch {}
}

export { MAX_FAILS, WINDOW };
