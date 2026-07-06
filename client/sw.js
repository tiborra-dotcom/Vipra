/* Service worker : cache-first pour le shell applicatif, réseau seul pour /api/ */
const CACHE = 'vipra-v1';
const ASSETS = [
  './', 'index.html', 'css/style.css',
  'js/config.js', 'js/storage.js', 'js/audio.js', 'js/api.js',
  'js/input.js', 'js/game.js', 'js/main.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.pathname.includes('/api/')) return; // jamais de cache pour l'API
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
