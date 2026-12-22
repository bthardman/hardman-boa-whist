// Service worker: keeps a copy of the whole app on the device, so it opens with no signal.
// The build fills in FILES with every file and a fingerprint of what's in it (see pwa/plugin.mjs), so
// an update only downloads what changed. The page always gets files from one and the same version.
const FILES = __FILES__;
const CACHE = 'boa-whist-app';
/** Profile photos, as they're seen, so they also show with no signal. */
const PHOTOS = 'boa-whist-photos';
const MAX_PHOTOS = 80;

const keyFor = ([url, print]) => `${url}?saved=${print}`;
const saved = new Map(FILES.map((file) => [file[0], keyFor(file)]));

self.addEventListener('install', (event) => event.waitUntil(saveFiles()));

/** Downloads what we don't have yet, a few at a time. If the signal goes, the next try carries on from here. */
async function saveFiles() {
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map(({ url }) => url.slice(self.location.origin.length)));
  const missing = FILES.filter((file) => !have.has(keyFor(file)));
  const next = async () => {
    for (let file = missing.shift(); file; file = missing.shift()) {
      const res = await fetch(file[0], { cache: 'no-cache' });
      if (!res.ok || res.redirected) throw new Error(`Could not save ${file[0]} (${res.status})`);
      await cache.put(keyFor(file), res);
    }
  };
  await Promise.all(Array.from({ length: 6 }, next));
}

// Now this version is in charge, the previous one's files can go.
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const wanted = new Set(saved.values());
      const old = (await cache.keys()).filter(({ url }) => !wanted.has(url.slice(self.location.origin.length)));
      await Promise.all(old.map((request) => cache.delete(request)));
      await self.clients.claim();
    })()
  )
);

self.addEventListener('message', (event) => {
  if (event.data === 'use this version') self.skipWaiting();
});

// Only the app's own files come from the copy. Stats, the game server and anything else go to the internet.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/pictures/')) {
    event.respondWith(photo(url.pathname));
    return;
  }
  const key = saved.get(url.pathname === '/index.html' ? '/' : url.pathname);
  if (!key) return;
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(key))
      .then((copy) => copy ?? fetch(request))
  );
});

/** A photo never changes (a new one has a new address), so the first copy is good for ever. */
async function photo(path) {
  const cache = await caches.open(PHOTOS);
  const copy = await cache.match(path);
  if (copy) return copy;
  const res = await fetch(path);
  if (res.ok) {
    await cache.put(path, res.clone());
    const all = await cache.keys();
    await Promise.all(all.slice(0, Math.max(0, all.length - MAX_PHOTOS)).map((old) => cache.delete(old)));
  }
  return res;
}
