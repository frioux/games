import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEROES } from './content.js';
import { chooseCareless, choosePilot, fly } from './pilot.js';
import { FLOORS } from './run.js';

const SEEDS = 8;
const mean = (runs, key) => runs.reduce((sum, r) => sum + r[key], 0) / runs.length;
const flights = (hero, choose) => Array.from({ length: SEEDS }, (_, n) => fly({ seed: `t${n}`, hero }, choose));

const flown = Object.fromEntries(Object.keys(HEROES).map((hero) => [hero, flights(hero, choosePilot)]));
const careless = flights('keeper', chooseCareless);
const all = Object.values(flown).flat();

test('the pilot never gets stuck', () => {
  assert.deepEqual([...all, ...careless].filter((r) => r.stuck).map((r) => `${r.state.run.hero} ${r.state.run.seed}`), []);
  assert.ok([...all, ...careless].every((r) => r.won || r.state.status === 'dead'));
});

test('it gets at least half way down on average, and sometimes wins', () => {
  for (const [hero, runs] of Object.entries(flown)) assert.ok(mean(runs, 'depth') >= Math.ceil(FLOORS / 2), `${hero}: floor ${mean(runs, 'depth')}`);
  assert.ok(all.some((r) => r.won));
  assert.ok(all.some((r) => !r.won), 'but the deep still bites');
});

test('every hero can win', () => {
  for (const [hero, runs] of Object.entries(flown)) assert.ok(runs.some((r) => r.won), hero);
});

test('swinging without looking dies sooner, and does not win', () => {
  assert.ok(mean(careless, 'depth') < mean(flown.keeper, 'depth') - 1, `${mean(careless, 'depth')} against ${mean(flown.keeper, 'depth')}`);
  assert.ok(careless.every((r) => !r.won));
});

test('a run flies the same way twice', () => {
  const [a, b] = [1, 2].map(() => fly({ seed: 't0' }));
  assert.deepEqual(a, b);
});
