// What is remembered between visits, against a stand-in for the browser's storage.
import { test } from 'node:test';
import assert from 'node:assert/strict';

let visits = 0;
// A fresh page over whatever `kept` holds.
async function visit(kept) {
  globalThis.localStorage = {
    getItem: (key) => kept[key] ?? null,
    setItem: (key, value) => { kept[key] = String(value); },
    removeItem: (key) => { delete kept[key]; },
  };
  return import(`./storage.js?${++visits}`);
}

test('a save from before the mutations keeps its stars, bests and field guide', async () => {
  const kept = { 'ooze.v2': JSON.stringify({ muted: true, played: true, levels: { 'garden-bed': { stars: 2, best: 80, passed: true } }, seen: { ant: 12 } }) };
  const s = await visit(kept);
  assert.deepEqual([s.isMuted(), s.hasPlayed(), s.absorbed('ant')], [true, true, 12]);
  assert.deepEqual(s.record('garden-bed'), { stars: 2, best: 80, passed: true });
  assert.deepEqual([s.longOpen(0), s.longOpen(1), s.dailyResult('2026-01-01'), s.keptRun(), s.wasTold('ring')], [true, false, null, null, false]);
  s.tell('ring');
  assert.equal((await visit(kept)).wasTold('ring'), true);
  assert.equal(s.record('garden-bed').stars, 2);
});

test('nonsense in storage is a fresh start', async () => {
  for (const junk of ['{', 'null', '[]', '{"levels":7,"seen":[],"long":{},"daily":4,"told":3}']) {
    const s = await visit({ 'ooze.v2': junk, 'ooze.run': junk });
    assert.deepEqual([s.record('garden-bed').stars, s.keptRun(), s.dailyBest()], [0, null, 0]);
  }
});

test('only a run this version can carry on with is taken up', async () => {
  const state = { level: 'long-1', things: [], player: { r: 6 }, time: 3, result: null };
  const kept = {};
  let s = await visit(kept);
  s.keepRun(1, state);
  assert.equal(s.keptRun().tier, 1);
  kept['ooze.run'] = JSON.stringify({ version: 1, tier: 1, state });
  s = await visit(kept);
  assert.equal(s.keptRun(), null);
  assert.equal(kept['ooze.run'], undefined);
});

test('the first attempt at a daily counts, however it was left', async () => {
  const kept = {};
  let s = await visit(kept);
  s.recordDaily('2026-12-23', { points: 100, stars: 0 }, true);
  s.recordDaily('2026-12-23', { points: 900, stars: 1 });
  assert.equal(s.dailyResult('2026-12-23').points, 900, 'played on to the end');
  s.recordDaily('2026-12-23', { points: 5000, stars: 2 });
  assert.equal(s.dailyResult('2026-12-23').points, 900);
  s.recordDaily('2026-12-24', { points: 50, stars: 0 }, true);
  assert.equal(s.dailyStreak('2026-12-24'), 2);
  s = await visit(kept); // the page was closed on it
  s.recordDaily('2026-12-24', { points: 7000, stars: 3 });
  assert.deepEqual([s.dailyResult('2026-12-24').points, s.dailyStreak('2026-12-24'), s.dailyStreak('2026-12-26')], [50, 2, 0]);
});
