const CACHE_PREFIX = 'folio-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v5`;
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/billing-config.js',
  './js/db.js',
  './js/fs-bridge.js',
  './js/icons.js',
  './js/preview.js',
  './js/pro.js',
  './js/utils.js',
  './js/vendor/pdf.min.js',
  './js/vendor/pdf.worker.min.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// Code & HTML are fetched network-first so updates show up immediately;
// icons and other static files are served cache-first with a background refresh.
const CODE_FILE = /\.(?:html|js|css|webmanifest)$/i;

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

async function networkFirst(req, fallbackPath) {
  const cache = await caches.open(CACHE_NAME);
  const fallbackUrl = fallbackPath ? scopeUrl(fallbackPath) : null;
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const key = fallbackUrl || req;
      cache.put(key, res.clone()).catch(() => {});
    }
    return res;
  } catch {
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    if (fallbackUrl) {
      const shell = await cache.match(fallbackUrl);
      if (shell) return shell;
    }
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req);
  const network = fetch(req)
    .then((res) => {
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    });
  if (cached) {
    network.catch(() => {});
    return cached;
  }
  try {
    return await network;
  } catch {
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req, './index.html'));
    return;
  }

  if (CODE_FILE.test(url.pathname)) {
    event.respondWith(networkFirst(req));
    return;
  }

  event.respondWith(cacheFirst(req));
});
