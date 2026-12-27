// What every world's drawings must satisfy. A stand-in canvas checks that each one runs, with
// numbers a real canvas would accept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SLIMES, drawGlob, drawKind, drawSlime, pose } from './art.js';
import { RIVALS } from './kinds.js';
import { MUTATIONS } from './mutations.js';
import { MUTATION_ART } from './mutations.art.js';
import { longOoze } from './runs.js';
import { KINDS, SIGHT } from './engine.js';
import { drawGround, layerStrength } from './paint.js';
import { WORLDS, sizeRange } from './worlds/index.js';
import { ART, THEMES } from './worlds/art.js';

// Accepts any call or setting, and objects to a number that is not finite or a negative radius.
function canvas() {
  const calls = { count: 0 };
  const radii = { arc: [2], ellipse: [2, 3], arcTo: [4] };
  const c = new Proxy({}, {
    get(target, name) {
      if (name in target) return target[name];
      return (...args) => {
        calls.count++;
        for (const arg of args) if (typeof arg === 'number') assert.ok(Number.isFinite(arg), `${String(name)}(${args})`);
        for (const i of radii[name] ?? []) assert.ok(args[i] >= 0, `${String(name)} with a negative radius`);
        return c;
      };
    },
  });
  return { c, calls };
}

test('the slime and its globs draw, in every colour and mood', () => {
  const { c } = canvas();
  for (const kind of Object.keys(SLIMES)) {
    drawSlime(c, { r: 10, t: 1, px: 20, vx: 40, ripple: 1, pucker: 1, stretch: -1, gape: 1, kind });
    drawSlime(c, { r: 10, t: 1, px: 20, stretch: 1, kind, scowl: true, big: true });
    drawGlob(c, 2, 4, 3, 1, kind);
  }
  for (const kind of Object.keys(RIVALS)) drawKind(c, kind, pose({}, { px: 30 }));
});

test('every mutation has a picture, and no picture is spare', () => {
  assert.deepEqual(Object.keys(MUTATION_ART), Object.keys(MUTATIONS));
  for (const draw of Object.values(MUTATION_ART)) {
    const { c, calls } = canvas();
    for (const t of [0, 1.3, 400]) draw(c, t);
    assert.ok(calls.count);
  }
});

for (const world of WORLDS.filter((w) => w.levels.length)) {
  const theme = THEMES[world.id];

  test(`${world.name}: every kind has a drawing, and no drawing is spare`, () => {
    assert.deepEqual(Object.keys(theme.art).sort(), Object.keys(world.kinds).sort());
    for (const kind of world.levels.flatMap((level) => level.roster)) assert.ok(ART[kind], `no art for ${kind}`);
  });

  test(`${world.name}: every drawing draws in every mood`, () => {
    for (const [kind, art] of Object.entries(theme.art)) {
      assert.equal(typeof art.draw, 'function', kind);
      assert.ok(art.shape.length === 3 && art.shape[1] > 0 && art.shape[2] > 0, `${kind}: shape`);
      assert.match(art.colour, /^#[0-9a-f]{6}$/i, `${kind}: colour`);
      assert.equal(art.icon.length, 2, `${kind}: icon`);
      const { c, calls } = canvas();
      for (const mood of ['idle', 'flee', 'hunt']) {
        for (const seed of [1, 7, 23, 90, 4001]) {
          for (const t of [0, 1.3, 400]) drawKind(c, kind, pose({}, { seed, t, phase: t * 7, mood, px: seed === 1 ? 5 : 60, heading: seed, look: t }));
        }
      }
      assert.ok(calls.count, `${kind} draws nothing`);
    }
  });

  test(`${world.name}: the ground draws, and has detail at every zoom`, () => {
    const { ground, ambience } = theme;
    for (const key of ['base', 'shadow', 'dust']) assert.equal(typeof ground[key], 'string', key);
    assert.equal(ground.mottle.length, 2);
    const ranges = world.levels.map((level) => sizeRange(level, KINDS));
    // And as far as the Long Ooze passes through.
    const { chapters, start } = longOoze(0);
    const here = chapters.findIndex((chapter) => chapter.world === world.id);
    if (here >= 0) ranges.push([chapters[here - 1]?.until ?? start, chapters[here].until ?? ranges[0][1]]);
    const from = Math.min(...ranges.map((range) => range[0]));
    const to = Math.max(...ranges.map((range) => range[1]));
    for (let r = from; r <= to; r *= 1.05) {
      const s = 844 / 2 / (SIGHT * r); // screen pixels per world unit on a phone
      const showing = ground.layers.filter(([size]) => layerStrength(size, s) >= 0.5).length;
      assert.ok(showing >= 2, `only ${showing} layers of detail show at r ${r.toFixed(1)}`);
    }
    for (let r = from; r <= to; r *= 3) {
      const s = 844 / 2 / (SIGHT * r);
      const box = { left: -195 / s, right: 195 / s, top: -422 / s, bottom: 422 / s };
      drawGround(canvas().c, ground, box, s);
    }
    ambience?.(canvas().c, { width: 390, height: 844, time: 12, still: false });
  });
}
