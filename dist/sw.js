// Lightweight network-first service worker enabling native PWA "Install App" on Android & clean updates.
const CACHE_NAME = 'wortbild-shell-v20';
const SHELL_URLS = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './content/de-dict.json?v=18', './content/de-dict-ext.json?v=18', './content/de-dict-ext2.json?v=18', './content/tsumego-bank.json?v=18', './content/tsumego-dan-bank.json?v=18'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL_URLS).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.status === 200 && (req.mode === 'navigate' || /\.(html|css|js|png|svg|webmanifest)$/i.test(url.pathname) || /(?:de-dict(?:-ext2?)?|tsumego(?:-dan)?-bank)\.json$/i.test(url.pathname))) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
