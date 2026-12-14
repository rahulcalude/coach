// Coach service worker: keeps the app working offline. Bump VERSION on each release.
const VERSION = 'coach-v3';
const SHELL = ['./', 'index.html', 'app.js', 'schedule.js', 'nutrition.js', 'foods.json', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.url.endsWith('.ics')) return; // calendar file always comes fresh from the network
  // network first so updates show up, cache as offline fallback
  e.respondWith(fetch(req).then(res => {
    const copy = res.clone();
    if (res.ok && new URL(req.url).origin === location.origin) caches.open(VERSION).then(c => c.put(req, copy));
    return res;
  }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
});
