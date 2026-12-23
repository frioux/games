// Windfall: the whole real-time simulation. No DOM, no Math.random, no Date, no performance.now.
// All randomness flows from `state.rng`, so a seed plus an input sequence replays exactly.
// The state is plain data. Read all of it; change it only through step() and choose().
// Fields not listed here (timers, path finding, per-weapon bookkeeping) are internal: ignore them.
//
// UNITS
//   Distances in tiles (1 tile = 1 world unit), x right, y DOWN. Positions are continuous circle centres.
//   Tile (tx,ty) covers [tx,tx+1) x [ty,ty+1). Times in seconds. Angles in radians. `r` is always a radius.
//
// FUNCTIONS
//   createRun({ seed, mode = 'run', weapon }) -> state
//       seed: string or number. mode: 'run' | 'daily' (only stored; you pick the seed). `weapon` (a weapon id)
//       skips the opening pick; leave it out in the game, where the run starts in status 'weapon'.
//   step(state, { mx, my, dash }) -> events[]
//       Advances exactly one tick of TICK seconds (1/60). (mx,my) is the move vector, length at most 1
//       (longer is shortened). dash is true only on the tick the button was pressed.
//       Does nothing and returns [] unless status is 'play' or 'cleared'.
//   choose(state, index) -> events[]
//       Resolves the open menu in state.offer: index into offer.choices, or -1 to skip/leave when
//       offer.canSkip. An illegal call (no offer, bad index, cannot afford) changes nothing and returns [].
//   loadIsland(state, island, options), addEnemy(state, kind, x, y, extra): for tests only.
//
// UI LOOP
//   Run a fixed-step accumulator: call step() once per TICK of real time, feed every returned event to
//   sound and effects, then draw the state. Whenever status is 'weapon', 'reward' or 'shop', show
//   state.offer and call choose(); the simulation is frozen meanwhile. Events from choose() matter too.
//   On 'dead' or 'won' show the end screen (state.score, state.stats) and drop the state.
//
// STATUS MACHINE (state.status)
//   'weapon'  -> choose() -> 'play'
//   'play'    fighting. Foes wait asleep in camps up the island (bosses arrive instead) and wake when the
//             hero comes near or hurts one. -> 'reward' (chest touched) -> choose() -> 'play'
//             -> last foe dies: 'cleared' event, about 0.9s more of 'play', then gates open and either
//             'reward' (charm, pick, hone and boss rewards) or straight to 'cleared'. After the third boss: 'won'.
//   'reward'  a choice is open, sim paused. -> choose() -> back to 'play' or 'cleared'
//   'cleared' no foes; walk or fly about, collect treasure, walk into a gate -> next island ('play', or
//             'cleared' on a peddler island, which has gates open from the start and stalls).
//   'shop'    hero touched a stall. choose(state, 0) buys, choose(state, -1) leaves. -> 'cleared'
//   'dead', 'won'  over.
//
// STATE
//   seed, mode, rng (internal), tick (count of simulated ticks), status, nextId
//   progress {sky: 0..2, island: 0..4 (4 is the boss), reward: the kind that led here ('charm'|'hone'|
//             'pick'|'feast'|'peddler'|'elite'|'boss'), wave: 0 before the first wave then 1..waves (equal
//             to waves from the start where foes wait in camps), waves,
//             left: foes still to kill on this island, including those not yet arrived}
//   map      {w, h, type: 'normal'|'elite'|'boss'|'peddler', tiles[ty*w+tx]:
//             'ground'|'void'|'rock'|'thorn'|'vent'}. A new object for every island (cache your tile art by it).
//   hero     {x, y, r, vx, vy (tiles/s actually moved last tick), facing {x,y} (unit), moving (bool),
//             hp, maxHp (hearts), motes,
//             weapon: null | {id, level 1..3}, charms: {charmId: level},
//             flying (bool), height (0..1, eases up on lift-off and down on landing),
//             air (0..1 of the flight meter), unlimited (bool: the meter never drains),
//             airLeft, airMax (seconds, internal to air), flightAge,
//             dashCharges, dashMax, dashRecharge (0..1 toward the next charge, 1 when full),
//             dashing (bool), dashDir {x,y}, dashTime, dashLeft, dashOver (internal),
//             invuln (seconds of invulnerability left after a hit), flash (seconds of hit flash left),
//             momentum (0..1), aegis (bool: bubble is up), lastGround {x,y} (where a fall returns to)}
//   enemies  [{id, kind (creature or boss id), x, y, r, hp, maxHp, facing {x,y}, flying, boss, elite,
//             twist: null|'swift'|'splitting'|'shielded'|'bursting', shield (damage left on a shield),
//             mode: 'chase'|'windup'|'recover'|'charge'|'swoop' (what it is doing, for animation),
//             flash, burning, slowed (seconds left), phase (bosses: 1 or 2),
//             asleep (bool: waiting in its camp, neither moving nor attacking)}] (other fields internal)
//   spawns   [{x, y, kind, elite, progress 0..1}] ground warnings before an enemy appears
//   telegraphs [{id, shape, attack, owner (enemy id), progress 0..1, x, y, ...}] damage lands at progress 1
//             shape 'circle': x, y, r
//             shape 'line':   from (x,y) to (x2,y2), `width` across
//             shape 'ring':   centred x,y between radii `inner` and `r` (a warning that shots will fly out)
//             attack: 'bite'|'spit'|'charge'|'blast'|'swoop'|'wispring'|'deathring'|'feather'|'rocswoop'|
//             'strike'|'rain'|'ring'|'blinkdash'|'collapse'
//   shots    [{id, hostile, kind: 'pebble'|'gullwing'|'lance' (friendly) or 'seed'|'wisp'|'feather'|
//             'spark'|'eclipse' (hostile), x, y, vx, vy, r, returning (gullwing)}]
//   gourds   [{id, x, y (ground point below it now), sx, sy (thrown from), tx, ty (lands at), progress 0..1,
//             radius (burst), small}] draw the arc height from progress
//   blades   [{x, y, r}] Whirl Blades positions (empty with other weapons)
//   trails   [{x, y, r, life (1 down to 0)}] Slipstream puffs
//   pickups  [{id, kind: 'mote'|'heart'|'chest', x, y, r, value, pulled}] a chest of value 2 is a lucky one
//   vents    [{x, y, ready: 0..1}] (the tile under it is 'vent'); usable at 1
//   gates    [{x, y, r, reward, open: 0..1 (opening animation), armed}] enterable once armed. Empty until cleared.
//   stalls   [{x, y, r, item: 'heart'|'charm'|'hone', id (charm id or null), name, text, level, price, sold,
//             armed, rarity (charms)}]
//   offer    null | {type: 'weapon'|'charm'|'hone'|'shop', title, canSkip, found, choices: [{kind, id, name,
//             text, level, price, affordable, rarity}]}. found: true when it is a find, not a selection: one
//             choice, to take (or leave when canSkip). choice.kind: 'weapon' (take or swap to weapon `id`
//             at `level`), 'upgrade' (weapon `id` to `level`), 'charm' (charm `id` to `level`, with its
//             rarity 'common'|'rare'|'legendary'), 'heart', 'hone' (a stall's whetstone: one weapon level).
//             price is 0 outside shops.
//   score, stats {kills, motes (gathered), islands (finished), damage (hearts lost), time (seconds), flights}
//
// EVENTS (each is {type, ...})
//   offer {offer}                      a menu opened
//   pick {kind, id, level}             something was taken: kind 'weapon'|'upgrade'|'charm'|'heart' (use
//                                      weapon and charm ids for the codex)
//   island {sky, island, reward, boss (boss id or null)}   arrived on a new island (reward 'charm' on the first)
//   wake {x, y, count}                 a camp of `count` foes woke; x,y is one of them
//   waveStart {wave, waves}            spawnWarn {x, y, kind}          spawn {id, kind, x, y, elite}
//   telegraph {id, shape, attack, x, y}
//   shoot {weapon, x, y, dx, dy, echo} a weapon attacked from x,y (dx,dy unit aim). Whirl Blades: one per
//                                      cut, at the foe, with dx=dy=0
//   lightning {points: [{x,y}]}        Storm Rod chain, hero first (also Tempest, out and back to each foe)
//   hit {id, x, y, amount, crit, killed, source}   an enemy was damaged; amount is rounded.
//                                      source: 'weapon'|'gourd'|'burn'|'trail'|'gale'|'divebomb'|'static'|'tempest'
//   enemyDie {id, kind, x, y, elite, boss}
//   explode {x, y, r, kind: 'gourd'|'blast'|'strike'|'divebomb'|'static'}
//   fizzle {x, y}                      a sling, lance or enemy shot broke on rock, or a blade cut one
//   heroHurt {amount, hp, by}          by: a creature or boss id, 'thorn' or 'fall'
//   heroBlock {x, y}                   Aegis popped          heal {amount, hp}
//   revive {hp}                        the Phoenix Feather burned instead of the last heart
//   dash {x, y, dx, dy}                liftoff {x, y, source: 'wings'|'vent'}      land {x, y}
//   sweptBack {from: {x,y}, to: {x,y}} (followed by heroHurt by 'fall')
//   pickup {kind: 'mote'|'heart'|'chest', x, y, value}
//   bossPhase {id, kind, phase}        cleared {sky, island}           gateOpen {x, y, reward}
//   gate {reward}                      walked through (an 'island' event follows)
//   dead {by}                          won {score}

import { BOSSES, CHARMS, CREATURES, HERO, ISLANDS_PER_SKY, RARITIES, REWARDS, SHOP, SKIES, TWISTS, WEAPONS } from './content.js';
import { generateIsland, hashSeed, randInt, random } from './gen.js';

export const TICK = 1 / 60;

const DT = TICK;
const MAX_ENEMIES = 32;
const MAX_MOTES = 60;
const CLEAR_PAUSE = 0.9;
// A sleeping camp wakes when the hero comes this close to any of its foes.
const WAKE = 6;
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

const level = (s, charm) => s.hero.charms[charm] ?? 0;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const depthOf = (s) => s.progress.sky * (ISLANDS_PER_SKY + 1) + s.progress.island;
// Creatures get tougher faster the further the run goes, to keep up with a stacked build.
const toughness = (depth) => 1 + depth * 0.1 + depth * depth * 0.012;
const emit = (s, type, data) => s.events.push({ type, ...data });

function unit(x, y) {
  const d = Math.hypot(x, y);
  return d > 1e-6 ? { x: x / d, y: y / d } : { x: 0, y: 1 };
}

// ---------------------------------------------------------------- tiles and collision

function tileAt(map, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx < 0 || ty < 0 || tx >= map.w || ty >= map.h ? 'void' : map.tiles[ty * map.w + tx];
}

// Rock stops everyone. Open sky stops those on foot. The edge of the map stops everyone.
function solid(map, tx, ty, fly) {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return true;
  const t = map.tiles[ty * map.w + tx];
  return t === 'rock' || (!fly && t === 'void');
}

function circleFree(map, x, y, r, fly) {
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) {
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      if (solid(map, tx, ty, fly) && Math.hypot(x - clamp(x, tx, tx + 1), y - clamp(y, ty, ty + 1)) < r - 1e-6) return false;
    }
  }
  return true;
}

// Push a circle out of any solid tile it overlaps. Pushing along the surface normal gives sliding.
function pushOut(map, ent, r, fly) {
  for (let pass = 0; pass < 2; pass++) {
    for (let ty = Math.floor(ent.y - r); ty <= Math.floor(ent.y + r); ty++) {
      for (let tx = Math.floor(ent.x - r); tx <= Math.floor(ent.x + r); tx++) {
        if (!solid(map, tx, ty, fly)) continue;
        const dx = ent.x - clamp(ent.x, tx, tx + 1);
        const dy = ent.y - clamp(ent.y, ty, ty + 1);
        const d = Math.hypot(dx, dy);
        if (d >= r) continue;
        if (d > 1e-6) {
          ent.x += (dx / d) * (r - d);
          ent.y += (dy / d) * (r - d);
        } else {
          // Centre inside the tile: leave by the nearest face.
          const left = ent.x - tx;
          const up = ent.y - ty;
          const m = Math.min(left, 1 - left, up, 1 - up);
          if (m === left) ent.x = tx - r;
          else if (m === 1 - left) ent.x = tx + 1 + r;
          else if (m === up) ent.y = ty - r;
          else ent.y = ty + 1 + r;
        }
      }
    }
  }
}

function moveCircle(map, ent, dx, dy, r, fly) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.2));
  for (let i = 0; i < n; i++) {
    ent.x += dx / n;
    ent.y += dy / n;
    pushOut(map, ent, r, fly);
  }
}

// True if no rock (and, on foot, no open sky) lies between two points.
function clearPath(map, ax, ay, bx, by, onFoot) {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.ceil(d / 0.25);
  for (let i = 1; i < n; i++) {
    const t = tileAt(map, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n);
    if (t === 'rock' || (onFoot && t === 'void')) return false;
  }
  return true;
}

// The same for a body of some width, so walkers do not snag on the corner of a gap.
function canWalk(map, a, b, r) {
  const d = unit(b.x - a.x, b.y - a.y);
  const ox = -d.y * r * 0.9;
  const oy = d.x * r * 0.9;
  return clearPath(map, a.x + ox, a.y + oy, b.x + ox, b.y + oy, true) && clearPath(map, a.x - ox, a.y - oy, b.x - ox, b.y - oy, true);
}

// Walking distance from the hero's tile, so foes can find their way over bridges and around rocks.
function updateFlow(s) {
  const { map } = s;
  const h = s.hero;
  const at = h.flying ? h.lastGround : h;
  const from = Math.floor(at.y) * map.w + Math.floor(at.x);
  if (from === s.flowAt) return;
  s.flowAt = from;
  const flow = s.flow;
  flow.fill(-1);
  flow[from] = 0;
  const queue = s.queue;
  queue[0] = from;
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const i = queue[head];
    const x = i % map.w;
    const y = (i - x) / map.w;
    for (let k = 0; k < 4; k++) {
      const nx = x + AROUND[k][0];
      const ny = y + AROUND[k][1];
      if (solid(map, nx, ny, false)) continue;
      const j = ny * map.w + nx;
      if (flow[j] >= 0) continue;
      flow[j] = flow[i] + 1;
      queue[tail++] = j;
    }
  }
}

// ---------------------------------------------------------------- setup

export function createRun({ seed, mode = 'run', weapon } = {}) {
  const s = {
    seed, mode, rng: hashSeed(String(seed)), tick: 0, status: 'weapon', nextId: 1,
    progress: { sky: 0, island: 0, reward: 'charm', wave: 0, waves: 0, left: 0 },
    map: null, offer: null, resume: 'play', events: [],
    hero: {
      x: 0, y: 0, r: HERO.r, vx: 0, vy: 0, facing: { x: 0, y: -1 }, moving: false,
      hp: HERO.hearts, maxHp: HERO.hearts, motes: 0, weapon: null, charms: {},
      flying: false, height: 0, air: 0, unlimited: false, airLeft: 0, airMax: 3, flightAge: 0,
      dashCharges: 1, dashMax: 1, dashRecharge: 1, dashing: false, dashDir: { x: 0, y: -1 }, dashTime: 0,
      dashLeft: 0, dashOver: false, invuln: 0, flash: 0, momentum: 0, aegis: false, lastGround: { x: 0, y: 0 },
      moveTime: 0, stillTime: 0, pushTime: 0, thornCool: 0, leech: 0, galed: [], risen: false,
    },
    enemies: [], spawns: [], telegraphs: [], shots: [], gourds: [], blades: [], trails: [], pickups: [],
    vents: [], gates: [], stalls: [], waveList: [], waveWait: 0, clearWait: 0, cool: 0, echo: 0,
    bladeAngle: 0, trailWait: 0, tempest: 0, flow: null, queue: null, flowAt: -1,
    score: 0, stats: { kills: 0, motes: 0, islands: 0, damage: 0, time: 0, flights: 0 },
  };
  if (weapon) {
    s.hero.weapon = { id: weapon, level: 1 };
    startIsland(s, 'charm');
  } else {
    const pool = Object.keys(WEAPONS);
    const choices = [];
    for (let i = 0; i < 3; i++) {
      const [id] = pool.splice(randInt(s, pool.length), 1);
      choices.push(choice('weapon', id, WEAPONS[id].name, WEAPONS[id].text, 1));
    }
    s.offer = { type: 'weapon', title: 'Choose your weapon', canSkip: false, choices };
  }
  s.events = [];
  return s;
}

const choice = (kind, id, name, text, lvl, price = 0, affordable = true) =>
  ({ kind, id, name, text, level: lvl, price, affordable });

function startIsland(s, reward) {
  const p = s.progress;
  p.reward = reward;
  const type = reward === 'boss' || reward === 'peddler' || reward === 'elite' ? reward : 'normal';
  const island = generateIsland({ seed: randInt(s, 0x7fffffff), depth: depthOf(s), type });
  const waves = reward === 'boss' ? [[SKIES[p.sky].boss]] : reward === 'peddler' ? [] : planWaves(s, reward === 'elite');
  loadIsland(s, island, { reward, waves });
}

function planWaves(s, elite) {
  const depth = depthOf(s);
  const count = Math.min(4, 2 + (depth >= 3) + (depth >= 9) + (depth >= 1 && random(s) < 0.3));
  const known = Object.keys(CREATURES).filter((k) => CREATURES[k].from <= depth);
  const waves = [];
  for (let w = 0; w < count; w++) {
    const wave = [];
    let budget = 3.6 + depth * 0.75 + w * 0.8;
    while (budget >= 1) {
      let kind = known[randInt(s, known.length)];
      if (CREATURES[kind].cost > budget) kind = 'mite';
      // Mites come in packs.
      const n = kind === 'mite' ? Math.min(3, Math.floor(budget)) : 1;
      for (let i = 0; i < n; i++) wave.push(kind);
      budget -= CREATURES[kind].cost * n;
    }
    waves.push(wave);
  }
  if (elite) {
    const big = known.filter((k) => k !== 'mite');
    waves[count - 1].unshift(`elite:${big[randInt(s, big.length)]}`);
  }
  return waves;
}

/**
 * Put the hero on an island. `waves` is a list of groups, each a list of creature or boss ids
 * ('elite:ram' for an elite). On an island with camps each group waits asleep at a camp up the island,
 * the last by the gates, so the hero has to go and find them. Without camps (boss arenas) the groups
 * arrive one after another near the hero. An empty list means nothing comes and the island never
 * clears by itself, except on a peddler island, which starts cleared.
 */
export function loadIsland(s, island, { reward = 'charm', waves = [] } = {}) {
  const h = s.hero;
  const p = s.progress;
  p.reward = reward;
  s.map = { w: island.w, h: island.h, type: island.type ?? 'normal', tiles: island.tiles.slice(), spawns: island.spawns ?? [], boss: island.boss, gateSpots: island.gates ?? [] };
  s.flow = new Int16Array(island.w * island.h);
  s.queue = new Int16Array(island.w * island.h);
  s.flowAt = -1;
  Object.assign(h, {
    x: island.start.x, y: island.start.y, vx: 0, vy: 0, facing: { x: 0, y: -1 }, flying: false, height: 0,
    dashing: false, dashTime: 0, dashCharges: h.dashMax, dashRecharge: 1, invuln: 1, flash: 0,
    airLeft: flightTime(s), momentum: 0, moveTime: 0, stillTime: 0, pushTime: 0, aegis: level(s, 'aegis') > 0,
    lastGround: { x: island.start.x, y: island.start.y },
  });
  setAir(s);
  s.enemies = [];
  s.spawns = [];
  s.telegraphs = [];
  s.shots = [];
  s.gourds = [];
  s.trails = [];
  s.blades = [];
  s.gates = [];
  s.stalls = [];
  s.vents = (island.vents ?? []).map((v) => ({ x: v.x, y: v.y, ready: 1 }));
  s.pickups = [];
  for (const t of island.treasure ?? []) drop(s, t.kind, t.x, t.y, t.value, true);
  s.waveList = waves;
  s.waveWait = 0.8;
  s.clearWait = 0;
  s.cool = 0.5;
  s.echo = 0;
  p.wave = 0;
  p.waves = waves.length;
  if (island.camps?.length) station(s, island.camps);
  countLeft(s);
  s.status = 'play';
  emit(s, 'island', { sky: p.sky, island: p.island, reward, boss: reward === 'boss' ? SKIES[p.sky].boss : null });
  if (s.map.type === 'peddler') {
    s.status = 'cleared';
    s.stats.islands++;
    s.stalls = stockStalls(s, island.stalls);
    openGates(s);
  }
}

function station(s, camps) {
  const k = s.waveList.length;
  s.waveList.forEach((group, i) => {
    const camp = camps[Math.min(camps.length - 1, Math.ceil(((i + 1) * camps.length) / k) - 1)];
    const spots = camp.spots.slice();
    for (const entry of group) {
      const elite = entry.startsWith('elite:');
      const at = spots.length ? spots.splice(randInt(s, spots.length), 1)[0] : camp;
      const a = random(s) * Math.PI * 2;
      addEnemy(s, elite ? entry.slice(6) : entry, at.x, at.y, {
        elite, twist: elite ? twistFor(s) : null, asleep: true, camp: i, facing: { x: Math.cos(a), y: Math.sin(a) },
      });
    }
  });
  s.progress.wave = k;
}

function wakeCamp(s, camp) {
  let first = null;
  let count = 0;
  for (const e of s.enemies) {
    if (!e.asleep || e.camp !== camp) continue;
    e.asleep = false;
    e.cool = 0.5 + random(s) * 0.6;
    first ??= e;
    count++;
  }
  if (first) emit(s, 'wake', { x: first.x, y: first.y, count });
}

function twistFor(s) {
  const twists = Object.keys(TWISTS);
  return twists[randInt(s, twists.length)];
}

/** Drop an enemy straight onto the island. `extra` overrides fields, e.g. { elite: true, twist: 'swift' }. */
export function addEnemy(s, kind, x, y, extra = {}) {
  const boss = Boolean(BOSSES[kind]);
  const c = boss ? BOSSES[kind] : CREATURES[kind];
  const elite = Boolean(extra.elite);
  const hp = c.hp * (boss ? 1 : toughness(depthOf(s)) * (elite ? 4 : 1));
  const e = {
    id: s.nextId++, kind, x, y, r: c.r * (elite ? 1.5 : 1), hp, maxHp: hp, facing: unit(s.hero.x - x, s.hero.y - y),
    flying: c.flying, boss, elite, twist: null, shield: 0, mode: 'chase', flash: 0, burning: 0, slowed: 0,
    burnTick: 0, burnPower: 0, phase: 1, t: 0, cool: boss ? 1.5 : 0.8 + random(s), step: 0, count: 0,
    tx: 0, ty: 0, kx: 0, ky: 0, dirX: 0, dirY: 0, travel: 0, struck: false, rehit: 0, trailHit: 0, dead: false,
    asleep: false, camp: -1,
    ...extra,
  };
  if (e.twist === 'shielded') e.shield = hp * 0.4;
  s.enemies.push(e);
  return e;
}

function countLeft(s) {
  let left = s.enemies.length + s.spawns.length;
  for (let i = s.progress.wave; i < s.waveList.length; i++) left += s.waveList[i].length;
  s.progress.left = left;
}

// ---------------------------------------------------------------- menus

function openOffer(s, offer) {
  s.resume = s.status === 'shop' || s.status === 'reward' ? s.resume : s.status;
  s.offer = offer;
  s.status = offer.type === 'shop' ? 'shop' : 'reward';
  emit(s, 'offer', { offer });
}

const charmText = (id, lvl) => CHARMS[id].levels?.[lvl - 1] ?? CHARMS[id].text;

function charmAllowed(s, id) {
  const c = CHARMS[id];
  if (level(s, id) >= c.max) return false;
  if (c.group === 'flight') return level(s, 'wings') > 0;
  if (id === 'glass') return s.hero.maxHp > 2;
  return true;
}

// How likely a charm is to turn up: rarer ones less, owned ones and good partners a little more.
function charmWeight(s, id, lucky) {
  const rarity = RARITIES[CHARMS[id].rarity];
  let w = (lucky ? rarity.lucky : rarity.weight) * (level(s, id) ? 1.5 : 1);
  if (id === 'wings') return w * (level(s, id) ? 1.3 : 2.6);
  if (CHARMS[id].group === 'flight') w *= 1.8;
  if (id === 'tailwind' && (level(s, 'slipstream') || level(s, 'momentum'))) w *= 1.6;
  if ((id === 'slipstream' || id === 'momentum') && level(s, 'tailwind')) w *= 1.6;
  if (id === 'galestep' && level(s, 'secondwind')) w *= 1.6;
  if (id === 'secondwind' && level(s, 'galestep')) w *= 1.6;
  if (id === 'keeneye' && level(s, 'quickhands')) w *= 1.4;
  return w;
}

function drawCharms(s, n, lucky) {
  const pool = Object.keys(CHARMS).filter((id) => charmAllowed(s, id));
  const out = [];
  while (out.length < n && pool.length) {
    let roll = random(s) * pool.reduce((sum, id) => sum + charmWeight(s, id, lucky), 0);
    let i = 0;
    while (i < pool.length - 1 && (roll -= charmWeight(s, pool[i], lucky)) > 0) i++;
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

const charmChoice = (s, id) =>
  ({ ...choice('charm', id, CHARMS[id].name, charmText(id, level(s, id) + 1), level(s, id) + 1), rarity: CHARMS[id].rarity });

// Charms are found, one at a time and as luck has it. Only a Choice island and a boss let the hero pick.
function findCharm(s, lucky) {
  const ids = drawCharms(s, 1, lucky);
  if (ids.length) openOffer(s, { type: 'charm', title: 'You found a charm', found: true, canSkip: false, choices: [charmChoice(s, ids[0])] });
}

function offerCharms(s, lucky) {
  const ids = drawCharms(s, 3, lucky);
  if (ids.length) openOffer(s, { type: 'charm', title: 'Choose a charm', canSkip: false, choices: ids.map((id) => charmChoice(s, id)) });
}

function findHone(s) {
  const { id, level: lvl } = s.hero.weapon;
  if (lvl >= 3) return findCharm(s, false);
  const choices = [choice('upgrade', id, WEAPONS[id].name, WEAPONS[id].levels[lvl].text, lvl + 1)];
  openOffer(s, { type: 'hone', title: 'Weapon honed', found: true, canSkip: false, choices });
}

// Another weapon at the level of the one in hand, to take or leave.
function findWeapon(s) {
  const lvl = s.hero.weapon.level;
  const others = Object.keys(WEAPONS).filter((w) => w !== s.hero.weapon.id);
  const id = others[randInt(s, others.length)];
  const choices = [choice('weapon', id, WEAPONS[id].name, WEAPONS[id].levels[lvl - 1].text, lvl)];
  openOffer(s, { type: 'hone', title: 'You found a weapon', found: true, canSkip: true, choices });
}

function openChest(s, lucky) {
  if (random(s) < 0.2) findWeapon(s);
  else findCharm(s, lucky);
}

function takeCharm(s, id) {
  const h = s.hero;
  h.charms[id] = level(s, id) + 1;
  if (id === 'stoutheart') {
    h.maxHp++;
    heal(s, 1);
  } else if (id === 'glass') {
    h.maxHp--;
    h.hp = Math.min(h.hp, h.maxHp);
  } else if (id === 'secondwind') {
    h.dashMax++;
    h.dashCharges++;
  } else if (id === 'aegis') {
    h.aegis = true;
  } else if (id === 'wings') {
    h.airLeft = flightTime(s);
    setAir(s);
  }
  emit(s, 'pick', { kind: 'charm', id, level: h.charms[id] });
}

function takeWeapon(s, kind, id, lvl) {
  s.hero.weapon = { id, level: lvl };
  s.shots = s.shots.filter((b) => b.hostile);
  s.gourds = [];
  s.blades = [];
  s.cool = 0.3;
  emit(s, 'pick', { kind, id, level: lvl });
}

export function choose(s, index) {
  const offer = s.offer;
  if (!offer) return [];
  const pick = offer.choices[index];
  if (!pick && !(index === -1 && offer.canSkip)) return [];
  if (pick && pick.price > s.hero.motes) return [];
  s.events = [];
  s.offer = null;
  if (offer.type === 'weapon') {
    takeWeapon(s, 'weapon', pick.id, 1);
    startIsland(s, 'charm');
  } else {
    s.status = s.resume;
    if (pick) {
      const stall = s.stalls[offer.stall];
      s.hero.motes -= pick.price;
      if (stall) stall.sold = true;
      if (pick.kind === 'charm') takeCharm(s, pick.id);
      else if (pick.kind === 'weapon' || pick.kind === 'upgrade') takeWeapon(s, pick.kind, pick.id, pick.level);
      else if (pick.kind === 'hone') takeWeapon(s, 'upgrade', s.hero.weapon.id, s.hero.weapon.level + 1);
      else {
        emit(s, 'pick', { kind: 'heart', id: 'heart', level: 1 });
        heal(s, 2);
      }
    }
  }
  return takeEvents(s);
}

function takeEvents(s) {
  const out = s.events;
  s.events = [];
  return out;
}

// ---------------------------------------------------------------- shops and gates

function stockStalls(s, spots) {
  // A weapon that cannot be sharpened further leaves room for a third charm.
  const lvl = s.hero.weapon.level;
  const charms = drawCharms(s, lvl < 3 ? 2 : 3, false);
  const goods = [
    { item: 'heart', id: null, name: SHOP.heart.name, text: SHOP.heart.text, level: 1, price: SHOP.heart.price },
    ...charms.map((id) => ({
      item: 'charm', id, name: CHARMS[id].name, text: charmText(id, level(s, id) + 1), level: level(s, id) + 1,
      rarity: CHARMS[id].rarity, price: RARITIES[CHARMS[id].rarity].price,
    })),
  ];
  if (lvl < 3) goods.push({ item: 'hone', id: null, name: SHOP.hone.name, text: SHOP.hone.text, level: lvl + 1, price: SHOP.hone.price });
  return goods.map((g, i) => ({ ...g, x: spots[i].x, y: spots[i].y, r: 0.6, sold: false, armed: true }));
}

function openGates(s) {
  const p = s.progress;
  const spots = s.map.gateSpots;
  const rewards = [];
  if (p.island === ISLANDS_PER_SKY - 1) {
    rewards.push('boss');
  } else {
    const pool = Object.keys(REWARDS).filter((k) => REWARDS[k].weight && !(k === 'peddler' && p.reward === 'peddler')
      && !(k === 'hone' && s.hero.weapon.level >= 3));
    for (let i = 0; i < 2; i++) {
      let roll = random(s) * pool.reduce((sum, k) => sum + REWARDS[k].weight, 0);
      let j = 0;
      while (j < pool.length - 1 && (roll -= REWARDS[pool[j]].weight) > 0) j++;
      rewards.push(pool.splice(j, 1)[0]);
    }
  }
  rewards.forEach((reward, i) => {
    const at = spots[i % spots.length];
    s.gates.push({ x: at.x, y: at.y, r: 0.7, reward, open: 0, armed: false });
    emit(s, 'gateOpen', { x: at.x, y: at.y, reward });
  });
}

function updateGatesAndStalls(s) {
  const h = s.hero;
  for (const g of s.gates) {
    g.open = Math.min(1, g.open + DT / 0.6);
    const touching = dist(g, h) < g.r;
    // A gate that opens under the hero waits for them to step off it first.
    if (!g.armed) g.armed = g.open >= 1 && !touching;
    else if (touching && s.status === 'cleared') {
      const p = s.progress;
      emit(s, 'gate', { reward: g.reward });
      if (++p.island > ISLANDS_PER_SKY) {
        p.island = 0;
        p.sky++;
      }
      startIsland(s, g.reward);
      return;
    }
  }
  for (let i = 0; i < s.stalls.length; i++) {
    const stall = s.stalls[i];
    const touching = dist(stall, h) < stall.r + h.r;
    if (!touching) stall.armed = true;
    else if (stall.armed && !stall.sold && !h.flying && s.status === 'cleared') {
      stall.armed = false;
      const c = choice(stall.item, stall.id ?? stall.item, stall.name, stall.text, stall.level, stall.price, h.motes >= stall.price);
      if (stall.rarity) c.rarity = stall.rarity;
      openOffer(s, { type: 'shop', title: 'Peddler', canSkip: true, choices: [c], stall: i });
    }
  }
}

function checkClear(s) {
  const p = s.progress;
  if (s.status !== 'play') return;
  if (s.clearWait > 0) {
    s.clearWait -= DT;
    if (s.clearWait > 0) return;
    s.status = 'cleared';
    if (p.reward === 'boss' && p.sky === SKIES.length - 1) {
      s.status = 'won';
      updateScore(s);
      emit(s, 'won', { score: s.score });
      return;
    }
    openGates(s);
    if (p.reward === 'feast') {
      heal(s, 2);
      addMotes(s, 15);
    } else if (p.reward === 'hone') {
      findHone(s);
    } else if (p.reward === 'elite') {
      // The elite's chest is the prize.
      addMotes(s, 25);
    } else if (p.reward === 'boss') {
      heal(s, 2);
      offerCharms(s, true);
    } else if (p.reward === 'pick') {
      offerCharms(s, false);
    } else if (p.reward !== 'peddler') {
      findCharm(s, false);
    }
    return;
  }
  if (!s.waveList.length || p.wave < s.waveList.length || s.enemies.length || s.spawns.length) return;
  s.clearWait = CLEAR_PAUSE;
  s.stats.islands++;
  s.telegraphs = [];
  s.shots = s.shots.filter((b) => !b.hostile);
  for (const m of s.pickups) if (!m.cache) m.pulled = true;
  emit(s, 'cleared', { sky: p.sky, island: p.island });
}

// ---------------------------------------------------------------- hero

const flightTime = (s) => [0, 1.6, 3.5, 0][level(s, 'wings')];

function setAir(s) {
  const h = s.hero;
  h.unlimited = level(s, 'wings') === 3;
  h.airMax = h.flying ? h.airMax : flightTime(s) || 3;
  h.air = h.unlimited ? 1 : clamp(h.airLeft / h.airMax, 0, 1);
}

function heal(s, n) {
  const h = s.hero;
  const amount = Math.min(n, h.maxHp - h.hp);
  if (amount <= 0) return;
  h.hp += amount;
  emit(s, 'heal', { amount, hp: h.hp });
}

function addMotes(s, n) {
  s.hero.motes += n;
  s.stats.motes += n;
}

function loseHearts(s, amount, by) {
  const h = s.hero;
  amount = Math.min(amount, h.hp);
  h.hp -= amount;
  h.invuln = HERO.invuln;
  h.flash = 0.3;
  s.stats.damage += amount;
  emit(s, 'heroHurt', { amount, hp: h.hp, by });
  if (h.hp <= 0 && level(s, 'phoenix') && !h.risen) {
    h.risen = true;
    h.hp = Math.min(3, h.maxHp);
    h.invuln = 2;
    emit(s, 'revive', { hp: h.hp });
    blast(s, h.x, h.y, 3.5, 10, 'static', 9);
  }
  if (h.hp <= 0) {
    s.status = 'dead';
    s.offer = null;
    emit(s, 'dead', { by });
  }
}

// An attack reaches the hero. Returns false if invulnerability let it pass.
function hurtHero(s, amount, by) {
  const h = s.hero;
  if (s.status === 'dead' || h.invuln > 0 || h.dashing) return false;
  if (h.aegis) {
    h.aegis = false;
    h.invuln = HERO.invuln;
    emit(s, 'heroBlock', { x: h.x, y: h.y });
    return true;
  }
  loseHearts(s, amount, by);
  const zap = level(s, 'static');
  if (zap && s.status !== 'dead') blast(s, h.x, h.y, 3, 6 * zap, 'static', 7);
  return true;
}

function liftOff(s, seconds, source) {
  const h = s.hero;
  if (!h.flying) {
    h.flying = true;
    h.flightAge = 0;
    s.stats.flights++;
    emit(s, 'liftoff', { x: h.x, y: h.y, source });
  }
  h.airLeft = Math.max(h.airLeft, seconds);
  h.airMax = Math.max(flightTime(s), seconds);
}

function endFlight(s) {
  const h = s.hero;
  h.flying = false;
  h.pushTime = 0;
  const under = tileAt(s.map, h.x, h.y);
  if (under === 'void' || under === 'rock') {
    const from = { x: h.x, y: h.y };
    h.x = h.lastGround.x;
    h.y = h.lastGround.y;
    h.airLeft = 0;
    emit(s, 'sweptBack', { from, to: { x: h.x, y: h.y } });
    loseHearts(s, 1, 'fall');
    return;
  }
  pushOut(s.map, h, h.r, false);
  emit(s, 'land', { x: h.x, y: h.y });
  if (level(s, 'divebomb')) blast(s, h.x, h.y, 2.4, 9, 'divebomb', 9);
}

function startDash(s, dx, dy) {
  const h = s.hero;
  h.dashCharges--;
  h.dashing = true;
  h.dashTime = HERO.dashTime;
  h.dashDir = unit(dx, dy);
  h.galed.length = 0;
  const length = speed(s) * HERO.dashSpeed * HERO.dashTime;
  h.dashLeft = length;
  h.dashOver = false;
  if (!h.flying) {
    // Sky can be dashed across only when the dash comes down on solid ground beyond it.
    let landing = 0;
    let crossed = false;
    let over = false;
    for (let d = 0.1; d <= length + 1e-9; d += 0.1) {
      const x = h.x + h.dashDir.x * d;
      const y = h.y + h.dashDir.y * d;
      if (!circleFree(s.map, x, y, h.r, true)) break;
      if (tileAt(s.map, x, y) === 'void') over = true;
      else if (circleFree(s.map, x, y, h.r, false)) {
        landing = d;
        crossed = over;
      }
    }
    if (crossed) {
      h.dashOver = true;
      h.dashLeft = landing;
    }
  }
  emit(s, 'dash', { x: h.x, y: h.y, dx: h.dashDir.x, dy: h.dashDir.y });
}

const speed = (s) => HERO.speed * (1 + 0.15 * level(s, 'tailwind'));

function updateHero(s, input) {
  const h = s.hero;
  let mx = input.mx || 0;
  let my = input.my || 0;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  h.moving = len > 0.15;
  if (h.moving) {
    h.facing.x = mx / Math.min(len, 1);
    h.facing.y = my / Math.min(len, 1);
    h.moveTime += DT;
    h.stillTime = 0;
  } else {
    mx = 0;
    my = 0;
    h.stillTime += DT;
    if (h.stillTime > 0.15) h.moveTime = 0;
  }
  h.momentum = level(s, 'momentum') ? Math.min(1, h.moveTime / 2) : 0;
  h.invuln = Math.max(0, h.invuln - DT);
  h.flash = Math.max(0, h.flash - DT);
  h.thornCool = Math.max(0, h.thornCool - DT);

  if (h.dashCharges < h.dashMax) {
    h.dashRecharge += DT / HERO.dashRecharge;
    if (h.dashRecharge >= 1) {
      h.dashCharges++;
      h.dashRecharge = h.dashCharges < h.dashMax ? 0 : 1;
    }
  }
  if (input.dash && !h.dashing && h.dashCharges > 0) {
    if (h.dashCharges === h.dashMax) h.dashRecharge = 0;
    startDash(s, h.moving ? mx : h.facing.x, h.moving ? my : h.facing.y);
  }

  const startX = h.x;
  const startY = h.y;
  if (h.dashing) {
    const step = Math.min(h.dashLeft, speed(s) * HERO.dashSpeed * DT);
    moveCircle(s.map, h, h.dashDir.x * step, h.dashDir.y * step, h.r, h.flying || h.dashOver);
    h.dashLeft -= step;
    h.dashTime -= DT;
    if (h.dashTime <= 0 || h.dashLeft <= 1e-6) {
      h.dashing = false;
      h.dashTime = 0;
      h.dashOver = false;
      if (!h.flying) pushOut(s.map, h, h.r, false);
    }
  } else if (h.moving) {
    const v = speed(s) * (h.flying ? 1.15 : 1) * DT;
    // Holding the stick against open sky for a moment takes off.
    const push = unit(mx, my);
    const wings = level(s, 'wings');
    if (!h.flying && wings && tileAt(s.map, h.x + push.x * (h.r + 0.15), h.y + push.y * (h.r + 0.15)) === 'void') {
      h.pushTime += DT;
      if (h.pushTime >= 0.12 && (wings === 3 || h.airLeft >= 0.6)) liftOff(s, wings === 3 ? 1 : h.airLeft, 'wings');
    } else {
      h.pushTime = 0;
    }
    moveCircle(s.map, h, mx * v, my * v, h.r, h.flying);
  }
  h.vx = (h.x - startX) / DT;
  h.vy = (h.y - startY) / DT;

  for (const vent of s.vents) {
    vent.ready = Math.min(1, vent.ready + DT / 6);
    if (vent.ready >= 1 && !h.unlimited && dist(vent, h) < 0.6) {
      vent.ready = 0;
      liftOff(s, 3, 'vent');
    }
  }

  if (h.flying) {
    h.flightAge += DT;
    if (!h.unlimited) h.airLeft -= DT;
    if (!h.dashing) {
      // Letting go of the stick over ground sets down; otherwise flight runs until the meter does.
      const down = h.stillTime > 0.3 && h.flightAge > 0.6 && circleFree(s.map, h.x, h.y, h.r, false);
      if ((!h.unlimited && h.airLeft <= 0) || down) endFlight(s);
    }
  } else {
    const full = flightTime(s);
    h.airLeft = Math.min(full, h.airLeft + (full * DT) / 0.8);
    const under = tileAt(s.map, h.x, h.y);
    if (under === 'ground' && !h.dashing && circleFree(s.map, h.x, h.y, h.r, false)) {
      h.lastGround.x = h.x;
      h.lastGround.y = h.y;
    }
    if (under === 'thorn' && h.thornCool <= 0 && hurtHero(s, 1, 'thorn')) h.thornCool = 0.8;
  }
  h.height = clamp(h.height + (h.flying ? DT : -DT) / 0.18, 0, 1);
  setAir(s);
}

// ---------------------------------------------------------------- damage

function damageMultiplier(s) {
  const h = s.hero;
  return 1 + 0.25 * level(s, 'heavy') + 0.5 * level(s, 'glass') + 0.5 * level(s, 'sunforged') + 0.6 * h.momentum
    + (h.flying ? 0.4 * level(s, 'skyborn') : 0);
}

// (sx,sy) is where the blow comes from, which matters to armour. Burning ticks skip crits and armour.
function damageEnemy(s, e, base, sx, sy, source) {
  if (e.dead) return;
  if (e.asleep) wakeCamp(s, e.camp);
  let amount = base * damageMultiplier(s);
  let crit = false;
  if (source !== 'burn') {
    if (random(s) < 0.15 * level(s, 'keeneye')) {
      crit = true;
      amount *= 2;
    }
    if (e.kind === 'shellback') {
      const from = unit(sx - e.x, sy - e.y);
      if (from.x * e.facing.x + from.y * e.facing.y > 0.35) amount *= 0.45;
    }
    if (level(s, 'kindle')) {
      e.burning = 2;
      e.burnPower = level(s, 'kindle');
    }
    if (level(s, 'frostbite')) e.slowed = 1.5;
  }
  if (e.shield > 0) {
    const soaked = Math.min(e.shield, amount);
    e.shield -= soaked;
    e.hp -= amount - soaked;
  } else {
    e.hp -= amount;
  }
  e.flash = 0.12;
  const killed = e.hp <= 1e-6;
  emit(s, 'hit', { id: e.id, x: e.x, y: e.y, amount: Math.max(1, Math.round(amount)), crit, killed, source });
  if (e.boss && !killed && e.phase === 1 && e.hp < e.maxHp / 2) {
    e.phase = 2;
    emit(s, 'bossPhase', { id: e.id, kind: e.kind, phase: 2 });
  }
  if (killed) kill(s, e);
}

function kill(s, e) {
  const h = s.hero;
  e.hp = 0;
  e.dead = true;
  emit(s, 'enemyDie', { id: e.id, kind: e.kind, x: e.x, y: e.y, elite: e.elite, boss: e.boss });
  s.stats.kills++;
  s.telegraphs = s.telegraphs.filter((t) => t.owner !== e.id);
  if (level(s, 'leech') && ++h.leech >= 15) {
    h.leech = 0;
    heal(s, 1);
  }
  const spot = circleFree(s.map, e.x, e.y, 0.2, false) ? e : h.lastGround;
  if (e.boss) {
    for (let i = 0; i < 10; i++) drop(s, 'mote', spot.x + random(s) - 0.5, spot.y + random(s) - 0.5, 3);
    // The keeper's helpers scatter with it.
    s.spawns = [];
    for (const other of s.enemies) {
      if (other.dead) continue;
      other.dead = true;
      emit(s, 'enemyDie', { id: other.id, kind: other.kind, x: other.x, y: other.y, elite: false, boss: false });
    }
    s.shots = s.shots.filter((b) => !b.hostile);
    s.telegraphs = [];
    return;
  }
  const c = CREATURES[e.kind];
  // An elite carries a lucky chest; now and then anything else drops a plain one.
  if (e.elite) drop(s, 'chest', spot.x, spot.y, 2);
  else if (!c.flying && c.from < 99 && random(s) < 0.012) drop(s, 'chest', spot.x, spot.y, 1);
  if (e.elite) drop(s, 'mote', spot.x, spot.y, 10);
  else if (c.cost > 1) drop(s, 'mote', spot.x, spot.y, Math.ceil(c.cost / 2));
  else if (random(s) < 0.5) drop(s, 'mote', spot.x, spot.y, 1);
  if (random(s) < 0.008) drop(s, 'heart', spot.x, spot.y, 1);
  if (e.kind === 'splitter') {
    const count = e.elite ? 4 : 2;
    for (let i = 0; i < count; i++) spill(s, 'splitling', e, i, count);
  }
  if (e.twist === 'splitting') for (let i = 0; i < 3; i++) spill(s, e.kind, e, i, 3);
  if (e.twist === 'bursting') telegraph(s, { shape: 'ring', attack: 'deathring', owner: -e.id, by: e.kind, x: e.x, y: e.y, r: 2, inner: 0.4, dur: 0.7 });
}

// Children of a burst creature, thrown outward from where it stood.
function spill(s, kind, from, i, n) {
  if (s.enemies.length >= MAX_ENEMIES + 8) return;
  const a = (i / n) * Math.PI * 2;
  const child = addEnemy(s, kind, from.x, from.y, { kx: Math.cos(a) * 6, ky: Math.sin(a) * 6, cool: 0.8 });
  emit(s, 'spawn', { id: child.id, kind, x: child.x, y: child.y, elite: false });
}

function knock(e, fromX, fromY, force) {
  if (e.boss) return;
  const d = unit(e.x - fromX, e.y - fromY);
  const f = e.elite ? force * 0.4 : force;
  e.kx = d.x * f;
  e.ky = d.y * f;
}

// Hurt every foe in a circle.
function blast(s, x, y, radius, damage, kind, push) {
  emit(s, 'explode', { x, y, r: radius, kind });
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || Math.hypot(e.x - x, e.y - y) > radius + e.r) continue;
    knock(e, x, y, push);
    damageEnemy(s, e, damage, x, y, kind);
  }
}

// ---------------------------------------------------------------- weapons

function nearest(s, x, y, range, skip) {
  let best = null;
  let bestD = range;
  for (const e of s.enemies) {
    if (e.dead || skip?.includes(e.id)) continue;
    const d = Math.hypot(e.x - x, e.y - y) - e.r;
    if (d <= bestD && clearPath(s.map, x, y, e.x, e.y, false)) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

function fireShot(s, kind, dx, dy, shotSpeed, extra) {
  const h = s.hero;
  s.shots.push({
    id: s.nextId++, hostile: false, kind, x: h.x, y: h.y, vx: dx * shotSpeed, vy: dy * shotSpeed,
    r: 0.18, damage: 0, pierce: 0, hitIds: [], returning: false, out: 0, range: 0, back: 1, speed: shotSpeed, echo: false, ...extra,
  });
}

// Attack once. Returns false when there is nothing to do, so the weapon stays ready.
function attack(s, echo) {
  const h = s.hero;
  const { id, level: lvl } = h.weapon;
  const w = WEAPONS[id].levels[lvl - 1];
  let aim;
  if (id === 'lance') {
    if (!h.moving || !s.enemies.length) return false;
    aim = { x: h.facing.x, y: h.facing.y };
    const a = unit(aim.x, aim.y);
    for (const side of lvl === 3 ? [1, -1] : [1]) {
      fireShot(s, 'lance', a.x * side, a.y * side, 17, { r: w.width, damage: w.damage, pierce: 99, range: w.range });
    }
    aim = a;
  } else {
    if (id === 'gullwing' && !echo && s.shots.some((b) => b.kind === 'gullwing' && !b.echo)) return false;
    const target = nearest(s, h.x, h.y, w.range);
    if (!target) return false;
    aim = unit(target.x - h.x, target.y - h.y);
    const angle = Math.atan2(aim.y, aim.x);
    if (id === 'sling') {
      for (const off of [[0], [-0.06, 0.06], [0, -0.17, 0.17]][lvl - 1]) {
        const a = angle + off;
        fireShot(s, 'pebble', Math.cos(a), Math.sin(a), 13, { damage: w.damage, pierce: w.pierce, range: w.range + 1 });
      }
    } else if (id === 'gullwing') {
      // The first flies true; a second goes wide to sweep the crowd.
      for (let i = 0; i < w.count; i++) {
        const a = angle + i * 0.5;
        fireShot(s, 'gullwing', Math.cos(a), Math.sin(a), w.speed, { r: w.r, damage: w.damage, pierce: 99, range: w.range, back: w.back, echo });
      }
    } else if (id === 'gourd') {
      lob(s, h.x, h.y, target.x, target.y, w.flight, w.radius, w.damage, w.split);
    } else {
      strike(s, target, w);
    }
  }
  emit(s, 'shoot', { weapon: id, x: h.x, y: h.y, dx: aim.x, dy: aim.y, echo });
  return true;
}

function lob(s, sx, sy, tx, ty, t, radius, damage, split) {
  s.gourds.push({ id: s.nextId++, x: sx, y: sy, sx, sy, tx, ty, progress: 0, dur: t, radius, damage, split, small: radius < 1.2 });
}

// Storm Rod: hit the target, then leap to the closest foe not yet struck.
function strike(s, target, w) {
  const h = s.hero;
  const points = [{ x: h.x, y: h.y }];
  const struck = [];
  let at = h;
  let e = target;
  for (let i = 0; e && i <= w.jumps; i++) {
    points.push({ x: e.x, y: e.y });
    struck.push(e.id);
    damageEnemy(s, e, w.damage, at.x, at.y, 'weapon');
    at = e;
    e = nearest(s, at.x, at.y, 3.8, struck);
  }
  emit(s, 'lightning', { points });
}

function updateWeapons(s) {
  const h = s.hero;
  if (!h.weapon) return;
  const haste = 1 + 0.2 * level(s, 'quickhands') + 0.3 * level(s, 'sunforged');
  const { id, level: lvl } = h.weapon;
  const w = WEAPONS[id].levels[lvl - 1];
  if (id === 'blades') {
    updateBlades(s, w, haste);
    return;
  }
  s.cool -= DT;
  if (s.echo > 0) {
    s.echo -= DT;
    if (s.echo <= 0) attack(s, true);
  }
  if (s.cool <= 0 && attack(s, false)) {
    s.cool = w.cooldown / haste;
    if (random(s) < 0.2 * level(s, 'echo')) s.echo = 0.12;
  }
}

function updateTempest(s) {
  if (!level(s, 'tempest') || s.status !== 'play') return;
  s.tempest -= DT;
  if (s.tempest > 0) return;
  const h = s.hero;
  const points = [{ x: h.x, y: h.y }];
  const struck = [];
  for (let i = 0; i < 3; i++) {
    const e = nearest(s, h.x, h.y, 7, struck);
    if (!e || e.asleep) break;
    struck.push(e.id);
    points.push({ x: e.x, y: e.y }, { x: h.x, y: h.y });
    damageEnemy(s, e, 9, h.x, h.y, 'tempest');
  }
  if (!struck.length) return;
  s.tempest = 3;
  emit(s, 'lightning', { points: points.slice(0, -1) });
}

function updateBlades(s, w, haste) {
  const h = s.hero;
  s.bladeAngle = (s.bladeAngle + w.spin * DT * (1 + (haste - 1) / 2)) % (Math.PI * 2);
  while (s.blades.length < w.count) s.blades.push({ x: 0, y: 0, r: 0.45 });
  s.blades.length = w.count;
  for (let i = 0; i < w.count; i++) {
    const b = s.blades[i];
    const a = s.bladeAngle + (i / w.count) * Math.PI * 2;
    b.x = h.x + Math.cos(a) * w.orbit;
    b.y = h.y + Math.sin(a) * w.orbit;
    for (const shot of s.shots) {
      if (shot.hostile && !shot.gone && Math.hypot(shot.x - b.x, shot.y - b.y) < shot.r + b.r) {
        shot.gone = true;
        emit(s, 'fizzle', { x: shot.x, y: shot.y });
      }
    }
  }
  // Everything from the hero out to the blade tips is being swept, so foes pressed close are cut too.
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || e.rehit > 0) continue;
    const near = e.r + 0.45;
    if (Math.hypot(e.x - h.x, e.y - h.y) > w.orbit + near) continue;
    const touching = Math.hypot(e.x - h.x, e.y - h.y) < w.orbit || s.blades.some((b) => Math.hypot(e.x - b.x, e.y - b.y) < near);
    if (!touching) continue;
    e.rehit = w.rehit / haste;
    knock(e, h.x, h.y, 3);
    const echoed = random(s) < 0.2 * level(s, 'echo');
    emit(s, 'shoot', { weapon: 'blades', x: e.x, y: e.y, dx: 0, dy: 0, echo: echoed });
    damageEnemy(s, e, w.damage, h.x, h.y, 'weapon');
    if (echoed) damageEnemy(s, e, w.damage, h.x, h.y, 'weapon');
  }
}

// ---------------------------------------------------------------- shots, gourds, trails

function updateShots(s) {
  const h = s.hero;
  const shots = s.shots;
  let kept = 0;
  const n = shots.length;
  for (let i = 0; i < n; i++) {
    const b = shots[i];
    if (!b.gone) {
      if (b.hostile) updateHostileShot(s, b);
      else updateFriendlyShot(s, b, h);
    }
    if (!b.gone) shots[kept++] = b;
  }
  shots.length = kept;
}

function updateHostileShot(s, b) {
  const h = s.hero;
  if (b.homing) {
    const want = unit(h.x - b.x, h.y - b.y);
    const v = unit(b.vx + want.x * 0.12, b.vy + want.y * 0.12);
    b.vx = v.x * b.homing;
    b.vy = v.y * b.homing;
  }
  b.x += b.vx * DT;
  b.y += b.vy * DT;
  b.life -= DT;
  const rock = tileAt(s.map, b.x, b.y) === 'rock';
  if (rock) emit(s, 'fizzle', { x: b.x, y: b.y });
  if (rock || b.life <= 0 || b.x < 0 || b.y < 0 || b.x > s.map.w || b.y > s.map.h) b.gone = true;
  else if (Math.hypot(b.x - h.x, b.y - h.y) < b.r + h.r * 0.8 && hurtHero(s, b.damage, b.by)) b.gone = true;
}

function updateFriendlyShot(s, b, h) {
  if (b.returning) {
    const home = unit(h.x - b.x, h.y - b.y);
    b.vx = home.x * b.speed * 1.15;
    b.vy = home.y * b.speed * 1.15;
  }
  const step = Math.hypot(b.vx, b.vy) * DT;
  b.x += b.vx * DT;
  b.y += b.vy * DT;
  b.out += step;
  if (b.returning) {
    // The way home passes over rock, so a thrown blade is never lost.
    if (Math.hypot(b.x - h.x, b.y - h.y) < h.r + 0.3) {
      b.gone = true;
      return;
    }
  } else {
    const rock = tileAt(s.map, b.x, b.y) === 'rock';
    if (rock || b.out >= b.range) {
      if (b.kind === 'gullwing') {
        b.returning = true;
        b.hitIds.length = 0;
      } else {
        if (rock) emit(s, 'fizzle', { x: b.x, y: b.y });
        b.gone = true;
        return;
      }
    }
  }
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || Math.abs(e.x - b.x) > e.r + b.r || Math.hypot(e.x - b.x, e.y - b.y) > e.r + b.r || b.hitIds.includes(e.id)) continue;
    b.hitIds.push(e.id);
    damageEnemy(s, e, b.returning ? b.damage * b.back : b.damage, b.x - b.vx * 0.1, b.y - b.vy * 0.1, 'weapon');
    if (b.pierce-- <= 0) {
      b.gone = true;
      return;
    }
  }
}

function updateGourds(s) {
  const n = s.gourds.length;
  let kept = 0;
  for (let i = 0; i < n; i++) {
    const g = s.gourds[i];
    g.progress = Math.min(1, g.progress + DT / g.dur);
    g.x = g.sx + (g.tx - g.sx) * g.progress;
    g.y = g.sy + (g.ty - g.sy) * g.progress;
    if (g.progress < 1) continue;
    blast(s, g.tx, g.ty, g.radius, g.damage, 'gourd', 4);
    for (let k = 0; k < g.split; k++) {
      const a = random(s) + (k / g.split) * Math.PI * 2;
      lob(s, g.tx, g.ty, g.tx + Math.cos(a) * 2.2, g.ty + Math.sin(a) * 2.2, 0.3, 1.1, g.damage * 0.45, 0);
    }
  }
  for (const g of s.gourds) if (g.progress < 1) s.gourds[kept++] = g;
  s.gourds.length = kept;
}

function updateTrails(s) {
  const h = s.hero;
  const slip = level(s, 'slipstream');
  if (slip && h.moving) {
    s.trailWait -= DT;
    if (s.trailWait <= 0) {
      s.trailWait = 0.1;
      s.trails.push({ x: h.x, y: h.y, r: 0.5, life: 1, dur: 0.5 + slip * 0.35 });
    }
  }
  if (!s.trails.length) return;
  let kept = 0;
  for (const t of s.trails) {
    t.life -= DT / t.dur;
    if (t.life > 0) s.trails[kept++] = t;
  }
  s.trails.length = kept;
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || e.trailHit > 0) continue;
    for (const t of s.trails) {
      if (Math.abs(t.x - e.x) < t.r + e.r && Math.hypot(t.x - e.x, t.y - e.y) < t.r + e.r) {
        e.trailHit = 0.45;
        damageEnemy(s, e, 1.5 + slip, t.x, t.y, 'trail');
        break;
      }
    }
  }
}

function galeStep(s) {
  const h = s.hero;
  if (!h.dashing || !level(s, 'galestep')) return;
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || h.galed.includes(e.id) || Math.hypot(e.x - h.x, e.y - h.y) > e.r + 0.8) continue;
    h.galed.push(e.id);
    knock(e, h.x, h.y, 10);
    damageEnemy(s, e, 8, h.x, h.y, 'gale');
  }
}

// ---------------------------------------------------------------- telegraphs and hostile fire

function telegraph(s, t) {
  const full = { id: s.nextId++, progress: 0, damage: 1, ...t };
  s.telegraphs.push(full);
  emit(s, 'telegraph', { id: full.id, shape: full.shape, attack: full.attack, x: full.x, y: full.y });
  return full;
}

function enemyShot(s, kind, x, y, angle, shotSpeed, by, extra) {
  if (s.shots.length > 140) return;
  s.shots.push({
    id: s.nextId++, hostile: true, kind, x, y, vx: Math.cos(angle) * shotSpeed, vy: Math.sin(angle) * shotSpeed,
    r: 0.22, damage: 1, life: 6, by, homing: 0, returning: false, ...extra,
  });
}

function fan(s, kind, e, angle, count, spread, shotSpeed) {
  for (let i = 0; i < count; i++) enemyShot(s, kind, e.x, e.y, angle + (i - (count - 1) / 2) * spread, shotSpeed, e.kind);
}

function inLine(t, x, y, pad) {
  const dx = t.x2 - t.x;
  const dy = t.y2 - t.y;
  const along = clamp(((x - t.x) * dx + (y - t.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - t.x - dx * along, y - t.y - dy * along) < t.width / 2 + pad;
}

function updateTelegraphs(s) {
  const h = s.hero;
  const list = s.telegraphs;
  const n = list.length;
  const due = [];
  for (let i = 0; i < n; i++) {
    const t = list[i];
    t.progress = Math.min(1, t.progress + DT / t.dur);
    if (t.progress >= 1) due.push(t);
  }
  if (!due.length) return;
  s.telegraphs = list.filter((t) => t.progress < 1);
  for (const t of due) {
    const e = s.enemies.find((m) => m.id === t.owner && !m.dead);
    // An owner struck down this very tick takes its attack with it. Death rings have no owner.
    if (!e && t.owner > 0) continue;
    const by = e?.kind ?? t.by;
    const inCircle = () => Math.hypot(h.x - t.x, h.y - t.y) < t.r + h.r * 0.6;
    switch (t.attack) {
      case 'bite':
        if (!h.flying && inCircle()) hurtHero(s, t.damage, by);
        if (e) rest(e, 0.6, 0.7);
        break;
      case 'blast':
        emit(s, 'explode', { x: t.x, y: t.y, r: t.r, kind: 'blast' });
        if (!h.flying && inCircle()) hurtHero(s, t.damage, by);
        break;
      case 'strike':
      case 'collapse':
        emit(s, 'explode', { x: t.x, y: t.y, r: t.r, kind: 'strike' });
        if (inCircle()) hurtHero(s, t.damage, by);
        break;
      case 'rain':
        if (inLine(t, h.x, h.y, h.r * 0.5)) hurtHero(s, t.damage, by);
        break;
      case 'deathring':
        for (let k = 0; k < 8; k++) enemyShot(s, 'wisp', t.x, t.y, (k / 8) * Math.PI * 2, 3.2, by);
        break;
      case 'spit':
        if (!e) break;
        enemyShot(s, 'seed', e.x, e.y, Math.atan2(t.y2 - t.y, t.x2 - t.x), 5.2 + depthOf(s) * 0.1, by);
        if (e.elite) fan(s, 'seed', e, Math.atan2(t.y2 - t.y, t.x2 - t.x), 2, 0.6, 5);
        rest(e, 0.3, 2);
        break;
      case 'wispring':
        if (!e) break;
        for (let k = 0; k < 8; k++) enemyShot(s, 'wisp', e.x, e.y, (k / 8) * Math.PI * 2 + e.step * 0.4, 3.2, by);
        rest(e, 0.6, 2.4);
        break;
      case 'charge':
      case 'swoop':
      case 'rocswoop':
      case 'blinkdash': {
        if (!e) break;
        const d = unit(t.x2 - e.x, t.y2 - e.y);
        e.mode = t.attack === 'charge' ? 'charge' : 'swoop';
        e.dirX = d.x;
        e.dirY = d.y;
        e.travel = Math.hypot(t.x2 - e.x, t.y2 - e.y);
        e.struck = false;
        break;
      }
      case 'feather':
        if (!e) break;
        fan(s, 'feather', e, Math.atan2(t.y2 - t.y, t.x2 - t.x), e.phase === 2 ? 7 : 5, 0.22, 6);
        if (--e.count > 0) featherAim(s, e);
        else rest(e, 0.4, 0.8);
        break;
      case 'ring': {
        if (!e) break;
        const gap = Math.atan2(h.y - e.y, h.x - e.x) + t.gap;
        for (let k = 0; k < 22; k++) {
          const a = gap + (k / 22) * Math.PI * 2;
          if (k > 1 && k < 21) enemyShot(s, 'eclipse', e.x, e.y, a, t.shotSpeed, by);
        }
        if (--e.count > 0) crownRing(s, e, -t.gap, 3);
        else rest(e, 0.4, 0.9);
        break;
      }
    }
  }
}

// ---------------------------------------------------------------- enemies

// Stand still for a moment, then wait `cool` more before the next attack.
function rest(e, recover, cool) {
  e.mode = 'recover';
  e.t = recover;
  e.cool = cool;
}

function windup(s, e, t) {
  e.mode = 'windup';
  e.t = t.dur;
  telegraph(s, { owner: e.id, ...t });
}

const pace = (e) => (e.twist === 'swift' ? 1.5 : 1) * (e.slowed > 0 ? (e.boss ? 0.8 : 0.55) : 1);

function face(e, x, y, turn) {
  const want = unit(x - e.x, y - e.y);
  if (!turn) {
    e.facing = want;
    return;
  }
  // Slow turners can be circled round.
  const a = Math.atan2(e.facing.y, e.facing.x);
  let d = Math.atan2(want.y, want.x) - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const next = a + clamp(d, -turn * DT, turn * DT);
  e.facing.x = Math.cos(next);
  e.facing.y = Math.sin(next);
}

// Big walkers still have to get down one-tile paths, so terrain sees them as slimmer than blows do.
const girth = (e) => Math.min(e.r, 0.45);

function go(s, e, dx, dy, v) {
  const step = v * pace(e) * DT;
  moveCircle(s.map, e, dx * step, dy * step, girth(e), e.flying);
}

// Head for the hero: straight if the ground allows, else along the flow field.
function approach(s, e, v) {
  const h = s.hero;
  const goal = h.flying ? h.lastGround : h;
  if (e.flying || (dist(e, goal) < 6 && canWalk(s.map, e, goal, girth(e)))) {
    const d = unit(goal.x - e.x, goal.y - e.y);
    go(s, e, d.x, d.y, v);
    return;
  }
  const { w } = s.map;
  const tx = Math.floor(e.x);
  const ty = Math.floor(e.y);
  let best = s.flow[ty * w + tx];
  if (best < 0) best = 32000;
  let bx = -1;
  let by = -1;
  for (let k = 0; k < 8; k++) {
    const [dx, dy] = AROUND[k];
    if (solid(s.map, tx + dx, ty + dy, false) || (k > 3 && (solid(s.map, tx + dx, ty, false) || solid(s.map, tx, ty + dy, false)))) continue;
    const f = s.flow[(ty + dy) * w + tx + dx];
    if (f >= 0 && f < best) {
      best = f;
      bx = tx + dx;
      by = ty + dy;
    }
  }
  if (bx < 0) return;
  const d = unit(bx + 0.5 - e.x, by + 0.5 - e.y);
  go(s, e, d.x, d.y, v);
}

function retreat(s, e, v) {
  const d = unit(e.x - s.hero.x, e.y - s.hero.y);
  go(s, e, d.x, d.y, v);
}

function updateEnemies(s) {
  const h = s.hero;
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead) continue;
    if (e.asleep) {
      if (dist(e, h) < WAKE) wakeCamp(s, e.camp);
      else continue;
    }
    e.flash = Math.max(0, e.flash - DT);
    e.slowed = Math.max(0, e.slowed - DT);
    e.rehit = Math.max(0, e.rehit - DT);
    e.trailHit = Math.max(0, e.trailHit - DT);
    if (e.burning > 0) {
      e.burning = Math.max(0, e.burning - DT);
      e.burnTick += DT;
      if (e.burnTick >= 0.5) {
        e.burnTick = 0;
        damageEnemy(s, e, 0.8 * e.burnPower, e.x, e.y, 'burn');
        if (e.dead) continue;
      }
    }
    if (e.kx || e.ky) {
      moveCircle(s.map, e, e.kx * DT, e.ky * DT, girth(e), e.flying);
      e.kx *= 0.86;
      e.ky *= 0.86;
      if (Math.abs(e.kx) + Math.abs(e.ky) < 0.1) e.kx = e.ky = 0;
    }
    // Deeper creatures attack more often.
    e.cool -= DT * (e.twist === 'swift' ? 1.4 : 1) * (e.slowed > 0 ? 0.7 : 1) * (1 + depthOf(s) * 0.04);
    if (e.mode === 'charge' || e.mode === 'swoop') {
      rush(s, e);
      continue;
    }
    if (e.mode === 'recover') {
      e.t -= DT;
      if (e.t <= 0) e.mode = 'chase';
      continue;
    }
    if (e.mode === 'windup') continue;
    if (e.boss) updateBoss(s, e);
    else behave(s, e, h);
  }
  separate(s);
}

// Charging and swooping: a straight run along the telegraphed line that hurts on contact.
function rush(s, e) {
  const h = s.hero;
  const ram = e.mode === 'charge';
  const v = e.boss ? (e.kind === 'crown' ? 20 : 14) : ram ? 11 : 9.5;
  const step = Math.min(e.travel, v * DT * (e.twist === 'swift' ? 1.3 : 1));
  const x = e.x;
  const y = e.y;
  moveCircle(s.map, e, e.dirX * step, e.dirY * step, e.boss ? 0.3 : girth(e), e.flying);
  e.travel -= step;
  e.facing.x = e.dirX;
  e.facing.y = e.dirY;
  if (!e.struck && !(ram && h.flying) && dist(e, h) < e.r + h.r) {
    e.struck = hurtHero(s, e.boss ? 2 : 1, e.kind);
  }
  if (e.travel <= 1e-6 || Math.hypot(e.x - x, e.y - y) < step * 0.3) {
    if (e.kind === 'crown' && e.count > 0) {
      e.count--;
      crownDash(s, e);
    } else {
      rest(e, ram ? 0.9 : 0.25, ram ? 1.8 : 1.6);
    }
  }
}

function behave(s, e, h) {
  const c = CREATURES[e.kind];
  const d = dist(e, h);
  const quick = e.twist === 'swift' ? 0.75 : 1;
  face(e, h.x, h.y, e.kind === 'shellback' ? 1.5 : 0);
  switch (e.kind) {
    case 'spitter':
      if (e.cool <= 0 && d < 9 && clearPath(s.map, e.x, e.y, h.x, h.y, false)) {
        const a = unit(h.x - e.x, h.y - e.y);
        windup(s, e, { shape: 'line', attack: 'spit', x: e.x, y: e.y, x2: e.x + a.x * 8, y2: e.y + a.y * 8, width: 0.4, dur: 0.6 * quick });
      } else if (d < 4) retreat(s, e, c.speed);
      else if (d > 6.5 || !clearPath(s.map, e.x, e.y, h.x, h.y, false)) approach(s, e, c.speed);
      break;
    case 'ram':
      if (e.cool <= 0 && d < 7.5 && !h.flying && canWalk(s.map, e, h, 0.3)) {
        const a = unit(h.x - e.x, h.y - e.y);
        let reach = 0;
        while (reach < d + 3 && circleFree(s.map, e.x + a.x * (reach + 0.25), e.y + a.y * (reach + 0.25), 0.3, false)) reach += 0.25;
        windup(s, e, { shape: 'line', attack: 'charge', x: e.x, y: e.y, x2: e.x + a.x * reach, y2: e.y + a.y * reach, width: e.r * 2, dur: 0.75 * quick });
      } else approach(s, e, c.speed);
      break;
    case 'lobber':
      if (e.cool <= 0 && d < 9) {
        e.cool = 2.8;
        const at = h.flying ? h.lastGround : h;
        telegraph(s, { owner: e.id, shape: 'circle', attack: 'blast', x: at.x, y: at.y, r: e.elite ? 2.2 : 1.5, dur: 1.1 * quick });
      } else if (d < 4.5) retreat(s, e, c.speed);
      else if (d > 7.5) approach(s, e, c.speed);
      break;
    case 'gull':
      if (e.cool <= 0 && d < 8) {
        const a = unit(h.x - e.x, h.y - e.y);
        windup(s, e, { shape: 'line', attack: 'swoop', x: e.x, y: e.y, x2: h.x + a.x * 2.5, y2: h.y + a.y * 2.5, width: e.r * 2, dur: 0.65 * quick });
      } else {
        // Wheel round the hero, closing to about four tiles.
        const a = unit(h.x - e.x, h.y - e.y);
        const pull = clamp((d - 4) / 2, -1, 1);
        const side = e.id % 2 ? 1 : -1;
        const v = unit(a.x * pull - a.y * side, a.y * pull + a.x * side);
        go(s, e, v.x, v.y, c.speed);
      }
      break;
    case 'wisp':
      if (e.cool <= 0 && s.map.spawns.length) {
        blink(s, e);
        e.step++;
        windup(s, e, { shape: 'ring', attack: 'wispring', x: e.x, y: e.y, r: 1.6, inner: 0.4, dur: 0.8 * quick });
      } else approach(s, e, c.speed * 0.7);
      break;
    default: {
      // Biters: mites, shellbacks, splitters.
      const reach = e.r + h.r + 0.25;
      if (e.cool <= 0 && !h.flying && d < reach) {
        windup(s, e, { shape: 'circle', attack: 'bite', x: e.x, y: e.y, r: e.r + 0.7, dur: 0.42 * quick });
      } else if (d > reach - 0.3) approach(s, e, c.speed);
    }
  }
}

// Jump to a spawn point a few tiles from the hero, or near where it already is if none suits.
function blink(s, e) {
  const spots = s.map.spawns;
  for (let tries = 0; tries < 8; tries++) {
    const at = spots[randInt(s, spots.length)];
    const d = dist(at, s.hero);
    if (d > 3 && d < 7) {
      e.x = at.x;
      e.y = at.y;
      return;
    }
  }
}

function separate(s) {
  const list = s.enemies;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a.dead || a.mode === 'charge' || a.mode === 'swoop') continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      const reach = a.r + b.r;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (b.dead || a.flying !== b.flying || Math.abs(dx) >= reach || Math.abs(dy) >= reach) continue;
      const d = Math.hypot(dx, dy);
      if (d >= reach) continue;
      const push = (reach - d) * 0.25;
      const ux = d > 1e-6 ? dx / d : 1;
      const uy = d > 1e-6 ? dy / d : 0;
      if (!a.boss) moveCircle(s.map, a, -ux * push, -uy * push, girth(a), a.flying);
      if (!b.boss) moveCircle(s.map, b, ux * push, uy * push, girth(b), b.flying);
    }
  }
}

// ---------------------------------------------------------------- bosses

const PATTERNS = {
  roc: ['swoop', 'feather', 'swoop', 'call'],
  thunderhead: ['strike', 'rain', 'motes', 'strike', 'rain'],
  crown: ['ring', 'dash', 'ring', 'collapse', 'dash'],
};

function updateBoss(s, e) {
  const h = s.hero;
  face(e, h.x, h.y);
  if (e.cool > 0) {
    // Between attacks a boss drifts to a comfortable distance.
    const d = dist(e, h);
    if (d > 6) go(s, e, e.facing.x, e.facing.y, BOSSES[e.kind].speed);
    else if (d < 3.5) go(s, e, -e.facing.x, -e.facing.y, BOSSES[e.kind].speed * 0.6);
    return;
  }
  const pattern = PATTERNS[e.kind];
  const move = pattern[e.step++ % pattern.length];
  const angry = e.phase === 2;
  if (move === 'swoop') {
    const x2 = clamp(h.x + e.facing.x * 6, 2, s.map.w - 2);
    const y2 = clamp(h.y + e.facing.y * 6, 2, s.map.h - 2);
    windup(s, e, { shape: 'line', attack: 'rocswoop', x: e.x, y: e.y, x2, y2, width: e.r * 2, dur: angry ? 0.8 : 1 });
  } else if (move === 'feather') {
    e.count = angry ? 4 : 3;
    featherAim(s, e);
  } else if (move === 'call') {
    const gulls = s.enemies.filter((m) => m.kind === 'gull').length;
    for (let i = gulls; i < (angry ? 4 : 3); i++) warn(s, 'gull');
    rest(e, 1, 1.5);
  } else if (move === 'strike') {
    telegraph(s, { owner: e.id, shape: 'circle', attack: 'strike', x: h.x, y: h.y, r: 1.8, dur: 1, damage: 2 });
    for (let i = angry ? 7 : 4; i > 0; i--) {
      telegraph(s, { owner: e.id, shape: 'circle', attack: 'strike', x: h.x + (random(s) - 0.5) * 11, y: h.y + (random(s) - 0.5) * 11, r: 1.5, dur: 1 + random(s) * 0.5 });
    }
    rest(e, 1.2, angry ? 1.4 : 2);
  } else if (move === 'rain') {
    // Lanes fall one after another across the island, with gaps to stand in.
    const across = random(s) < 0.5;
    const flip = random(s) < 0.5;
    const size = across ? s.map.h : s.map.w;
    const offset = random(s) * 4;
    for (let i = 0, at = 3 + offset; at < size - 2; i++, at += angry ? 4 : 5) {
      const p = flip ? size - at : at;
      const line = across ? { x: 1, y: p, x2: s.map.w - 1, y2: p } : { x: p, y: 1, x2: p, y2: s.map.h - 1 };
      telegraph(s, { owner: e.id, shape: 'line', attack: 'rain', ...line, width: 2, dur: 1 + i * 0.22 });
    }
    rest(e, 1.5, angry ? 1.8 : 2.4);
  } else if (move === 'motes') {
    const n = angry ? 5 : 3;
    for (let i = 0; i < n; i++) enemyShot(s, 'spark', e.x, e.y, (i / n) * Math.PI * 2, 2.6, e.kind, { homing: 2.6, life: 5, r: 0.3 });
    rest(e, 0.6, 1.6);
  } else if (move === 'ring') {
    e.count = angry ? 3 : 2;
    crownRing(s, e, (random(s) < 0.5 ? -1 : 1) * 0.5, 3.6);
  } else if (move === 'dash') {
    blink(s, e);
    e.count = angry ? 2 : 0;
    crownDash(s, e);
  } else {
    for (let i = 0; i < (angry ? 5 : 3); i++) {
      const ox = i ? (random(s) - 0.5) * 8 : 0;
      const oy = i ? (random(s) - 0.5) * 8 : 0;
      telegraph(s, { owner: e.id, shape: 'circle', attack: 'collapse', x: h.x + ox, y: h.y + oy, r: 1.7, dur: 1.1 + i * 0.15, damage: 2 });
    }
    rest(e, 1, angry ? 1.2 : 1.8);
  }
}

function featherAim(s, e) {
  const h = s.hero;
  const a = unit(h.x - e.x, h.y - e.y);
  windup(s, e, { shape: 'line', attack: 'feather', x: e.x, y: e.y, x2: e.x + a.x * 9, y2: e.y + a.y * 9, width: 0.6, dur: 0.55 });
}

function crownRing(s, e, gap, shotSpeed) {
  windup(s, e, { shape: 'ring', attack: 'ring', x: e.x, y: e.y, r: 2.6, inner: e.r, dur: e.phase === 2 ? 0.6 : 0.85, gap, shotSpeed });
}

function crownDash(s, e) {
  const h = s.hero;
  const a = unit(h.x - e.x, h.y - e.y);
  const x2 = clamp(h.x + a.x * 3, 2, s.map.w - 2);
  const y2 = clamp(h.y + a.y * 3, 2, s.map.h - 2);
  windup(s, e, { shape: 'line', attack: 'blinkdash', x: e.x, y: e.y, x2, y2, width: e.r * 2, dur: 0.7, damage: 2 });
}

// ---------------------------------------------------------------- waves

function warn(s, kind, elite = false) {
  const h = s.hero;
  let at = s.map.boss;
  if (!BOSSES[kind]) {
    const spots = s.map.spawns;
    if (!spots.length) return;
    for (let tries = 0; tries < 12; tries++) {
      at = spots[randInt(s, spots.length)];
      const d = dist(at, h);
      if (d > 5 && d < 14) break;
    }
  }
  const twist = elite ? twistFor(s) : null;
  s.spawns.push({ x: at.x, y: at.y, kind, elite, twist, progress: 0, dur: BOSSES[kind] ? 1.5 : 0.8 });
  emit(s, 'spawnWarn', { x: at.x, y: at.y, kind });
}

function updateWaves(s) {
  if (s.spawns.length) {
    let kept = 0;
    for (const w of s.spawns) {
      w.progress = Math.min(1, w.progress + DT / w.dur);
      if (w.progress < 1) {
        s.spawns[kept++] = w;
        continue;
      }
      const e = addEnemy(s, w.kind, w.x, w.y, { elite: w.elite, twist: w.twist });
      emit(s, 'spawn', { id: e.id, kind: e.kind, x: e.x, y: e.y, elite: e.elite });
    }
    s.spawns.length = kept;
  }
  const p = s.progress;
  if (s.status !== 'play' || p.wave >= s.waveList.length || s.spawns.length || s.enemies.length) return;
  s.waveWait -= DT;
  if (s.waveWait > 0) return;
  s.waveWait = 0.6;
  emit(s, 'waveStart', { wave: p.wave + 1, waves: p.waves });
  for (const entry of s.waveList[p.wave++]) {
    const elite = entry.startsWith('elite:');
    if (s.spawns.length < MAX_ENEMIES) warn(s, elite ? entry.slice(6) : entry, elite);
  }
}

// ---------------------------------------------------------------- pickups

function drop(s, kind, x, y, value, cache = false) {
  if (kind === 'mote' && !cache && s.pickups.length > MAX_MOTES) {
    const other = s.pickups.find((m) => m.kind === 'mote' && !m.cache);
    if (other) {
      other.value += value;
      return;
    }
  }
  s.pickups.push({ id: s.nextId++, kind, x, y, r: kind === 'chest' ? 0.45 : 0.22, value, pulled: false, cache, v: 2 });
}

function updatePickups(s) {
  const h = s.hero;
  const magnet = level(s, 'magnet') ? 5 : 1.6;
  let kept = 0;
  let chest = 0;
  for (const p of s.pickups) {
    const d = dist(p, h);
    const wanted = p.kind === 'mote' || (p.kind === 'heart' && h.hp < h.maxHp);
    if (wanted && d < magnet) p.pulled = true;
    if (p.pulled && wanted) {
      p.v = Math.min(14, p.v + 28 * DT);
      const step = Math.min(d, p.v * DT);
      const a = unit(h.x - p.x, h.y - p.y);
      p.x += a.x * step;
      p.y += a.y * step;
    }
    const reach = p.kind === 'chest' ? h.r + p.r : 0.45;
    if (dist(p, h) < reach && (wanted || (p.kind === 'chest' && s.status !== 'shop' && !chest))) {
      emit(s, 'pickup', { kind: p.kind, x: p.x, y: p.y, value: p.value });
      if (p.kind === 'mote') addMotes(s, p.value);
      else if (p.kind === 'heart') heal(s, p.value);
      else chest = p.value;
      continue;
    }
    s.pickups[kept++] = p;
  }
  s.pickups.length = kept;
  if (chest) openChest(s, chest > 1);
}

// ---------------------------------------------------------------- the tick

function updateScore(s) {
  const { islands, kills, motes, time } = s.stats;
  s.score = islands * 100 + kills * 5 + motes * 2;
  if (s.status === 'won') s.score += 2000 + Math.max(0, Math.round(1800 - time));
}

function compact(s) {
  let kept = 0;
  for (const e of s.enemies) if (!e.dead) s.enemies[kept++] = e;
  s.enemies.length = kept;
}

export function step(s, input = {}) {
  if (s.status !== 'play' && s.status !== 'cleared') return [];
  s.events = [];
  s.tick++;
  s.stats.time += DT;
  updateHero(s, input);
  if (s.status !== 'dead') {
    updateFlow(s);
    galeStep(s);
    updateWeapons(s);
    updateTempest(s);
    updateWaves(s);
    updateEnemies(s);
    updateTelegraphs(s);
    updateShots(s);
    updateGourds(s);
    updateTrails(s);
    compact(s);
  }
  // Gates and pickups open menus or move on, so they come last.
  if (s.status !== 'dead') updatePickups(s);
  if (s.status === 'play') checkClear(s);
  if (s.status === 'play' || s.status === 'cleared') updateGatesAndStalls(s);
  countLeft(s);
  if (s.status !== 'won') updateScore(s);
  return takeEvents(s);
}
