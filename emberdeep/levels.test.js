import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createState } from './engine.js';
import { TRIAL_COUNT, trialLevel, trialStars } from './levels.js';

// Recorded three-star runs: u r d l steps, . waits, B/K/J + direction uses a bomb, knife or blink, F frost, P potion.
const SOLUTIONS = [
  'u u u u u u u d d d d r r r d d l r r d r r u u u u u u u',
  'u u r r r r u u d d r r d r r d u u . u u u u u u u u l l d d l l l l l l r r u u l l',
  'u u u d r r r r u u u r r d d r r d d u u l l u u r r u u u d d d l l l u u r u l l d r d d l l l u u u u',
  'u r r u u r . r r r d d l l r r u u l l u u l l l u u u l r d d d r r r u u u r r',
  'l l l r r r r r r l u u r u u l l l d l l u l l r r u u l l u u r r r r r r r',
  'u u u u r u u l u u d d r r r r d d r r r d d d u u u u u u u',
  'r u r r l l d l l l u l u u u u u r r r u u u l l l r r r r r',
  'l l l u r r r u r r d r r u u u u l l l . . u u r r r u l l d l l l l u r r r',
  'l Bl l l u d r r r r r Br r r r u d l l l l l l u u u u u Br Bl r u u u r l d d d l l l l u u u l',
  'l l l u u Kr r r r r r r r l l u u l l l u u u u l l r r d d d d r r u u u u r',
  'u u d r r Jr d Ju u l Jl Ju l Jr r',
  'l l l u d r r r r r r r r u u u u l l u u r r r u r F u u u l r d l d l l l l u u d l r r r r',
  'r r u u l l u u r r r l l l l u u r . r u u u l l r r d d l l d d r r r r r r r u u d d d d l l d d r r l l u u r r u u u u l l u u r r',
  'u r r r l l l l l l r r r u u u u u d d d d d l l l u u u u u u u r r r',
  'r r Ku u r u u u d d d r d r r u d l l u l u u Bu l l u . u u u u l . d r d r r l r l l r r r r u u d d l l l l l u l u r r',
];

const DIRS = { u: { dx: 0, dy: -1 }, r: { dx: 1, dy: 0 }, d: { dx: 0, dy: 1 }, l: { dx: -1, dy: 0 } };
const ITEMS = { P: 'potion', F: 'frost', B: 'bomb', K: 'knife', J: 'blink' };

function decode(token) {
  if (token === '.') return { type: 'wait' };
  if (DIRS[token]) return { type: 'move', ...DIRS[token] };
  return { type: 'use', item: ITEMS[token[0]], ...DIRS[token[1]] };
}

test('every trial has a three-star solution', () => {
  assert.equal(SOLUTIONS.length, TRIAL_COUNT);
  for (let n = 1; n <= TRIAL_COUNT; n++) {
    const state = createState(trialLevel(n));
    SOLUTIONS[n - 1].split(' ').forEach((token, i) => {
      assert.ok(act(state, decode(token)).length, `trial ${n} move ${i} (${token}) is legal`);
    });
    assert.equal(state.status, 'floorDone', `trial ${n}`);
    assert.equal(trialStars(state), 3, `trial ${n}`);
  }
});

test('trials fit a phone screen and are well formed', () => {
  for (let n = 1; n <= TRIAL_COUNT; n++) {
    const level = trialLevel(n);
    assert.ok(level.w <= 9 && level.h <= 11, `trial ${n} size`);
    assert.equal(level.tiles.length, level.w * level.h, `trial ${n} is rectangular`);
    assert.ok(level.name && level.tip && level.par && level.start, `trial ${n}`);
    assert.equal(level.tiles.filter((t) => t === 'stairs').length, 1, `trial ${n}`);
    assert.ok(level.items.every((i) => i.kind !== 'chest' || i.loot), `trial ${n} chests are filled`);
    for (let i = 0; i < level.tiles.length; i++) {
      const x = i % level.w;
      const y = Math.floor(i / level.w);
      if (x === 0 || y === 0 || x === level.w - 1 || y === level.h - 1) assert.match(level.tiles[i], /wall|torch/);
    }
  }
});
