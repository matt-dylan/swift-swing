/* Swift Swing — service worker (offline-first app shell)
 *
 * Strategy: network-first. Fresh code always wins when you're online;
 * the cache is only an offline fallback, and every successful response
 * is written through to it. Bumping CACHE on any app-code deploy purges
 * the old cache on activate.
 */
const CACHE = 'kb-cache-v34';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './js/data.js',
  './js/app.js',
  './manifest.webmanifest',
  './privacy.html',
  './terms.html',
  './support.html',
  './legal.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kb-cache-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;
  e.respondWith(
    // no-cache: revalidate with the server every time (cheap 304s) so a deploy is
    // picked up on the next load instead of lingering in the HTTP cache
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then((hit) => hit || offlineResponse(req))
      )
  );
});

function offlineResponse(req) {
  if (req.mode !== 'navigate') return new Response('Offline', { status: 503, statusText: 'Offline' });
  return new Response(
    '<!doctype html><html><head><meta charset="utf-8"><title>Offline</title></head>' +
      '<body style="font-family:system-ui;text-align:center;padding:3em 1em;background:#1a1b23;color:#eee">' +
      '<h1>You&#39;re offline</h1><p>No connection available and no cached copy of this page yet.</p></body></html>',
    { status: 503, statusText: 'Offline', headers: { 'Content-Type': 'text/html' } }
  );
}
