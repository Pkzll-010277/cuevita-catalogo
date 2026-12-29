/* LA CUEVITA — caché offline y actualización en segundo plano */
const CACHE_NAME = 'cuevita-shell-v11';
const CACHE_PREFIX = 'cuevita-';
const IMAGE_CACHE = 'cuevita-images-v1';
const MAX_CACHED_IMAGES = 80;
const ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './manifest.json',
  './data/catalogo.csv',
  './icons/punto-de-venta.ico',
  './icons/punto-de-venta-192.png',
  './icons/punto-de-venta-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Una descarga fallida no impide instalar el resto de la aplicación.
    await Promise.all(ASSETS.map(async (asset) => {
      try {
        const response = await fetch(asset, { cache: 'reload' });
        if (response.ok) await cache.put(asset, response);
      } catch (error) {
        console.warn('[Cuevita SW] No se pudo precargar:', asset, error);
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Borrar únicamente versiones antiguas de ESTA aplicación; nunca otras apps del dominio.
    await Promise.all(keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function actualizarCacheEnSegundoPlano(request, cache, cachedResponse) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (!response || !response.ok) return;
    let changed = true;
    if (cachedResponse && request.url.includes('catalogo.csv')) {
      try {
        changed = (await cachedResponse.clone().text()) !== (await response.clone().text());
      } catch (_) { changed = true; }
    }
    await cache.put(request, response.clone());
    if (changed && request.url.includes('catalogo.csv')) {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) client.postMessage({ type: 'CUEVITA_CATALOG_UPDATED' });
    }
  } catch (_) {
    // Sin Internet se conserva la copia guardada.
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Guardar también las imágenes externas de productos que el usuario ya abrió.
  // Se limita a imágenes para no almacenar scripts, APIs ni recursos ajenos innecesarios.
  if (url.origin !== self.location.origin) {
    if (request.destination === 'image') {
      const imageCachePromise = caches.open(IMAGE_CACHE);
      const imageRefresh = imageCachePromise.then(async (cache) => {
        const cached = await cache.match(request);
        try {
          const response = await fetch(request);
          if (response && (response.ok || response.type === 'opaque')) {
            await cache.put(request, response.clone());
            const keys = await cache.keys();
            if (keys.length > MAX_CACHED_IMAGES) {
              await cache.delete(keys[0]);
            }
          }
        } catch (_) { /* La copia guardada sigue disponible sin Internet. */ }
      }).catch(() => undefined);
      event.waitUntil(imageRefresh);
      event.respondWith((async () => {
        const cache = await imageCachePromise;
        const cached = await cache.match(request);
        if (cached) return cached;
        try { return await fetch(request); } catch (_) { return Response.error(); }
      })());
    }
    return;
  }

  // No interceptar los archivos propios de OneSignal.
  if (url.pathname.includes('OneSignalSDK') || url.pathname.includes('/push/onesignal/')) return;

  const cachePromise = caches.open(CACHE_NAME);
  // Registrar la tarea de actualización durante el propio evento fetch.
  const backgroundUpdate = cachePromise
    .then((cache) => cache.match(request).then((cached) => cached ? actualizarCacheEnSegundoPlano(request, cache, cached) : undefined))
    .catch(() => undefined);
  event.waitUntil(backgroundUpdate);

  event.respondWith((async () => {
    const cache = await cachePromise;
    const cached = await cache.match(request);

    // La copia guardada se entrega de inmediato; la red se consulta aparte.
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response && response.ok) {
        await cache.put(request, response.clone());
        return response;
      }
      return response;
    } catch (error) {
      if (request.mode === 'navigate') {
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
      return Response.error();
    }
  })());
});
