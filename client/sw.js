// Service worker Vipra : cache le shell applicatif, jamais l'API.
const CACHE = 'vipra-v2';
const SHELL = [
  '.',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/config.js',
  'js/storage.js',
  'js/audio.js',
  'js/api.js',
  'js/input.js',
  'js/game.js',
  'js/main.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // L'API n'est JAMAIS mise en cache (leaderboard toujours frais).
  if (url.pathname.startsWith('/api/')) return;
  if (e.request.method !== 'GET') return;

  // Shell : cache d'abord, réseau en secours (mise à jour en arrière-plan).
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const fresh = fetch(e.request)
        .then((res) => {
          if (res.ok && url.origin === location.origin) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fresh;
    })
  );
});
