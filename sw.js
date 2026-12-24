/* Offline copy of the site. Network first, except map images, whose URLs change with their content. */
const SITE = 'phasoverlay-site-v1';
const MAPS = 'phasoverlay-maps-v1';
const HOME = new URL('./', self.location).href;

const CLIPS = ['1', '2', '3', '4', '5', 'alert', 'curseddisabled', 'cursedenabled', 'demoncooldown', 'demonsmudge',
  'footstep', 'huntending', 'moondisabled', 'moonenabled', 'spiritsmudge', 'standardcooldown', 'standardsmudge'];
const POSSESSIONS = ['haunted-mirror', 'monkey-paw', 'music-box', 'ouija-board', 'summoning-circle', 'tarot-cards', 'voodoo-doll'];
const FILES = [
  './', 'manifest.webmanifest', 'assets/icon-192.png', 'assets/maps/maps.json', 'assets/maps/manifest.json',
  ...CLIPS.map(name => 'assets/audio/' + name + '.mp3'),
  ...POSSESSIONS.flatMap(name => ['assets/cursed/' + name + '.png', 'assets/cursed/solid/' + name + '.png']),
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(SITE).then(cache => Promise.allSettled(FILES.map(file => cache.add(file)))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('phasoverlay-') && name !== SITE && name !== MAPS) await caches.delete(name);
    }
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // Cached without the query string, which can hold a room code.
    if (url.pathname === '/' || url.pathname === '/index.html') event.respondWith(siteFirst(event, HOME));
  } else if (url.pathname.startsWith('/assets/maps/') && url.searchParams.has('v')) {
    event.respondWith(mapImage(event));
  } else if (!url.pathname.startsWith('/assets/screenshots/')) {
    event.respondWith(siteFirst(event, request));
  }
});

async function siteFirst(event, key) {
  const cache = await caches.open(SITE);
  try {
    const response = await event.preloadResponse || await fetch(event.request);
    if (response.status === 200 && !response.redirected) event.waitUntil(cache.put(key, response.clone()));
    return response;
  } catch (error) {
    const kept = await cache.match(key);
    if (kept) return kept;
    throw error;
  }
}

async function mapImage(event) {
  const cache = await caches.open(MAPS);
  const kept = await cache.match(event.request.url);
  if (kept) return kept;
  const response = await fetch(event.request);
  if (response.status === 200) {
    const copy = response.clone();
    event.waitUntil((async () => {
      await cache.delete(event.request.url, { ignoreSearch: true });
      await cache.put(event.request.url, copy);
    })());
  }
  return response;
}
