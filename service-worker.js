// service-worker.js — basic offline cache for GitHub Pages / static hosting
const CACHE = 'goku-chibi-v17';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './css/wall-defense.css',
  './js/audio.js',
  './js/assets.js',
  './js/entities.js',
  './js/game.js',
  './js/wall-defense/config.js',
  './js/wall-defense/audio.js',
  './js/wall-defense/assets.js',
  './js/wall-defense/physics.js',
  './js/wall-defense/renderer.js',
  './js/wall-defense/game.js',
  './js/wall-defense/ui.js',
  './manifest.json',
  './assets/img/character-sheet.png',
  './assets/img/goku-base.png',
  './assets/img/goku-ssj.png',
  './assets/img/saibaman.png',
  './assets/img/rr-robot.png',
  './assets/img/boss-frieza.png',
  './assets/img/boss-cell.png',
  './assets/img/boss-buu.png',
  './assets/img/icon-192.png',
  './assets/img/icon-512.png',
  './assets/img/cell-jr.png',
  './assets/img/android-19.png',
  './assets/img/pterodactyl.png',
  './assets/img/oozaru.png',
  './assets/img/puar.png',
  './assets/img/capsule.png',
  './assets/img/krillin.png',
  './assets/img/vegeta.png',
  './assets/img/piccolo.png',
  './assets/img/trunks.png',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request))
      .then(res => {
        // cache successful same-origin responses at runtime (e.g. newly added sprites)
        if (res && res.ok && new URL(e.request.url).origin === location.origin) {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return res;
      }).catch(() => caches.match('./index.html'))
  );
});
