// SVG Viewer service worker: works offline and receives files shared from other apps.
const VERSION = 'svg-viewer-v2';
const SHARE_CACHE = 'svg-viewer-shared';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION && k !== SHARE_CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/svg-viewer/share')) {
    e.respondWith(receiveShare(e.request));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Network first so updates arrive, cache when offline.
  e.respondWith((async () => {
    try {
      const res = await fetch(e.request);
      if (res.ok) (await caches.open(VERSION)).put(e.request, res.clone());
      return res;
    } catch (err) {
      const hit = await caches.match(e.request, { ignoreSearch: true });
      return hit || caches.match('./index.html');
    }
  })());
});

async function receiveShare(request) {
  try {
    const data = await request.formData();
    const files = data.getAll('file').filter((f) => f && typeof f !== 'string');
    const cache = await caches.open(SHARE_CACHE);
    const old = await cache.keys();
    for (const k of old) await cache.delete(k);
    let i = 0;
    for (const f of files) {
      await cache.put('./shared/' + i, new Response(f, {
        headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(f.name || ('shared-' + i + '.svg')) }
      }));
      i++;
    }
    return Response.redirect('./?shared=' + i + '&t=' + Date.now(), 303);
  } catch (err) {
    return Response.redirect('./?shared=0&error=1', 303);
  }
}
