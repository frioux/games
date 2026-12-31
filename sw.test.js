import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { built, current, files } from './sw.build.js';

test('sw.js lists every shipped file as it is now', () => {
  assert.ok(current() === built(), 'sw.js is out of date, so players would not get this change: run `npm run offline`');
});

test('every page installs the service worker and has a manifest', () => {
  const pages = files().filter((file) => file.endsWith('.html'));
  assert.ok(pages.length > 1);
  for (const page of pages) {
    const html = readFileSync(new URL(page, import.meta.url), 'utf8');
    const up = page.includes('/') ? '../' : '';
    assert.ok(html.includes(`<script type="module" src="${up}offline.js"></script>`), `${page} does not load offline.js`);
    assert.ok(html.includes('<link rel="manifest" href="manifest.webmanifest">'), `${page} has no manifest`);
  }
});
