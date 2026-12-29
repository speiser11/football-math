/* Football Math — sw.js: offline support (service worker).
   Registered from index.html as sw.js?v=<release>. Bumping ?v= there (the usual release step) installs a fresh copy:
   it re-downloads the page, every css/js file it lists, the sounds, icons and fonts into a new cache and drops the old one.
   - The page itself: network first (so updates show up right away), falls back to the saved copy when offline or slow.
   - Everything else: saved copy first, network if missing (and saved for next time).
   Nothing here touches localStorage, so saved progress is never affected. */
const VER = new URL(self.location).searchParams.get('v') || '0';
const CACHE = 'fm-' + VER;
const EXTRA = ['manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'snd/ambient.mp3', 'snd/bigplay.mp3', 'snd/cheer.mp3', 'snd/defense.mp3', 'snd/groan.mp3', 'snd/hit.mp3',
  'snd/hit2.mp3', 'snd/horn.mp3', 'snd/kick.mp3', 'snd/roar.mp3', 'snd/whistle.mp3'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const page = await fetch('./', { cache: 'reload' });
    if (!page.ok) throw new Error('page ' + page.status);
    const html = await page.clone().text();
    await c.put('./', page);
    // every local file the page links to (css/js with ?v=)
    const local = [...html.matchAll(/(?:href|src)="((?:css|js)\/[^"]+)"/g)].map(m => m[1]);
    await c.addAll([...new Set([...local, ...EXTRA])].map(u => new Request(u, { cache: 'reload' })));
    // fonts: best effort (the game still works offline in fallback fonts)
    try {
      const fontCss = (html.match(/href="(https:\/\/fonts\.googleapis\.com[^"]+)"/) || [])[1];
      if (fontCss) {
        const url = fontCss.replace(/&amp;/g, '&');
        const r = await fetch(url, { mode: 'cors' });
        await c.put(url, r.clone());
        const files = [...(await r.text()).matchAll(/url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/g)].map(m => m[1]);
        await Promise.all(files.map(f => fetch(f, { mode: 'cors' }).then(fr => fr.ok && c.put(f, fr)).catch(() => {})));
      }
    } catch (err) { /* fonts optional */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('fm-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const local = url.origin === self.location.origin;
  if (local && url.pathname.startsWith('/s/')) return;   // family saving: always the server, never a saved copy
  if (!local && !FONT_HOSTS.includes(url.hostname)) return;

  if (req.mode === 'navigate') {            // the page: network first, saved copy if offline / slow
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const net = fetch(req);
        const r = await Promise.race([net, new Promise((_, no) => setTimeout(() => no('slow'), 4000))]);
        if (r.ok) c.put('./', r.clone());
        return r;
      } catch (err) {
        return (await c.match('./')) || (await caches.match(req, { ignoreSearch: true })) || fetch(req);
      }
    })());
    return;
  }

  e.respondWith((async () => {               // files: saved copy first
    const hit = await caches.match(req);
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r.ok) (await caches.open(CACHE)).put(req, r.clone());
      return r;
    } catch (err) {
      // offline and never saved (e.g. an old ?v= file): try any saved copy of the same file
      return (await caches.match(req, { ignoreSearch: true })) || Response.error();
    }
  })());
});
