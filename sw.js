const CACHE='fates-calling-v11';
const ASSETS=['./','./index.html','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png','./game-modes.css?v=11','./game-modes.js?v=11','./home-screen.js?v=11','./three-reveal.js?v=11','./slots3d.js?v=11','./vendor/three.module.min.js','./vendor/three.core.min.js','./fonts/ultra-latin-400-normal.woff2','./fonts/zilla-slab-latin-600-normal.woff2','./fonts/zilla-slab-latin-700-normal.woff2','./screenshots/fates-die.png','./screenshots/fates-roulette.png','./screenshots/fates-slots.png','./screenshots/fates-deck.png','./screenshots/thumb-die.svg','./screenshots/thumb-roulette.svg','./screenshots/thumb-slots.jpg','./screenshots/thumb-cards.svg'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('fates-calling-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
  event.respondWith(fetch(event.request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
    return response;
  }).catch(()=>caches.match(event.request).then(cached=>cached||(event.request.mode==='navigate'?caches.match('./index.html'):undefined))));
});
