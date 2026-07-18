// SW mínimo: solo cachea los íconos. HTML y API van SIEMPRE a la red
// (lección aprendida en DelRey: nunca interceptar HTML ni /api).
const CACHE_NAME = 'ines-admin-v1';
const ASSETS = ['/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (!ASSETS.includes(url.pathname)) return;
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});
