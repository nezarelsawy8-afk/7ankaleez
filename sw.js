/* Hankalez Med Exam - offline cache
   Bump VERSION on every new build so phones pick up the new page instead of the old cache. */
const VERSION = '2026-12-15a';
const CACHE = 'hankalez-' + VERSION;
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const CDN = [
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js',
  'https://unpkg.com/three@0.128.0/build/three.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CORE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await Promise.all(CDN.map(u => fetch(u, { mode: 'cors' })
      .then(r => { if (r && r.ok) return c.put(u, r.clone()); })
      .catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

const isEngine = href => CDN.indexOf(href) >= 0;

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* the page itself: serve the cached copy at once, refresh it in the background */
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const cached = (await c.match('./index.html', { ignoreSearch: true })) || (await c.match('./', { ignoreSearch: true }));
      const net = fetch(req).then(r => {
        if (r && r.ok) { c.put('./index.html', r.clone()); c.put('./', r.clone()); }
        return r;
      }).catch(() => null);
      if (cached) { e.waitUntil(net); return cached; }
      const r = await net;
      return r || new Response('<h1>Offline</h1><p>Open this page once with a connection so it can be saved.</p>', { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
    })());
    return;
  }

  /* the 3D engine: cache first, network only on a miss */
  if (isEngine(url.href)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const r = await fetch(req);
        if (r && r.ok) c.put(req, r.clone());
        return r;
      } catch (err) {
        return new Response('', { status: 504, statusText: 'engine unavailable offline' });
      }
    })());
    return;
  }
});
