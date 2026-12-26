/* Service worker : garde l'application disponible hors ligne.
   Le scan (Open Food Facts, ZXing) reste en ligne uniquement.
   Change VERSION à chaque mise à jour des fichiers pour forcer le rafraîchissement. */
const VERSION = 'chol-v12';
const FILES = [
  './', './index.html', './css/style.css', './manifest.webmanifest', './icon.svg',
  './js/app.js', './js/config.js', './js/foods.js', './js/engine.js',
  './js/habits.js', './js/storage.js', './js/scanner.js', './js/report.js', './js/synthesis.js',
  './vendor/fonts/lexend-latin.woff2', './vendor/zxing/zxing.min.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // réseau direct
  // Réseau d'abord (pour avoir les mises à jour), cache si hors ligne.
  e.respondWith(
    fetch(e.request)
      .then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request))
  );
});
