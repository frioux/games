// What every service worker here does. sw.js keeps all the games on the device and <game>/sw.js keeps just
// that one; each says which files are its own (FILES), where to keep them (CACHE) and where they are named
// from (HOME), then loads this.
//
// Pages are served from the cache and never wait on the network. FILES gives each file's hash, so changing
// any of them changes that script, which is how a browser learns there is something new to fetch. It then
// downloads only the files that differ. After changing any file a game ships, run `npm run offline`.

// The folder every file is named from. A game's own worker sits one below it.
const ROOT = new URL(HOME, self.location).href;
// The hash is in the address too, so that no cache along the way can answer with an older copy.
const address = (file) => `${ROOT}${file}?${encodeURIComponent(FILES[file])}`;

async function download(cache, file) {
  const got = await fetch(address(file), { integrity: `sha256-${FILES[file]}` });
  if (!got.ok) throw new Error(`${file}: ${got.status}`);
  // A fresh Response, because the one fetched would pass its hashed address on to the page.
  const headers = { 'content-type': got.headers.get('content-type') };
  await cache.put(address(file), new Response(await got.blob(), { headers }));
}

async function install() {
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map((request) => request.url));
  // If any fail, the browser tries again later and those that arrived are not fetched twice.
  await Promise.all(Object.keys(FILES).filter((file) => !have.has(address(file))).map((file) => download(cache, file)));
}

async function tidy() {
  const cache = await caches.open(CACHE);
  const wanted = new Set(Object.keys(FILES).map(address));
  const old = (await cache.keys()).filter((request) => !wanted.has(request.url));
  // A newer worker may be filling the cache already. It does its own tidying.
  if (self.registration.installing) return;
  await Promise.all(old.map((request) => cache.delete(request)));
}

async function answer(request, file) {
  const cache = await caches.open(CACHE);
  return (await cache.match(address(file))) ?? fetch(request);
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(tidy()));
// offline.js sends this once a page has everything it needs, so no page gets half of each version.
self.addEventListener('message', (event) => {
  if (event.data === 'take over') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const page = url.origin + url.pathname;
  if (request.method !== 'GET' || !page.startsWith(ROOT)) return;
  const file = page.slice(ROOT.length).replace(/(^|\/)$/, '$1index.html');
  if (Object.hasOwn(FILES, file)) event.respondWith(answer(request, file));
  else if (Object.hasOwn(FILES, `${file}/index.html`)) event.respondWith(Response.redirect(`${page}/${url.search}`));
});
