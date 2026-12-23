import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { addEnemy, choose, createRun, loadIsland, payout, step, swapHands, TICK } from './engine.js';
import { damageEnemy, stun } from './arms.js';
import { play } from './bot.js';
import { depthAt, familySets } from './common.js';
import {
  BARGAINS, BOSSES, CHARMS, CREATURES, FAMILIES, FLOW, HEADWINDS, HERO, ISLANDS_PER_SKY, ISLES, RARITIES, SHOP, SKIES, STREAKS,
  TRIALS, TWISTS, UNLOCKS, WEAPONS,
} from './content.js';
import { muster } from './foes.js';
import { generateIsland } from './gen.js';
import { gainSurge, hurtHero, speed } from './hero.js';
import { tileAt } from './terrain.js';

// ---------------------------------------------------------------- hand-made islands

const TILES = { ' ': 'void', '.': 'ground', '#': 'rock', '^': 'thorn', V: 'vent' };

// A small island drawn as rows. '@' is the hero, 'G' a gate spot, 'S' a spawn point, 'C' a chest.
function room(rows, {
  weapon = 'sling', level = 1, offhand = null, charms = {}, bargains = [], waves = [], reward = 'charm', type, trial, boss,
  seed = 1, unlocks, tier, sky = 0, island = 0,
} = {}) {
  const w = Math.max(...rows.map((r) => r.length));
  const isle = { type, w, h: rows.length, tiles: [], vents: [], spawns: [], gates: [], treasure: [], camps: [], stalls: [], start: null };
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      const char = row[x] ?? ' ';
      const at = { x: x + 0.5, y: y + 0.5 };
      if (char === '@') isle.start = at;
      if (char === 'G') isle.gates.push(at);
      if (char === 'S') isle.spawns.push(at);
      if (char === 'V') isle.vents.push(at);
      if (char === 'C') isle.treasure.push({ kind: 'chest', value: 1, ...at });
      isle.tiles.push(TILES[char] ?? 'ground');
    }
  });
  isle.boss = { x: w / 2, y: 3.5 };
  const s = createRun({ seed, weapon, unlocks, tier });
  Object.assign(s.progress, { sky, island });
  s.hero.weapon.level = level;
  if (offhand) s.hero.offhand = { level: 1, ...offhand };
  s.hero.charms = { ...charms };
  s.hero.sets = familySets(charms);
  s.hero.bargains = [...bargains];
  s.hero.dashMax = 1 + (charms.secondwind ?? 0);
  loadIsland(s, isle, { reward, waves, trial, boss });
  s.hero.invuln = 0;
  return s;
}

// Open ground with a rim of sky, the hero in the middle unless told otherwise.
const open = (w = 17, h = 17, start = [w >> 1, h >> 1]) =>
  Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) return ' ';
    return x === start[0] && y === start[1] ? '@' : '.';
  }).join(''));

// Open ground with spawn points and gates, for foes that arrive or blink.
function arena(w = 19, h = 19) {
  const rows = open(w, h).map((r) => r.split(''));
  for (const [x, y] of [[5, 5], [13, 5], [5, 13], [13, 13], [9, 4], [9, 14], [4, 9], [14, 9]]) rows[y][x] = 'S';
  rows[2][3] = rows[2][w - 4] = 'G';
  return rows.map((r) => r.join(''));
}

// Advance `seconds` holding one input, collecting events. dash and surge are pressed on the first tick only.
function hold(s, seconds, input = {}) {
  const events = [];
  for (let i = 0; i < Math.max(1, Math.round(seconds / TICK)); i++) {
    events.push(...step(s, { mx: 0, my: 0, ...input, dash: !i && Boolean(input.dash), surge: !i && Boolean(input.surge) }));
  }
  return events;
}

// Step until `done` or the time is up, keeping the hero from harm if `safe`.
function until(s, done, { seconds = 20, safe = false, input = () => ({}) } = {}) {
  const events = [];
  for (let i = 0; i < seconds / TICK && !done(events) && (s.status === 'play' || s.status === 'cleared'); i++) {
    if (safe) s.hero.invuln = 1;
    events.push(...step(s, { mx: 0, my: 0, ...input(i) }));
  }
  return events;
}

const of = (events, type) => events.filter((e) => e.type === type);
const RIGHT = { mx: 1, my: 0 };
const LEFT = { mx: -1, my: 0 };
const at = (s, dx, dy = 0) => [s.hero.x + dx, s.hero.y + dy];
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a, b, within = 1e-6) => Math.abs(a - b) <= within;

function put(s, p) {
  Object.assign(s.hero, { x: p.x, y: p.y, lastGround: { x: p.x, y: p.y } });
}

// A foe that just stands there, very hard to fell.
const dummy = (s, x, y, kind = 'mite', extra = {}) =>
  addEnemy(s, kind, x, y, { mode: 'recover', t: 1e9, hp: 1e6, maxHp: 1e6, ...extra });

// Keep the hands from attacking, so that only what is under test does harm.
function stayHands(s) {
  for (const hand of s.hands) hand.cool = 1e9;
  return s;
}

// What one blow of `base` takes off a fresh dummy.
function blow(s, foe, base = 100, from = s.hero, source = 'test') {
  const before = foe.hp;
  damageEnemy(s, foe, base, from.x, from.y, source);
  return before - foe.hp;
}
const blowWith = (opts, fx = () => {}) => {
  const s = room(open(), opts);
  const foe = dummy(s, ...at(s, 4));
  fx(s, foe);
  return blow(s, foe);
};

const gourdOn = (s, e, damage = 99) => s.gourds.push({
  id: 90000 + s.gourds.length, x: e.x, y: e.y, sx: e.x, sy: e.y, tx: e.x, ty: e.y, progress: 0.999, dur: 1, radius: 0.5, damage, split: 0, small: false, kind: 'gourd',
});

// Drop something heavy on each of `foes`, and run the tick in which it lands.
function fell(s, foes = s.enemies) {
  for (const e of foes) {
    Object.assign(e, { buried: false, guard: 0, shield: 0, hp: 0.01 });
    gourdOn(s, e);
  }
  s.hero.invuln = 1;
  return hold(s, TICK);
}

// Play an island out by felling whatever turns up.
function finish(s, seconds = 90) {
  const events = [];
  for (let i = 0; i < seconds / TICK && s.status === 'play'; i++) {
    s.hero.invuln = 1;
    events.push(...(s.enemies.length ? fell(s) : hold(s, TICK)));
  }
  return events;
}

// Take or leave whatever menus are open, collecting them.
function drain(s, index = 0) {
  const offers = [];
  while (s.offer) {
    offers.push(s.offer);
    assert.ok(offers.length < 8, 'menus never end');
    choose(s, s.offer.choices[index] ? index : 0);
  }
  return offers;
}

// Wait for the first gate to open and arm, then walk into it.
function enter(s, gate = 0) {
  const g = s.gates[gate];
  if (gap(g, s.hero) < 2) s.hero.y += 2.5;
  until(s, () => g.armed, { seconds: 2, safe: true });
  assert.ok(g.armed, 'gate never armed');
  put(s, g);
  s.hero.invuln = 1;
  return hold(s, TICK);
}

// Arrive on a real island through a gate, the way a run does. `island` is its place in the sky, 1 to 4.
function arrive(isle, { island = 1, sky = 0, seed = 1, trial = null, boss = null, reward = 'feast', before = () => {} } = {}) {
  const s = createRun({ seed, weapon: 'sling' });
  Object.assign(s.progress, { sky, island: island - 1 });
  loadIsland(s, generateIsland({ seed, type: 'shrine' }), { isle: 'shrine', reward: null });
  Object.assign(s.gates[0], { isle, reward: ISLES[isle].reward ? reward : null, family: null, trial, boss });
  before(s);
  assert.equal(of(enter(s), 'island')[0].isle, isle);
  return s;
}

// Buy something from a stall set down under the hero. Goes through the same code as any purchase.
function stall(s, goods) {
  s.status = 'cleared';
  s.gates = [];
  s.stalls = [{ id: null, name: 'Test', text: '', level: 1, price: 0, sold: false, armed: true, r: 0.6, x: s.hero.x, y: s.hero.y, ...goods }];
  hold(s, TICK);
  assert.equal(s.status, 'shop');
  return s.offer;
}

function buy(s, id) {
  stall(s, { item: 'charm', id, rarity: CHARMS[id].rarity, level: (s.hero.charms[id] ?? 0) + 1 });
  const events = choose(s, 0);
  return events;
}

function strikeBargain(s, id) {
  const offer = stall(s, { item: 'altar' });
  offer.choices[0] = { ...offer.choices[0], id, name: BARGAINS[id].name };
  return choose(s, 0);
}

const shotAt = (s, dx, dy, vx, vy, extra) => {
  const b = { id: 80000 + s.shots.length, hostile: true, kind: 'seed', x: s.hero.x + dx, y: s.hero.y + dy, vx, vy, r: 0.3, damage: 1, life: 9, by: 'spitter', homing: 0, ...extra };
  s.shots.push(b);
  return b;
};
const poke = (s) => shotAt(s, 0, 0, 0, 0);
const blowAt = (s, x, y, extra) => s.telegraphs.push({
  id: 70000 + s.telegraphs.length, shape: 'circle', attack: 'strike', owner: 0, x, y, r: 2, dur: 0.1, progress: 0, damage: 1, hurts: true, by: 'lightning', ...extra,
});

// ---------------------------------------------------------------- determinism

test('the simulation takes no randomness or time from outside the seed', () => {
  for (const file of ['engine', 'hero', 'arms', 'foes', 'gen', 'common', 'terrain', 'content', 'bot']) {
    const code = readFileSync(new URL(`./${file}.js`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.doesNotMatch(code, /Math\.random|\bDate\b|performance\.now|crypto\./, `${file}.js`);
  }
});

test('the same seed and inputs replay to the same events and state', () => {
  const run = (seed) => {
    const s = createRun({ seed });
    const log = choose(s, 1);
    for (let i = 0; i < 2400 && s.status !== 'dead'; i++) {
      if (s.offer) log.push(...choose(s, 0));
      const a = (i / 90) % (Math.PI * 2);
      s.hero.invuln = 1;
      log.push(...step(s, { mx: Math.cos(a) * 0.4, my: -0.9, dash: i % 140 === 0, surge: i % 500 === 499 }));
    }
    return JSON.stringify([log, s]);
  };
  assert.equal(run('replay'), run('replay'));
  assert.notEqual(run('replay'), run('other'));
});

test('a played run replays exactly', () => {
  const run = () => {
    const s = createRun({ seed: 12 });
    const log = [];
    play(s, { seconds: 150, onEvent: (e) => log.push(e) });
    assert.ok(s.tick > 1000);
    return JSON.stringify([log, s]);
  };
  assert.equal(run(), run());
});

// ---------------------------------------------------------------- the status machine

test('a run opens with a choice of weapons, then a camp island', () => {
  const s = createRun({ seed: 'today', mode: 'daily' });
  assert.equal(s.status, 'weapon');
  assert.equal(new Set(s.offer.choices.map((c) => c.id)).size, 3);
  assert.deepEqual(step(s, RIGHT), [], 'the world waits');
  const { id } = s.offer.choices[2];
  const events = choose(s, 2);
  assert.deepEqual(events.map((e) => e.type), ['pick', 'island']);
  assert.deepEqual([s.status, s.hero.weapon.id, s.progress.isle, s.progress.reward, s.offer], ['play', id, 'camps', 'charm', null]);
});

test('camps: foes sleep up the island and wake when the hero comes near', () => {
  const s = arrive('camps');
  assert.ok(s.enemies.length && s.enemies.every((e) => e.asleep && gap(e, s.hero) > 6));
  assert.equal(s.progress.left, s.enemies.length + s.waveList.slice(s.progress.wave).flat().length);
  const still = s.enemies.map((e) => [e.x, e.y]);
  const quiet = hold(s, 4);
  assert.deepEqual(s.enemies.map((e) => [e.x, e.y]), still);
  assert.deepEqual(quiet.filter((e) => ['wake', 'waveStart', 'spawnWarn', 'telegraph'].includes(e.type)), []);
  const first = s.enemies[0];
  s.hero.x = first.x + 1;
  s.hero.y = first.y;
  const woke = of(hold(s, TICK), 'wake');
  assert.equal(first.asleep, false);
  assert.ok(woke.length && woke[0].count >= 1);
});

test('camps: hurting a sleeper wakes its camp and no other', () => {
  const s = arrive('camps', { island: 3 });
  const camps = new Set(s.enemies.map((e) => e.camp));
  assert.ok(camps.size >= 2);
  const last = Math.max(...camps);
  const foe = s.enemies.find((e) => e.camp === last);
  gourdOn(s, foe, 0.1);
  const events = hold(s, TICK);
  assert.equal(of(events, 'wake').length, 1);
  assert.ok(s.enemies.filter((e) => e.camp === last).every((e) => !e.asleep));
  assert.ok(s.enemies.filter((e) => e.camp !== last).every((e) => e.asleep));
});

test('camps: felling the last foe clears, opens two gates and pays the promised prize', () => {
  const s = room(arena(), { waves: [['mite', 'mite'], ['spitter']] });
  assert.equal(s.progress.left, 3);
  const events = finish(s);
  assert.deepEqual(of(events, 'waveStart').map((e) => e.wave), [1, 2]);
  assert.equal(of(events, 'spawnWarn').length, 3);
  assert.equal(of(events, 'spawn').length, 3);
  assert.equal(of(events, 'cleared').length, 1);
  assert.equal(of(events, 'gateOpen').length, 2);
  assert.deepEqual([s.status, s.offer.type, s.offer.found, s.progress.left, s.stats.kills, s.stats.islands], ['reward', 'charm', true, 0, 3, 1]);
  choose(s, 0);
  assert.equal(s.status, 'cleared');
  const gate = s.gates[0];
  const walked = enter(s);
  assert.deepEqual(of(walked, 'gate').map((e) => [e.isle, e.reward]), [[gate.isle, gate.reward]]);
  assert.deepEqual([s.progress.island, s.progress.isle], [1, gate.isle]);
});

test('elite: one big foe with a twist, carrying a lucky chest', () => {
  const s = arrive('elite', { island: 2 });
  const elites = [...s.enemies.filter((e) => e.elite), ...s.waveList.slice(s.progress.wave).flat().filter((k) => k.startsWith('elite:'))];
  assert.equal(elites.length, 1);
  const lit = room(open(), { waves: [] });
  const big = dummy(lit, ...at(lit, 4), 'ram', { elite: true });
  assert.ok(big.r > CREATURES.ram.r);
  fell(lit, [big]);
  assert.deepEqual(lit.pickups.filter((p) => p.kind === 'chest').map((p) => p.value), [2]);
  const real = arrive('elite', { island: 2 });
  for (let i = 0; i < 3000 && !real.enemies.some((e) => e.elite); i++) {
    real.hero.invuln = 1;
    if (real.enemies.length) fell(real);
    else hold(real, TICK);
  }
  assert.equal(real.enemies.find((e) => e.elite).twists.length, 1);
});

test('ambush: foes keep coming until the time is up, and the wind takes the rest', () => {
  const s = arrive('ambush', { island: 2 });
  const limit = s.progress.timeLimit;
  assert.ok(limit > 10 && s.progress.timer === limit);
  const events = [];
  let waves = 0;
  while (s.status === 'play' && s.tick < 6000) {
    const got = s.enemies.length ? fell(s) : hold(s, TICK);
    s.hero.invuln = 1;
    events.push(...got);
    if (of(got, 'spawnWarn').length) waves++;
  }
  assert.ok(waves >= 3, `${waves} groups`);
  assert.equal(of(events, 'turn').length, 1);
  assert.equal(of(events, 'cleared').length, 1);
  assert.ok(near(s.progress.timer, 0));
  assert.equal(s.enemies.length, 0);
});

test('ambush: standing idle still ends it on time', () => {
  const s = arrive('ambush', { island: 2 });
  const limit = s.progress.timeLimit;
  const start = s.tick;
  const events = [];
  // A chest may turn up where the hero stands; take it and carry on waiting.
  while (!of(events, 'turn').length && s.tick - start < (limit + 2) / TICK) {
    drain(s);
    events.push(...until(s, (all) => of(all, 'turn').length, { seconds: limit, safe: true }));
  }
  assert.ok(near((s.tick - start) * TICK, limit, 0.1), String((s.tick - start) * TICK));
});

test('crumbling: the gates are open from the start and the ground falls away', () => {
  const s = arrive('crumble', { island: 2 });
  assert.equal(s.status, 'play');
  assert.equal(s.gates.length, 2);
  const land = () => s.map.tiles.filter((t) => t !== 'void').length;
  const before = land();
  const events = until(s, () => false, { seconds: 8, safe: true });
  assert.ok(of(events, 'crack').length);
  assert.ok(of(events, 'terrain').some((e) => e.kind === 'crumble' && e.tiles.length));
  assert.ok(land() < before);
  assert.equal(s.status, 'play', 'waiting does not clear it');
});

test('crumbling: reaching a gate ends it, pays the prize, and then leads on', () => {
  const s = arrive('crumble', { island: 2, reward: 'pick' });
  const gate = s.gates[1];
  const events = enter(s, 1);
  assert.equal(of(events, 'cleared').length, 1);
  assert.deepEqual([s.status, s.offer.choices.length], ['reward', 3]);
  const after = choose(s, 0);
  assert.equal(of(after, 'gate')[0].isle, gate.isle);
  assert.equal(of(after, 'island')[0].island, 3);
});

test('crumbling: ground that goes from under the hero sweeps them back a heart down', () => {
  const s = arrive('crumble', { island: 2 });
  const events = until(s, (all) => of(all, 'sweptBack').length, { seconds: 60 });
  assert.equal(of(events, 'sweptBack').length >= 1, true);
  assert.ok(of(events, 'heroHurt').some((e) => e.by === 'fall'));
});

// A gauntlet with one foe to fell, the clock as given.
function gauntlet(late) {
  const s = stayHands(room(arena(), { waves: [['mite']], reward: 'feast' }));
  s.progress.isle = 'gauntlet';
  s.progress.timer = s.progress.timeLimit = 5;
  const events = late ? until(s, () => false, { seconds: 6, safe: true }) : [];
  events.push(...finish(s));
  return { s, events };
}

test('gauntlet: a real one is on the clock', () => {
  const s = arrive('gauntlet', { island: 2 });
  assert.ok(s.progress.timeLimit > 10);
  hold(s, 1);
  assert.ok(near(s.progress.timer, s.progress.timeLimit - 1, 0.05));
});

test('gauntlet: beating the clock adds a lucky charm to the prize', () => {
  const { s, events } = gauntlet(false);
  assert.equal(of(events, 'timeUp').length, 0);
  assert.deepEqual([s.status, s.offer.type, s.offer.found], ['reward', 'charm', true]);
  choose(s, 0);
  assert.equal(s.status, 'cleared');
});

test('gauntlet: when time is up only the gate prize is paid', () => {
  const { s, events } = gauntlet(true);
  assert.equal(of(events, 'timeUp').length, 1);
  assert.equal(s.status, 'cleared');
  assert.equal(s.offer, null);
});

test('trial, frenzy: hero and foes are faster', () => {
  const run = (trial) => {
    const s = room(open(), { weapon: 'lance', trial });
    const foe = addEnemy(s, 'mite', ...at(s, -5, -3));
    hold(s, 0.3, RIGHT);
    return [s.hero.vx, gap(foe, { x: s.hero.x - 5 - s.hero.vx * 0.3, y: s.hero.y - 3 }), speed(s)];
  };
  const [plain, , base] = run(null);
  const [fast, , quick] = run('frenzy');
  assert.ok(fast > plain && quick > base);
});

test('trial, lights out: the hero sees only so far', () => {
  const s = arrive('trial', { island: 2, trial: 'dark' });
  assert.equal(s.progress.trial, 'dark');
  assert.ok(s.light > 0 && s.light < 8);
});

test('trial, updraft: everyone flies and nobody comes down', () => {
  const s = arrive('trial', { island: 2, trial: 'updraft' });
  hold(s, 6);
  assert.deepEqual([s.hero.flying, s.hero.unlimited], [true, true]);
  assert.ok(s.enemies.length && s.enemies.every((e) => e.flying));
});

test('trial, swarm: only mites', () => {
  const s = arrive('trial', { island: 2, trial: 'swarm' });
  const all = [...s.enemies.map((e) => e.kind), ...s.waveList.slice(s.progress.wave).flat()];
  assert.ok(all.length > 8 && all.every((k) => k === 'mite'));
});

test('every trial can be cleared for its prize', () => {
  for (const trial of Object.keys(TRIALS)) {
    const s = arrive('trial', { island: 2, trial, reward: 'pick' });
    finish(s);
    assert.equal(s.offer?.choices.length, 3, trial);
  }
});

test('lair: something big lives there, and its hoard is a choice of three', () => {
  for (const [boss] of Object.entries(BOSSES).filter(([, b]) => !b.keeper)) {
    const s = arrive('lair', { island: 3, sky: BOSSES[boss].sky, boss });
    const events = until(s, () => s.enemies.length, { seconds: 4, safe: true });
    assert.equal(of(events, 'spawn')[0].kind, boss);
    assert.ok(s.enemies[0].boss);
    finish(s);
    assert.deepEqual([s.status, s.offer.type, s.offer.choices.length], ['reward', 'charm', 3], boss);
    choose(s, 0);
    assert.equal(s.status, 'cleared');
    assert.equal(s.stats.bosses, 0, 'only keepers count');
  }
});

test('vault: no fight, and every chest opened wakes more traps', () => {
  const s = arrive('vault', { island: 2 });
  assert.equal(s.status, 'cleared');
  assert.equal(s.gates.length, 2);
  const chests = s.pickups.filter((p) => p.kind === 'chest');
  assert.equal(chests.length, 3);
  assert.deepEqual(hold(s, 3).filter((e) => e.type === 'telegraph'), [], 'quiet until opened');
  const darts = [];
  chests.forEach((chest, i) => {
    put(s, chest);
    s.hero.invuln = 1;
    const events = hold(s, TICK);
    assert.deepEqual(of(events, 'trap').map((e) => e.opened), [i + 1]);
    assert.equal(s.status, 'reward');
    drain(s);
    s.telegraphs = [];
    s.trap.wait = 0;
    s.hero.invuln = 1;
    darts.push(of(hold(s, TICK), 'telegraph').length);
    assert.equal(s.status, 'cleared');
  });
  assert.ok(darts[0] >= 1 && darts[1] > darts[0] && darts[2] > darts[1], String(darts));
  assert.equal(s.stats.vaults, 1);
});

test('shrine: up to two bargains, then the altar is done', () => {
  const s = arrive('shrine');
  assert.equal(s.status, 'cleared');
  const [altar] = s.stalls;
  const touch = () => {
    put(s, { x: altar.x + 2, y: altar.y });
    hold(s, TICK);
    put(s, altar);
    hold(s, TICK);
  };
  for (const n of [1, 2]) {
    touch();
    assert.deepEqual([s.status, s.offer.type, s.offer.choices.length, s.offer.canSkip], ['shop', 'bargain', 3, true]);
    assert.ok(s.offer.choices.every((c) => c.kind === 'bargain' && c.bane === BARGAINS[c.id].bane && !s.hero.bargains.includes(c.id)));
    choose(s, 2);
    drain(s);
    assert.equal(s.hero.bargains.length, n);
    assert.equal(s.status, 'cleared');
  }
  assert.equal(altar.sold, true);
  touch();
  assert.equal(s.offer, null);
});

test('shrine: the altar can be left alone', () => {
  const s = arrive('shrine');
  put(s, s.stalls[0]);
  hold(s, TICK);
  choose(s, -1);
  assert.deepEqual([s.status, s.hero.bargains.length, s.stalls[0].sold], ['cleared', 0, false]);
});

function visit(s, i) {
  const t = s.stalls[i];
  put(s, { x: t.x, y: t.y + 1.6 });
  hold(s, TICK);
  put(s, t);
  hold(s, TICK);
}

test('peddler: six stalls, priced from the tables', () => {
  const s = arrive('peddler');
  assert.equal(s.status, 'cleared');
  assert.deepEqual(s.stalls.map((t) => t.item), ['heart', 'charm', 'charm', 'charm', 'hone', 'restock']);
  for (const t of s.stalls) assert.equal(t.price, t.item === 'charm' ? RARITIES[t.rarity].price : SHOP[t.item].price, t.item);
  assert.equal(new Set(s.stalls.filter((t) => t.item === 'charm').map((t) => t.id)).size, 3);
});

test('peddler: what cannot be afforded stays put, and leaving is free', () => {
  const s = arrive('peddler');
  s.hero.motes = 0;
  visit(s, 1);
  assert.deepEqual([s.status, s.offer.choices[0].affordable], ['shop', false]);
  const before = JSON.stringify(s);
  assert.deepEqual(choose(s, 0), []);
  assert.equal(JSON.stringify(s), before);
  choose(s, -1);
  assert.equal(s.status, 'cleared');
  hold(s, 0.3);
  assert.equal(s.status, 'cleared', 'does not reopen until the hero steps off');
});

test('peddler: buying takes the motes and empties the stall', () => {
  const s = arrive('peddler');
  s.hero.motes = 500;
  const goods = s.stalls[1];
  visit(s, 1);
  choose(s, 0);
  assert.deepEqual([s.hero.motes, s.hero.charms[goods.id], goods.sold, s.status], [500 - goods.price, 1, true, 'cleared']);
  visit(s, 1);
  assert.equal(s.offer, null);
  visit(s, 4);
  choose(s, 0);
  assert.deepEqual([s.hero.weapon.level, s.hero.motes], [2, 500 - goods.price - SHOP.hone.price]);
  s.hero.hp = 1;
  visit(s, 0);
  choose(s, 0);
  assert.equal(s.hero.hp, 3);
});

test('peddler: shaking the cart lays out new charms, and can be done again', () => {
  const s = arrive('peddler');
  s.hero.motes = 500;
  const shelves = () => s.stalls.filter((t) => t.item === 'charm').map((t) => t.id);
  const seen = new Set(shelves());
  visit(s, 1);
  choose(s, 0);
  for (let i = 1; i <= 3; i++) {
    visit(s, 5);
    choose(s, 0);
    assert.ok(s.stalls.filter((t) => t.item === 'charm').every((t) => !t.sold));
    for (const id of shelves()) seen.add(id);
    assert.equal(s.stalls[5].sold, false);
  }
  assert.ok(seen.size > 3);
});

test('peddler: with nothing left to sharpen there is a fourth charm instead', () => {
  const s = arrive('peddler', { before: (t) => (t.hero.weapon.level = 3) });
  assert.deepEqual(s.stalls.map((t) => t.item), ['heart', 'charm', 'charm', 'charm', 'charm', 'restock']);
});

test('the fourth island leads only to the keeper of the sky', () => {
  for (let seed = 0; seed < 12; seed++) {
    const s = room(arena(), { waves: [['mite']], reward: 'feast', island: ISLANDS_PER_SKY - 1, sky: seed % 3, seed });
    finish(s);
    drain(s);
    assert.equal(s.gates.length, 1);
    assert.equal(s.gates[0].isle, 'boss');
    assert.equal(BOSSES[s.gates[0].boss].sky, seed % 3);
    assert.ok(BOSSES[s.gates[0].boss].keeper);
  }
});

const keepers = Object.entries(BOSSES).filter(([, b]) => b.keeper);

test('boss: a felled keeper gives a charm choice, then a hone, then the next sky', () => {
  for (const [boss, b] of keepers.filter(([, k]) => k.sky < SKIES.length - 1)) {
    const s = arrive('boss', { island: ISLANDS_PER_SKY, sky: b.sky, boss });
    finish(s);
    assert.equal(s.stats.bosses, 1, boss);
    assert.deepEqual(drain(s).map((o) => o.type), ['charm', 'hone'], boss);
    assert.equal(s.status, 'cleared');
    assert.equal(s.gates.length, 2);
    enter(s);
    assert.deepEqual([s.progress.sky, s.progress.island], [b.sky + 1, 0]);
  }
});

test('felling the third keeper wins the run', () => {
  for (const [boss, b] of keepers.filter(([, k]) => k.sky === SKIES.length - 1)) {
    const s = arrive('boss', { island: ISLANDS_PER_SKY, sky: b.sky, boss });
    const events = finish(s);
    assert.equal(s.status, 'won', boss);
    assert.equal(of(events, 'won')[0].score, s.score);
    assert.ok(s.stats.won && s.score > 2000);
    assert.equal(s.offer, null);
    assert.deepEqual([hold(s, 1), choose(s, 0), swapHands(s)], [[], [], []]);
  }
});

test('running out of hearts ends the run', () => {
  const s = room(open(), { weapon: 'lance' });
  s.hero.hp = 1;
  blowAt(s, s.hero.x, s.hero.y, { damage: 2, by: 'thunderhead' });
  const events = hold(s, 0.2);
  assert.equal(s.status, 'dead');
  assert.equal(of(events, 'dead')[0].by, 'thunderhead');
  assert.deepEqual([hold(s, 1), choose(s, 0)], [[], []]);
});

// ---------------------------------------------------------------- menus

// A choice of three charms, as a Choice island pays.
function choiceOfThree(opts = {}) {
  const s = room(arena(), { waves: [['mite']], reward: 'pick', ...opts });
  finish(s);
  assert.equal(s.status, 'reward');
  return s;
}

// One charm found, to take or leave.
function found(opts = {}) {
  const s = room(arena(), { waves: [['mite']], reward: 'charm', ...opts });
  finish(s);
  assert.ok(s.offer.found);
  return s;
}

function unchanged(s, index) {
  const before = JSON.stringify(s);
  assert.deepEqual(choose(s, index), [], `index ${index}`);
  assert.equal(JSON.stringify(s), before, `index ${index}`);
}

test('choose: illegal calls change nothing', () => {
  const start = createRun({ seed: 1 });
  for (const i of [-1, -2, 3, 9, undefined]) unchanged(start, i);
  const three = choiceOfThree();
  for (const i of [3, -2, -3]) unchanged(three, i);
  choose(three, 0);
  for (const i of [0, -1, -2]) unchanged(three, i);
  const shop = room(open(), {});
  stall(shop, { item: 'heart', price: 15 });
  unchanged(shop, 0);
});

test('choose: a pick applies and play goes on', () => {
  const s = choiceOfThree();
  const { id } = s.offer.choices[1];
  const events = choose(s, 1);
  assert.equal(of(events, 'pick')[0].id, id);
  assert.equal(s.hero.charms[id], 1);
  assert.equal(s.status, 'cleared');
});

test('choose: a find can be scrapped for motes, by its rarity', () => {
  for (let seed = 0; seed < 8; seed++) {
    const s = found({ seed });
    const { scrap, choices } = s.offer;
    assert.ok(s.offer.canSkip);
    assert.equal(scrap, RARITIES[choices[0].rarity].scrap);
    const before = s.hero.motes;
    const events = choose(s, -1);
    assert.equal(of(events, 'scrap')[0].motes, scrap);
    assert.equal(s.hero.motes, before + scrap);
    assert.deepEqual(s.hero.charms, {});
    assert.equal(s.status, 'cleared');
  }
});

test('choose: rerolls draw again only while any are left', () => {
  assert.equal(found().offer.canReroll, false);
  const s = found({ unlocks: ['reroll', 'reroll2'] });
  assert.equal(s.rerolls, 3);
  const seen = new Set([s.offer.choices[0].id]);
  for (let left = 2; left >= 0; left--) {
    assert.ok(s.offer.canReroll);
    const events = choose(s, -2);
    assert.equal(of(events, 'reroll').length, 1);
    assert.equal(s.rerolls, left);
    seen.add(s.offer.choices[0].id);
  }
  assert.equal(s.offer.canReroll, false);
  unchanged(s, -2);
  assert.ok(seen.size > 1);
});

test('prizes come one menu at a time', () => {
  const s = arrive('boss', { island: ISLANDS_PER_SKY, boss: 'roc' });
  finish(s);
  assert.equal(s.offer.type, 'charm');
  const events = choose(s, 0);
  assert.equal(of(events, 'offer').length, 1);
  assert.deepEqual([s.offer.type, s.status], ['hone', 'reward']);
  choose(s, 0);
  assert.deepEqual([s.offer, s.status], [null, 'cleared']);
});

test('a hone offers only weapons that can still be sharpened', () => {
  const s = room(arena(), { waves: [['mite']], reward: 'hone', level: 2, offhand: { id: 'storm', level: 3 } });
  finish(s);
  assert.deepEqual(s.offer.choices.map((c) => [c.kind, c.id, c.level, c.hand]), [['upgrade', 'sling', 3, 0]]);
  unchanged(s, -1);
  choose(s, 0);
  assert.equal(s.hero.weapon.level, 3);
});

// ---------------------------------------------------------------- the hero

const GAP = ['          ', ' ....  .. ', ' .@..  .. ', ' ....  .. ', '          '];

test('a grounded hero cannot walk into open sky, and slides along its edge', () => {
  const s = room(GAP);
  hold(s, 2, RIGHT);
  assert.ok(near(s.hero.x, 5 - s.hero.r, 0.01), `stopped at ${s.hero.x}`);
  const { y } = s.hero;
  hold(s, 0.2, { mx: 0.7, my: 0.7 });
  assert.ok(s.hero.y > y + 0.4);
  assert.equal(s.hero.flying, false);
});

test('a move longer than 1 is shortened', () => {
  const a = room(open());
  const b = room(open());
  hold(a, 0.5, { mx: 5, my: 5 });
  hold(b, 0.5, { mx: Math.SQRT1_2, my: Math.SQRT1_2 });
  assert.ok(near(a.hero.x, b.hero.x) && near(a.hero.y, b.hero.y));
});

test('rock blocks, and thorns hurt those on foot', () => {
  const s = room(['       ', ' @#... ', ' ^.... ', '       ']);
  hold(s, 1, RIGHT);
  assert.ok(s.hero.x < 2);
  const events = hold(s, 0.4, { mx: 0, my: 1 });
  assert.deepEqual(of(events, 'heroHurt').map((e) => e.by), ['thorn']);
  assert.equal(s.hero.hp, HERO.hearts - 1);
  assert.equal(of(hold(s, 1.2), 'heroHurt').length, 1, 'and again after a moment');
});

test('dash crosses a gap only when it comes down on ground', () => {
  const across = room(['        ', ' .@ ... ', '        ']);
  across.hero.x = 2.7;
  hold(across, 0.3, { ...RIGHT, dash: true });
  assert.ok(across.hero.x > 4.3, `landed at ${across.hero.x}`);
  const short = room(['           ', ' .@     .. ', '           ']);
  hold(short, 0.3, { ...RIGHT, dash: true });
  assert.ok(short.hero.x < 3, 'stops at the edge');
  assert.equal(short.hero.hp, HERO.hearts);
});

test('a dash spends a charge that comes back after its recharge time', () => {
  const s = room(open());
  assert.equal(of(hold(s, TICK, { ...RIGHT, dash: true }), 'dash').length, 1);
  assert.equal(s.hero.dashCharges, 0);
  hold(s, 0.3);
  assert.equal(of(hold(s, TICK, { dash: true }), 'dash').length, 0);
  hold(s, HERO.dashRecharge - 0.45);
  assert.equal(s.hero.dashCharges, 0);
  hold(s, 0.2);
  assert.deepEqual([s.hero.dashCharges, s.hero.dashRecharge], [1, 1]);
});

test('a dashing hero cannot be hurt', () => {
  const s = room(open());
  hold(s, TICK, { ...RIGHT, dash: true });
  poke(s);
  assert.equal(of(hold(s, TICK * 4, RIGHT), 'heroHurt').length, 0);
  assert.equal(s.hero.hp, HERO.hearts);
});

test('pushing into the sky with wings takes off, and an empty meter sweeps back', () => {
  const s = room([' '.repeat(34), ` @..${' '.repeat(30)}`, ` ...${' '.repeat(30)}`, ' '.repeat(34)], { charms: { wings: 1 } });
  const events = hold(s, 1.1, RIGHT);
  assert.equal(of(events, 'liftoff')[0].source, 'wings');
  assert.deepEqual([s.hero.flying, s.hero.height], [true, 1]);
  assert.ok(s.hero.air > 0 && s.hero.air < 1);
  const later = until(s, (all) => of(all, 'sweptBack').length, { seconds: 3, input: () => RIGHT });
  assert.equal(of(later, 'sweptBack').length, 1);
  assert.deepEqual(of(later, 'heroHurt').map((e) => e.by), ['fall']);
  assert.equal(s.hero.hp, HERO.hearts - 1);
  assert.ok(s.hero.x < 4 && !s.hero.flying && s.hero.invuln > 0);
});

test('without wings the sky stops the hero', () => {
  const s = room(GAP);
  assert.equal(of(hold(s, 2, RIGHT), 'liftoff').length, 0);
});

test('letting go over ground lands, and the meter refills', () => {
  const s = room(GAP, { charms: { wings: 1 } });
  const events = hold(s, 1.15, RIGHT);
  assert.equal(of(events, 'liftoff').length, 1);
  assert.equal(of(events, 'sweptBack').length, 0);
  assert.ok(s.hero.x > 7);
  assert.equal(of(hold(s, 1.5), 'land').length, 1);
  assert.equal(s.hero.air, 1);
});

test('a vent gives anyone flight, then recharges', () => {
  const s = room(['          ', ' @V..  .. ', ' ....  .. ', '          ']);
  const events = hold(s, 0.3, RIGHT);
  assert.equal(of(events, 'liftoff')[0].source, 'vent');
  assert.ok(s.vents[0].ready < 0.1);
  hold(s, 1, RIGHT);
  assert.ok(s.hero.x > 7);
  assert.equal(of(hold(s, 1), 'land').length, 1);
  hold(s, 6);
  assert.equal(s.vents[0].ready, 1);
});

test('a hurt hero cannot be hurt again at once', () => {
  const s = room(open());
  poke(s);
  hold(s, TICK);
  poke(s);
  hold(s, TICK);
  assert.equal(s.hero.hp, HERO.hearts - 1);
  hold(s, HERO.invuln);
  poke(s);
  hold(s, TICK);
  assert.equal(s.hero.hp, HERO.hearts - 2);
});

// ---------------------------------------------------------------- perfect dodges

function assertPerfect(s, events) {
  assert.equal(of(events, 'perfect').length, 1);
  assert.equal(of(events, 'heroHurt').length, 0);
  assert.ok(s.hero.focus > 0);
  assert.equal(s.hero.dashCharges, s.hero.dashMax);
  assert.ok(s.hero.flow > 0 && s.stats.perfects === 1);
}

test('perfect dodge: dashing from a blow about to land', () => {
  const s = room(open());
  blowAt(s, s.hero.x, s.hero.y, { dur: 1, progress: 0.85, r: 1 });
  const events = hold(s, 0.3, { ...RIGHT, dash: true });
  assertPerfect(s, events);
});

test('perfect dodge: a blow that lands during the dash', () => {
  const s = room(open());
  const events = hold(s, TICK, { ...RIGHT, dash: true });
  assert.equal(of(events, 'perfect').length, 0);
  blowAt(s, s.hero.x, s.hero.y, { dur: TICK * 2, r: 4 });
  events.push(...hold(s, 0.2, RIGHT));
  assertPerfect(s, events);
});

test('perfect dodge: an idle dash earns nothing', () => {
  const s = room(open());
  const events = hold(s, 0.5, { ...RIGHT, dash: true });
  assert.equal(of(events, 'perfect').length, 0);
  assert.deepEqual([s.hero.focus, s.hero.flow, s.hero.dashCharges, s.stats.perfects], [0, 0, 0, 0]);
});

test('perfect dodge: an aiming line about to fire is no blow', () => {
  const s = room(open());
  blowAt(s, s.hero.x, s.hero.y, { dur: 1, progress: 0.85, hurts: false, attack: 'spit', shape: 'line', x2: s.hero.x + 3, y2: s.hero.y, width: 1 });
  assert.equal(of(hold(s, TICK, { ...RIGHT, dash: true }), 'perfect').length, 0);
});

test('perfect dodge: the fury that follows hits harder', () => {
  assert.ok(near(blowWith({}, (s) => (s.hero.focus = 1)), 140));
});

// ---------------------------------------------------------------- flow, streaks and Surge

// Fell `n` mites one at a time, near the hero.
function slay(s, n) {
  const events = [];
  for (let i = 0; i < n; i++) events.push(...fell(s, [dummy(s, ...at(s, 4))]));
  return events;
}

test('flow rises with kills and passes its tiers', () => {
  const s = room(open());
  const events = [];
  let last = 0;
  for (let i = 0; i < 80 && s.hero.flow < 100; i++) {
    events.push(...slay(s, 1));
    assert.ok(s.hero.flow > last);
    last = s.hero.flow;
    assert.ok(s.hero.flow >= FLOW[s.hero.flowTier].from);
    assert.ok(s.hero.flowTier === FLOW.length - 1 || s.hero.flow < FLOW[s.hero.flowTier + 1].from);
  }
  assert.equal(s.hero.flowTier, FLOW.length - 1);
  assert.deepEqual(of(events, 'flow').map((e) => [e.tier, e.up]), FLOW.slice(1).map((_, i) => [i + 1, true]));
  assert.equal(s.stats.flowPeak, 100);
});

test('flow drains after a pause, dropping tiers', () => {
  const s = room(open());
  slay(s, 20);
  const { flow, flowTier } = s.hero;
  assert.ok(flowTier > 0);
  hold(s, 1);
  assert.ok(near(s.hero.flow, flow), 'a moment of grace');
  const events = hold(s, 30);
  assert.equal(s.hero.flow, 0);
  assert.equal(s.hero.flowTier, 0);
  assert.equal(of(events, 'flow').length, flowTier);
  assert.ok(of(events, 'flow').every((e) => !e.up));
});

test('flow makes the hero quicker', () => {
  const s = room(open());
  const calm = speed(s);
  s.hero.flowTier = FLOW.length - 1;
  assert.ok(near(speed(s), calm * (1 + FLOW.at(-1).speed), 0.01));
});

test('flow does not drain once the island is quiet', () => {
  const s = room(open());
  slay(s, 10);
  const { flow } = s.hero;
  s.status = 'cleared';
  hold(s, 5);
  assert.equal(s.hero.flow, flow);
});

test('streaks are called out, and lapse with a pause or a hurt', () => {
  const s = room(open());
  const events = slay(s, STREAKS[1].at);
  assert.deepEqual(of(events, 'streak').map((e) => [e.n, e.text, e.step]), STREAKS.slice(0, 2).map((m, i) => [m.at, m.text, i + 1]));
  assert.equal(s.stats.streakBest, STREAKS[1].at);
  hold(s, 5);
  assert.equal(s.streak.n, 0);
  slay(s, 3);
  s.hero.invuln = 0;
  poke(s);
  hold(s, TICK);
  assert.equal(s.streak.n, 0);
});

test('kills fill the Surge meter, which says when it is ready', () => {
  const s = room(open());
  s.hero.surge = 0;
  let events = slay(s, 1);
  assert.ok(s.hero.surge > 0 && s.hero.surge < 100);
  events = slay(s, 90);
  assert.equal(s.hero.surge, 100);
  assert.equal(of(events, 'surgeReady').length, 1);
});

test('Surge fires only when full, and empties', () => {
  const s = room(open());
  s.hero.surge = 99;
  assert.equal(of(hold(s, TICK, { surge: true }), 'surge').length, 0);
  s.hero.surge = 100;
  assert.equal(of(hold(s, TICK, { surge: true }), 'surge').length, 1);
  assert.equal(s.hero.surge, 0);
  assert.ok(s.surging && s.hero.invuln > 0);
  s.hero.surge = 100;
  assert.equal(of(hold(s, TICK, { surge: true }), 'surge').length, 0, 'not while one is running');
});

test('Surge is not for a quiet island', () => {
  const s = room(open());
  s.status = 'cleared';
  s.hero.surge = 100;
  assert.equal(of(hold(s, TICK, { surge: true }), 'surge').length, 0);
  assert.equal(s.hero.surge, 100);
});

test('the Surge release breaks nearby shots', () => {
  const s = stayHands(room(open()));
  s.hero.surge = 100;
  const b = shotAt(s, 3, 0, 0, 0);
  hold(s, TICK, { surge: true });
  assert.ok(!s.shots.includes(b));
});

for (const id of Object.keys(WEAPONS)) {
  for (const [level, which] of [[1, 0], [4, 1]]) {
    test(`Surge: ${WEAPONS[id].surge[which].name} hurts the crowd around the hero and ends`, () => {
      const s = stayHands(room(open(19, 19), { weapon: id, level }));
      const crowd = Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        return dummy(s, ...at(s, Math.cos(a) * 3.4, Math.sin(a) * 3.4));
      });
      const hp = () => crowd.reduce((n, e) => n + e.maxHp - e.hp, 0);
      hold(s, 0.5);
      const idle = hp();
      s.hero.surge = 100;
      hold(s, TICK, { surge: true });
      assert.deepEqual([s.surging.id, s.surging.evolved], [id, level === 4]);
      until(s, () => !s.surging, { seconds: 6, safe: true });
      assert.equal(s.surging, null);
      hold(s, 2);
      const hurt = crowd.filter((e) => e.hp < e.maxHp).length;
      assert.ok(hurt >= 3 && hp() > idle, `${hurt} hurt`);
    });
  }
}

// ---------------------------------------------------------------- weapons

// A real mite standing still, placed to suit the weapon, and the input that suits it.
function quarry(s, id) {
  const reach = { blades: 1.7, comet: 2, sickle: 1.6, nettle: 1.2, lance: 4 }[id] ?? 3;
  const foe = addEnemy(s, 'mite', ...at(s, reach), { mode: 'recover', t: 1e9 });
  return { foe, input: id === 'lance' ? RIGHT : {} };
}

for (const id of Object.keys(WEAPONS)) {
  for (const level of [1, 2, 3, 4]) {
    test(`${id} level ${level} fells a foe`, () => {
      const s = room(open(), { weapon: id, level });
      const { foe, input } = quarry(s, id);
      until(s, () => foe.dead, { seconds: 8, safe: true, input: () => input });
      assert.ok(foe.dead);
    });

    test(`${id} level ${level} works in the other hand`, () => {
      const s = room(open(), { weapon: 'sling', offhand: { id, level } });
      s.hands[0].cool = 1e9;
      const { foe, input } = quarry(s, id);
      until(s, () => foe.dead, { seconds: 8, safe: true, input: () => input });
      assert.ok(foe.dead);
    });
  }
}

test('the other hand hits less hard', () => {
  const first = (opts) => {
    const s = room(open(), opts);
    if (opts.offhand) s.hands[0].cool = 1e9;
    const foe = dummy(s, ...at(s, 3));
    until(s, () => foe.hp < foe.maxHp);
    return foe.maxHp - foe.hp;
  };
  assert.ok(near(first({ weapon: 'sling' }), WEAPONS.sling.levels[0].damage));
  assert.ok(first({ weapon: 'lance', offhand: { id: 'sling' } }) < WEAPONS.sling.levels[0].damage);
});

test('swapping hands makes the other weapon the main one', () => {
  const s = room(open(), { weapon: 'sling', offhand: { id: 'storm', level: 2 } });
  assert.deepEqual(swapHands(s), [{ type: 'swap' }]);
  assert.deepEqual([s.hero.weapon, s.hero.offhand], [{ id: 'storm', level: 2 }, { id: 'sling', level: 1 }]);
  s.hero.surge = 100;
  assert.equal(of(hold(s, TICK, { surge: true }), 'surge')[0].id, 'storm');
  assert.deepEqual(swapHands(s), [], 'not during a Surge');
});

test('there is nothing to swap with one weapon, or with a menu open', () => {
  assert.deepEqual(swapHands(room(open())), []);
  const s = choiceOfThree({ offhand: { id: 'storm' } });
  assert.deepEqual(swapHands(s), []);
});

test('a second weapon is offered into the free hand', () => {
  const s = room(arena(), { waves: [['mite']], reward: 'arms' });
  finish(s);
  assert.deepEqual([s.offer.type, s.offer.canSkip, s.offer.choices.length], ['arms', false, 3]);
  assert.ok(s.offer.choices.every((c) => c.hand === 1 && c.id !== 'sling'));
  const { id } = s.offer.choices[0];
  choose(s, 0);
  assert.equal(s.hero.offhand.id, id);
});

// ---------------------------------------------------------------- evolution

const evolveOffered = (s, id, hand) => {
  assert.deepEqual([s.offer?.type, s.offer?.choices[0].id, s.offer?.choices[0].hand, s.offer?.choices[0].level], ['evolve', id, hand, 4]);
  const events = choose(s, 0);
  assert.equal(of(events, 'evolve')[0].name, WEAPONS[id].evolve.name);
  assert.equal((hand ? s.hero.offhand : s.hero.weapon).level, 4);
  assert.equal(s.stats.evolved, 1);
  assert.equal(s.offer, null);
};

for (const [id, w] of Object.entries(WEAPONS)) {
  const { charm } = w.evolve;
  const other = id === 'sling' ? 'storm' : 'sling';
  for (const hand of [0, 1]) {
    const loadout = (level) => (hand ? { weapon: other, offhand: { id, level } } : { weapon: id, level });
    const holds = (s) => (hand ? s.hero.offhand : s.hero.weapon);

    test(`${id} in hand ${hand}: the charm after level 3 offers the evolution`, () => {
      const s = room(open(), loadout(3));
      buy(s, charm);
      evolveOffered(s, id, hand);
    });

    test(`${id} in hand ${hand}: level 3 after the charm offers the evolution`, () => {
      const s = room(open(), { ...loadout(2), charms: { [charm]: 1 } });
      const offer = stall(s, { item: 'hone' });
      choose(s, offer.choices.findIndex((c) => c.hand === hand));
      assert.equal(holds(s).level, 3);
      evolveOffered(s, id, hand);
    });
  }

  test(`${id}: no evolution without both level 3 and ${charm}`, () => {
    const low = room(open(), { weapon: id, level: 2 });
    buy(low, charm);
    assert.equal(low.offer, null);
    const bare = room(open(), { weapon: id, level: 3 });
    buy(bare, charm === 'magnet' ? 'kindle' : 'magnet');
    assert.equal(bare.offer, null);
  });
}

// ---------------------------------------------------------------- charms

// Count shots a weapon makes over a while at an untouchable foe.
function attacks(opts, seconds = 20, setup = () => {}) {
  const s = room(open(), opts);
  dummy(s, ...at(s, 4));
  setup(s);
  return of(until(s, () => false, { seconds, safe: true }), 'shoot');
}

// Seconds flow takes to fall by some amount once it is draining.
function drainRate(opts, tier) {
  const s = room(open(), opts);
  Object.assign(s.hero, { flow: 80, flowTier: 3, flowRest: 0 });
  s.tier = tier ?? s.tier;
  hold(s, TICK);
  return (80 - s.hero.flow) / TICK;
}

function hurtFlow(opts) {
  const s = room(open(), opts);
  s.hero.flow = 80;
  poke(s);
  hold(s, TICK);
  return 80 - s.hero.flow;
}

// A dash that is a perfect dodge.
function perfect(s) {
  s.hero.dashCharges = s.hero.dashMax;
  s.hero.invuln = 0;
  blowAt(s, s.hero.x, s.hero.y, { dur: 1, progress: 0.85, r: 1 });
  return hold(s, 0.35, { ...(s.hero.x > s.map.w / 2 ? LEFT : RIGHT), dash: true });
}

const CHARM_EFFECTS = {
  kindle() {
    const s = room(open(), { charms: { kindle: 1 } });
    const foe = dummy(s, ...at(s, 3));
    const events = hold(s, 2);
    assert.ok(foe.burning > 0);
    assert.ok(of(events, 'hit').some((e) => e.source === 'burn'));
  },
  powder() {
    const s = stayHands(room(open(), { charms: { powder: 1 } }));
    const beside = dummy(s, ...at(s, 4, 1.2));
    const events = [...fell(s, [dummy(s, ...at(s, 4))]), ...hold(s, 0.3)];
    assert.ok(of(events, 'explode').some((e) => e.kind === 'powder'));
    assert.ok(beside.hp < beside.maxHp);
  },
  wildfire() {
    const s = stayHands(room(open(), { charms: { kindle: 1, wildfire: 1 } }));
    const lit = dummy(s, ...at(s, 3), 'mite', { burning: 2, burnPower: 1 });
    const beside = dummy(s, ...at(s, 4.2));
    hold(s, 0.6);
    assert.ok(beside.burning > 0);
    const later = dummy(s, lit.x, lit.y + 2);
    fell(s, [lit]);
    assert.ok(later.burning > 0, 'and on falling');
  },
  emberwake() {
    const s = stayHands(room(open(), { charms: { emberwake: 1 } }));
    const events = hold(s, 0.3, { ...RIGHT, dash: true });
    assert.ok(s.fields.length);
    const foe = dummy(s, s.fields[0].x, s.fields[0].y);
    events.push(...hold(s, 0.5));
    assert.ok(of(events, 'hit').some((e) => e.source === 'fire'));
    assert.ok(foe.burning > 0 || foe.hp < foe.maxHp);
  },
  secondsun() {
    const s = stayHands(room(open(), { charms: { secondsun: 1 } }));
    const foe = dummy(s, ...at(s, 2.7));
    const events = hold(s, 3);
    assert.deepEqual(s.halo.map((h) => h.kind), ['sun']);
    assert.ok(of(events, 'hit').some((e) => e.source === 'halo') && foe.hp < foe.maxHp);
  },
  frostbite() {
    const s = room(open(), { charms: { frostbite: 1 } });
    const foe = dummy(s, ...at(s, 3));
    until(s, () => foe.hp < foe.maxHp);
    assert.ok(foe.slowed > 0);
  },
  rime() {
    const s = room(open(), { charms: { frostbite: 1, rime: 1 } });
    dummy(s, ...at(s, 3));
    assert.ok(of(hold(s, 5), 'freeze').length);
    const without = room(open(), { charms: { frostbite: 1 } });
    dummy(without, ...at(without, 3));
    assert.equal(of(hold(without, 5), 'freeze').length, 0);
  },
  shatter() {
    const s = stayHands(room(open(), { charms: { frostbite: 1, shatter: 1 } }));
    fell(s, [dummy(s, ...at(s, 3), 'mite', { slowed: 1 })]);
    assert.equal(s.shots.filter((b) => b.kind === 'shard').length, 6);
  },
  coldsnap() {
    const s = stayHands(room(open(), { charms: { coldsnap: 1 } }));
    const foe = dummy(s, ...at(s, 0, 2.5));
    const events = perfect(s);
    assert.ok(of(events, 'freeze').length && foe.frozen > 0);
  },
  midwinter() {
    const crawl = (charms) => {
      const s = stayHands(room(open(), { charms }));
      const foe = dummy(s, ...at(s, 3));
      const b = shotAt(s, -3, 0, 2, 0);
      const from = b.x;
      hold(s, 0.5);
      return [b.x - from, foe.slowed];
    };
    const [slow, slowed] = crawl({ midwinter: 1 });
    const [plain, not] = crawl({});
    assert.ok(near(slow, plain / 2, 0.01));
    assert.ok(slowed > 0 && not === 0);
  },
  static() {
    const s = stayHands(room(open(), { charms: { static: 1 } }));
    const foe = dummy(s, ...at(s, 2));
    poke(s);
    const events = hold(s, TICK);
    assert.ok(of(events, 'explode').some((e) => e.kind === 'static'));
    assert.ok(foe.hp < foe.maxHp);
  },
  conductor() {
    const s = room(open(), { charms: { conductor: 1 } });
    dummy(s, ...at(s, 3));
    dummy(s, ...at(s, 3, 1.5));
    let hits = 0;
    const events = until(s, (all) => of(all, 'lightning').length, { safe: true });
    for (const e of of(events, 'hit')) if (e.source === 'weapon') hits++;
    assert.equal(hits, 8);
    assert.ok(of(events, 'hit').some((e) => e.source === 'bolt'));
  },
  stormstep() {
    const s = stayHands(room(open(), { charms: { stormstep: 1 } }));
    const foe = dummy(s, ...at(s, 1.2, 1.2));
    const events = hold(s, 0.4, { ...RIGHT, dash: true });
    assert.ok(of(events, 'lightning').length && foe.hp < foe.maxHp);
  },
  tempest() {
    const s = stayHands(room(open(), { charms: { tempest: 1 } }));
    const foes = [-3, 3, 4].map((dx) => dummy(s, ...at(s, dx, 1)));
    const events = hold(s, 0.5);
    assert.equal(of(events, 'explode').filter((e) => e.kind === 'strike').length, 3);
    assert.ok(foes.every((f) => f.hp < f.maxHp));
    assert.ok(of(hold(s, 3), 'lightning').length, 'and again');
  },
  tailwind() {
    for (const n of [1, 2]) assert.ok(near(speed(room(open(), { charms: { tailwind: n } })), HERO.speed * (1 + 0.15 * n)));
  },
  secondwind() {
    const s = room(open());
    buy(s, 'secondwind');
    assert.deepEqual([s.hero.dashMax, s.hero.dashCharges], [2, 2]);
    s.status = 'play';
    assert.equal(of(hold(s, 0.3, { ...RIGHT, dash: true }), 'dash').length + of(hold(s, 0.3, { ...LEFT, dash: true }), 'dash').length, 2);
  },
  slipstream() {
    const s = stayHands(room(open(), { charms: { slipstream: 1 } }));
    const foe = dummy(s, ...at(s, 1.5, 0.5));
    const events = hold(s, 1, RIGHT);
    assert.ok(s.trails.length && of(events, 'hit').some((e) => e.source === 'trail') && foe.hp < foe.maxHp);
  },
  galestep() {
    const through = (charms) => {
      const s = stayHands(room(open(), { charms }));
      const foe = dummy(s, ...at(s, 1.2, 0.3));
      const events = hold(s, 0.12, { ...RIGHT, dash: true });
      return { push: Math.hypot(foe.kx, foe.ky), events };
    };
    const gale = through({ galestep: 1 });
    const plain = through({});
    assert.ok(gale.push > plain.push * 1.5);
    assert.ok(of(gale.events, 'hit').some((e) => e.source === 'gale'));
    assert.equal(of(plain.events, 'hit').length, 0);
  },
  momentum() {
    const s = room(open(31, 9), { charms: { momentum: 1 } });
    hold(s, 2.2, RIGHT);
    assert.equal(s.hero.momentum, 1);
    assert.ok(near(blow(s, dummy(s, ...at(s, 4))), 160));
    hold(s, 0.5);
    assert.equal(s.hero.momentum, 0);
  },
  afterimage() {
    const s = stayHands(room(open(21, 9), { charms: { afterimage: 1 } }));
    const foe = dummy(s, ...at(s, -4), 'mite', { mode: 'chase' });
    const double = { x: s.hero.x, y: s.hero.y };
    hold(s, TICK, { mx: 0, my: -1, dash: true });
    assert.equal(s.decoys.length, 1);
    hold(s, 0.6, RIGHT);
    s.hero.invuln = 1;
    assert.ok(gap(foe, double) < 3.6, 'went for the double');
    assert.ok(of(hold(s, 0.9), 'explode').some((e) => e.kind === 'decoy'));
    assert.equal(s.decoys.length, 0);
  },
  wings() {
    const s = room(open());
    for (const [lvl, air, unlimited] of [[1, 1.6, false], [2, 3.5, false], [3, null, true]]) {
      buy(s, 'wings');
      assert.equal(s.hero.charms.wings, lvl);
      assert.equal(s.hero.unlimited, unlimited);
      if (air) assert.equal(s.hero.airMax, air);
    }
  },
  divebomb() {
    const s = stayHands(room(GAP, { charms: { wings: 1, divebomb: 1 } }));
    const foe = dummy(s, 8.5, 2.5);
    hold(s, 1.15, RIGHT);
    assert.ok(of(hold(s, 1), 'explode').some((e) => e.kind === 'divebomb'));
    assert.ok(foe.hp < foe.maxHp);
  },
  skyborn() {
    const opts = { charms: { wings: 1, skyborn: 1 } };
    assert.ok(near(blowWith(opts, (s) => (s.hero.flying = true)), 150));
    assert.ok(near(blowWith(opts), 100));
  },
  featherfall() {
    const s = stayHands(room(open(), { charms: { wings: 3, featherfall: 1 } }));
    dummy(s, ...at(s, 3));
    assert.equal(hold(s, 0.5).filter((e) => e.source === 'quill').length, 0, 'not on the ground');
    s.hero.flying = true;
    const events = hold(s, 0.5, { mx: 0, my: 0.3 });
    assert.ok(of(events, 'hit').some((e) => e.source === 'quill'));
  },
  stoutheart() {
    const s = room(open());
    s.hero.hp = 2;
    buy(s, 'stoutheart');
    assert.deepEqual([s.hero.maxHp, s.hero.hp], [HERO.hearts + 1, 3]);
  },
  leech() {
    const s = stayHands(room(open(), { charms: { leech: 1 } }));
    s.hero.hp = 1;
    slay(s, 19);
    assert.equal(s.hero.hp, 1);
    s.pickups = [];
    slay(s, 1);
    assert.equal(s.hero.hp, 2);
  },
  aegis() {
    const s = stayHands(room(open(), { charms: { aegis: 1 } }));
    assert.equal(s.hero.aegis, true);
    poke(s);
    assert.equal(of(hold(s, TICK), 'heroBlock').length, 1);
    assert.equal(s.hero.hp, HERO.hearts);
    hold(s, HERO.invuln + 0.1);
    poke(s);
    hold(s, TICK);
    assert.equal(s.hero.hp, HERO.hearts - 1);
    loadIsland(s, generateIsland({ seed: 1 }));
    assert.equal(s.hero.aegis, true, 'back on the next island');
  },
  mirror() {
    const s = stayHands(room(open(), { charms: { mirror: 1 } }));
    const foe = dummy(s, ...at(s, 5));
    hold(s, TICK, { ...RIGHT, dash: true });
    shotAt(s, 0.4, 0, -1, 0);
    const events = hold(s, 0.6);
    assert.equal(of(events, 'reflect').length, 1);
    assert.ok(foe.hp < foe.maxHp);
    const striker = dummy(s, ...at(s, 1));
    s.hero.invuln = 0;
    hurtHero(s, 1, 'mite', striker);
    assert.ok(striker.hp < striker.maxHp);
  },
  grace() {
    const s = stayHands(room(open(), { charms: { grace: 1 } }));
    s.hero.hp = 1;
    for (let i = 1; i <= 4; i++) {
      perfect(s);
      assert.equal(s.hero.hp, i < 4 ? 1 : 2);
    }
  },
  phoenix() {
    const s = stayHands(room(open(), { charms: { phoenix: 1 } }));
    s.hero.hp = 1;
    poke(s);
    const events = hold(s, TICK);
    assert.deepEqual(of(events, 'revive'), [{ type: 'revive', hp: 3 }]);
    assert.equal(s.status, 'play');
    hold(s, 3);
    s.hero.hp = 1;
    poke(s);
    hold(s, TICK);
    assert.equal(s.status, 'dead', 'only once');
  },
  quickhands() {
    const plain = attacks({}).length;
    const quick = attacks({ charms: { quickhands: 2 } }).length;
    assert.ok(near(quick / plain, 1.4, 0.1), `${quick} against ${plain}`);
  },
  heavy() {
    for (const n of [1, 2, 3]) assert.ok(near(blowWith({ charms: { heavy: n } }), 100 * (1 + 0.25 * n)));
  },
  keeneye() {
    for (const n of [1, 2]) {
      const s = room(open(), { charms: { keeneye: n } });
      const foe = dummy(s, ...at(s, 4), 'mite', { hp: 1e9, maxHp: 1e9 });
      let crits = 0;
      for (let i = 0; i < 3000; i++) {
        const hurt = blow(s, foe);
        assert.ok(near(hurt, 100, 1e-3) || near(hurt, 200, 1e-3));
        if (hurt > 150) crits++;
      }
      assert.ok(near(crits / 3000, 0.15 * n, 0.03), `${crits}`);
    }
  },
  echo() {
    const shots = attacks({ charms: { echo: 2 } }, 40);
    const echoed = shots.filter((e) => e.echo).length;
    assert.ok(near(echoed / (shots.length - echoed), 0.4, 0.1), `${echoed} of ${shots.length}`);
  },
  ricochet() {
    const s = room(open(), { charms: { ricochet: 1 } });
    dummy(s, ...at(s, 3));
    const other = dummy(s, ...at(s, 3, 4));
    const events = hold(s, 4);
    assert.ok(of(events, 'hit').some((e) => e.source === 'splinter' && e.id === other.id));
  },
  berserk() {
    const charms = { berserk: 1 };
    assert.ok(near(blowWith({ charms }), 100));
    assert.ok(near(blowWith({ charms }, (s) => (s.hero.hp = 2)), 150));
    const quick = attacks({ charms }, 20, (s) => (s.hero.hp = 2)).length;
    assert.ok(near(quick / attacks({}).length, 1.3, 0.1));
  },
  glass() {
    const s = room(open());
    buy(s, 'glass');
    assert.deepEqual([s.hero.maxHp, s.hero.hp], [HERO.hearts - 1, HERO.hearts - 1]);
    assert.ok(near(blow(s, dummy(s, ...at(s, 4))), 150));
  },
  sunforged() {
    assert.ok(near(blowWith({ charms: { sunforged: 1 } }), 150));
    assert.ok(near(attacks({ charms: { sunforged: 1 } }).length / attacks({}).length, 1.3, 0.1));
  },
  magnet() {
    const pull = (charms) => {
      const s = stayHands(room(open(), { charms }));
      s.hero.surge = 0;
      s.pickups.push({ id: 1, kind: 'mote', x: s.hero.x + 5, y: s.hero.y, r: 0.2, value: 3, pulled: false, cache: false, v: 3 });
      hold(s, 1.5);
      return [s.hero.motes, s.hero.surge];
    };
    const [motes, surge] = pull({ magnet: 1 });
    assert.equal(motes, 3);
    assert.ok(surge > 0);
    assert.deepEqual(pull({}), [0, 0]);
  },
  halo() {
    const s = stayHands(room(open(), { charms: { halo: 1 } }));
    s.hero.motes = 7;
    hold(s, TICK);
    assert.equal(s.halo.length, 0);
    const foe = dummy(s, ...at(s, 1.35));
    s.hero.motes = 24;
    const events = hold(s, 1);
    assert.equal(s.halo.length, 3);
    assert.ok(of(events, 'hit').some((e) => e.source === 'halo') && foe.hp < foe.maxHp);
    s.hero.motes = 900;
    hold(s, TICK);
    assert.ok(s.halo.length <= 7);
  },
  purse() {
    const opts = { charms: { purse: 1 } };
    assert.ok(near(blowWith(opts, (s) => (s.hero.motes = 60)), 120));
    assert.ok(near(blowWith(opts, (s) => (s.hero.motes = 999)), 150));
  },
  leaf() {
    const chests = (charms) => {
      const s = stayHands(room(open(), { charms }));
      for (let i = 0; i < 3000; i++) {
        const foe = dummy(s, ...at(s, 4), 'mite', { hp: 1 });
        damageEnemy(s, foe, 100, s.hero.x, s.hero.y, 'test');
        s.enemies = [];
      }
      return s.pickups.filter((p) => p.kind === 'chest').length;
    };
    assert.ok(chests({ leaf: 1 }) > chests({}) * 1.8);
    const rare = (charms) => {
      let n = 0;
      for (let seed = 0; seed < 250; seed++) if (found({ seed, charms }).offer.choices[0].rarity === 'legendary') n++;
      return n;
    };
    assert.ok(rare({ leaf: 1 }) > rare({}));
  },
  sprite() {
    const s = stayHands(room(open(), { charms: { sprite: 1 } }));
    dummy(s, ...at(s, 3));
    const events = hold(s, 3);
    assert.deepEqual(s.friends.map((f) => f.kind), ['sprite']);
    assert.ok(of(events, 'hit').some((e) => e.source === 'friend'));
  },
  pup() {
    const s = stayHands(room(open(), { charms: { pup: 1 } }));
    const foe = dummy(s, ...at(s, 4));
    const events = until(s, () => foe.hp < foe.maxHp, { seconds: 5 });
    assert.deepEqual(s.friends.map((f) => f.kind), ['pup']);
    assert.ok(of(events, 'hit').some((e) => e.source === 'friend'));
    assert.ok(Math.hypot(foe.kx, foe.ky) > 5, 'knocked flat');
  },
  hive() {
    const s = stayHands(room(open(), { charms: { hive: 1 } }));
    const other = dummy(s, ...at(s, -4));
    const events = [...fell(s, [dummy(s, ...at(s, 4))]), ...hold(s, 3)];
    assert.ok(of(events, 'hit').some((e) => e.source === 'bee' && e.id === other.id));
  },
  overcharge() {
    const gain = (charms) => {
      const s = room(open(), { charms });
      s.hero.surge = 0;
      gainSurge(s, 10);
      return s.hero.surge;
    };
    assert.ok(near(gain({ overcharge: 1 }), gain({}) * 1.3));
    assert.ok(near(gain({ overcharge: 2 }), gain({}) * 1.6));
  },
  unshaken() {
    const charms = { unshaken: 1 };
    assert.ok(hurtFlow({ charms }) < hurtFlow({}) / 2);
    assert.ok(drainRate({ charms }) < drainRate({}));
  },
  encore() {
    const s = room(open(), { charms: { encore: 1 } });
    dummy(s, ...at(s, 4));
    s.hero.surge = 100;
    hold(s, TICK, { surge: true });
    until(s, () => !s.surging, { safe: true });
    assert.ok(near(s.hero.encore, 4, 0.05));
    const during = of(hold(s, 3), 'shoot').length;
    hold(s, 2);
    assert.ok(during > of(hold(s, 3), 'shoot').length * 1.6);
  },
  crescendo() {
    const shots = (tier) => attacks({ charms: { crescendo: 1 } }, 3, (s) => Object.assign(s.hero, { flow: FLOW[tier].from + 5, flowTier: tier, flowRest: 1e9 }));
    const calm = shots(2);
    const gale = shots(3);
    assert.equal(calm.filter((e) => e.echo).length, 0);
    assert.ok(gale.filter((e) => e.echo).length >= gale.filter((e) => !e.echo).length - 1);
  },
};

test('every charm has an effect test', () => {
  assert.deepEqual(Object.keys(CHARMS).filter((id) => !CHARM_EFFECTS[id]), []);
});

for (const id of Object.keys(CHARMS)) test(`charm ${id}: ${(CHARMS[id].levels?.[0] ?? CHARMS[id].text)}`, () => CHARM_EFFECTS[id]?.());

test('every charm has words for every level', () => {
  for (const [id, c] of Object.entries(CHARMS)) assert.equal(c.levels?.length ?? c.max, c.max, id);
});

test('charm offers respect stack limits, needs and the Glass Feather rule', () => {
  const seen = (charms, maxHp) => {
    const ids = new Set();
    for (let seed = 0; seed < 150; seed++) {
      const s = room(arena(), { waves: [['mite']], reward: 'pick', charms, seed });
      s.hero.maxHp = s.hero.hp = maxHp;
      finish(s);
      assert.equal(new Set(s.offer.choices.map((c) => c.id)).size, 3);
      for (const c of s.offer.choices) ids.add(c.id);
    }
    return ids;
  };
  const fresh = seen({}, HERO.hearts);
  assert.ok(fresh.has('wings') && fresh.has('glass'));
  for (const [id, c] of Object.entries(CHARMS)) if (c.needs) assert.ok(!fresh.has(id), id);
  const full = seen({ wings: CHARMS.wings.max, heavy: CHARMS.heavy.max, aegis: 1 }, 2);
  assert.ok(full.has('divebomb') && full.has('skyborn'));
  for (const id of ['wings', 'heavy', 'aegis', 'glass']) assert.ok(!full.has(id), id);
});

// ---------------------------------------------------------------- family sets

const members = (family) => Object.keys(CHARMS).filter((id) => CHARMS[id].family === family);
// A hero with the set awake but none of the family's own effects in the way.
const withSet = (family, opts = {}) => {
  const s = room(opts.rows ?? open(), opts);
  s.hero.sets = [family];
  return s;
};

test('three different charms of a family wake its bonus', () => {
  for (const family of Object.keys(FAMILIES)) {
    const s = room(open());
    const three = members(family).filter((id) => !CHARMS[id].needs).slice(0, 3);
    const chosen = three.length === 3 ? three : members(family).slice(0, 3);
    assert.deepEqual(of(buy(s, chosen[0]), 'family'), []);
    assert.deepEqual(of(buy(s, chosen[1]), 'family'), []);
    assert.deepEqual(of(buy(s, chosen[2]), 'family').map((e) => e.family), [family]);
    assert.deepEqual([s.hero.sets, s.stats.sets], [[family], 1]);
  }
});

const SET_EFFECTS = {
  ember() {
    const burn = (s) => {
      const foe = dummy(s, ...at(s, 4), 'mite', { burning: 1, burnPower: 1 });
      stayHands(s);
      hold(s, 0.6);
      return foe.maxHp - foe.hp;
    };
    assert.ok(near(burn(withSet('ember')), burn(room(open())) * 3, 1e-6));
  },
  frost() {
    const s = withSet('frost');
    assert.ok(near(blow(s, dummy(s, ...at(s, 4), 'mite', { slowed: 1 })), 140));
    assert.ok(near(blow(s, dummy(s, ...at(s, 4), 'mite', { frozen: 1 })), 140));
    assert.ok(near(blow(s, dummy(s, ...at(s, -4))), 100));
  },
  spark() {
    const s = stayHands(withSet('spark', { charms: { stormstep: 1 } }));
    const foe = dummy(s, ...at(s, 1.2, 1.2));
    const events = hold(s, 0.4, { ...RIGHT, dash: true });
    assert.equal(of(events, 'hit').filter((e) => e.source === 'bolt').length, 2);
    assert.ok(foe.stun > 0);
  },
  gale() {
    const s = withSet('gale');
    hold(s, TICK, { ...RIGHT, dash: true });
    hold(s, HERO.dashRecharge / 2 + 0.05);
    assert.equal(s.hero.dashCharges, 1);
  },
  sky() {
    const s = stayHands(withSet('sky', { charms: { wings: 2 } }));
    s.hero.airLeft = 0.5;
    s.hero.flying = true;
    slay(s, 1);
    assert.ok(s.hero.airLeft > 1);
    s.hero.airLeft = 0.5;
    perfect(s);
    assert.ok(s.hero.airLeft > 2.5);
  },
  heart() {
    const s = withSet('heart', { rows: arena(), waves: [['mite']], reward: 'hone' });
    s.hero.hp = 2;
    finish(s);
    assert.equal(s.hero.hp, 3);
  },
  fang() {
    const s = withSet('fang', { charms: { keeneye: 2 } });
    const foe = dummy(s, ...at(s, 4));
    const seen = new Set();
    for (let i = 0; i < 100; i++) seen.add(Math.round(blow(s, foe)));
    assert.deepEqual([...seen].sort(), [100, 300]);
  },
  hoard() {
    const s = stayHands(withSet('hoard'));
    s.pickups.push({ id: 1, kind: 'mote', x: s.hero.x, y: s.hero.y, r: 0.2, value: 4, pulled: false, cache: false, v: 3 });
    hold(s, TICK);
    assert.equal(s.hero.motes, 8);
  },
  friend() {
    const shots = (s) => {
      stayHands(s);
      dummy(s, ...at(s, 3));
      return of(hold(s, 12), 'hit').length;
    };
    const fast = shots(withSet('friend', { charms: { sprite: 1 } }));
    const plain = shots(room(open(), { charms: { sprite: 1 } }));
    assert.ok(near(fast / plain, 2, 0.3), `${fast} against ${plain}`);
  },
  song() {
    const s = withSet('song');
    s.hero.surge = 0;
    loadIsland(s, generateIsland({ seed: 1 }));
    assert.equal(s.hero.surge, 50);
  },
};

for (const family of Object.keys(FAMILIES)) test(`${family} set: ${FAMILIES[family].set}`, () => SET_EFFECTS[family]());

// ---------------------------------------------------------------- bargains

const BARGAIN_EFFECTS = {
  brittle() {
    const s = room(open());
    strikeBargain(s, 'brittle');
    assert.ok(near(blow(s, dummy(s, ...at(s, 4))), 160), 'boon');
    s.status = 'play';
    poke(s);
    hold(s, TICK);
    assert.equal(s.hero.hp, HERO.hearts - 2, 'bane');
  },
  hunger() {
    const s = room(open());
    strikeBargain(s, 'hunger');
    assert.equal(s.offer.choices.length, 3, 'boon');
    assert.ok(s.offer.choices.every((c) => c.rarity === 'legendary'));
    assert.ok(near(drainRate({ bargains: ['hunger'] }), drainRate({}) * 2), 'bane');
  },
  swarm() {
    const s = room(open());
    strikeBargain(s, 'swarm');
    const offers = drain(s);
    assert.deepEqual(offers.map((o) => o.choices[0].rarity), ['rare', 'rare'], 'boon');
    const size = (t) => Array.from({ length: 30 }, () => muster(t, 12).length).reduce((a, b) => a + b);
    assert.ok(size(s) > size(room(open())) * 1.2, 'bane');
  },
  fever() {
    assert.ok(near(attacks({ bargains: ['fever'] }).length / attacks({}).length, 1.4, 0.1), 'boon');
    const travelled = (bargains) => {
      const s = stayHands(room(open(21, 9), { bargains }));
      const foe = addEnemy(s, 'mite', ...at(s, -8));
      const from = foe.x;
      hold(s, 1);
      return foe.x - from;
    };
    assert.ok(near(travelled(['fever']) / travelled([]), 1.2, 0.02), 'bane');
  },
  dryspell() {
    const s = room(open());
    s.hero.hp = 1;
    strikeBargain(s, 'dryspell');
    assert.deepEqual([s.hero.maxHp, s.hero.hp], [HERO.hearts + 2, HERO.hearts + 2], 'boon');
    s.status = 'play';
    s.hero.hp = 1;
    stayHands(s);
    for (let i = 0; i < 1500; i++) {
      damageEnemy(s, dummy(s, ...at(s, 4), 'mite', { hp: 1 }), 100, s.hero.x, s.hero.y, 'test');
      s.enemies = [];
    }
    assert.equal(s.pickups.filter((p) => p.kind === 'heart').length, 0, 'no hearts');
    const feast = room(arena(), { waves: [['mite']], reward: 'feast', bargains: ['dryspell'] });
    feast.hero.hp = 1;
    finish(feast);
    assert.equal(feast.hero.hp, 1, 'feasts are dust');
  },
  debt() {
    const s = room(open());
    strikeBargain(s, 'debt');
    assert.equal(s.hero.motes, 150, 'boon');
    const shop = arrive('peddler', { before: (t) => (t.hero.bargains = ['debt']) });
    for (const t of shop.stalls) assert.equal(t.price, 2 * (t.item === 'charm' ? RARITIES[t.rarity].price : SHOP[t.item].price), 'bane');
  },
  thunder() {
    const gain = (bargains) => {
      const s = room(open(), { bargains });
      s.hero.surge = 0;
      gainSurge(s, 10);
      return s.hero.surge;
    };
    assert.ok(near(gain(['thunder']), gain([]) * 2), 'boon');
    const s = room(arena(), { bargains: ['thunder'] });
    dummy(s, ...at(s, 5));
    assert.ok(of(until(s, () => false, { seconds: 6, safe: true }), 'telegraph').some((e) => e.attack === 'bolt'), 'bane');
  },
};

for (const id of Object.keys(BARGAINS)) test(`bargain ${id}: ${BARGAINS[id].boon} ${BARGAINS[id].bane}`, () => BARGAIN_EFFECTS[id]());

// ---------------------------------------------------------------- headwinds

const tiered = (tier, opts = {}) => room(opts.rows ?? open(), { ...opts, tier });

const HEADWIND_EFFECTS = [
  function thickHides() {
    const hp = (tier) => addEnemy(tiered(tier), 'mite', 3, 3).hp;
    assert.ok(near(hp(1), hp(0) * 1.25));
  },
  function fullCamps() {
    const size = (tier) => {
      const s = tiered(tier);
      return Array.from({ length: 30 }, () => muster(s, 12).length).reduce((a, b) => a + b);
    };
    assert.ok(size(2) > size(1) * 1.15);
  },
  function quickClaws() {
    const wind = (tier) => {
      const s = stayHands(tiered(tier));
      addEnemy(s, 'mite', ...at(s, 0.7), { cool: 0 });
      hold(s, TICK);
      return s.telegraphs[0].dur;
    };
    assert.ok(wind(3) < wind(2));
  },
  function hardTimes() {
    const s = createRun({ seed: 1, weapon: 'sling', tier: 4 });
    loadIsland(s, generateIsland({ seed: 1, type: 'shrine' }), { isle: 'shrine' });
    Object.assign(s.gates[0], { isle: 'peddler', reward: null });
    enter(s);
    for (const t of s.stalls) assert.equal(t.price, Math.round(1.5 * (t.item === 'charm' ? RARITIES[t.rarity].price : SHOP[t.item].price)));
  },
  function twoFaced() {
    const twists = (tier) => {
      const s = tiered(tier, { waves: [['elite:ram']], rows: arena() });
      until(s, () => s.enemies.length, { safe: true });
      return new Set(s.enemies[0].twists).size;
    };
    assert.deepEqual([twists(4), twists(5)], [1, 2]);
  },
  function oldGrudges() {
    const hp = (tier) => addEnemy(tiered(tier), 'roc', 5, 5).hp;
    assert.ok(hp(6) > hp(5));
    const wind = (tier) => {
      const s = stayHands(tiered(tier, { rows: arena() }));
      addEnemy(s, 'roc', ...at(s, 5), { cool: 0 });
      hold(s, TICK);
      return s.telegraphs[0].dur;
    };
    assert.ok(wind(6) < wind(5));
  },
  function restless() {
    assert.ok(near(drainRate({}, 7), drainRate({}, 6) * 1.5));
  },
  function bareBones() {
    assert.equal(createRun({ seed: 1, tier: 8 }).hero.maxHp, createRun({ seed: 1, tier: 7 }).hero.maxHp - 1);
  },
];

test('every headwind has a test', () => assert.equal(HEADWIND_EFFECTS.length, HEADWINDS.length));

HEADWIND_EFFECTS.forEach((fn, i) => test(`headwind ${i + 1}, ${HEADWINDS[i].name}: ${HEADWINDS[i].text}`, fn));

test('a daily has no headwinds', () => {
  assert.equal(createRun({ seed: 1, mode: 'daily', tier: 8 }).tier, 0);
});

// ---------------------------------------------------------------- creatures

// An island with a passive hero who has hearts to spare.
function passive(rows = arena(), opts = {}) {
  const s = room(rows, { weapon: 'lance', ...opts });
  s.hero.hp = s.hero.maxHp = 99;
  return s;
}

// The storm drum never strikes; it is there for what it does to the others.
for (const kind of Object.keys(CREATURES).filter((k) => k !== 'drum')) {
  test(`${kind} can hurt a hero who does nothing`, () => {
    const s = passive(arena(), { sky: CREATURES[kind].sky ?? 0 });
    s.weather = null;
    addEnemy(s, kind, ...at(s, 4));
    const events = until(s, (all) => of(all, 'heroHurt').length, { seconds: 30 });
    assert.equal(of(events, 'heroHurt')[0]?.by, kind);
  });
}

test('a bite is telegraphed and can be walked out of', () => {
  const s = passive();
  addEnemy(s, 'mite', ...at(s, 0.7), { cool: 0 });
  assert.equal(of(hold(s, TICK), 'telegraph')[0].attack, 'bite');
  assert.equal(s.hero.hp, 99);
  hold(s, 0.6, LEFT);
  assert.equal(s.hero.hp, 99);
});

test('blows along the ground miss a flying hero', () => {
  for (const [flying, hp] of [[false, 98], [true, 99]]) {
    const s = passive(arena(), { charms: { wings: 3 } });
    s.hero.flying = flying;
    blowAt(s, s.hero.x, s.hero.y, { attack: 'blast' });
    hold(s, 0.2, flying ? { mx: 0, my: 0.2 } : {});
    assert.equal(s.hero.hp, hp);
  }
});

test('ram: its charge runs straight off a cliff', () => {
  const s = passive(open(13, 7, [9, 3]));
  s.hero.invuln = 1e9;
  const ram = addEnemy(s, 'ram', ...at(s, -5), { cool: 0 });
  const events = until(s, () => ram.dead, { seconds: 4 });
  assert.equal(of(events, 'telegraph')[0].attack, 'charge');
  assert.equal(of(events, 'plummet')[0].id, ram.id);
  assert.equal(of(events, 'enemyDie')[0].source, 'fell');
  assert.equal(s.stats.shoves, 1);
});

test('ground that goes in the middle of a dash still sweeps the hero back', () => {
  const s = passive(open(13, 7, [3, 3]));
  const { hp } = s.hero;
  s.vents = [];
  hold(s, 1);
  step(s, { mx: 1, my: 0, dash: true });
  assert.ok(s.hero.dashing);
  hold(s, 0.08);
  // Everything but the first columns gives way, the tile underfoot with it.
  assert.ok(s.hero.dashing && s.hero.x > 5);
  s.map.tiles = s.map.tiles.map((t, i) => (i % s.map.w > 3 ? 'void' : t));
  hold(s, 1);
  assert.equal(s.hero.hp, hp - 1);
  assert.equal(s.map.tiles[Math.floor(s.hero.y) * s.map.w + Math.floor(s.hero.x)], 'ground');
});

test('ram: stunned in mid-air over a cliff, it falls rather than standing on the sky', () => {
  // Plenty of sky to the right of the island.
  const s = passive(open(13, 7, [9, 3]).map((row) => row.padEnd(22)));
  s.hero.invuln = 1e9;
  const ram = addEnemy(s, 'ram', ...at(s, -5), { cool: 0 });
  until(s, () => ram.x > 12.55, { seconds: 4 });
  assert.equal(ram.mode, 'charge');
  // A lightning bolt does this to whatever stands under it.
  stun(s, ram, 0.5);
  hold(s, 3);
  assert.ok(ram.dead || s.map.tiles[Math.floor(ram.y) * s.map.w + Math.floor(ram.x)] === 'ground', `${ram.x},${ram.y}`);
});

test('shellback: armoured in front, soft behind', () => {
  const s = passive();
  const foe = dummy(s, ...at(s, 3), 'shellback', { facing: { x: -1, y: 0 } });
  const front = blow(s, foe);
  const back = blow(s, foe, 100, { x: foe.x + 3, y: foe.y });
  assert.ok(front < back && near(back, 100));
});

test('burrower: untouchable while dug in, then comes up under the hero', () => {
  const s = passive();
  const mole = addEnemy(s, 'mole', ...at(s, 5), { cool: 0 });
  hold(s, 0.3);
  assert.equal(mole.buried, true);
  assert.equal(blow(s, mole), 0);
  const events = until(s, (all) => of(all, 'telegraph').length, { seconds: 6 });
  const [warning] = of(events, 'telegraph');
  assert.equal(warning.attack, 'erupt');
  assert.ok(gap(warning, s.hero) < 1.2);
  hold(s, 0.8);
  assert.equal(mole.buried, false);
  assert.ok(blow(s, mole) > 0);
});

test('coil: throws its arc to the nearest other coil', () => {
  const s = passive();
  const a = addEnemy(s, 'coil', ...at(s, -3, -1), { cool: 0 });
  const b = addEnemy(s, 'coil', ...at(s, 3, -1), { cool: 9 });
  hold(s, TICK);
  const [arc] = s.telegraphs;
  assert.equal(arc.attack, 'arc');
  assert.ok(near(arc.x, a.x, 0.1) && near(arc.x2, b.x, 0.1) && near(arc.y2, b.y, 0.1));
});

test('coil: alone, it throws at the hero', () => {
  const s = passive();
  addEnemy(s, 'coil', ...at(s, -4), { cool: 0 });
  hold(s, TICK);
  assert.ok(s.telegraphs[0].x2 > s.hero.x);
});

test('storm drum: drives the others into a frenzy', () => {
  const s = passive();
  const other = dummy(s, ...at(s, -3, -3), 'mite', { mode: 'chase' });
  addEnemy(s, 'drum', ...at(s, 4, -3), { cool: 0 });
  const events = hold(s, TICK);
  assert.equal(of(events, 'drumbeat').length, 1);
  assert.ok(other.angry > 0);
});

test('shade: hidden in the dark, then behind the hero', () => {
  const s = passive();
  s.hero.facing = { x: 1, y: 0 };
  const shade = addEnemy(s, 'shade', ...at(s, 6), { cool: 9 });
  hold(s, TICK);
  assert.equal(shade.hidden, true);
  shade.cool = 0;
  hold(s, TICK);
  assert.equal(shade.hidden, false);
  assert.ok(shade.x < s.hero.x, 'behind a hero who faces right');
  assert.equal(s.telegraphs[0].attack, 'claw');
});

test('powder puff: blows itself up and hurts the foes around it', () => {
  const s = passive();
  const puff = addEnemy(s, 'puff', ...at(s, 1.2), { cool: 0 });
  const friend = dummy(s, ...at(s, 2.2));
  const events = until(s, () => puff.dead, { seconds: 3 });
  assert.ok(puff.dead);
  assert.equal(of(events, 'enemyDie')[0].source, 'spent');
  assert.ok(friend.hp < friend.maxHp);
});

test('splitter: bursts into two, an elite into four', () => {
  for (const [elite, n] of [[false, 2], [true, 4]]) {
    const s = passive();
    const foe = dummy(s, ...at(s, 4), 'splitter', { elite });
    const events = fell(s, [foe]);
    assert.equal(of(events, 'spawn').filter((e) => e.kind === 'splitling').length, n);
  }
});

test('gazer: a stare that sweeps across the hero, who can dash through it', () => {
  const s = passive();
  addEnemy(s, 'gazer', ...at(s, 5), { cool: 0 });
  const events = until(s, () => s.rays.length, { seconds: 3 });
  assert.equal(of(events, 'ray').length, 1);
  const before = s.rays[0].a;
  const hurt = until(s, (all) => of(all, 'heroHurt').length, { seconds: 2 });
  assert.equal(of(hurt, 'heroHurt')[0].by, 'gazer');
  assert.notEqual(s.rays[0]?.a ?? null, before);
});

// A mite by the right edge, and a hero about to dash through it.
function shoveOff(extra) {
  const s = stayHands(room(open(12, 7, [8, 3])));
  const foe = dummy(s, ...at(s, 1.4), 'mite', extra);
  const events = hold(s, 1.5, { ...RIGHT, dash: true });
  return { s, foe, events };
}

test('a small foe shoved over the edge is gone, and counts', () => {
  const { s, foe, events } = shoveOff({});
  assert.equal(of(events, 'shove').length, 1);
  assert.equal(of(events, 'plummet')[0].id, foe.id);
  assert.equal(of(events, 'enemyDie')[0].source, 'fell');
  assert.ok(foe.dead);
  assert.deepEqual([s.stats.shoves, s.stats.kills], [1, 1]);
});

test('an elite shoved over the edge climbs back the worse for it', () => {
  const s = stayHands(room(open(12, 7, [8, 3])));
  const foe = dummy(s, ...at(s, 1.4), 'mite', { elite: true, hp: 100, maxHp: 100 });
  foe.x = s.map.w - 1.3;
  s.hero.x = foe.x - 1.4;
  const events = hold(s, 1.5, { ...RIGHT, dash: true });
  assert.equal(of(events, 'plummet').length, 1);
  assert.ok(!foe.dead);
  assert.ok(near(foe.hp, 65));
  assert.ok(foe.x < s.map.w - 1);
});

test('a foe thrown into rock is hurt and stunned', () => {
  const rows = open(12, 7, [6, 3]);
  rows[3] = ' .....@..#. ';
  const s = stayHands(room(rows));
  const foe = dummy(s, 7.9, 3.5);
  const events = hold(s, 0.5, { ...RIGHT, dash: true });
  assert.equal(of(events, 'crash').length, 1);
  assert.ok(foe.stun > 0 && foe.hp < foe.maxHp);
});

test('grounded foes find their way round the sky', () => {
  const s = passive(['         ', ' @     . ', ' .     . ', ' ....... ', '         ']);
  const mite = addEnemy(s, 'mite', 7.5, 1.5);
  hold(s, 6);
  assert.ok(gap(mite, s.hero) < 1.5);
});

test('big foes still fit down a one-tile path', () => {
  const s = passive(['          ', ' .....    ', ' .@...    ', '     .    ', '     .... ', '          ']);
  const big = addEnemy(s, 'ram', 8.5, 4.5, { elite: true, cool: 1e9 });
  assert.ok(big.r > 0.5);
  hold(s, 6);
  assert.ok(gap(big, s.hero) < 3);
});

// ---------------------------------------------------------------- twists

const twisted = (twists, kind = 'mite', extra = {}) => {
  const s = stayHands(passive(open(21, 9)));
  const foe = addEnemy(s, kind, ...at(s, -8), { twists, ...extra });
  return { s, foe };
};

const TWIST_EFFECTS = {
  swift() {
    const travelled = (twists) => {
      const { s, foe } = twisted(twists);
      const from = foe.x;
      hold(s, 1);
      return foe.x - from;
    };
    assert.ok(near(travelled(['swift']) / travelled([]), 1.5, 0.02));
    const wind = (twists) => {
      const { s } = twisted(twists, 'mite', { cool: 0 });
      s.enemies[0].x = s.hero.x - 0.7;
      hold(s, TICK);
      return s.telegraphs[0].dur;
    };
    assert.ok(wind(['swift']) < wind([]));
  },
  splitting() {
    const { s, foe } = twisted(['splitting']);
    const events = fell(s, [foe]);
    assert.equal(of(events, 'spawn').filter((e) => e.kind === 'mite').length, 3);
    assert.equal(s.enemies.length, 3);
  },
  shielded() {
    const { s, foe } = twisted(['shielded']);
    const { hp, shield } = foe;
    assert.ok(shield > 0);
    blow(s, foe, shield / 2);
    assert.deepEqual([foe.hp, foe.shield], [hp, shield / 2]);
    blow(s, foe, shield);
    assert.equal(foe.shield, 0);
    assert.ok(near(foe.hp, hp - shield / 2));
  },
  bursting() {
    const { s, foe } = twisted(['bursting']);
    fell(s, [foe]);
    assert.equal(s.telegraphs[0].attack, 'deathring');
    hold(s, 0.8);
    assert.equal(s.shots.filter((b) => b.hostile).length, 8);
  },
  raging() {
    const travelled = (hp) => {
      const { s, foe } = twisted(['raging'], 'mite', { hp, maxHp: 100 });
      const from = foe.x;
      hold(s, 1);
      return foe.x - from;
    };
    assert.ok(travelled(20) > travelled(100) * 1.5);
  },
  charged() {
    const { s } = twisted(['charged'], 'mite', { mode: 'recover', t: 1e9 });
    s.enemies[0].x = s.hero.x - 5;
    const events = until(s, (all) => of(all, 'telegraph').length, { seconds: 5 });
    assert.equal(of(events, 'telegraph')[0].attack, 'strike');
    assert.ok(of(until(s, (all) => of(all, 'heroHurt').length, { seconds: 3 }), 'heroHurt').length);
  },
  dragging() {
    const { s } = twisted(['dragging'], 'mite', { mode: 'chase', stun: 0 });
    s.enemies[0].x = s.hero.x - 5;
    const from = s.hero.x;
    hold(s, 0.5);
    assert.ok(s.hero.x < from - 0.5);
  },
};

for (const id of Object.keys(TWISTS)) test(`twist ${TWISTS[id].name}: ${TWISTS[id].text}`, () => TWIST_EFFECTS[id]());

// ---------------------------------------------------------------- bosses

// A real arena with its boss on the way, and a hero who cannot die and does not fight.
function bossFight(boss, seed = 1) {
  const b = BOSSES[boss];
  const s = createRun({ seed, weapon: 'lance' });
  Object.assign(s.progress, { sky: b.sky, island: b.keeper ? ISLANDS_PER_SKY : 2 });
  loadIsland(s, generateIsland({ seed, depth: b.sky * 5 + s.progress.island, type: b.keeper ? 'boss' : 'lair' }), {
    boss, waves: [Array(b.count ?? 1).fill(boss)],
  });
  until(s, () => s.enemies.filter((e) => e.boss).length === (b.count ?? 1), { seconds: 5, safe: true });
  return s;
}

function sound(s, label) {
  for (const p of [s.hero, ...s.enemies, ...s.shots, ...s.telegraphs]) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), label);
  for (const e of s.enemies) assert.ok(Number.isFinite(e.hp), label);
}

for (const boss of Object.keys(BOSSES)) {
  test(`${boss}: every move in every phase, without error`, () => {
    const s = stayHands(bossFight(boss));
    assert.equal(s.enemies.length, BOSSES[boss].count ?? 1);
    const lead = s.enemies[0];
    for (let phase = 1; phase <= 3; phase++) {
      if (phase > 1) {
        for (const e of s.enemies.filter((o) => o.boss)) {
          Object.assign(e, { guard: 0, hp: e.maxHp * (1 - (phase - 1) / 3) + 0.001 });
          damageEnemy(s, e, 1, s.hero.x, s.hero.y, 'test');
          assert.equal(e.phase, phase);
          assert.ok(e.guard > 0, 'a moment of safety');
        }
      }
      // Longer than any pattern, so every move comes round.
      const from = lead.step;
      for (let i = 0; i < 200 / TICK && lead.step < from + 8; i++) {
        s.hero.invuln = 1;
        // Now and then close in, or stand off.
        const a = i / 240;
        const want = i % 1200 < 600 ? 2 : 6;
        const tx = Math.max(3, Math.min(s.map.w - 3, lead.x + Math.cos(a) * want));
        const ty = Math.max(3, Math.min(s.map.h - 3, lead.y + Math.sin(a) * want));
        const d = Math.hypot(tx - s.hero.x, ty - s.hero.y) || 1;
        step(s, { mx: (tx - s.hero.x) / d, my: (ty - s.hero.y) / d });
        if (i % 30 === 0) sound(s, `${boss} phase ${phase}`);
        if (s.hero.hp < 2) s.hero.hp = s.hero.maxHp;
      }
      assert.ok(lead.step >= from + 8, `${boss} stopped attacking in phase ${phase} at move ${lead.step - from}`);
      assert.equal(s.status, 'play');
    }
  });

  test(`${boss}: can hurt the hero and can be beaten`, () => {
    const s = bossFight(boss);
    s.hero.hp = s.hero.maxHp = 99;
    const hurt = until(s, (all) => of(all, 'heroHurt').length, { seconds: 60 });
    assert.ok(of(hurt, 'heroHurt').length, 'never landed a blow');
    const events = finish(s);
    assert.equal(of(events, 'enemyDie').filter((e) => e.boss && e.source !== 'fled').length, BOSSES[boss].count ?? 1);
    assert.equal(of(events, 'cleared').length, 1);
  });
}

test('twins: left alone, the other bell loses its temper', () => {
  const s = bossFight('twins');
  const [a, b] = s.enemies;
  const events = fell(s, [a]);
  assert.equal(b.phase, 3);
  assert.equal(of(events, 'bossPhase')[0].id, b.id);
  assert.equal(of(events, 'cleared').length, 0);
});

test('a boss takes its summons with it', () => {
  const s = bossFight('queen');
  dummy(s, ...at(s, 3));
  const events = fell(s, [s.enemies.find((e) => e.boss)]);
  assert.ok(of(events, 'enemyDie').some((e) => e.source === 'fled'));
  assert.equal(s.spawns.length, 0);
});

test('stag: charging a stone leaves it stunned and open', () => {
  const rows = arena();
  rows[9] = ' .S...S.@..#..... '.padEnd(rows[9].length);
  rows[9] = `${rows[9].slice(0, 13)}#${rows[9].slice(14)}`;
  const s = passive(rows);
  s.hero.invuln = 1e9;
  const stag = addEnemy(s, 'stag', ...at(s, -5), { cool: 0 });
  const events = until(s, () => stag.mode === 'stunned', { seconds: 5 });
  assert.equal(stag.mode, 'stunned');
  assert.ok(of(events, 'crash').length);
  assert.ok(of(events, 'terrain').some((e) => e.kind === 'smash'));
  assert.ok(near(blow(s, stag), 175));
});

// ---------------------------------------------------------------- what playtesting turned up

test('a kind wind: one more heart and slower blows in the first sky, for a newcomer only', () => {
  assert.equal(createRun({ seed: 1, gentle: true }).hero.maxHp, HERO.hearts + 1);
  const daily = createRun({ seed: 1, mode: 'daily', gentle: true });
  assert.equal(daily.hero.maxHp, HERO.hearts);
  assert.equal(daily.gentle, false);
  const wait = (gentle, sky) => {
    const s = room(open(), { sky });
    s.gentle = gentle;
    addEnemy(s, 'mite', ...at(s, 0.7), { cool: 0 });
    until(s, () => s.telegraphs.length, { seconds: 1, safe: true });
    return s.telegraphs[0].dur;
  };
  assert.ok(wait(true, 0) > wait(false, 0) * 1.2);
  assert.equal(wait(true, 1), wait(false, 1));
});

test('difficulty climbs evenly to a keeper that is always four up', () => {
  for (let sky = 0; sky < SKIES.length; sky++) {
    const depths = Array.from({ length: ISLANDS_PER_SKY + 1 }, (_, i) => depthAt(sky, i));
    assert.equal(depths[0], sky * 5);
    assert.equal(depths[1], sky * 5 + 1);
    assert.equal(depths.at(-1), sky * 5 + 4);
    depths.forEach((d, i) => assert.ok(!i || d > depths[i - 1]));
  }
});

test('past the first island one of the two gates always leads somewhere other than camps', () => {
  for (let seed = 0; seed < 80; seed++) {
    const s = room(arena(), { waves: [['mite']], reward: 'feast', island: 1 + (seed % (ISLANDS_PER_SKY - 2)), sky: seed % 3, seed });
    finish(s);
    assert.equal(s.gates.length, 2);
    assert.notEqual(s.gates[0].isle, s.gates[1].isle);
  }
});

test('a sky full of hostile shots does not stop the hero shooting', () => {
  const s = room(open(), { weapon: 'sling' });
  dummy(s, ...at(s, 4));
  for (let i = 0; i < 135; i++) s.shots.push({ id: 1e6 + i, hostile: true, kind: 'wisp', x: 1.5, y: 1.5, vx: 0, vy: 0, r: 0.2, damage: 1, life: 99, homing: 0, grazed: true });
  until(s, () => s.shots.some((b) => !b.hostile), { seconds: 1 });
  assert.ok(s.shots.some((b) => !b.hostile));
});

test('a Surge pressed as the last foe falls is kept for the next island', () => {
  const s = room(arena(), { waves: [['mite']] });
  until(s, () => s.clearWait > 0, { safe: true });
  assert.ok(s.clearWait > 0);
  s.hero.surge = 100;
  assert.equal(of(hold(s, TICK, { surge: true }), 'surge').length, 0);
  assert.equal(s.hero.surge, 100);
});

test('a foe thrown right across the sky onto an islet is gone, not stranded out of reach', () => {
  const s = stayHands(room([
    '              ',
    ' ......   ... ',
    ' ..@...   ... ',
    ' ......   ... ',
    '              ',
  ], { charms: { galestep: 1 } }));
  const e = dummy(s, 6.5, 2.5);
  Object.assign(e, { kx: 45, thrown: true, home: { x: 6.5, y: 2.5 } });
  const events = until(s, () => e.dead, { seconds: 3 });
  assert.ok(e.dead);
  assert.equal(of(events, 'plummet').length, 1);
});

test('the stones a keeper called down go when it falls', () => {
  const s = room(arena(), { boss: 'stag', waves: [['stag']], type: 'boss', island: ISLANDS_PER_SKY });
  until(s, () => s.enemies.length, { seconds: 4, safe: true });
  s.telegraphs.push({ id: 9e5, shape: 'circle', attack: 'rockfall', owner: 0, x: 5.5, y: 9.5, r: 1.1, dur: 0.1, progress: 0.9, damage: 1, hurts: true });
  hold(s, 0.05);
  const i = 9 * s.map.w + 5;
  assert.equal(s.map.tiles[i], 'rock');
  s.enemies[0].hp = 1;
  damageEnemy(s, s.enemies[0], 1e6, 0, 0, 'surge');
  finish(s);
  assert.equal(s.map.tiles[i], 'ground');
});

test('nobody sleeps inside a rock, however big the camp', () => {
  for (let seed = 0; seed < 60; seed++) {
    const s = createRun({ seed, weapon: 'sling' });
    loadIsland(s, generateIsland({ seed, depth: 12, type: 'elite' }), { isle: 'elite', waves: [Array(30).fill('mite'), Array(30).fill('mite')] });
    assert.ok(s.enemies.length >= 30);
    for (const e of s.enemies) assert.equal(tileAt(s.map, e.x, e.y) === 'rock', false, `seed ${seed}`);
  }
});

test('a splitter felled in mid-air over open sky splits on the ground it was thrown from', () => {
  const s = stayHands(room(['         ', ' @....   ', '         ']));
  const e = dummy(s, 7.5, 1.5, 'splitter', { thrown: true, home: { x: 5.5, y: 1.5 } });
  damageEnemy(s, e, 1e6, 0, 0, 'weapon');
  const young = s.enemies.filter((x) => x.kind === 'splitling');
  assert.equal(young.length, 2);
  for (const x of young) assert.deepEqual([x.x, x.y], [5.5, 1.5]);
});

test('a dash that ends among thorns leaves a moment to step out', () => {
  const s = room(['            ', ' @..^^^^... ', '            '], {});
  hold(s, 0.35, { ...RIGHT, dash: true });
  assert.equal(s.map.tiles[s.map.w + Math.floor(s.hero.x)], 'thorn');
  assert.equal(s.hero.hp, s.hero.maxHp);
  hold(s, 0.6);
  assert.ok(s.hero.hp < s.hero.maxHp);
});

test('trial, featherweight: any hit throws a foe', () => {
  const thrown = (trial) => {
    const s = room(open(25, 25), { weapon: 'sling', trial });
    const e = dummy(s, ...at(s, 3));
    until(s, (ev) => of(ev, 'hit').length, { seconds: 2 });
    hold(s, 0.3);
    return e.x - s.hero.x;
  };
  assert.ok(thrown('toss') > thrown(null) + 1);
});

test('trial, powder day: whoever falls blows up, on friend and foe', () => {
  const s = stayHands(room(open(), { trial: 'powder' }));
  const other = dummy(s, ...at(s, 1.5));
  const e = addEnemy(s, 'mite', ...at(s, 1));
  damageEnemy(s, e, 1e6, 0, 0, 'weapon');
  const events = hold(s, 0.8);
  assert.ok(other.hp < other.maxHp);
  assert.equal(of(events, 'heroHurt').length, 1);
});

test('sling: a pebble skips from one foe to another', () => {
  const s = room(open(), { weapon: 'sling' });
  const a = dummy(s, ...at(s, 3));
  const b = dummy(s, ...at(s, 3, 3));
  s.hands[0].cool = 0;
  hold(s, TICK);
  stayHands(s);
  hold(s, 1);
  assert.ok(a.hp < a.maxHp && b.hp < b.maxHp);
});

test('gullwing: each foe cut lends the wing more force', () => {
  const s = room(open(25, 9), { weapon: 'gullwing' });
  for (let i = 2; i < 6; i++) dummy(s, ...at(s, i));
  const hits = of(until(s, (ev) => of(ev, 'hit').length >= 4, { seconds: 2 }), 'hit');
  assert.ok(hits[3].amount > hits[0].amount);
});

test('gourd: the burst throws foes over the edge', () => {
  const s = room([' ........  ', ' @.......  ', ' ........  '], { weapon: 'gourd' });
  const e = dummy(s, 8.4, 1.5);
  // It lands where the foe stood, so stand it just past the middle.
  until(s, () => s.gourds.length, { seconds: 2 });
  e.x += 0.2;
  const events = until(s, () => e.dead, { seconds: 2 });
  assert.equal(of(events, 'plummet').length, 1);
});

test('lance: fires standing still at a foe ahead, and drives it back', () => {
  const s = room(open(25, 25), { weapon: 'lance' });
  const e = dummy(s, ...at(s, 0, -4));
  const y = e.y;
  hold(s, 1);
  assert.ok(e.y < y - 1);
  const alone = room(open(), { weapon: 'lance' });
  dummy(alone, ...at(alone, 0, 4));
  assert.equal(of(hold(alone, 1), 'shoot').length, 0);
});

test('lens: a hot beam burns up shots, and those it fells burst', () => {
  const s = room(open(25, 25), { weapon: 'lens' });
  const e = dummy(s, ...at(s, 5));
  hold(s, 1.5);
  s.shots.push({ id: 9e5, hostile: true, kind: 'seed', x: e.x - 1, y: e.y, vx: -1, vy: 0, r: 0.2, damage: 1, life: 9, homing: 0, grazed: true });
  assert.equal(of(hold(s, TICK), 'fizzle').length, 1);
  const by = dummy(s, e.x, e.y + 1.2);
  e.hp = 0.01;
  hold(s, 0.4);
  assert.ok(e.dead && by.hp < by.maxHp);
});

test('a daily is the same for everyone, whatever they own or have done', () => {
  const daily = (extra) => createRun({ seed: 'daily-2026-01-01', mode: 'daily', ...extra });
  const strip = (s) => JSON.stringify(s);
  assert.equal(strip(daily({ unlocks: [], gentle: true })), strip(daily({ unlocks: Object.keys(UNLOCKS), tier: 5 })));
});

// ---------------------------------------------------------------- unlocks and payout

const locked = Object.keys(UNLOCKS).filter((id) => UNLOCKS[id].kind !== 'perk');
const packed = Object.keys(CHARMS).filter((id) => CHARMS[id].pack);

test('locked weapons are never offered without the unlock', () => {
  const seen = (unlocks) => {
    const ids = new Set();
    for (let seed = 0; seed < 100; seed++) {
      for (const c of createRun({ seed, unlocks }).offer.choices) ids.add(c.id);
      const s = room(arena(), { waves: [['mite']], reward: 'arms', unlocks, seed });
      finish(s);
      for (const c of s.offer.choices) ids.add(c.id);
    }
    return ids;
  };
  const without = seen([]);
  const all = seen(Object.keys(UNLOCKS));
  for (const id of Object.keys(WEAPONS)) {
    assert.equal(without.has(id), !UNLOCKS[id], id);
    assert.ok(all.has(id), id);
  }
});

test('locked charm packs never turn up without the unlock', () => {
  const seen = (unlocks) => {
    const ids = new Set();
    for (let seed = 0; seed < 250; seed++) {
      const s = choiceOfThree({ unlocks, seed });
      for (const c of s.offer.choices) ids.add(c.id);
      if (seed % 5 === 0) {
        const shop = createRun({ seed, weapon: 'sling', unlocks });
        loadIsland(shop, generateIsland({ seed, type: 'shrine' }), { isle: 'shrine' });
        Object.assign(shop.gates[0], { isle: 'peddler', reward: null });
        enter(shop);
        for (const t of shop.stalls) if (t.item === 'charm') ids.add(t.id);
      }
    }
    return ids;
  };
  const without = seen([]);
  assert.deepEqual(packed.filter((id) => without.has(id)), []);
  const all = seen(locked);
  for (const pack of new Set(packed.map((id) => CHARMS[id].pack))) assert.ok(packed.some((id) => CHARMS[id].pack === pack && all.has(id)), pack);
});

test('a daily can turn up anything, and has no perks', () => {
  const daily = createRun({ seed: 1, mode: 'daily', unlocks: [] });
  for (const id of locked) assert.ok(daily.open.includes(id), id);
  assert.ok(daily.open.every((id) => UNLOCKS[id].kind !== 'perk'));
});

test('left without a list, everything can turn up and no perk applies', () => {
  const s = createRun({ seed: 1 });
  assert.deepEqual(s.open.sort(), [...locked].sort());
});

const PERKS = {
  lunch: (s) => s.hero.motes,
  reroll: (s) => s.rerolls,
  reroll2: (s) => s.rerolls,
  pocket: (s) => s.offer.choices.length,
  headstart: (s) => s.hero.surge,
  scarf: (s) => s.hero.maxHp,
  keepsake: (s) => {
    choose(s, 0);
    return s.offer?.choices.length ?? 0;
  },
};

test('every perk has a test', () => {
  assert.deepEqual(Object.keys(UNLOCKS).filter((id) => UNLOCKS[id].kind === 'perk' && !PERKS[id]), []);
});

for (const [id, read] of Object.entries(PERKS)) {
  test(`perk ${id}: applies in a run, not in a daily`, () => {
    const value = (mode, unlocks) => read(createRun({ seed: 1, mode, unlocks }));
    assert.ok(value('run', [id]) > value('run', []));
    assert.equal(value('daily', [id]), value('daily', []));
  });
}

test('payout grows with islands, keepers, winning and headwinds', () => {
  const pay = (stats) => payout({ stats: { islands: 6, bosses: 1, won: false, tier: 0, ...stats } });
  assert.ok(pay({ islands: 7 }) > pay({}));
  assert.ok(pay({ bosses: 2 }) > pay({}));
  assert.ok(pay({ won: true }) > pay({}));
  assert.ok(pay({ tier: 2 }) > pay({}));
  assert.equal(pay({ islands: 0, bosses: 0 }), 0);
});

// ---------------------------------------------------------------- soundness over many runs

// Plays one run in a worker, watching every tick that says anything.
const WORKER = `
const { parentPort, workerData } = require('node:worker_threads');
(async () => {
  const { createRun } = await import(workerData + 'engine.js');
  const { play } = await import(workerData + 'bot.js');
  parentPort.on('message', ({ n, seed, weapon, skill, tier, fresh }) => {
    const s = createRun({ seed, weapon, tier, gentle: fresh, unlocks: fresh ? [] : undefined });
    const out = { n, weapon, skill, tier, max: {}, bad: [], met: new Set(), beaten: new Set(), bosses: new Set() };
    const up = (key, v) => (out.max[key] = Math.max(out.max[key] ?? 0, v));
    const finite = (p) => Number.isFinite(p.x) && Number.isFinite(p.y);
    const onMap = (p) => finite(p) && p.x >= 0 && p.y >= 0 && p.x <= s.map.w && p.y <= s.map.h;
    let tick = -1;
    const look = () => {
      if (s.tick === tick) return;
      tick = s.tick;
      for (const key of ['enemies', 'shots', 'telegraphs', 'spawns', 'mines', 'fields', 'trails', 'gourds', 'beams', 'decoys', 'rays']) up(key, s[key].length);
      up('pickups', s.pickups.filter((p) => !p.cache).length);
      const bad = (what) => out.bad.length < 5 && out.bad.push(what + ' at tick ' + s.tick + ' on ' + s.progress.isle);
      if (!onMap(s.hero)) bad('hero ' + s.hero.x + ',' + s.hero.y);
      for (const e of s.enemies) if (!onMap(e) || !Number.isFinite(e.hp)) bad(e.kind + ' ' + e.x + ',' + e.y + ' hp ' + e.hp);
      for (const b of s.shots) if (!(b.hostile ? onMap(b) : finite(b))) bad(b.kind + ' shot');
      for (const p of s.pickups) if (!onMap(p)) bad(p.kind + ' pickup');
      for (const key of ['hp', 'motes', 'flow', 'surge', 'air']) if (!Number.isFinite(s.hero[key])) bad('hero.' + key);
      if (s.hero.hp > s.hero.maxHp || s.hero.hp < 0) bad('hearts ' + s.hero.hp);
    };
    const onEvent = (e) => {
      if (e.type === 'island') out.met.add(e.isle);
      // Quiet islands never clear; walking out of one is what beats it.
      if (e.type === 'cleared') out.beaten.add(s.progress.isle);
      if (e.type === 'island') {
        if (out.last && ['peddler', 'shrine', 'vault'].includes(out.last)) out.beaten.add(out.last);
        out.last = e.isle;
      }
      if (e.type === 'enemyDie' && e.boss && e.source !== 'fled') out.bosses.add(e.kind);
      look();
    };
    const { status } = play(s, { skill, onEvent });
    look();
    parentPort.postMessage({ ...out, status, sky: s.progress.sky, keepers: s.stats.bosses, boss: s.progress.boss });
  });
})();
`;

function playAll(jobs) {
  const size = Math.min(jobs.length, Math.max(1, availableParallelism() - 1));
  return new Promise((resolve, reject) => {
    const results = [];
    let next = 0;
    let done = 0;
    const workers = Array.from({ length: size }, () => new Worker(WORKER, { eval: true, workerData: new URL('./', import.meta.url).href }));
    const stop = () => workers.forEach((w) => w.terminate());
    const give = (w) => next < jobs.length && w.postMessage({ n: next, ...jobs[next++] });
    for (const w of workers) {
      w.on('error', (e) => (stop(), reject(e)));
      w.on('message', (r) => {
        results[r.n] = r;
        if (++done === jobs.length) {
          stop();
          resolve(results);
        } else give(w);
      });
      give(w);
    }
  });
}

test('bot runs: sound from start to end, and balanced', async (t) => {
  const weapons = Object.keys(WEAPONS);
  const starters = weapons.filter((id) => !UNLOCKS[id]);
  const job = (seed, skill, tier = 0) => ({ seed, skill, tier, weapon: weapons[seed % weapons.length] });
  const jobs = [
    ...Array.from({ length: 100 }, (_, i) => job(i, 1)),
    ...Array.from({ length: 60 }, (_, i) => job(i, 0)),
    ...Array.from({ length: 10 }, (_, i) => job(i + 500, 1, HEADWINDS.length)),
    // Someone new to the game, on a new save, with one of the weapons they could be offered.
    ...Array.from({ length: 40 }, (_, i) => ({ seed: i, skill: 0.25, tier: 0, fresh: true, weapon: starters[i % starters.length] })),
  ];
  const runs = await playAll(jobs);
  const plain = (skill) => runs.filter((r) => r.skill === skill && !r.tier);
  const passed = (skill) => plain(skill).filter((r) => r.keepers >= 1).length / plain(skill).length;
  const max = {};
  for (const r of runs) for (const [k, v] of Object.entries(r.max)) max[k] = Math.max(max[k] ?? 0, v);
  const union = (key) => new Set(runs.flatMap((r) => [...r[key]]));
  t.diagnostic(`first keeper passed: skill 1 ${passed(1)}, skill 0 ${passed(0)}; wins ${plain(1).filter((r) => r.status === 'won').length}/100`);
  t.diagnostic(`most at once: ${JSON.stringify(max)}`);

  const stuck = (inBoss) => runs.filter((r) => r.status === 'stuck' && Boolean(r.boss) === inBoss).map((r) => ({ ...jobs[r.n], boss: r.boss }));
  await t.test('every run ends, and none is ever stuck on an island without a boss', () => {
    assert.ok(runs.every((r) => ['dead', 'won', 'stuck'].includes(r.status)));
    assert.deepEqual(stuck(false), []);
  });
  await t.test('no boss fight outlasts the bot', () => {
    assert.deepEqual(stuck(true), []);
  });
  await t.test('every position and number stays finite and on the map', () => {
    assert.deepEqual(runs.filter((r) => r.bad.length).map((r) => [jobs[r.n], r.bad]), []);
  });
  await t.test('counts stay bounded', () => {
    const bounds = { enemies: 90, shots: 170, pickups: 75, telegraphs: 60, spawns: 40, mines: 41, fields: 70, trails: 30, gourds: 40, beams: 60, decoys: 6, rays: 12 };
    for (const [k, bound] of Object.entries(bounds)) assert.ok(max[k] < bound, `${k}: ${max[k]}`);
  });
  await t.test('every kind of island was met and beaten', () => {
    for (const isle of Object.keys(ISLES)) {
      assert.ok(union('met').has(isle), `never met ${isle}`);
      assert.ok(union('beaten').has(isle), `never beaten ${isle}`);
    }
  });
  await t.test('every boss was met and beaten', () => {
    assert.deepEqual(Object.keys(BOSSES).filter((b) => !union('bosses').has(b)), []);
  });
  await t.test('a good player usually passes the first keeper', () => assert.ok(passed(1) >= 0.6, String(passed(1))));
  await t.test('a newcomer who minds the warnings a little usually does too', () => assert.ok(passed(0.25) >= 0.7, String(passed(0.25))));
  await t.test('a careless one usually does not', () => assert.ok(passed(0) <= 0.5, String(passed(0))));
  await t.test('every weapon wins, or at least reaches the third sky', () => {
    for (const weapon of weapons) assert.ok(plain(1).some((r) => r.weapon === weapon && (r.status === 'won' || r.sky === 2)), weapon);
  });
});
