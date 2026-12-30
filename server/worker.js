/* Football Math — the server behind https://footballmath.pages.dev. It does two jobs:
   1. SITE: hands out the game files, fetched from env.SITE_SRC (normally the GitHub Pages copy, so pushing to main
      updates this address too). Only the files the game needs; see FILES.
   2. FAMILY SAVING: a tiny online store in a D1 database.
   It holds one encrypted blob per family. The game encrypts and decrypts on the device (js/family.js), so nothing
   readable is ever stored here: no names, no scores, no family codes, no IP addresses.
     GET    /s/<id>               → {rev, blob}  |  404
     PUT    /s/<id> {rev, blob}   → {rev}  |  409 if someone else saved first (rev 0 = create)
     DELETE /s/<id>               → {ok}
   <id> is a hash of the family code; the code itself never leaves the device. */
const ORIGINS = ['https://footballmath.pages.dev', 'https://appassets.androidplatform.net'];
const MAX_BLOB = 400000, MAX_FAMILIES = 1000, DAY = 864e5, KEEP_DAYS = 548, MAX_MISSES = 20, NOTE = 100;   // unused for 18 months → deleted

const FILES = /^(index\.html|sw\.js|manifest\.json|icon-\d+\.png|css\/[\w-]+\.css|js\/[\w-]+\.js|snd\/[\w-]+\.mp3|app\/(index\.html|football-math\.apk))$/;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png', mp3: 'audio/mpeg', apk: 'application/vnd.android.package-archive' };

async function site(req, env, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Not allowed', { status: 405 });
  if (url.pathname === '/app') return Response.redirect(url.origin + '/app/', 301);
  const path = url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '');
  if (!FILES.test(path)) return new Response('Not found', { status: 404 });
  const fresh = /\.html$|^sw\.js$|\.json$/.test(path);   // these must update right away; css/js have ?v= in their address
  const r = await fetch(env.SITE_SRC + path + url.search, { cf: { cacheTtlByStatus: { '200-299': fresh ? 30 : 86400, '300-599': 0 }, cacheEverything: true } });
  if (!r.ok) return new Response('The game is taking a break. Try again in a minute.', { status: r.status === 404 ? 404 : 503, headers: { 'Cache-Control': 'no-store' } });
  return new Response(r.body, { headers: { 'Content-Type': TYPES[path.split('.').pop()], 'Cache-Control': fresh ? 'no-cache' : 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (env.SITE_SRC && !url.pathname.startsWith('/s/')) return site(req, env, url);
    const origin = req.headers.get('Origin') || '';
    const okOrigin = ORIGINS.includes(origin) || (env.TEST && origin.startsWith('http://localhost:'));
    const head = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin',
      ...(okOrigin ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET,PUT,DELETE', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } : {}) };
    const reply = (code, body) => new Response(JSON.stringify(body), { status: code, headers: head });
    if (!okOrigin && !(origin === '' && req.method === 'GET')) return reply(403, { error: 'origin' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
    const id = (url.pathname.match(/^\/s\/([0-9a-f]{32})$/) || [])[1];
    if (!id) return reply(400, { error: 'path' });
    const now = Date.now(), sql = (q, ...a) => env.DB.prepare(q).bind(...a);
    // Family numbers are short, so guessing is limited: MAX_MISSES wrong tries per hour from one place (a hash of the address,
    // dropped after the hour). Devices that already joined keep syncing even then: only small notes and unknown ids are held back.
    const hour = Math.floor(now / 36e5);
    let who; const from = async () => who = who || [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(hour + '|' + (req.headers.get('CF-Connecting-IP') || ''))))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
    const held = async () => ((await sql('SELECT n FROM misses WHERE who=?', await from()).first()) || { n: 0 }).n >= MAX_MISSES;
    const miss = async () => { await sql('DELETE FROM misses WHERE hour<?', hour).run(); await sql('INSERT INTO misses (who, hour, n) VALUES (?,?,1) ON CONFLICT(who) DO UPDATE SET n=n+1', await from(), hour).run(); };
    const slow = () => reply(429, { error: 'slow' });
    try {
      if (req.method === 'GET') {
        const row = await sql('SELECT rev, blob, used FROM families WHERE id=?', id).first();
        if ((!row || row.blob.length < NOTE) && await held()) return slow();
        if (!row) { await miss(); return reply(404, { error: 'none' }); }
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
          if (await held()) return slow();
          const n = await sql('SELECT COUNT(*) AS n FROM families').first();
          if (n.n >= MAX_FAMILIES) return reply(507, { error: 'full' });
          done = await sql('INSERT OR IGNORE INTO families (id, rev, blob, used) VALUES (?,1,?,?)', id, b.blob, now).run();
        } else done = await sql('UPDATE families SET rev=rev+1, blob=?, used=? WHERE id=? AND rev=?', b.blob, now, id, b.rev).run();
        if (!done.meta.changes && b.rev === 0) await miss();
        return done.meta.changes ? reply(200, { rev: b.rev + 1 }) : reply(409, { error: 'newer' });
      }
      if (req.method === 'DELETE') {
        const row = await sql('SELECT length(blob) AS size FROM families WHERE id=?', id).first();
        if ((!row || row.size < NOTE) && await held()) return slow();
        if (!row) await miss(); else await sql('DELETE FROM families WHERE id=?', id).run();
        return reply(200, { ok: true });
      }
      return reply(405, { error: 'method' });
    } catch (e) { return reply(500, { error: 'server' }); }
  },
  async scheduled(ev, env) { await env.DB.prepare('DELETE FROM families WHERE used<?').bind(Date.now() - KEEP_DAYS * DAY).run(); await env.DB.prepare('DELETE FROM misses').run(); },
};
