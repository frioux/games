// The service worker: keeps every game on the device, so all of them open and play without a connection.
//
// Pages are served from the cache and never wait on the network. FILES gives each file's hash, so changing
// any of them changes this script, which is how a browser learns there is something new to fetch. It then
// downloads only the files that differ. After changing any file a game ships, run `npm run offline`.

const CACHE = 'pocket-games';

/* FILES: written by sw.build.js */
const FILES = {
  'causeway/art.js': 'DLSGK+daaWxW0mat6STmSz0CiXDU1BlMuOe2Ff2Kp50=',
  'causeway/audio.js': 'BS8F9+44R+pwBIXVHhrOgIy5zEmckbX0YgvWMxU4U/g=',
  'causeway/content.js': 'vGJVPKvJcg75kh/NOKGszgLOC0aVgvkhbRDRC0qbX4U=',
  'causeway/engine.js': 'm/AGDRhrzG5ZTgy9W3w6/9GMgToyL1cXD7J99IT8k3w=',
  'causeway/glow.js': 'A1Hsu6jWvoPQU4i5yssDzcBx13GnaIxvaKDEoOoXp34=',
  'causeway/icon-180.png': '4/dewlfdEtc+Zq7RmhqwgTMN0dt8opd2dVld8YPDBC4=',
  'causeway/icon.svg': 'ZrwxH3C9eNSI0bWLKh/R4vZSMFmfRaks4dETn54EXiA=',
  'causeway/index.html': '7bWzOXTK3/xEzyconelSYaV1tXZ20Na+0517ege4skI=',
  'causeway/manifest.webmanifest': '8GT4gynhsXWle45jfDXxWIa7d/uB0RiQy4HFngrJ1gQ=',
  'causeway/pilot.js': 'r0Jr6MeMhYXz6ZW8xTwvNBQvEcM8XbUNgoa0HSufslI=',
  'causeway/pixels/atlas.json': 'gZv/Ry8dLWff8FZRIWp3F0fFmkBGVsnthe9bfFQnfx0=',
  'causeway/pixels/atlas.png': '4psixj3S6ZJ7cJFE0mHNpIOmA9j77eQqfu3AsfE0szk=',
  'causeway/pixels/causeway-bold.woff': 'RWpS+NSaXRbYtZ98rS+bVljOONDL2skOFQG8HQYIBTQ=',
  'causeway/pixels/causeway-regular.woff': 'anEVniuDbj+WurCFW1anWzJUG3SUuddVyJuyhc7V8+4=',
  'causeway/pixels/normals.png': 'F+dzY7brYYZMcdO/L1byI6GNc32hlKsHt5n7gp2tFQU=',
  'causeway/storage.js': 'cwr+usshVV1J41OUhQ3QAi1U7z9NMd6mmCRSzMN2Tbs=',
  'causeway/style.css': 'VtK9UvdQwJCgHBNti3noQlESFgH6Fsez56chKK54iJY=',
  'causeway/ui.js': 'FJyCxwcdsLKvJwssP/EuP0EqV+IJpflYX4eWum4IriM=',
  'causeway/view.js': '0DAuxssGI8jn8EvdrXyUCXp0s+n26kHFDTVanZ+H9mc=',
  'emberdeep/art.js': 'PoAkM/7YF4f5xoGxFZZsQ5RtBUTLC52vKUNQamxFs0s=',
  'emberdeep/audio.js': '7ddam8GzGR58giehwX6Odas4FiqLCj6kY8Yp+nUizyY=',
  'emberdeep/content.js': 'J4xjYRdeflAY+wYRIJX41ofWaFtW3ytJtPdah16P4wM=',
  'emberdeep/den.js': 'Tdwl4N9a5EA4RZfle3mll7qX5yi9aqmjWlkjq0XNJMg=',
  'emberdeep/dom.js': 'r92ZStip5HjdYt3NaSPECjf6d3xUtDnuKC/9ts9NeH8=',
  'emberdeep/engine.js': '1hd+96kAaTCe7c7L217qM+SJPiTencP/GEfwTfn9TDU=',
  'emberdeep/foes.js': '7CzPNW/t1n6fCEQFvoNnUVqKEipGt4CRiaOisAyGFUU=',
  'emberdeep/fx.js': '5jZ0PXV6+dlMvLl0zulupEKpvPFy+XudnhikO9kSpYA=',
  'emberdeep/gen.js': 'g99pDtJHFVpscndnrJrrcNGChx691598K2yEHMnB1Gc=',
  'emberdeep/icon-180.png': 'T311+5A4ih1wHbNJPAErZ6+ablFeeEaCNCZpIDfvL0o=',
  'emberdeep/icon.svg': 'RnZs0ANhESsPeAuMlfgvzMNELkqGILij5q6D+6U1v6k=',
  'emberdeep/icons.js': 'JPMUcYcNDixQzZ2V7b29fBy3JaT4iPLeqDNwqrg/AOU=',
  'emberdeep/index.html': '3a+7yJs48grwml5V2dZxn+QlhubG6iEO5Uu9zQ+YgJw=',
  'emberdeep/index.js': 'i5rg97tMGMVhP5riCwjfaelbkrcgpOmVoMks3Loich0=',
  'emberdeep/levels.js': 'KFYfJQttJ/SJbnJDJSPJFSgqZ/IrsFZ0Ns3qUz/ygwQ=',
  'emberdeep/manifest.webmanifest': '8DA4S4rBbfkYE9F0hBU2S7+oh1tFV81pOXtcgK8YWJk=',
  'emberdeep/paint.js': 'hFNRdjW4tM5PWxmjnv5BUHUa3ftWKcjJoCBdrvGpZfg=',
  'emberdeep/pilot.js': 'qPiF+f1W21kcqEqE1M9ul45RoetixTeuxdZD2qP+MjM=',
  'emberdeep/progress.js': 'aiO2McCmrvmCDYY+ALu0CJAnksFpJXG/tFiWBwH6HiA=',
  'emberdeep/run.js': 'fHKbSB6lATsgf+xXYyFn1SjW2/v9IjtOc9Mi7VgriIo=',
  'emberdeep/scene.js': 'pocIlmACZVc7De5tNH6PuB9uuC5YN3WObOaIZfCsatU=',
  'emberdeep/storage.js': '5tymS3JNucN/FaDTEtuIouC6gfbv1wyiccBkj4eTqwU=',
  'emberdeep/style.css': 'l1amt7QLFde8LuS67biott/MZquIblYcQouLG2ZAUII=',
  'emberdeep/things.js': '3hOMWadsJp+6ehB69VNLK70YyZhjPb+1GoTc35qzbHo=',
  'emberdeep/ui.js': 'LzM9SeC4mUBkMPWrluYHHJJGG0oJvhHOLPF6A5WEK4U=',
  'emberdeep/view.js': 'mJbhJMyS4nFr0lNIcm2N2TLRI1XyaOSWsYbHdC7Xvw0=',
  'frames.js': 'PXMHgIh2ow2pfJ+9RUirhuW8ZH5YVceGwmIkEJeoqrI=',
  'glimmer/audio.js': 'eXqvBD21UsSMzRYzRcm44pWwmXDr0JchHyiLWpf0K48=',
  'glimmer/engine.js': 'wuPBpV4b5rZm/uEXGJNuYHALrCBBKrYhaJlVQD+lULM=',
  'glimmer/icon-180.png': 'lDV4ROsGYq2koWCUMMxxrjPVLpmA3z/aLRi9JyXQq0s=',
  'glimmer/icon.svg': 'PEXW89qFw5nRURMwyufxkl6nDN7P6IB0qP4YFfVGuds=',
  'glimmer/index.html': 'yyew6xmx41fRYluMH9npH93BPjGsdu8USHA2L9T0VEQ=',
  'glimmer/manifest.webmanifest': 'BD2XyMK73NL0EwCL3xMMN8Wj/U+F7xUmgsrEYOe69gg=',
  'glimmer/storage.js': 'RaDGv+WZgSUslsSbLKePGIz3wpccumfm0lRIStJo1dI=',
  'glimmer/style.css': 'sPDzvTWGOvv+SfXpmHb5NT3L5TViEPaWGKj7KvugHpc=',
  'glimmer/ui.js': 'UTCdSyirJEsym/VwssLZKhfZOEhn+CnUsQXw5MRZi2E=',
  'glimmer/view.js': 'yqTBlbnqg0wshaTvB71Zqnfac6PcPrH+6XrknmwXUHQ=',
  'icon-180.png': 'l3YXaD09Wjw/OooUI47BoekM15foIyUBabtqzeC83uk=',
  'icon-192.png': '8nAZVobxoJhKE0n4WMpgakNNJARv3WqDEc0y/TgBz8A=',
  'icon-512.png': 'cplbu19pfeCZa75hYvGtROG9Kedo17MelTux9BsAPzY=',
  'icon.svg': '1p8hky1H9B93Y73axFbsBRgItSOKqZpNlRBrewFML3Q=',
  'index.html': '5rlaeuV4P8peSEUTETg4MCbpvvMN99pofHMMqPlCx5w=',
  'manifest.webmanifest': 'aPBX1OagWqRDYEIkHos4Ft7yr73om83XJHV6bAmgino=',
  'match3/audio.js': 'csDc3Sn2VMLACLfwuc9WTkhP1o4kpUWCKMUhuMJebec=',
  'match3/board.js': '0tvvYu5KbqAy/qiJLgseEknexc3r8rDHzN/ISqeCXM0=',
  'match3/engine.js': 'BVBqRMgeHmpjqypIaXr338TG5vP8A/qCpnkFVMiujx0=',
  'match3/fx.js': 'iIzJnHVAxYUXphR6q7KON1pH3d2rGuWDoQ7Yfh2d91k=',
  'match3/icon-180.png': 'F9yiLIAgKmwJUxsYuJrxkaqbLy5NJKaGYXT5TZbjMNE=',
  'match3/icon.svg': 'UZC7PUXK8ftNCX2d9/q2CvYxm6JreO1iClWtNSXym4I=',
  'match3/index.html': 'ITPtjWp+8FB3cYULoCh7CKKWCmMqnER4DyBAbhEkbVQ=',
  'match3/levels.js': 'OpuklHCErxC4SXuyT9+N3wtqb1P2po2X++FswVIUGVY=',
  'match3/manifest.webmanifest': 'jzl+308WZX7PBstpPW3+iWpu2vRW6WkvIeUM/p8b0ew=',
  'match3/shapes.js': 'Ho+Ypzzw3TyKqetA7jSTzreLBROCMDlCjQ5BQGEjnak=',
  'match3/storage.js': '1onxRZ5KGpuDuuOM7Bhdmpdov31H2mbPMc3JUtN3EFs=',
  'match3/style.css': 'y1cnHtx4U8ewcdiYRi8Z+cckBmrb5m30Timf1oSCwFk=',
  'match3/ui.js': 'uy7n2M08eW1+XvyutHhR2OPnadLrCcGu0wupipg4ieA=',
  'offline.js': 'Us2aBPFNlet4IOnJHC0GEw+Otio1u1gcrSlwJ1yA03o=',
  'ooze/art.js': 'tZ9J5+7QCVWjl+VgLijQBanfLoHmm3g6IISSnvw2c3g=',
  'ooze/audio.js': 'eO6sNPGhCNUa35lqjd3kcqg+Q2DUQBvo5b1sWVbi1v0=',
  'ooze/engine.js': 'RgfZHP7j2nck27W28JSTAlnNYn8fAeX2qwoFAzP6vO8=',
  'ooze/format.js': '6GPxVQtF6ALZ83pYZkfyfoxuloNWl3d5/P9DhPuKuGM=',
  'ooze/ground.js': 'uWeI5ZYRRAGDk0ubhSj+i2WpH/JCunXQVJ7Q3rNEX3U=',
  'ooze/icon-180.png': 'qO9qxB2LbEgJgh25fvjp4swJUIIr0pty5CIVPexzfXs=',
  'ooze/icon.svg': 'HkKmrdHarzEoB/I8Ia9QJEvivocSe/h2avyvLsVDpRU=',
  'ooze/index.html': 'v//ADNrgz9TR8QyJEIAAAQJE863T5PxVgA+GwFt8KIc=',
  'ooze/kinds.js': 'cAV3PgnUBEM4Fq52UKQAOr2jxaX5NHmwzadl7rhURKs=',
  'ooze/manifest.webmanifest': 'AO1qqO64lml+E2VqoK+1RTcjAY60PQzPEl7iVKy0hKY=',
  'ooze/mutations.art.js': 'SNYMP6NXIil8lAC2C8mpIXu1SsP1BUjtLiWJd6/vCP4=',
  'ooze/mutations.js': 'ZKQ0RpG4q0rRALsp6VNRY4TVteL2OCViiNSUNQRNBgU=',
  'ooze/pace.js': 'PlIK9LqLKoeLu/1s+nQl9lr44yEPzi5ZUJ2NcOwfEWA=',
  'ooze/paint.js': '5emTPuG3lG0cfB/7vaO+XsfddkpKfYFqA2cDjBQwacI=',
  'ooze/pilot.js': '1tXI2j0IPpQLdjO1h1TrSPbuTfPGPASsoXewCySF6U8=',
  'ooze/progress.js': 'Z+iKi0rbUR/2yE/bUVk8erM6pqfVVG06WC13MG/Kk/E=',
  'ooze/runs.js': 'XNB+NfytdIW+dUOfWzHpIfmr/pDkkPFic9bnPEYSrBs=',
  'ooze/storage.js': 'fm7HoSAS9fONjXMmFeD4Ibdb0k283uz/o3Q6BslaCZ8=',
  'ooze/style.css': 'XU1TnUIUYBbQMwPM+jKbQZ0xs57n+gEjeiSakmGnk0I=',
  'ooze/ui.js': 'gGES5BgFM1NDLkDIkFnoUG3wNhFpmkFTcmV7Oy0rGxI=',
  'ooze/view.js': 'mbUqKVBlu+U6cFPsFliGSdhICkx5nl1SPRCwHHK/Egk=',
  'ooze/worlds/art.js': 'GmdiEfg7ybsLV1oTDCxxzAbgOx3cWSNPyTPlyfBxjiQ=',
  'ooze/worlds/coast.art.js': 'ynYMrTorT2kDPb3ceGwcL7WfWHCub2qaSF4HIxEDk0A=',
  'ooze/worlds/coast.js': '15zBYqIxlrEaOoMUi9kwgWmKGn+aaer+s3EK/EvjIAg=',
  'ooze/worlds/farm.art.js': 'Lbcr7pA3tjbj1F6jd2L2snW/tshMfACZZNRoLKdoWB0=',
  'ooze/worlds/farm.js': 'Y5rxFVzlxfCb5f5F5QmzChqyBPxkr9GbG7r+A5sQIiQ=',
  'ooze/worlds/forest.art.js': 'YRPitlBU4UvZfUPD66Jd5Mn/d71J87bT0AXtfCcLWks=',
  'ooze/worlds/forest.js': 'PjFYFyvnKgN9eEj+Lpdb0vTX9ddEplrhp9vr5noI7hY=',
  'ooze/worlds/garden.art.js': 'M6oo0Nsq0n1hXcUQRdwesch97Xd/U2XalPhijuFurJk=',
  'ooze/worlds/garden.js': 'VNZ0bK4uHtQfdqncuHmKltON28hbErPYwEbDX+5ta0I=',
  'ooze/worlds/index.js': 'IN2PYz0TeucZJkHxdqmmy0i6ummk94ItICtCdjgfqIY=',
  'ooze/worlds/kitchen.art.js': 'cvUxmxIrz+ADCxFQ+WaS5kF2juMRaiqS86M9IwlQTfI=',
  'ooze/worlds/kitchen.js': 'wC9wRthPsbSxjlGvOqfvRDprId9efUCRbnjWFr9KXXw=',
  'ooze/worlds/mosaic.art.js': 'rIodFVkJMZgFriwCkqTxQsrBBmyzqYScZ/jvv8eubqQ=',
  'ooze/worlds/mosaic.js': 'E/KxRjtWJh+Hynr8jZdk8Q56OUNTmjR5i1zL7hjVNKI=',
  'ooze/worlds/pond.art.js': 'jp8ylpTdK1QOvOoJuZSkJ4xIK4FdisLFvB1jzM/VK3w=',
  'ooze/worlds/pond.js': '44JQRF+VYMmDa+NXmsqXZLwZSdGcsTtNVIsOVpPX6as=',
  'ooze/worlds/sky.art.js': '1NOjVjeyTwI2nxrVv7R6mjusSTCKO7zrurclSRm9lXg=',
  'ooze/worlds/sky.js': '23ooPy9Ty2nYOspoGB1t70xnUsIgnB3dyZDnqjZVeX0=',
  'ooze/worlds/town.art.js': 'AoI9cssx2fJlrmk92q92qvUNA98l/9/Ah3F+ZCEiafc=',
  'ooze/worlds/town.js': 'qWQIUAXuMnn/HtBSzCsTYAsIn3OtaiyghzfRUpUlS6Q=',
  'windfall/arms.js': 'plF6blSCL4PjDeFH5ImoFKiY5xGPjK+fEn0ccDFtYhw=',
  'windfall/art.js': 'QSIhbKJAs6hUP4MrHblzcdBcwMWGH4wCZb0Yjxe/1D8=',
  'windfall/audio.js': '4D5GyiO72zIwe0/Vfwwo3CxdpnnWygaoFwTGla4u4+Y=',
  'windfall/bot.js': 'PPFqF8UDY9JKga77Owuj/cFmUro7K767L9TfIBPaqng=',
  'windfall/brush.js': 'ciGjCevaLnWqu2I1W6B7vlWU567Mf3ku5skhgCwaUvM=',
  'windfall/common.js': 'Ypn+mQ2nNe5XdCXqO+8fVL7/UQnTL/HmkUmUpbui6DQ=',
  'windfall/content.js': '3E+9uKreDtVsTu1FbxWT7V9CxMAuc1KqnhnShQGta0Q=',
  'windfall/creatures.js': 'Dlvn3ARrjSCMKbZl9/34fpLVK2pHlqzPpZcgowiXGxs=',
  'windfall/engine.js': 'GAhMAc3roXPgQpquD0WfwpNP5lA03Rt5iEKzp9D/WTI=',
  'windfall/foes.js': 'zLGYlDqOkisURM2eVLz5rTatj9KI5MKNQnGST6eYu7U=',
  'windfall/fx.js': 'c3jUES0EGXYDwDkuL1M8oebJ/mD57hhJKaKtHSqcWTE=',
  'windfall/gen.js': 'a5ryPVCq/8PjIMXxtoBSV0w2iIFOkDmJmFWUAAv+5u8=',
  'windfall/hero.js': '6xQaQotw+9FXh+0z10Pv+xoesNv3LM4vIWZTuqaMQ2U=',
  'windfall/icon-180.png': '2p92JiDHke57CgivDrv66UOAr4ye8qJ8EUOXrZUjq3U=',
  'windfall/icon.svg': 'EAbX5Luw5l1xNkh3PQhNwVwtSFSpnRNwUrXsNzjnKrE=',
  'windfall/index.html': 'VSdqyGNqkGRJM2N1OV/ANFapSezoZ0GCe+Ygzfwwims=',
  'windfall/manifest.webmanifest': 'n8Gm/vt51kqEVKxzF6hu61TYw7XGCJ/CY7sBfwIQSec=',
  'windfall/storage.js': '/4PmFTkrwDbkwllO6pap9ISURZ/FW5VpbTAOAWI3Zew=',
  'windfall/style.css': 'vUQxt77Avkhy/ePK/dK6ii4jVgUlnBPsqHQfH05TDXI=',
  'windfall/terrain.js': '26F6azEKYR5/swrng0C2JK+m7XRN1gkguZ2R0j0T+Io=',
  'windfall/ui.js': 'ssX/gYqNEmGo09QGrjjr1oep+zWYRlRgG3Y64IRJ1Ac=',
  'windfall/view.js': 'wP5YQ8Sh8NRHMBSYh6Ep/4jrlFm507q+mtFIfQF42Ws=',
};
/* end FILES */

const scope = self.registration.scope;
// The hash is in the address too, so that no cache along the way can answer with an older copy.
const address = (file) => `${scope}${file}?${encodeURIComponent(FILES[file])}`;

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
  if (request.method !== 'GET' || !page.startsWith(scope)) return;
  const file = page.slice(scope.length).replace(/(^|\/)$/, '$1index.html');
  if (Object.hasOwn(FILES, file)) event.respondWith(answer(request, file));
  else if (Object.hasOwn(FILES, `${file}/index.html`)) event.respondWith(Response.redirect(`${page}/${url.search}`));
});
