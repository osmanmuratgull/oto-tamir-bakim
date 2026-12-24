const CACHE = 'bakim-v16';
const ASSETS = [
  './',
  './index.html',
  './assets/app.css?v=16',
  './assets/app.js?v=16',
  './assets/qrcode.min.js',
  './manifest.json',
  './icons/icon.svg'
];

// Oturum / yönetim uçları asla önbelleğe alınmaz
const NO_CACHE_API = /\/api\/(auth|users|audit|fis|odeme|ayarlar|rapor|musteri|takip|foto)\.php/;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  if (NO_CACHE_API.test(url.pathname)) return;

  // API: network-first, cache fallback (hafif offline)
  if (url.pathname.includes('/api/')) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, clone));
          }
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetched = fetch(event.request)
        .then((res) => {
          if (res && res.ok && url.origin === self.location.origin) {
            const clone = res.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetched;
    })
  );
});
