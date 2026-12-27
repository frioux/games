// What every world pack must satisfy. Nothing here knows any world by name, so a new pack is judged
// as soon as it has levels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canEat, EAT_RATIO, KINDS } from './engine.js';
import { play } from './pilot.js';
import { locks } from './progress.js';
import { LEVELS, WORLDS, sizeRange } from './worlds/index.js';

const built = WORLDS.filter((world) => world.levels.length);
const ordered = built.flatMap((world) => world.levels);
const SEEDS = 8;
const HALF = SEEDS / 2;
const MOST = SEEDS - 1; // the autopilot sees everything: if even it can slip up, there is something to master

const bannedIn = ({ forbidden, roster }) =>
  typeof forbidden === 'function' ? roster.filter((kind) => forbidden(KINDS[kind], kind)) : forbidden ?? [];
const meals = (level) => level.roster.filter((kind) => KINDS[kind].type !== 'hazard' && !bannedIn(level).includes(kind));

test('the eight worlds are listed in order, and then the one set aside', () => {
  assert.deepEqual(WORLDS.map((w) => w.id), ['garden', 'kitchen', 'pond', 'forest', 'farm', 'town', 'coast', 'sky', 'mosaic']);
  assert.deepEqual(WORLDS.filter((w) => w.aside).map((w) => w.id), ['mosaic']);
  for (const world of WORLDS) assert.ok(world.name, world.id);
});

test('kind and level ids are unique, and marked with their world', () => {
  const kinds = WORLDS.flatMap((w) => Object.keys(w.kinds));
  assert.equal(new Set(kinds).size, kinds.length, 'a kind id is used twice');
  assert.ok(!kinds.includes('glob'));
  const levels = ordered.map((level) => level.id);
  assert.equal(new Set(levels).size, levels.length);
  for (const world of built) {
    for (const { id } of world.levels) assert.ok(id.startsWith(`${world.id}-`), `level ${id}`);
    if (world.id === 'garden') continue;
    for (const kind of Object.keys(world.kinds)) {
      assert.ok(kind.startsWith(world.id) && /^[A-Z]/.test(kind.slice(world.id.length)), `kind ${kind} should read ${world.id}Name`);
    }
  }
});

test('every level can be reached', () => {
  const passed = new Set();
  for (let open = ordered; open.length; ) {
    const locked = locks(WORLDS, (id) => passed.has(id));
    open = ordered.filter((level) => !passed.has(level.id) && !locked.has(level.id));
    for (const level of open) passed.add(level.id);
  }
  assert.equal(passed.size, ordered.length);
});

for (const world of built) {
  test(`${world.name}: every kind is well formed`, () => {
    for (const [id, k] of Object.entries(world.kinds)) {
      assert.ok(['food', 'creature', 'hazard'].includes(k.type), `${id}: type`);
      if (k.type === 'creature') {
        assert.ok(['timid', 'hunter', 'placid'].includes(k.temper), `${id}: temper`);
        assert.ok(k.speed > 0 && k.stroll >= 0 && k.stroll <= 1, `${id}: speed`);
      } else assert.equal(k.temper, null, `${id}: temper`);
      assert.ok(k.minR > 0 && k.maxR > k.minR, `${id}: sizes`);
      assert.ok(k.label && k.plural, `${id}: label and plural`);
    }
  });

  const known = WORLDS.slice(0, WORLDS.indexOf(world) + 1).flatMap((w) => Object.keys(w.kinds));

  test(`${world.name}: there is a level or more for the newer rules`, () => {
    assert.ok(world.levels.some(({ goal, rivals }) => rivals || !['size', 'collect', 'race'].includes(goal.type)));
  });

  for (const level of world.levels) {
    test(`${level.id}: the level is consistent`, () => {
      const { goal, roster, start, time } = level;
      assert.ok(level.name && level.brief);
      assert.ok(start > 0 && time > 0);
      assert.ok(roster.length);
      assert.equal(new Set(roster).size, roster.length, 'a kind is listed twice');
      for (const kind of roster) assert.ok(known.includes(kind), `${kind} is not of this world or an earlier one`);
      const banned = bannedIn(level);
      for (const kind of banned) assert.ok(roster.includes(kind), `forbidden ${kind} is not in the roster`);
      if (level.forbidden) assert.ok(banned.length, 'nothing is forbidden');

      if (goal.type === 'size') {
        assert.ok(start < goal.r && goal.r < goal.gold, 'start < r < gold');
        if (goal.apex) {
          assert.ok(meals(level).includes(goal.apex), 'the apex is a meal of the level');
          assert.ok(goal.gold < KINDS[goal.apex].minR * EAT_RATIO, 'gold comes before the apex can be absorbed');
          assert.equal(goal.top, undefined);
        } else assert.ok(goal.top > goal.gold, 'without an apex, top is the third star');
      } else {
        assert.equal(goal.stars.length, 3);
        const [a, b, c] = goal.stars;
        if (['collect', 'frenzy', 'points'].includes(goal.type)) {
          if (goal.type !== 'collect') return assert.ok(a > 0 && a < b && b < c, 'counts rise');
          assert.ok(meals(level).includes(goal.kind), 'the target is a meal of the level');
          assert.ok(start * 1.25 >= KINDS[goal.kind].minR * EAT_RATIO, 'the target can be absorbed at, or soon after, the start');
          assert.ok(a > 0 && a < b && b < c, 'counts rise');
        } else {
          assert.ok(['race', 'boss', 'rivals', 'tidy', 'thrift'].includes(goal.type), goal.type);
          if (goal.type === 'race' || goal.type === 'thrift') assert.ok(goal.r > start);
          if (goal.type === 'rivals') assert.ok(level.rivals.length);
          if (goal.type === 'boss') {
            const { minR, maxR, temper } = KINDS[level.boss.kind];
            assert.equal(temper, 'hunter');
            assert.ok(level.boss.r >= minR && level.boss.r <= maxR && level.boss.r > start * EAT_RATIO);
          }
          if (goal.type === 'tidy') for (const kind of Object.keys(goal.set)) assert.ok(meals(level).includes(kind), kind);
          assert.ok((goal.type === 'thrift' || time >= a) && a > b && b > c && c > 0, 'times fall, within the limit');
        }
      }
    });

    test(`${level.id}: there is always something to eat and something bigger`, () => {
      const [from, to] = sizeRange(level, KINDS);
      const food = meals(level).map((kind) => KINDS[kind]);
      for (let r = from; r <= to; r *= 1.02) {
        assert.ok(food.some((k) => k.maxR > 0.3 * r && canEat(r, Math.max(k.minR, 0.3 * r))), `nothing worth eating at r ${r.toFixed(1)}`);
        assert.ok(level.roster.some((kind) => KINDS[kind].type !== 'hazard' && KINDS[kind].maxR > r), `nothing bigger than r ${r.toFixed(1)}`);
      }
    });

    // Stops as soon as the eight seeds can only come out one way.
    test(`${level.id}: the autopilot passes it, but does not walk it`, () => {
      let passed = 0;
      let perfect = 0;
      const seen = [];
      for (let seed = 1; seed <= SEEDS && !(passed >= HALF && perfect + SEEDS - seed + 1 <= MOST); seed++) {
        const { stars, reason } = play(LEVELS[level.id], seed);
        seen.push(`${seed}: ${stars}★ ${reason}`);
        if (stars) passed++;
        if (stars === 3) perfect++;
        assert.ok(passed + SEEDS - seed >= HALF, `too hard: ${seen.join(', ')}`);
        assert.ok(perfect <= MOST, `too easy: ${seen.join(', ')}`);
      }
    });
  }
}
