// Fate's Calling v2.0 root: cleanup service worker.
// v1's offline worker used to live at this URL. This replacement clears the
// old caches and unregisters itself, so the root now serves the v2.0 build
// directly with no stale v1 shell in between. (v1 keeps its own worker
// under /v1/.)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('fates-calling-')).map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((client) => client.navigate(client.url));
  })());
});
