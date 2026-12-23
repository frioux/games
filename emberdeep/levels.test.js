import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createState, isLegal } from './engine.js';
import { actionOf } from './run.js';
import { TRIAL_COUNT, trialLevel, trialStars } from './levels.js';

// Recorded three-star runs, in the words of tokenOf in run.js.
const SOLUTIONS = [
  'u u u u u u u d d d d r r r d d l r r d r r u u u u u u u',
  'u u r r r r u u d d r r d r r d u u u u u u u u u u l l d d l l l l r r u u l l',
  '. u u u r r r u u r r d d r r d d u u l l u u r r u u u d d d l l l u u u r l l r d d d l l l u u u u',
  'u r r u u r . r r r d d l l r r u u l l u u l l l u u u l r d d d r r r u u u r r',
  'l l l r r r r r r l u u u r u u l l d l . l u l l r r u u l l u u r r r r r r',
  'u u u u r u u . l u u d d r r r r d d r r r d d d u u u u u u u',
  'r u r r d l l l l u l l u u u r r r u u u l l l r r r r r',
  'u u r u r r d d l l l l l l u u u u r r r r u u r u r r l l d l l u l l r r r',
  'Br Bl l . u l l u d d r r u r r r r u d l l u u Bu u u u Bl r u u u r d l d d l l l l u u u l',
  'l u Ku u r r r r l l l l l l r r u u u u u u l l r r d d d d r r u u u r u',
  'u u r r d Jr d Ju u l Jl Ju l Jr r',
  'u u r r r d d l l l l l l u u r r r u u u u r u u r u u r l l l l . r . . r r d d l l l l u u l r r r',
  'r r u u l l u u r l u r u r r u l u l l r r d d l l d d r r r r r r r r u u d d d d l l d d r r l l u u r r u u u u l l u u r r',
  'r r r u u r u d l l l l l l u u u u r r r u . d u d d . d . . . . . d d r r r u u u u u l l l',
  'r r u u r Bu r d r r u d l l u l u u u d l l u u u u Ku u u u r d d r r r r r u u d d l l l l l u u r',
  'l l l u u . u r u u u u u u r r r d d d d r r r u u u u',
  'u r u l d l l . l r r r r r r r u u u u u u u l l d l l u l l r r r',
  'u l . u r . u r r l r d u d d d d l l l l l l u u u u u u u r r r',
  'l l l u r u u u r r u r u u u u r r l l d l l u l l r r r',
  'u u r r r d l l l l l l u u u u u u u r r d r r u r r l l l',
  'l l l r 0u r r 0r . 0u r r r r r u u . u u l u u u l l d l l u l l r r r',
  '0l u u 0u u u r d d d 0r d l 0d d r r u u 0u u u',
  'l 0u l l 0u u . 0d . . r l r r r r r u u u u u u u l l l',
  'r r 0u r l l l l l l l u u 0u u u r r r r r r l l l u u u',
  'l 0u l l 0u r r 0l r u r r r . u u u u u u u d l l u l l u l l r r r',
  'r r r l l r u . u d l l l l u u u u u u u r l r d r r u r r l l l',
  'r u Bu d r r l l l l l l u u u u u u u d r r r r u r r l l l',
];

test('every trial has a three-star solution', () => {
  assert.equal(SOLUTIONS.length, TRIAL_COUNT);
  for (let n = 1; n <= TRIAL_COUNT; n++) {
    const state = createState(trialLevel(n));
    SOLUTIONS[n - 1].split(' ').forEach((token, i) => {
      const action = actionOf(token);
      assert.ok(isLegal(state, action), `trial ${n} move ${i} (${token}) is legal`);
      act(state, action);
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
    assert.ok(level.name && level.tip && level.par > 0 && level.start, `trial ${n}`);
    assert.equal(level.tiles.filter((t) => t === 'stairs').length, 1, `trial ${n}`);
    assert.ok(level.items.every((i) => i.kind !== 'chest' || i.loot), `trial ${n} chests are filled`);
    for (let i = 0; i < level.tiles.length; i++) {
      const x = i % level.w;
      const y = Math.floor(i / level.w);
      if (x === 0 || y === 0 || x === level.w - 1 || y === level.h - 1) assert.match(level.tiles[i], /wall|torch/);
    }
  }
});
