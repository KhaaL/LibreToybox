/* LibreToybox — unified site service worker · GNU GPL v3.0; see LICENSE */
// One root-scoped worker for the whole toybox. Whichever page a player
// installs from, this worker downloads the hub and every game, so the
// whole site works offline.
//
// VERSION is 'dev' in the repo. The deploy workflow (deploy-pages.yml)
// replaces it with the commit SHA, so every deploy changes this file's bytes.
// The browser then installs the new worker, which downloads every page again
// into a fresh cache and deletes the old one.
const VERSION = 'dev';
const CACHE = 'libretoybox-' + VERSION;

// Every page, as its directory URL (each is one self-contained index.html).
// scripts/check-design.js fails CI when a page is missing here.
const PAGES = [
  './',
  'sudoku-for-minis/',
  'exquisite-corpse/',
  'memory/',
  'shape-fit/',
  'emoji-paint/',
  'odd-one-out/',
  'grocery-cashier/',
  'guess-next-sequence/',
  'through-the-woods/',
  'number-pyramid/',
  'pair-up/'
];
// Every game has its picture next to its page.
const PICTURES = PAGES.slice(1).map((p) => p + 'icon.svg');
const FILES = [...PAGES, ...PICTURES, 'manifest.webmanifest', 'icon.svg', 'icon-512.png', 'icon-ios.png'];

const RETRY_MS = [1000, 4000];     // waits between tries for one file
const DOWNLOAD_LIMIT_MS = 60000;   // gives up on one stuck download
const NAV_PATIENCE_MS = 4000;      // slow network: show the saved page after this long

// One cache entry per page: 'memory/', 'memory/index.html' and
// 'memory/?x=1' are the same file.
const keyFor = (url) => {
  const u = new URL(url, self.registration.scope);
  return u.origin + u.pathname.replace(/\/index\.html$/, '/');
};

// ---- Install: all files or nothing ----

async function download(cache, file) {
  const key = keyFor(file);
  // A download that broke off is picked up where it stopped: the cache name
  // holds the commit, so a file already in it belongs to this version. 'dev'
  // names no commit, so it always downloads.
  if (VERSION !== 'dev' && await cache.match(key)) return;
  for (let i = 0; ; i++) {
    const abort = new AbortController();   // AbortSignal.timeout() is missing on older iPads
    const limit = setTimeout(() => abort.abort(), DOWNLOAD_LIMIT_MS);
    try {
      // The ?v= and cache: 'reload' get past copies of the previous deploy in
      // a CDN or in the browser's HTTP cache (GitHub Pages sends max-age=600).
      const resp = await fetch(`${key}?v=${VERSION}`, { cache: 'reload', signal: abort.signal });
      // A redirect means something other than the file, like a login page.
      if (!resp.ok || resp.redirected) throw new Error(`${resp.status} for ${key}`);
      // Rebuilt, so the stored copy doesn't carry the ?v= address.
      const body = await resp.blob();
      await cache.put(key, new Response(body, { headers: { 'Content-Type': resp.headers.get('Content-Type') || body.type } }));
      return;
    } catch (err) {
      if (i >= RETRY_MS.length) throw err;
      await new Promise((done) => setTimeout(done, RETRY_MS[i]));
    } finally {
      clearTimeout(limit);
    }
  }
}

self.addEventListener('install', (e) => {
  // If any file fails, the install fails: the previous worker and its full
  // set of pages stay in charge, and the next update check tries again.
  // allSettled lets the other files finish first, so that try has less to do.
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const results = await Promise.allSettled(FILES.map((f) => download(cache, f)));
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) throw failed.reason;
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ---- Fetch ----

// Pages go network-first, so an online player gets the latest deploy on
// every launch. The saved copy answers when the network fails, when the
// server has an error, or when there is no answer within NAV_PATIENCE_MS.
async function page(e) {
  const cache = await caches.open(CACHE);
  const key = keyFor(e.request.url);
  const saved = await cache.match(key);

  // 'no-cache' asks the server whether the page changed. Without it the
  // browser's HTTP cache could answer with the previous deploy for 10
  // minutes, and that old page would overwrite the new saved copy.
  // redirect: 'manual' hands a redirect to the browser, as navigations need.
  const network = fetch(e.request.url, { cache: 'no-cache', redirect: 'manual' }).then(async (resp) => {
    if (resp.ok && !resp.redirected) await cache.put(key, resp.clone());
    return resp;
  });
  e.waitUntil(network.catch(() => {}));   // a late answer still refreshes the copy

  if (!saved) return network.catch(async () => (await cache.match(keyFor('./'))) || Response.error());
  const usable = network.then((resp) => (resp.status >= 400 ? saved : resp), () => saved);
  const patience = new Promise((done) => setTimeout(() => done(saved), NAV_PATIENCE_MS));
  return Promise.race([usable, patience]);
}

// Everything else (the manifest and the icons) answers from the cache at once and
// refreshes it in the background.
async function asset(e) {
  const cache = await caches.open(CACHE);
  const key = keyFor(e.request.url);
  const saved = await cache.match(key);
  const network = fetch(e.request).then(async (resp) => {
    if (resp.ok && !resp.redirected) await cache.put(key, resp.clone());
    return resp;
  });
  if (!saved) return network;
  e.waitUntil(network.catch(() => {}));
  return saved;
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(e.request.mode === 'navigate' ? page(e) : asset(e));
});
