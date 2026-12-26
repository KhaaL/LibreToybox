/* LibreToybox — unified site service worker · GNU GPL v3.0; see LICENSE */
// One root-scoped worker for the whole toybox: the hub plus every game. Each
// game is a single self-contained index.html, so precaching that one file =
// the whole game offline. This precache array is the single source of truth
// for the installable bundle — add a new game's paths here (see CLAUDE.md,
// "Adding a New Game").
//
// VERSION is 'dev' in the repo. The deploy workflow (deploy-pages.yml)
// replaces it with the commit SHA, so every deploy changes this file's bytes.
// The browser then installs the new worker, which downloads every page again
// into a fresh cache and deletes the old one. Without that, a game's offline
// copy would only refresh when a child happened to open that game online.
const VERSION = 'dev';
const CACHE = 'libretoybox-' + VERSION;

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's HTTP cache (GitHub Pages sends
  // max-age=600), so a worker installed right after a deploy can't store the
  // previous deploy's pages.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([
    './', './index.html',
    'sudoku-for-minis/', 'sudoku-for-minis/index.html',
    'exquisite-corpse/', 'exquisite-corpse/index.html',
    'memory/', 'memory/index.html',
    'shape-fit/', 'shape-fit/index.html',
    'emoji-paint/', 'emoji-paint/index.html',
    'odd-one-out/', 'odd-one-out/index.html',
    'grocery-cashier/', 'grocery-cashier/index.html',
    'guess-next-sequence/', 'guess-next-sequence/index.html',
    'through-the-woods/', 'through-the-woods/index.html',
    'number-pyramid/', 'number-pyramid/index.html',
    'calm-corner/', 'calm-corner/index.html',
    'calm-corner/timer/', 'calm-corner/timer/index.html',
    'calm-corner/checkin/', 'calm-corner/checkin/index.html'
  ].map((url) => new Request(url, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Page navigations (launching the hub, opening a game, hopping between them)
// go network-first: a player who's online always lands on the latest deploy
// the instant they launch, not one visit later. Offline (or a network
// failure) falls back to the cached page, so nothing is lost.
//
// Everything else (manifest, icons) stays stale-while-revalidate: answer
// from cache instantly, refresh the cache in the background for next time —
// these change rarely, so instant-from-cache is the right tradeoff there.
// Each deploy gets its own CACHE name (see VERSION above), so no manual bump
// is ever needed.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;

  if (e.request.mode === 'navigate') {
    e.respondWith(
      caches.open(CACHE).then((cache) =>
        fetch(e.request)
          .then((resp) => {
            if (resp && resp.ok) cache.put(e.request, resp.clone());
            return resp;
          })
          .catch(() => cache.match(e.request).then((cached) => cached || cache.match('./')))
      )
    );
    return;
  }

  e.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(e.request).then((cached) => {
        const network = fetch(e.request)
          .then((resp) => {
            if (resp && resp.ok) cache.put(e.request, resp.clone());
            return resp;
          })
          .catch(() => cached || cache.match('./'));
        if (cached) e.waitUntil(network);
        return cached || network;
      })
    )
  );
});
