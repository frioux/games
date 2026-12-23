import { test } from 'node:test';
import assert from 'node:assert/strict';

let n = 0;
// The storage module as it wakes up to find `saved` in the browser.
async function wake(saved) {
  const box = { 'windfall.v1': typeof saved === 'string' ? saved : JSON.stringify(saved) };
  globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => (box[k] = v) };
  const store = await import(`./storage.js?${n++}`);
  return { store, saved: () => JSON.parse(box['windfall.v1']) };
}

test('a save from when skies had five islands keeps its place in longer ones', async () => {
  for (const [was, now] of [[1, 1], [4, 4], [5, 6], [6, 7], [10, 12], [13, 15], [15, 18]]) {
    const { store, saved } = await wake({ bestDepth: was, runs: 3 });
    assert.equal(store.records().bestDepth, now);
    // Written back once, it is not moved again.
    store.countRun();
    assert.equal((await wake(saved())).store.records().bestDepth, now);
  }
});

test('feathers for an old save are still counted from the old depth', async () => {
  assert.equal((await wake({ bestDepth: 10, runs: 3, wins: 1 })).store.feathers(), 15 + 40 + 25);
});

test('corrupt and mistyped saves start fresh rather than crash', async () => {
  for (const bad of ['{nope', 'null', '[]', '7', { bestDepth: 'x', codex: 3, daily: [], tips: {}, unlocks: ['nonsense'], skySize: -1 }]) {
    const { store } = await wake(bad);
    assert.equal(store.records().bestDepth, 0);
    assert.deepEqual(store.unlocks(), []);
    assert.equal(store.fledgling(), true);
  }
});

test('the wind is kind until a keeper has been felled', async () => {
  assert.equal((await wake({ bestDepth: 6, skySize: 6 })).store.fledgling(), true);
  assert.equal((await wake({ bestDepth: 7, skySize: 6 })).store.fledgling(), false);
  assert.equal((await wake({ bestDepth: 6, skySize: 6, feats: ['keeper'] })).store.fledgling(), false);
});
