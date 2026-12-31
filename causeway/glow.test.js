import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON_IDS } from './content.js';
import { createGame, step, SQUAD_Y } from './engine.js';
import { GLOWS, burning, carried, lightsIn, falling } from './glow.js';

test('every weapon has a light of its own colour', () => {
  assert.deepEqual(Object.keys(GLOWS).sort(), [...WEAPON_IDS].sort());
  assert.equal(new Set(Object.values(GLOWS).map(({ rgb }) => String(rgb))).size, WEAPON_IDS.length);
});

test('no light wavers far, or fast enough to be hard on the eyes', () => {
  for (const id of WEAPON_IDS) {
    let [low, high, turns, way] = [9, 0, 0, 0];
    for (let t = 0; t < 20; t += 1 / 60) {
      const [now, next] = [burning(id, t), burning(id, t + 1 / 60)];
      low = Math.min(low, now);
      high = Math.max(high, now);
      const to = Math.sign(next - now);
      if (to && way && to !== way) turns++;
      if (to) way = to;
    }
    assert.ok(low > 0.7 && high < 1.3, `${id} runs from ${low} to ${high}`);
    assert.ok(turns / 2 / 20 < 3, `${id} flickers ${turns / 40} times a second`);
    assert.equal(burning(id, 3.3, 1, true), 1, 'held still, it only burns');
  }
});

test('light fades with distance, and leans the way it comes from', () => {
  const lights = [{ id: 'bow', x: 50, y: 100, reach: 40, power: 0.8 }];
  const [near] = falling(lights, 60, 100);
  const [far] = falling(lights, 80, 100);
  assert.ok(near.power > far.power && far.power > 0);
  assert.equal(near.lean, -1);
  assert.equal(falling(lights, 20, 100)[0].lean, 1);
  assert.equal(falling(lights, 50, 80)[0].lean, 0);
  assert.deepEqual(falling(lights, 50, 141), []);
  assert.equal(falling(Array(9).fill(lights[0]), 50, 100)[0].power, 1, 'and never burns out');
});

test('the Watch, its sidearm, its shots, wardens and what they set alight all give light', () => {
  const game = createGame({ weapon: 'rime', works: { wardens: 1 } });
  game.sidearm = { id: 'pitch', power: 0.5 };
  assert.deepEqual(carried(game).map(([id]) => id), ['rime', 'pitch']);
  for (let i = 0; i < 30; i++) step(game, {});
  const lights = lightsIn(game);
  assert.equal(lights.filter((light) => light.y === SQUAD_Y).length, 2);
  assert.equal(lights.length, 2 + 1 + game.shots.length + game.foes.filter((foe) => foe.burnT > 0).length);
  assert.ok(lights.every((light) => light.power > 0 && light.reach > 0 && GLOWS[light.id]));
});
