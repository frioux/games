import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateIsland } from './gen.js';
import { ISLES } from './content.js';

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DEPTHS = 15;
const SEEDS = 60;
const CAMPED = ['camps', 'elite', 'gauntlet', 'trial', 'crumble'];

const index = ({ w }, p) => Math.floor(p.y) * w + Math.floor(p.x);
const tileAt = (isl, p) => isl.tiles[index(isl, p)];

// Tile indices reachable from `from` through tiles of the kinds in `through`.
function region(isl, from, through) {
  const { w, h, tiles } = isl;
  const seen = new Set([index(isl, from)]);
  for (const i of seen) {
    const x = i % w;
    const y = (i - x) / w;
    for (const [dx, dy] of SIDES) {
      const j = (y + dy) * w + x + dx;
      if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && through.includes(tiles[j])) seen.add(j);
    }
  }
  return seen;
}

// The land the hero starts on, hazards and all, and the part of it that can be walked without harm.
const mainLand = (isl) => region(isl, isl.start, ['ground', 'thorn', 'vent', 'rock']);
const onFoot = (isl) => region(isl, isl.start, ['ground', 'vent']);

const islands = new Map();
function each(type, fn) {
  if (!islands.has(type)) {
    const list = [];
    for (let seed = 0; seed < SEEDS; seed++) {
      for (const depth of [seed % DEPTHS, (seed * 7 + 3) % DEPTHS]) {
        list.push([generateIsland({ seed, depth, type }), `${type} seed ${seed} depth ${depth}`, depth]);
      }
    }
    islands.set(type, list);
  }
  for (const args of islands.get(type)) fn(...args);
}

for (const type of Object.keys(ISLES)) {
  test(`${type}: the same seed and depth give the same island`, () => {
    for (const seed of [1, 'abc', 99, 4096]) {
      for (let depth = 0; depth < DEPTHS; depth += 3) {
        assert.deepEqual(generateIsland({ seed, depth, type }), generateIsland({ seed, depth, type }));
      }
    }
    assert.notDeepEqual(generateIsland({ seed: 1, type }).tiles, generateIsland({ seed: 2, type }).tiles);
  });

  test(`${type}: a void border, and the right number of tiles`, () => {
    each(type, (isl, label) => {
      assert.equal(isl.type, type, label);
      assert.equal(isl.tiles.length, isl.w * isl.h, label);
      isl.tiles.forEach((t, i) => {
        const x = i % isl.w;
        const y = Math.floor(i / isl.w);
        if (x === 0 || y === 0 || x === isl.w - 1 || y === isl.h - 1) assert.equal(t, 'void', label);
      });
    });
  });

  test(`${type}: start, both gates and all ground of the main land can be reached on foot`, () => {
    each(type, (isl, label) => {
      assert.equal(tileAt(isl, isl.start), 'ground', label);
      assert.equal(isl.gates.length, 2, label);
      const walk = onFoot(isl);
      for (const gate of isl.gates) assert.ok(walk.has(index(isl, gate)), `${label}: gate cut off`);
      assert.ok(Math.hypot(isl.gates[0].x - isl.gates[1].x, isl.gates[0].y - isl.gates[1].y) >= 4, label);
      for (const i of mainLand(isl)) {
        if (isl.tiles[i] === 'ground') assert.ok(walk.has(i), `${label}: ground at ${i % isl.w},${Math.floor(i / isl.w)} is walled off`);
      }
    });
  });

  test(`${type}: land off the main one is only small islets, each with a vent home`, () => {
    each(type, (isl, label) => {
      const main = mainLand(isl);
      isl.tiles.forEach((t, i) => {
        if (t === 'void' || main.has(i)) return;
        const at = { x: (i % isl.w) + 0.5, y: Math.floor(i / isl.w) + 0.5 };
        const islet = region(isl, at, ['ground', 'vent']);
        assert.ok(islet.size <= 9, `${label}: a second mainland`);
        assert.ok(isl.vents.some((v) => islet.has(index(isl, v))), `${label}: no way back`);
      });
    });
  });

  test(`${type}: spawns and vents are where they say`, () => {
    each(type, (isl, label) => {
      const walk = onFoot(isl);
      for (const p of isl.spawns) {
        assert.ok(walk.has(index(isl, p)), label);
        assert.ok(Math.hypot(p.x - isl.start.x, p.y - isl.start.y) >= 6, label);
      }
      assert.ok(isl.spawns.length >= 1, label);
      for (const v of isl.vents) assert.equal(tileAt(isl, v), 'vent', label);
      // Only arenas ever use the boss spot.
      if (type === 'boss' || type === 'lair') assert.equal(tileAt(isl, isl.boss), 'ground', `${label}: the boss spot is not on ground`);
    });
  });

  test(`${type}: camps only where promised, and asleep-distance from the start`, () => {
    each(type, (isl, label, depth) => {
      assert.equal(isl.camps.length > 0, CAMPED.includes(type), label);
      const walk = onFoot(isl);
      for (const camp of isl.camps) {
        assert.ok(camp.spots.length >= 6, label);
        for (const p of camp.spots) {
          assert.ok(walk.has(index(isl, p)) && tileAt(isl, p) === 'ground', label);
          assert.ok(Math.hypot(p.x - isl.start.x, p.y - isl.start.y) >= (depth === 0 && type !== 'crumble' ? 8 : 9), label);
        }
      }
    });
  });
}

test('a peddler has six stalls, a shrine one altar, and nothing else has either', () => {
  for (const type of Object.keys(ISLES)) {
    const count = { peddler: 6, shrine: 1 }[type] ?? 0;
    each(type, (isl, label) => {
      assert.equal(isl.stalls.length, count, label);
      const walk = onFoot(isl);
      for (const stall of isl.stalls) assert.ok(walk.has(index(isl, stall)), label);
    });
  }
});

test('a vault holds three chests on the main land', () => {
  each('vault', (isl, label) => {
    const walk = onFoot(isl);
    assert.equal(isl.treasure.filter((t) => t.kind === 'chest' && walk.has(index(isl, t))).length, 3, label);
  });
});

test('treasure lies on open ground, on the main land or an islet', () => {
  for (const type of Object.keys(ISLES)) {
    each(type, (isl, label) => {
      for (const t of isl.treasure) assert.equal(tileAt(isl, t), 'ground', `${label}: ${t.kind} off the ground`);
    });
  }
});

// Sky between two tiles, as the generator measures it.
const gapBetween = ({ w }, i, j) => Math.hypot(
  Math.max(0, Math.abs((i % w) - (j % w)) - 1),
  Math.max(0, Math.abs(Math.floor(i / w) - Math.floor(j / w)) - 1),
);

test('every islet has a vent on it and one on the near shore, so none needs wings', () => {
  let islets = 0;
  for (const type of Object.keys(ISLES)) {
    each(type, (isl, label) => {
      const main = mainLand(isl);
      const vents = isl.vents.map((v) => index(isl, v));
      const shore = vents.filter((v) => main.has(v));
      const seen = new Set();
      isl.tiles.forEach((t, i) => {
        if (t === 'void' || main.has(i) || seen.has(i)) return;
        const islet = [...region(isl, { x: i % isl.w, y: Math.floor(i / isl.w) }, ['ground', 'vent'])];
        for (const j of islet) seen.add(j);
        islets++;
        assert.ok(islet.some((j) => vents.includes(j)), `${label}: no way back`);
        assert.ok(shore.some((v) => islet.some((j) => gapBetween(isl, v, j) <= 5)), `${label}: no way over`);
      });
      for (const v of isl.vents.filter((p) => main.has(index(isl, p)) && type !== 'boss')) {
        for (const k of [isl.start, ...isl.gates, ...isl.stalls]) {
          assert.ok(Math.max(Math.abs(k.x - v.x), Math.abs(k.y - v.y)) > 1, `${label}: a vent in the way`);
        }
      }
    });
  }
  assert.ok(islets > 500, `only ${islets} islets`);
});

test('islets hold treasure, sometimes a chest, within reach of a flight from land', () => {
  let chests = 0;
  each('camps', (isl, label) => {
    const main = mainLand(isl);
    const away = isl.treasure.filter((t) => !main.has(index(isl, t)));
    assert.ok(away.length, `${label}: no islet treasure`);
    for (const t of away) {
      let gap = Infinity;
      for (const i of main) gap = Math.min(gap, Math.hypot((i % isl.w) + 0.5 - t.x, Math.floor(i / isl.w) + 0.5 - t.y));
      // The islet is at most 3 across and at most 5 of sky from the shore.
      assert.ok(gap <= 9, `${label}: ${gap.toFixed(1)} tiles out`);
    }
    chests += away.filter((t) => t.kind === 'chest').length;
  });
  assert.ok(chests > 5);
});

test('boss arenas are roomy, quiet islands small and free of hazards', () => {
  const land = (isl) => isl.tiles.filter((t) => t !== 'void').length;
  const hazards = (isl) => isl.tiles.filter((t) => t === 'thorn' || t === 'rock').length;
  each('boss', (isl, label) => {
    assert.ok(land(isl) > 350, label);
    assert.equal(isl.tiles.filter((t) => t === 'thorn').length, 0, label);
    assert.ok(hazards(isl) <= 4, label);
    assert.equal(tileAt(isl, isl.boss), 'ground', label);
  });
  for (const type of ['peddler', 'shrine']) {
    each(type, (isl, label) => {
      assert.ok(land(isl) < 230, label);
      assert.equal(hazards(isl), 0, label);
    });
  }
});
