/* LA CUEVITA v15 — Service Worker offline-first con actualización segura
   + metadatos de catálogo + tutorial offline */
'use strict';

/* =========================================================
   Listener de mensajes — DEBE ir en el nivel superior y de forma
   síncrona para cumplir la regla de evaluación inicial del worker.
   ========================================================= */
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

const CACHE_NAME = 'cuevita-shell-v16';
const CACHE_PREFIX = 'cuevita-shell-';
const IMAGE_CACHE = 'cuevita-images-v1';
const TUTORIAL_CACHE = 'cuevita-tutorial-v1';

const CORE_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './js/tutorial.js',
  './manifest.json',
  './data/catalogo.csv',
  './data/catalogo-meta.json',
  './data/promociones.json',
  './data/tienda-config.json'
];

const OPTIONAL_ASSETS = [
  './icons/punto-de-venta.ico',
  './icons/punto-de-venta-192.png',
  './icons/punto-de-venta-512.png'
];

const TUTORIAL_ASSETS = [
  './img/tutorial/01-buscar.webp',
  './img/tutorial/02-producto.webp',
  './img/tutorial/03-carrito.webp',
  './img/tutorial/04-revisar.webp',
  './img/tutorial/05-datos.webp',
  './img/tutorial/06-entrega.webp',
  './img/tutorial/07-enviar.webp',
  './img/tutorial/08-offline.webp'
];

const MAX_CACHED_IMAGES = 80;

const DATA_PATH_RE = /\/data\/(catalogo\.csv|catalogo-meta\.json|promociones\.json|tienda-config\.json)$/;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    // Núcleo obligatorio: si falla, no se activa esta versión.
    const coreResponses = await Promise.all(CORE_ASSETS.map(async (asset) => {
      const response = await fetch(asset, { cache: 'reload' });
      if (!response.ok) throw new Error(`No se pudo descargar ${asset}: ${response.status}`);
      return [asset, response];
    }));
    await Promise.all(coreResponses.map(([asset, response]) => cache.put(asset, response)));

    // Iconos opcionales.
    await Promise.all(OPTIONAL_ASSETS.map(async (asset) => {
      try {
        const response = await fetch(asset, { cache: 'reload' });
        if (response.ok) await cache.put(asset, response);
      } catch (_) {}
    }));

    // Imágenes del tutorial en su propia caché (opcionales).
    const tutorialCache = await caches.open(TUTORIAL_CACHE);
    await Promise.all(TUTORIAL_ASSETS.map(async (asset) => {
      try {
        const response = await fetch(asset, { cache: 'reload' });
        if (response.ok) await tutorialCache.put(asset, response);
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

async function notifyCatalogUpdated() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  windows.forEach((client) => client.postMessage({ type: 'CUEVITA_CATALOG_UPDATED' }));
}

async function refreshInBackground(request, cache, cachedResponse) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (!response || !response.ok) return;

    let changed = !cachedResponse;
    if (cachedResponse) {
      try {
        const [oldText, newText] = await Promise.all([
          cachedResponse.clone().text(),
          response.clone().text()
        ]);
        changed = oldText !== newText;
      } catch (_) {}
    }

    await cache.put(request, response.clone());

    if (changed && DATA_PATH_RE.test(new URL(request.url).pathname)) {
      await notifyCatalogUpdated();
    }
  } catch (_) {
    // Sin red se mantiene la última copia válida.
  }
}

async function networkFirstData(request, cache) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (response && response.ok) {
      await cache.put(request, response.clone());
      return response;
    }
  } catch (_) {}
  const cached = await cache.match(request);
  if (cached) return cached;
  return Response.error();
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Recursos externos: imágenes de productos consultadas.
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

  // Navegación: network-first con fallback a index.html en caché.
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

  // Datos del catálogo y metadatos → network-first.
  if (DATA_PATH_RE.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await cachePromise;
      return networkFirstData(request, cache);
    })());
    return;
  }

  // Imágenes del tutorial → cache-first con revalidación en segundo plano.
  if (url.pathname.startsWith('/img/tutorial/')) {
    event.respondWith((async () => {
      const tutorialCache = await caches.open(TUTORIAL_CACHE);
      const cached = await tutorialCache.match(request);
      if (cached) {
        event.waitUntil((async () => {
          try {
            const response = await fetch(request, { cache: 'no-store' });
            if (response && response.ok) await tutorialCache.put(request, response.clone());
          } catch (_) {}
        })());
        return cached;
      }
      try {
        const response = await fetch(request);
        if (response && response.ok) await tutorialCache.put(request, response.clone());
        return response;
      } catch (_) {
        return Response.error();
      }
    })());
    return;
  }

  // Resto de recursos propios: cache-first + revalidación en segundo plano.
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
