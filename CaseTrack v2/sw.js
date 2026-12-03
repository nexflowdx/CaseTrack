'use strict';
const root = new URL('./', self.location.href);
const prefix = 'casetrack-v2-static:' + root.pathname + ':';
const cacheName = prefix + '1';
const assets = ['index.html', 'style.css', 'core.js', 'app.js']
  .map(file => new URL(file, root).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== root.origin) return;
  if (event.request.mode === 'navigate' &&
      (url.pathname === root.pathname || url.pathname === new URL(assets[0]).pathname)) {
    // No form input is in the URL. Cache holds only predefined static assets.
    event.respondWith(fetch(event.request).catch(async () => (await caches.open(cacheName)).match(assets[0])));
  } else if (assets.includes(url.href)) {
    event.respondWith((async () => (await (await caches.open(cacheName)).match(url.href)) || fetch(event.request))());
  }
});
