import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, BOONS, carryOf, computeFov, createState, legalActions, makeRng, pathStep } from './engine.js';

const TILES = { '#': 'wall', T: 'torch', '.': 'floor', '+': 'door', L: 'locked', '>': 'stairs', '^': 'spikes', o: 'pit', '%': 'cracked' };
const MOBS = { s: 'slime', b: 'bat', k: 'skeleton', a: 'archer', r: 'ram', w: 'wisp', p: 'spark', m: 'mimic', K: 'king' };
const ITEMS = { '*': 'gem', h: 'heart', $: 'key', c: 'chest', S: 'shrine', P: 'potion' };

// A walled room drawn as rows; '@' is the hero. Every mob is awake unless `asleep`.
function room(rows, { loot, asleep, carry, ...extra } = {}) {
  const level = { seed: 'test', w: rows[0].length, h: rows.length, tiles: [], mobs: [], items: [], light: 12, ...extra };
  rows.join('').split('').forEach((char, i) => {
    const at = { x: i % level.w, y: Math.floor(i / level.w) };
    if (char === '@') level.start = at;
    if (MOBS[char]) level.mobs.push({ kind: MOBS[char], ...at });
    if (ITEMS[char]) level.items.push({ kind: ITEMS[char], ...at, ...(char === 'c' && { loot }) });
    level.tiles.push(TILES[char] ?? 'floor');
  });
  const state = createState(level, carry);
  if (!asleep) for (const m of state.mobs) m.awake = true;
  return state;
}

const MOVES = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
const step = (s, dir) => act(s, { type: 'move', dx: MOVES[dir][0], dy: MOVES[dir][1] });
const use = (s, item, dir) => act(s, { type: 'use', item, ...(dir && { dx: MOVES[dir][0], dy: MOVES[dir][1] }) });
const wait = (s) => act(s, { type: 'wait' });
const types = (events) => events.map((e) => e.type);
const spot = (e) => [e.x, e.y];
const threatened = (s, x, y) => s.threats.some((t) => t.x === x && t.y === y);
const withBoons = (...boons) => ({ carry: { boons } });

const corridor = (inside, options) => room(['#'.repeat(inside.length + 2), `#${inside}#`, '#'.repeat(inside.length + 2)], options);

test('rng is seeded by string', () => {
  const a = makeRng('x');
  const b = makeRng('x');
  assert.deepEqual([a.next(), a.int(10), a.pick([1, 2, 3])], [b.next(), b.int(10), b.pick([1, 2, 3])]);
  assert.notEqual(makeRng('x').next(), makeRng('y').next());
});

test('illegal actions cost nothing', () => {
  const s = corridor('@.');
  assert.deepEqual(step(s, 'up'), []);
  assert.deepEqual(use(s, 'potion'), []);
  assert.deepEqual(use(s, 'bomb', 'right'), []);
  assert.deepEqual(act(s, { type: 'move', dx: 1, dy: 1 }), []);
  assert.deepEqual(act(s, { type: 'boon', id: 'edge' }), []);
  assert.equal(s.turns, 0);
});

test('gems, hearts and stairs', () => {
  const s = corridor('@*h>');
  step(s, 'right');
  assert.deepEqual([s.gems, s.gemsGot, s.gemsTotal, s.score], [1, 1, 1, 10]);
  step(s, 'right');
  assert.equal(s.items.length, 1, 'a heart waits while health is full');
  assert.deepEqual(types(step(s, 'right')), ['move', 'floorDone']);
  assert.equal(s.status, 'floorDone');
  assert.deepEqual(legalActions(s), []);
});

test('doors block sight until opened, locks need a key', () => {
  const s = corridor('@$+.L.');
  assert.equal(s.visible[7 * 1 + 1], true);
  assert.equal(s.visible[s.w + 4], false);
  step(s, 'right');
  assert.equal(s.hero.keys, 1);
  assert.deepEqual(types(step(s, 'right')), ['open', 'move']);
  assert.equal(s.visible[s.w + 4], true);
  step(s, 'right');
  assert.deepEqual(types(step(s, 'right')), ['open']);
  assert.deepEqual([s.hero.x, s.hero.keys], [4, 0]);
  step(s, 'right');
  assert.equal(s.hero.x, 5);
});

test('field of view is symmetric and limited by the light', () => {
  const s = room(['#########', '#.......#', '#..#.#..#', '#@......#', '#.##....#', '#.......#', '#########'], { light: 3 });
  assert.equal(s.visible[s.w * 3 + 7], false);
  const open = s.tiles.map((t, i) => ({ t, x: i % s.w, y: Math.floor(i / s.w) })).filter((c) => c.t === 'floor');
  for (const a of open) {
    const from = computeFov(s, a.x, a.y, 9);
    for (const b of open) {
      assert.equal(from[b.y * s.w + b.x], computeFov(s, b.x, b.y, 9)[a.y * s.w + a.x], `${spot(a)} ${spot(b)}`);
    }
  }
  for (const [dx, dy] of Object.values(MOVES)) assert.ok(s.visible[(s.hero.y + dy) * s.w + s.hero.x + dx]);
});

test('spikes rise on a fixed beat and are announced', () => {
  const s = corridor('@^..');
  step(s, 'right');
  wait(s);
  assert.equal(s.spikesRise, true);
  assert.ok(threatened(s, 2, 1));
  const events = wait(s);
  assert.deepEqual(types(events), ['spikes', 'hurt']);
  assert.equal(s.hero.hp, 4);
  assert.equal(s.spikesUp, true);
  assert.deepEqual(wait(s).map((e) => e.up), [false]);
  assert.equal(s.spikesUp, false);
});

test('walking onto raised spikes hurts', () => {
  const s = corridor('@.^');
  wait(s);
  wait(s);
  wait(s);
  step(s, 'right');
  wait(s);
  wait(s);
  assert.equal(s.spikesUp, true);
  step(s, 'right');
  assert.equal(s.hero.hp, 4);
});

test('sleeping mobs wake on sight and act a turn later', () => {
  const s = room(['######', '#@+.k#', '######'].map((r) => r), { asleep: true });
  assert.equal(s.mobs[0].awake, false);
  const events = step(s, 'right');
  assert.ok(types(events).includes('wake'));
  assert.equal(s.mobs[0].x, 4);
  wait(s);
  assert.equal(s.mobs[0].x, 3);
});

test('skeletons chase, then strike; bumping kills them', () => {
  const s = corridor('@..k');
  wait(s);
  assert.equal(s.mobs[0].x, 3);
  wait(s);
  assert.equal(s.mobs[0].x, 2);
  const events = wait(s);
  assert.deepEqual(types(events), ['attack', 'hurt']);
  assert.equal(events[0].phase, 1);
  step(s, 'right');
  assert.equal(s.mobs[0].hp, 1);
  step(s, 'right');
  assert.equal(s.mobs.length, 0);
  assert.deepEqual([s.kills, s.score], [1, 5]);
});

test('slimes and wisps act every other turn', () => {
  const s = corridor('@....s');
  const xs = [1, 2, 3, 4].map(() => (wait(s), s.mobs[0].x));
  assert.deepEqual(xs, [5, 5, 4, 4]);
});

test('wisps drift through walls and can be struck inside them', () => {
  const s = room(['#####', '#@#w#', '#####']);
  wait(s);
  assert.equal(s.mobs[0].x, 2);
  step(s, 'right');
  assert.equal(s.mobs.length, 0);
});

test('bats cross pits to reach you', () => {
  const s = corridor('@oob');
  for (let i = 0; i < 20 && s.hero.hp === 5; i++) wait(s);
  assert.deepEqual([s.hero.hp, s.mobs[0].x], [4, 2]);
});

test('archers aim along a line, then fire', () => {
  const s = room(['#######', '#@...a#', '#.....#', '#######']);
  assert.ok(types(wait(s)).includes('telegraph'));
  assert.ok(threatened(s, 1, 1));
  const events = wait(s);
  assert.deepEqual(types(events), ['shoot', 'hurt']);
  assert.equal(s.hero.hp, 4);
  assert.equal(s.mobs[0].intent, null);
});

test('an arrow hits whoever is in the way', () => {
  const s = room(['#######', '#@...a#', '#.....#', '#######']);
  wait(s);
  s.mobs.push({ ...s.mobs[0], id: 99, kind: 'slime', x: 3, hp: 2, intent: null, rest: true });
  wait(s);
  assert.equal(s.hero.hp, 5);
  assert.equal(s.mobs.find((m) => m.id === 99).hp, 1);
});

test('rams charge, hurt for 2, and stun themselves on walls', () => {
  const s = room(['#######', '#@...r#', '#.....#', '#######']);
  wait(s);
  assert.ok(threatened(s, 1, 1));
  step(s, 'down');
  assert.deepEqual(spot(s.mobs[0]), [1, 1]);
  assert.equal(s.mobs[0].stun, 2);
  wait(s);
  wait(s);
  assert.deepEqual([s.mobs[0].stun, s.hero.hp], [0, 5]);

  const hit = corridor('@...r');
  wait(hit);
  wait(hit);
  assert.equal(hit.hero.hp, 3);
  assert.deepEqual([hit.mobs[0].x, hit.mobs[0].stun], [2, 0]);
});

test('sparks light a fuse, then burst and break cracked walls', () => {
  const s = room(['#######', '#..%..#', '#..p.@#', '#.....#', '#######']);
  wait(s);
  assert.equal(s.mobs[0].x, 4);
  wait(s);
  assert.equal(s.mobs[0].intent.type, 'blast');
  assert.ok(threatened(s, 5, 2) && threatened(s, 3, 1));
  const events = wait(s);
  assert.ok(types(events).includes('explode') && types(events).includes('destroy'));
  assert.equal(s.tiles[s.w + 3], 'floor');
  assert.deepEqual([s.hero.hp, s.mobs.length, s.kills], [3, 0, 0]);
});

test('an unlit spark dies quietly, a lit one detonates', () => {
  const quiet = corridor('@p');
  assert.ok(!types(step(quiet, 'right')).includes('explode'));
  const loud = corridor('@p');
  wait(loud);
  assert.ok(types(step(loud, 'right')).includes('explode'));
  assert.equal(loud.hero.hp, 3);
});

test('a mimic poses as a chest and telegraphs its bite', () => {
  const s = room(['#####', '#@.m#', '#...#', '#####']);
  wait(s);
  assert.deepEqual([s.mobs[0].hidden, s.mobs[0].x], [true, 3]);
  const events = step(s, 'right');
  assert.ok(types(events).includes('reveal') && types(events).includes('telegraph'));
  assert.ok(threatened(s, 2, 1));
  step(s, 'down');
  assert.equal(s.hero.hp, 5);
  wait(s);
  wait(s);
  wait(s);
  assert.ok(s.hero.hp < 5);
});

test('potion, knife, blink and frost', () => {
  const s = corridor('@..k', { carry: { hp: 1, inv: { potion: 1, knife: 1, blink: 1, frost: 1 } } });
  use(s, 'frost');
  assert.equal(s.mobs[0].frozen, 3);
  use(s, 'potion');
  assert.equal(s.hero.hp, 4);
  const events = use(s, 'knife', 'right');
  assert.equal(s.mobs.length, 0);
  assert.deepEqual(events.find((e) => e.type === 'throw').path.map((t) => t.x), [2, 3, 4]);
  assert.deepEqual(s.hero.inv, { potion: 0, bomb: 0, knife: 0, blink: 1, frost: 0 });
  use(s, 'blink', 'right');
  assert.equal(s.hero.x, 4);

  const over = corridor('@ooks..', { carry: { inv: { blink: 1 } } });
  use(over, 'blink', 'right');
  assert.equal(over.hero.x, 1, 'no free landing spot within reach');
  const past = corridor('@oks.', { carry: { inv: { blink: 1 } } });
  use(past, 'blink', 'right');
  assert.equal(past.hero.x, 5);
});

test('bombs stop at the first foe or wall and hurt everything nearby', () => {
  const s = room(['#########', '#@...ks%#', '#.......#', '#########'], { carry: { inv: { bomb: 2 } } });
  const events = use(s, 'bomb', 'right');
  assert.deepEqual(events.find((e) => e.type === 'explode').at, { x: 4, y: 1 });
  assert.equal(s.mobs.length, 1);
  assert.equal(s.hero.hp, 5);
  const close = corridor('@k', { carry: { inv: { bomb: 1 } } });
  use(close, 'bomb', 'right');
  assert.equal(close.hero.hp, 3);
});

test('chests hand out loot', () => {
  const s = corridor('@c', { loot: 'bomb' });
  assert.deepEqual(types(step(s, 'right')), ['open']);
  assert.deepEqual([s.hero.inv.bomb, s.hero.x, s.items.length], [1, 1, 0]);
  const gems = corridor('@c', { loot: 'gems' });
  step(gems, 'right');
  assert.deepEqual([gems.gems, gems.gemsGot, gems.score], [3, 0, 30]);
  const key = corridor('@c', { loot: 'key' });
  step(key, 'right');
  assert.equal(key.hero.keys, 1);
});

test('a shrine offers three boons, and choosing costs no time', () => {
  const s = corridor('@S.');
  const offer = step(s, 'right').find((e) => e.type === 'boonOffer');
  assert.equal(new Set(offer.choices).size, 3);
  assert.equal(s.status, 'choosing');
  assert.deepEqual(wait(s), []);
  assert.deepEqual(legalActions(s), offer.choices.map((id) => ({ type: 'boon', id })));
  act(s, { type: 'boon', id: offer.choices[0] });
  assert.deepEqual([s.status, s.hero.boons, s.turns], ['play', [offer.choices[0]], 0]);
});

test('every boon has a name and a line of text', () => {
  assert.equal(Object.keys(BOONS).length, 12);
  for (const boon of Object.values(BOONS)) assert.ok(boon.name && boon.text);
});

function choose(s, id) {
  s.status = 'choosing';
  s.choices = [id];
  act(s, { type: 'boon', id });
}

test('boons that change the hero', () => {
  const s = corridor('@.', { carry: { hp: 2 } });
  const light = s.hero.light;
  for (const id of ['hearty', 'edge', 'bright', 'aegis', 'bombbag']) choose(s, id);
  assert.deepEqual([s.hero.hp, s.hero.maxHp, s.hero.atk, s.hero.light, s.hero.shield, s.hero.inv.bomb], [6, 6, 2, light + 2, true, 1]);
  const carry = carryOf(s);
  const next = corridor('@.', { carry });
  assert.deepEqual([next.hero.inv.bomb, next.hero.shield, next.hero.atk], [2, true, 2]);
});

test('aegis blocks one hit and thorns bite back', () => {
  const s = corridor('@k', withBoons('aegis', 'thorns'));
  assert.ok(types(wait(s)).includes('block'));
  assert.equal(s.hero.hp, 5);
  assert.equal(s.mobs[0].hp, 1);
  wait(s);
  assert.deepEqual([s.hero.hp, s.mobs.length], [4, 0]);
});

test('lunge strikes from two tiles away, cleave hits all neighbours', () => {
  const s = corridor('@.k', withBoons('lunge'));
  step(s, 'right');
  assert.deepEqual([s.hero.x, s.mobs[0].hp], [2, 1]);
  const wide = room(['#####', '#.k.#', '#k@.#', '#####'], withBoons('cleave'));
  step(wide, 'up');
  assert.deepEqual(wide.mobs.map((m) => m.hp), [1, 1]);
});

test('leech heals every fifth kill', () => {
  const s = corridor('@s', { carry: { hp: 3, atk: 2, boons: ['leech'], leech: 4 } });
  step(s, 'right');
  assert.equal(s.hero.hp, 4);
});

test('magnet pulls gems in', () => {
  const s = corridor('@..*', withBoons('magnet'));
  step(s, 'right');
  assert.equal(s.gems, 1);
});

test('quickstep freezes the world every sixth turn', () => {
  const s = corridor('@.....k', withBoons('quick'));
  s.mobs[0].frozen = 9;
  for (let i = 0; i < 5; i++) wait(s);
  assert.equal(s.quickReady, true);
  assert.deepEqual(types(wait(s)), ['quick']);
  assert.deepEqual([s.turns, s.tick], [6, 5]);
});

test('death, and the phoenix that prevents it once', () => {
  const s = corridor('@k', { carry: { hp: 1 } });
  const events = wait(s);
  assert.ok(types(events).includes('dead'));
  assert.equal(s.status, 'dead');
  assert.deepEqual(wait(s), []);
  const risen = corridor('@k', { carry: { hp: 1, boons: ['phoenix'] } });
  assert.ok(types(wait(risen)).includes('revive'));
  assert.deepEqual([risen.hero.hp, risen.status], [2, 'play']);
  wait(risen);
  wait(risen);
  assert.equal(risen.status, 'dead');
});

test('the king slams in telegraphed patterns, summons, and ends the run when slain', () => {
  const rows = ['#########', '#.......#', '#.......#', '#...K...#', '#.......#', '#.......#', '#...@...#', '#########'];
  const s = room(rows, { carry: { hp: 30, maxHp: 30 } });
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    const threats = s.threats.filter((t) => t.source === 'slam');
    const hp = s.hero.hp;
    const events = wait(s);
    for (const e of events) seen.add(e.type);
    if (events.some((e) => e.type === 'hurt' && e.id === 0 && e.by === 'slam')) {
      assert.ok(threats.some((t) => t.x === s.hero.x && t.y === s.hero.y), 'slams only hit painted tiles ');
      assert.ok(s.hero.hp < hp);
    }
  }
  for (const type of ['telegraph', 'slam', 'spawn']) assert.ok(seen.has(type), type);
  assert.ok(s.mobs.length <= 5);
  const king = s.mobs.find((m) => m.kind === 'king');
  king.hp = 1;
  Object.assign(s.hero, { x: king.x, y: king.y + 1 });
  s.mobs = [king];
  assert.ok(types(step(s, 'up')).includes('win'));
  assert.equal(s.status, 'won');
});

test('pathStep walks seen tiles and refuses unsafe first steps', () => {
  const s = room(['#######', '#@...>#', '#.###.#', '#.....#', '#######']);
  assert.equal(pathStep(s, 5, 3), null, 'unseen');
  s.seen.fill(true);
  assert.deepEqual(pathStep(s, 5, 1), { dx: 1, dy: 0 });
  assert.equal(pathStep(s, 1, 1), null);
  assert.equal(pathStep(s, 0, 40), null);
  s.threats = [{ x: 2, y: 1 }];
  assert.deepEqual(pathStep(s, 5, 1), { dx: 0, dy: 1 });
});
