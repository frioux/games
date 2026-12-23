import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOONS, FOES } from './content.js';
import { act, createState, foresee, isHeavy, isLegal, legalActions, pathStep, preview, rerollCost, skillCost, SKIP_GEMS } from './engine.js';
import { fly } from './pilot.js';
import { canTake, play, runActions, startRun } from './run.js';

// ---------------------------------------------------------------- tiny levels drawn in ASCII

const TILE = { '#': 'wall', T: 'torch', '.': 'floor', '+': 'door', L: 'locked', '>': 'stairs', '^': 'spikes', o: 'pit', '%': 'cracked' };
const MOB = {
  s: 'slime', b: 'bat', k: 'skeleton', a: 'archer', r: 'ram', w: 'wisp', p: 'spark', m: 'mimic', d: 'shield', l: 'mole', e: 'beetle',
  i: 'imp', x: 'hexer', n: 'bonecaller', y: 'bones', u: 'brute', j: 'slimelet', Q: 'queen', G: 'gaoler', K: 'king', M: 'moth',
};
const ITEM = { '*': 'gem', h: 'heart', $: 'key', c: 'chest', C: 'cursed', H: 'hoard', B: 'barrel', F: 'brazier', P: 'potion' };

const R = { dx: 1, dy: 0 };
const L = { dx: -1, dy: 0 };
const U = { dx: 0, dy: -1 };
const D = { dx: 0, dy: 1 };

/**
 * `@` is the hero, `~` oil, letters are foes (row by row). Unless `awake`, foes are dummies that sleep through
 * anything, so only what a test tells them to do happens. The hero is of no particular kind, so no knack gets in the way.
 */
function make(rows, { hero = {}, awake = false, ...level } = {}) {
  const w = rows[0].length;
  const plan = { seed: 'test', w, h: rows.length, tiles: [], oil: [], mobs: [], items: [], ...level };
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    plan.tiles.push(TILE[ch] ?? 'floor');
    if (ch === '@') plan.start = { x, y };
    if (ch === '~') plan.oil.push(y * w + x);
    if (MOB[ch]) plan.mobs.push({ kind: MOB[ch], x, y });
    if (ITEM[ch]) plan.items.push({ kind: ITEM[ch], x, y });
  }));
  const s = createState(plan, { kind: 'tester', hp: 6, maxHp: 6, atk: 1, gems: 0, ember: 3, maxEmber: 5, skills: [], boons: [], fell: 0, blows: 0, cast: 0, ...hero });
  if (!awake) s.mobs.forEach(dummy);
  return s;
}
const dummy = (m) => Object.defineProperty(m, 'awake', { get: () => false, set() {}, enumerable: true });

const foe = (s, kind, n = 0) => s.mobs.filter((m) => m.kind === kind)[n];
const tough = (...mobs) => mobs.forEach((m) => Object.assign(m, { hp: 30, maxHp: 30 }));
const at = (e) => [e.x, e.y];
const i = (s, x, y) => y * s.w + x;
const move = (s, dir) => act(s, { type: 'move', ...dir });
const wait = (s) => act(s, { type: 'wait' });
const skill = (s, dir, slot = 0) => act(s, { type: 'skill', slot, ...dir });
const use = (s, item, dir) => act(s, { type: 'use', item, ...dir });
const found = (events, type) => events.filter((e) => e.type === type);
const one = (events, type) => found(events, type)[0];
const item = (s, kind) => s.items.find((o) => o.kind === kind);
// Set a blow up by hand: the foe strikes on the next turn that passes.
const intend = (m, type, more) => { m.intent = { type, ...more }; };

const HALL = [
  '#########',
  '#.......#',
  '#.......#',
  '#.......#',
  '#########',
];
// The same hall with things put on it: {'x,y': char}.
const hall = (put) => HALL.map((row, y) => [...row].map((ch, x) => put[`${x},${y}`] ?? ch).join(''));

// ---------------------------------------------------------------- the hero's blow

test('a bump shoves first and then hurts', () => {
  const s = make(['#######', '#@s...#', '#######']);
  tough(foe(s, 'slime'));
  const events = move(s, R);
  assert.deepEqual(at(foe(s, 'slime')), [3, 1]);
  assert.equal(foe(s, 'slime').hp, 29);
  assert.ok(events.findIndex((e) => e.type === 'move') < events.findIndex((e) => e.type === 'hurt'));
  assert.deepEqual(at(s.hero), [1, 1], 'the hero stays put');
});

test('shoved into a wall, a foe, or a thing', () => {
  const wall = make(['####', '#@s#', '####']);
  tough(foe(wall, 'slime'));
  assert.equal(one(move(wall, R), 'crash').into, 'wall');
  assert.equal(foe(wall, 'slime').hp, 28, '1 for the crash, 1 for the blow');

  const two = make(['######', '#@ss.#', '######']);
  tough(...two.mobs);
  assert.equal(one(move(two, R), 'crash').into, 'mob');
  assert.deepEqual(two.mobs.map((m) => m.hp), [28, 29]);
  assert.deepEqual(two.mobs.map((m) => m.x), [2, 3]);

  const chest = make(['######', '#@sc.#', '######']);
  tough(foe(chest, 'slime'));
  assert.equal(one(move(chest, R), 'crash').into, 'thing');
  assert.equal(foe(chest, 'slime').hp, 28);
  assert.ok(item(chest, 'chest'));
});

test('shoved into a pit, spikes, cracked stone, a barrel or a brazier', () => {
  const pit = make(['#####', '#@so#', '#####']);
  tough(foe(pit, 'slime'));
  const fell = move(pit, R);
  assert.equal(pit.mobs.length, 0);
  assert.equal(one(fell, 'die').by, 'pit');

  const spikes = make(['######', '#@s^.#', '######']);
  tough(foe(spikes, 'slime'));
  move(spikes, R);
  assert.equal(foe(spikes, 'slime').hp, 27, '2 from the spikes, 1 from the blow');

  const cracked = make(['#####', '#@s%#', '#####']);
  tough(foe(cracked, 'slime'));
  move(cracked, R);
  assert.equal(cracked.tiles[i(cracked, 3, 1)], 'floor');
  assert.equal(foe(cracked, 'slime').hp, 28);

  const barrel = make(['#######', '#@sB..#', '#######']);
  tough(foe(barrel, 'slime'));
  assert.ok(one(move(barrel, R), 'explode'));
  assert.equal(item(barrel, 'barrel'), undefined);
  assert.equal(foe(barrel, 'slime').hp, 30 - 1 - 2 - 1, 'crash, blast, blow');

  const brazier = make(['######', '#@sF.#', '######']);
  tough(foe(brazier, 'slime'));
  assert.ok(one(move(brazier, R), 'ignite'));
  assert.ok(item(brazier, 'brazier'));
});

test('heavy foes only budge while stunned or frozen', () => {
  const s = make(['#######', '#@u...#', '#######']);
  const brute = foe(s, 'brute');
  assert.ok(isHeavy(brute));
  assert.ok(one(move(s, R), 'heavy'));
  assert.deepEqual(at(brute), [2, 1]);
  assert.equal(brute.hp, 4);
  brute.stun = 1;
  assert.ok(!isHeavy(brute));
  move(s, R);
  assert.deepEqual(at(brute), [3, 1]);
  brute.stun = 0;
  brute.frozen = 2;
  assert.ok(!isHeavy(brute));
});

test('a frozen foe slides until something stops it', () => {
  const s = make(['########', '#@s....#', '########']);
  tough(foe(s, 'slime'));
  foe(s, 'slime').frozen = 3;
  move(s, R);
  assert.deepEqual(at(foe(s, 'slime')), [6, 1]);
  assert.equal(foe(s, 'slime').hp, 28);
});

// ---------------------------------------------------------------- telegraphed blows fall on friends too

test('friendly fire: strike and bite', () => {
  for (const [char, type] of [['k', 'strike'], ['m', 'bite']]) {
    const s = make(['######', `#${char}s..#`, '#...@#', '######']);
    const attacker = s.mobs[0];
    attacker.hidden = false;
    tough(foe(s, 'slime'));
    intend(attacker, type, R);
    const events = wait(s);
    assert.equal(foe(s, 'slime').hp, 28, type);
    assert.equal(one(events, 'hurt').by, 'foe', type);
  }
});

test('friendly fire: an arrow hits whoever comes first', () => {
  const s = make(['########', '#a..ss.#', '#.....@#', '########']);
  tough(...s.mobs);
  intend(foe(s, 'archer'), 'arrow', R);
  const events = wait(s);
  assert.deepEqual(s.mobs.slice(1).map((m) => m.hp), [28, 30]);
  assert.equal(one(events, 'shoot').path.length, 3);
});

test('friendly fire: a charge runs up to the first one and bowls it over', () => {
  const s = make(['#########', '#r..s...#', '#......@#', '#########']);
  tough(...s.mobs);
  intend(foe(s, 'ram'), 'charge', R);
  wait(s);
  assert.deepEqual(at(foe(s, 'ram')), [3, 1]);
  assert.deepEqual(at(foe(s, 'slime')), [6, 1], 'pushed 2');
  assert.equal(foe(s, 'slime').hp, 28);
});

test('friendly fire: a spark goes off and shoves outward', () => {
  const s = make(hall({ '3,2': 'p', '4,2': 's', '2,1': 's', '7,3': '@' }));
  tough(...s.mobs.filter((m) => m.kind === 'slime'));
  intend(foe(s, 'spark'), 'blast');
  const events = wait(s);
  assert.equal(foe(s, 'spark'), undefined);
  assert.deepEqual(at(foe(s, 'slime', 1)), [5, 2]);
  assert.equal(foe(s, 'slime', 1).hp, 28);
  assert.deepEqual(at(foe(s, 'slime', 0)), [2, 1], 'shoved diagonally, into the wall');
  assert.equal(foe(s, 'slime', 0).hp, 27);
  assert.equal(s.kills, 0, 'a spark that goes off is nobody\'s kill');
  assert.equal(one(events, 'die').by, 'fuse');
});

test('friendly fire: a wide swing sends foes flying', () => {
  const s = make(hall({ '2,2': 'u', '3,1': 's', '3,2': 's', '3,3': 's', '1,1': '@' }));
  tough(...s.mobs.filter((m) => m.kind === 'slime'));
  intend(foe(s, 'brute'), 'sweep', R);
  wait(s);
  assert.deepEqual(s.mobs.filter((m) => m.kind === 'slime').map((m) => [m.x, m.y, m.hp]).sort(), [[5, 1, 28], [5, 2, 28], [5, 3, 28]]);
});

test('friendly fire: the chain drags in what it catches', () => {
  const s = make(['#########', '#G...s..#', '#......@#', '#########']);
  tough(foe(s, 'slime'));
  intend(foe(s, 'gaoler'), 'chain', R);
  const events = wait(s);
  assert.deepEqual(at(foe(s, 'slime')), [2, 1]);
  assert.equal(foe(s, 'slime').hp, 28);
  assert.ok(one(events, 'chain'));
});

test('friendly fire: the wind shoves three lanes, her own brood included', () => {
  const s = make(hall({ '1,2': 'M', '3,1': 's', '3,2': 's', '3,3': 's', '1,1': '@' }));
  intend(foe(s, 'moth'), 'gust', { ...R, reach: 1 });
  wait(s);
  assert.deepEqual(s.mobs.filter((m) => m.kind === 'slime').map(at).sort(), [[6, 1], [6, 2], [6, 3]]);
  assert.deepEqual(at(s.hero), [1, 1], 'beside her is out of the wind');
});

test('friendly fire: a dive bowls through and ends dazed at the far wall', () => {
  const s = make(['#########', '#M.s.s..#', '#......@#', '#########']);
  tough(...s.mobs);
  intend(foe(s, 'moth'), 'dive', { ...R, reach: 0 });
  wait(s);
  assert.deepEqual(s.mobs.slice(1).map((m) => [m.x, m.hp]).sort(), [[4, 28], [6, 28]]);
  assert.deepEqual(at(foe(s, 'moth')), [7, 1]);
  assert.ok(foe(s, 'moth').stun > 0);
});

test('friendly fire: lobbed fire takes hold of whoever stands there', () => {
  const s = make(['######', '#i.s.#', '#...@#', '######']);
  tough(foe(s, 'slime'));
  intend(foe(s, 'imp'), 'lob', { tiles: [{ x: 3, y: 1 }] });
  const events = wait(s);
  assert.ok(one(events, 'ignite'));
  assert.equal(foe(s, 'slime').hp, 29);
});

test('friendly fire: erupting under a foe hurts it and tosses it aside', () => {
  const s = make(hall({ '1,1': 'l', '4,2': 's', '7,3': '@' }));
  tough(...s.mobs);
  Object.assign(foe(s, 'mole'), { dug: true });
  intend(foe(s, 'mole'), 'erupt', { tiles: [{ x: 4, y: 2 }] });
  wait(s);
  assert.equal(foe(s, 'slime').hp, 28);
  assert.notDeepEqual(at(foe(s, 'slime')), [4, 2]);
  assert.deepEqual(at(foe(s, 'mole')), [4, 2]);
  assert.equal(foe(s, 'mole').dug, false);
});

test('friendly fire: nothing rises from a mark that is stood on', () => {
  const s = make(['######', '#n.s.#', '#...@#', '######']);
  intend(foe(s, 'bonecaller'), 'raise', { tiles: [{ x: 3, y: 1 }] });
  const events = wait(s);
  assert.ok(one(events, 'fade'));
  assert.equal(s.mobs.length, 2);
});

test('friendly fire: Mother Slime lands on her children', () => {
  const s = make(hall({ '1,1': 'Q', '5,2': 's', '7,3': '@' }));
  tough(foe(s, 'slime'));
  const target = { x: 5, y: 2 };
  intend(foe(s, 'queen'), 'leap', { at: target, tiles: [target, { x: 4, y: 2 }] });
  wait(s);
  assert.equal(foe(s, 'slime').hp, 28);
  assert.deepEqual(at(foe(s, 'slime')), [5, 2], 'dead centre: nowhere to push');
  assert.deepEqual(at(foe(s, 'queen')), [4, 2]);
});

test('friendly fire: the King slams his own', () => {
  const s = make(['######', '#Ks..#', '#...@#', '######']);
  tough(foe(s, 'slime'));
  intend(foe(s, 'king'), 'slam', { tiles: [{ x: 2, y: 1 }] });
  wait(s);
  assert.equal(foe(s, 'slime').hp, 28);
});

// ---------------------------------------------------------------- warnings

test('every blow shows a turn ahead, and a big one two', () => {
  const s = make(['#####', '#k.@#', '#####'], { awake: true });
  wait(s);
  assert.equal(foe(s, 'skeleton').intent.type, 'strike');
  assert.equal(s.hero.hp, 6);
  assert.deepEqual(s.threats.map((t) => [t.x, t.y, t.damage, t.wait]), [[3, 1, 1, 0]]);
  wait(s);
  assert.equal(s.hero.hp, 5);
  assert.ok(foe(s, 'skeleton').intent, 'relentless: it raises its sword again at once');

  const far = make(['########', '#i...@.#', '########'], { awake: true });
  wait(far);
  assert.equal(foe(far, 'imp').intent.type, 'lob');
  assert.ok(far.threats.length && far.threats.every((t) => t.wait === 1));
  wait(far);
  assert.equal(far.fire.every((n) => n === 0), true);
  assert.ok(far.threats.every((t) => t.wait === 0));
  wait(far);
  assert.ok(far.fire[i(far, 5, 1)] > 0);
  assert.equal(far.hero.hp, 5);
});

test('some blows move with a shoved foe, others stay on their tiles', () => {
  const s = make(hall({ '2,2': '@', '3,2': 'k', '4,3': 's' }));
  tough(...s.mobs);
  intend(foe(s, 'skeleton'), 'strike', D);
  move(s, R);
  assert.equal(foe(s, 'slime').hp, 28, 'the strike went along with the skeleton');

  const lob = make(hall({ '2,2': '@', '3,2': 'i', '3,3': 's' }));
  tough(...lob.mobs);
  intend(foe(lob, 'imp'), 'lob', { tiles: [{ x: 3, y: 3 }] });
  const events = move(lob, R);
  assert.deepEqual(one(events, 'fire').tiles, [{ x: 3, y: 3 }]);
});

test('a stun or a freeze calls a blow off', () => {
  const s = make(['#####', '#k.@#', '#####'], { hero: { inv: { frost: 1 } } });
  intend(foe(s, 'skeleton'), 'strike', R);
  use(s, 'frost');
  assert.equal(foe(s, 'skeleton').intent, null);
  assert.equal(s.hero.hp, 6);
});

// ---------------------------------------------------------------- the shield, and the rest of the bestiary

test('a shieldbearer is only shoved from the front', () => {
  const s = make(hall({ '2,2': '@', '3,2': 'd' }));
  const bearer = foe(s, 'shield');
  bearer.face = L;
  const events = move(s, R);
  assert.ok(one(events, 'clang'));
  assert.equal(bearer.hp, 2);
  assert.deepEqual(at(bearer), [4, 2]);

  const behind = make(hall({ '2,2': '@', '3,2': 'd' }));
  foe(behind, 'shield').face = R;
  move(behind, R);
  assert.equal(foe(behind, 'shield').hp, 1);

  const wall = make(['####', '#@d#', '####']);
  foe(wall, 'shield').face = L;
  move(wall, R);
  assert.equal(foe(wall, 'shield').hp, 1, 'the wall gets it, the blade does not');

  const bolt = make(['######', '#@.d.#', '######'], { hero: { skills: [{ id: 'bolt' }] } });
  foe(bolt, 'shield').face = L;
  skill(bolt, R);
  assert.ok(!foe(bolt, 'shield') || foe(bolt, 'shield').hp < 2);
});

test('slimes and brutes only act every other turn', () => {
  const s = make(['########', '#s....@#', '########'], { awake: true });
  const xs = [1, 2, 3, 4].map(() => { wait(s); return foe(s, 'slime').x; });
  assert.deepEqual(xs, [2, 2, 3, 3]);
  const brute = make(['########', '#u....@#', '########'], { awake: true });
  assert.deepEqual([1, 2, 3].map(() => { wait(brute); return foe(brute, 'brute').x; }), [2, 2, 3]);
});

test('a bat crosses pits to get to you', () => {
  const s = make(['#######', '#boo.@#', '#######'], { awake: true });
  wait(s);
  assert.equal(s.tiles[i(s, ...at(foe(s, 'bat')))], 'pit');
  wait(s);
  wait(s);
  assert.equal(foe(s, 'bat').intent.type, 'strike');
  assert.equal(foe(s, 'bat').x, 4);
});

test('an archer aims, fires, and pauses', () => {
  const s = make(['########', '#a....@#', '########'], { awake: true });
  wait(s);
  assert.equal(foe(s, 'archer').intent.type, 'arrow');
  wait(s);
  assert.equal(s.hero.hp, 5);
  assert.equal(foe(s, 'archer').intent, null);
  wait(s);
  assert.equal(foe(s, 'archer').intent, null, 'reloading');
  wait(s);
  assert.equal(foe(s, 'archer').intent.type, 'arrow');
});

test('a ram stuns itself on a wall and can be led into a pit', () => {
  const s = make(['######', '#r...#', '#@...#', '######']);
  intend(foe(s, 'ram'), 'charge', R);
  wait(s);
  assert.deepEqual(at(foe(s, 'ram')), [4, 1]);
  assert.ok(foe(s, 'ram').stun > 0);

  const pit = make(['######', '#r..o#', '#@...#', '######']);
  intend(foe(pit, 'ram'), 'charge', R);
  const events = wait(pit);
  assert.equal(pit.mobs.length, 0);
  assert.equal(one(events, 'die').by, 'pit');

  const hit = make(['#######', '#r.@..#', '#######'], { awake: true });
  wait(hit);
  assert.equal(foe(hit, 'ram').intent.type, 'charge');
  wait(hit);
  assert.equal(hit.hero.hp, 4);
  assert.deepEqual(at(hit.hero), [5, 1], 'bowled 2 along');
});

test('a wisp drifts through walls and snuffs an ember', () => {
  const s = make(['#####', '#w#@#', '#...#', '#####'], { awake: true });
  s.mobs[0].x = 2;
  s.mobs[0].y = 2;
  s.mobs[0].awake = true;
  wait(s);
  assert.equal(foe(s, 'wisp').intent.type, 'strike');
  wait(s);
  assert.equal(s.hero.hp, 5);
  assert.equal(s.hero.ember, 2);

  const through = make(['#######', '#w.#.@#', '#######'], { awake: true });
  foe(through, 'wisp').awake = true;
  for (let n = 0; n < 3; n++) wait(through);
  assert.equal(foe(through, 'wisp').x, 3);
  assert.equal(through.tiles[i(through, 3, 1)], 'wall');
});

test('a spark lights its fuse beside you, then goes off', () => {
  const s = make(['#######', '#p.@..#', '#######'], { awake: true });
  wait(s);
  assert.equal(foe(s, 'spark').intent.type, 'blast');
  assert.equal(s.hero.hp, 6);
  wait(s);
  assert.equal(s.hero.hp, 4);
  assert.equal(s.mobs.length, 0);
});

test('a spark shoved away takes its blast with it, and one killed by you still explodes', () => {
  const s = make(['########', '#.@p.s.#', '########']);
  tough(foe(s, 'slime'));
  Object.assign(foe(s, 'spark'), { hp: 1 });
  intend(foe(s, 'spark'), 'blast');
  const events = move(s, R);
  assert.ok(one(events, 'explode'));
  assert.equal(one(events, 'explode').at.x, 4);
  assert.ok(foe(s, 'slime').hp < 30);
});

test('a mimic poses as a chest until you stand beside it', () => {
  const s = make(['######', '#@.m.#', '######'], { awake: true, sealed: true });
  const mimic = foe(s, 'mimic');
  assert.ok(mimic.hidden);
  wait(s);
  assert.deepEqual(at(mimic), [3, 1]);
  assert.ok(one(move(s, R), 'reveal'));
  assert.ok(!mimic.hidden);
  assert.equal(mimic.intent.type, 'bite');
  wait(s);
  assert.equal(s.hero.hp, 4);
});

test('a knife flies over a burrower', () => {
  const s = make(['########', '#@.l.s.#', '########'], { hero: { inv: { knife: 1 } } });
  foe(s, 'mole').dug = true;
  use(s, 'knife', R);
  assert.equal(foe(s, 'mole').hp, foe(s, 'mole').maxHp);
  assert.ok(!foe(s, 'slime') || foe(s, 'slime').hp < foe(s, 'slime').maxHp);
});

test('a burrower is out of reach while dug, and comes up where you stood', () => {
  const s = make(['#######', '#l..@.#', '#.....#', '#######'], { awake: true, hero: { inv: { frost: 1 }, skills: [{ id: 'flare' }] } });
  const events = wait(s);
  assert.ok(one(events, 'dig'));
  const mole = foe(s, 'mole');
  assert.ok(mole.dug);
  assert.deepEqual(mole.intent.tiles, [{ x: 4, y: 1 }]);
  assert.equal(isLegal(s, { type: 'use', item: 'frost' }), false);
  assert.equal(isLegal(s, { type: 'skill', slot: 0 }), false);
  move(s, D);
  assert.equal(s.hero.hp, 6, 'gone before it surfaced');
  assert.deepEqual(at(mole), [4, 1]);
  assert.equal(mole.dug, false);

  const stay = make(['#######', '#l..@.#', '#.....#', '#######'], { awake: true });
  wait(stay);
  wait(stay);
  assert.equal(stay.hero.hp, 5);
  assert.deepEqual(at(foe(stay, 'mole')), [4, 1]);
  assert.notDeepEqual(at(stay.hero), [4, 1]);
});

test('an oil beetle leaves oil where it walks', () => {
  const s = make(['########', '#e....@#', '########'], { awake: true });
  wait(s);
  assert.equal(s.oil[i(s, 1, 1)], true);
  assert.equal(foe(s, 'beetle').x, 2);
});

test('a hexer wards a friend against the next blow', () => {
  const s = make(['########', '#x.s..@#', '########'], { awake: true });
  s.mobs[1].awake = false;
  const events = wait(s);
  assert.equal(one(events, 'ward').from, foe(s, 'hexer').id);
  const slime = foe(s, 'slime');
  assert.equal(slime.ward, 1);
  const bolt = make(['######', '#@s..#', '######']);
  foe(bolt, 'slime').ward = 1;
  const blocked = move(bolt, R);
  assert.ok(one(blocked, 'block'));
  assert.equal(foe(bolt, 'slime').hp, 2);
  assert.equal(foe(bolt, 'slime').ward, 0);
});

test('a bonecaller raises bones from a mark', () => {
  const s = make(['#########', '#n.....@#', '#.......#', '#########'], { awake: true });
  wait(s);
  const caller = foe(s, 'bonecaller');
  assert.equal(caller.intent.type, 'raise');
  assert.equal(s.threats[0].damage, 0);
  const events = wait(s);
  assert.equal(one(events, 'spawn').kind, 'bones');
  assert.equal(foe(s, 'bones').hp, 1);
});

test('Mother Slime sheds a slimelet at every wound, up to a crowd of six', () => {
  const s = make(hall({ '2,2': '@', '3,2': 'Q' }));
  const events = move(s, R);
  assert.equal(one(events, 'spawn').kind, 'slimelet');
  for (let n = 0; n < 8; n++) move(s, { dx: Math.sign(foe(s, 'queen').x - s.hero.x), dy: 0 });
  assert.equal(s.mobs.length, 6);
});

test('the Gaoler drags you in, and a chain in a pillar holds him fast', () => {
  const s = make(['########', '#G....@#', '########'], { awake: true });
  wait(s);
  assert.equal(foe(s, 'gaoler').intent.type, 'chain');
  wait(s);
  assert.equal(s.hero.hp, 5);
  assert.deepEqual(at(s.hero), [2, 1]);

  const pillar = make(['######', '#G..##', '#@...#', '######']);
  intend(foe(pillar, 'gaoler'), 'chain', R);
  wait(pillar);
  assert.ok(foe(pillar, 'gaoler').stun > 0);
});

test('the Cinder King slams in patterns, then can be shoved while he catches his breath', () => {
  const s = make(['#########', '#.......#', '#.......#', '#...K...#', '#.......#', '#.......#', '#......@#', '#########'], { awake: true, hero: { hp: 50, maxHp: 50 } });
  const king = foe(s, 'king');
  const seen = new Set();
  let shovable = false;
  for (let n = 0; n < 40 && !(shovable && seen.has('slam') && s.mobs.length > 1); n++) {
    wait(s);
    if (king.intent) seen.add(king.intent.type);
    if (king.stun > 0) shovable = !isHeavy(king);
  }
  assert.ok(seen.has('slam'));
  assert.ok(shovable);
  assert.ok(s.mobs.length > 1, 'he calls up company');
});

test('the Dusk Moth blows, dives and calls her brood', () => {
  const s = make(['#########', '#.......#', '#...M...#', '#.......#', '#.......#', '#.......#', '#......@#', '#########'], { awake: true, hero: { hp: 50, maxHp: 50 } });
  const seen = new Set();
  for (let n = 0; n < 20; n++) {
    const moth = foe(s, 'moth');
    wait(s);
    if (moth.intent) seen.add(moth.intent.type);
  }
  assert.deepEqual([...seen].sort(), ['dive', 'gust']);
  assert.ok(s.mobs.length > 1);
});

// ---------------------------------------------------------------- elites and toughness

const elite = (rows, affix, more = {}) => {
  const s = make(rows, more);
  const level = { seed: 'test', w: s.w, h: s.h, tiles: s.tiles, items: [], start: { x: s.hero.x, y: s.hero.y }, mobs: s.mobs.map((m) => ({ kind: m.kind, x: m.x, y: m.y, affix })) };
  const out = createState(level, { ...s.hero, ...more.hero });
  if (!more.awake) out.mobs.forEach(dummy);
  return out;
};

test('elite: swift moves twice', () => {
  const s = elite(['#########', '#k.....@#', '#########'], 'swift', { awake: true });
  wait(s);
  assert.equal(foe(s, 'skeleton').x, 3);
});

test('elite: burning shrugs off fire and leaves flames', () => {
  const s = elite(['#########', '#k.....@#', '#########'], 'burning', { awake: true });
  wait(s);
  assert.ok(s.fire[i(s, 1, 1)] > 0);
  const lit = elite(['######', '#@.k.#', '######'], 'burning', { hero: { skills: [{ id: 'bolt' }] } });
  tough(lit.mobs[0]);
  skill(lit, R);
  assert.equal(lit.mobs[0].burn, 0);
  assert.equal(lit.mobs[0].hp, 29);
});

test('elite: warded takes a blow for free, and wards again in time', () => {
  const s = elite(['######', '#@s..#', '######'], 'warded');
  assert.equal(s.mobs[0].ward, 1);
  move(s, R);
  assert.equal(s.mobs[0].hp, 2);
  const again = elite(['#########', '#s.....@#', '#########'], 'warded', { awake: true });
  again.mobs[0].ward = 0;
  for (let n = 0; n < 3; n++) wait(again);
  assert.equal(again.mobs[0].ward, 1);
});

test('elite: volatile blows up, stout is bigger and heavier, and pays extra', () => {
  const s = elite(['######', '#@ss.#', '######'], 'volatile');
  s.mobs[0].hp = 1;
  tough(s.mobs[1]);
  assert.ok(one(move(s, R), 'explode'));
  const stout = elite(['######', '#@s..#', '######'], 'stout');
  assert.equal(stout.mobs[0].hp, FOES.slime.hp + 3);
  assert.ok(isHeavy(stout.mobs[0]));
  assert.ok(one(move(stout, R), 'heavy'));
  stout.mobs[0].hp = 1;
  move(stout, R);
  assert.equal(stout.hero.gems, 5, '1 for the kill and 4 for an elite');
});

test('grit toughens ordinary foes, hard rulers toughens bosses', () => {
  const s = make(['#######', '#syQ.@#', '#######'], { grit: 1 });
  assert.deepEqual(s.mobs.map((m) => m.hp), [3, 1, FOES.queen.hp]);
  assert.equal(make(['#####', '#Q.@#', '#####'], { tier: 4 }).mobs[0].hp, Math.floor(FOES.queen.hp * 1.5));
  assert.equal(make(['########', '#s#...@#', '########'], { tier: 5, awake: true }).mobs[0].awake, true);
});

// ---------------------------------------------------------------- rulers

test('rulers feel a blade once, but crashes, blasts and other foes twice', () => {
  const blade = make(hall({ '2,2': '@', '3,2': 'G' }));
  move(blade, R);
  assert.equal(foe(blade, 'gaoler').hp, FOES.gaoler.hp - 1);

  const crash = make(['####', '#@G#', '####']);
  foe(crash, 'gaoler').stun = 2;
  move(crash, R);
  assert.equal(foe(crash, 'gaoler').hp, FOES.gaoler.hp - 2 - 1);

  const blast = make(['#######', '#@.G..#', '#######'], { hero: { inv: { bomb: 1 } } });
  use(blast, 'bomb', R);
  assert.equal(foe(blast, 'gaoler').hp, FOES.gaoler.hp - 4);

  const friend = make(['######', '#kG..#', '#...@#', '######']);
  intend(foe(friend, 'skeleton'), 'strike', R);
  wait(friend);
  assert.equal(foe(friend, 'gaoler').hp, FOES.gaoler.hp - 4);
});

test('a ruler rages at half health; the Moth puts the lights out', () => {
  const s = make(hall({ '2,2': '@', '3,2': 'M' }));
  const moth = foe(s, 'moth');
  moth.hp = 18;
  const events = move(s, R);
  assert.ok(one(events, 'rage'));
  assert.ok(moth.raged);
  assert.equal(s.light, 3);
});

test('a pit hurts a ruler but does not keep it', () => {
  const s = make(['#####', '#@Go#', '#####']);
  foe(s, 'gaoler').stun = 2;
  const events = move(s, R);
  assert.ok(one(events, 'fall').climbs);
  assert.equal(foe(s, 'gaoler').hp, FOES.gaoler.hp - 5 - 1);
  assert.deepEqual(at(foe(s, 'gaoler')), [2, 1]);
});

test('a fallen ruler takes its brood with it; the last one wins the run', () => {
  const s = make(hall({ '2,2': '@', '3,2': 'Q', '6,1': 's' }), { sealed: true, reward: 'rare' });
  foe(s, 'queen').hp = 1;
  move(s, R);
  assert.equal(s.mobs.length, 0);
  assert.equal(s.status, 'choosing');

  const last = make(hall({ '2,2': '@', '3,2': 'K', '6,1': 's' }), { sealed: true, final: true });
  foe(last, 'king').hp = 1;
  const events = move(last, R);
  assert.equal(last.status, 'won');
  assert.ok(one(events, 'win'));
  assert.equal(last.kills, 1);
  assert.deepEqual(legalActions(last), []);
});

// ---------------------------------------------------------------- fire, oil and barrels

test('fire: oil carries it, it burns foes and the hero, and dies down', () => {
  const s = make(['########', '#@~~~s.#', '########'], { hero: { skills: [{ id: 'bolt' }] } });
  tough(foe(s, 'slime'));
  s.hero.skills[0].id = 'bolt';
  skill(s, R);
  assert.ok([2, 3, 4].every((x) => !s.oil[i(s, x, 1)] && s.fire[i(s, x, 1)] > 0));
  const slime = foe(s, 'slime');
  assert.equal(slime.hp, 30 - 1 - 1, 'the bolt and one turn of burning');
  wait(s);
  assert.equal(slime.hp, 30 - 3);
  for (let n = 0; n < 4; n++) wait(s);
  assert.ok(s.fire.every((n) => n === 0));

  const hero = make(['#####', '#@..#', '#####']);
  hero.fire[i(hero, 2, 1)] = 3;
  move(hero, R);
  assert.equal(hero.hero.hp, 5);
  assert.ok(hero.threats.some((t) => t.source === 'fire' && t.x === 2));
});

test('a brazier tips its coals three tiles ahead', () => {
  const s = make(['########', '#@F....#', '########']);
  const events = move(s, R);
  assert.ok(one(events, 'tip'));
  assert.equal(item(s, 'brazier'), undefined);
  assert.deepEqual(one(events, 'fire').tiles.map((t) => t.x).sort(), [2, 3, 4, 5]);
  assert.deepEqual(at(s.hero), [1, 1]);
});

test('a kicked barrel rolls and goes off, or is lost down a pit', () => {
  const s = make(['########', '#@B..s.#', '########']);
  tough(foe(s, 'slime'));
  const events = move(s, R);
  assert.equal(one(events, 'roll').to.x, 4);
  assert.equal(foe(s, 'slime').hp, 28);
  assert.equal(item(s, 'barrel'), undefined);

  const pit = make(['######', '#@B.o#', '######']);
  const lost = move(pit, R);
  assert.equal(found(lost, 'explode').length, 0);
  assert.equal(pit.items.length, 0);

  const stuck = make(['####', '#@B#', '####']);
  assert.equal(isLegal(stuck, { type: 'move', ...R }), false);
});

test('a barrel beside a flame catches, then goes off the next turn, setting off its neighbours', () => {
  const s = make(['#########', '#B.BB..@#', '#########']);
  s.fire[i(s, 2, 1)] = 3;
  const first = wait(s);
  assert.equal(found(first, 'lit').length, 2);
  assert.ok(s.threats.some((t) => t.source === 'blast'));
  const second = wait(s);
  assert.equal(found(second, 'explode').length, 3);
  assert.equal(s.items.length, 0);
});

test('spikes rise every third turn and hurt whoever stands on them', () => {
  const s = make(['######', '#@^s^#', '######']);
  const slime = s.mobs[0];
  slime.x = 4;
  tough(slime);
  move(s, R);
  assert.equal(s.hero.hp, 6);
  wait(s);
  assert.equal(s.spikesRise, true);
  assert.ok(s.threats.some((t) => t.source === 'spikes' && t.x === 2));
  wait(s);
  assert.equal(s.spikesUp, true);
  assert.equal(s.hero.hp, 5);
  assert.equal(slime.hp, 29);
});

// ---------------------------------------------------------------- ember, chains and free steps

test('kills feed the lantern; what spills over hardens into a gem', () => {
  const plain = make(['#####', '#@s.#', '#####'], { hero: { ember: 0 } });
  foe(plain, 'slime').hp = 1;
  move(plain, R);
  assert.equal(plain.hero.ember, 1);
  const s = make(['####', '#@b#', '####'], { hero: { ember: 0 } });
  move(s, R);
  assert.equal(s.hero.ember, 2, '1, and 1 more for a crash');
  assert.equal(s.hero.gems, 1);
  const full = make(['####', '#@s#', '####'], { hero: { ember: 5 } });
  move(full, R);
  assert.equal(full.hero.ember, 5);
  assert.equal(full.hero.gems, 2);
});

test('a chain lasts while a foe falls every three turns', () => {
  const s = make(hall({ '2,2': '@', '3,2': 'y', '2,1': 'y', '2,3': 'y', '7,1': 's' }));
  move(s, R);
  assert.equal(s.combo, 1);
  move(s, U);
  assert.equal(s.combo, 2);
  wait(s);
  wait(s);
  wait(s);
  assert.equal(s.combo, 0);
  move(s, D);
  assert.equal(s.combo, 1);
  assert.equal(s.tally.bestCombo, 2);
});

test('a kill of your own earns one free step, not two in a row', () => {
  const s = make(hall({ '2,2': '@', '3,2': 'y', '2,1': 'y', '7,1': 's' }));
  const events = move(s, R);
  assert.ok(one(events, 'free'));
  assert.equal(s.free, true);
  assert.equal(s.tick, 0);
  assert.equal(s.turns, 1);
  const next = move(s, U);
  assert.equal(found(next, 'free').length, 0);
  assert.equal(s.tick, 1);
  assert.equal(s.free, false);
});

test('Wick takes a free step after every kill, with no limit', () => {
  const s = make(hall({ '2,2': '@', '3,2': 'y', '2,1': 'y', '7,1': 's' }), { hero: { kind: 'wick' } });
  move(s, R);
  move(s, U);
  assert.equal(s.tick, 0);
  assert.equal(s.free, true);
});

test('the other knacks: Keeper, Ash and Magpie', () => {
  const keeper = make(['####', '#@s#', '####'], { hero: { kind: 'keeper' } });
  tough(keeper.mobs[0]);
  move(keeper, R);
  assert.equal(keeper.mobs[0].hp, 27);

  const ash = make(['#####', '#@.s#', '#####'], { hero: { kind: 'ash', skills: [{ id: 'bolt' }] } });
  tough(ash.mobs[0]);
  ash.fire[i(ash, 2, 1)] = 3;
  move(ash, R);
  assert.equal(ash.hero.hp, 6);
  const events = skill(ash, R);
  assert.equal(found(events, 'hurt').find((e) => e.by === 'fire').amount, 2);

  const magpie = make(['####', '#@s#', '####'], { hero: { kind: 'magpie' } });
  move(magpie, R);
  assert.equal(magpie.hero.gems, 2);
});

// ---------------------------------------------------------------- skills

const LANE = ['##########', '#@s......#', '##########'];
const withSkill = (rows, id, plus = false, hero = {}) => make(rows, { hero: { ember: 5, skills: [{ id, plus }], ...hero } });

test('a skill costs ember and wants a target', () => {
  const s = withSkill(LANE, 'heave', false, { ember: 0 });
  assert.equal(isLegal(s, { type: 'skill', slot: 0, ...R }), false);
  s.hero.ember = 1;
  assert.equal(isLegal(s, { type: 'skill', slot: 0, ...L }), false);
  assert.equal(isLegal(s, { type: 'skill', slot: 0 }), false);
  assert.equal(isLegal(s, { type: 'skill', slot: 1, ...R }), false);
  skill(s, R);
  assert.equal(s.hero.ember, 0);
  assert.equal(s.tally.cast, 1);
});

test('skill: heave', () => {
  for (const [plus, hp] of [[false, 29], [true, 28]]) {
    const s = withSkill(LANE, 'heave', plus);
    tough(s.mobs[0]);
    skill(s, R);
    assert.deepEqual(at(s.mobs[0]), [6, 1]);
    assert.equal(s.mobs[0].hp, hp);
  }
  for (const [plus, hp] of [[false, 28], [true, 26]]) {
    const s = withSkill(['#####', '#@s.#', '#####'], 'heave', plus);
    tough(s.mobs[0]);
    skill(s, R);
    assert.equal(s.mobs[0].hp, hp);
  }
});

test('skill: dash', () => {
  for (const [plus, x, damage] of [[false, 4, 2], [true, 6, 3]]) {
    const s = withSkill(['##########', '#@so.....#', '##########'], 'dash', plus);
    tough(s.mobs[0]);
    skill(s, R);
    assert.deepEqual(at(s.hero), [x, 1]);
    assert.equal(s.mobs[0].hp, 30 - damage);
    assert.equal(s.hero.ember, 3);
  }
  const s = withSkill(['#####', '#@so#', '#####'], 'dash');
  assert.equal(isLegal(s, { type: 'skill', slot: 0, ...R }), false, 'nowhere to land');
});

test('skill: cinder bolt', () => {
  for (const [plus, reach, damage] of [[false, 4, 1], [true, 7, 2]]) {
    const s = withSkill(['##########', '#@s..s.s.#', '##########'], 'bolt', plus);
    tough(...s.mobs);
    const events = skill(s, R);
    assert.equal(one(events, 'skill').tiles.length, reach);
    assert.deepEqual(s.mobs.map((m) => 30 - m.hp), [damage + 1, reach >= 4 ? damage + 1 : 0, reach >= 6 ? damage + 1 : 0]);
  }
});

test('skill: flare', () => {
  for (const [plus, hit, damage] of [[false, 1, 0], [true, 2, 1]]) {
    const s = withSkill(['##########', '#@.ss....#', '##########'], 'flare', plus);
    skill(s, {});
    assert.equal(s.mobs.filter((m) => m.stun === 2).length, hit);
    assert.equal(FOES.slime.hp - s.mobs[0].hp, damage);
  }
});

test('skill: hook', () => {
  for (const [plus, damage] of [[false, 0], [true, 1]]) {
    const s = withSkill(['########', '#@...s.#', '########'], 'hook', plus);
    tough(s.mobs[0]);
    skill(s, R);
    assert.deepEqual(at(s.mobs[0]), [2, 1]);
    assert.equal(30 - s.mobs[0].hp, damage);
    assert.equal(s.mobs[0].stun, 1);
  }
});

test('skill: swap', () => {
  for (const [plus, stun] of [[false, 0], [true, 2]]) {
    const s = withSkill(['########', '#k@..s.#', '########'], 'swap', plus);
    tough(...s.mobs);
    intend(foe(s, 'skeleton'), 'strike', R);
    skill(s, R);
    assert.deepEqual(at(s.hero), [5, 1]);
    assert.deepEqual(at(foe(s, 'slime')), [2, 1]);
    assert.equal(foe(s, 'slime').hp, 28, 'it takes what was meant for you');
    assert.equal(foe(s, 'slime').stun, stun);
  }
});

test('skill: whirl', () => {
  for (const [plus, damage, far] of [[false, 2, 2], [true, 3, 4]]) {
    const open = '#...........#';
    const rows = ['#############', open, open, open, '#.....@s....#', '#....s......#', open, open, open, open, '#############'];
    const s = withSkill(rows, 'whirl', plus);
    tough(...s.mobs);
    skill(s, {});
    assert.ok(s.mobs.every((m) => m.hp === 30 - damage));
    assert.deepEqual(at(s.mobs[0]), [7 + far, 4]);
    assert.deepEqual(at(s.mobs[1]), [5 - far, 5 + far]);
  }
});

test('skill: lure', () => {
  for (const [plus, bursts] of [[false, 0], [true, 1]]) {
    const s = withSkill(['#########', '#k@.....#', '#.......#', '#########'], 'lure', plus);
    const events = skill(s, R);
    assert.equal(one(events, 'place').at.x, 5);
    assert.equal(item(s, 'decoy').ttl, 3);
    wait(s);
    wait(s);
    const last = wait(s);
    assert.equal(item(s, 'decoy'), undefined);
    assert.equal(found(last, 'explode').length, bursts);
  }
  const s = make(['########', '#k..@..#', '########'], { awake: true, hero: { skills: [{ id: 'lure' }] } });
  skill(s, R);
  assert.equal(s.mobs[0].x, 2, 'it goes for the lantern, past where you were');
  const hit = withSkill(['########', '#@.k...#', '########'], 'lure');
  intend(hit.mobs[0], 'strike', R);
  hit.items.push({ id: 99, kind: 'decoy', x: 4, y: 1, ttl: 4, bursts: false });
  wait(hit);
  assert.equal(item(hit, 'decoy'), undefined, 'a blow breaks it');
});

// ---------------------------------------------------------------- carried things

test('potion heals three, and not when whole', () => {
  const s = make(['#####', '#@..#', '#####'], { hero: { hp: 2, inv: { potion: 2 } } });
  use(s, 'potion');
  assert.equal(s.hero.hp, 5);
  assert.equal(s.hero.inv.potion, 1);
  s.hero.hp = 6;
  assert.equal(isLegal(s, { type: 'use', item: 'potion' }), false);
});

test('a bomb flies three tiles, hurts for two and shoves outward', () => {
  const s = make(['##########', '#@...s...#', '##########'], { hero: { inv: { bomb: 1 } } });
  tough(s.mobs[0]);
  use(s, 'bomb', R);
  assert.equal(s.mobs[0].hp, 28);
  assert.deepEqual(at(s.mobs[0]), [6, 1]);
  assert.equal(s.hero.hp, 6);
  const close = make(['######', '#.@.##', '######'], { hero: { inv: { bomb: 1 } } });
  use(close, 'bomb', R);
  assert.equal(close.hero.hp, 4, 'your own blast hurts');
});

test('a knife hits the first foe in the line', () => {
  const s = make(['#########', '#@..ss..#', '#########'], { hero: { inv: { knife: 1 } } });
  tough(...s.mobs);
  use(s, 'knife', R);
  assert.deepEqual(s.mobs.map((m) => m.hp), [28, 30]);
  assert.equal(isLegal(s, { type: 'use', item: 'knife', ...R }), false);
});

test('a blink jumps up to four tiles, over pits and foes', () => {
  const s = make(['#########', '#@os....#', '#########'], { hero: { inv: { blink: 1 } } });
  use(s, 'blink', R);
  assert.deepEqual(at(s.hero), [5, 1]);
  const none = make(['#####', '#@o>#', '#####'], { hero: { inv: { blink: 1 } } });
  assert.equal(isLegal(none, { type: 'use', item: 'blink', ...R }), false, 'never onto the stairs');
});

test('frost freezes all in sight for three turns, rulers for one', () => {
  const s = make(['########', '#@.s.Q.#', '########'], { hero: { inv: { frost: 1 } } });
  use(s, 'frost');
  assert.deepEqual(s.mobs.map((m) => m.frozen), [3, 1]);
});

// ---------------------------------------------------------------- picking up, opening, leaving

test('things underfoot, doors, locks and chests', () => {
  const s = make(['##########', '#@*h$+L..#', '##########'], { hero: { hp: 5 } });
  move(s, R);
  assert.equal(s.hero.gems, 1);
  assert.equal(s.gemsGot, 1);
  move(s, R);
  assert.equal(s.hero.hp, 6);
  move(s, R);
  assert.equal(s.hero.keys, 1);
  move(s, R);
  assert.equal(s.open[i(s, 5, 1)], true);
  move(s, R);
  assert.equal(s.hero.keys, 0);
  assert.equal(s.tiles[i(s, 6, 1)], 'door');

  const chest = make(['#####', '#@c.#', '#####']);
  assert.ok(one(move(chest, R), 'open').loot);
  assert.equal(chest.items.length, 0);

  const full = make(['#####', '#@h.#', '#####']);
  move(full, R);
  assert.ok(item(full, 'heart'), 'left lying at full health');

  const cursed = make(hall({ '2,2': '@', '3,2': 'C' }), { ambush: ['bones', 'skeleton'] });
  move(cursed, R);
  assert.equal(cursed.hero.gems, 10);
  assert.deepEqual(cursed.mobs.map((m) => m.kind), ['bones', 'skeleton']);

  const hoard = make(['#####', '#@H.#', '#####']);
  move(hoard, R);
  assert.equal(hoard.hero.gems, 8);
  const fading = make(['######', '#@..H#', '######']);
  fading.items[0].ttl = 2;
  wait(fading);
  wait(fading);
  assert.equal(fading.items.length, 0);
});

test('stepping on stairs takes that exit', () => {
  const s = make(['####', '#@>#', '####'], { exits: [{ x: 2, y: 1, gate: 'forge' }] });
  const events = move(s, R);
  assert.equal(s.status, 'floorDone');
  assert.equal(s.exit, 'forge');
  assert.equal(one(events, 'floorDone').gate, 'forge');
});

test('a sealed floor holds you until every foe is down', () => {
  const s = make(hall({ '2,2': '@', '2,1': '>', '3,2': 'y' }), { sealed: true });
  assert.equal(isLegal(s, { type: 'move', ...U }), false);
  const events = move(s, R);
  assert.ok(one(events, 'clear'));
  assert.equal(s.cleared, true);
  assert.equal(isLegal(s, { type: 'move', ...U }), true);
});

test('clearing a floor gathers the gems, puts the fires out and offers a boon', () => {
  const s = make(['########', '#@b*.H.#', '########'], { reward: 'boon', swift: 10 });
  s.fire[i(s, 4, 1)] = 3;
  const events = move(s, R);
  assert.equal(s.status, 'choosing');
  assert.equal(one(events, 'clear').swift, true);
  assert.equal(s.hero.gems, 1 + 4 + 1 + 8, 'kill, swift, gem, hoard');
  assert.equal(s.items.length, 0);
  assert.ok(s.fire.every((n) => n === 0));
  assert.equal(s.choices.length, 3);
  assert.equal(new Set(s.choices).size, 3);

  const slow = make(['####', '#@b#', '####'], { reward: 'boon', swift: 10 });
  slow.tick = 11;
  assert.equal(one(move(slow, R), 'clear').swift, false);
  assert.equal(slow.hero.gems, 1);
});

test('a boon can be taken, rerolled at a doubling price, or passed up for gems', () => {
  const offer = () => {
    const s = make(['####', '#@y#', '####'], { reward: 'boon' });
    move(s, R);
    return s;
  };
  const s = offer();
  assert.equal(isLegal(s, { type: 'wait' }), false);
  assert.equal(isLegal(s, { type: 'boon', id: 'nonsense' }), false);
  s.hero.gems = 4;
  assert.equal(isLegal(s, { type: 'reroll' }), false);
  s.hero.gems = 20;
  assert.equal(rerollCost(s), 5);
  act(s, { type: 'reroll' });
  assert.equal(s.hero.gems, 15);
  assert.equal(rerollCost(s), 10);
  act(s, { type: 'reroll' });
  assert.equal(s.hero.gems, 5);
  assert.equal(isLegal(s, { type: 'reroll' }), false);
  const id = s.choices[0];
  act(s, { type: 'boon', id });
  assert.deepEqual(s.hero.boons, [id]);
  assert.equal(s.status, 'play');

  const skip = offer();
  const gems = skip.hero.gems;
  act(skip, { type: 'skip' });
  assert.equal(skip.hero.gems, gems + SKIP_GEMS);
});

test('a rare offer is uncommon or better, holds at most one curse and respects the pool', () => {
  for (let n = 0; n < 200; n++) {
    const s = make(['####', '#@y#', '####'], { reward: 'rare', seed: `rare${n}` });
    move(s, R);
    assert.ok(s.choices.every((id) => BOONS[id].rarity >= 2), `${s.choices}`);
    const plain = make(['####', '#@y#', '####'], { reward: 'boon', seed: `plain${n}` });
    move(plain, R);
    assert.ok(plain.choices.filter((id) => BOONS[id].rarity === 0).length <= 1);
  }
  const s = make(['####', '#@y#', '####'], { reward: 'boon', pool: ['edge', 'boots'], hero: { boons: ['edge', 'edge'] } });
  move(s, R);
  assert.deepEqual(s.choices, ['boots']);
  const wick = make(['####', '#@y#', '####'], { reward: 'boon', pool: ['unbroken'], hero: { kind: 'wick' } });
  move(wick, R);
  assert.deepEqual(wick.choices, []);
});

test('dawdle past dusk and strays keep coming', () => {
  const s = make(['###########', '#@........#', '#.........#', '###########'], { dusk: 3 });
  wait(s);
  wait(s);
  const events = wait(s);
  assert.ok(one(events, 'dusk'));
  assert.equal(one(events, 'spawn').kind, 'bones');
  assert.ok(one(events, 'spawn').at.x + one(events, 'spawn').at.y - 2 >= 4);
  s.hero.hp = s.hero.maxHp = 500;
  for (let n = 0; n < 20; n++) wait(s);
  assert.ok(s.mobs.length > 0 && s.mobs.length <= 3);
  for (let n = 0; n < 60; n++) wait(s);
  assert.ok(s.mobs.length > 3, 'more and more of them');
  assert.ok(s.mobs.some((m) => m.kind === 'skeleton'), 'and worse');
});

test('strays give a free step but nothing worth waiting for', () => {
  const s = make(['#######', '#@y..k#', '#######'], { hero: { boons: ['hunger', 'leech'], hp: 1, fell: 2, ember: 0 } });
  foe(s, 'bones').stray = true;
  const events = move(s, R);
  assert.ok(one(events, 'free'));
  assert.deepEqual([s.kills, s.hero.fell, s.hero.hp, s.hero.gems, s.hero.ember], [0, 2, 1, 0, 0]);
});

test('whatever rises after dusk can be walked to', () => {
  const s = make(['#########', '#@....#.#', '#########'], { dusk: 1 });
  s.hero.hp = s.hero.maxHp = 500;
  for (let n = 0; n < 60; n++) wait(s);
  assert.ok(s.mobs.length > 0 && s.mobs.every((m) => m.x < 6));
});

test('nobody queues behind a mimic that is lying in wait', () => {
  const s = make(['#######', '#k....#', '#.###.#', '#m###.#', '#...@.#', '#######']);
  Object.defineProperty(foe(s, 'skeleton'), 'awake', { value: true });
  wait(s);
  wait(s);
  assert.deepEqual(at(foe(s, 'skeleton')), [3, 1], 'the long way round');
});

test('a clear floor hands over what lies within reach, and either exit is one action away', () => {
  const rows = ['#########', '#>.....>#', '#@bPh..##', '#c....#P#', '#.C...%c#', '#########'];
  const exits = [{ x: 1, y: 1, gate: 'forge' }, { x: 7, y: 1, gate: 'altar' }];
  const s = make(rows, { reward: 'boon', exits, hero: { hp: 3 } });
  s.items.find((o) => o.kind === 'chest').loot = 'bomb';
  assert.equal(isLegal(s, { type: 'leave', i: 0 }), false, 'not in a fight');
  move(s, R);
  assert.equal(s.status, 'choosing');
  assert.deepEqual([s.hero.inv.potion, s.hero.inv.bomb, s.hero.hp], [1, 1, 4]);
  assert.deepEqual(s.items.map((o) => o.kind).sort(), ['chest', 'cursed', 'potion'], 'not what is walled in, nor what bites');
  act(s, { type: 'skip' });
  assert.equal(isLegal(s, { type: 'leave', i: 2 }), false);
  const events = act(s, { type: 'leave', i: 1 });
  assert.equal(one(events, 'move').how, 'leave');
  assert.equal(s.status, 'floorDone');
  assert.equal(s.exit, 'altar');
});

test('no ember and no gems for standing about on a clear floor', () => {
  const s = make(['#####', '#@..#', '#####'], { hero: { boons: ['pact', 'salamander'], ember: 5 } });
  s.cleared = true;
  s.fire.fill(9);
  const { gems } = s.hero;
  for (let n = 0; n < 6; n++) move(s, n % 2 ? L : R);
  assert.equal(s.hero.gems, gems);
});

test('boons that could do nothing are not offered', () => {
  for (const [boons, pool] of [[['glass'], ['hearty']], [['hunger'], ['leech']]]) {
    const s = make(['####', '#@y#', '####'], { reward: 'boon', pool, hero: { boons } });
    move(s, R);
    assert.deepEqual(s.choices, []);
  }
});

test('an enraged Moth blows and dives wider, but never wider than she showed', () => {
  const lanes = (events) => new Set(one(events, 'telegraph').tiles.map((t) => t.y)).size;
  const OPEN = ['#########', '#.......#', '#.......#', '#M.....@#', '#.......#', '#.......#', '#########'];
  const calm = make(OPEN, { awake: true });
  assert.equal(lanes(wait(calm)), 3);
  foe(calm, 'moth').raged = true;
  assert.equal(new Set(foresee(calm, { type: 'wait' }).events.find((e) => e.type === 'gust').tiles.map((t) => t.y)).size, 3);
  const cross = make(OPEN, { awake: true });
  foe(cross, 'moth').raged = true;
  assert.equal(lanes(wait(cross)), 5);
});

test('pathStep walks round danger', () => {
  const s = make(['#####', '#@..#', '#...#', '#####']);
  assert.deepEqual(pathStep(s, 3, 1), R);
  s.threats.push({ x: 2, y: 1, damage: 1 });
  assert.deepEqual(pathStep(s, 3, 1), D);
  assert.equal(pathStep(s, 1, 1), null);
  assert.equal(pathStep(s, 0, 0), null);
});

// ---------------------------------------------------------------- boons, one by one

const covered = new Set();
function boon(id, body) {
  covered.add(id);
  test(`boon: ${id}`, body);
}
const holding = (rows, id, hero = {}, level = {}) => make(rows, { ...level, hero: { boons: [].concat(id), ...hero } });
// A real offer of exactly this boon, taken.
function take(id, hero = {}) {
  const s = make(['####', '#@y#', '####'], { reward: 'boon', pool: [id], hero });
  move(s, R);
  act(s, { type: 'boon', id });
  return s;
}
const WALL = ['####', '#@s#', '####'];

boon('boots', () => {
  const s = holding(LANE, 'boots');
  tough(s.mobs[0]);
  move(s, R);
  assert.equal(s.mobs[0].x, 4);
});

boon('crusher', () => {
  for (const [held, hp] of [[['crusher'], 27], [['crusher', 'crusher'], 26]]) {
    const s = holding(WALL, held);
    tough(s.mobs[0]);
    move(s, R);
    assert.equal(s.mobs[0].hp, hp);
  }
});

boon('aftershock', () => {
  const s = holding(WALL, 'aftershock');
  tough(s.mobs[0]);
  move(s, R);
  assert.equal(s.mobs[0].stun, 1);
});

boon('longfall', () => {
  const s = holding(['#####', '#@so#', '#####'], 'longfall', { ember: 0 });
  move(s, R);
  assert.equal(s.hero.gems, 3);
  assert.equal(s.hero.ember, 3);
});

boon('hothands', () => {
  const s = holding(LANE, 'hothands');
  tough(s.mobs[0]);
  assert.ok(one(move(s, R), 'ignite'));

  const far = holding(['########', '#@s....#', '########'], 'hothands', { skills: [{ id: 'heave' }] });
  tough(far.mobs[0]);
  assert.ok(one(skill(far, R), 'ignite'), 'any shove of the hero’s will do');
});

boon('domino', () => {
  const s = holding(['#######', '#@ss..#', '#######'], 'domino');
  tough(...s.mobs);
  move(s, R);
  assert.equal(s.mobs[1].x, 4);
});

boon('spread', () => {
  const s = holding(['######', '#@.ss#', '######'], 'spread');
  tough(...s.mobs);
  s.mobs[0].burn = 2;
  wait(s);
  assert.ok(s.mobs[1].burn > 0);
});

boon('bellows', () => {
  const s = holding(['#####', '#@.s#', '#####'], 'bellows');
  tough(s.mobs[0]);
  s.mobs[0].burn = 2;
  wait(s);
  assert.equal(s.mobs[0].hp, 28);
});

boon('salamander', () => {
  const s = holding(['#####', '#@..#', '#####'], 'salamander', { ember: 0 });
  s.fire[i(s, 2, 1)] = 3;
  move(s, R);
  assert.equal(s.hero.hp, 6);
  assert.equal(s.hero.ember, 1);
});

boon('tinder', () => {
  const s = holding(hall({ '2,2': '@', '3,2': 'u' }), 'tinder');
  tough(s.mobs[0]);
  assert.equal(found(move(s, R), 'ignite').length, 0);
  assert.equal(found(move(s, R), 'ignite').length, 0);
  assert.equal(found(move(s, R), 'ignite').length, 1);
});

boon('pyre', () => {
  const s = holding(hall({ '2,2': '@', '3,2': 's', '6,1': 's' }), 'pyre');
  s.mobs.forEach((m) => { m.hp = m === s.mobs[0] ? 30 : 1; });
  const dying = s.mobs.find((m) => m.x === 3);
  Object.assign(dying, { hp: 1, burn: 2 });
  const events = move(s, R);
  assert.equal(one(events, 'fire').tiles.length, 9);
  const close = holding(['#####', '#@s#.', '#####'], 'pyre');
  Object.assign(close.mobs[0], { hp: 1, burn: 2 });
  assert.ok(one(move(close, R), 'fire').tiles.every((t) => t.x !== 1), 'never under the hero');
});

boon('bombbag', () => {
  assert.equal(take('bombbag').hero.inv.bomb, 1);
  assert.equal(holding(WALL, 'bombbag').hero.inv.bomb, 1);
});

boon('slowburn', () => {
  const s = holding(['##########', '#@.......#', '##########'], 'slowburn', { inv: { bomb: 1 } });
  use(s, 'bomb', R);
  assert.equal(s.fire.filter((n) => n > 0).length, 3);
  const near = holding(['#####', '#@s.#', '#####'], 'slowburn', { inv: { bomb: 1 } });
  tough(near.mobs[0]);
  assert.ok(one(use(near, 'bomb', R), 'ignite'));
  assert.equal(near.fire[i(near, 1, 1)], 0, 'never under the hero');
});

boon('blastcoat', () => {
  const s = holding(['######', '#.@.##', '######'], 'blastcoat', { inv: { bomb: 1 } });
  use(s, 'bomb', R);
  assert.equal(s.hero.hp, 6);
  const foes = holding(['##########', '#@...s...#', '##########'], 'blastcoat', { inv: { bomb: 1 } });
  tough(foes.mobs[0]);
  use(foes, 'bomb', R);
  assert.equal(foes.mobs[0].hp, 27);
});

boon('powder', () => {
  const s = holding(hall({ '2,2': '@', '3,2': 'y', '6,1': 's' }), 'powder', { fell: 2 });
  const events = move(s, R);
  assert.ok(one(events, 'explode'));
  assert.equal(s.hero.hp, 6, 'it does not catch you');
  const early = holding(hall({ '2,2': '@', '3,2': 'y', '6,1': 's' }), 'powder');
  assert.equal(found(move(early, R), 'explode').length, 0);
});

boon('belt', () => {
  assert.equal(take('belt').hero.inv.knife, 2);
  assert.equal(holding(WALL, 'belt').hero.inv.knife, 2);
});

boon('homing', () => {
  const s = holding(['########', '#@..y.s#', '########'], 'homing', { inv: { knife: 1 } });
  tough(foe(s, 'slime'));
  use(s, 'knife', R);
  assert.equal(s.hero.inv.knife, 1);
  use(s, 'knife', R);
  assert.equal(s.hero.inv.knife, 0, 'no kill, no return');
});

boon('skewer', () => {
  const s = holding(['#########', '#@..ss.s#', '#########'], 'skewer', { inv: { knife: 1 } });
  tough(...s.mobs);
  use(s, 'knife', R);
  assert.deepEqual(s.mobs.map((m) => m.hp), [28, 28, 28]);
});

boon('hardthrow', () => {
  const s = holding(['########', '#@.s...#', '########'], 'hardthrow', { inv: { knife: 1 } });
  tough(s.mobs[0]);
  use(s, 'knife', R);
  assert.equal(s.mobs[0].x, 5);
});

boon('deepwick', () => {
  const s = take('deepwick', { ember: 0 });
  assert.equal(s.hero.maxEmber, 7);
  assert.equal(s.hero.ember, 7);
});

boon('slowmatch', () => {
  assert.equal(holding(WALL, 'slowmatch', { ember: 0 }).hero.ember, 5);
  const { hero } = take('slowmatch', { ember: 0 });
  assert.deepEqual([hero.ember, hero.maxEmber], [6, 6]);
});

boon('thrift', () => {
  const s = holding(LANE, 'thrift', { skills: [{ id: 'heave' }], cast: 1, ember: 0 });
  assert.equal(skillCost(s, s.hero.skills[0]), 0);
  skill(s, R);
  assert.equal(s.hero.ember, 0);
  assert.equal(skillCost(s, s.hero.skills[0]), 1);
});

boon('brand', () => {
  const s = holding(LANE, 'brand', { skills: [{ id: 'heave' }] });
  tough(s.mobs[0]);
  skill(s, R);
  assert.equal(s.mobs[0].hp, 28);
});

boon('showman', () => {
  const s = holding(hall({ '2,2': '@', '3,2': 'b', '6,1': 's' }), 'showman', { ember: 0 });
  s.combo = 2;
  s.comboClock = 3;
  move(s, R);
  assert.equal(s.hero.ember, 2);
});

boon('quick', () => {
  const s = holding(['#####', '#@..#', '#####'], 'quick');
  for (let n = 0; n < 4; n++) wait(s);
  assert.equal(s.quickReady, true);
  assert.ok(one(wait(s), 'quick'));
  assert.equal(s.tick, 4);
  assert.equal(s.turns, 5);
});

boon('unbroken', () => {
  const s = holding(hall({ '2,2': '@', '3,2': 'y', '2,1': 'y', '7,1': 's' }), 'unbroken');
  move(s, R);
  move(s, U);
  assert.equal(s.free, true);
  assert.equal(s.tick, 0);
});

boon('lunge', () => {
  const s = holding(['######', '#@.s.#', '######'], 'lunge');
  tough(s.mobs[0]);
  move(s, R);
  assert.deepEqual(at(s.hero), [2, 1]);
  assert.equal(s.mobs[0].hp, 29);
  assert.equal(s.mobs[0].x, 4);
});

boon('cleave', () => {
  const s = holding(hall({ '3,2': '@', '4,2': 's', '2,2': 's', '3,1': 's' }), 'cleave');
  tough(...s.mobs);
  move(s, R);
  assert.ok(s.mobs.every((m) => m.hp < 30));
  assert.deepEqual(s.mobs.map(at).sort(), [[1, 2], [3, 1], [5, 2]]);
});

boon('trail', () => {
  const dash = holding(LANE, 'trail', { ember: 5, skills: [{ id: 'dash' }] });
  dash.mobs[0].x = 8;
  skill(dash, R);
  assert.deepEqual([1, 2, 3, 4].map((x) => dash.fire[i(dash, x, 1)] > 0), [true, true, true, false]);
  const step = holding(['######', '#@..s#', '######'], 'trail');
  step.free = true;
  move(step, R);
  assert.ok(step.fire[i(step, 1, 1)] > 0);
});

boon('gilded', () => {
  const s = holding(['####', '#@s#', '####'], 'gilded');
  s.combo = 1;
  s.comboClock = 3;
  move(s, R);
  assert.equal(s.hero.gems, 2);
});

boon('goldedge', () => {
  for (const [gems, hp] of [[19, 29], [20, 28]]) {
    const s = holding(LANE, 'goldedge', { gems });
    tough(s.mobs[0]);
    move(s, R);
    assert.equal(s.mobs[0].hp, hp);
  }
});

boon('blood', () => {
  const s = holding(['#####', '#k.@#', '#####'], 'blood', { gems: 20 });
  s.mobs[0].x = 2;
  intend(s.mobs[0], 'strike', R);
  assert.ok(one(wait(s), 'bribe'));
  assert.equal(s.hero.hp, 6);
  assert.equal(s.hero.gems, 5);
  intend(s.mobs[0], 'strike', R);
  wait(s);
  assert.equal(s.hero.hp, 5, 'not enough gems left');
});

// Priced at a market: see the same stall with and without it.
boon('haggle', () => {
  const stall = (boons) => {
    const state = startRun({ seed: 'haggle' });
    state.hero.boons = boons;
    Object.assign(state, { status: 'floorDone', exit: 'market' });
    return play(state, { type: 'descend' }).state.stop.options.find((o) => o.kind === 'heal').cost.gems;
  };
  assert.equal(stall([]), 7);
  assert.equal(stall(['haggle']), 5);
});

boon('hearty', () => {
  const s = take('hearty', { hp: 3 });
  assert.equal(s.hero.maxHp, 7);
  assert.equal(s.hero.hp, 5);
});

boon('edge', () => {
  const s = take('edge');
  assert.equal(s.hero.atk, 2);
  const blow = make(LANE, { hero: s.hero });
  tough(blow.mobs[0]);
  move(blow, R);
  assert.equal(blow.mobs[0].hp, 28);
});

boon('thorns', () => {
  const s = holding(['#####', '#k@.#', '#####'], 'thorns');
  tough(s.mobs[0]);
  intend(s.mobs[0], 'strike', R);
  wait(s);
  assert.equal(s.mobs[0].hp, 28);
  const far = holding(['######', '#a.@.#', '######'], 'thorns');
  intend(far.mobs[0], 'arrow', R);
  wait(far);
  assert.equal(far.mobs[0].hp, 2, 'arrows are not up close');
});

boon('aegis', () => {
  const s = holding(['#####', '#k@.#', '#####'], 'aegis');
  assert.equal(s.hero.shield, true);
  intend(s.mobs[0], 'strike', R);
  assert.ok(one(wait(s), 'block'));
  assert.equal(s.hero.hp, 6);
  assert.equal(s.hero.shield, false);
  assert.equal(take('aegis').hero.shield, true);
});

boon('leech', () => {
  const s = holding(['####', '#@y#', '####'], 'leech', { hp: 3, fell: 5 });
  move(s, R);
  assert.equal(s.hero.hp, 4);
});

boon('phoenix', () => {
  const s = holding(hall({ '2,2': '@', '1,2': 'k' }), 'phoenix', { hp: 1 });
  intend(s.mobs[0], 'strike', R);
  const events = wait(s);
  assert.ok(one(events, 'revive'));
  assert.equal(s.hero.hp, 3);
  assert.equal(s.status, 'play');
  assert.equal(s.hero.phoenixUsed, true);
  assert.equal(one(events, 'fire').tiles.length, 8);
  s.hero.hp = 1;
  intend(s.mobs[0], 'strike', R);
  s.mobs[0].stun = 0;
  s.fire.fill(0);
  s.mobs[0].x = 1;
  wait(s);
  assert.equal(s.status, 'dead', 'only once');
});

boon('glass', () => {
  const s = take('glass');
  assert.equal(s.hero.maxHp, 3);
  assert.equal(s.hero.hp, 3);
  const blow = make(LANE, { hero: { boons: ['glass'] } });
  tough(blow.mobs[0]);
  move(blow, R);
  assert.equal(blow.mobs[0].hp, 27);
});

boon('hunger', () => {
  const s = holding(['####', '#@y#', '####'], 'hunger', { hp: 3, fell: 2, inv: { potion: 1 } });
  assert.equal(isLegal(s, { type: 'use', item: 'potion' }), false);
  move(s, R);
  assert.equal(s.hero.hp, 4);
  const heart = holding(['#####', '#@h.#', '#####'], 'hunger', { hp: 3 });
  move(heart, R);
  assert.equal(heart.hero.hp, 3);
});

boon('greedy', () => {
  const s = holding(['####', '#@s#', '####'], 'greedy');
  move(s, R);
  assert.equal(s.hero.gems, 2);
  const run = (boons) => {
    const state = startRun({ seed: 'greedy' });
    state.hero.boons = boons;
    Object.assign(state, { status: 'floorDone', exit: 'hearth' });
    const stop = play(state, { type: 'descend' }).state;
    return play(stop, { type: 'descend' }).state.mobs.length;
  };
  assert.equal(run(['greedy']), run([]) + 2);
});

boon('pact', () => {
  const s = holding(['#####', '#@..#', '#####'], 'pact', { ember: 0 });
  assert.equal(s.hero.hp, 5);
  wait(s);
  assert.equal(s.hero.ember, 1);
  for (let n = 0; n < 9; n++) wait(s);
  assert.deepEqual([s.hero.ember, s.hero.gems], [5, 0], 'and none of it turns to gems');
  assert.equal(holding(['#####', '#@..#', '#####'], 'pact', { hp: 1 }).hero.hp, 1);
});

test('every boon has a test', () => assert.deepEqual([...covered].sort(), Object.keys(BOONS).sort()));

// ---------------------------------------------------------------- looking ahead changes nothing

// States met on real runs, from every hero, the pilot at the wheel.
function samples() {
  const states = [];
  for (const [n, hero] of ['keeper', 'wick', 'ash', 'magpie', 'hollow', 'keeper', 'ash', 'magpie'].entries()) {
    let count = 0;
    fly({ seed: `look${n}`, hero, tier: n % 6 }, undefined, (state) => {
      const winding = state.mobs.some((m) => m.intent?.wait > 0);
      if (state.status !== 'stop' && state.status !== 'floorDone' && (winding || count++ % 23 === 0) && states.length < 40 * (n + 1)) states.push(structuredClone(state));
    });
  }
  return states;
}

test('preview and foresee leave the state alone, and foresee is act on a copy', () => {
  const states = samples();
  assert.ok(states.length > 100);
  assert.ok(states.some((s) => s.mobs.some((m) => m.intent?.wait > 0)), 'some with a big blow still winding up');
  assert.ok(states.some((s) => s.status === 'choosing'));
  for (const s of states) {
    const before = JSON.stringify(s);
    for (const action of legalActions(s)) {
      preview(s, action);
      assert.equal(JSON.stringify(s), before, `preview ${JSON.stringify(action)}`);
      const ahead = foresee(s, action);
      assert.equal(JSON.stringify(s), before, `foresee ${JSON.stringify(action)}`);
      const copy = structuredClone(s);
      const events = act(copy, action);
      assert.deepEqual(ahead.events, events);
      assert.deepEqual(ahead.state, copy);
    }
  }
});

test('preview shows only the hero\'s part, and an illegal action does nothing', () => {
  const s = make(['#####', '#k@.#', '#####']);
  intend(s.mobs[0], 'strike', R);
  assert.equal(preview(s, { type: 'wait' }).state.hero.hp, 6);
  assert.equal(foresee(s, { type: 'wait' }).state.hero.hp, 5);
  assert.deepEqual(act(s, { type: 'move', ...U }), []);
  assert.deepEqual(preview(s, { type: 'move', ...U }).events, []);
});

// ---------------------------------------------------------------- invariants

function sound(s, where) {
  const spots = new Set();
  for (const m of s.mobs) {
    const key = `${m.x},${m.y}`;
    assert.ok(!spots.has(key), `two foes on ${key} ${where}`);
    spots.add(key);
    assert.ok(m.x !== s.hero.x || m.y !== s.hero.y, `${m.kind} on the hero ${where}`);
    assert.ok(m.x >= 0 && m.y >= 0 && m.x < s.w && m.y < s.h, `${m.kind} off the board ${where}`);
    const tile = s.tiles[m.y * s.w + m.x];
    if (m.kind !== 'wisp') assert.ok(!['wall', 'torch', 'cracked', 'locked'].includes(tile), `${m.kind} in ${tile} ${where}`);
    assert.ok(m.hp > 0 && m.hp <= m.maxHp, `${m.kind} hp ${m.hp}/${m.maxHp} ${where}`);
  }
  const { hero } = s;
  assert.ok(hero.hp >= 0 && hero.hp <= hero.maxHp, `hero hp ${hero.hp}/${hero.maxHp} ${where}`);
  assert.equal(hero.hp === 0, s.status === 'dead', where);
  assert.ok(hero.ember >= 0 && hero.ember <= hero.maxEmber, `ember ${hero.ember}/${hero.maxEmber} ${where}`);
  assert.ok(hero.gems >= 0, `gems ${hero.gems} ${where}`);
  assert.ok(Object.values(hero.inv).every((n) => n >= 0), `inventory ${where}`);
  assert.ok(['floor', 'stairs', 'spikes', 'door'].includes(s.tiles[hero.y * s.w + hero.x]), `hero's footing ${where}`);
  for (const t of s.threats) assert.ok(t.x >= 0 && t.y >= 0 && t.x < s.w && t.y < s.h, `${t.source} threat off the board ${where}`);
}

test('random play on real floors never breaks the board', () => {
  const heroes = ['keeper', 'wick', 'ash', 'magpie', 'hollow'];
  let taken = 0;
  for (let n = 0; n < 150; n++) {
    let seed = n + 1;
    const roll = (size) => (seed = (seed * 48271) % 2147483647) % size;
    let state = startRun({ seed: `fuzz${n}`, hero: heroes[n % 5], tier: n % 6 });
    // Start anywhere in the descent, well stocked, so that the late foes turn up too.
    const depth = n % 9;
    if (depth) {
      Object.assign(state, { status: 'floorDone', exit: n % 2 ? 'skull' : 'forge' });
      state.run.depth = depth;
      ({ state } = play(state, { type: 'descend' }));
      if (state.status === 'stop') ({ state } = play(state, { type: 'descend' }));
    }
    Object.assign(state.hero.inv, { potion: 2, bomb: 3, knife: 3, blink: 2, frost: 2 });
    state.hero.hp = state.hero.maxHp = 12;
    state.hero.skills = [state.hero.skills[0], ...['dash', 'bolt', 'flare', 'hook', 'swap', 'whirl', 'lure', 'heave'].filter((id) => id !== state.hero.skills[0].id)
      .slice(n % 5, (n % 5) + 2).map((id) => ({ id, plus: n % 2 === 0 }))];
    for (let step = 0; step < 100 && !['dead', 'won'].includes(state.status); step++) {
      if (step % 7 === 0) state.hero.ember = state.hero.maxEmber;
      const actions = runActions(state);
      assert.ok(actions.length, `stuck in ${state.status}`);
      // Mostly act, rarely stand about.
      let action = actions[roll(actions.length)];
      if (action.type === 'wait') action = actions[roll(actions.length)];
      ({ state } = play(state, action));
      taken++;
      if (state.status !== 'stop') sound(state, `(fuzz${n} step ${step} ${JSON.stringify(action)})`);
      else assert.ok(state.hero.gems >= 0 && !state.stop.options.some((_, k) => canTake(state, k) && state.hero.hp <= 0));
    }
  }
  assert.ok(taken > 3000, `${taken} actions`);
});
