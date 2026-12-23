// Windfall: the whole real-time simulation. No DOM, no Math.random, no Date, no performance.now.
// All randomness flows from `state.rng`, so a seed plus an input sequence replays exactly.
// The state is plain data. Read all of it; change it only through step(), choose() and swapHands().
// Fields not listed here (timers, path finding, per-weapon bookkeeping) are internal: ignore them.
// This file runs the run: islands, prizes, menus, gates. hero.js, arms.js and foes.js do the fighting.
//
// UNITS
//   Distances in tiles (1 tile = 1 world unit), x right, y DOWN. Positions are continuous circle centres.
//   Tile (tx,ty) covers [tx,tx+1) x [ty,ty+1). Times in seconds. Angles in radians. `r` is always a radius.
//
// FUNCTIONS
//   createRun({ seed, mode = 'run', weapon, unlocks, tier = 0, gentle = false }) -> state
//       seed: string or number. mode: 'run' | 'daily'. unlocks: ids from UNLOCKS the player owns; left out,
//       or in a daily, everything can turn up and no perk applies. tier: headwinds in force (0 in a daily).
//       gentle: for someone who has yet to beat a keeper. One more heart, and in the first sky foes take
//       longer over every blow. Not in a daily.
//       `weapon` (a weapon id) skips the opening pick; leave it out in the game.
//   step(state, { mx, my, dash, surge }) -> events[]
//       Advances exactly one tick of TICK seconds (1/60). (mx,my) is the move vector, length at most 1
//       (longer is shortened). dash and surge are true only on the tick their button was pressed.
//       Does nothing and returns [] unless status is 'play' or 'cleared'.
//   choose(state, index) -> events[]
//       Resolves the open menu in state.offer: an index into offer.choices; -1 to leave it, when
//       offer.canSkip (a found charm is scrapped for offer.scrap motes); -2 to draw again, when
//       offer.canReroll. An illegal call (no offer, bad index, cannot afford) changes nothing, returns [].
//   swapHands(state) -> events[]      the other weapon becomes the main one, whose Surge the button uses
//   payout(state) -> feathers         what a finished run banks
//   loadIsland(state, island, options), addEnemy(state, kind, x, y, extra): for tests only.
//
// UI LOOP
//   Run a fixed-step accumulator: call step() once per TICK of real time, feed every returned event to
//   sound and effects, then draw the state. Whenever status is 'weapon', 'reward' or 'shop', show
//   state.offer and call choose(); the simulation is frozen meanwhile. Events from choose() matter too, and
//   choosing may open the next menu at once. On 'dead' or 'won' show the end screen and drop the state.
//
// STATUS MACHINE (state.status)
//   'weapon'  -> choose() -> 'play' (or 'reward' first, with the Keepsake perk)
//   'play'    fighting. Foes wait asleep in camps up the island, or arrive (bosses, ambushes). The island is
//             done when the last one falls: 'cleared' event, a moment more of 'play', gates open, then a
//             'reward' for each prize due, then 'cleared'. After the third keeper: 'won'.
//             A crumbling island has its gates open from the start, and is done when the hero reaches one.
//   'reward'  a choice is open, sim paused. -> choose() -> the next prize, or back to 'play' or 'cleared'
//   'cleared' walk or fly about, collect treasure, walk into a gate -> next island. Peddler, shrine and
//             vault islands start out this way.
//   'shop'    hero touched a stall or altar. choose(state, i) buys, choose(state, -1) leaves. -> 'cleared'
//   'dead', 'won'  over.
//
// STATE
//   seed, mode, tier, gentle, tick (count of simulated ticks), status, rerolls (left this run)
//   progress {sky: 0..2, island: 0..5 (5 is the keeper), isle (an ISLES id), reward (a REWARDS id or null),
//             family (of a charm reward, or null), trial (a TRIALS id or null), boss (boss id or null),
//             wave, waves, left: foes still to fell, including those not yet arrived,
//             timer: seconds left (ambush: to last; gauntlet: to beat; else null), timeLimit}
//   map      {w, h, type (as isle), tiles[ty*w+tx]: 'ground'|'void'|'rock'|'thorn'|'vent'}. A new object for
//             every island. Tiles change only with a 'terrain' event.
//   hero     {x, y, r, vx, vy (tiles/s actually moved last tick), facing {x,y} (unit), moving (bool),
//             hp, maxHp (hearts), motes, weapon: null | {id, level 1..4 (4 is evolved)}, offhand (the same),
//             charms: {charmId: level}, sets: [family ids awake], bargains: [bargain ids],
//             flow (0..100), flowTier (index into FLOW), surge (0..100, usable at 100),
//             focus (seconds of perfect-dodge fury left), encore (seconds left),
//             flying (bool), height (0..1, eases up on lift-off and down on landing),
//             air (0..1 of the flight meter), unlimited (bool: the meter never drains),
//             dashCharges, dashMax, dashRecharge (0..1 toward the next charge, 1 when full),
//             dashing (bool), dashDir {x,y}, invuln, flash (seconds left), momentum (0..1),
//             aegis (bool: bubble is up), lastGround {x,y} (where a fall returns to)}
//   streak   {n: kills in a row, left: seconds before it lapses}
//   surging  null | {id (weapon), evolved, t, dur, facing}
//   enemies  [{id, kind (creature or boss id), x, y, r, hp, maxHp, facing {x,y}, flying, boss, elite,
//             twists: [TWISTS ids], shield (damage left on a shield), phase (bosses: 1..3), age (bosses: seconds fought),
//             mode: 'chase'|'windup'|'recover'|'charge'|'swoop'|'beam'|'spin'|'jump'|'stunned',
//             flash, burning, slowed, frozen, stun, angry (seconds left), guard (seconds it cannot be hurt),
//             hop (0..1 through a jump), buried (dug in, out of reach), hidden (melted into the dark),
//             asleep (waiting in its camp)}]
//   spawns   [{x, y, kind, elite, progress 0..1}] ground warnings before an enemy appears
//   telegraphs [{id, shape, attack, owner (enemy id, or not positive), progress 0..1, hurts, x, y, ...}]
//             the attack comes at progress 1. hurts: the marked area itself is struck; else it is an aim
//             shape 'circle': x, y, r        shape 'line': from (x,y) to (x2,y2), `width` across
//             shape 'ring': centred x,y between radii `inner` and `r` (a warning that shots will fly out)
//             attack: circle 'bite'|'claw'|'blast'|'burst'|'erupt'|'slam'|'jump'|'strike'|'bolt'|'collapse'|
//             'rockfall'; line 'spit'|'charge'|'swoop'|'gaze'|'feather'|'rocswoop'|'stagcharge'|'blinkdash'|
//             'rain'|'quake'|'arc'|'dart'; ring 'wispring'|'deathring'|'ring'|'toll'
//   rays     [{owner, x, y, a (angle), len, width}] burning stares, hostile for as long as they are here
//   shots    [{id, hostile, kind, x, y, vx, vy, r, returning, hunt}] friendly kinds 'pebble'|'meteor'|
//             'gullwing'|'lance'|'crescent'|'splinter'|'shard'|'bee'|'quill'|'thistle';
//             hostile kinds 'seed'|'wisp'|'feather'|'spark'|'eclipse'
//   gourds   [{id, kind: 'gourd'|'meteor', x, y (ground point below it now), sx, sy, tx, ty (lands at),
//             progress 0..1, radius (burst), small, pull}] draw the arc height from progress
//   blades   [{x, y, r}]       stars [{x, y, r, vx, vy, burning, fast}] Comet Flail heads, chained to the hero
//   beams    [{x, y, x2, y2, width, kind: 'lens'|'surge', heat 0..1, life 1 down to 0}] the hero's own
//   mines    [{id, x, y, radius, armed (below 1: still opening), seeded}] Nettle blooms
//   fields   [{x, y, r, life 1..0}] burning ground, the hero's     trails [{x, y, r, life 1..0}] Slipstream
//   decoys   [{x, y, life 1..0}]    friends [{kind: 'sprite'|'pup', x, y, vx, vy}]
//   halo     [{x, y, r, kind: 'mote'|'sun'}]
//   pickups  [{id, kind: 'mote'|'heart'|'chest', x, y, r, value, pulled}] a chest of value 2 is a lucky one
//   vents    [{x, y, ready: 0..1}] (the tile under it is 'vent'); usable at 1
//   crumbling [tile index] cracked tiles, about to fall
//   weather  null | {kind: 'gust'|'storm'|'eclipse', phase: 'calm'|'warn'|'on', dx, dy (a gust's way)}
//   light    0, or in the dark how far the hero can see
//   gates    [{x, y, r, isle, reward, family, trial, boss, danger 0..3, open: 0..1 (opening), armed}]
//   stalls   [{x, y, r, item: 'heart'|'charm'|'hone'|'restock'|'altar', id, name, text, level, price, sold,
//             rarity (charms)}]
//   offer    null | {type: 'weapon'|'charm'|'hone'|'arms'|'evolve'|'bargain'|'shop', title, canSkip, found,
//             scrap (motes for leaving it, or 0), canReroll, choices: [{kind, id, name, text, level, price,
//             affordable, hand}]}. found: a find, not a selection: one choice, to take or leave.
//             choice.kind: 'weapon' (weapon `id` into `hand`, 0 main or 1 off), 'upgrade' (weapon `id` in
//             `hand` to `level`), 'evolve' (the same, to 4), 'charm' (with rarity, family), 'heart',
//             'restock', 'bargain' (with bane; text is the boon). price is 0 outside shops.
//   score, stats {kills, motes (gathered), islands (finished), damage (hearts lost), time (seconds), flights,
//             perfects, shoves, flowPeak, streakBest, bosses (keepers felled), untouched (keepers felled
//             unhurt), evolved, sets, vaults, bargains, won, tier}
//
// EVENTS (each is {type, ...})
//   offer {offer}   pick {kind, id, level}  (kinds as choice.kind)   scrap {motes}   reroll {}   swap {}
//   evolve {id, name}   family {family}     a family bonus woke      bargain {id}
//   island {sky, island, isle, reward, family, trial, boss}          arrived on a new island
//   wake {x, y, count}  a camp of `count` foes woke                  waveStart {wave, waves}
//   spawnWarn {x, y, kind}   spawn {id, kind, x, y, elite}           telegraph {id, shape, attack, x, y}
//   shoot {weapon, evolved, x, y, dx, dy, echo, hard}  a weapon attacked from x,y (unit aim dx,dy). Whirl
//                       Blades and Comet Flail: one per hit, at the foe, with dx=dy=0. hard: a fast star
//   slash {x, y, angle, arc, r}   caught {x, y} a wing came home     lightning {points: [{x,y}]}
//   hit {id, x, y, amount, crit, killed, source}                     an enemy was damaged; amount is rounded
//   enemyDie {id, kind, x, y, elite, boss, source}  source 'fell': off the edge; 'fled': left with its boss
//   explode {x, y, r, kind}   kind 'gourd'|'meteor'|'bloom'|'thorns'|'powder'|'fire'|'frost'|'static'|
//                       'divebomb'|'decoy'|'strike'|'blast'|'burst'|'erupt'|'slam'
//   line {attack, x, y, x2, y2, width}  a line telegraph struck      ray {x, y} a stare began
//   fizzle {x, y}       a shot broke        reflect {x, y}  a shot was sent back      graze {x, y}
//   shove {id, x, y}    crash {x, y} thrown into rock    plummet {id, kind, x, y}     freeze {id, x, y}
//   drumbeat {x, y, r}  spin {x, y} a boss began a spiral            bossPhase {id, kind, phase}
//   bossTires {id, kind} it has fought for a long time, and from now on takes more and more damage
//   flow {tier, up}   streak {n, text, step}   perfect {x, y}   surgeReady {}   surge {id, evolved, x, y}
//   reap {from, to, x, y}  one flash of the sickle's Surge
//   heroHurt {amount, hp, by}  by: a creature or boss id, 'thorn', 'fall', 'lightning' or 'trap'
//   heroBlock {x, y}  Aegis popped     heal {amount, hp}   revive {hp}
//   dash {x, y, dx, dy}   liftoff {x, y, source: 'wings'|'vent'}   land {x, y}   sweptBack {from, to}
//   pickup {kind, x, y, value}   gust {dx, dy} a gust is coming     eclipse {} the dark is coming
//   crack {x, y}  ground is about to go   terrain {kind: 'crumble'|'stone'|'smash', tiles: [{x, y}]}
//   turn {x, y}  an ambush is over   timeUp {} a gauntlet's clock ran out   trap {opened}
//   cleared {sky, island}   gateOpen {x, y, isle, reward}   gate {isle, reward} walked through
//   dead {by}               won {score}

import { newHand, updateArms, updateCompany, updateDecoys, updateFields, updateFriendlyShot, updateFuses, updateGourds, updateMines, updateSurge, updateTrails } from './arms.js';
import { depthAt, depthOf, DT, emit, familySets, hasSet, headwind, level, owes } from './common.js';
import { BARGAINS, BOSSES, CHARMS, CREATURES, FAMILIES, HERO, ISLANDS_PER_SKY, ISLES, RARITIES, REWARDS, SHOP, SKIES, TRIALS, UNLOCKS, WEAPONS } from './content.js';
import { clearStones, crumbleBehind, known, muster, station, updateEnemies, updateFlowField, updateGround, updateHostileShot, updateRays, updateTelegraphs, updateTrap, updateWaves, updateWeather } from './foes.js';
import { generateIsland, hashSeed, randInt, random } from './gen.js';
import { addMotes, drop, fillAir, heal, setAir, updateHero, updatePickups } from './hero.js';
import { dist } from './terrain.js';

export { addEnemy } from './foes.js';
export const TICK = DT;

const PEACEFUL = ['peddler', 'shrine', 'vault'];

// ---------------------------------------------------------------- setup

export function createRun({ seed, mode = 'run', weapon, unlocks, tier = 0, gentle = false } = {}) {
  const open = Object.keys(UNLOCKS).filter((id) => (mode === 'daily' || !unlocks ? UNLOCKS[id].kind !== 'perk' : unlocks.includes(id)));
  const perk = (id) => open.includes(id);
  if (mode === 'daily') [tier, gentle] = [0, false];
  const hearts = HERO.hearts + (gentle ? 1 : 0) + (perk('scarf') ? 1 : 0) - (tier >= 8 ? 1 : 0);
  const s = {
    seed, mode, tier, gentle, open, rng: hashSeed(String(seed)), tick: 0, status: 'weapon', nextId: 1,
    rerolls: (perk('reroll') ? 1 : 0) + (perk('reroll2') ? 2 : 0),
    progress: { sky: 0, island: 0, isle: 'camps', reward: null, family: null, trial: null, boss: null, wave: 0, waves: 0, left: 0, timer: null, timeLimit: null },
    map: null, offer: null, resume: 'play', prizes: [], seen: [], events: [],
    hero: {
      x: 0, y: 0, r: HERO.r, vx: 0, vy: 0, facing: { x: 0, y: -1 }, moving: false,
      hp: hearts, maxHp: hearts, motes: perk('lunch') ? 30 : 0, weapon: null, offhand: null, charms: {}, sets: [], bargains: [],
      flow: 0, flowTier: 0, flowRest: 0, surge: perk('headstart') ? 100 : 60, focus: 0, encore: 0,
      flying: false, height: 0, air: 0, unlimited: false, airLeft: 0, airMax: 3, flightAge: 0,
      dashCharges: 1, dashMax: 1, dashRecharge: 1, dashing: false, dashDir: { x: 0, y: -1 }, dashTime: 0, dashLeft: 0,
      dashOver: false, dashGrace: 0, dodged: false, graces: 0, shoved: [], zapped: [], wakeAt: 0,
      invuln: 0, flash: 0, momentum: 0, aegis: false, lastGround: { x: 0, y: 0 },
      moveTime: 0, stillTime: 0, pushTime: 0, thornCool: 0, leech: 0, risen: false,
    },
    streak: { n: 0, left: 0 }, hands: [newHand(), newHand()], hits: 0,
    friends: [], halo: [], orbit: 0, tempest: 0, featherWait: 0, trailWait: 0, hunted: 4,
    ...bare(),
    score: 0,
    stats: {
      kills: 0, motes: 0, islands: 0, damage: 0, time: 0, flights: 0, perfects: 0, shoves: 0, flowPeak: 0, streakBest: 0,
      bosses: 0, untouched: 0, evolved: 0, sets: 0, vaults: 0, bargains: 0, won: false, tier,
    },
  };
  if (weapon) {
    s.hero.weapon = { id: weapon, level: 1 };
    startIsland(s, { isle: 'camps', reward: 'charm', family: pickFamily(s) });
  } else {
    const choices = drawWeapons(s, perk('pocket') ? 4 : 3).map((id) => weaponChoice(id, 1, 0));
    s.offer = menu({ type: 'weapon', title: 'Choose your weapon', choices });
  }
  s.events = [];
  return s;
}

// Everything that belongs to one island and not to the run.
const bare = () => ({
  flowAt: -1, enemies: [], spawns: [], telegraphs: [], rays: [], shots: [], gourds: [], trails: [], blades: [], stars: [], beams: [],
  mines: [], fields: [], decoys: [], fuses: [], gates: [], stalls: [], pickups: [], vents: [], crumbling: [], fall: [], fallClock: 0, stones: [],
  updraft: false, surging: null, siege: null, trap: null, weather: null, dark: 0, light: 0, shed: false,
  hurtHere: false, leaving: null, waveList: [], waveWait: 0.4, clearWait: 0,
});

function weighted(s, pool, weight) {
  let roll = random(s) * pool.reduce((sum, k) => sum + weight(k), 0);
  for (const k of pool) if ((roll -= weight(k)) <= 0) return k;
  return pool[pool.length - 1];
}

// ---------------------------------------------------------------- islands

function startIsland(s, gate) {
  const { isle } = gate;
  const depth = depthOf(s);
  s.progress.trial = gate.trial ?? null;
  s.seen.push(isle);
  const island = generateIsland({ seed: randInt(s, 0x7fffffff), depth, type: isle });
  let waves = [];
  if (gate.boss) waves = [Array(BOSSES[gate.boss].count ?? 1).fill(gate.boss)];
  else if (island.camps.length) waves = planWaves(s, isle, island.camps.length);
  loadIsland(s, island, { ...gate, waves });
}

// A group for each camp, and then more that arrive to hold the gates.
function planWaves(s, isle, camps) {
  const depth = depthOf(s);
  const count = isle === 'crumble' ? camps : Math.min(camps, 2 + (depth >= 1) + (depth >= 6)) + (depth >= 1) + (depth >= 4) + (depth >= 9);
  const waves = [];
  for (let w = 0; w < count; w++) {
    const budget = (5.5 + depth * 1.6 + w * 1.4) * (isle === 'crumble' ? 0.6 : 1);
    if (s.progress.trial === 'swarm') waves.push(Array(Math.min(16, Math.round(budget * 1.5))).fill('mite'));
    else waves.push(muster(s, budget));
  }
  if (isle === 'elite') {
    const big = known(s).filter((k) => !['mite', 'puff'].includes(k) && CREATURES[k].cost > 1);
    waves[count - 1].unshift(`elite:${big[randInt(s, big.length)]}`);
  }
  return waves;
}

/**
 * Put the hero on an island (see gen.js for its shape). `waves` is a list of groups, each a list of creature
 * or boss ids ('elite:ram' for an elite). With camps each group waits asleep at one, the last by the gates;
 * groups left over, or all of them where there are no camps, arrive one after another near the hero. An empty list means the island never clears
 * by itself. The rest is as state.progress.
 */
export function loadIsland(s, island, { isle = island.type ?? 'camps', reward = 'charm', family = null, trial = null, boss = null, waves = [] } = {}) {
  const h = s.hero;
  const p = s.progress;
  const { start } = island;
  s.map = { w: island.w, h: island.h, type: isle, tiles: island.tiles.slice(), spawns: island.spawns ?? [], boss: island.boss, gateSpots: island.gates ?? [] };
  s.flow = new Int16Array(island.w * island.h);
  s.queue = new Int16Array(island.w * island.h);
  Object.assign(s, bare(), {
    vents: (island.vents ?? []).map((v) => ({ x: v.x, y: v.y, ready: 1 })), updraft: trial === 'updraft', waveList: waves,
  });
  s.hands.forEach((hand) => Object.assign(hand, newHand()));
  Object.assign(h, {
    x: start.x, y: start.y, vx: 0, vy: 0, facing: { x: 0, y: -1 }, flying: false, height: 0,
    dashing: false, dashTime: 0, dashGrace: 0, dashCharges: h.dashMax, dashRecharge: 1, invuln: 1, flash: 0, focus: 0,
    momentum: 0, moveTime: 0, stillTime: 0, pushTime: 0, aegis: level(s, 'aegis') > 0, lastGround: { x: start.x, y: start.y },
  });
  if (hasSet(s, 'song')) h.surge = Math.max(h.surge, 50);
  fillAir(s);
  for (const t of island.treasure ?? []) drop(s, t.kind, t.x, t.y, t.value, true);
  Object.assign(p, { isle, reward, family, trial, boss, wave: 0, waves: waves.length, timer: null, timeLimit: null });
  if (island.camps?.length) station(s, island.camps);
  if (isle === 'gauntlet') p.timer = p.timeLimit = 14 + 9 * waves.length;
  if (isle === 'ambush') {
    const total = 24 + depthOf(s) * 0.7;
    s.siege = { left: total, total, wait: 0.6 };
    p.timer = p.timeLimit = total;
  }
  setWeather(s);
  countLeft(s);
  s.status = 'play';
  emit(s, 'island', { sky: p.sky, island: p.island, isle, reward, family, trial, boss });
  if (PEACEFUL.includes(isle)) {
    s.status = 'cleared';
    s.stats.islands++;
    if (isle === 'peddler') s.stalls = stockStalls(s, island.stalls);
    if (isle === 'shrine') s.stalls = [{ item: 'altar', id: null, name: 'Old altar', text: ISLES.shrine.text, level: 1, price: 0, ...island.stalls[0], r: 0.7, sold: false, armed: true }];
    if (isle === 'vault') s.trap = { opened: 0, wait: 0 };
    openGates(s);
  } else if (isle === 'crumble') {
    openGates(s);
    crumbleBehind(s, 2.1);
  }
}

// Each sky does something of its own, except on peaceful islands, in a boss's arena and on the very first.
function setWeather(s) {
  const p = s.progress;
  if (PEACEFUL.includes(p.isle)) return;
  if (p.sky === 2 || p.trial === 'dark') s.dark = p.boss ? 6.4 : 4.8;
  s.light = s.dark;
  if (p.boss || depthOf(s) === 0) return;
  s.weather = { kind: ['gust', 'storm', 'eclipse'][p.sky], phase: 'calm', left: 5 + random(s) * 3, dx: 0, dy: 0 };
}

function countLeft(s) {
  let left = s.enemies.length + s.spawns.length;
  for (let i = s.progress.wave; i < s.waveList.length; i++) left += s.waveList[i].length;
  s.progress.left = left;
}

// ---------------------------------------------------------------- drawing charms and weapons

const arms = (s) => [s.hero.weapon, s.hero.offhand].filter(Boolean);
// Charms that would evolve a weapon in hand.
const recipes = (s) => arms(s).filter((w) => w.level < 4).map((w) => WEAPONS[w.id].evolve.charm);

function charmAllowed(s, id) {
  const c = CHARMS[id];
  if (level(s, id) >= c.max || (c.pack && !s.open.includes(c.pack)) || (c.needs && !level(s, c.needs))) return false;
  return id !== 'glass' || s.hero.maxHp > 2;
}

// How likely a charm is to turn up: rarer ones less; owned ones, near sets and recipes for what is in hand more.
function charmWeight(s, id, lucky) {
  const c = CHARMS[id];
  const rarity = RARITIES[c.rarity];
  const kin = Object.keys(s.hero.charms).filter((k) => k !== id && CHARMS[k].family === c.family).length;
  let w = (lucky ? rarity.lucky : rarity.weight) * (level(s, id) ? 0.8 : 1) * (c.needs ? 1.7 : 1) * (kin === 1 || kin === 2 ? 1.4 : 1);
  if (id === 'wings') w *= 1.8;
  if (!level(s, id) && recipes(s).includes(id)) w *= 4;
  return w;
}

function drawCharms(s, n, { lucky = false, family = null, rarity = null } = {}) {
  lucky ||= level(s, 'leaf') > 0;
  const all = Object.keys(CHARMS).filter((id) => charmAllowed(s, id));
  let pool = all.filter((id) => (!family || CHARMS[id].family === family) && (!rarity || CHARMS[id].rarity === rarity));
  if (!pool.length) pool = all;
  const out = [];
  while (out.length < n && pool.length) {
    const id = weighted(s, pool, (k) => charmWeight(s, k, lucky));
    out.push(id);
    pool = pool.filter((k) => k !== id);
  }
  return out;
}

// A family for a charm gate, leaning toward what the hero is building.
function pickFamily(s, not) {
  const pool = Object.keys(FAMILIES).filter((f) => f !== not && Object.keys(CHARMS).some((id) => CHARMS[id].family === f && charmAllowed(s, id)));
  const wanted = recipes(s).filter((id) => !level(s, id)).map((id) => CHARMS[id].family);
  return weighted(s, pool, (f) => {
    const have = Object.keys(s.hero.charms).filter((id) => CHARMS[id].family === f).length;
    return 1 + (wanted.includes(f) ? 1.6 : 0) + (have === 1 || have === 2 ? 1 : 0);
  });
}

function drawWeapons(s, n) {
  const pool = Object.keys(WEAPONS).filter((id) => (!UNLOCKS[id] || s.open.includes(id)) && !arms(s).some((w) => w.id === id));
  return Array.from({ length: Math.min(n, pool.length) }, () => pool.splice(randInt(s, pool.length), 1)[0]);
}

// ---------------------------------------------------------------- menus and prizes

const menu = (offer) => ({ canSkip: false, found: false, scrap: 0, canReroll: false, ...offer });
const choice = (kind, id, name, text, lvl, extra) => ({ kind, id, name, text, level: lvl, price: 0, affordable: true, ...extra });
const charmText = (id, lvl) => CHARMS[id].levels?.[lvl - 1] ?? CHARMS[id].text;
const weaponChoice = (id, lvl, hand) => choice('weapon', id, WEAPONS[id].name, WEAPONS[id].levels[lvl - 1].text, lvl, { hand });

function charmChoice(s, id) {
  const lvl = level(s, id) + 1;
  return choice('charm', id, CHARMS[id].name, charmText(id, lvl), lvl, { rarity: CHARMS[id].rarity, family: CHARMS[id].family });
}

const honeChoices = (s, price = 0) => [s.hero.weapon, s.hero.offhand].flatMap((w, hand) => (w && w.level < 3
  ? [choice('upgrade', w.id, WEAPONS[w.id].name, WEAPONS[w.id].levels[w.level].text, w.level + 1, { hand, price, affordable: s.hero.motes >= price })] : []));

function openOffer(s, offer) {
  if (s.status !== 'shop' && s.status !== 'reward') s.resume = s.status;
  s.offer = menu(offer);
  s.status = offer.type === 'shop' || offer.type === 'bargain' ? 'shop' : 'reward';
  emit(s, 'offer', { offer: s.offer });
}

// Prizes wait in s.prizes and are given out one at a time, a menu each. {kind, family, lucky, rarity}
function nextPrize(s) {
  while (!s.offer && s.prizes.length) givePrize(s, s.prizes.shift());
  if (s.offer || s.status === 'dead') return;
  if (s.status === 'reward' || s.status === 'shop') s.status = s.resume;
  if (s.leaving) goThrough(s, s.leaving);
}

function givePrize(s, prize) {
  const canReroll = s.rerolls > 0;
  if (prize.kind === 'feast') {
    if (!owes(s, 'dryspell')) heal(s, 2);
    addMotes(s, 20);
  } else if (prize.kind === 'evolve') {
    const { hand } = prize;
    const { id } = hand ? s.hero.offhand : s.hero.weapon;
    openOffer(s, { type: 'evolve', title: 'Your weapon evolves', found: true, choices: [choice('evolve', id, WEAPONS[id].evolve.name, WEAPONS[id].levels[3].text, 4, { hand })] });
  } else if (prize.kind === 'hone') {
    const choices = honeChoices(s);
    if (choices.length) openOffer(s, { type: 'hone', title: choices.length > 1 ? 'Sharpen a weapon' : 'Weapon honed', found: choices.length === 1, choices });
    else givePrize(s, { kind: 'pick' });
  } else if (prize.kind === 'arms') {
    const { weapon, offhand } = s.hero;
    const lvl = offhand ? Math.min(3, offhand.level) : Math.max(1, Math.min(3, weapon.level) - 1);
    const choices = drawWeapons(s, 3).map((id) => weaponChoice(id, lvl, 1));
    if (choices.length) openOffer(s, { type: 'arms', title: offhand ? 'Swap your other weapon?' : 'A weapon for your other hand', canSkip: Boolean(offhand), canReroll, choices, prize });
  } else if (prize.kind === 'chest') {
    givePrize(s, random(s) < 0.12 ? { kind: 'arms' } : { kind: 'charm', lucky: prize.lucky });
  } else {
    const pick = prize.kind === 'pick';
    const choices = drawCharms(s, pick ? 3 : 1, prize).map((id) => charmChoice(s, id));
    if (!choices.length) addMotes(s, 25);
    else {
      openOffer(s, {
        type: 'charm', title: pick ? 'Choose a charm' : 'You found a charm', found: !pick, canSkip: true, canReroll, choices, prize,
        scrap: pick ? RARITIES.common.scrap : RARITIES[choices[0].rarity].scrap,
      });
    }
  }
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
  } else if (id === 'aegis') h.aegis = true;
  else if (id === 'wings') {
    if (h.flying) setAir(s);
    else fillAir(s);
  }
  for (const family of familySets(h.charms)) {
    if (h.sets.includes(family)) continue;
    h.sets.push(family);
    s.stats.sets++;
    emit(s, 'family', { family });
  }
}

function takeWeapon(s, hand, id, lvl) {
  s.hero[hand ? 'offhand' : 'weapon'] = { id, level: lvl };
  s.hands[hand] = newHand();
  s.shots = s.shots.filter((b) => b.hostile);
}

function takeBargain(s, id) {
  const h = s.hero;
  h.bargains.push(id);
  s.stats.bargains++;
  emit(s, 'bargain', { id });
  if (id === 'hunger') s.prizes.push({ kind: 'pick', rarity: 'legendary' });
  else if (id === 'swarm') s.prizes.push({ kind: 'charm', rarity: 'rare' }, { kind: 'charm', rarity: 'rare' });
  else if (id === 'debt') addMotes(s, 150);
  else if (id === 'dryspell') {
    h.maxHp += 2;
    heal(s, h.maxHp);
  }
}

function take(s, pick) {
  emit(s, 'pick', { kind: pick.kind, id: pick.id, level: pick.level });
  if (pick.kind === 'charm') takeCharm(s, pick.id);
  else if (pick.kind === 'heart') heal(s, 2);
  else if (pick.kind === 'restock') restock(s);
  else if (pick.kind === 'bargain') takeBargain(s, pick.id);
  else takeWeapon(s, pick.hand, pick.id, pick.level);
  if (pick.kind === 'evolve') {
    s.stats.evolved++;
    emit(s, 'evolve', { id: pick.id, name: pick.name });
    return;
  }
  // The right charm and a sharp weapon: it evolves there and then.
  [s.hero.weapon, s.hero.offhand].forEach((w, hand) => {
    if (w?.level === 3 && level(s, WEAPONS[w.id].evolve.charm)) s.prizes.unshift({ kind: 'evolve', hand });
  });
}

export function choose(s, index) {
  const { offer } = s;
  if (!offer) return [];
  const pick = offer.choices[index];
  if (!pick && !(index === -1 && offer.canSkip) && !(index === -2 && offer.canReroll)) return [];
  if (pick && pick.price > s.hero.motes) return [];
  s.events = [];
  s.offer = null;
  if (index === -2) {
    s.rerolls--;
    emit(s, 'reroll', {});
    givePrize(s, offer.prize);
  } else if (!pick) {
    if (offer.scrap) {
      addMotes(s, offer.scrap);
      emit(s, 'scrap', { motes: offer.scrap });
    }
  } else {
    const stall = s.stalls[offer.stall];
    s.hero.motes -= pick.price;
    if (stall?.item === 'altar') stall.sold = ++stall.level > 2;
    else if (stall && pick.kind !== 'restock') stall.sold = true;
    take(s, pick);
    if (offer.type === 'weapon') {
      startIsland(s, { isle: 'camps', reward: 'charm', family: pickFamily(s) });
      if (s.open.includes('keepsake')) s.prizes.push({ kind: 'pick' });
    }
  }
  nextPrize(s);
  return takeEvents(s);
}

export function swapHands(s) {
  const h = s.hero;
  if (!h.offhand || s.offer || s.surging || !['play', 'cleared'].includes(s.status)) return [];
  s.events = [];
  [h.weapon, h.offhand] = [h.offhand, h.weapon];
  s.hands.reverse();
  emit(s, 'swap', {});
  return takeEvents(s);
}

function takeEvents(s) {
  const out = s.events;
  s.events = [];
  return out;
}

// ---------------------------------------------------------------- peddler and shrine

const priced = (s, price) => Math.round(price * (headwind(s, 4) ? 1.5 : 1) * (owes(s, 'debt') ? 2 : 1));

function charmGoods(s, n) {
  return drawCharms(s, n).map((id) => {
    const { name, text, level: lvl, rarity, family } = charmChoice(s, id);
    return { item: 'charm', id, name, text, level: lvl, rarity, family, price: priced(s, RARITIES[rarity].price) };
  });
}

function stockStalls(s, spots) {
  const plain = (item) => ({ item, id: null, ...SHOP[item], level: 1, price: priced(s, SHOP[item].price) });
  // Nothing left to sharpen leaves room for another charm.
  const sharp = !honeChoices(s).length;
  const goods = [plain('heart'), ...charmGoods(s, sharp ? 4 : 3), ...(sharp ? [] : [plain('hone')]), plain('restock')];
  return goods.map((g, i) => ({ ...g, x: spots[i].x, y: spots[i].y, r: 0.6, sold: false, armed: true }));
}

function restock(s) {
  const shelves = s.stalls.filter((t) => t.item === 'charm');
  const goods = charmGoods(s, shelves.length);
  shelves.forEach((t, i) => (goods[i] ? Object.assign(t, goods[i], { sold: false }) : (t.sold = true)));
}

function touchStall(s, stall, i) {
  const { motes } = s.hero;
  if (stall.item === 'altar') {
    const pool = Object.keys(BARGAINS).filter((id) => !owes(s, id));
    const ids = Array.from({ length: Math.min(3, pool.length) }, () => pool.splice(randInt(s, pool.length), 1)[0]);
    openOffer(s, {
      type: 'bargain', title: 'Strike a bargain?', canSkip: true, stall: i,
      choices: ids.map((id) => choice('bargain', id, BARGAINS[id].name, BARGAINS[id].boon, 1, { bane: BARGAINS[id].bane })),
    });
    return;
  }
  const one = choice(stall.item, stall.id ?? stall.item, stall.name, stall.text, stall.level, {
    price: stall.price, affordable: motes >= stall.price, rarity: stall.rarity, family: stall.family,
  });
  const choices = stall.item === 'hone' ? honeChoices(s, stall.price) : [one];
  if (choices.length) openOffer(s, { type: 'shop', title: 'Peddler', canSkip: true, choices, stall: i });
  else stall.sold = true;
}

// ---------------------------------------------------------------- gates and clearing

function openGates(s) {
  const p = s.progress;
  const next = depthAt(p.sky, p.island + 1);
  const plans = [];
  if (p.island === ISLANDS_PER_SKY - 1) {
    const keepers = Object.keys(BOSSES).filter((k) => BOSSES[k].keeper && BOSSES[k].sky === p.sky);
    plans.push({ isle: 'boss', boss: keepers[randInt(s, keepers.length)] });
  } else {
    while (plans.length < 2) plans.push(planGate(s, next, plans[0]));
    // The second hand is half the fun, so it is on offer from the start.
    if (next === 1) Object.assign(plans.find((plan) => plan.isle === 'camps') ?? plans[randInt(s, 2)], { isle: 'camps', reward: 'arms', family: null, trial: null, boss: null });
  }
  plans.forEach((plan, i) => {
    const at = s.map.gateSpots[i % s.map.gateSpots.length];
    s.gates.push({ reward: null, family: null, trial: null, boss: null, ...plan, x: at.x, y: at.y, r: 0.7, danger: ISLES[plan.isle].danger, open: 0, armed: false });
    emit(s, 'gateOpen', { x: at.x, y: at.y, isle: plan.isle, reward: plan.reward ?? null });
  });
}

function planGate(s, depth, other) {
  const { sky } = s.progress;
  // Every sort but camps turns up once a sky at most, and never two quiet ones or two of camps side by side.
  const pool = Object.keys(ISLES).filter((id) => ISLES[id].weight && ISLES[id].from <= depth
    && id !== other?.isle && (id === 'camps' || !s.seen.includes(id)) && !(ISLES[id].danger === 0 && other && ISLES[other.isle].danger === 0));
  const isle = weighted(s, pool, (id) => ISLES[id].weight);
  const plan = { isle };
  if (isle === 'lair') plan.boss = Object.keys(BOSSES).find((k) => !BOSSES[k].keeper && BOSSES[k].sky === sky);
  if (isle === 'trial') plan.trial = Object.keys(TRIALS)[randInt(s, Object.keys(TRIALS).length)];
  if (!ISLES[isle].reward) return plan;
  const { offhand } = s.hero;
  const rewards = Object.keys(REWARDS).filter((id) => !(id === 'hone' && !honeChoices(s).length) && !(id === other?.reward && id !== 'charm'));
  plan.reward = weighted(s, rewards, (id) => REWARDS[id].weight * (id === 'arms' ? (offhand ? 0.4 : 2.5) : id === 'feast' && s.hero.hp <= s.hero.maxHp / 2 ? 2 : 1));
  if (plan.reward === 'charm') plan.family = pickFamily(s, other?.family);
  return plan;
}

function goThrough(s, gate) {
  const p = s.progress;
  emit(s, 'gate', { isle: gate.isle, reward: gate.reward });
  if (++p.island > ISLANDS_PER_SKY) {
    p.island = 0;
    p.sky++;
    s.seen = [];
  }
  startIsland(s, gate);
}

function updateGatesAndStalls(s) {
  const h = s.hero;
  for (const g of s.gates) {
    g.open = Math.min(1, g.open + DT / 0.35);
    const touching = dist(g, h) < g.r;
    // A gate that opens under the hero waits for them to step off it, or to stand there and mean it.
    if (!g.armed) g.armed = g.open >= 1 && (!touching || h.stillTime > 1);
    else if (touching) {
      if (s.status === 'cleared') goThrough(s, g);
      else {
        finish(s);
        s.leaving = g;
        s.status = 'cleared';
        givePrizes(s);
      }
      return;
    }
  }
  if (s.status !== 'cleared') return;
  for (let i = 0; i < s.stalls.length; i++) {
    const stall = s.stalls[i];
    if (dist(stall, h) >= stall.r + h.r) stall.armed = true;
    else if (stall.armed && !stall.sold && !h.flying) {
      stall.armed = false;
      touchStall(s, stall, i);
      return;
    }
  }
}

// The island is beaten.
function finish(s) {
  const p = s.progress;
  s.stats.islands++;
  s.telegraphs = [];
  s.rays = [];
  s.shots = s.shots.filter((b) => !b.hostile);
  s.weather = null;
  clearStones(s);
  if (p.isle === 'boss') {
    s.stats.bosses++;
    if (!s.hurtHere) s.stats.untouched++;
  }
  for (const m of s.pickups) if (!m.cache) m.pulled = true;
  if (hasSet(s, 'heart')) heal(s, 1);
  emit(s, 'cleared', { sky: p.sky, island: p.island });
}

// What the island owes the hero, and then whatever the menus lead to.
function givePrizes(s) {
  const p = s.progress;
  const { luck } = ISLES[p.isle];
  if (p.isle === 'boss') {
    heal(s, 2);
    s.prizes.push({ kind: 'pick', lucky: true }, { kind: 'hone' });
  } else if (p.isle === 'lair') s.prizes.push({ kind: 'pick', lucky: true });
  if (p.isle === 'gauntlet' && p.timer > 0) s.prizes.push({ kind: 'charm', lucky: true });
  if (p.reward) s.prizes.push({ kind: p.reward, family: p.family, lucky: luck });
  nextPrize(s);
}

function checkClear(s) {
  const p = s.progress;
  if (s.clearWait > 0) {
    s.clearWait -= DT;
    if (s.clearWait > 0) return;
    if (p.isle === 'boss' && p.sky === SKIES.length - 1) {
      s.status = 'won';
      s.stats.won = true;
      updateScore(s);
      emit(s, 'won', { score: s.score });
      return;
    }
    s.status = 'cleared';
    openGates(s);
    givePrizes(s);
    return;
  }
  if (p.isle === 'gauntlet' && p.timer > 0 && (p.timer = Math.max(0, p.timer - DT)) === 0) emit(s, 'timeUp', {});
  if (p.isle === 'crumble' || s.siege || (!s.waveList.length && p.isle !== 'ambush')) return;
  if (p.wave < s.waveList.length || s.enemies.length || s.spawns.length || s.fuses.length) return;
  s.clearWait = p.boss ? 1.4 : 0.5;
  finish(s);
}

function updateScore(s) {
  const { islands, kills, motes, time, perfects, bosses, won, tier } = s.stats;
  const base = islands * 100 + kills * 5 + motes * 2 + perfects * 10 + bosses * 200 + (won ? 2000 + Math.max(0, 1800 - time) : 0);
  s.score = Math.round(base * (1 + tier * 0.15));
}

export function payout(s) {
  const { islands, bosses, won, tier } = s.stats;
  return Math.round((islands * 2 + bosses * 8 + (won ? 25 : 0)) * (1 + tier * 0.25));
}

// ---------------------------------------------------------------- the tick

function updateShots(s) {
  const n = s.shots.length;
  for (let i = 0; i < n; i++) {
    const b = s.shots[i];
    if (!b.gone) (b.hostile ? updateHostileShot : updateFriendlyShot)(s, b);
  }
  s.shots = s.shots.filter((b) => !b.gone);
}

export function step(s, input = {}) {
  if (s.status !== 'play' && s.status !== 'cleared') return [];
  s.events = [];
  s.tick++;
  s.stats.time += DT;
  updateHero(s, input);
  updateWeather(s);
  updateGround(s);
  if (s.status !== 'dead') {
    updateFlowField(s);
    updateSurge(s);
    updateArms(s);
    updateCompany(s);
    updateWaves(s);
    updateEnemies(s);
    updateRays(s);
    updateTrap(s);
    updateTelegraphs(s);
    updateShots(s);
    updateGourds(s);
    updateMines(s);
    updateFields(s);
    updateTrails(s);
    updateDecoys(s);
    updateFuses(s);
    s.enemies = s.enemies.filter((e) => !e.dead);
  }
  // Gates and pickups open menus or move on, so they come last.
  if (s.status !== 'dead') {
    const chest = updatePickups(s);
    if (chest) {
      if (s.trap) {
        s.trap.opened++;
        s.trap.wait = 1;
        if (s.trap.opened === 3) s.stats.vaults++;
        emit(s, 'trap', { opened: s.trap.opened });
      }
      s.prizes.push({ kind: 'chest', lucky: chest > 1 });
      nextPrize(s);
    }
  }
  if (s.status === 'play') checkClear(s);
  if (s.status === 'play' || s.status === 'cleared') updateGatesAndStalls(s);
  countLeft(s);
  if (s.status !== 'won') updateScore(s);
  return takeEvents(s);
}
