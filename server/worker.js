/* Football Math — family saving: a tiny online store (Cloudflare Worker + D1 database).
   It holds one encrypted blob per family. The game encrypts and decrypts on the device (js/family.js), so nothing
   readable is ever stored here: no names, no scores, no family codes, no IP addresses.
     GET    /s/<id>               → {rev, blob}  |  404
     PUT    /s/<id> {rev, blob}   → {rev}  |  409 if someone else saved first (rev 0 = create)
     DELETE /s/<id>               → {ok}
   <id> is a hash of the family code; the code itself never leaves the device. */
const ORIGINS = ['https://speiser11.github.io', 'https://appassets.androidplatform.net'];
const MAX_BLOB = 400000, MAX_FAMILIES = 1000, DAY = 864e5, KEEP_DAYS = 548;   // unused for 18 months → deleted

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const okOrigin = ORIGINS.includes(origin) || (env.TEST && origin.startsWith('http://localhost:'));
    const head = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin',
      ...(okOrigin ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET,PUT,DELETE', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } : {}) };
    const reply = (code, body) => new Response(JSON.stringify(body), { status: code, headers: head });
    if (!okOrigin) return reply(403, { error: 'origin' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
    const id = (new URL(req.url).pathname.match(/^\/s\/([0-9a-f]{32})$/) || [])[1];
    if (!id) return reply(400, { error: 'path' });
    const now = Date.now(), sql = (q, ...a) => env.DB.prepare(q).bind(...a);
    try {
      if (req.method === 'GET') {
        const row = await sql('SELECT rev, blob, used FROM families WHERE id=?', id).first();
        if (!row) return reply(404, { error: 'none' });
        if (now - row.used > DAY) await sql('UPDATE families SET used=? WHERE id=?', now, id).run();
        return reply(200, { rev: row.rev, blob: row.blob });
      }
      if (req.method === 'PUT') {
        const text = await req.text();
        if (text.length > MAX_BLOB) return reply(413, { error: 'size' });
        let b; try { b = JSON.parse(text); } catch (e) { return reply(400, { error: 'json' }); }
        if (!b || !Number.isInteger(b.rev) || b.rev < 0 || typeof b.blob !== 'string' || !/^[A-Za-z0-9+/=.]+$/.test(b.blob)) return reply(400, { error: 'body' });
        let done;
        if (b.rev === 0) {
          const n = await sql('SELECT COUNT(*) AS n FROM families').first();
          if (n.n >= MAX_FAMILIES) return reply(507, { error: 'full' });
          done = await sql('INSERT OR IGNORE INTO families (id, rev, blob, used) VALUES (?,1,?,?)', id, b.blob, now).run();
        } else done = await sql('UPDATE families SET rev=rev+1, blob=?, used=? WHERE id=? AND rev=?', b.blob, now, id, b.rev).run();
        return done.meta.changes ? reply(200, { rev: b.rev + 1 }) : reply(409, { error: 'newer' });
      }
      if (req.method === 'DELETE') { await sql('DELETE FROM families WHERE id=?', id).run(); return reply(200, { ok: true }); }
      return reply(405, { error: 'method' });
    } catch (e) { return reply(500, { error: 'server' }); }
  },
  async scheduled(ev, env) { await env.DB.prepare('DELETE FROM families WHERE used<?').bind(Date.now() - KEEP_DAYS * DAY).run(); },
};
