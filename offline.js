// Every page loads this. It puts the games on the device, in one of two ways:
//   - all of them, kept by sw.js, once Pocket Games has been installed
//   - one of them, kept by its own sw.js, when that game is opened without the rest
// Where all of them are kept no game is kept a second time.

// Not while developing: a page out of the cache would hide the edit just made. To try it locally, serve
// the games and open http://games.localhost:<port>/ instead.
const developing = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

const ROOT = new URL('./', import.meta.url).href;
const HERE = new URL('./', location.href).href;
const launcher = HERE === ROOT;
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

function handOver(worker) {
  const ready = () => worker.state === 'installed' && worker.postMessage('take over');
  worker.addEventListener('statechange', ready);
  ready();
}

async function keep(folder) {
  const registration = await navigator.serviceWorker.register(`${folder}sw.js`, { updateViaCache: 'none' });
  registration.addEventListener('updatefound', () => handOver(registration.installing));
  for (const worker of [registration.waiting, registration.installing]) if (worker) handOver(worker);
}

async function kept(folder) {
  const registration = await navigator.serviceWorker.getRegistration(folder);
  return registration?.scope === folder;
}

/** Everything is on the device, so what single games kept for themselves can go. */
async function dropSingles() {
  await navigator.serviceWorker.ready;
  for (const registration of await navigator.serviceWorker.getRegistrations()) {
    const { scope } = registration;
    if (!scope.startsWith(ROOT) || scope === ROOT) continue;
    await registration.unregister();
    await caches.delete(`pocket-games/${scope.slice(ROOT.length, -1)}`);
  }
}

async function keepAll() {
  await keep(ROOT);
  await dropSingles();
}

async function start() {
  if (!launcher) await keep(!(await kept(HERE)) && (await kept(ROOT)) ? ROOT : HERE);
  // Someone only looking in, perhaps on the way to one game, is not made to download them all.
  else if (installed || (await kept(ROOT))) await keepAll();
}

if ('serviceWorker' in navigator && !developing) {
  const attempt = (task) => () => task().catch((error) => console.warn('Not available offline:', error));
  // After the page has loaded, so that a new version never takes over halfway through one.
  if (document.readyState === 'complete') attempt(start)();
  else addEventListener('load', attempt(start), { once: true });
  if (launcher) addEventListener('appinstalled', attempt(keepAll));
}

// A game installed by itself has no launcher to go back to. One opened from the installed launcher does, and
// runs in the same window, which is as far as sessionStorage reaches.
if (installed) {
  const KEY = 'pocket-games.launcher';
  let launched = launcher;
  try {
    if (launcher) sessionStorage.setItem(KEY, 'yes');
    else launched = sessionStorage.getItem(KEY) !== null;
  } catch {
    launched = true; // no telling, so leave the way back
  }
  // Still there, unseen, so that the rest of the bar stays in its place.
  if (!launched) document.querySelector('a[href="../"]').style.visibility = 'hidden';
}
