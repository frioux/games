// Every page loads this. It installs sw.js, which keeps all the games on the device.

// Not while developing: a page out of the cache would hide the edit just made. To try it locally, serve
// the games and open http://games.localhost:<port>/ instead.
const developing = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

function handOver(worker) {
  const ready = () => worker.state === 'installed' && worker.postMessage('take over');
  worker.addEventListener('statechange', ready);
  ready();
}

async function install() {
  const registration = await navigator.serviceWorker.register(new URL('sw.js', import.meta.url), { updateViaCache: 'none' });
  registration.addEventListener('updatefound', () => handOver(registration.installing));
  for (const worker of [registration.waiting, registration.installing]) if (worker) handOver(worker);
}

if ('serviceWorker' in navigator && !developing) {
  // After the page has loaded, so that a new version never takes over halfway through one.
  const start = () => install().catch((error) => console.warn('Not available offline:', error));
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}
