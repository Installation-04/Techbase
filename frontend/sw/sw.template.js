/* TechIBase service worker — keeps the application's own files so it opens without a network.
 *
 * It never touches /api: data goes through the app (lib/offline), per user, and is wiped at sign-out.
 * Generated at build time by vite.config.js (the version and the file list below are filled in there).
 *   - navigation  → network first, the cached shell (index.html) when the network fails
 *   - /assets/*   → cache first (file names carry a hash, so a name never changes content)
 *   - the rest    → stale-while-revalidate
 * The two latest versions' caches are kept, so a page still open on the previous version can load its chunks. */
const VERSION = '__VERSION__';
const PRECACHE = __PRECACHE__;
const CACHE = `techibase-shell-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One file missing must not block the whole install: cache what is reachable, the rest comes at runtime.
    await Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = (await caches.keys()).filter((n) => n.startsWith('techibase-shell-') && n !== CACHE);
    // Keep the most recent other cache (the previous version), delete the older ones.
    const stale = names.sort().slice(0, -1);
    await Promise.all(stale.map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

const isAsset = (url) => url.pathname.startsWith('/assets/');

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        if (fresh.ok) (await caches.open(CACHE)).put('/index.html', fresh.clone());
        return fresh;
      } catch {
        return (await caches.match('/index.html')) || Response.error();
      }
    })());
    return;
  }

  if (isAsset(url)) {
    event.respondWith((async () => {
      const hit = await caches.match(request);
      if (hit) return hit;
      const fresh = await fetch(request);
      if (fresh.ok) (await caches.open(CACHE)).put(request, fresh.clone());
      return fresh;
    })());
    return;
  }

  event.respondWith((async () => {
    const hit = await caches.match(request);
    const refresh = fetch(request).then(async (fresh) => {
      if (fresh.ok) (await caches.open(CACHE)).put(request, fresh.clone());
      return fresh;
    }).catch(() => null);
    return hit || (await refresh) || Response.error();
  })());
});
