import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addEnemy, choose, createRun, loadIsland, step, TICK } from './engine.js';
import { CHARMS, ISLANDS_PER_SKY, WEAPONS } from './content.js';
import { generateIsland } from './gen.js';

// ---------------------------------------------------------------- hand-made islands

const TILES = { ' ': 'void', '.': 'ground', '#': 'rock', '^': 'thorn', V: 'vent' };

// A small island drawn as rows. '@' is the hero, 'G' a gate spot, 'S' a spawn point, 'C' a chest.
function room(rows, { weapon = 'sling', level = 1, charms = {}, waves = [], reward = 'charm', type, seed = 1 } = {}) {
  const w = Math.max(...rows.map((r) => r.length));
  const island = { type, w, h: rows.length, tiles: [], vents: [], spawns: [], gates: [], treasure: [], start: null, boss: null };
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      const char = row[x] ?? ' ';
      const at = { x: x + 0.5, y: y + 0.5 };
      if (char === '@') island.start = at;
      if (char === 'G') island.gates.push(at);
      if (char === 'S') island.spawns.push(at);
      if (char === 'V') island.vents.push(at);
      if (char === 'C') island.treasure.push({ kind: 'chest', value: 1, ...at });
      island.tiles.push(TILES[char] ?? 'ground');
    }
  });
  island.boss = { x: w / 2, y: 2.5 };
  const s = createRun({ seed, weapon });
  s.hero.weapon.level = level;
  s.hero.charms = { ...charms };
  s.hero.dashMax = 1 + (charms.secondwind ?? 0);
  loadIsland(s, island, { reward, waves });
  s.hero.invuln = 0;
  return s;
}

const open = (w = 15, h = 15, start = [7, 7]) =>
  Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) return ' ';
    return x === start[0] && y === start[1] ? '@' : '.';
  }).join(''));

// Advance `seconds` holding one input, collecting events. Stops early if a menu opens.
function hold(s, seconds, input = {}) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    events.push(...step(s, { mx: 0, my: 0, dash: false, ...input, ...(i && { dash: false }) }));
  }
  return events;
}

const of = (events, type) => events.filter((e) => e.type === type);
const RIGHT = { mx: 1, my: 0 };
const LEFT = { mx: -1, my: 0 };

// A foe that just stands there.
const dummy = (s, x, y, kind = 'mite', extra = {}) =>
  addEnemy(s, kind, x, y, { mode: 'recover', t: 1e9, hp: 500, maxHp: 500, ...extra });

const GAP = ['          ', ' ....  .. ', ' .@..  .. ', ' ....  .. ', '          '];

// ---------------------------------------------------------------- movement and flight

test('a grounded hero cannot walk into open sky, and slides along its edge', () => {
  const s = room(GAP);
  hold(s, 2, RIGHT);
  assert.ok(Math.abs(s.hero.x - (5 - s.hero.r)) < 0.01, `stopped at ${s.hero.x}`);
  const y = s.hero.y;
  hold(s, 0.2, { mx: 0.7, my: 0.7 });
  assert.ok(s.hero.y > y + 0.4, 'slides down the edge');
  assert.equal(s.hero.flying, false);
});

test('rock blocks and thorns hurt those on foot', () => {
  const s = room(['       ', ' @#... ', ' ^.... ', '       ']);
  hold(s, 1, RIGHT);
  assert.ok(s.hero.x < 2);
  const events = hold(s, 0.4, { mx: 0, my: 1 });
  assert.deepEqual(of(events, 'heroHurt').map((e) => e.by), ['thorn']);
  assert.equal(s.hero.hp, 3);
  assert.equal(of(hold(s, 1.2), 'heroHurt').length, 1, 'and again after a moment');
});

test('wings lift off over the edge, the meter drains, and running out sweeps back', () => {
  const s = room(['                              ', ' @..                          ', ' ...                          ', '                              '], { charms: { wings: 1 } });
  const events = hold(s, 1.1, RIGHT);
  assert.equal(of(events, 'liftoff')[0].source, 'wings');
  assert.equal(s.hero.flying, true);
  assert.ok(s.hero.air < 0.8 && s.hero.air > 0.3, `air ${s.hero.air}`);
  assert.equal(s.hero.height, 1);
  const rest = hold(s, 1.1, RIGHT);
  assert.equal(of(rest, 'sweptBack').length, 1);
  assert.deepEqual(of(rest, 'heroHurt').map((e) => e.by), ['fall']);
  assert.equal(s.hero.hp, 3);
  assert.ok(s.hero.x < 4 && !s.hero.flying);
  assert.ok(s.hero.invuln > 0);
});

test('wings cross a gap and the meter refills on the ground', () => {
  const s = room(GAP, { charms: { wings: 1 } });
  const events = hold(s, 1.15, RIGHT);
  assert.equal(of(events, 'liftoff').length, 1);
  assert.equal(of(events, 'sweptBack').length, 0);
  assert.ok(s.hero.x > 7);
  const landed = hold(s, 1.5);
  assert.equal(of(landed, 'land').length, 1, 'letting go over ground lands');
  assert.equal(s.hero.air, 1);
});

test('wings level 3 never drains', () => {
  const s = room(['                                             ', ' @..                                         ', '                                             '], { charms: { wings: 3 } });
  hold(s, 6, RIGHT);
  assert.ok(s.hero.flying && s.hero.unlimited);
  assert.equal(s.hero.air, 1);
});

test('a vent grants anyone flight, then recharges', () => {
  const s = room(['          ', ' @V..  .. ', ' ....  .. ', '          ']);
  const events = hold(s, 0.3, RIGHT);
  assert.equal(of(events, 'liftoff')[0].source, 'vent');
  assert.ok(s.vents[0].ready < 0.1);
  hold(s, 1, RIGHT);
  assert.ok(s.hero.x > 7, 'flew over the gap');
  assert.equal(of(hold(s, 1), 'land').length, 1);
});

test('dash crosses a short gap only when it comes down on ground', () => {
  const across = room(['        ', ' .@ ... ', '        ']);
  across.hero.x = 2.7;
  hold(across, 0.3, { ...RIGHT, dash: true });
  assert.ok(across.hero.x > 4.3, `landed at ${across.hero.x}`);
  const short = room(['           ', ' .@     .. ', '           ']);
  hold(short, 0.3, { ...RIGHT, dash: true });
  assert.ok(short.hero.x < 3, 'stops at the edge');
  assert.equal(short.hero.hp, 4);
});

test('dash has charges, recharges and makes the hero invulnerable', () => {
  const s = room(open());
  dummy(s, 7.5, 3.5);
  s.shots.push({ id: 999, hostile: true, kind: 'seed', x: 8.3, y: 7.5, vx: -0.5, vy: 0, r: 0.3, damage: 1, life: 9, by: 'spitter', homing: 0 });
  const events = hold(s, TICK * 8, { ...RIGHT, dash: true });
  assert.equal(of(events, 'dash').length, 1);
  assert.equal(of(events, 'heroHurt').length, 0);
  assert.equal(s.hero.dashCharges, 0);
  assert.equal(of(hold(s, TICK, { dash: true }), 'dash').length, 0);
  hold(s, 2.5);
  assert.equal(s.hero.dashCharges, 1);
  const two = room(open(), { charms: { secondwind: 1 } });
  assert.equal(of(hold(two, 0.3, { ...RIGHT, dash: true }), 'dash').length + of(hold(two, 0.3, { ...LEFT, dash: true }), 'dash').length, 2);
});

// ---------------------------------------------------------------- weapons

test('sling shoots the nearest foe and spreads with levels', () => {
  for (const [level, count] of [[1, 1], [2, 2], [3, 3]]) {
    const s = room(open(), { level });
    const near = dummy(s, 10.5, 7.5);
    dummy(s, 2.5, 7.5);
    s.cool = 0;
    hold(s, TICK);
    assert.equal(s.shots.length, count);
    assert.ok(s.shots.every((b) => b.vx > 0));
    assert.ok(of(hold(s, 0.5), 'hit').some((e) => e.id === near.id));
  }
  const s = room(open(), { level: 3 });
  dummy(s, 9.5, 7.5);
  const behind = dummy(s, 11.5, 7.5);
  assert.ok(of(hold(s, 1), 'hit').some((e) => e.id === behind.id), 'level 3 pierces');
});

test('rock blocks shots, open sky does not', () => {
  const s = room(['         ', ' @.#... ', '         ']);
  dummy(s, 6.5, 1.5);
  assert.equal(of(hold(s, 1), 'shoot').length, 0);
  const sky = room(GAP);
  dummy(sky, 7.5, 2.5);
  assert.ok(of(hold(sky, 1.5), 'hit').length);
});

test('the gullwing pierces, flies out, comes back, and only one is out at once', () => {
  const s = room(open(), { weapon: 'gullwing' });
  const a = dummy(s, 9.5, 7.5);
  const b = dummy(s, 11.5, 7.5);
  s.cool = 0;
  hold(s, 0.3);
  assert.equal(s.shots.length, 1);
  const events = hold(s, 0.5);
  assert.equal(s.shots[0]?.returning, true);
  const later = [...events, ...hold(s, 0.45)];
  assert.ok(of(later, 'hit').some((e) => e.id === a.id), 'hit again on the way home');
  assert.ok(b.hp < 500);
  assert.equal(of(later, 'shoot').length, 1, 'thrown again once caught');
});

test('the sky lance fires the way the hero moves, and backwards at level 3', () => {
  const s = room(open(), { weapon: 'lance' });
  dummy(s, 7.5, 2.5);
  assert.equal(of(hold(s, 0.6), 'shoot').length, 0, 'nothing while still');
  hold(s, TICK, RIGHT);
  assert.equal(s.shots.length, 1);
  assert.ok(s.shots[0].vx > 0 && s.shots[0].vy === 0);
  const three = room(open(), { weapon: 'lance', level: 3 });
  const behind = dummy(three, 3.5, 7.5);
  three.cool = 0;
  assert.ok(of(hold(three, 0.4, RIGHT), 'hit').some((e) => e.id === behind.id));
});

test('the storm rod chains between foes', () => {
  for (const [level, struck] of [[1, 3], [2, 4], [3, 6]]) {
    const s = room(open(), { weapon: 'storm', level });
    for (let i = 0; i < 7; i++) dummy(s, 9.5 + (i % 2), 3.5 + i);
    s.cool = 0;
    const events = hold(s, TICK);
    assert.equal(of(events, 'lightning')[0].points.length, struck + 1);
    assert.equal(of(events, 'hit').length, struck);
  }
});

test('whirl blades orbit, cut what they touch and break enemy shots', () => {
  for (const [level, count] of [[1, 2], [2, 3], [3, 4]]) {
    const s = room(open(), { weapon: 'blades', level });
    const close = dummy(s, 9, 7.5);
    const far = dummy(s, 12.5, 7.5);
    const events = hold(s, 1);
    assert.equal(s.blades.length, count);
    assert.ok(Math.abs(Math.hypot(s.blades[0].x - s.hero.x, s.blades[0].y - s.hero.y) - WEAPONS.blades.levels[level - 1].orbit) < 1e-9);
    assert.ok(close.hp < 500 && far.hp === 500);
    assert.ok(of(events, 'hit').length >= 2);
    const b = s.blades[0];
    s.shots.push({ id: 999, hostile: true, kind: 'seed', x: b.x, y: b.y, vx: 0, vy: 0, r: 0.3, damage: 1, life: 9, by: 'spitter', homing: 0 });
    assert.equal(of(hold(s, TICK), 'fizzle').length, 1);
    assert.equal(s.shots.length, 0);
  }
});

test('a gourd arcs to its target and bursts, splitting at level 3', () => {
  for (const [level, bursts] of [[1, 1], [3, 4]]) {
    const s = room(open(), { weapon: 'gourd', level });
    const a = dummy(s, 11.5, 7.5);
    const b = dummy(s, 11.5, 8.6);
    s.cool = 0;
    hold(s, TICK);
    assert.equal(s.gourds.length, 1);
    assert.ok(s.gourds[0].progress < 0.1 && s.gourds[0].tx === 11.5);
    const events = hold(s, 1);
    assert.equal(of(events, 'explode').length, bursts);
    assert.ok(a.hp < 500 && b.hp < 500);
  }
});

// ---------------------------------------------------------------- charms

// Opening a chest is the quickest way to a charm offer.
// A menu of three charms, as a Choice island gives when its last foe falls.
function chest(charms, maxHp = 4, seed = 1) {
  const s = room(['     ', ' @GG ', '     '], { charms, seed, reward: 'pick', waves: [['mite']] });
  s.hero.maxHp = s.hero.hp = maxHp;
  s.waveList = [];
  s.clearWait = TICK;
  hold(s, TICK);
  assert.equal(s.status, 'reward');
  return s;
}

test('charm offers respect stack limits, Wings and the Glass Feather rule', () => {
  const seen = (charms, maxHp) => {
    const ids = new Set();
    for (let seed = 0; seed < 150; seed++) {
      const offer = chest(charms, maxHp, seed).offer;
      assert.equal(new Set(offer.choices.map((c) => c.id)).size, 3);
      for (const c of offer.choices) ids.add(c.id);
    }
    return ids;
  };
  const fresh = seen({});
  assert.ok(fresh.has('wings') && fresh.has('glass'));
  assert.ok(!fresh.has('divebomb') && !fresh.has('skyborn'));
  const winged = seen({ wings: 3, heavy: 3, aegis: 1 }, 2);
  assert.ok(winged.has('divebomb') && winged.has('skyborn'));
  for (const id of ['wings', 'heavy', 'aegis', 'glass']) assert.ok(!winged.has(id), id);
});

test('a choice applies the charm and resumes play', () => {
  const s = chest({});
  assert.deepEqual(hold(s, 0.2, RIGHT), [], 'the world waits');
  assert.deepEqual(choose(s, 7), []);
  assert.deepEqual(choose(s, -1), []);
  const id = s.offer.choices[0].id;
  const events = choose(s, 0);
  assert.equal(of(events, 'pick')[0].id, id);
  assert.equal(s.hero.charms[id], 1);
  assert.equal(s.status, 'cleared');
});

test('a chest holds one find: a charm as luck has it, or now and then a weapon to take or leave', () => {
  const open = (value, seed) => {
    const s = room(['     ', ' @C. ', '     '], { seed });
    s.pickups[0].value = value;
    hold(s, 0.3, RIGHT);
    assert.equal(s.status, 'reward');
    assert.ok(s.offer.found && s.offer.choices.length === 1);
    return s;
  };
  const tally = (value) => {
    const seen = { common: 0, rare: 0, legendary: 0, weapon: 0 };
    for (let seed = 0; seed < 600; seed++) {
      const { offer } = open(value, seed);
      const [c] = offer.choices;
      assert.equal(offer.canSkip, c.kind === 'weapon');
      if (c.kind === 'charm') assert.equal(c.rarity, CHARMS[c.id].rarity);
      seen[c.kind === 'weapon' ? 'weapon' : c.rarity]++;
    }
    return seen;
  };
  const plain = tally(1);
  const lucky = tally(2);
  assert.ok(plain.weapon > 60 && plain.weapon < 180, 'about one chest in five');
  assert.ok(plain.common > plain.rare * 2 && plain.rare > plain.legendary * 3 && plain.legendary > 0, JSON.stringify(plain));
  assert.ok(lucky.legendary > plain.legendary * 2 && lucky.rare > plain.rare, JSON.stringify(lucky));
  let s = open(1, 0);
  for (let seed = 1; s.offer.choices[0].kind !== 'weapon'; seed++) s = open(1, seed);
  const mine = { ...s.hero.weapon };
  choose(s, -1);
  assert.deepEqual([s.hero.weapon, s.status], [mine, 'play']);
});

test('the phoenix feather saves the hero once, tempest strikes by itself, sunforged hits harder', () => {
  const s = room(open(), { charms: { phoenix: 1 } });
  s.hero.hp = 1;
  const foe = dummy(s, 9.5, 7.5);
  const mite = addEnemy(s, 'mite', 8.3, 7.5, { cool: 0 });
  const events = hold(s, 2);
  assert.deepEqual(of(events, 'revive'), [{ type: 'revive', hp: 3 }]);
  assert.equal(s.status, 'play');
  assert.ok(foe.hp < 500);
  assert.ok(mite.dead, 'the blast clears a space');
  s.hero.hp = 1;
  s.hero.invuln = 0;
  addEnemy(s, 'mite', 8.3, 7.5, { cool: 0, hp: 1e6 });
  hold(s, 6);
  assert.equal(s.status, 'dead', 'only once');

  const hits = (charms) => {
    const t = room(open(), { weapon: 'lance', charms });
    dummy(t, 9.5, 7.5);
    return of(hold(t, 4), 'hit');
  };
  assert.ok(hits({ tempest: 1 }).some((e) => e.source === 'tempest'));
  assert.ok(hits({}).every((e) => e.source !== 'tempest'));
  const strong = room(open(), { charms: { sunforged: 1 } });
  const weak = room(open(), {});
  for (const t of [strong, weak]) dummy(t, 9.5, 7.5);
  const sum = (t) => of(hold(t, 3), 'hit').reduce((n, e) => n + e.amount, 0);
  assert.ok(sum(strong) > sum(weak) * 1.7);
});

test('heart charms change maximum hearts', () => {
  const take = (id) => {
    for (let seed = 0; ; seed++) {
      const s = chest({}, 4, seed);
      const i = s.offer.choices.findIndex((c) => c.id === id);
      if (i < 0) continue;
      choose(s, i);
      return s.hero;
    }
  };
  assert.deepEqual([take('stoutheart').maxHp, take('glass').maxHp, take('glass').hp], [5, 3, 3]);
  assert.equal(take('secondwind').dashMax, 2);
});

test('damage charms stack, and aegis soaks one hit', () => {
  const hit = (charms) => {
    const s = room(open(), { charms });
    dummy(s, 10.5, 7.5);
    s.cool = 0;
    return of(hold(s, 0.4), 'hit')[0].amount;
  };
  assert.ok(hit({ heavy: 3 }) > hit({}));
  assert.ok(hit({ glass: 1, heavy: 3 }) > hit({ heavy: 3 }));
  const s = room(open(), { charms: { aegis: 1, static: 1 } });
  const d = dummy(s, 9, 7.5);
  const poke = () => s.shots.push({ id: 999, hostile: true, kind: 'seed', x: s.hero.x, y: s.hero.y, vx: 0, vy: 0, r: 0.3, damage: 1, life: 9, by: 'spitter', homing: 0 });
  poke();
  assert.equal(of(hold(s, TICK), 'heroBlock').length, 1);
  assert.equal(s.hero.hp, 4);
  hold(s, 1.1);
  poke();
  const events = hold(s, TICK);
  assert.equal(s.hero.hp, 3);
  assert.ok(of(events, 'explode').some((e) => e.kind === 'static'));
  assert.ok(d.hp < 500);
});

test('kindle burns, frost slows, echo repeats, dive bomb booms', () => {
  const s = room(open(), { charms: { kindle: 1, frostbite: 1, echo: 2 } });
  const d = dummy(s, 10.5, 7.5);
  const events = hold(s, 5);
  assert.ok(d.burning > 0 && d.slowed > 0);
  assert.ok(of(events, 'hit').some((e) => e.source === 'burn'));
  assert.ok(of(events, 'shoot').some((e) => e.echo));
  const bomb = room(GAP, { charms: { wings: 1, divebomb: 1 } });
  const e = dummy(bomb, 8.5, 2.5);
  const flight = hold(bomb, 1.15, RIGHT);
  assert.equal(of(flight, 'liftoff').length, 1);
  assert.ok(of(hold(bomb, 1), 'explode').some((x) => x.kind === 'divebomb'));
  assert.ok(e.hp < 500);
});

test('slipstream and gale step hurt what the hero passes', () => {
  const s = room(open(), { weapon: 'lance', charms: { slipstream: 1, galestep: 1 } });
  const d = dummy(s, 9, 7.5);
  const events = hold(s, 0.5, { ...RIGHT, dash: true });
  assert.ok(of(events, 'hit').some((e) => e.source === 'gale'));
  assert.ok(of(events, 'hit').some((e) => e.source === 'trail'));
  assert.ok(d.x > 9, 'knocked back');
});

// ---------------------------------------------------------------- creatures

test('every bite is telegraphed, misses fliers and can be walked out of', () => {
  const s = room(open(), { weapon: 'lance' });
  addEnemy(s, 'mite', 8.2, 7.5, { cool: 0 });
  const first = hold(s, TICK);
  assert.equal(of(first, 'telegraph')[0].attack, 'bite');
  assert.equal(s.hero.hp, 4);
  hold(s, 0.45);
  assert.equal(s.hero.hp, 3);
  const away = room(open(), { weapon: 'lance' });
  addEnemy(away, 'mite', 8.2, 7.5, { cool: 0 });
  hold(away, 0.6, LEFT);
  assert.equal(away.hero.hp, 4);
});

test('shellbacks shrug off blows from the front, splitters split', () => {
  const damage = (fx) => {
    const s = room(open());
    dummy(s, 10.5, 7.5, 'shellback', { facing: { x: fx, y: 0 } });
    s.cool = 0;
    return of(hold(s, 0.4), 'hit')[0].amount;
  };
  assert.ok(damage(1) > damage(-1));
  const s = room(open());
  dummy(s, 10.5, 7.5, 'splitter', { hp: 1 });
  const events = hold(s, 1);
  assert.equal(of(events, 'spawn').filter((e) => e.kind === 'splitling').length, 2);
});

test('grounded foes find their way round the sky', () => {
  const s = room(['         ', ' @     . ', ' .     . ', ' ....... ', '         '], { weapon: 'lance' });
  const mite = addEnemy(s, 'mite', 7.5, 1.5);
  hold(s, 6);
  assert.ok(Math.hypot(mite.x - s.hero.x, mite.y - s.hero.y) < 1.5);
});

test('big foes still fit down a one-tile path', () => {
  const s = room(['          ', ' .....    ', ' .@...    ', '     .    ', '     .... ', '          '], { weapon: 'lance' });
  const big = addEnemy(s, 'ram', 8.5, 4.5, { elite: true, cool: 1e9 });
  assert.ok(big.r > 0.5);
  hold(s, 6);
  assert.ok(Math.hypot(big.x - s.hero.x, big.y - s.hero.y) < 3);
});

test('lobbed blasts miss a flying hero', () => {
  for (const [flying, hp] of [[false, 3], [true, 4]]) {
    const s = room(open(), { weapon: 'lance', charms: { wings: 3 } });
    if (flying) Object.assign(s.hero, { flying: true });
    s.telegraphs.push({ id: 900, shape: 'circle', attack: 'blast', owner: 0, x: 7.5, y: 7.5, r: 2, dur: 0.1, progress: 0, damage: 1, by: 'lobber' });
    hold(s, 0.2, flying ? RIGHT : {});
    assert.equal(s.hero.hp, hp);
  }
});

// ---------------------------------------------------------------- waves, gates, bosses

const SPAWNS = [' ', ' .S.......S. ', ' ........... ', ' .G.......G. ', ' ........... ', ' .....@..... ', ' ........... ', ' .S.......S. ', ' '].map((r) => r.padEnd(13));

function killAll(s) {
  for (const e of s.enemies) e.hp = 0.01;
  s.hero.invuln = 1;
  for (const e of s.enemies) {
    s.gourds.push({ id: 5000 + e.id, x: e.x, y: e.y, sx: e.x, sy: e.y, tx: e.x, ty: e.y, progress: 0.999, dur: 1, radius: 0.5, damage: 99, split: 0, small: false });
  }
  return hold(s, TICK);
}

// Play an island out by felling whatever arrives.
function finish(s) {
  const events = [];
  for (let i = 0; i < 4000 && s.status === 'play'; i++) {
    s.hero.invuln = 1;
    events.push(...(s.enemies.length ? killAll(s) : hold(s, TICK)));
  }
  return events;
}

test('foes wait asleep in camps up the island and wake when the hero comes near or hurts one', () => {
  const island = generateIsland({ seed: 3, depth: 0 });
  const waves = [['mite', 'mite', 'spitter'], ['ram', 'elite:lobber']];
  const fresh = () => {
    const s = createRun({ seed: 5, weapon: 'sling' });
    loadIsland(s, island, { waves });
    return s;
  };
  const s = fresh();
  assert.equal(s.enemies.length, 5);
  assert.deepEqual([s.progress.left, s.progress.wave, s.progress.waves], [5, 2, 2]);
  assert.ok(s.enemies.every((e) => e.asleep && Math.hypot(e.x - s.hero.x, e.y - s.hero.y) > 8));
  const [near, far] = [0, 1].map((camp) => s.enemies.filter((e) => e.camp === camp));
  assert.deepEqual([near.length, far.length], [3, 2]);
  assert.ok(far[1].elite && far[1].twist);
  const mean = (list) => list.reduce((n, e) => n + e.y, 0) / list.length;
  assert.ok(mean(far) < mean(near) - 5 && mean(near) < s.hero.y - 5, 'each camp is further up than the last');
  const still = s.enemies.map((e) => [e.x, e.y]);
  const waiting = hold(s, 8);
  assert.deepEqual(s.enemies.map((e) => [e.x, e.y]), still, 'standing at the start brings nobody');
  assert.equal(waiting.filter((e) => ['wake', 'waveStart', 'spawnWarn', 'telegraph'].includes(e.type)).length, 0);
  assert.equal(s.status, 'play');

  s.hero.x = near[0].x + 3;
  s.hero.y = near[0].y;
  assert.deepEqual(of(hold(s, TICK), 'wake').map((e) => e.count), [3]);
  assert.ok(near.every((e) => !e.asleep) && far.every((e) => e.asleep));
  hold(s, 0.5);
  assert.notDeepEqual([near[0].x, near[0].y], still[0]);

  const hurt = fresh();
  hurt.gourds.push({ id: 9000, x: 0, y: 0, sx: 0, sy: 0, tx: hurt.enemies[4].x, ty: hurt.enemies[4].y, progress: 0.999, dur: 1, radius: 0.5, damage: 1, split: 0, small: false });
  assert.deepEqual(of(hold(hurt, TICK), 'wake').map((e) => e.count), [2]);
  assert.ok(hurt.enemies.slice(0, 3).every((e) => e.asleep));
});

test('an elite drops a lucky chest', () => {
  const s = room(open(), {});
  const big = addEnemy(s, 'ram', 3.5, 3.5, { elite: true, mode: 'recover', t: 1e9 });
  big.hp = 0.01;
  killAll(s);
  assert.deepEqual(s.pickups.filter((p) => p.kind === 'chest').map((p) => p.value), [2]);
});

test('waves arrive with a warning, then the island clears and gates open', () => {
  const s = room(SPAWNS, { weapon: 'lance', waves: [['mite', 'mite'], ['spitter']] });
  assert.equal(s.progress.left, 3);
  const start = hold(s, 1);
  assert.equal(of(start, 'waveStart')[0].wave, 1);
  assert.equal(of(start, 'spawnWarn').length, 2);
  assert.equal(s.enemies.length, 0);
  assert.ok(s.spawns[0].progress > 0);
  assert.equal(of(hold(s, 0.8), 'spawn').length, 2);
  const events = finish(s);
  assert.equal(of(events, 'waveStart')[0].wave, 2);
  assert.equal(of(events, 'cleared').length, 1);
  assert.equal(of(events, 'gateOpen').length, 2);
  assert.equal(s.status, 'reward');
  assert.equal(s.offer.type, 'charm');
  assert.ok(s.offer.found && s.offer.choices.length === 1, 'a charm island gives a find, not a pick');
  assert.equal(s.progress.left, 0);
  assert.equal(s.stats.kills, 3);
  choose(s, 0);
  assert.equal(s.status, 'cleared');
});

test('walking into a gate leads to an island with that reward', () => {
  const s = room(SPAWNS, { waves: [['mite']], reward: 'feast' });
  s.hero.hp = 1;
  finish(s);
  assert.equal(s.status, 'cleared');
  assert.equal(s.hero.hp, 3);
  assert.equal(s.stats.motes >= 15, true);
  const gate = s.gates[0];
  hold(s, 0.8);
  s.hero.x = gate.x;
  s.hero.y = gate.y;
  const events = hold(s, TICK);
  assert.deepEqual(of(events, 'gate').map((e) => e.reward), [gate.reward]);
  assert.equal(of(events, 'island')[0].reward, gate.reward);
  assert.equal(s.progress.island, 1);
  assert.equal(s.progress.reward, gate.reward);
});

test('hone sharpens the weapon, and is not offered once it is as sharp as it gets', () => {
  const s = room(SPAWNS, { waves: [['mite']], reward: 'hone', level: 2 });
  finish(s);
  assert.equal(s.offer.type, 'hone');
  assert.deepEqual(s.offer.choices.map((c) => [c.kind, c.level]), [['upgrade', 3]]);
  assert.deepEqual(choose(s, -1), [], 'not a choice');
  choose(s, 0);
  assert.deepEqual(s.hero.weapon, { id: 'sling', level: 3 });
  assert.equal(s.status, 'cleared');
  for (let seed = 0; seed < 60; seed++) {
    const sharp = room(SPAWNS, { waves: [['mite']], reward: 'feast', level: 3, seed });
    finish(sharp);
    assert.ok(sharp.gates.every((g) => g.reward !== 'hone'));
  }
});

// An island of a chosen kind, reached the way a player would: through a gate.
function through(reward, island = 0, sky = 0) {
  const s = room(SPAWNS, { waves: [['mite']], reward: 'feast' });
  s.progress.sky = sky;
  s.progress.island = island;
  finish(s);
  hold(s, 0.8);
  s.gates[0].reward = reward;
  s.hero.x = s.gates[0].x;
  s.hero.y = s.gates[0].y;
  hold(s, TICK);
  return s;
}

test('a peddler sells for motes and leaving is free', () => {
  const s = through('peddler');
  assert.equal(s.status, 'cleared');
  assert.equal(s.gates.length, 2);
  assert.deepEqual(s.stalls.map((t) => t.item), ['heart', 'charm', 'charm', 'hone']);
  const visit = (i) => {
    s.hero.x = s.stalls[i].x + 3;
    hold(s, TICK);
    s.hero.x = s.stalls[i].x;
    s.hero.y = s.stalls[i].y;
    hold(s, TICK);
    assert.equal(s.status, 'shop');
  };
  s.hero.motes = 0;
  visit(1);
  assert.deepEqual(choose(s, 0), [], 'too poor');
  choose(s, -1);
  assert.equal(s.status, 'cleared');
  hold(s, TICK);
  assert.equal(s.status, 'cleared', 'does not reopen until the hero steps off');
  s.hero.motes = 200;
  visit(1);
  const price = s.stalls[1].price;
  assert.equal(price, { common: 30, rare: 45, legendary: 70 }[s.stalls[1].rarity]);
  assert.equal(s.offer.choices[0].rarity, s.stalls[1].rarity);
  choose(s, 0);
  assert.equal(s.hero.motes, 200 - price);
  assert.equal(s.hero.charms[s.stalls[1].id], 1);
  assert.equal(s.stalls[1].sold, true);
  visit(3);
  choose(s, 0);
  assert.equal(s.hero.motes, 160 - price);
  assert.equal(s.hero.weapon.level, 2);
  assert.equal(s.status, 'cleared');
  s.hero.weapon.level = 3;
  assert.deepEqual(through('peddler').stalls.map((t) => t.item), ['heart', 'charm', 'charm', 'hone']);
});

test('the fourth island has one gate, to the boss, and elites bring a twist', () => {
  const s = room(SPAWNS, { waves: [['mite']], reward: 'feast' });
  s.progress.island = ISLANDS_PER_SKY - 1;
  finish(s);
  assert.deepEqual(s.gates.map((g) => g.reward), ['boss']);
  const elite = through('elite');
  hold(elite, 2);
  for (let i = 0; i < 40 && !elite.enemies.some((e) => e.elite); i++) {
    for (let k = 0; k < 4000 && elite.status === 'play' && !elite.enemies.some((e) => e.elite); k++) {
      elite.hero.invuln = 1;
      if (elite.enemies.length) killAll(elite); else hold(elite, TICK);
    }
  }
  const big = elite.enemies.find((e) => e.elite);
  assert.ok(big.twist && big.maxHp > 20);
});

test('a felled boss ends the sky; the third one wins', () => {
  for (const [sky, boss] of [[0, 'roc'], [1, 'thunderhead'], [2, 'crown']]) {
    const s = through('boss', ISLANDS_PER_SKY - 1, sky);
    assert.equal(s.progress.island, ISLANDS_PER_SKY);
    const events = hold(s, 2.5);
    assert.equal(of(events, 'spawn')[0].kind, boss);
    const foe = s.enemies[0];
    assert.ok(foe.boss);
    foe.hp = foe.maxHp = 1e6;
    const seen = [];
    for (let i = 0; i < 1500; i++) {
      s.hero.invuln = 1;
      seen.push(...hold(s, TICK));
    }
    assert.ok(new Set(of(seen, 'telegraph').map((e) => e.attack)).size >= (2), `${boss} mixes its attacks`);
    foe.hp = foe.maxHp / 2 + 0.01;
    const hurt = [];
    s.gourds.push({ id: 7000, x: foe.x, y: foe.y, sx: foe.x, sy: foe.y, tx: foe.x, ty: foe.y, progress: 0.999, dur: 1, radius: 0.5, damage: 5, split: 0, small: false });
    hurt.push(...hold(s, TICK));
    assert.equal(of(hurt, 'bossPhase')[0].phase, 2);
    finish(s);
    if (sky < 2) {
      assert.equal(s.offer.type, 'charm');
      choose(s, 0);
      assert.equal(s.gates.length, 2);
      hold(s, 0.8);
      s.hero.x = s.gates[0].x;
      s.hero.y = s.gates[0].y;
      hold(s, TICK);
      assert.deepEqual([s.progress.sky, s.progress.island], [sky + 1, 0]);
    } else {
      assert.equal(s.status, 'won');
      assert.ok(s.score > 2000);
      assert.deepEqual(hold(s, 1), []);
    }
  }
});

test('running out of hearts ends the run', () => {
  const s = room(open(), { weapon: 'lance' });
  s.hero.hp = 1;
  s.telegraphs.push({ id: 900, shape: 'circle', attack: 'strike', owner: 0, x: 7.5, y: 7.5, r: 2, dur: 0.1, progress: 0, damage: 2, by: 'thunderhead' });
  const events = hold(s, 0.2);
  assert.equal(s.status, 'dead');
  assert.equal(of(events, 'dead')[0].by, 'thunderhead');
  assert.deepEqual(hold(s, 1), []);
});

test('a run opens with three weapons to choose from', () => {
  const s = createRun({ seed: 'today', mode: 'daily' });
  assert.equal(s.status, 'weapon');
  assert.equal(new Set(s.offer.choices.map((c) => c.id)).size, 3);
  const id = s.offer.choices[2].id;
  const events = choose(s, 2);
  assert.deepEqual(events.map((e) => e.type), ['pick', 'island']);
  assert.deepEqual([s.status, s.hero.weapon.id, s.progress.reward], ['play', id, 'charm']);
});

test('every charm has its words', () => {
  for (const [id, c] of Object.entries(CHARMS)) assert.equal(c.levels?.length ?? c.max, c.max, id);
});
// ---------------------------------------------------------------- a simple kiting bot

// How far from the nearest foe each weapon likes to fight.
const RANGE = { sling: 4.5, gullwing: 4.2, storm: 3.3, blades: 1.5, gourd: 4.8, lance: 3 };
const HEADINGS = [[0, 0], ...Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)])];

const tileOf = (map, x, y) => map.tiles[Math.floor(y) * map.w + Math.floor(x)];

function inShape(t, x, y) {
  if (t.shape === 'circle') return Math.hypot(x - t.x, y - t.y) < t.r + 0.45;
  if (t.shape !== 'line') return false;
  const dx = t.x2 - t.x;
  const dy = t.y2 - t.y;
  const along = Math.max(0, Math.min(1, ((x - t.x) * dx + (y - t.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - t.x - dx * along, y - t.y - dy * along) < t.width / 2 + 0.45;
}

// The next tile to walk to on the shortest dry, thorn-free way from the hero to a goal.
function waypoint(s, goal) {
  const { map, hero } = s;
  const start = Math.floor(goal.y) * map.w + Math.floor(goal.x);
  const end = Math.floor(hero.y) * map.w + Math.floor(hero.x);
  const seen = new Set([start]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    for (const j of [i - 1, i + 1, i - map.w, i + map.w]) {
      if (j === end) return { x: (i % map.w) + 0.5, y: Math.floor(i / map.w) + 0.5 };
      if (!seen.has(j) && ['ground', 'vent'].includes(map.tiles[j])) {
        seen.add(j);
        queue.push(j);
      }
    }
  }
  return goal;
}

function walkable(s, x, y) {
  const r = 0.3;
  for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
    const t = tileOf(s.map, x + dx, y + dy);
    if (t === 'rock' || t === undefined || (!s.hero.flying && (t === 'void' || t === 'thorn'))) return false;
  }
  return true;
}

function steer(s) {
  const h = s.hero;
  if (s.status === 'cleared') {
    const gate = s.gates[0];
    if (!gate) return { mx: 0, my: 0 };
    // A gate that opened under the bot wants a step off first.
    if (!gate.armed && Math.hypot(gate.x - h.x, gate.y - h.y) < 1.2) return { mx: 0, my: 1 };
    const to = Math.hypot(gate.x - h.x, gate.y - h.y) < 0.9 ? gate : waypoint(s, gate);
    const d = Math.hypot(to.x - h.x, to.y - h.y) || 1;
    return { mx: (to.x - h.x) / d, my: (to.y - h.y) / d };
  }
  const id = h.weapon.id;
  let target = null;
  let near = Infinity;
  for (const e of s.enemies) {
    const d = Math.hypot(e.x - h.x, e.y - h.y) - e.r;
    if (d < near) [target, near] = [e, d];
  }
  let goal = target;
  let want = RANGE[id];
  if (!target) {
    // Between waves, drift back to the middle of things.
    goal = s.map.spawns[0] ?? h;
    want = 5;
  }
  const clear = walkTo(s, goal);
  if (!clear) {
    goal = waypoint(s, goal);
    want = 0;
    // With nothing close, simply walk the path.
    if (near > 3 && !s.telegraphs.length && !s.shots.some((b) => b.hostile)) {
      const d = Math.hypot(goal.x - h.x, goal.y - h.y) || 1;
      return { mx: (goal.x - h.x) / d, my: (goal.y - h.y) / d };
    }
  }
  let best = null;
  let bestScore = -Infinity;
  for (const [dx, dy] of HEADINGS) {
    const x = h.x + dx * 0.9;
    const y = h.y + dy * 0.9;
    let score = 0;
    if ((dx || dy) && !(walkable(s, h.x + dx * 0.45, h.y + dy * 0.45) && walkable(s, x, y))) score -= 500;
    const reach = Math.hypot(goal.x - x, goal.y - y) - (clear ? goal.r ?? 0 : 0);
    score -= Math.abs(reach - want) * 3;
    for (const e of s.enemies) {
      const d = Math.hypot(e.x - x, e.y - y) - e.r;
      const keep = id === 'blades' ? 1 : 2.4;
      if (d < keep) score -= (keep - d) ** 2 * 6;
    }
    for (const t of s.telegraphs) if (inShape(t, x, y)) score -= 30 * (0.3 + t.progress);
    for (const b of s.shots) {
      if (!b.hostile) continue;
      for (const at of [0.1, 0.25, 0.45]) if (Math.hypot(b.x + b.vx * at - x, b.y + b.vy * at - y) < 0.8) score -= 9;
    }
    // The lance only fires where the bot is heading, so it leans toward the foe when there is room.
    if (id === 'lance' && target) {
      const tx = target.x - h.x;
      const ty = target.y - h.y;
      const along = (dx * tx + dy * ty) / (Math.hypot(tx, ty) || 1);
      score += (near > 1.6 ? 25 * along ** 8 * (along > 0) : 0) + (dx || dy ? 2 : -6);
    }
    // Keep away from edges, where it is easy to be cornered.
    for (const [ex, ey] of [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) if (!walkable(s, x + ex, y + ey)) score -= 1;
    if (score > bestScore) [best, bestScore] = [[dx, dy], score];
  }
  return { mx: best[0], my: best[1] };
}

function walkTo(s, to) {
  const h = s.hero;
  const d = Math.hypot(to.x - h.x, to.y - h.y);
  for (let at = 0.4; at < d - 0.6; at += 0.4) {
    if (!walkable(s, h.x + ((to.x - h.x) * at) / d, h.y + ((to.y - h.y) * at) / d)) return false;
  }
  return true;
}

function wantsDash(s) {
  const h = s.hero;
  if (!h.dashCharges || h.invuln > 0 || s.status !== 'play') return false;
  return s.telegraphs.some((t) => t.progress > 0.8 && inShape(t, h.x, h.y))
    || s.shots.some((b) => b.hostile && Math.hypot(b.x + b.vx * 0.1 - h.x, b.y + b.vy * 0.1 - h.y) < 0.7);
}

// Plays one run to its end. Returns the finished state; throws if an island drags on.
function play(seed, weapon, limit = 240) {
  const s = createRun({ seed, weapon });
  let island = -1;
  let since = 0;
  let move = { mx: 0, my: 0 };
  while (s.status !== 'dead' && s.status !== 'won') {
    if (s.status === 'reward') choose(s, 0);
    else if (s.status === 'shop') choose(s, s.offer.choices[0].affordable ? 0 : -1);
    else {
      const now = s.progress.sky * 5 + s.progress.island;
      if (now !== island) [island, since] = [now, s.tick];
      assert.ok(s.tick - since < limit / TICK, `stalled: seed ${seed} ${weapon} island ${now} ${s.status} at ${s.hero.x},${s.hero.y}, left ${s.progress.left}: ${s.enemies.map((e) => `${e.kind} ${e.x.toFixed(1)},${e.y.toFixed(1)}`)}`);
      // Steering every few ticks is plenty, and much faster.
      if (s.tick % 4 === 0) move = steer(s);
      step(s, { ...move, dash: wantsDash(s) });
    }
  }
  return s;
}

const SEEDS = 20;

test('the bot plays every weapon to the end of many runs without a stall', (t) => {
  let wins = 0;
  for (const weapon of Object.keys(WEAPONS)) {
    const islands = [];
    for (let seed = 0; seed < SEEDS; seed++) {
      const s = play(seed, weapon);
      islands.push(s.stats.islands);
      if (s.status === 'won') wins++;
      assert.ok(s.status === 'won' || s.hero.hp === 0);
    }
    islands.sort((a, b) => a - b);
    const mean = islands.reduce((a, b) => a + b, 0) / SEEDS;
    t.diagnostic(`${weapon.padEnd(9)} islands cleared of 15: median ${islands[SEEDS / 2]}, mean ${mean.toFixed(1)}, best ${islands.at(-1)}  [${islands.join(' ')}]`);
    assert.ok(islands[SEEDS / 2] >= 3, `${weapon} is hopeless`);
  }
  t.diagnostic(`bot wins: ${wins} of ${SEEDS * Object.keys(WEAPONS).length}`);
  assert.ok(wins <= SEEDS, 'the run is too easy');
});

test('the same seed and the same inputs give the same run', () => {
  for (const weapon of ['gourd', 'storm']) {
    const a = play(12, weapon);
    assert.deepEqual(play(12, weapon), a);
    assert.ok(a.tick > 1000);
  }
});
