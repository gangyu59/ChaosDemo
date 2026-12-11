const CACHE_NAME = 'visualizations-cache-v7';
const urlsToCache = [
  './',
  './index.html',
  './manifest.json',
  './static/css/style.css',
  './static/css/desktop.css',
  './static/js/julia.js',
  './static/js/mandelbrot.js',
  './static/js/koch.js',
  './static/js/rossler.js',
  './static/js/gameOfLife.js',
  './static/js/demoKit.js',
  './static/js/gridView.js',
  './static/js/langtonAnt.js',
  './static/js/turmite.js',
  './static/js/wireworld.js',
  './static/js/boids.js',
  './static/js/grayScott.js',
  './static/js/doublePendulum.js',
  './static/js/sierpinski.js',
  './static/js/lorenz.js',
  './static/js/henon.js',
  './static/js/logistic.js',
  './static/js/ikeda.js',
  './static/js/cantor.js',
  './static/js/barnsleyFern.js',
  './static/js/turing.js',
  './static/js/main.js',
  './static/js/demoInfo.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        return cache.addAll(urlsToCache);
      })
  );
});

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 网络优先：有网永远拿最新文件，离线才回退到缓存
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then(response => {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)).catch(() => {});
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
