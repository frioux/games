import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateIsland } from './gen.js';

const WALKABLE = ['ground', 'thorn', 'vent'];

function region({ w, h, tiles }, from) {
  const at = (p) => Math.floor(p.y) * w + Math.floor(p.x);
  const seen = new Set([at(from)]);
  for (const i of seen) {
    const x = i % w;
    const y = Math.floor(i / w);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = (y + dy) * w + x + dx;
      if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && WALKABLE.includes(tiles[j])) seen.add(j);
    }
  }
  return { has: (p) => seen.has(at(p)), size: seen.size };
}

function each(type, fn) {
  for (let seed = 0; seed < 150; seed++) {
    const depth = seed % 15;
    fn(generateIsland({ seed, depth, type }), `${type} seed ${seed} depth ${depth}`);
  }
}

const tileAt = (isl, p) => isl.tiles[Math.floor(p.y) * isl.w + Math.floor(p.x)];

for (const type of ['normal', 'elite', 'boss', 'peddler']) {
  test(`${type} islands: the main land is one region holding start, spawns and gates`, () => {
    each(type, (isl, label) => {
      assert.ok(isl.w >= 24 && isl.w <= 30 && isl.h >= 30 && isl.h <= 44, label);
      assert.equal(isl.tiles.length, isl.w * isl.h);
      const main = region(isl, isl.start);
      assert.equal(tileAt(isl, isl.start), 'ground', label);
      assert.equal(isl.gates.length, 2);
      for (const p of [...isl.spawns, ...isl.gates]) assert.ok(main.has(p), label);
      assert.ok(Math.hypot(isl.gates[0].x - isl.gates[1].x, isl.gates[0].y - isl.gates[1].y) >= 4, label);
      assert.ok(Math.max(...isl.gates.map((g) => g.y)) < isl.start.y - 6, `${label}: gates sit at the far edge`);
      assert.ok(isl.spawns.length >= (type === 'peddler' ? 4 : 16), label);
      for (const p of isl.spawns) assert.ok(Math.hypot(p.x - isl.start.x, p.y - isl.start.y) >= 6, label);
      // Nothing but the islets is cut off from the start, and nothing off the main land is a spawn.
      for (const t of isl.treasure) assert.ok(!main.has(t), `${label}: treasure is on an islet`);
      for (let i = 0; i < isl.tiles.length; i++) {
        const x = i % isl.w;
        const y = Math.floor(i / isl.w);
        if (x === 0 || y === 0 || x === isl.w - 1 || y === isl.h - 1) assert.equal(isl.tiles[i], 'void', label);
      }
      for (const v of isl.vents) assert.equal(tileAt(isl, v), 'vent', label);
      // Foes wait in camps on the way up, never within sight of the start.
      assert.equal(isl.camps.length > 0, type === 'normal' || type === 'elite', label);
      for (const camp of isl.camps) {
        assert.ok(camp.spots.length >= 6, label);
        for (const p of camp.spots) {
          assert.ok(main.has(p) && tileAt(isl, p) === 'ground', label);
          assert.ok(Math.hypot(p.x - isl.start.x, p.y - isl.start.y) >= 9, label);
        }
      }
      if (isl.camps.length) assert.ok(isl.camps.at(-1).y < isl.h / 3, `${label}: the last camp is by the gates`);
    });
  });
}

test('islets hold treasure and a vent home', () => {
  let chests = 0;
  let shoreVents = 0;
  each('normal', (isl, label) => {
    assert.ok(isl.treasure.length, label);
    const main = region(isl, isl.start);
    for (const t of isl.treasure) {
      const islet = region(isl, t);
      assert.ok(islet.size <= 9, label);
      assert.ok(isl.vents.some((v) => islet.has(v)), `${label}: no way back`);
    }
    chests += isl.treasure.filter((t) => t.kind === 'chest').length;
    shoreVents += isl.vents.filter((v) => main.has(v)).length;
  });
  assert.ok(chests > 10);
  assert.ok(shoreVents > 30);
});

test('boss arenas are roomy, peddler islands small and calm', () => {
  const ground = (isl) => isl.tiles.filter((t) => t !== 'void').length;
  each('boss', (isl) => {
    assert.ok(ground(isl) > 350);
    assert.equal(isl.tiles.filter((t) => t === 'thorn').length, 0);
    assert.ok(isl.tiles.filter((t) => t === 'rock').length <= 4);
    assert.equal(tileAt(isl, isl.boss), 'ground');
  });
  each('peddler', (isl) => {
    assert.ok(ground(isl) < 230);
    assert.equal(isl.tiles.filter((t) => t === 'thorn' || t === 'rock').length, 0);
    assert.equal(isl.stalls.length, 4);
    const main = region(isl, isl.start);
    for (const s of isl.stalls) assert.ok(main.has(s));
  });
});

test('the same seed gives the same island', () => {
  for (const seed of [1, 'abc', 99]) {
    assert.deepEqual(generateIsland({ seed, depth: 3 }), generateIsland({ seed, depth: 3 }));
  }
  assert.notDeepEqual(generateIsland({ seed: 1 }).tiles, generateIsland({ seed: 2 }).tiles);
});
