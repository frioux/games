import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AFFIXES, FOES, GATES, TWISTS } from './content.js';
import { createState, newHero } from './engine.js';
import { digFloor, FLOORS } from './gen.js';

const SEEDS = 300;
const DEPTHS = Array.from({ length: FLOORS }, (_, n) => n + 1);
const boss = (depth) => depth === 5 || depth === 9;

const floors = [];
for (let n = 0; n < SEEDS; n++) for (const depth of DEPTHS) floors.push({ depth, seed: `gen${n}`, level: digFloor({ seed: `gen${n}`, depth }) });
const where = (f) => `${f.seed} floor ${f.depth}`;
const spot = (level, t) => t.y * level.w + t.x;

// Everywhere that can be walked to without breaking or pushing anything.
function reachable(level) {
  const solid = new Set(level.items.filter((i) => ['chest', 'cursed', 'barrel', 'brazier'].includes(i.kind)).map((i) => spot(level, i)));
  const seen = new Set([spot(level, level.start)]);
  for (const i of seen) {
    for (const j of [i - 1, i + 1, i - level.w, i + level.w]) if (['floor', 'spikes', 'stairs'].includes(level.tiles[j]) && !solid.has(j)) seen.add(j);
  }
  return seen;
}

function valid(level, what) {
  const { w, h, tiles, mobs, items, start, exits, oil } = level;
  assert.ok(w <= 11 && h <= 13, `${what} is ${w}x${h}`);
  assert.equal(tiles.length, w * h, what);
  assert.ok(tiles.every((t) => ['floor', 'wall', 'torch', 'stairs', 'spikes', 'pit', 'cracked'].includes(t)), what);
  tiles.forEach((t, i) => {
    if (i % w === 0 || i % w === w - 1 || i < w || i >= w * (h - 1)) assert.match(t, /wall|torch/, `${what} edge`);
  });
  assert.equal(tiles[spot(level, start)], 'floor', `${what} start`);
  const taken = new Set([spot(level, start)]);
  for (const thing of [...mobs, ...items]) {
    const i = spot(level, thing);
    assert.ok(!taken.has(i), `${what}: two things at ${thing.x},${thing.y}`);
    taken.add(i);
    assert.ok(['floor', 'spikes'].includes(tiles[i]), `${what}: ${thing.kind} in ${tiles[i]}`);
  }
  for (const m of mobs) assert.ok(FOES[m.kind] && (!m.affix || AFFIXES[m.affix]), `${what} ${m.kind}`);
  assert.ok(oil.every((i) => tiles[i] === 'floor'), `${what} oil`);
  assert.equal(exits.length, tiles.filter((t) => t === 'stairs').length, what);
  assert.ok(exits.every((e) => tiles[spot(level, e)] === 'stairs'), what);
}

test('every floor is well formed and fits a phone', () => {
  for (const f of floors) {
    valid(f.level, where(f));
    createState(f.level, newHero('keeper'));
  }
});

test('the exits and the gems can be walked to', () => {
  for (const f of floors) {
    const seen = reachable(f.level);
    assert.ok(f.level.exits.every((e) => seen.has(spot(f.level, e))), `${where(f)} exits`);
    if (!boss(f.depth)) assert.ok(f.level.items.filter((i) => i.kind === 'gem').every((i) => seen.has(spot(f.level, i))), `${where(f)} gems`);
  }
});

test('foes start at least four steps away, in sensible numbers', () => {
  for (const f of floors) {
    const { mobs, start } = f.level;
    // A mimic poses wherever the chest was, and does nothing until you come to it.
    const awake = mobs.filter((m) => m.kind !== 'mimic');
    assert.ok(awake.every((m) => Math.abs(m.x - start.x) + Math.abs(m.y - start.y) >= 4), where(f));
    if (boss(f.depth)) assert.equal(mobs.length, 1, where(f));
    else {
      assert.ok(awake.length >= 2 && awake.length <= 7 + Math.floor(f.depth / 2), `${where(f)}: ${awake.length} foes`);
      assert.ok(mobs.length - awake.length <= 1, where(f));
      assert.ok(mobs.every((m) => !FOES[m.kind].boss), where(f));
    }
  }
});

test('at least two set-ups that can finish a foe', () => {
  const deadly = ['wall', 'torch', 'cracked', 'pit', 'spikes'];
  for (const f of floors.filter((x) => !boss(x.depth))) {
    const { w, h, tiles, items } = f.level;
    let cells = 0;
    for (const y of h === 11 ? [2, 5] : [2, 5, 8]) {
      for (const x of w === 9 ? [1, 5] : [1, 4, 7]) {
        const inCell = (i) => i % w >= x && i % w < x + 3 && Math.floor(i / w) >= y && Math.floor(i / w) < y + 3;
        cells += tiles.some((t, i) => deadly.includes(t) && inCell(i)) || items.some((o) => ['barrel', 'brazier'].includes(o.kind) && inCell(spot(f.level, o)));
      }
    }
    assert.ok(cells >= 2, `${where(f)}: ${cells}`);
  }
});

test('the same arguments dig the same floor, and seeds differ', () => {
  for (const depth of DEPTHS) {
    for (const extra of [{}, { elite: true, tier: 3, extra: 2 }]) {
      assert.deepEqual(digFloor({ seed: 'twice', depth, ...extra }), digFloor({ seed: 'twice', depth, ...extra }));
    }
    const shapes = new Set(floors.filter((f) => f.depth === depth).map((f) => JSON.stringify([f.level.tiles, f.level.mobs])));
    assert.ok(shapes.size > (boss(depth) ? 100 : SEEDS * 0.99), `floor ${depth}: ${shapes.size} shapes`);
  }
});

test('rulers hold floors 5 and 9, sealed; only the last ends the run', () => {
  const rulers = { 5: new Set(), 9: new Set() };
  for (const f of floors) {
    const { level, depth } = f;
    assert.equal(level.sealed, boss(depth), where(f));
    assert.equal(level.final, depth === FLOORS, where(f));
    assert.equal(level.reward, depth === FLOORS ? null : depth === 5 ? 'rare' : 'boon', where(f));
    if (depth < FLOORS) assert.equal(level.exits.length, 2, where(f));
    if (boss(depth)) rulers[depth].add(level.mobs[0].kind);
  }
  assert.deepEqual([...rulers[5]].sort(), ['gaoler', 'queen']);
  assert.deepEqual([...rulers[9]].sort(), ['king', 'moth']);
});

test('the two gates differ, and the stop before the end is a mercy', () => {
  const met = new Set();
  for (const f of floors.filter((x) => x.depth < FLOORS)) {
    const [a, b] = f.level.exits.map((e) => e.gate);
    assert.ok(GATES[a] && GATES[b], where(f));
    assert.notEqual(a, b, where(f));
    met.add(a).add(b);
    if (f.depth === 1) assert.ok([a, b].includes('forge'), where(f));
    if (f.depth === 4) assert.ok(![a, b].includes('skull'), 'no champions before a ruler');
    if (f.depth === FLOORS - 1) assert.deepEqual([a, b].sort(), ['hearth', 'market']);
  }
  assert.deepEqual([...met].sort(), Object.keys(GATES).sort());
});

test('floors grow darker and twist', () => {
  const twists = new Set();
  for (const f of floors) {
    const { level, depth } = f;
    assert.equal(level.biome, depth <= 3 ? 'crypt' : depth <= 6 ? 'cavern' : 'ember', where(f));
    assert.equal(level.grit, depth > 5 ? 1 : 0, where(f));
    assert.ok(level.dusk > 30, where(f));
    if (boss(depth)) continue;
    if (depth === 1) assert.equal(level.twist, null, where(f));
    if (level.twist) twists.add(level.twist);
    assert.equal(level.light, level.twist === 'dark' ? 3 : 12, where(f));
  }
  assert.deepEqual([...twists].sort(), Object.keys(TWISTS).sort());
});

test('elite floors, tiers, extra foes and the pool change what they say', () => {
  const affixed = (l) => l.mobs.filter((m) => m.affix).length;
  const crew = (l) => l.mobs.filter((m) => m.kind !== 'mimic').length;
  for (let n = 0; n < 60; n++) {
    for (const depth of DEPTHS.filter((d) => !boss(d))) {
      const dig = (more) => digFloor({ seed: `more${n}`, depth, ...more });
      const plain = dig({});
      const late = (depth >= 6) + (depth >= 8);
      assert.equal(affixed(plain), late);
      const elite = dig({ elite: true });
      valid(elite, `elite ${n}/${depth}`);
      assert.equal(elite.reward, 'rare');
      assert.equal(affixed(elite), Math.min(2 + late, elite.mobs.length));
      assert.equal(crew(dig({ tier: 1 })), crew(plain) + 2, 'crowded');
      assert.equal(crew(dig({ extra: 2 })), crew(plain) + 2);
      assert.equal(affixed(dig({ tier: 2 })), late + (depth >= 3), 'champions');
      const worst = dig({ tier: 5, elite: true, extra: 2 });
      valid(worst, `worst ${n}/${depth}`);
      assert.equal(worst.tier, 5);
    }
  }
  assert.deepEqual(digFloor({ seed: 'pool', depth: 2, pool: ['edge'] }).pool, ['edge']);
});

test('no ground or loot is out of reach, but for what cracked stone hides', () => {
  const near = (l, i) => [i - 1, i + 1, i - l.w, i + l.w];
  for (const f of floors) {
    const l = f.level;
    const barrels = new Set(l.items.filter((i) => i.kind === 'barrel').map((i) => spot(l, i)));
    const seen = new Set([spot(l, l.start)]);
    for (const i of seen) for (const j of near(l, i)) if (['floor', 'spikes', 'stairs'].includes(l.tiles[j]) && !barrels.has(j)) seen.add(j);
    l.tiles.forEach((t, i) => {
      if (!['floor', 'spikes'].includes(t) || seen.has(i) || barrels.has(i)) return;
      assert.ok(near(l, i).some((j) => l.tiles[j] === 'cracked' && near(l, j).some((k) => seen.has(k))), `${where(f)} tile ${i}`);
    });
  }
});

test('every ambush is something that can be spawned', () => {
  for (const f of floors.filter((x) => !boss(x.depth))) assert.ok(f.level.ambush.length === 2 && f.level.ambush.every((k) => FOES[k]), where(f));
});
