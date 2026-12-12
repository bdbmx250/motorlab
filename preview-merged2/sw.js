/* MotorLab offline cache. Served alongside renderer/index.html. */
const CACHE_NAME = 'motorlab-shell-v34-spatial-ui';
const SHELL = [
  './index.html',
  './styles.css',
  './theme-light.css',
  './app.js',
  './home.js',
  './home.css',
  './vendor/driver/driver.css',
  './guide.css',
  './core/guide-pet.css',
  './assets/home/transformer-800.webp',
  './assets/home/dc-800.webp',
  './assets/home/induction-800.webp',
  './assets/home/synchronous-800.webp',
  './manifest.webmanifest',
  './assets/icon-512.png',
  './assets/icon-192.png',
  './core/utils.js',
  './core/theme.js',
  './core/performance.js',
  './core/materials.js',
  './core/mmf3phase.js',
  './core/dc-magnetostatics.js',
  './core/field-mmf-viz.js',
  './core/field-panel.js',
  './core/stage.js',
  './core/charts.js',
  './core/experiments.js',
  './core/course-experiments.js',
  './core/formula.js',
  './core/info.js',
  './core/lab.js',
  './core/workbench.js',
  './core/design-report.js',
  './vendor/driver/driver.js.iife.js',
  './core/guide-steps.js',
  './core/ui-calm.js',
  './core/guide-pet.js',
  './core/guide.js',
  './core/ui-shell.js',
  './machines/transformer.js',
  './machines/dc.js',
  './machines/induction.js',
  './machines/synchronous.js',
  './vendor/three.min.js',
  './vendor/OrbitControls.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.location.origin)) return;
  /* Network-first so local edits and updates appear immediately; falls back to cache offline. */
  event.respondWith(
    fetch(event.request).then((response) => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
      }
      return response;
    }).catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
