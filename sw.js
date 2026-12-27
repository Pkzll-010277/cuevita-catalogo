
const CACHE_NAME = 'cuevita-catalogo-v3';
const CACHE_PREFIX = 'cuevita-catalogo-';

const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/geo.js',
  './js/tutorial.js',
  './manifest.json',
  './data/catalogo.csv'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.all(
        ASSETS.map(url =>
          cache.add(url).catch(error => {
            console.warn('No se pudo guardar:', url, error);
          })
        )
      )
    )
  );

  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key =>
            key.startsWith(CACHE_PREFIX) &&
            key !== CACHE_NAME
          )
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  // Catálogo: entrega la copia disponible y actualiza en segundo plano.
  if (url.pathname.endsWith('/data/catalogo.csv')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async cache => {
        const cached = await cache.match(request);

        const network = fetch(request).then(response => {
          if (response.ok) {
            cache.put(request, response.clone());
          }
          return response;
        });

        if (cached) {
          event.waitUntil(network.catch(() => {}));
          return cached;
        }

        return network;
      })
    );
    return;
  }

  // Archivos de la aplicación: caché primero.
  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);

        if (response.ok) {
          cache.put(request, response.clone()).catch(() => {});
        }

        return response;
      } catch (error) {
        if (request.mode === 'navigate') {
          return await cache.match('./index.html');
        }

        return Response.error();
      }
    })
  );
});
