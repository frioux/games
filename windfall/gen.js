// Windfall: island generation. Pure and seeded: the same {seed, depth, type} always gives the same island.
//
// generateIsland({ seed, depth = 0, type = 'camps' }) where type is an ISLES id (see content.js).
// Returns plain data. Tile (tx,ty) covers [tx,tx+1) x [ty,ty+1); every position below is a tile centre.
//   { type, w, h, tiles: ('ground'|'void'|'rock'|'thorn'|'vent')[w*h] (index ty*w+tx),
//     start: {x,y}, spawns: [{x,y}], gates: [{x,y},{x,y}], boss: {x,y},
//     vents: [{x,y}], treasure: [{kind:'mote'|'heart'|'chest', x, y, value}],
//     stalls: [{x,y}] (six on a peddler island, one altar on a shrine),
//     camps: [{x, y, spots: [{x,y}]}] where foes wait, nearest the start first, the last by the gates
//     (camps, elite, gauntlet, trial and crumble; empty otherwise) }

export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

// mulberry32 over `box.rng`, so the generator state is plain data.
export function random(box) {
  box.rng = (box.rng + 0x6d2b79f5) >>> 0;
  let t = box.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const randInt = (box, n) => Math.floor(random(box) * n);

const between = (box, lo, hi) => lo + randInt(box, hi - lo + 1);
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// How each kind of island is laid out. chain: blobs joined by bridges from the start up to the gates, with
// islets beside them. round: one arena. small: a quiet clearing. run: a long chain to flee along.
// Every islet has a vent on it and another on the near shore, so none needs wings to reach or to leave.
const LAYOUT = {
  camps: 'chain', elite: 'chain', gauntlet: 'chain', trial: 'chain', crumble: 'run',
  ambush: 'round', lair: 'round', boss: 'round', peddler: 'small', shrine: 'small', vault: 'small',
};

export function generateIsland({ seed, depth = 0, type = 'camps' }) {
  const box = { rng: hashSeed(`${seed}/${depth}/${type}`) };
  // A rare cramped layout has no room for an islet or two gates. Draw again from the same stream.
  for (;;) {
    const island = attempt(box, depth, type);
    if (island) return island;
  }
}

function attempt(box, depth, type) {
  const layout = LAYOUT[type];
  const chain = layout === 'chain' || layout === 'run';
  const first = depth === 0 && layout === 'chain';
  const w = layout === 'run' ? 24 : chain ? between(box, 24, 28) : type === 'boss' ? 28 : 24;
  const h = layout === 'run' ? 60 : first ? 30 : chain ? between(box, 32, 40) : type === 'boss' ? 32 : layout === 'round' ? 28 : 26;
  const tiles = new Array(w * h).fill('void');
  const map = { w, h, tiles };
  const set = (x, y, tile) => {
    if (x >= 1 && y >= 1 && x < w - 1 && y < h - 1) tiles[y * w + x] = tile;
  };
  const get = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 'void' : tiles[y * w + x]);

  const blob = (cx, cy, rx, ry, rough) => {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) {
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d <= 1 + (random(box) - 0.5) * rough) set(x, y, 'ground');
      }
    }
  };
  const bridge = (a, b, width) => {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)) * 2;
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(a.x + ((b.x - a.x) * i) / steps);
      const y = Math.round(a.y + ((b.y - a.y) * i) / steps);
      for (let dy = 0; dy < width; dy++) for (let dx = 0; dx < width; dx++) set(x + dx - 1, y + dy - 1, 'ground');
    }
  };

  const centres = [];
  const mid = Math.floor(w / 2);
  if (layout === 'round') {
    const [rx, ry] = type === 'boss' ? [11, 12.5] : [9.5, 11];
    blob(w / 2 - 0.5, h / 2, rx, ry, 0.12);
    centres.push({ x: mid, y: Math.round(h / 2 + ry - 4) }, { x: mid, y: Math.round(h / 2 - ry + 5) });
  } else if (layout === 'small') {
    blob(w / 2 - 0.5, h / 2, 8, 7.5, 0.15);
    centres.push({ x: mid, y: h / 2 + 5 }, { x: mid, y: h / 2 - 5 });
  } else {
    // A zigzag chain of blobs from the bottom up, which leaves open sky beside each one for islets.
    const count = layout === 'run' ? 8 : first ? 3 : h >= 37 ? 5 : 4;
    let side = random(box) < 0.5 ? 0 : 1;
    for (let i = 0; i < count; i++) {
      const rx = layout === 'run' ? between(box, 3, 5) : between(box, 5, 7);
      const ry = layout === 'run' ? 3 : between(box, 4, 5);
      const cy = Math.round(h - 2 - ry - ((h - 4 - 2 * ry) * i) / (count - 1));
      const cx = side ? between(box, w - rx - 6, w - rx - 2) : between(box, rx + 1, rx + 5);
      side = 1 - side;
      blob(cx, cy, rx, ry, 0.35);
      centres.push({ x: cx, y: cy });
      if (i) bridge(centres[i - 1], centres[i], between(box, 2, 3));
    }
  }

  const start = { x: centres[0].x, y: Math.round(centres[0].y) };
  set(start.x, start.y, 'ground');
  // Drop crumbs the rough edges left floating near the main land; islets are placed on purpose below.
  const main = flood(map, start.y * w + start.x, (t) => t !== 'void');
  for (let i = 0; i < tiles.length; i++) if (tiles[i] !== 'void' && !main[i]) tiles[i] = 'void';

  const open = (x, y, r) => {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) if (get(x + dx, y + dy) !== 'ground') return false;
    }
    return true;
  };

  // Far edge first: the gates take the highest roomy ground, one to each side.
  const roomy = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (open(x, y, 1)) roomy.push({ x, y });
  if (roomy.length < 20) return null;
  const top = roomy[0];
  const second = roomy.find((t) => Math.abs(t.x - top.x) >= (layout === 'run' ? 4 : 5));
  if (!second || second.y - top.y > (layout === 'run' ? 3 : h / 3)) return null;
  const gates = [top, second].sort((a, b) => a.x - b.x);

  const centre = (t) => ({ x: t.x + 0.5, y: t.y + 0.5 });
  const treasure = [];
  const stalls = [];
  const cy = Math.floor(h / 2);
  if (type === 'peddler') for (const [dx, dy] of [[-5, 1], [-3, -1], [0, -2], [3, -1], [5, 1], [0, 1]]) stalls.push(centre({ x: mid + dx, y: cy + dy }));
  if (type === 'shrine') stalls.push(centre({ x: mid, y: cy - 1 }));
  if (type === 'vault') [[-4, 0, 1], [0, -2, 2], [4, 0, 2]].forEach(([dx, dy, value]) => treasure.push({ kind: 'chest', ...centre({ x: mid + dx, y: cy + dy }), value }));

  const keep = [start, ...gates, ...stalls.map((t) => ({ x: t.x - 0.5, y: t.y - 0.5 })), ...treasure.map((t) => ({ x: t.x - 0.5, y: t.y - 0.5 }))];
  const clearOfKeep = (x, y, r) => keep.every((k) => Math.max(Math.abs(k.x - x), Math.abs(k.y - y)) > r);
  // A hazard is only kept if every ground tile can still be walked to without touching rock or thorns.
  const hazard = (cells, tile) => {
    if (!cells.every(([x, y]) => open(x, y, 1) && clearOfKeep(x, y, 2))) return false;
    for (const [x, y] of cells) tiles[y * w + x] = tile;
    const reach = flood(map, start.y * w + start.x, (t) => t === 'ground');
    if (tiles.every((t, i) => t !== 'ground' || reach[i])) return true;
    for (const [x, y] of cells) tiles[y * w + x] = 'ground';
    return false;
  };
  const scatter = (tile, amount, shapes) => {
    for (let tries = 0, placed = 0; tries < 80 && placed < amount; tries++) {
      const at = roomy[randInt(box, roomy.length)];
      const shape = shapes[randInt(box, shapes.length)];
      if (hazard(shape.map(([dx, dy]) => [at.x + dx, at.y + dy]), tile)) placed++;
    }
  };
  if (chain) {
    scatter('rock', between(box, 2, 5), [[[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]]]);
    if (!first) scatter('thorn', between(box, 1, 2) + Math.min(3, Math.floor(depth / 3)), [[[0, 0]], [[0, 0], [1, 0]], [[0, 0], [1, 0], [0, 1]]]);
  } else if (layout === 'round') {
    const [ox, oy] = type === 'boss' ? [6, 6] : [5, 5];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) hazard([[mid - (sx < 0) + sx * ox, cy + sy * oy]], 'rock');
  } else if (type === 'vault') {
    scatter('thorn', 5, [[[0, 0]], [[0, 0], [1, 0]]]);
  }

  const vents = [];
  const addVent = (x, y) => {
    tiles[y * w + x] = 'vent';
    vents.push({ x: x + 0.5, y: y + 0.5 });
  };

  const wanted = layout === 'round' || type === 'vault' || type === 'shrine' ? 0 : type === 'peddler' || layout === 'run' ? 1 : between(box, 1, 3);
  let islets = 0;
  for (let tries = 0; tries < 300 && islets < wanted; tries++) {
    const size = between(box, 2, 3);
    const x = between(box, 1, w - 1 - size);
    const y = between(box, 1, h - 1 - size);
    // Too close and a dash would cross; too far and the first wings could not.
    if (gapToLand(map, x, y, size, () => true).distance < 3) continue;
    // The shore vent goes on the nearest plain ground of the main land that is not beside anything else. An
    // islet with no such spot in range is given up. A vent flight lasts 3 seconds, far more than the way across.
    const gap = gapToLand(map, x, y, size, (i) => main[i] && tiles[i] === 'ground' && clearOfKeep(i % w, Math.floor(i / w), 1));
    if (gap.distance > 5) continue;
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) set(x + dx, y + dy, 'ground');
    islets++;
    const spots = [];
    for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) spots.push({ x: x + dx, y: y + dy });
    const take = () => spots.splice(randInt(box, spots.length), 1)[0];
    // Every islet has its own vent, so a vent flight can never strand the hero there.
    const home = take();
    addVent(home.x, home.y);
    const add = (kind, value) => treasure.push({ kind, ...centre(take()), value });
    const roll = random(box);
    if (roll < 0.25) add('chest', 1);
    else if (roll < 0.45) add('heart', 1);
    const caches = Math.min(spots.length, between(box, 2, 3));
    for (let i = 0; i < caches; i++) add('mote', 3);
    addVent(gap.shore.x, gap.shore.y);
  }
  if (wanted && !islets && type !== 'crumble') return null;
  if (type === 'boss') {
    addVent(mid - 9, cy);
    addVent(mid + 8, cy);
  }

  // Spawn points: farthest-point sampling over the main land, away from the start.
  const ground = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (get(x, y) === 'ground' && main[y * w + x] && open(x, y, 1) && Math.hypot(x - start.x, y - start.y) >= 6) {
        ground.push({ x, y });
      }
    }
  }
  if (ground.length < (layout === 'small' ? 4 : 16)) return null;
  const spawns = [];
  let next = ground[randInt(box, ground.length)];
  for (let i = 0; i < 24 && next; i++) {
    spawns.push(centre(next));
    let best = null;
    for (const t of ground) {
      t.near = Math.min(i ? t.near : Infinity, Math.hypot(t.x - next.x, t.y - next.y));
      if (t.near > 0 && (!best || t.near > best.near)) best = t;
    }
    next = best;
  }

  // Loot to be tempted by, on the way out of a crumbling island: off to the side, and never by the gates.
  if (layout === 'run') {
    const loot = ground.filter((t) => t.y > gates[1].y + 6 && t.y > gates[0].y + 6);
    for (let i = 0; i < 14 && loot.length; i++) {
      const [t] = loot.splice(randInt(box, loot.length), 1);
      treasure.push({ kind: i === 0 ? 'chest' : i === 1 ? 'heart' : 'mote', ...centre(t), value: i === 0 ? 2 : i === 1 ? 1 : 4 });
    }
  }

  // Camps: roomy ground around each blob past the first, far enough from the start to be asleep on arrival.
  const camps = [];
  const away = first ? 8 : 9;
  for (const c of chain ? centres.slice(1) : []) {
    const spots = [];
    for (let y = Math.floor(c.y - 5); y <= c.y + 5; y++) {
      for (let x = Math.floor(c.x - 5); x <= c.x + 5; x++) {
        if (!open(x, y, 1) || !main[y * w + x]) continue;
        if (Math.hypot(x - c.x, y - c.y) <= 5 && Math.hypot(x - start.x, y - start.y) >= away) spots.push(centre({ x, y }));
      }
    }
    if (spots.length >= 6) camps.push({ ...centre(c), spots });
  }
  if (chain && camps.length < (first ? 2 : 1)) return null;
  const boss = { x: w / 2, y: layout === 'round' ? centres[1].y + 1.5 : gates[0].y + 2.5 };

  return {
    type, w, h, tiles,
    start: centre(start), spawns, gates: gates.map(centre), boss, vents, treasure, stalls, camps,
  };
}

// Tiles reachable from `from` in the four directions through tiles that `passable` accepts.
function flood({ w, h, tiles }, from, passable) {
  const seen = new Uint8Array(w * h);
  seen[from] = 1;
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const x = i % w;
    const y = (i - x) / w;
    for (const [dx, dy] of SIDES) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (!seen[j] && passable(tiles[j])) {
        seen[j] = 1;
        queue.push(j);
      }
    }
  }
  return seen;
}

// The narrowest stretch of sky between a would-be islet and any land, and the land tile across it.
function gapToLand({ w, h, tiles }, x, y, size, counts) {
  let distance = Infinity;
  let shore = null;
  for (let ty = Math.max(0, y - 6); ty < Math.min(h, y + size + 6); ty++) {
    for (let tx = Math.max(0, x - 6); tx < Math.min(w, x + size + 6); tx++) {
      if (tiles[ty * w + tx] === 'void' || !counts(ty * w + tx)) continue;
      const dx = Math.max(x - tx, 0, tx - (x + size - 1)) - 1;
      const dy = Math.max(y - ty, 0, ty - (y + size - 1)) - 1;
      const d = Math.hypot(Math.max(0, dx), Math.max(0, dy));
      if (d < distance) {
        distance = d;
        shore = { x: tx, y: ty };
      }
    }
  }
  return { distance, shore };
}
