/* LA CUEVITA v13 — Service Worker offline-first con actualización segura */
'use strict';

const CACHE_NAME = 'cuevita-shell-v15';
const CACHE_PREFIX = 'cuevita-shell-';
const IMAGE_CACHE = 'cuevita-images-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './manifest.json',
  './data/catalogo.csv',
  './data/promociones.json',
  './data/tienda-config.json'
];
const OPTIONAL_ASSETS = [
  './icons/punto-de-venta.ico',
  './icons/punto-de-venta-192.png',
  './icons/punto-de-venta-512.png'
];
const MAX_CACHED_IMAGES = 80;

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // No activar una versión incompleta: el núcleo debe descargarse correctamente.
    const coreResponses = await Promise.all(CORE_ASSETS.map(async (asset) => {
      const response = await fetch(asset, { cache: 'reload' });
      if (!response.ok) throw new Error(`No se pudo descargar ${asset}: ${response.status}`);
      return [asset, response];
    }));
    await Promise.all(coreResponses.map(([asset, response]) => cache.put(asset, response)));
    // Los iconos son opcionales; su fallo no bloquea la aplicación.
    await Promise.all(OPTIONAL_ASSETS.map(async (asset) => {
      try {
        const response = await fetch(asset, { cache: 'reload' });
        if (response.ok) await cache.put(asset, response);
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function refreshInBackground(request, cache, cachedResponse) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (!response || !response.ok) return;
    let changed = !cachedResponse;
    if (cachedResponse) {
      try {
        const [oldText, newText] = await Promise.all([
          cachedResponse.clone().text(), response.clone().text()
        ]);
        changed = oldText !== newText;
      } catch (_) {}
    }
    await cache.put(request, response.clone());
    if (changed && /\/data\/(catalogo\.csv|promociones\.json|tienda-config\.json)$/.test(new URL(request.url).pathname)) {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      windows.forEach((client) => client.postMessage({ type: 'CUEVITA_CATALOG_UPDATED' }));
    }
  } catch (_) {
    // Sin red se mantiene la última copia válida.
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Recursos externos: almacenar solo imágenes de productos que se hayan consultado.
  if (url.origin !== self.location.origin) {
    if (request.destination === 'image') {
      const cachePromise = caches.open(IMAGE_CACHE);
      const networkPromise = cachePromise.then(async (cache) => {
        const response = await fetch(request);
        if (response && (response.ok || response.type === 'opaque')) {
          await cache.put(request, response.clone());
          const keys = await cache.keys();
          if (keys.length > MAX_CACHED_IMAGES) await cache.delete(keys[0]);
        }
        return response;
      });
      // Registrar la actualización antes de salir del evento fetch.
      event.waitUntil(networkPromise.catch(() => undefined));
      event.respondWith((async () => {
        const cache = await cachePromise;
        const cached = await cache.match(request);
        if (cached) return cached;
        try { return await networkPromise; } catch (_) { return Response.error(); }
      })());
    }
    return;
  }

  // No interceptar SDK/worker de OneSignal.
  if (url.pathname.includes('OneSignalSDK') || url.pathname.includes('/push/onesignal/')) return;

  const isNavigation = request.mode === 'navigate';
  const cachePromise = caches.open(CACHE_NAME);

  if (isNavigation) {
    event.respondWith((async () => {
      const cache = await cachePromise;
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response.ok) await cache.put('./index.html', response.clone());
        return response;
      } catch (_) {
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  const backgroundRefresh = cachePromise.then(async (cache) => {
    const cached = await cache.match(request);
    return cached ? refreshInBackground(request, cache, cached) : undefined;
  }).catch(() => undefined);
  event.waitUntil(backgroundRefresh);

  event.respondWith((async () => {
    const cache = await cachePromise;
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch (_) {
      return Response.error();
    }
  })());
});
