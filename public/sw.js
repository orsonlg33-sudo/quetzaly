/**
 * Quetzaly Service Worker
 *
 * Each build stamps its own ID and file list in here (see vite.config.ts), so
 * every deploy is seen as a new version. A new version downloads completely in
 * the background, then waits until the user taps Reload or closes the app.
 * The page and its files always come from the same build, online or offline.
 */

const BUILD_ID = '__BUILD_ID__';
const CACHE_NAME = `quetzaly-cache-${BUILD_ID}`;
const BUILD_FILES = [/* __BUILD_FILES__ */];

const PRECACHE_URLS = [
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-32.png',
  ...BUILD_FILES,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('quetzaly-cache-') && name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  // Exchange-rate services and anything else off-site go straight to the network
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) {
    return;
  }

  // The scanner test page is separate from the app and is never served from its cache
  if (new URL(request.url).pathname.startsWith('/scan-test')) return;

  const key = request.mode === 'navigate' ? '/index.html' : request;
  event.respondWith(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.match(key))
      .then((cached) => cached || fetch(request))
  );
});
