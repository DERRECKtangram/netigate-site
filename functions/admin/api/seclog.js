// Security log for the admin: logins, failed passwords, lockouts, password changes.
export async function onRequestGet({ env }) {
  const rows = (await env.DB.prepare('SELECT ts, event, detail, who, country FROM sec_log ORDER BY ts DESC LIMIT 100').all()).results;
  return Response.json({ rows });
}
