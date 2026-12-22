import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, legalActions, makeRng } from './engine.js';
import { descentFloor, FLOORS, nextFloor, runScore, startRun } from './gen.js';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const SOLID = ['chest', 'shrine'];

// Independent reachability check: walk from the start, unlocking doors once a key is in reach.
function reachable(level) {
  const { w, tiles, items, start } = level;
  const at = (x, y) => y * w + x;
  const solid = new Set(items.filter((i) => SOLID.includes(i.kind)).map((i) => at(i.x, i.y)));
  let unlocked = false;
  for (;;) {
    const seen = new Set([at(start.x, start.y)]);
    const queue = [...seen];
    for (let head = 0; head < queue.length; head++) {
      if (solid.has(queue[head])) continue;
      for (const [dx, dy] of DIRS) {
        const j = at((queue[head] % w) + dx, Math.floor(queue[head] / w) + dy);
        const open = ['floor', 'door', 'spikes', 'stairs'].includes(tiles[j]) || (unlocked && tiles[j] === 'locked');
        if (open && !seen.has(j)) {
          seen.add(j);
          queue.push(j);
        }
      }
    }
    if (unlocked || !items.some((i) => i.kind === 'key' && seen.has(at(i.x, i.y)))) return seen;
    unlocked = true;
  }
}

// Gems behind a cracked wall are an optional secret; everything else must be walkable.
function checkFloor(level, depth) {
  const { w, h, tiles, start } = level;
  const label = level.seed;
  for (let x = 0; x < w; x++) assert.ok(tiles[x] === 'wall' && tiles[(h - 1) * w + x] === 'wall' || tiles[x] === 'torch', label);
  for (let y = 0; y < h; y++) assert.ok(['wall', 'torch'].includes(tiles[y * w]) && ['wall', 'torch'].includes(tiles[y * w + w - 1]), label);
  const seen = reachable(level);
  const index = (t) => t.y * w + t.x;
  for (const item of level.items) {
    if (item.kind !== 'gem') assert.ok(seen.has(index(item)), `${label}: ${item.kind} reachable`);
  }
  assert.equal(level.items.filter((i) => i.kind === 'shrine').length, 1, label);
  assert.ok(level.items.some((i) => i.kind === 'chest'), label);
  assert.ok(level.items.filter((i) => i.kind === 'gem' && seen.has(index(i))).length >= 8, label);
  if (tiles.includes('locked')) assert.ok(level.items.some((i) => i.kind === 'key'), label);
  const places = [...level.items, ...level.mobs].map(index);
  assert.equal(new Set(places).size, places.length, `${label}: nothing stacked`);
  for (const mob of level.mobs) {
    assert.ok(Math.max(Math.abs(mob.x - start.x), Math.abs(mob.y - start.y)) > 4, `${label}: ${mob.kind} too close`);
    assert.equal(tiles[index(mob)], 'floor', label);
  }
  if (depth === FLOORS) {
    assert.equal(level.mobs.filter((m) => m.kind === 'king').length, 1);
    assert.ok(!tiles.includes('stairs'));
  } else {
    assert.equal(tiles.filter((t) => t === 'stairs').length, 1, label);
    const exit = tiles.indexOf('stairs');
    assert.ok(seen.has(exit), `${label}: stairs reachable`);
    assert.ok(Math.abs((exit % w) - start.x) + Math.abs(Math.floor(exit / w) - start.y) >= 6, `${label}: stairs far`);
  }
}

// 150 seeds over two depths gives each generator at least 300 floors.
for (const [name, depths, seeds] of [['crypt', [1, 2, 5], 100], ['cavern', [3, 4, 6], 100], ['arena', [FLOORS], 300]]) {
  test(`${name} floors keep their guarantees`, () => {
    for (let n = 0; n < seeds; n++) for (const depth of depths) checkFloor(descentFloor(`seed${n}`, depth), depth);
  });
}

test('floors are deterministic and differ by seed', () => {
  for (let depth = 1; depth <= FLOORS; depth++) {
    assert.deepEqual(descentFloor('abc', depth), descentFloor('abc', depth));
    assert.notDeepEqual(descentFloor('abc', depth), descentFloor('abd', depth));
  }
});

test('nextFloor carries the hero and totals the run', () => {
  const state = startRun('carry');
  Object.assign(state.hero, { hp: 3, maxHp: 6, atk: 2, boons: ['bombbag', 'aegis', 'bright'], shield: false, keys: 1 });
  state.hero.inv.knife = 2;
  Object.assign(state, { status: 'floorDone', gems: 4, kills: 2, turns: 50 });
  assert.equal(runScore(state), 40 + 10 + 100);
  const next = nextFloor(state);
  assert.deepEqual(next.run, { seed: 'carry', depth: 2, gems: 4, kills: 2, turns: 50 });
  assert.equal(next.hero.hp, 3);
  assert.equal(next.hero.maxHp, 6);
  assert.equal(next.hero.atk, 2);
  assert.equal(next.hero.keys, 0);
  assert.equal(next.hero.inv.knife, 2);
  assert.equal(next.hero.inv.bomb, 1);
  assert.equal(next.hero.shield, true);
  assert.equal(next.hero.light, 7);
  assert.equal(runScore(next), 150);
});

test('random play never breaks the rules', () => {
  const rng = makeRng('fuzz');
  let turns = 0;
  for (let n = 0; n < 60; n++) {
    let state = startRun(`fuzz${n}`);
    // Jump around the run so every mob and boon gets exercised, with plenty of items and health.
    for (let depth = 1; depth < 1 + (n % FLOORS); depth++) {
      state.status = 'floorDone';
      state = nextFloor(state);
    }
    state.hero.hp = state.hero.maxHp = 40;
    Object.assign(state.hero.inv, { potion: 3, bomb: 8, knife: 8, blink: 8, frost: 3 });
    state.hero.boons = ['lunge', 'cleave', 'thorns', 'magnet', 'quick', 'leech', 'phoenix'].filter(() => rng.next() < 0.5);
    for (const m of state.mobs) m.awake = true;
    // Start next to trouble.
    const mob = state.mobs[0];
    for (const [dx, dy] of DIRS) {
      const [x, y] = [mob.x + dx, mob.y + dy];
      const taken = [...state.items, ...state.mobs].some((e) => e.x === x && e.y === y);
      if (state.tiles[y * state.w + x] === 'floor' && !taken) {
        Object.assign(state.hero, { x, y });
        break;
      }
    }
    for (let i = 0; i < 200 && (state.status === 'play' || state.status === 'choosing'); i++) {
      const actions = legalActions(state);
      const ids = new Set([0, ...state.mobs.map((m) => m.id), ...state.items.map((x) => x.id)]);
      const events = act(state, rng.pick(actions));
      turns++;
      checkInvariants(state, ids, events);
    }
  }
  assert.ok(turns > 5000, `${turns} turns`);
});

function checkInvariants(state, ids, events) {
  const { hero, mobs, items, w } = state;
  const spots = [hero, ...mobs].map((e) => e.y * w + e.x);
  assert.equal(new Set(spots).size, spots.length, 'one body per tile');
  assert.ok(hero.hp >= 0 && hero.hp <= hero.maxHp);
  assert.equal(hero.hp === 0, state.status === 'dead');
  const tile = state.tiles[hero.y * w + hero.x];
  assert.ok(['floor', 'spikes', 'stairs'].includes(tile) || (tile === 'door' && state.open[hero.y * w + hero.x]), tile);
  for (const m of mobs) {
    assert.ok(m.hp > 0 && m.hp <= m.maxHp);
    if (!['wisp', 'bat'].includes(m.kind)) assert.ok(!['wall', 'pit', 'locked'].includes(state.tiles[m.y * w + m.x]), m.kind);
  }
  assert.ok(Object.values(hero.inv).every((n) => n >= 0));
  for (const item of items) assert.ok(!(['chest', 'shrine'].includes(item.kind) && spots.includes(item.y * w + item.x)));
  for (const event of events) {
    if (event.type === 'spawn') ids.add(event.id);
    else if (event.type === 'pickup') assert.ok(ids.has(event.item.id), 'pickup of a live item');
    else if ('id' in event && event.type !== 'boon') assert.ok(ids.has(event.id), `${event.type} of a live id`);
    if (event.type === 'die') ids.delete(event.id);
  }
}

// ---------------------------------------------------------------- balance bot

const BOON_TASTE = ['edge', 'hearty', 'aegis', 'phoenix', 'cleave', 'lunge', 'thorns', 'leech', 'quick', 'bombbag', 'bright', 'magnet'];

// Plays by what a person could see: visible foes, painted threats and remembered tiles.
function botAction(state) {
  const { hero, w } = state;
  if (state.status === 'choosing') {
    return { type: 'boon', id: BOON_TASTE.find((id) => state.choices.includes(id)) };
  }
  const at = (x, y) => y * w + x;
  const threats = new Set(state.threats.map((t) => at(t.x, t.y)));
  const foes = state.mobs.filter((m) => !m.hidden && state.visible[at(m.x, m.y)]);
  const foeAt = (x, y) => foes.find((m) => m.x === x && m.y === y);
  const dist = (m) => Math.abs(m.x - hero.x) + Math.abs(m.y - hero.y);
  const legal = legalActions(state);
  const moves = legal.filter((a) => a.type === 'move');
  const bump = (m) => moves.find((a) => hero.x + a.dx === m.x && hero.y + a.dy === m.y);
  const lit = (m) => m.intent?.type === 'blast';
  const safe = (x, y) => !threats.has(at(x, y)) && !(state.spikesUp && state.tiles[at(x, y)] === 'spikes');
  const steps = moves.filter((a) => {
    const [x, y] = [hero.x + a.dx, hero.y + a.dy];
    const tile = state.tiles[at(x, y)];
    return safe(x, y) && !state.mobs.some((m) => m.x === x && m.y === y) && ['floor', 'spikes', 'door'].includes(tile)
      && !state.items.some((i) => i.x === x && i.y === y && (i.kind === 'chest' || i.kind === 'shrine'));
  });
  const use = (item) => legal.find((a) => a.type === 'use' && a.item === item);
  if (hero.hp <= hero.maxHp - 3 && use('potion')) return use('potion');

  const adjacent = foes.filter((m) => dist(m) === 1 && !lit(m)).sort((a, b) => a.hp - b.hp);
  const finisher = adjacent.find((m) => m.hp <= hero.atk && bump(m));
  if (finisher && (!threats.has(at(hero.x, hero.y)) || finisher.intent)) return bump(finisher);
  if (threats.has(at(hero.x, hero.y)) && steps.length) {
    const crowd = (a) => foes.filter((m) => Math.abs(m.x - hero.x - a.dx) + Math.abs(m.y - hero.y - a.dy) === 1).length;
    return steps.sort((a, b) => crowd(a) - crowd(b))[0];
  }
  if (foes.filter((m) => dist(m) <= 3).length >= 3 && use('frost')) return use('frost');
  for (const [dx, dy] of DIRS) {
    for (let d = 1; d <= 3; d++) {
      const [x, y] = [hero.x + dx * d, hero.y + dy * d];
      const tile = state.tiles[at(x, y)];
      if (['wall', 'torch', 'locked', 'cracked'].includes(tile) || (tile === 'door' && !state.open[at(x, y)])) break;
      const foe = foeAt(x, y);
      if (!foe) continue;
      const item = legal.find((a) => a.item === 'knife' && a.dx === dx && a.dy === dy);
      if (item && d > 1) return item;
      const bomb = legal.find((a) => a.item === 'bomb' && a.dx === dx && a.dy === dy);
      const caught = foes.filter((m) => Math.abs(m.x - x) <= 1 && Math.abs(m.y - y) <= 1);
      if (bomb && d > 1 && (caught.length > 1 || foe.kind === 'king' || foe.hp > 2)) return bomb;
      break;
    }
  }
  if (adjacent.length && bump(adjacent[0])) return bump(adjacent[0]);

  // Head for the nearest worthwhile thing: loot, else the stairs, else the unexplored dark.
  const goals = new Map();
  for (const item of state.items) {
    if (state.seen[at(item.x, item.y)] && !(item.kind === 'heart' && hero.hp >= hero.maxHp)) goals.set(at(item.x, item.y), 0);
  }
  const king = state.mobs.find((m) => m.kind === 'king');
  const stairs = state.tiles.findIndex((t, i) => t === 'stairs' && state.seen[i]);
  const passable = (i) => ['floor', 'spikes', 'door', 'stairs'].includes(state.tiles[i]) || (state.tiles[i] === 'locked' && hero.keys > 0);
  const solid = new Set(state.items.filter((i) => i.kind === 'chest' || i.kind === 'shrine').map((i) => at(i.x, i.y)));
  const search = (wanted) => {
    const first = new Map([[at(hero.x, hero.y), null]]);
    const queue = [...first.keys()];
    for (let head = 0; head < queue.length; head++) {
      for (const [dx, dy] of DIRS) {
        const j = queue[head] + dx + dy * w;
        if (!state.seen[j] || first.has(j) || !passable(j)) continue;
        const step = first.get(queue[head]) ?? { type: 'move', dx, dy };
        first.set(j, step);
        if (wanted(j)) return step;
        if (!solid.has(j) && state.tiles[j] !== 'locked' && state.tiles[j] !== 'stairs') queue.push(j);
      }
    }
    return null;
  };
  const frontier = (i) => !solid.has(i) && state.tiles[i] !== 'locked'
    && DIRS.some(([dx, dy]) => !state.seen[i + dx + dy * w] && i + dx + dy * w >= 0);
  const step = (king && search((i) => i === at(king.x, king.y)))
    || (hero.hp <= 2 && stairs >= 0 && search((i) => i === stairs))
    || search((i) => goals.has(i))
    || (stairs >= 0 && search((i) => i === stairs))
    || search(frontier);
  if (step) {
    const [x, y] = [hero.x + step.dx, hero.y + step.dy];
    if (safe(x, y) && legal.some((a) => a.type === 'move' && a.dx === step.dx && a.dy === step.dy)) return step;
  }
  return { type: 'wait' };
}

function botRun(seed) {
  let state = startRun(seed);
  for (;;) {
    for (let i = 0; i < 500 && (state.status === 'play' || state.status === 'choosing'); i++) {
      // A waiting stalemate is broken by a random step, as a restless player would.
      const action = i % 25 === 24 && state.status === 'play' ? legalActions(state)[i % 5] : botAction(state);
      act(state, action ?? { type: 'wait' });
    }
    if (state.status !== 'floorDone') return { depth: state.run.depth, won: state.status === 'won', status: state.status };
    state = nextFloor(state);
  }
}

test('a simple bot finds the descent hard but winnable', () => {
  const runs = 100;
  const reached = new Array(FLOORS + 1).fill(0);
  let wins = 0;
  for (let n = 0; n < runs; n++) {
    const { depth, won } = botRun(`bot${n}`);
    reached[depth]++;
    if (won) wins++;
  }
  const clearedFirst = runs - reached[1];
  if (process.env.BOT_REPORT) console.log({ wins, diedOrEndedOnFloor: reached.slice(1) });
  assert.ok(clearedFirst >= 90, `cleared floor 1: ${clearedFirst}`);
  assert.ok(wins >= 5 && wins <= 40, `wins: ${wins}`);
});
