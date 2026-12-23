// Emberdeep: digs one floor. Small, one screen, and full of things to throw foes into.
// A floor is a grid of hand-drawn 3x3 pieces, turned and mirrored at random. The same arguments always dig the same floor.
import { FOES, TWISTS } from './content.js';
import { makeRng } from './engine.js';

export const FLOORS = 9;
const HALFWAY = 5;

const PLANS = [
  { biome: 'crypt', names: ['Upper Crypt', 'The Front Steps'], w: 9, h: 11, budget: 5.5, foes: ['slime', 'skeleton', 'bat'] },
  { biome: 'crypt', names: ['Bone Halls', 'The Long Table'], w: 9, h: 11, budget: 7.5, foes: ['slime', 'skeleton', 'bat', 'archer', 'spark'] },
  { biome: 'crypt', names: ['The Drill Yard', 'Rusted Gate'], w: 9, h: 13, budget: 10, foes: ['skeleton', 'archer', 'spark', 'ram', 'shield', 'bat'] },
  { biome: 'cavern', names: ['Glowing Grotto', 'Dripstone'], w: 9, h: 13, budget: 13, foes: ['wisp', 'beetle', 'mole', 'spark', 'slime', 'ram', 'hexer'] },
  { biome: 'cavern' },
  { biome: 'cavern', names: ['The Sinkholes', 'Lost Lake'], w: 11, h: 13, budget: 17, foes: ['wisp', 'beetle', 'mole', 'archer', 'hexer', 'shield', 'brute', 'ram'] },
  { biome: 'ember', names: ['Cinder Vaults', 'Ash Market'], w: 11, h: 13, budget: 20, foes: ['imp', 'skeleton', 'spark', 'bonecaller', 'ram', 'shield', 'archer'] },
  { biome: 'ember', names: ['Magma Warrens', 'The Last Stair'], w: 11, h: 13, budget: 24, foes: ['imp', 'brute', 'bonecaller', 'hexer', 'mole', 'beetle', 'spark', 'archer'] },
  { biome: 'ember' },
];

// # wall  o pit  ^ spikes  % cracked  B barrel  F brazier  ~ oil  * gem  c chest  C cursed chest  H fading hoard  h heart  ? some item
// `kill`: a set-up that can finish a foe. Weights are per biome: crypt, cavern, ember.
const PIECES = [
  { map: '... ... ...', weight: [3, 3, 3] },
  { map: '... .#. ...', weight: [5, 3, 4], kill: true },
  { map: '.#. .#. ...', weight: [4, 2, 3], kill: true },
  { map: '##. #.. ..*', weight: [3, 4, 2], kill: true },
  { map: '#.. ... ..#', weight: [3, 2, 2], kill: true },
  { map: '... .o. ...', weight: [4, 6, 4], kill: true },
  { map: 'oo. oo. ...', weight: [1, 5, 2], kill: true },
  { map: 'o.o o.o o*o', weight: [1, 3, 1], kill: true },
  { map: 'o*o ... ...', weight: [2, 3, 2], kill: true },
  { map: 'ooo ... ...', weight: [1, 3, 2], kill: true },
  { map: '^^^ ... ...', weight: [4, 1, 3], kill: true },
  { map: '... .^^ .^*', weight: [4, 1, 2], kill: true },
  { map: '^.^ ... ^.^', weight: [2, 0, 2], kill: true },
  { map: '... .B. ...', weight: [4, 3, 4], kill: true, twist: 'powder' },
  { map: 'B.. ... ..B', weight: [1, 1, 3], kill: true, twist: 'powder' },
  { map: '#.. .B. ...', weight: [2, 1, 2], kill: true, twist: 'powder' },
  { map: '... .F. ...', weight: [2, 1, 4], kill: true },
  { map: 'F~~ .~~ ...', weight: [1, 1, 3], kill: true, twist: 'slick' },
  { map: '~~. ~~~ .~F', weight: [1, 2, 3], kill: true, twist: 'slick' },
  { map: '~~. ~~~ .~~', weight: [0, 1, 2], twist: 'slick' },
  { map: '### %c# ###', weight: [1.5, 1.5, 1] },
  { map: '^c^ .^. ...', weight: [1, 0.3, 1] },
  { map: 'oco ... ...', weight: [0.5, 1.2, 0.7], kill: true },
  { map: '... .C. ...', weight: [0.8, 0.8, 1.2] },
  { map: '... .H. ...', weight: [1.4, 1.4, 1.4] },
  { map: '... .?. #..', weight: [1.4, 1.4, 1.4] },
  { map: '#.. .h. ...', weight: [1, 1, 1] },
];
const BIOMES = ['crypt', 'cavern', 'ember'];

const HALL_KEY = { '#': 'wall', o: 'pit', '^': 'spikes', '%': 'cracked', '>': 'stairs' };
const THINGS = { B: 'barrel', F: 'brazier', '*': 'gem', c: 'chest', C: 'cursed', H: 'hoard', h: 'heart', P: 'potion' };

// Rulers get rooms made for them. 1 is the ruler, @ the hero, > the exits.
const HALLS = {
  queen: {
    name: 'The Nursery', w: 11,
    map: '########### #>.......># #.........# #.oo.1.oo.# #.oo...oo.# #....B....# #.#.....#.# #....o....# #.oo...oo.# #.oo...oo.# #.........# #h...@...P# ###########',
  },
  gaoler: {
    name: 'The Oubliette', w: 11,
    map: '########### #>.......># #....1....# #.#.....#.# #....B....# #..^^.^^..# #o.......o# #..#...#..# #o.......o# #..B...B..# #.........# #P...@...h# ###########',
  },
  king: {
    name: 'Throne of Cinders', w: 11,
    map: '########### #h.......P# #....1....# #.#.....#.# #....o....# #B.......B# #...#.#...# #B.......B# #....o....# #.#.....#.# #.........# #?...@...h# ###########',
  },
  moth: {
    name: 'The Dark Lantern', w: 11,
    map: '########### #P.......h# #....1....# #..#...#..# #.........# #oo..B..oo# #....#....# #oo..B..oo# #.........# #..#...#..# #.........# #h...@...?# ###########',
  },
};

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const LOOT = ['potion', 'bomb', 'knife', 'blink', 'frost'];

function turned(rng, map) {
  let rows = map.split(' ').map((row) => [...row]);
  for (let n = rng.int(4); n > 0; n--) rows = rows[0].map((_, x) => rows.map((row) => row[x]).reverse());
  if (rng.int(2)) rows = rows.map((row) => row.slice().reverse());
  return rows;
}

// Places one legend character. Anything that is not a tile stands on floor.
function put(level, char, x, y, rng) {
  const i = y * level.w + x;
  level.tiles[i] = HALL_KEY[char] ?? 'floor';
  if (char === '~') level.oil.push(i);
  const kind = char === '?' ? rng.pick(LOOT) : THINGS[char];
  if (kind) level.items.push({ kind, x, y, ...(kind === 'hoard' && { ttl: 14 }) });
}

// Every tile the hero can walk to without breaking or pushing anything `solid`.
function reachable(level, kinds = ['chest', 'cursed', 'barrel', 'brazier']) {
  const solid = new Set(level.items.filter((i) => kinds.includes(i.kind)).map((i) => i.y * level.w + i.x));
  const seen = new Set([level.start.y * level.w + level.start.x]);
  for (const i of seen) {
    for (const [dx, dy] of DIRS) {
      const j = i + dx + dy * level.w;
      if (['floor', 'spikes', 'stairs'].includes(level.tiles[j]) && !solid.has(j)) seen.add(j);
    }
  }
  return seen;
}

// Ground nobody can walk to is a trap for whoever blinks there, and loot there is a tease. Behind cracked stone is fair.
function marooned(level) {
  const { w, tiles } = level;
  const seen = reachable(level, ['barrel']);
  const beside = (i) => [1, -1, w, -w].map((d) => i + d);
  const barrels = new Set(level.items.filter((i) => i.kind === 'barrel').map((i) => i.y * w + i.x));
  return tiles.some((t, i) => (t === 'floor' || t === 'spikes') && !seen.has(i) && !barrels.has(i)
    && !beside(i).some((j) => tiles[j] === 'cracked' && beside(j).some((k) => seen.has(k))));
}

function lay(level, plan, rng) {
  const { w, h } = level;
  const biome = BIOMES.indexOf(plan.biome);
  const weights = Object.fromEntries(PIECES.map((p, i) => [i, p.weight[biome] * (p.twist && p.twist === level.twist ? 12 : 1)]));
  const columns = w === 9 ? [1, 5] : [1, 4, 7];
  const rows = h === 11 ? [2, 5] : [2, 5, 8];
  const slots = rng.shuffle(rows.flatMap((y) => columns.map((x) => ({ x, y }))));
  let kills = 0;
  for (const { x, y } of slots) {
    const index = rng.weighted(weights);
    const piece = PIECES[index];
    if (piece.kill) kills++;
    // Rich pieces come once at most, others grow rarer with use.
    weights[index] *= /[cCHh?%]/.test(piece.map) ? 0 : 0.35;
    turned(rng, piece.map).forEach((row, j) => row.forEach((char, i) => put(level, char, x + i, y + j, rng)));
  }
  return kills;
}

function populate(level, plan, rng, { depth, elite, tier, extra }) {
  const { w, h, start, twist } = level;
  const taken = new Set(level.items.map((i) => i.y * w + i.x));
  const spots = rng.shuffle([...reachable(level)]
    .filter((i) => level.tiles[i] === 'floor' && !taken.has(i))
    .map((i) => ({ x: i % w, y: Math.floor(i / w) }))
    .filter((t) => Math.abs(t.x - start.x) + Math.abs(t.y - start.y) >= 4 && t.y < h - 3 && t.y > 1));
  const kinds = rng.shuffle(twist === 'swarm' ? ['bat', 'slime', 'bones', 'skeleton'] : plan.foes).slice(0, depth < 3 ? 2 : 3);
  // A caster with nobody to help, or a floor of nothing else, is no fight.
  if (kinds.every((k) => ['hexer', 'bonecaller', 'archer', 'imp'].includes(k))) kinds[0] = depth > 5 ? 'brute' : 'skeleton';
  const crew = [];
  let budget = plan.budget * (twist === 'swarm' ? 1.1 : 1);
  const limit = { hexer: 1, bonecaller: 1, brute: 2, archer: 2, imp: 2, mole: 2, shield: 3 };
  for (let n = 0; budget > 0.4 && crew.length < 7 + Math.floor(depth / 2); n++) {
    const open = kinds.filter((k) => FOES[k].cost <= budget + 0.5 && crew.filter((o) => o === k).length < (limit[k] ?? 9));
    if (!open.length) break;
    const kind = n < open.length ? open[n] : rng.pick(open);
    crew.push(kind);
    budget -= FOES[kind].cost;
  }
  const plain = kinds.filter((k) => FOES[k].cost <= 2 && !['hexer', 'bonecaller'].includes(k));
  for (let n = 0; n < extra + (tier >= 1 ? 2 : 0); n++) crew.push(plain.length ? rng.pick(plain) : 'skeleton');
  if (spots.length < crew.length) return false;
  level.mobs = crew.map((kind, i) => ({ kind, ...spots[i] }));
  const strongest = level.mobs.slice().sort((a, b) => FOES[b.kind].cost - FOES[a.kind].cost);
  const elites = (elite ? 2 : 0) + (tier >= 2 && depth >= 3 ? 1 : 0) + (depth >= 6 ? 1 : 0) + (depth >= 8 ? 1 : 0);
  for (const mob of strongest.slice(0, elites)) {
    mob.affix = rng.pick(['swift', 'burning', 'warded', 'volatile', 'stout'].filter((a) => !(a === 'stout' && FOES[mob.kind].heavy)));
  }
  level.ambush = [rng.pick(plain.length ? plain : ['skeleton']), depth > 5 ? 'skeleton' : 'bones'];
  // Now and then a chest is no chest.
  const chest = level.items.find((i) => i.kind === 'chest');
  if (chest && depth >= 3 && rng.next() < 0.3 && reachable(level).has(chest.y * w + chest.x + w)) {
    level.items.splice(level.items.indexOf(chest), 1);
    level.mobs.push({ kind: 'mimic', x: chest.x, y: chest.y });
  }
  return true;
}

// Two promises to choose between. A skull means the next floor is the harder kind.
function gatesFor(seed, depth) {
  const rng = makeRng(`${seed}:${depth}:gates`);
  if (depth === FLOORS - 1) return rng.shuffle(['market', 'hearth']);
  const weights = { market: 3, hearth: 2.5, forge: 2.5, altar: 1.6, vault: 1.8, skull: depth === HALFWAY - 1 ? 0 : 2.4 };
  // The first choice should show off a new skill.
  if (depth === 1) return rng.shuffle(['forge', rng.pick(['market', 'skull', 'vault'])]);
  const first = rng.weighted(weights);
  delete weights[first];
  return [first, rng.weighted(weights)];
}

function hang(level, rng) {
  // Torches hang on walls that face the viewer, with floor just below.
  level.tiles.forEach((tile, i) => {
    if (tile === 'wall' && level.tiles[i + level.w] === 'floor' && rng.next() < 0.16) level.tiles[i] = 'torch';
  });
  return level;
}

function hall(seed, depth) {
  const rng = makeRng(`${seed}:${depth}`);
  const ruler = rng.pick(depth === FLOORS ? ['king', 'moth'] : ['queen', 'gaoler']);
  const { name, w, map } = HALLS[ruler];
  const rows = map.split(' ');
  const level = { name, w, h: rows.length, tiles: [], oil: [], items: [], mobs: [], twist: null };
  rows.forEach((row, y) => [...row].forEach((char, x) => {
    put(level, char, x, y, rng);
    if (char === '@') level.start = { x, y };
    if (char === '1') level.mobs.push({ kind: ruler, x, y });
  }));
  return hang(level, rng);
}

/** The level for floor `depth` (1-based). `elite`: the harder kind. `extra`: more foes than usual. */
export function digFloor({ seed, depth, elite = false, tier = 0, extra = 0, pool }) {
  const plan = PLANS[depth - 1];
  const boss = depth === HALFWAY || depth === FLOORS;
  const shared = {
    seed: `${seed}:${depth}`, biome: plan.biome, tier, pool, sealed: boss, final: depth === FLOORS,
    grit: depth > HALFWAY ? 1 : 0, dusk: boss ? 45 : 32 + depth,
    reward: depth === FLOORS ? null : elite || boss ? 'rare' : 'boon',
  };
  const doors = depth === FLOORS ? [] : gatesFor(seed, depth);
  if (boss) {
    const level = hall(seed, depth);
    const spots = level.tiles.flatMap((t, i) => (t === 'stairs' ? [{ x: i % level.w, y: Math.floor(i / level.w) }] : []));
    return { ...level, ...shared, exits: spots.map((t, i) => ({ ...t, gate: doors[i] })) };
  }
  for (let attempt = 0; attempt < 200; attempt++) {
    const rng = makeRng(`${seed}:${depth}:${attempt}${elite ? ':elite' : ''}`);
    const { w, h } = plan;
    const twist = depth > 1 && rng.next() < 0.3 ? rng.pick(Object.keys(TWISTS)) : null;
    const level = {
      name: rng.pick(plan.names), w, h, twist, light: twist === 'dark' ? 3 : 12, oil: [], items: [], mobs: [],
      tiles: Array.from({ length: w * h }, (_, i) => (i % w === 0 || i % w === w - 1 || i < w || i >= w * (h - 1) ? 'wall' : 'floor')),
      start: { x: (w - 1) / 2, y: h - 2 }, exits: [{ x: 1, y: 1, gate: doors[0] }, { x: w - 2, y: 1, gate: doors[1] }],
    };
    const kills = lay(level, plan, rng);
    for (const { x, y } of level.exits) level.tiles[y * w + x] = 'stairs';
    const seen = reachable(level);
    const open = level.tiles.filter((t) => t === 'floor' || t === 'spikes').length;
    const cut = open - seen.size;
    if (kills < 2 || !level.exits.every((e) => seen.has(e.y * w + e.x)) || cut > 6 || marooned(level)) continue;
    // Nothing worth having may be walled off, except behind cracked stone.
    if (level.items.some((i) => i.kind === 'gem' && !seen.has(i.y * w + i.x))) continue;
    if (!populate(level, plan, rng, { depth, elite, tier, extra })) continue;
    return { ...hang(level, rng), ...shared, swift: 14 + depth };
  }
  throw new Error(`no floor for ${seed}:${depth}`);
}
