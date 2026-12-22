/* Ahadu Tools service worker.
   The Vite build injects the hashed precache manifest and build id below. */
const BUILD_ID = '__BUILD_ID__';
const PRECACHE_MANIFEST = __PRECACHE_MANIFEST__;

const PRECACHE_PREFIX = 'ahadu-tools-precache-';
const RUNTIME_PREFIX = 'ahadu-tools-runtime-';
const PRECACHE_CACHE = `${PRECACHE_PREFIX}${BUILD_ID}`;
const RUNTIME_CACHE = `${RUNTIME_PREFIX}${BUILD_ID}`;
const OFFLINE_FALLBACK = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE_CACHE);
      const urls = Array.from(new Set(PRECACHE_MANIFEST));
      await Promise.allSettled(
        urls.map(async (url) => {
          try {
            const request = new Request(url, { cache: 'reload' });
            const response = await fetch(request);
            if (response && (response.ok || response.type === 'opaque')) {
              await cache.put(url, response);
            }
          } catch {
            // A single unavailable optional asset should not break installation.
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              (key.startsWith(PRECACHE_PREFIX) || key.startsWith(RUNTIME_PREFIX)) &&
              key !== PRECACHE_CACHE &&
              key !== RUNTIME_CACHE,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data === 'SKIP_WAITING' || (data && data.type === 'SKIP_WAITING')) {
    void self.skipWaiting();
    return;
  }
  if (data && data.type === 'GET_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({
      buildId: BUILD_ID,
      precached: PRECACHE_MANIFEST.length,
    });
  }
});

async function fetchWithTimeout(request, timeoutMs) {
  if (typeof AbortController === 'undefined') return fetch(request);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(new Request(request, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}

function isCacheable(response) {
  return Boolean(response && response.ok && response.type === 'basic');
}

async function putInCache(cacheName, request, response) {
  if (!isCacheable(response)) return;
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
  } catch {
    // Cache quota errors should never break a live request.
  }
}

async function handleNavigation(request) {
  try {
    const response = await fetchWithTimeout(request, 4500);
    // Keep the freshest shell available for offline use.
    if (isCacheable(response)) {
      await putInCache(RUNTIME_CACHE, '/index.html', response);
    }
    return response;
  } catch {
    const runtime = await caches.open(RUNTIME_CACHE);
    const precache = await caches.open(PRECACHE_CACHE);
    const cached =
      (await runtime.match('/index.html', { ignoreVary: true })) ||
      (await precache.match('/index.html', { ignoreVary: true })) ||
      (await runtime.match('/', { ignoreVary: true })) ||
      (await precache.match('/', { ignoreVary: true })) ||
      (await caches.match(OFFLINE_FALLBACK, { ignoreVary: true }));
    if (cached) return cached;
    return new Response(
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ahadu Tools — Offline</title></head><body style="font-family:system-ui,sans-serif;padding:2rem"><h1>Ahadu Tools is offline</h1><p>Open this page once while online to finish installing the offline toolbox.</p></body></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

async function handleAsset(request) {
  const url = new URL(request.url);
  const isImmutable =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/samples/') ||
    url.pathname.startsWith('/wasm/');

  const runtime = await caches.open(RUNTIME_CACHE);
  // ignoreVary is important: hosts (Vite preview, Cloudflare) may add Vary: Origin
  // while the precache request had no Origin header.
  const cached =
    (await caches.match(request, { ignoreVary: true })) ||
    (await runtime.match(request, { ignoreVary: true }));

  if (cached) {
    if (!isImmutable) {
      // Stale-while-revalidate for unversioned files (and Vite dev modules).
      return cached;
    }
    return cached;
  }

  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      await putInCache(RUNTIME_CACHE, request, response);
    }
    return response;
  } catch {
    const fallback = await caches.match(OFFLINE_FALLBACK, { ignoreVary: true });
    if (request.destination === 'document' && fallback) return fallback;
    return Response.error();
  }
}

/* Refresh unversioned cached files quietly in the background. */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  const acceptsHtml = (request.headers.get('accept') || '').includes('text/html');
  if (request.mode === 'navigate' || acceptsHtml) {
    event.respondWith(handleNavigation(request));
    return;
  }

  const isImmutable =
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/samples/') ||
    url.pathname.startsWith('/wasm/');

  if (!isImmutable) {
    const revalidate = (async () => {
      try {
        const response = await fetch(request);
        if (isCacheable(response)) {
          await putInCache(RUNTIME_CACHE, request, response);
        }
      } catch {
        // Offline: the cached response (if any) was already served.
      }
    })();
    event.waitUntil(revalidate);
  }

  event.respondWith(handleAsset(request));
});
