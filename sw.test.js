import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { built, current, files, filesOf, games } from './sw.build.js';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');

test('every sw.js lists the files it keeps as they are now', () => {
  for (const [path, text] of Object.entries(built())) {
    assert.ok(current(path) === text, `${path} is out of date, so players would not get this change: run \`npm run offline\``);
  }
});

test('every page installs the service worker and has a manifest', () => {
  const pages = files().filter((file) => file.endsWith('.html'));
  assert.ok(pages.length > 1);
  for (const page of pages) {
    const html = read(page);
    const up = page.includes('/') ? '../' : '';
    assert.ok(html.includes(`<script type="module" src="${up}offline.js"></script>`), `${page} does not load offline.js`);
    assert.ok(html.includes('<link rel="manifest" href="manifest.webmanifest">'), `${page} has no manifest`);
  }
});

test('a game kept alone has every script it imports', () => {
  for (const game of games()) {
    const kept = filesOf(game);
    const page = `${game}/index.html`;
    const need = [...read(page).matchAll(/<script[^>]* src="([^"]+)"/g)].map(([, path]) => ({ path, from: page }));
    const seen = new Set();
    for (const { path, from } of need) { // grows as it goes
      const file = new URL(path, `http://games/${from}`).pathname.slice(1);
      if (seen.has(file)) continue;
      seen.add(file);
      assert.ok(kept.includes(file), `${from} loads ${file}, which ${game}/sw.js does not keep`);
      for (const [, next] of read(file).matchAll(/(?:\bfrom|\bimport)\s*\(?\s*'(\.[^']+)'/g)) need.push({ path: next, from: file });
    }
    assert.ok(seen.size > 2, `${game} loads hardly anything`);
  }
});

test('every game can be installed by itself', () => {
  for (const game of games()) {
    const { start_url, scope, display, icons } = JSON.parse(read(`${game}/manifest.webmanifest`));
    assert.deepEqual({ start_url, scope, display }, { start_url: './', scope: './', display: 'standalone' }, game);
    for (const size of ['192x192', '512x512']) assert.ok(icons.some((icon) => icon.sizes === size), `${game} has no ${size} icon`);
    for (const { src } of icons) assert.ok(existsSync(new URL(`${game}/${src}`, import.meta.url)), `${game}/${src} is missing`);
    // offline.js takes this away where there is no launcher to go back to.
    assert.ok(read(`${game}/index.html`).includes('<a class="round" ') && read(`${game}/index.html`).includes('href="../"'), `${game} has no way back`);
  }
});
