// Emberdeep: procedural floors and the run that strings them together. A seed always yields the same run.
import { carryOf, createState, makeRng } from './engine.js';

const FLOOR_PLANS = [
  { layout: 'crypt', biome: 'crypt', size: 21, name: 'Upper Crypt', mobs: { slime: 3, bat: 2, skeleton: 1 } },
  { layout: 'crypt', biome: 'crypt', size: 23, name: 'Bone Halls', mobs: { slime: 3, bat: 2, skeleton: 3, archer: 2, spark: 1 } },
  { layout: 'cavern', biome: 'cavern', size: 23, name: 'Glowing Grotto', mobs: { slime: 3, bat: 3, wisp: 3, skeleton: 3, ram: 2 } },
  { layout: 'cavern', biome: 'cavern', size: 25, name: 'The Sinkholes', mobs: { slime: 3, bat: 3, wisp: 3, skeleton: 2, archer: 3, ram: 2, spark: 2 } },
  { layout: 'crypt', biome: 'ember', size: 27, name: 'Cinder Vaults', mobs: { bat: 3, skeleton: 7, archer: 4, ram: 3, spark: 3, mimic: 1 } },
  { layout: 'cavern', biome: 'ember', size: 29, name: 'Magma Warrens', mobs: { bat: 4, wisp: 4, skeleton: 7, archer: 3, ram: 4, spark: 3, mimic: 2 } },
  { layout: 'arena', biome: 'ember', size: 15, name: 'Throne of Cinders', mobs: {} },
];

export const FLOORS = FLOOR_PLANS.length;

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const AROUND = [...DIRS, [1, 1], [1, -1], [-1, 1], [-1, -1]];
const LOOT = ['potion', 'bomb', 'knife', 'blink', 'frost'];

// A level under construction: the tile grid plus everything placed on it.
function blank(size, rng, fill = 'wall') {
  const tiles = new Array(size * size).fill(fill);
  for (let i = 0; i < size; i++) {
    for (const j of [i, size * (size - 1) + i, size * i, size * i + size - 1]) tiles[j] = 'wall';
  }
  const map = {
    w: size, h: size, tiles, mobs: [], items: [], used: new Set(), rng,
    get: (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? 'wall' : tiles[y * size + x]),
    set: (x, y, tile) => { tiles[y * size + x] = tile; },
    all: () => tiles.map((tile, i) => ({ x: i % size, y: Math.floor(i / size), tile })),
    place(kind, at, extra = {}) {
      map.used.add(at.y * size + at.x);
      map.items.push({ kind, x: at.x, y: at.y, ...extra });
    },
    free: (t) => !map.used.has(t.y * size + t.x),
    take(list) {
      const open = list.filter(map.free);
      return open.length ? rng.pick(open) : null;
    },
    // Open on all eight sides, so a solid object here can never cut off a route.
    roomy: (t) => map.free(t) && AROUND.every(([dx, dy]) =>
      map.get(t.x + dx, t.y + dy) === 'floor' && !map.used.has((t.y + dy) * size + t.x + dx)),
  };
  return map;
}

// Walking distance from `start` through floors, doors and spikes.
function distancesFrom(map, start) {
  const dist = new Map([[start.y * map.w + start.x, 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    const d = dist.get(y * map.w + x);
    for (const [dx, dy] of DIRS) {
      const j = (y + dy) * map.w + x + dx;
      if (dist.has(j) || !['floor', 'door', 'spikes'].includes(map.get(x + dx, y + dy))) continue;
      dist.set(j, d + 1);
      queue.push({ x: x + dx, y: y + dy });
    }
  }
  return dist;
}

// Carves a sealed square chamber off an existing floor tile, behind a single `gate` tile.
function chamber(map, side, gate) {
  const spots = [];
  for (let y = 2; y < map.h - side - 1; y++) {
    for (let x = 2; x < map.w - side - 1; x++) {
      let solid = true;
      for (let j = -1; j <= side; j++) {
        for (let i = -1; i <= side; i++) if (map.get(x + i, y + j) !== 'wall') solid = false;
      }
      if (!solid) continue;
      const mid = Math.floor(side / 2);
      for (const [dx, dy] of DIRS) {
        const door = { x: dx ? (dx < 0 ? x - 1 : x + side) : x + mid, y: dy ? (dy < 0 ? y - 1 : y + side) : y + mid };
        if (map.get(door.x + dx, door.y + dy) === 'floor') spots.push({ x, y, door });
      }
    }
  }
  if (!spots.length) return null;
  const { x, y, door } = map.rng.pick(spots);
  const inner = [];
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      map.set(x + i, y + j, 'floor');
      inner.push({ x: x + i, y: y + j });
    }
  }
  map.set(door.x, door.y, gate);
  return inner;
}

function crypt(map, depth) {
  const { rng } = map;
  const rooms = [];
  const want = Math.floor(map.w / 3);
  for (let tries = 0; tries < 300 && rooms.length < want; tries++) {
    const w = 3 + rng.int(4);
    const h = 3 + rng.int(4);
    const x = 1 + rng.int(map.w - w - 1);
    const y = 1 + rng.int(map.h - h - 1);
    if (rooms.some((r) => x <= r.x + r.w && r.x <= x + w && y <= r.y + r.h && r.y <= y + h)) continue;
    rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
  }
  const inRoom = (x, y) => rooms.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h);
  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) map.set(x, y, 'floor');
  }
  const tunnel = (a, b) => {
    let { cx: x, cy: y } = a;
    const flip = rng.int(2) === 0;
    for (const axis of flip ? ['y', 'x'] : ['x', 'y']) {
      while (axis === 'x' ? x !== b.cx : y !== b.cy) {
        if (axis === 'x') x += Math.sign(b.cx - x);
        else y += Math.sign(b.cy - y);
        map.set(x, y, 'floor');
      }
    }
  };
  const gap = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
  rooms.slice(1).forEach((room, i) => tunnel(room, rooms.slice(0, i + 1).sort((a, b) => gap(room, a) - gap(room, b))[0]));
  for (let i = 0; i < 2; i++) tunnel(rng.pick(rooms), rng.pick(rooms));

  // A passage is a corridor tile pinched between two walls.
  const passage = ({ x, y, tile }) => {
    if (tile !== 'floor' || inRoom(x, y)) return false;
    const [n, e, s, w] = DIRS.map(([dx, dy]) => map.get(x + dx, y + dy));
    return (n === 'wall' && s === 'wall' && e !== 'wall' && w !== 'wall')
      || (e === 'wall' && w === 'wall' && n !== 'wall' && s !== 'wall');
  };
  for (const t of map.all()) {
    if (!passage(t) || !DIRS.some(([dx, dy]) => inRoom(t.x + dx, t.y + dy))) continue;
    if (DIRS.some(([dx, dy]) => map.get(t.x + dx, t.y + dy) === 'door')) continue;
    if (rng.next() < 0.7) map.set(t.x, t.y, 'door');
  }
  const halls = map.all().filter(passage);
  for (let n = 0; n < 1 + Math.floor(depth / 2) && halls.length; n++) {
    const [t] = halls.splice(rng.int(halls.length), 1);
    map.set(t.x, t.y, 'spikes');
    const next = halls.find((u) => Math.abs(u.x - t.x) + Math.abs(u.y - t.y) === 1);
    if (next) map.set(next.x, next.y, 'spikes');
  }

  const roomTiles = map.all().filter((t) => t.tile === 'floor' && inRoom(t.x, t.y));
  const vault = depth === 1 || rng.next() < 0.75 ? chamber(map, 3, 'locked') : null;
  const secret = chamber(map, 2, 'cracked');
  return { roomTiles, vault, secret, start: roomTiles.length ? rng.pick(roomTiles) : null };
}

function cavern(map) {
  const { rng, w, h } = map;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) map.set(x, y, rng.next() < 0.42 ? 'wall' : 'floor');
  }
  for (let round = 0; round < 4; round++) {
    const walls = map.all().map(({ x, y }) => AROUND.filter(([dx, dy]) => map.get(x + dx, y + dy) === 'wall').length);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const n = walls[y * w + x];
        if (n !== 4) map.set(x, y, n > 4 ? 'wall' : 'floor');
      }
    }
  }
  // Keep only the largest open region.
  let region = new Map();
  const visited = new Set();
  for (const t of map.all()) {
    if (t.tile !== 'floor' || visited.has(t.y * w + t.x)) continue;
    const found = distancesFrom(map, t);
    for (const i of found.keys()) visited.add(i);
    if (found.size > region.size) region = found;
  }
  map.tiles.forEach((tile, i) => { if (tile === 'floor' && !region.has(i)) map.tiles[i] = 'wall'; });
  if (region.size < w * h * 0.35) return null;

  // Turning a tile with a fully open surround into a pit cannot disconnect anything.
  for (let n = 0; n < w * 3; n++) {
    const t = { x: 1 + rng.int(w - 2), y: 1 + rng.int(h - 2) };
    if (map.roomy(t) && map.get(t.x, t.y) === 'floor') map.set(t.x, t.y, 'pit');
  }
  const thin = map.all().filter(({ x, y, tile }) => tile === 'wall' && x > 0 && y > 0 && x < w - 1 && y < h - 1
    && ((map.get(x - 1, y) === 'floor' && map.get(x + 1, y) === 'floor')
      || (map.get(x, y - 1) === 'floor' && map.get(x, y + 1) === 'floor')));
  for (let n = 0; n < 4 && thin.length; n++) {
    const [t] = thin.splice(rng.int(thin.length), 1);
    map.set(t.x, t.y, 'cracked');
  }
  const roomTiles = map.all().filter((t) => t.tile === 'floor');
  const corner = roomTiles.filter((t) => t.x + t.y < w * 0.7);
  return { roomTiles, start: rng.pick(corner.length ? corner : roomTiles) };
}

function arena(map) {
  const { rng } = map;
  for (const [x, y] of [[4, 4], [10, 4], [4, 10], [10, 10]]) map.set(x, y, 'wall');
  for (const [x, y] of [[1, 7], [13, 7]]) map.set(x, y, 'spikes');
  const start = { x: 7, y: 12 };
  map.used.add(start.y * map.w + start.x);
  map.used.add(3 * map.w + 7);
  map.mobs.push({ kind: 'king', x: 7, y: 3 });
  map.place('shrine', { x: 7, y: 10 });
  map.place('chest', { x: 2, y: 2 });
  for (const at of [{ x: 2, y: 7 }, { x: 12, y: 7 }, { x: 12, y: 2 }]) map.place('heart', at);
  map.place('potion', { x: 2, y: 12 });
  map.place(rng.pick(['bomb', 'frost']), { x: 12, y: 12 });
  const open = map.all().filter((t) => t.tile === 'floor');
  for (let n = 0; n < 10; n++) map.place('gem', map.take(open));
  return { roomTiles: open, start };
}

function furnish(map, plan, depth, { roomTiles, vault, secret, start }) {
  const { rng, w } = map;
  map.used.add(start.y * w + start.x);
  const sealed = new Set([...(vault ?? []), ...(secret ?? [])].map((t) => t.y * w + t.x));
  const rooms = roomTiles.filter((t) => map.get(t.x, t.y) === 'floor' && !sealed.has(t.y * w + t.x));
  const dist = distancesFrom(map, start);
  const reach = (t) => dist.get(t.y * w + t.x) ?? -1;
  const apart = (t) => Math.abs(t.x - start.x) + Math.abs(t.y - start.y);
  const far = rooms.filter((t) => reach(t) >= 0 && apart(t) >= 8).sort((a, b) => reach(b) - reach(a));
  if (!far.length || reach(far[0]) < 14) return false;
  const exit = far[rng.int(Math.min(4, far.length))];
  map.set(exit.x, exit.y, 'stairs');
  map.used.add(exit.y * w + exit.x);

  const reachable = rooms.filter((t) => reach(t) >= 0 && map.free(t));
  for (const [kind, extra] of [['shrine'], ['chest']]) {
    const spots = reachable.filter(map.roomy);
    if (!spots.length) return false;
    map.place(kind, rng.pick(spots), extra);
  }
  if (vault) {
    const center = vault[4];
    map.place('chest', center);
    for (let n = 0; n < 3; n++) map.place('gem', map.take(vault));
    map.place('key', map.take(reachable.filter((t) => reach(t) > 4)) ?? map.take(reachable));
  }
  if (secret) for (let n = 0; n < 3; n++) map.place('gem', map.take(secret));
  const drop = (kind, count) => {
    for (let n = 0; n < count; n++) {
      const at = map.take(reachable);
      if (at) map.place(kind, at);
    }
  };
  drop('gem', 8 + depth);
  drop('heart', depth < 3 ? 2 : 1);
  drop('potion', 1);
  drop(rng.pick(LOOT), 1);
  if (depth >= 3) drop(rng.pick(LOOT), 1);

  const lairs = reachable.filter((t) => Math.max(Math.abs(t.x - start.x), Math.abs(t.y - start.y)) > 4);
  for (const [kind, count] of Object.entries(plan.mobs)) {
    for (let n = 0; n < count; n++) {
      // A mimic has to pass for a chest, so it needs the same kind of spot.
      const at = kind === 'mimic' ? map.take(lairs.filter(map.roomy)) ?? map.take(lairs) : map.take(lairs);
      if (!at) return false;
      map.used.add(at.y * w + at.x);
      map.mobs.push({ kind, x: at.x, y: at.y });
    }
  }
  return true;
}

/** The level for floor `depth` (1-based) of a run. */
export function descentFloor(seed, depth) {
  const plan = FLOOR_PLANS[depth - 1];
  for (let attempt = 0; attempt < 100; attempt++) {
    const rng = makeRng(`${seed}:${depth}:${attempt}`);
    const map = blank(plan.size, rng, plan.layout === 'arena' ? 'floor' : 'wall');
    let built;
    if (plan.layout === 'arena') built = arena(map);
    else {
      built = plan.layout === 'crypt' ? crypt(map, depth) : cavern(map);
      if (!built?.start || !furnish(map, plan, depth, built)) continue;
    }
    // Torches hang on walls that face the viewer, with floor just below.
    for (const { x, y, tile } of map.all()) {
      if (tile === 'wall' && map.get(x, y + 1) === 'floor' && rng.next() < 0.14) map.set(x, y, 'torch');
    }
    return {
      seed: `${seed}:${depth}`, name: plan.name, biome: plan.biome, w: map.w, h: map.h,
      tiles: map.tiles, mobs: map.mobs, items: map.items, start: { x: built.start.x, y: built.start.y }, light: 5,
    };
  }
  throw new Error(`no floor for ${seed}:${depth}`);
}

function floorState(seed, depth, carry, totals) {
  const state = createState(descentFloor(seed, depth), carry);
  state.run = { seed, depth, ...totals };
  return state;
}

/** A fresh run. `state.run` holds {seed, depth} and the gems, kills and turns of the floors already cleared. */
export const startRun = (seed) => floorState(seed, 1, undefined, { gems: 0, kills: 0, turns: 0 });

/** The next floor, once `state.status` is 'floorDone'. */
export function nextFloor(state) {
  const { seed, depth, gems, kills, turns } = state.run;
  return floorState(seed, depth + 1, carryOf(state), {
    gems: gems + state.gems, kills: kills + state.kills, turns: turns + state.turns,
  });
}

/** Score of the run so far, or the final score once it is over. */
export function runScore(state) {
  const { run } = state;
  const floors = run.depth - (state.status === 'floorDone' || state.status === 'won' ? 0 : 1);
  const speed = state.status === 'won' ? 500 + Math.max(0, 2000 - run.turns - state.turns) : 0;
  return (run.gems + state.gems) * 10 + (run.kills + state.kills) * 5 + floors * 100 + speed;
}
