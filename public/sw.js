const CACHE_NAME = 'tayf-studio-v1-cache';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/tayf-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined)),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache or intercept GitHub release downloads
  if (url.hostname === 'github.com' || url.hostname.endsWith('.githubusercontent.com')) {
    return;
  }

  // NetworkOnly for TWA Digital Asset Links, version check, and APK packages
  if (
    url.pathname === '/.well-known/assetlinks.json' ||
    url.pathname === '/version.json' ||
    url.pathname.endsWith('.apk')
  ) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  // CacheFirst for Google Fonts
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Stale-while-revalidate for same-origin app assets
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.ok && res.type === 'basic') {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return res;
          })
          .catch(() => cached || caches.match('/index.html'));
        return cached || networkPromise;
      }),
    );
  }
});
