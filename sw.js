const CACHE = 'opencity-basic-0.2.0';
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || e.request.headers.has('range')) return;
  const u = new URL(e.request.url), scope = new URL(self.registration.scope);
  // Version-pinned engine files on the CDN never change: cache-first so repeat
  // visits (and offline play) do not re-download Three.js or the Draco decoder.
  if (u.href.startsWith(CDN)) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    }));
    return;
  }
  if (u.origin !== scope.origin || !u.pathname.startsWith(scope.pathname)) return;
  const rel = u.pathname.slice(scope.pathname.length);
  if (!/^(?:$|index.html$|privacy.html$|manifest.json$|icon[^/]*$|js\/|assets\/.+\.glb$)/.test(rel)) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.open(CACHE).then((c) => c.match(e.request)).then((r) => r || new Response('Offline', { status: 503 }))));
});
