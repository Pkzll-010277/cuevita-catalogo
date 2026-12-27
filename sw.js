const CACHE_NAME = 'cuevita-v1';
const ASSETS = [
  '/cuevita-catalogo/',
  '/cuevita-catalogo/index.html',
  '/cuevita-catalogo/css/styles.css',
  '/cuevita-catalogo/js/app.js',
  '/cuevita-catalogo/js/geo.js',
  '/cuevita-catalogo/js/tutorial.js',
  '/cuevita-catalogo/manifest.json',
  '/cuevita-catalogo/data/catalogo.csv',
  '/cuevita-catalogo/icons/icon-192.png',
  '/cuevita-catalogo/icons/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // CSV: Stale-While-Revalidate (devuelve caché, actualiza en background)
  if (url.pathname.endsWith('catalogo.csv')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(cache =>
        cache.match(event.request).then(cached => {
          const fetchPromise = fetch(event.request).then(response => {
            cache.put(event.request, response.clone());
            return response;
          }).catch(() => cached);
          return cached || fetchPromise;
        })
      )
    );
    return;
  }

  // Resto: Cache-First
  event.respondWith(
    caches.match(event.request).then(cached => {
      return cached || fetch(event.request).then(response => {
        if (response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        if (event.request.mode === 'navigate') {
          return caches.match('/cuevita-catalogo/index.html');
        }
      });
    })
  );
});