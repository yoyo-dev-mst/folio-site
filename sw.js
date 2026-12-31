const CACHE_PREFIX = 'folio-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v7`;
// Core shell only: PDF.js vendor files (~1.4 MB) are cached on first use instead.
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/appearance.js',
  './js/db.js',
  './js/duplicates.js',
  './js/fs-bridge.js',
  './js/i18n.js',
  './js/icons.js',
  './js/preview.js',
  './js/pwa.js',
  './js/search.js',
  './js/thumbs.js',
  './js/utils.js',
  './fonts/readex-pro-arabic-400.woff2',
  './fonts/readex-pro-arabic-600.woff2',
  './fonts/readex-pro-latin-400.woff2',
  './fonts/readex-pro-latin-600.woff2',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
        .map((k) => caches.delete(k))
    );
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch {}
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

const CODE_FILE = /\.(?:html|js|css|webmanifest)$/i;

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

function offlineResponse() {
  return new Response('Offline', { status: 503, statusText: 'Offline' });
}

async function handleNavigate(event, req) {
  const cache = await caches.open(CACHE_NAME);
  const indexUrl = scopeUrl('./index.html');
  try {
    const preloaded = event.preloadResponse ? await event.preloadResponse.catch(() => null) : null;
    const res = preloaded || await fetch(req);
    if (res && res.ok) cache.put(indexUrl, res.clone()).catch(() => {});
    return res;
  } catch {
    const cached = await cache.match(indexUrl) || await cache.match(scopeUrl('./'));
    return cached || offlineResponse();
  }
}

async function networkFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch {
    const cached = await cache.match(req, { ignoreSearch: true });
    return cached || offlineResponse();
  }
}

async function staleWhileRevalidate(event, req) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req, { ignoreSearch: true });
  const network = fetch(req).then((res) => {
    if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
    return res;
  });
  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }
  try {
    return await network;
  } catch {
    return offlineResponse();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(handleNavigate(event, req));
    return;
  }

  if (CODE_FILE.test(url.pathname)) {
    event.respondWith(networkFirst(req));
    return;
  }

  event.respondWith(staleWhileRevalidate(event, req));
});
