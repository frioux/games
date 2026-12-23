// Emberdeep: pure rules for one floor. No DOM, no Math.random, no Date.
// All randomness flows from `state.rng`, so a level plus an action list replays exactly.
//
// The heart of it: every foe shows its blow a turn ahead, every blow shoves, and everything on the
// floor (walls, pits, spikes, fire, oil, barrels, other foes) hurts foes as much as it hurts you.
//
// Level (plain data, input to createState):
//   { seed, name, biome: 'crypt'|'cavern'|'ember', w, h, tiles: string[w*h], start: {x,y},
//     mobs: [{kind,x,y,affix?}], items: [{kind,x,y,loot?,ttl?}], oil?: [index], exits?: [{x,y,gate}],
//     light?, spikePeriod?, loadout? (see carryOf), par?, tip?, twist?,
//     reward?: null|'boon'|'rare' (what clearing the floor pays; none in a trial),
//     sealed? (no leaving until every foe is down), final? (its boss ends the run), pool?: [boon id], tier?, ambush?: [kind] }
//
// State (read it, mutate it only through act):
//   w, h, name, biome, tip, par, twist, tier, light, sealed, cleared, exits, exit (the one taken)
//   tiles[i]  'floor'|'wall'|'door'|'locked'|'stairs'|'spikes'|'pit'|'cracked'|'torch'  (i = y*w+x)
//   open[i]   true once a 'door' has been opened;  fire[i] turns it will still burn;  oil[i] boolean;  visible[i]
//   hero      {id:0, kind, x, y, hp, maxHp, atk, keys, gems, ember, maxEmber, inv:{potion,bomb,knife,blink,frost},
//              skills:[{id,plus}], boons:[id], shield, phoenixUsed, fell, blows, cast}
//   mobs      [{id, kind, x, y, hp, maxHp, affix, awake, frozen, stun, burn, ward, face:{dx,dy}, rest, cool, hidden, dug, raged, intent}]
//             hidden: a mimic posing as a chest. dug: a burrower under its mound, out of reach. stray: came with the dusk, and is worth nothing.
//             intent: null | {type, dx?, dy?, tiles?, reach? (lanes to either side)}. Types: strike bite arrow charge blast sweep chain gust dive (these
//             move with the foe when it is shoved) and lob erupt raise leap slam (these stay on their tiles).
//             `wait`: turns before it even begins to fall; big blows give two turns' warning.
//   items     [{id, kind, x, y, loot?, ttl?, lit?}]  kinds: gem heart key chest cursed hoard barrel brazier decoy, and carried items
//   status    'play'|'choosing'|'floorDone'|'dead'|'won';  choices: boon ids while choosing;  offer {rare, rerolls}
//   grit (extra health for every ordinary foe), swift (clear by this tick for extra gems), dusk (from this tick on, strays keep coming, more and more of them)
//   turns (hero turns), tick (world clock), kills, gemsGot/gemsTotal (gems lying on the floor), earned (gems gained here)
//   combo, comboClock (a chain lasts while a foe falls every 3 turns);  free (this is a free step: the world is standing still)
//   tally     counts for achievements: {cause: n, 'foe:kind': n, hurt, cast, purse, bestCombo, bestTurn}
//   spikesUp, spikesRise (they rise at the end of the coming turn);  quickReady (the next action is free)
//   threats   [{x, y, source, damage, id?, wait?}]  source: an intent type, 'spikes' or 'fire'. A 'raise' does no damage.
//
// Actions: {type:'move',dx,dy} {type:'wait'} {type:'use',item,dx?,dy?} {type:'skill',slot,dx?,dy?}
//          once the floor is cleared: {type:'leave',i} (straight to exit i)
//          while choosing: {type:'boon',id} {type:'reroll'} {type:'skip'}
// act() returns ordered events {type, phase, ...}; phase 0 hero, 1 mobs, 2 hazards and aftermath.
// Positions are {x,y}. Hero id is 0.
//   move {id,from,to,how:'step'|'charge'|'blink'|'shove'|'dash'|'swap'|'leap'|'erupt'|'leave'}   attack {id,target,dir}  (target null: nobody hit)
//   hurt {id,amount,hp,by}  block {id}  clang {id}  heavy {id}  bribe {cost}  heal {id:0,amount,hp}  revive {id:0,hp}
//   crash {id,at,dir,into:'wall'|'mob'|'thing'}   fall {id,kind,at,climbs}   ignite {id}   fire {tiles}
//   die {id,kind,at,by}   dead {by}   win {at}   clear {at,swift}   dusk {}   floorDone {at,gate}   combo {n,by,at}   ember {amount,ember,at}   pay {amount,at}
//   pickup {item:{id,kind},at}   open {at,tile:'door'|'locked'|'chest'|'cursed',loot?}   fade {at}
//   use {item}   skill {id,dir?,tiles}   throw {item,from,path}   shoot {id,path}   explode {at,tiles}   slam {id,tiles}   gust {id,tiles,dir}
//   roll {id,from,to}   tip {id,at,dir}   lit {id,at}   place {id,kind,at}   gone {id,at}   destroy {at}
//   telegraph {id,kind,tiles}   freeze {ids}   stun {id}   ward {id,from}   reveal {id,at}   dig {id}   chain {id,path}   rage {id}
//   wake {id}   spawn {id,kind,at}   spikes {up}   quick {}   free {}   boonOffer {choices}   boon {id}
import { BOONS, FOES, HEROES, SKILLS } from './content.js';

const CARRIED = ['potion', 'bomb', 'knife', 'blink', 'frost'];
const AIMED = ['bomb', 'knife', 'blink'];
const SOLID = ['chest', 'cursed', 'barrel', 'brazier', 'decoy'];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const AROUND = [...DIRS, [1, 1], [1, -1], [-1, 1], [-1, -1]];
const ENVIRONMENT = ['crash', 'spikes', 'pit', 'fire', 'blast', 'foe'];
// These do not pause for breath after a blow: they strike and come on again in the same turn.
const RELENTLESS = ['skeleton', 'bones', 'bat', 'shield', 'beetle', 'slimelet'];
const FIREPROOF = ['imp', 'king'];
const CHAIN_TURNS = 3;
const DUSK_EVERY = 5;
const DUSK_DEEPENS = 25;
const SWIFT_GEMS = 4;
const REROLL_COST = 5;
const BRIBE = 15;
export const SKIP_GEMS = 6;

function hashString(text) {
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
function random(box) {
  box.rng = (box.rng + 0x6d2b79f5) >>> 0;
  let t = box.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const randInt = (box, n) => Math.floor(random(box) * n);

// One of the keys of {key: weight}.
function weighted(box, weights) {
  const entries = Object.entries(weights);
  let roll = random(box) * entries.reduce((sum, [, w]) => sum + w, 0);
  return (entries.find(([, w]) => (roll -= w) < 0) ?? entries.at(-1))[0];
}

/** Dice that live inside plain data: `box.rng` is a number. */
export function dice(box) {
  return {
    next: () => random(box),
    int: (n) => randInt(box, n),
    pick: (list) => list[randInt(box, list.length)],
    weighted: (weights) => weighted(box, weights),
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = randInt(box, i + 1);
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}
export const makeRng = (seed) => dice({ rng: hashString(String(seed)) });

// ---------------------------------------------------------------- board queries

const inside = (s, x, y) => x >= 0 && y >= 0 && x < s.w && y < s.h;
const tileAt = (s, x, y) => (inside(s, x, y) ? s.tiles[y * s.w + x] : 'wall');
const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const chebyshev = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const same = (a, b) => a.x === b.x && a.y === b.y;
const spotOf = (t) => ({ x: t.x, y: t.y });
const mobAt = (s, x, y) => s.mobs.find((m) => m.x === x && m.y === y);
const solidAt = (s, x, y) => s.items.find((i) => i.x === x && i.y === y && SOLID.includes(i.kind));
const looseAt = (s, x, y) => s.items.find((i) => i.x === x && i.y === y && !SOLID.includes(i.kind));
const heroAt = (s, x, y) => s.hero.x === x && s.hero.y === y;
const has = (s, boon) => s.hero.boons.includes(boon);
const stacks = (s, boon) => s.hero.boons.filter((id) => id === boon).length;
const isBoss = (m) => Boolean(FOES[m.kind].boss);
const flies = (m) => Boolean(FOES[m.kind].fly) && !(isBoss(m) && m.stun > 0);
const fireproof = (m) => FIREPROOF.includes(m.kind) || m.affix === 'burning';
const targetable = (m) => !m.hidden && !m.dug;

/** Too heavy to shove just now. */
export const isHeavy = (m) => (Boolean(FOES[m.kind].heavy) || m.affix === 'stout') && !m.stun && !m.frozen;

function blocksSight(s, x, y) {
  const tile = tileAt(s, x, y);
  if (tile === 'door') return !s.open[y * s.w + x];
  return tile === 'wall' || tile === 'torch' || tile === 'cracked' || tile === 'locked';
}

function walkable(s, x, y) {
  const tile = tileAt(s, x, y);
  if (tile === 'door') return s.open[y * s.w + x];
  return tile === 'floor' || tile === 'stairs' || tile === 'spikes';
}

const free = (s, x, y) => walkable(s, x, y) && !mobAt(s, x, y) && !solidAt(s, x, y) && !heroAt(s, x, y);

function mobCanEnter(s, mob, x, y) {
  if (heroAt(s, x, y) || mobAt(s, x, y) || solidAt(s, x, y)) return false;
  if (mob.kind === 'wisp') return x > 0 && y > 0 && x < s.w - 1 && y < s.h - 1;
  if (flies(mob)) return walkable(s, x, y) || tileAt(s, x, y) === 'pit';
  return walkable(s, x, y) && !(s.spikesUp && tileAt(s, x, y) === 'spikes') && (!s.fire[y * s.w + x] || fireproof(mob));
}

/** Tiles from (x,y) stepping (dx,dy), excluding the origin, for as long as `open(x,y)` holds. */
function line(x, y, dx, dy, open, max = 99) {
  const tiles = [];
  for (let i = 1; i <= max && open(x + dx * i, y + dy * i); i++) tiles.push({ x: x + dx * i, y: y + dy * i });
  return tiles;
}

const sightLine = (s, from, dx, dy, max) => line(from.x, from.y, dx, dy, (x, y) => !blocksSight(s, x, y), max);

function square(s, cx, cy) {
  const tiles = [];
  for (let y = cy - 1; y <= cy + 1; y++) {
    for (let x = cx - 1; x <= cx + 1; x++) if (inside(s, x, y)) tiles.push({ x, y });
  }
  return tiles;
}

// What a foe is after: a false lantern if there is one, else the hero.
const quarry = (s) => s.items.find((i) => i.kind === 'decoy') ?? s.hero;

// ---------------------------------------------------------------- field of view

/** Symmetric shadowcasting (after Albert Ford). Returns a boolean per tile. */
export function computeFov(s, ox, oy, radius) {
  const visible = new Array(s.w * s.h).fill(false);
  visible[oy * s.w + ox] = true;
  const limit = (radius + 0.5) ** 2;
  for (const [ax, ay, bx, by] of [[1, 0, 0, -1], [1, 0, 0, 1], [0, 1, 1, 0], [0, 1, -1, 0]]) {
    // (ax,ay) runs along a row, (bx,by) points away from the origin.
    const scan = (depth, start, end) => {
      if (depth > radius) return;
      let prevWall = null;
      const last = Math.ceil(depth * end - 0.5);
      for (let col = Math.floor(depth * start + 0.5); col <= last; col++) {
        const x = ox + ax * col + bx * depth;
        const y = oy + ay * col + by * depth;
        const wall = !inside(s, x, y) || blocksSight(s, x, y);
        const symmetric = col >= depth * start && col <= depth * end;
        if ((wall || symmetric) && inside(s, x, y) && col * col + depth * depth <= limit) visible[y * s.w + x] = true;
        const slope = (2 * col - 1) / (2 * depth);
        if (prevWall === true && !wall) start = slope;
        if (prevWall === false && wall) scan(depth + 1, start, slope);
        prevWall = wall;
      }
      if (prevWall === false) scan(depth + 1, start, end);
    };
    scan(1, -1, 1);
  }
  return visible;
}

// ---------------------------------------------------------------- setup

function newMob(s, { kind, x, y, affix = null }) {
  const tough = FOES[kind].boss && s.tier >= 4;
  const hp = Math.floor(FOES[kind].hp * (tough ? 1.5 : 1)) + (affix === 'stout' ? 3 : 0) + (FOES[kind].boss || FOES[kind].cost < 1 ? 0 : s.grit);
  return {
    id: s.nextId++, kind, x, y, hp, maxHp: hp, affix, awake: false, frozen: 0, stun: 0, burn: 0, ward: affix === 'warded' ? 1 : 0,
    face: { dx: 0, dy: 1 }, rest: false, cool: 0, hidden: kind === 'mimic', dug: false, raged: false, intent: null, beat: 0,
  };
}

/** A new hero of a kind, as the `carry` into a first floor. */
export function newHero(kind) {
  const { hp, inv, gems, skill } = HEROES[kind];
  return {
    kind, hp, maxHp: hp, atk: 1, inv: { potion: 0, bomb: 0, knife: 0, blink: 0, frost: 0, ...inv }, gems, ember: 2, maxEmber: 5,
    skills: [{ id: skill, plus: false }], boons: [], phoenixUsed: false, fell: 0, blows: 0, cast: 0,
  };
}

export function createState(level, carry) {
  const from = carry ?? level.loadout ?? {};
  const maxHp = from.maxHp ?? 5;
  const size = level.tiles.length;
  const hero = {
    id: 0, kind: 'keeper', x: level.start.x, y: level.start.y, hp: maxHp, atk: 1, keys: 0, gems: 0, ember: 0, maxEmber: 5,
    phoenixUsed: false, fell: 0, blows: 0, cast: 0, ...from, maxHp,
    inv: { potion: 0, bomb: 0, knife: 0, blink: 0, frost: 0, ...from.inv },
    skills: (from.skills ?? []).map((k) => ({ ...k })), boons: [...(from.boons ?? [])], shield: false,
  };
  const s = {
    w: level.w, h: level.h, name: level.name ?? '', biome: level.biome ?? 'crypt', tip: level.tip ?? '', par: level.par ?? 0,
    twist: level.twist ?? null, tier: level.tier ?? 0, reward: level.reward ?? null, sealed: Boolean(level.sealed),
    final: Boolean(level.final), pool: level.pool ?? Object.keys(BOONS), ambush: level.ambush ?? ['bones'],
    exits: level.exits ?? [], exit: null, cleared: false, light: level.light ?? 12,
    rng: hashString(String(level.seed ?? 'emberdeep')), nextId: 1,
    tiles: level.tiles.slice(), open: new Array(size).fill(false), fire: new Array(size).fill(0), oil: new Array(size).fill(false),
    visible: [], hero, mobs: [], items: [], status: 'play', choices: [], offer: null,
    grit: level.grit ?? 0, swift: level.swift ?? 0, dusk: level.dusk ?? 0, turns: 0, tick: 0, kills: 0, gemsGot: 0, gemsTotal: 0, earned: 0, combo: 0, comboClock: 0, free: false, tally: {},
    spikePeriod: level.spikePeriod ?? 3, spikesUp: false, spikesRise: false, quickReady: false, threats: [],
  };
  for (const i of level.oil ?? []) s.oil[i] = true;
  s.mobs = level.mobs.map((m) => newMob(s, m));
  s.items = level.items.map((i) => ({ ...i, id: s.nextId++ }));
  s.gemsTotal = s.items.filter((i) => i.kind === 'gem').length;
  hero.shield = has(s, 'aegis');
  if (has(s, 'bombbag')) hero.inv.bomb++;
  if (has(s, 'belt')) hero.inv.knife += 2;
  if (has(s, 'slowmatch')) hero.ember = hero.maxEmber;
  if (has(s, 'pact') && hero.hp > 1) hero.hp--;
  refresh(s, []);
  return s;
}

/** What the hero takes to the next floor. */
export function carryOf(s) {
  const { kind, hp, maxHp, atk, inv, gems, ember, maxEmber, skills, boons, phoenixUsed, fell, blows, cast } = s.hero;
  return {
    kind, hp, maxHp, atk, inv: { ...inv }, gems, ember, maxEmber, skills: skills.map((k) => ({ ...k })), boons: [...boons],
    phoenixUsed, fell, blows, cast,
  };
}

// Deep enough to act on without touching the original.
function cloneState(s) {
  return {
    ...s,
    tiles: s.tiles.slice(), open: s.open.slice(), fire: s.fire.slice(), oil: s.oil.slice(),
    hero: { ...s.hero, inv: { ...s.hero.inv }, skills: s.hero.skills.map((k) => ({ ...k })), boons: s.hero.boons.slice() },
    mobs: s.mobs.map((m) => ({ ...m, intent: m.intent && { ...m.intent } })), items: s.items.map((i) => ({ ...i })),
    choices: s.choices.slice(), offer: s.offer && { ...s.offer }, tally: { ...s.tally },
  };
}

// Recomputes everything derived from the board: sight, waking and threats.
function refresh(s, events) {
  const { hero } = s;
  s.visible = computeFov(s, hero.x, hero.y, s.light);
  for (const m of s.mobs) {
    if (m.awake || m.hidden || !(s.visible[m.y * s.w + m.x] || s.tick >= 10 || s.tier >= 5)) continue;
    m.awake = true;
    events.push({ type: 'wake', phase: 2, id: m.id });
  }
  s.spikesUp = s.tick > 0 && s.tick % s.spikePeriod === 0;
  s.spikesRise = (s.tick + 1) % s.spikePeriod === 0;
  s.quickReady = has(s, 'quick') && (s.turns + 1) % 5 === 0;
  s.threats = [];
  if (s.status !== 'play' && s.status !== 'choosing') return;
  const add = (tiles, source, damage, id, wait = 0) => {
    for (const { x, y } of tiles) s.threats.push({ x, y, source, damage, id, wait });
  };
  for (const m of s.mobs) if (m.intent) add(intentTiles(s, m), m.intent.type, DAMAGE[m.intent.type], m.id, m.intent.wait);
  s.tiles.forEach((tile, i) => {
    const at = { x: i % s.w, y: Math.floor(i / s.w) };
    if (tile === 'spikes' && s.spikesRise) add([at], 'spikes', 1);
    if (s.fire[i] > 0) add([at], 'fire', 1);
  });
  for (const item of s.items) if (item.lit) add(square(s, item.x, item.y), 'blast', 2);
}

// What each telegraphed attack does to the hero.
const DAMAGE = {
  strike: 1, bite: 2, arrow: 1, charge: 2, blast: 2, sweep: 2, chain: 1, gust: 2, dive: 2, lob: 1, erupt: 1, raise: 0, leap: 2, slam: 2,
};
// What any of them does to a foe that is in the way.
const FRIENDLY = 2;

// The middle lane first, then those beside it, out to `reach`.
const lanes = (reach) => [0, -1, 1, -2, 2].slice(0, 1 + reach * 2);

function intentTiles(s, m) {
  const { type, dx, dy, tiles } = m.intent;
  switch (type) {
    case 'strike':
    case 'bite':
      return [{ x: m.x + dx, y: m.y + dy }];
    case 'arrow':
    case 'chain':
      return sightLine(s, m, dx, dy);
    case 'charge':
      return line(m.x, m.y, dx, dy, (x, y) => walkable(s, x, y) || tileAt(s, x, y) === 'pit');
    case 'blast':
      return square(s, m.x, m.y);
    case 'sweep':
      return [-1, 0, 1].map((k) => ({ x: m.x + dx + dy * k, y: m.y + dy + dx * k })).filter((t) => !blocksSight(s, t.x, t.y));
    case 'gust':
    case 'dive':
      return lanes(m.intent.reach).flatMap((k) => line(m.x + dy * k, m.y + dx * k, dx, dy, (x, y) => !blocksSight(s, x, y)));
    default:
      return tiles;
  }
}

// ---------------------------------------------------------------- legality

const isUnit = (dx, dy) => DIRS.some(([x, y]) => x === dx && y === dy);

// Somewhere to land. Exits do not count: leaving is always done on foot.
const landing = (s, t) => free(s, t.x, t.y) && tileAt(s, t.x, t.y) !== 'stairs';

function blinkTarget(s, dx, dy) {
  const flight = line(s.hero.x, s.hero.y, dx, dy, (x, y) => walkable(s, x, y) || tileAt(s, x, y) === 'pit', 4);
  return flight.findLast((t) => landing(s, t));
}

function thrownPath(s, dx, dy, range) {
  const path = [];
  for (const t of sightLine(s, s.hero, dx, dy, range)) {
    path.push(t);
    const mob = mobAt(s, t.x, t.y);
    if ((mob && !mob.dug) || solidAt(s, t.x, t.y)) break;
  }
  return path;
}

function dashPath(s, dx, dy, range) {
  const open = (x, y) => (walkable(s, x, y) || tileAt(s, x, y) === 'pit') && !solidAt(s, x, y);
  const run = line(s.hero.x, s.hero.y, dx, dy, open, range);
  return run.slice(0, run.findLastIndex((t) => landing(s, t)) + 1);
}

// The first foe in a line, for hook and swap.
function firstFoe(s, dx, dy) {
  for (const t of sightLine(s, s.hero, dx, dy, 7)) {
    const mob = mobAt(s, t.x, t.y);
    if (mob && !mob.dug) return targetable(mob) ? mob : null;
    if (solidAt(s, t.x, t.y)) return null;
  }
  return null;
}

const lureSpot = (s, dx, dy) => line(s.hero.x, s.hero.y, dx, dy, (x, y) => landing(s, { x, y }) && !looseAt(s, x, y), 3).at(-1);

export const skillCost = (s, skill) => (has(s, 'thrift') && s.hero.cast % 2 === 1 ? 0 : SKILLS[skill.id].cost);

function canCast(s, { slot, dx, dy }) {
  const { hero } = s;
  const skill = hero.skills[slot];
  if (!skill || hero.ember < skillCost(s, skill)) return false;
  if (SKILLS[skill.id].aim && !isUnit(dx, dy)) return false;
  switch (skill.id) {
    case 'heave': {
      const mob = mobAt(s, hero.x + dx, hero.y + dy);
      return Boolean(mob && targetable(mob));
    }
    case 'dash':
      return dashPath(s, dx, dy, skill.plus ? 5 : 3).length > 0;
    case 'bolt':
      return sightLine(s, hero, dx, dy, 1).length > 0;
    case 'flare':
      return s.mobs.some((m) => targetable(m) && chebyshev(m, hero) <= (skill.plus ? 3 : 2) && s.visible[m.y * s.w + m.x]);
    case 'whirl':
      return s.mobs.some((m) => targetable(m) && chebyshev(m, hero) === 1);
    case 'hook':
      return Boolean(firstFoe(s, dx, dy));
    case 'swap': {
      const mob = firstFoe(s, dx, dy);
      return Boolean(mob && walkable(s, mob.x, mob.y) && tileAt(s, mob.x, mob.y) !== 'stairs');
    }
    default:
      return Boolean(lureSpot(s, dx, dy));
  }
}

function canLunge(s, dx, dy) {
  const { x, y } = s.hero;
  const far = mobAt(s, x + 2 * dx, y + 2 * dy);
  return has(s, 'lunge') && far && targetable(far) && landing(s, { x: x + dx, y: y + dy });
}

// A barrel rolls and a brazier tips; a barrel against a wall stays put.
function canPush(s, item, dx, dy) {
  const [x, y] = [item.x + dx, item.y + dy];
  if (item.kind === 'decoy') return false;
  if (item.kind === 'barrel') return Boolean(mobAt(s, x, y)) || ((walkable(s, x, y) || tileAt(s, x, y) === 'pit') && !solidAt(s, x, y));
  return true;
}

export function isLegal(s, action) {
  const { type, item, dx, dy } = action;
  const { hero } = s;
  if (s.status === 'choosing') {
    if (type === 'boon') return s.choices.includes(action.id);
    return type === 'skip' || (type === 'reroll' && hero.gems >= rerollCost(s));
  }
  if (s.status !== 'play') return false;
  if (type === 'wait') return true;
  if (type === 'leave') return s.cleared && Boolean(s.exits[action.i]);
  if (type === 'skill') return canCast(s, action);
  if (type === 'move') {
    if (!isUnit(dx, dy)) return false;
    const [x, y] = [hero.x + dx, hero.y + dy];
    const mob = mobAt(s, x, y);
    if (mob) return !mob.dug;
    const solid = solidAt(s, x, y);
    if (solid) return canPush(s, solid, dx, dy);
    if (tileAt(s, x, y) === 'stairs') return !s.sealed || s.cleared;
    return walkable(s, x, y) || tileAt(s, x, y) === 'door' || (tileAt(s, x, y) === 'locked' && hero.keys > 0);
  }
  if (type !== 'use' || !CARRIED.includes(item) || !hero.inv[item]) return false;
  if (item === 'potion') return hero.hp < hero.maxHp && !has(s, 'hunger');
  if (item === 'frost') return s.mobs.some((m) => targetable(m) && s.visible[m.y * s.w + m.x]);
  if (!isUnit(dx, dy)) return false;
  if (item === 'blink') return Boolean(blinkTarget(s, dx, dy));
  return thrownPath(s, dx, dy, 1).length > 0;
}

export function legalActions(s) {
  if (s.status === 'choosing') {
    return [...s.choices.map((id) => ({ type: 'boon', id })), { type: 'reroll' }, { type: 'skip' }].filter((a) => isLegal(s, a));
  }
  const actions = [{ type: 'wait' }, { type: 'use', item: 'potion' }, { type: 'use', item: 'frost' }, ...s.exits.map((_, i) => ({ type: 'leave', i }))];
  for (const [dx, dy] of DIRS) {
    actions.push({ type: 'move', dx, dy });
    for (const item of AIMED) actions.push({ type: 'use', item, dx, dy });
  }
  s.hero.skills.forEach(({ id }, slot) => {
    if (!SKILLS[id].aim) actions.push({ type: 'skill', slot });
    else for (const [dx, dy] of DIRS) actions.push({ type: 'skill', slot, dx, dy });
  });
  return actions.filter((a) => isLegal(s, a));
}

// ---------------------------------------------------------------- damage

function hurtHero(c, amount, by) {
  const { s } = c;
  const { hero } = s;
  if (s.status !== 'play' || amount <= 0) return;
  if (hero.shield) {
    hero.shield = false;
    c.emit('block', { id: 0 });
    return;
  }
  if (has(s, 'blood') && hero.gems >= BRIBE) {
    hero.gems -= BRIBE;
    c.emit('bribe', { cost: BRIBE });
    return;
  }
  hero.hp = Math.max(0, hero.hp - amount);
  s.tally.hurt = (s.tally.hurt ?? 0) + amount;
  c.emit('hurt', { id: 0, amount, hp: hero.hp, by });
  if (hero.hp > 0) return;
  if (has(s, 'phoenix') && !hero.phoenixUsed) {
    hero.phoenixUsed = true;
    hero.hp = Math.min(3, hero.maxHp);
    c.emit('revive', { id: 0, hp: hero.hp });
    setFire(c, square(s, hero.x, hero.y).filter((t) => !same(t, hero)), 3);
    return;
  }
  s.status = 'dead';
  c.emit('dead', { by });
}

function heal(c, amount, fed = false) {
  const { s } = c;
  const { hero } = s;
  if (has(s, 'hunger') && !fed) return;
  const gained = Math.min(amount, hero.maxHp - hero.hp);
  if (gained <= 0) return;
  hero.hp += gained;
  c.emit('heal', { id: 0, amount: gained, hp: hero.hp });
}

function pay(c, amount, at) {
  const { s } = c;
  s.hero.gems += amount;
  s.earned += amount;
  s.tally.purse = Math.max(s.tally.purse ?? 0, s.hero.gems);
  c.emit('pay', { amount, at });
}

// Ember past the brim is not wasted: it hardens into a gem.
function kindle(c, amount, at) {
  const { hero } = c.s;
  const kept = Math.min(amount, hero.maxEmber - hero.ember);
  hero.ember += kept;
  if (kept > 0) c.emit('ember', { amount: kept, ember: hero.ember, at });
  if (amount > kept) pay(c, 1, at);
}

function reveal(c, m) {
  m.hidden = false;
  m.awake = true;
  c.emit('reveal', { id: m.id, at: spotOf(m) });
}

// `dir` is the way the blow travels; a raised shield stops one that comes from the front.
function hurtMob(c, m, amount, by, dir) {
  const { s } = c;
  if (!s.mobs.includes(m) || m.dug || amount <= 0) return;
  if (m.hidden) reveal(c, m);
  m.awake = true;
  if (m.kind === 'shield' && dir && !m.stun && !m.frozen && ['hero', 'knife', 'foe'].includes(by)
    && dir.dx === -m.face.dx && dir.dy === -m.face.dy) {
    c.emit('clang', { id: m.id });
    return;
  }
  if (m.ward > 0) {
    m.ward--;
    c.emit('block', { id: m.id });
    return;
  }
  // Rulers barely feel a blade, but the deep itself hits them hard.
  const dealt = isBoss(m) && ['crash', 'blast', 'foe'].includes(by) ? amount * 2 : amount;
  m.hp = Math.max(0, m.hp - dealt);
  c.emit('hurt', { id: m.id, amount: dealt, hp: m.hp, by });
  if (m.hp === 0) return killMob(c, m, by);
  if (m.kind === 'queen') shed(c, m);
  if (isBoss(m) && !m.raged && m.hp <= m.maxHp / 2) {
    m.raged = true;
    c.emit('rage', { id: m.id });
    if (m.kind === 'moth') s.light = 3;
  }
}

function shed(c, queen) {
  const { s } = c;
  if (s.mobs.length >= 6) return;
  const spots = AROUND.map(([dx, dy]) => ({ x: queen.x + dx, y: queen.y + dy })).filter((t) => free(s, t.x, t.y));
  if (spots.length) spawn(c, 'slimelet', spots[randInt(s, spots.length)]);
}

function spawn(c, kind, at, stray = false) {
  const { s } = c;
  const mob = { ...newMob(s, { kind, x: at.x, y: at.y }), stray };
  mob.awake = true;
  mob.hidden = false;
  s.mobs.push(mob);
  c.emit('spawn', { id: mob.id, kind, at: spotOf(at) });
}

function killMob(c, m, by) {
  const { s } = c;
  const { hero } = s;
  const at = spotOf(m);
  const burning = m.burn > 0 || by === 'fire';
  s.mobs.splice(s.mobs.indexOf(m), 1);
  c.emit('die', { id: m.id, kind: m.kind, at, by });
  // A spark that burns itself out is nobody's kill.
  if (by !== 'fuse') credit(c, m, by, at);
  if (isBoss(m)) return topple(c, at);
  if (by === 'pit') return;
  if ((m.kind === 'spark' && (m.intent || ['blast', 'fuse', 'fire'].includes(by))) || m.affix === 'volatile') explode(c, at.x, at.y);
  if (has(s, 'pyre') && burning) setFire(c, square(s, at.x, at.y).filter((t) => !same(t, hero)), 2);
  if (has(s, 'powder') && by !== 'fuse' && hero.fell % 3 === 0 && !m.stray) explode(c, at.x, at.y, true);
}

function credit(c, m, by, at) {
  const { s } = c;
  const { hero } = s;
  const env = ENVIRONMENT.includes(by);
  const petty = m.kind === 'bones' || m.kind === 'slimelet';
  s.combo++;
  s.comboClock = CHAIN_TURNS;
  s.tally.bestCombo = Math.max(s.tally.bestCombo ?? 0, s.combo);
  s.tally.bestTurn = Math.max(s.tally.bestTurn ?? 0, ++c.credited);
  c.emit('combo', { n: s.combo, by, at });
  // Dawdling must not pay.
  if (m.stray) return;
  s.kills++;
  hero.fell++;
  s.tally[by] = (s.tally[by] ?? 0) + 1;
  s.tally[`foe:${m.kind}`] = (s.tally[`foe:${m.kind}`] ?? 0) + 1;
  if (!petty) {
    const gems = 1 + (s.combo >= 3 ? 1 : 0) + (hero.kind === 'magpie' ? 1 : 0) + (s.twist === 'gilded' ? 1 : 0)
      + (has(s, 'gilded') && s.combo >= 2 ? 1 : 0) + (by === 'pit' && has(s, 'longfall') ? 2 : 0)
      + (m.affix ? 4 : 0) + (m.kind === 'mimic' ? 4 : 0) + (isBoss(m) ? 14 : 0);
    pay(c, gems * (has(s, 'greedy') ? 2 : 1), at);
    kindle(c, 1 + (env ? 1 : 0) + (by === 'pit' && has(s, 'longfall') ? 1 : 0) + (has(s, 'showman') && s.combo >= 3 ? 1 : 0), at);
  }
  if (has(s, 'leech') && hero.fell % 6 === 0) heal(c, 1);
  if (has(s, 'hunger') && hero.fell % 3 === 0) heal(c, 1, true);
}

// When a ruler falls, everything it called up falls with it.
function topple(c, at) {
  const { s } = c;
  for (const m of s.mobs.splice(0)) c.emit('die', { id: m.id, kind: m.kind, at: spotOf(m), by: 'ruler' });
  if (!s.final || s.status !== 'play') return;
  s.status = 'won';
  c.emit('win', { at });
}

const lift = (s, item) => s.items.splice(s.items.indexOf(item), 1);

function remove(c, item) {
  lift(c.s, item);
  c.emit('gone', { id: item.id, at: spotOf(item) });
}

function explode(c, x, y, harmless = false) {
  const { s } = c;
  const tiles = square(s, x, y);
  c.emit('explode', { at: { x, y }, tiles });
  for (const t of tiles) {
    if (tileAt(s, t.x, t.y) !== 'cracked') continue;
    s.tiles[t.y * s.w + t.x] = 'floor';
    c.emit('destroy', { at: t });
  }
  const hit = (t) => tiles.some((u) => same(u, t));
  const barrels = s.items.filter((i) => i.kind === 'barrel' && hit(i));
  for (const b of barrels) remove(c, b);
  for (const m of s.mobs.filter((o) => hit(o) && !o.dug)) {
    const [dx, dy] = [Math.sign(m.x - x), Math.sign(m.y - y)];
    if (has(s, 'slowburn')) ignite(c, m);
    hurtMob(c, m, 2 + (has(s, 'blastcoat') ? 1 : 0), 'blast');
    shove(c, m, dx, dy, 1);
  }
  if (hit(s.hero) && !harmless && !has(s, 'blastcoat')) {
    hurtHero(c, 2, 'blast');
    shoveHero(c, Math.sign(s.hero.x - x), Math.sign(s.hero.y - y), 1);
  }
  setFire(c, has(s, 'slowburn') ? tiles.filter((t) => !same(t, s.hero)) : tiles.filter((t) => s.oil[t.y * s.w + t.x]), 3);
  for (const b of barrels) explode(c, b.x, b.y, harmless);
}

// ---------------------------------------------------------------- fire

function ignite(c, m) {
  if (!c.s.mobs.includes(m) || m.dug || m.hidden || fireproof(m) || m.burn >= 2) return;
  m.burn = 2;
  m.awake = true;
  c.emit('ignite', { id: m.id });
}

// Lights the tiles that can burn, and any oil that touches them, all at once.
function setFire(c, tiles, turns) {
  const { s } = c;
  const lit = [];
  const queue = tiles.filter((t) => walkable(s, t.x, t.y)).map((t) => ({ x: t.x, y: t.y, turns }));
  const done = new Set();
  while (queue.length) {
    const t = queue.pop();
    const i = t.y * s.w + t.x;
    if (done.has(i)) continue;
    done.add(i);
    s.fire[i] = Math.max(s.fire[i], t.turns);
    s.oil[i] = false;
    lit.push({ x: t.x, y: t.y });
    for (const [dx, dy] of DIRS) if (inside(s, t.x + dx, t.y + dy) && s.oil[i + dx + dy * s.w]) queue.push({ x: t.x + dx, y: t.y + dy, turns: 4 });
  }
  if (!lit.length) return;
  c.emit('fire', { tiles: lit });
  for (const m of s.mobs.filter((o) => !flies(o) && s.fire[o.y * s.w + o.x])) ignite(c, m);
}

// ---------------------------------------------------------------- shoving

const crashDamage = (s) => 1 + (s.hero.kind === 'keeper' ? 1 : 0) + stacks(s, 'crusher');

// Drives a foe up to `dist` tiles, or until something stops it. It may be dead, burning or down a pit afterwards.
// `soft`: it is being dragged, so it stops short instead of crashing. `own`: the hero's own doing.
function shove(c, m, dx, dy, dist, { crash = 0, soft = false, own = false } = {}) {
  const { s } = c;
  if (!s.mobs.includes(m) || m.dug || (!dx && !dy)) return;
  if (m.hidden) reveal(c, m);
  if (isHeavy(m)) {
    c.emit('heavy', { id: m.id });
    return;
  }
  if (own && has(s, 'hothands')) ignite(c, m);
  const from = spotOf(m);
  const slide = () => {
    if (!same(from, m)) c.emit('move', { id: m.id, from, to: spotOf(m), how: 'shove' });
  };
  for (let i = 0; i < (m.frozen ? 99 : dist); i++) {
    const [x, y] = [m.x + dx, m.y + dy];
    const tile = tileAt(s, x, y);
    const solid = solidAt(s, x, y);
    const other = mobAt(s, x, y);
    if (heroAt(s, x, y)) break;
    if (tile === 'pit' && !other) {
      if (!flies(m)) {
        slide();
        c.emit('fall', { id: m.id, kind: m.kind, at: { x, y }, climbs: isBoss(m) });
        if (isBoss(m)) return hurtMob(c, m, 5, 'pit');
        Object.assign(m, { x, y, ward: 0 });
        return hurtMob(c, m, m.hp, 'pit');
      }
    } else if (other || solid || !walkable(s, x, y)) {
      if (soft) break;
      slide();
      crashInto(c, m, { x, y }, { dx, dy }, other, solid, crashDamage(s) + crash);
      return;
    }
    Object.assign(m, { x, y });
    if (s.fire[y * s.w + x] && !flies(m)) ignite(c, m);
    if (tile === 'spikes' && !flies(m)) {
      slide();
      return hurtMob(c, m, 2, 'spikes');
    }
  }
  slide();
}

function crashInto(c, m, at, dir, other, solid, damage) {
  const { s } = c;
  c.emit('crash', { id: m.id, at, dir, into: other ? 'mob' : solid ? 'thing' : 'wall' });
  if (has(s, 'aftershock')) stunMob(c, m, 1);
  if (tileAt(s, at.x, at.y) === 'cracked') {
    s.tiles[at.y * s.w + at.x] = 'floor';
    c.emit('destroy', { at });
  }
  hurtMob(c, m, damage, 'crash');
  if (other) {
    hurtMob(c, other, damage, 'crash');
    if (has(s, 'domino')) shove(c, other, dir.dx, dir.dy, 1);
  }
  if (solid?.kind === 'brazier') ignite(c, m);
  if (solid?.kind === 'barrel' && s.items.includes(solid)) {
    remove(c, solid);
    explode(c, at.x, at.y);
  }
}

function shoveHero(c, dx, dy, dist, bruise = 0) {
  const { s } = c;
  const { hero } = s;
  if (s.status !== 'play' || (!dx && !dy)) return;
  const from = spotOf(hero);
  const slide = () => {
    if (!same(from, hero)) c.emit('move', { id: 0, from, to: spotOf(hero), how: 'shove' });
  };
  for (let i = 0; i < dist; i++) {
    const [x, y] = [hero.x + dx, hero.y + dy];
    const tile = tileAt(s, x, y);
    if (tile === 'pit') {
      slide();
      c.emit('fall', { id: 0, kind: 'hero', at: { x, y }, climbs: true });
      return hurtHero(c, 2, 'pit');
    }
    if (!landing(s, { x, y })) {
      slide();
      return hurtHero(c, bruise, 'crash');
    }
    Object.assign(hero, { x, y });
    if (tile === 'spikes') {
      slide();
      return hurtHero(c, 1, 'spikes');
    }
  }
  slide();
  gather(c);
}

function stunMob(c, m, turns) {
  if (!c.s.mobs.includes(m)) return;
  // One extra, since this same turn's mob phase uses one up.
  m.stun = Math.max(m.stun, turns + 1);
  m.awake = true;
  m.intent = null;
  c.emit('stun', { id: m.id });
}

// ---------------------------------------------------------------- hero

const blowDamage = (s) => s.hero.atk + (has(s, 'glass') ? 2 : 0) + (has(s, 'goldedge') && s.hero.gems >= 20 ? 1 : 0);

function strike(c, target) {
  const { s } = c;
  const { hero } = s;
  const dirTo = (m) => ({ dx: Math.sign(m.x - hero.x), dy: Math.sign(m.y - hero.y) });
  const beside = has(s, 'cleave') ? s.mobs.filter((m) => m !== target && targetable(m) && manhattan(m, hero) === 1) : [];
  c.emit('attack', { id: 0, target: target.id, dir: dirTo(target) });
  for (const [m, dir] of [target, ...beside].map((o) => [o, dirTo(o)])) {
    if (m.hidden) reveal(c, m);
    // The shove comes first, so that even a dying foe flies into its friends.
    shove(c, m, dir.dx, dir.dy, has(s, 'boots') ? 2 : 1, { own: true });
    hurtMob(c, m, blowDamage(s), 'hero', dir);
    if (has(s, 'tinder') && ++hero.blows % 3 === 0) ignite(c, m);
  }
}

function collect(c, item) {
  const { s } = c;
  const { hero } = s;
  if (item.kind === 'heart' && (hero.hp >= hero.maxHp || has(s, 'hunger'))) return;
  lift(s, item);
  const at = spotOf(item);
  c.emit('pickup', { item: { id: item.id, kind: item.kind }, at });
  if (item.kind === 'gem') {
    s.gemsGot++;
    pay(c, 1, at);
  } else if (item.kind === 'hoard') pay(c, 8, at);
  else if (item.kind === 'heart') heal(c, 1);
  else if (item.kind === 'key') hero.keys++;
  else hero.inv[item.kind]++;
}

function gather(c) {
  const item = looseAt(c.s, c.s.hero.x, c.s.hero.y);
  if (item) collect(c, item);
}

function enter(c, x, y, how) {
  const { s } = c;
  const { hero } = s;
  c.emit('move', { id: 0, from: spotOf(hero), to: { x, y }, how });
  Object.assign(hero, { x, y });
  if (tileAt(s, x, y) === 'spikes' && s.spikesUp) hurtHero(c, 1, 'spikes');
  if (s.status !== 'play') return;
  if (s.fire[y * s.w + x] && has(s, 'salamander') && !s.cleared) kindle(c, 1, { x, y });
  gather(c);
  if (tileAt(s, x, y) !== 'stairs') return;
  s.exit = s.exits.find((e) => e.x === x && e.y === y)?.gate ?? null;
  s.status = 'floorDone';
  c.emit('floorDone', { at: { x, y }, gate: s.exit });
}

function openChest(c, item) {
  const { s } = c;
  const at = spotOf(item);
  lift(s, item);
  if (item.kind === 'cursed') {
    c.emit('open', { at, tile: 'cursed', loot: 'gems' });
    pay(c, 10, at);
    const spots = square(s, at.x, at.y).filter((t) => free(s, t.x, t.y) && tileAt(s, t.x, t.y) === 'floor');
    for (const kind of s.ambush) {
      if (spots.length) spawn(c, kind, spots.splice(randInt(s, spots.length), 1)[0]);
    }
    return;
  }
  const loot = item.loot ?? (random(s) < 0.4 ? 'gems' : CARRIED[randInt(s, CARRIED.length)]);
  c.emit('open', { at, tile: 'chest', loot });
  if (loot === 'gems') pay(c, 5, at);
  else if (loot === 'key') s.hero.keys++;
  else s.hero.inv[loot]++;
}

// Rolls until something stops it, then goes off.
function kickBarrel(c, barrel, dx, dy) {
  const { s } = c;
  const from = spotOf(barrel);
  lift(s, barrel);
  const to = { ...from };
  while (free(s, to.x + dx, to.y + dy) && !s.fire[to.y * s.w + to.x]) {
    to.x += dx;
    to.y += dy;
  }
  const next = { x: to.x + dx, y: to.y + dy };
  const lost = tileAt(s, next.x, next.y) === 'pit' && !mobAt(s, next.x, next.y);
  c.emit('roll', { id: barrel.id, from, to: lost ? next : to });
  c.emit('gone', { id: barrel.id, at: lost ? next : to });
  if (!lost) explode(c, to.x, to.y);
}

// Spills its coals up to 3 tiles ahead.
function tipBrazier(c, brazier, dx, dy) {
  const { s } = c;
  lift(s, brazier);
  c.emit('tip', { id: brazier.id, at: spotOf(brazier), dir: { dx, dy } });
  setFire(c, [brazier, ...line(brazier.x, brazier.y, dx, dy, (x, y) => walkable(s, x, y) && !solidAt(s, x, y), 3)], 3);
}

function move(c, dx, dy) {
  const { s } = c;
  const { hero } = s;
  const [x, y] = [hero.x + dx, hero.y + dy];
  const i = y * s.w + x;
  const mob = mobAt(s, x, y);
  if (mob) return strike(c, mob);
  if (canLunge(s, dx, dy)) {
    const far = mobAt(s, x + dx, y + dy);
    enter(c, x, y, 'step');
    if (s.status === 'play') strike(c, far);
    return;
  }
  const solid = solidAt(s, x, y);
  if (solid?.kind === 'barrel') return kickBarrel(c, solid, dx, dy);
  if (solid?.kind === 'brazier') return tipBrazier(c, solid, dx, dy);
  if (solid) return openChest(c, solid);
  if (s.tiles[i] === 'locked') {
    hero.keys--;
    s.tiles[i] = 'door';
    s.open[i] = true;
    c.emit('open', { at: { x, y }, tile: 'locked' });
    return;
  }
  if (s.tiles[i] === 'door' && !s.open[i]) {
    s.open[i] = true;
    c.emit('open', { at: { x, y }, tile: 'door' });
  }
  if (s.free && has(s, 'trail')) setFire(c, [spotOf(hero)], 2);
  enter(c, x, y, 'step');
}

function use(c, item, dx, dy) {
  const { s } = c;
  const { hero } = s;
  c.emit('use', { item });
  hero.inv[item]--;
  if (item === 'potion') heal(c, 3);
  if (item === 'frost') {
    const seen = s.mobs.filter((m) => targetable(m) && s.visible[m.y * s.w + m.x]);
    for (const m of seen) Object.assign(m, { frozen: isBoss(m) ? 2 : 4, intent: null, awake: true, burn: 0 });
    c.emit('freeze', { ids: seen.map((m) => m.id) });
  }
  if (item === 'blink') {
    const to = blinkTarget(s, dx, dy);
    enter(c, to.x, to.y, 'blink');
  }
  if (item === 'bomb') {
    const path = thrownPath(s, dx, dy, 3);
    c.emit('throw', { item, from: spotOf(hero), path });
    explode(c, path.at(-1).x, path.at(-1).y);
  }
  if (item === 'knife') throwKnife(c, dx, dy);
}

function throwKnife(c, dx, dy) {
  const { s } = c;
  const path = has(s, 'skewer') ? sightLine(s, s.hero, dx, dy) : thrownPath(s, dx, dy, 99);
  const barrel = solidAt(s, path.at(-1).x, path.at(-1).y);
  const before = s.kills;
  c.emit('throw', { item: 'knife', from: spotOf(s.hero), path });
  // Farthest first, so that foes shoved along a line do not pile into one another.
  for (const m of path.map((t) => mobAt(s, t.x, t.y)).filter((m) => m && !m.dug).reverse()) {
    if (has(s, 'hardthrow')) shove(c, m, dx, dy, 2, { own: true });
    hurtMob(c, m, 2, 'knife', { dx, dy });
  }
  if (barrel?.kind === 'barrel' && s.items.includes(barrel)) {
    remove(c, barrel);
    explode(c, barrel.x, barrel.y);
  }
  if (has(s, 'homing') && s.kills > before) s.hero.inv.knife++;
}

function cast(c, slot, dx, dy) {
  const { s } = c;
  const { hero } = s;
  const { id, plus } = hero.skills[slot];
  const extra = has(s, 'brand') ? 1 : 0;
  hero.ember -= skillCost(s, hero.skills[slot]);
  hero.cast++;
  s.tally.cast = (s.tally.cast ?? 0) + 1;
  const announce = (tiles) => c.emit('skill', { id, ...(dx !== undefined && { dir: { dx, dy } }), tiles });
  const foesOn = (tiles) => tiles.map((t) => mobAt(s, t.x, t.y)).filter((m) => m && !m.dug);
  switch (id) {
    case 'heave': {
      const mob = mobAt(s, hero.x + dx, hero.y + dy);
      announce([spotOf(mob)]);
      shove(c, mob, dx, dy, 4, { crash: plus ? 1 : 0, own: true });
      hurtMob(c, mob, 1 + extra + (plus ? 1 : 0), 'skill');
      return;
    }
    case 'dash': {
      const path = dashPath(s, dx, dy, plus ? 5 : 3);
      const from = spotOf(hero);
      const struck = foesOn(path);
      announce(path);
      enter(c, path.at(-1).x, path.at(-1).y, 'dash');
      for (const m of struck) hurtMob(c, m, (plus ? 3 : 2) + extra, 'skill');
      if (has(s, 'trail')) setFire(c, [from, ...path.slice(0, -1)], 2);
      return;
    }
    case 'bolt': {
      const tiles = sightLine(s, hero, dx, dy, plus ? 7 : 4);
      announce(tiles);
      for (const m of foesOn(tiles)) {
        ignite(c, m);
        hurtMob(c, m, 1 + extra + (plus ? 1 : 0), 'skill');
      }
      for (const b of tiles.map((t) => solidAt(s, t.x, t.y))) if (b?.kind === 'barrel') b.lit = true;
      return setFire(c, tiles, 2);
    }
    case 'flare': {
      const reach = plus ? 3 : 2;
      const all = s.tiles.map((_, i) => ({ x: i % s.w, y: Math.floor(i / s.w) }));
      const tiles = all.filter((t) => chebyshev(t, hero) <= reach && s.visible[t.y * s.w + t.x] && !blocksSight(s, t.x, t.y));
      announce(tiles);
      for (const m of foesOn(tiles)) {
        stunMob(c, m, 2);
        hurtMob(c, m, extra + (plus ? 1 : 0), 'skill');
      }
      return;
    }
    case 'hook': {
      const mob = firstFoe(s, dx, dy);
      announce(line(hero.x, hero.y, dx, dy, (x, y) => !same({ x: x - dx, y: y - dy }, mob)));
      shove(c, mob, -dx, -dy, manhattan(mob, hero) - 1, { soft: true, own: true });
      stunMob(c, mob, 1);
      hurtMob(c, mob, extra + (plus ? 1 : 0), 'skill');
      return;
    }
    case 'swap': {
      const mob = firstFoe(s, dx, dy);
      const [here, there] = [spotOf(hero), spotOf(mob)];
      announce([there]);
      Object.assign(mob, here);
      c.emit('move', { id: mob.id, from: there, to: here, how: 'swap' });
      enter(c, there.x, there.y, 'swap');
      if (plus) stunMob(c, mob, 2);
      hurtMob(c, mob, extra, 'skill');
      return;
    }
    case 'whirl': {
      const tiles = square(s, hero.x, hero.y);
      announce(tiles);
      for (const m of foesOn(tiles)) {
        shove(c, m, Math.sign(m.x - hero.x), Math.sign(m.y - hero.y), plus ? 4 : 2, { own: true });
        hurtMob(c, m, (plus ? 3 : 2) + extra, 'skill');
      }
      return;
    }
    default: {
      const at = lureSpot(s, dx, dy);
      announce([at]);
      for (const old of s.items.filter((i) => i.kind === 'decoy')) breakDecoy(c, old);
      const decoy = { id: s.nextId++, kind: 'decoy', ...at, ttl: 4, bursts: plus };
      s.items.push(decoy);
      c.emit('place', { id: decoy.id, kind: 'decoy', at });
    }
  }
}

function breakDecoy(c, decoy) {
  if (!c.s.items.includes(decoy)) return;
  remove(c, decoy);
  if (decoy.bursts) explode(c, decoy.x, decoy.y);
}

// ---------------------------------------------------------------- boons

const RARITY_WEIGHT = { 0: 1, 1: 10, 2: 7, 3: 2.5 };

// These would do nothing for whoever has the other already.
const pointless = (s, id) =>
  (id === 'unbroken' && s.hero.kind === 'wick') || (id === 'hearty' && has(s, 'glass')) || (id === 'leech' && has(s, 'hunger'));

/** Boon ids this hero could take. `rare`: from the top shelf. `cursed`: only curses. Uses the state's dice. */
export function rollBoons(s, { rare = false, cursed = false, count = 3 } = {}) {
  const held = new Set(s.hero.boons.map((id) => BOONS[id].fam));
  const pool = {};
  for (const id of s.pool) {
    const { fam, rarity, max = 1 } = BOONS[id];
    if (stacks(s, id) >= max || pointless(s, id)) continue;
    if (cursed ? rarity !== 0 : rare && rarity < 2) continue;
    // Families already begun turn up more, so that builds come together.
    pool[id] = (rare ? (rarity === 3 ? 6 : 1) : RARITY_WEIGHT[rarity]) * (held.has(fam) ? 1.7 : 1);
  }
  const picks = [];
  while (picks.length < count && Object.keys(pool).length) {
    const id = weighted(s, pool);
    picks.push(id);
    delete pool[id];
    // At most one curse among honest offers.
    if (!cursed && BOONS[id].rarity === 0) for (const key of Object.keys(pool)) if (BOONS[key].rarity === 0) delete pool[key];
  }
  return picks;
}

export const rerollCost = (s) => REROLL_COST * 2 ** (s.offer?.rerolls ?? 0);

/** Adds a boon and whatever it brings at once. `emit` receives (type, data). */
export function gainBoon(s, id, emit = () => {}) {
  const { hero } = s;
  hero.boons.push(id);
  emit('boon', { id });
  if (id === 'hearty') {
    hero.maxHp++;
    heal({ s, emit }, 2);
  } else if (id === 'slowmatch') hero.ember = ++hero.maxEmber;
  else if (id === 'edge') hero.atk++;
  else if (id === 'aegis') hero.shield = true;
  else if (id === 'bombbag') hero.inv.bomb++;
  else if (id === 'belt') hero.inv.knife += 2;
  else if (id === 'deepwick') {
    hero.maxEmber += 2;
    hero.ember = hero.maxEmber;
  }
  if (has(s, 'glass')) {
    hero.maxHp = Math.min(3, hero.maxHp);
    hero.hp = Math.min(hero.hp, hero.maxHp);
  }
}

function choose(c, action) {
  const { s } = c;
  if (action.type === 'reroll') {
    s.hero.gems -= rerollCost(s);
    s.offer.rerolls++;
    s.choices = rollBoons(s, s.offer);
    c.emit('boonOffer', { choices: s.choices.slice() });
    return;
  }
  s.choices = [];
  s.offer = null;
  s.status = 'play';
  if (action.type === 'boon') gainBoon(s, action.id, c.emit);
  else pay(c, SKIP_GEMS, spotOf(s.hero));
}

// The last foe is down: the fires die, everything within reach comes flying in and a boon is offered.
function checkClear(c) {
  const { s } = c;
  if (!(s.reward || s.sealed) || s.cleared || s.status !== 'play' || s.mobs.some((m) => !m.hidden)) return;
  s.cleared = true;
  if (!s.reward) return c.emit('clear', { at: spotOf(s.hero), swift: false });
  s.fire.fill(0);
  const swift = s.tick <= s.swift;
  c.emit('clear', { at: spotOf(s.hero), swift });
  if (swift) pay(c, SWIFT_GEMS, spotOf(s.hero));
  const dist = distances(s, s.hero);
  const near = ({ x, y }) => [[0, 0], ...DIRS].some(([dx, dy]) => dist[(y + dy) * s.w + x + dx] < Infinity);
  for (const item of s.items.filter(near)) {
    if (item.kind === 'chest') openChest(c, item);
    else if (!SOLID.includes(item.kind)) collect(c, item);
  }
  for (const item of s.items) item.lit = false;
  s.offer = { rare: s.reward === 'rare', rerolls: 0 };
  s.choices = rollBoons(s, s.offer);
  s.status = 'choosing';
  c.emit('boonOffer', { choices: s.choices.slice() });
}

// ---------------------------------------------------------------- mobs: moving

function moveMob(c, m, x, y, how = 'step') {
  const { s } = c;
  const from = spotOf(m);
  const i = from.y * s.w + from.x;
  c.emit('move', { id: m.id, from, to: { x, y }, how });
  Object.assign(m, { x, y });
  if (m.kind === 'beetle' && s.tiles[i] === 'floor' && !s.fire[i]) s.oil[i] = true;
  if (m.affix === 'burning') setFire(c, [from], 2);
}

// Walking distance to the quarry, ignoring other mobs so that crowds still queue up sensibly. A mimic lying in wait never makes way, though.
function distances(s, goal) {
  const dist = new Array(s.w * s.h).fill(Infinity);
  const start = goal.y * s.w + goal.x;
  dist[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    for (const [dx, dy] of DIRS) {
      const x = (i % s.w) + dx;
      const y = Math.floor(i / s.w) + dy;
      const j = y * s.w + x;
      if (!walkable(s, x, y) || solidAt(s, x, y) || mobAt(s, x, y)?.hidden || dist[j] <= dist[i] + 1) continue;
      dist[j] = dist[i] + 1;
      queue.push(j);
    }
  }
  return dist;
}

const neighbours = (s, m) =>
  DIRS.map(([dx, dy]) => ({ x: m.x + dx, y: m.y + dy })).filter((t) => mobCanEnter(s, m, t.x, t.y));

// Steps to the neighbour with the lowest score, if it beats `current`.
function moveBest(c, m, score, current) {
  let best = null;
  let bestScore = current;
  for (const t of neighbours(c.s, m)) {
    const value = score(t);
    if (value < bestScore) [best, bestScore] = [t, value];
  }
  if (best) moveMob(c, m, best.x, best.y);
  return Boolean(best);
}

function chase(c, m) {
  const { s } = c;
  const goal = quarry(s);
  // Longer axis first: breaks ties toward a diagonal approach, which reads as deliberate.
  const straight = (t) => manhattan(t, goal) + Math.min(Math.abs(t.x - goal.x), Math.abs(t.y - goal.y)) / 100;
  if (!flies(m)) {
    const dist = distances(s, goal);
    const here = dist[m.y * s.w + m.x];
    if (here < Infinity) return moveBest(c, m, (t) => dist[t.y * s.w + t.x] + straight(t) / 1000, here);
  }
  return moveBest(c, m, straight, straight(m));
}

const retreat = (c, m) => moveBest(c, m, (t) => -manhattan(t, quarry(c.s)), -manhattan(m, quarry(c.s)));

function look(s, m) {
  const goal = quarry(s);
  const [dx, dy] = [goal.x - m.x, goal.y - m.y];
  if (dx || dy) m.face = Math.abs(dx) > Math.abs(dy) ? { dx: Math.sign(dx), dy: 0 } : { dx: 0, dy: Math.sign(dy) };
}

// ---------------------------------------------------------------- mobs: deciding

function telegraph(c, m, intent) {
  m.intent = intent;
  if (intent.dx !== undefined) m.face = { dx: intent.dx, dy: intent.dy };
  c.emit('telegraph', { id: m.id, kind: intent.type, tiles: intentTiles(c.s, m) });
}

// Direction toward the quarry if they share a row or column with `open` tiles all the way.
function aim(s, m, open, range) {
  const goal = quarry(s);
  if (m.x !== goal.x && m.y !== goal.y) return null;
  const distance = manhattan(m, goal);
  if (distance > range) return null;
  const dx = Math.sign(goal.x - m.x);
  const dy = Math.sign(goal.y - m.y);
  return line(m.x, m.y, dx, dy, open, distance - 1).length === distance - 1 ? { dx, dy } : null;
}

const beside = (s, m) => manhattan(m, quarry(s)) === 1;

// Steps in and, unless `slow`, raises its weapon in the same turn.
function closeIn(c, m, type = 'strike', slow = false) {
  const { s } = c;
  if (!beside(s, m)) {
    chase(c, m);
    if (slow || !beside(s, m)) return;
  }
  look(s, m);
  telegraph(c, m, { type, ...m.face });
}

// Free floor within 2 tiles of a foe, where whatever gets up can reach the hero and be reached.
function nearby(s, m) {
  const spots = [];
  const dist = distances(s, s.hero);
  for (let y = m.y - 2; y <= m.y + 2; y++) {
    for (let x = m.x - 2; x <= m.x + 2; x++) if (free(s, x, y) && tileAt(s, x, y) === 'floor' && !s.fire[y * s.w + x] && dist[y * s.w + x] < Infinity) spots.push({ x, y });
  }
  return spots;
}

function summon(c, m, kinds) {
  const { s } = c;
  const spots = nearby(s, m).filter((t) => manhattan(t, s.hero) > 2);
  for (const kind of kinds) {
    if (!spots.length || s.mobs.length >= 5) return;
    spawn(c, kind, spots.splice(randInt(s, spots.length), 1)[0]);
  }
}

function daze(c, m, turns) {
  m.stun = turns;
  c.emit('stun', { id: m.id });
}

function kingTurn(c, m) {
  const { s } = c;
  const beats = m.raged ? ['cross', 'ring', 'tired', 'summon'] : ['step', 'cross', 'step', 'ring', 'tired', 'summon'];
  switch (beats[m.beat++ % beats.length]) {
    case 'cross':
      return telegraph(c, m, { type: 'slam', tiles: DIRS.flatMap(([dx, dy]) => sightLine(s, m, dx, dy)) });
    case 'ring': {
      const reach = m.raged ? 2 : 1;
      const tiles = [];
      for (let y = m.y - reach; y <= m.y + reach; y++) {
        for (let x = m.x - reach; x <= m.x + reach; x++) if (!same(m, { x, y }) && !blocksSight(s, x, y)) tiles.push({ x, y });
      }
      return telegraph(c, m, { type: 'slam', tiles, wait: m.raged ? 1 : 0 });
    }
    case 'summon':
      return summon(c, m, m.raged ? ['spark', 'skeleton', 'imp'] : ['spark', 'skeleton']);
    case 'tired':
      return daze(c, m, 2);
    default:
      closeIn(c, m);
  }
}

function queenTurn(c, m) {
  const { s } = c;
  const beats = m.raged ? ['leap', 'tired', 'leap', 'tired', 'step'] : ['step', 'leap', 'tired', 'step'];
  switch (beats[m.beat++ % beats.length]) {
    case 'leap': {
      const at = spotOf(quarry(s));
      return telegraph(c, m, { type: 'leap', at, tiles: square(s, at.x, at.y).filter((t) => !blocksSight(s, t.x, t.y)), wait: 1 });
    }
    case 'tired':
      return daze(c, m, 2);
    default:
      closeIn(c, m, 'sweep');
  }
}

function gaolerTurn(c, m) {
  const { s } = c;
  if (beside(s, m)) return closeIn(c, m, 'sweep');
  const dir = aim(s, m, (x, y) => !blocksSight(s, x, y), 8);
  if (dir && m.cool <= 0) return telegraph(c, m, { type: 'chain', ...dir });
  m.cool--;
  if (m.raged && m.beat++ % 4 === 0) return summon(c, m, ['bones']);
  chase(c, m);
}

function mothTurn(c, m) {
  const { s } = c;
  const beat = (m.raged ? ['gust', 'dive', 'summon'] : ['gust', 'dive', 'flit', 'summon'])[m.beat++ % (m.raged ? 3 : 4)];
  const goal = quarry(s);
  if (beat === 'summon') return summon(c, m, m.raged ? ['skeleton', 'spark', 'bat'] : ['spark', 'skeleton']);
  const offset = (t) => Math.min(Math.abs(t.x - goal.x), Math.abs(t.y - goal.y));
  if (beat === 'flit') return moveBest(c, m, offset, offset(m));
  telegraph(c, m, { type: beat, ...m.face, reach: (beat === 'gust' ? 1 : 0) + (m.raged ? 1 : 0) });
}

function think(c, m) {
  const { s } = c;
  const goal = quarry(s);
  look(s, m);
  switch (m.kind) {
    case 'slime':
    case 'wisp':
      m.rest = !m.rest;
      if (m.rest) closeIn(c, m);
      return;
    case 'bat': {
      const options = neighbours(s, m);
      if (!beside(s, m) && random(s) < 0.25 && options.length) {
        const t = options[randInt(s, options.length)];
        moveMob(c, m, t.x, t.y);
      } else if (!beside(s, m)) chase(c, m);
      if (beside(s, m)) closeIn(c, m);
      return;
    }
    case 'archer': {
      if (m.cool-- > 0) return;
      const dir = aim(s, m, (x, y) => !blocksSight(s, x, y), 7);
      if (dir) return telegraph(c, m, { type: 'arrow', ...dir });
      if (manhattan(m, goal) <= 2 && retreat(c, m)) return;
      const offset = (t) => Math.min(Math.abs(t.x - goal.x), Math.abs(t.y - goal.y));
      if (!moveBest(c, m, offset, offset(m))) chase(c, m);
      return;
    }
    case 'ram': {
      const dir = aim(s, m, (x, y) => walkable(s, x, y) && !solidAt(s, x, y), 8);
      if (dir) return telegraph(c, m, { type: 'charge', ...dir });
      chase(c, m);
      return;
    }
    case 'spark':
      if (!beside(s, m)) chase(c, m);
      if (beside(s, m)) telegraph(c, m, { type: 'blast' });
      return;
    case 'mimic':
      return closeIn(c, m, 'bite', true);
    case 'mole':
      if (m.cool-- > 0) return;
      m.dug = true;
      m.burn = 0;
      c.emit('dig', { id: m.id });
      return telegraph(c, m, { type: 'erupt', tiles: [spotOf(goal)] });
    case 'imp': {
      if (m.cool-- > 0) {
        if (manhattan(m, goal) <= 3) retreat(c, m);
        return;
      }
      if (chebyshev(m, goal) > 5) return void chase(c, m);
      const tiles = [[0, 0], ...DIRS].map(([dx, dy]) => ({ x: goal.x + dx, y: goal.y + dy })).filter((t) => walkable(s, t.x, t.y));
      return telegraph(c, m, { type: 'lob', tiles, wait: 1 });
    }
    case 'hexer': {
      if (s.mobs.every((o) => o.kind === 'hexer' || o.stray)) return closeIn(c, m);
      const friends = s.mobs.filter((o) => targetable(o) && !o.ward && o.kind !== 'hexer').sort((a, b) => manhattan(a, m) - manhattan(b, m));
      if (m.cool-- <= 0 && friends.length) {
        friends[0].ward = 1;
        m.cool = 1;
        c.emit('ward', { id: friends[0].id, from: m.id });
      } else if (manhattan(m, goal) <= 4) retreat(c, m);
      return;
    }
    case 'bonecaller': {
      if (m.cool-- <= 0 && s.mobs.filter((o) => o.kind === 'bones').length < 3) {
        const [spot] = nearby(s, m).sort((a, b) => manhattan(a, goal) - manhattan(b, goal));
        if (spot) {
          m.cool = 2;
          return telegraph(c, m, { type: 'raise', tiles: [spot] });
        }
      }
      if (manhattan(m, goal) <= 3) retreat(c, m);
      return;
    }
    case 'brute':
      m.rest = !m.rest;
      if (m.rest) closeIn(c, m, 'sweep');
      return;
    case 'king':
      return kingTurn(c, m);
    case 'queen':
      return queenTurn(c, m);
    case 'gaoler':
      return gaolerTurn(c, m);
    case 'moth':
      return mothTurn(c, m);
    default:
      closeIn(c, m);
  }
}

// ---------------------------------------------------------------- mobs: carrying out a telegraphed attack

const hittable = (s, t) => heroAt(s, t.x, t.y) || mobAt(s, t.x, t.y)?.dug === false || ['barrel', 'decoy'].includes(solidAt(s, t.x, t.y)?.kind);
const whoIsAt = (s, t) => (heroAt(s, t.x, t.y) ? 0 : mobAt(s, t.x, t.y)?.id ?? null);

// Lands a blow on whoever or whatever is on a tile. `close`: near enough for thorns to answer.
function hitTile(c, m, t, { damage, dir, push = 0, close = false }) {
  const { s } = c;
  if (heroAt(s, t.x, t.y)) {
    const before = s.hero.hp;
    hurtHero(c, damage, m.kind);
    if (m.kind === 'wisp' && s.hero.hp < before && s.hero.ember > 0) {
      s.hero.ember--;
      c.emit('ember', { amount: -1, ember: s.hero.ember, at: spotOf(s.hero) });
    }
    if (push) shoveHero(c, dir.dx, dir.dy, push);
    if (close && has(s, 'thorns')) hurtMob(c, m, 2, 'thorns');
    return;
  }
  const other = mobAt(s, t.x, t.y);
  if (other) {
    hurtMob(c, other, FRIENDLY, 'foe', dir);
    if (push) shove(c, other, dir.dx, dir.dy, push);
    return;
  }
  const solid = solidAt(s, t.x, t.y);
  if (solid?.kind === 'decoy') breakDecoy(c, solid);
  if (solid?.kind === 'barrel') {
    remove(c, solid);
    explode(c, solid.x, solid.y);
  }
}

function resolve(c, m) {
  const { s } = c;
  const { type, dx, dy, at } = m.intent;
  const dir = { dx, dy };
  if (type === 'blast') return killMob(c, m, 'fuse');
  const tiles = intentTiles(s, m);
  const damage = DAMAGE[type];
  m.intent = null;
  // For attacks that fly down a line: how far they get.
  const stop = tiles.findIndex((t) => hittable(s, t));
  const path = stop < 0 ? tiles : tiles.slice(0, stop + 1);
  switch (type) {
    case 'strike':
    case 'bite':
      c.emit('attack', { id: m.id, target: whoIsAt(s, tiles[0]), dir });
      return hitTile(c, m, tiles[0], { damage, dir, close: true });
    case 'sweep':
      c.emit('attack', { id: m.id, target: null, dir });
      c.emit('slam', { id: m.id, tiles });
      for (const t of tiles.filter((u) => hittable(s, u))) hitTile(c, m, t, { damage, dir, push: 2, close: true });
      return;
    case 'arrow':
      c.emit('shoot', { id: m.id, path });
      m.cool = 1;
      if (stop >= 0) hitTile(c, m, tiles[stop], { damage, dir });
      return;
    case 'chain': {
      c.emit('chain', { id: m.id, path });
      m.cool = 1;
      if (stop < 0) return daze(c, m, 2);
      const t = tiles[stop];
      const caught = mobAt(s, t.x, t.y);
      const hero = heroAt(s, t.x, t.y);
      hitTile(c, m, t, { damage, dir: { dx: -dx, dy: -dy } });
      if (caught) shove(c, caught, -dx, -dy, stop, { soft: true });
      if (hero) shoveHero(c, -dx, -dy, stop);
      return;
    }
    case 'charge': {
      const end = tiles.findIndex((t) => hittable(s, t) || solidAt(s, t.x, t.y) || tileAt(s, t.x, t.y) === 'pit');
      const run = end < 0 ? tiles : tiles.slice(0, end);
      if (run.length) moveMob(c, m, run.at(-1).x, run.at(-1).y, 'charge');
      const met = tiles[end];
      if (met && hittable(s, met)) {
        c.emit('attack', { id: m.id, target: whoIsAt(s, met), dir });
        return hitTile(c, m, met, { damage, dir, push: 2, close: true });
      }
      if (met && tileAt(s, met.x, met.y) === 'pit') return shove(c, m, dx, dy, 1);
      return daze(c, m, 2);
    }
    case 'dive': {
      // Bowls through everyone in the lane and ends up dazed against the far wall.
      for (const t of tiles.filter((u) => hittable(s, u)).reverse()) hitTile(c, m, t, { damage, dir, push: 1 });
      const end = tiles.findLast((t) => (dx ? t.y === m.y : t.x === m.x) && free(s, t.x, t.y));
      if (end) moveMob(c, m, end.x, end.y, 'charge');
      return daze(c, m, 3);
    }
    case 'gust': {
      c.emit('gust', { id: m.id, tiles, dir });
      const caught = (u) => tiles.some((t) => same(t, u));
      const along = (u) => u.x * dx + u.y * dy;
      for (const o of s.mobs.filter((u) => u !== m && caught(u)).sort((a, b) => along(b) - along(a))) shove(c, o, dx, dy, 3);
      if (caught(s.hero)) shoveHero(c, dx, dy, 3, damage);
      return;
    }
    case 'lob':
      c.emit('throw', { item: 'flame', from: spotOf(m), path: [tiles[0]] });
      m.cool = 2;
      for (const solid of tiles.map((t) => solidAt(s, t.x, t.y))) {
        if (solid?.kind === 'barrel') solid.lit = true;
        if (solid?.kind === 'decoy') breakDecoy(c, solid);
      }
      return setFire(c, tiles, 3);
    case 'raise':
      if (free(s, tiles[0].x, tiles[0].y)) spawn(c, 'bones', tiles[0]);
      else c.emit('fade', { at: tiles[0] });
      return;
    case 'erupt': {
      const [t] = tiles;
      m.dug = false;
      m.cool = 1;
      if (hittable(s, t) && !same(t, m)) {
        // Whoever is on top gets tossed aside to make room.
        const [ox, oy] = DIRS.find(([px, py]) => free(s, t.x + px, t.y + py)) ?? [0, 0];
        hitTile(c, m, t, { damage, dir: { dx: ox, dy: oy }, push: 1 });
      }
      const to = free(s, t.x, t.y) ? t : spotOf(m);
      c.emit('move', { id: m.id, from: spotOf(m), to, how: 'erupt' });
      Object.assign(m, to);
      return;
    }
    case 'leap': {
      c.emit('slam', { id: m.id, tiles });
      for (const t of tiles.filter((u) => hittable(s, u) && !same(u, m))) {
        hitTile(c, m, t, { damage, dir: { dx: Math.sign(t.x - at.x), dy: Math.sign(t.y - at.y) }, push: 1 });
      }
      const land = [at, ...tiles].find((t) => free(s, t.x, t.y));
      if (land) moveMob(c, m, land.x, land.y, 'leap');
      return;
    }
    default:
      c.emit('slam', { id: m.id, tiles });
      for (const t of tiles.filter((u) => hittable(s, u) && !same(u, m))) hitTile(c, m, t, { damage, dir: { dx: 0, dy: 0 } });
      if (m.raged) setFire(c, tiles.filter((t) => (t.x + t.y) % 2 === 0), 2);
  }
}

// Telegraphed attacks all land before anyone moves, so the threatened tiles never lie.
function mobPhase(c) {
  const { s } = c;
  const roster = s.mobs.slice();
  const acted = new Set();
  for (const m of roster) {
    if (s.status !== 'play') return;
    if (!m.intent || !s.mobs.includes(m)) continue;
    if (m.intent.wait > 0) m.intent.wait--;
    else resolve(c, m);
    if (!RELENTLESS.includes(m.kind)) acted.add(m);
  }
  for (const m of roster) {
    if (s.status !== 'play') return;
    if (acted.has(m) || !s.mobs.includes(m)) continue;
    if (m.frozen > 0) m.frozen--;
    else if (m.stun > 0) m.stun--;
    else if (m.awake && !m.hidden) {
      think(c, m);
      if (m.affix === 'swift' && !m.intent && s.mobs.includes(m)) think(c, m);
      if (m.affix === 'warded' && s.tick % 3 === 0 && !m.ward && s.mobs.includes(m)) {
        m.ward = 1;
        c.emit('ward', { id: m.id, from: m.id });
      }
    }
  }
}

// ---------------------------------------------------------------- hazards

function hazards(c) {
  const { s } = c;
  const { hero } = s;
  s.spikesUp = s.tick % s.spikePeriod === 0;
  if (s.tiles.includes('spikes')) {
    if (s.spikesUp) {
      c.emit('spikes', { up: true });
      const spiked = (e) => tileAt(s, e.x, e.y) === 'spikes';
      for (const m of s.mobs.filter((o) => !flies(o) && spiked(o))) hurtMob(c, m, 1, 'spikes');
      if (spiked(hero)) hurtHero(c, 1, 'spikes');
    } else if ((s.tick - 1) % s.spikePeriod === 0) c.emit('spikes', { up: false });
  }
  if (s.fire[hero.y * s.w + hero.x] && hero.kind !== 'ash' && !has(s, 'salamander')) hurtHero(c, 1, 'fire');
  for (const m of s.mobs.filter((o) => !flies(o) && s.fire[o.y * s.w + o.x])) ignite(c, m);
  for (const m of s.mobs.filter((o) => o.burn > 0)) {
    m.burn--;
    if (has(s, 'spread')) for (const o of s.mobs.filter((u) => u !== m && manhattan(u, m) === 1 && !u.burn)) ignite(c, o);
    hurtMob(c, m, 1 + (has(s, 'bellows') ? 1 : 0) + (hero.kind === 'ash' ? 1 : 0), 'fire');
  }
  // A barrel beside a flame catches this turn and goes off the next.
  for (const b of s.items.filter((i) => i.kind === 'barrel')) {
    if (!s.items.includes(b)) continue;
    if (b.lit) {
      remove(c, b);
      explode(c, b.x, b.y);
    } else if ([[0, 0], ...DIRS].some(([dx, dy]) => s.fire[(b.y + dy) * s.w + b.x + dx] > 0)) {
      b.lit = true;
      c.emit('lit', { id: b.id, at: spotOf(b) });
    }
  }
  s.fire = s.fire.map((n) => Math.max(0, n - 1));
  for (const item of s.items.filter((i) => i.ttl)) {
    if (--item.ttl > 0) continue;
    if (item.kind === 'decoy') breakDecoy(c, item);
    else remove(c, item);
  }
}

// ---------------------------------------------------------------- turn

// `credited` counts the kills of this action, whoever or whatever dealt them.
function begin(s, events) {
  const c = { s, phase: 0, credited: 0 };
  c.emit = (type, data) => events.push({ type, phase: c.phase, ...data });
  return c;
}

function heroPhase(c, action) {
  const { s } = c;
  if (action.type === 'move') move(c, action.dx, action.dy);
  else if (action.type === 'use') use(c, action.item, action.dx, action.dy);
  else if (action.type === 'leave') enter(c, s.exits[action.i].x, s.exits[action.i].y, 'leave');
  else if (action.type === 'skill') cast(c, action.slot, action.dx, action.dy);
}

export function act(s, action) {
  if (!isLegal(s, action)) return [];
  const events = [];
  const c = begin(s, events);
  if (s.status === 'choosing') {
    choose(c, action);
    refresh(s, events);
    return events;
  }
  heroPhase(c, action);
  s.turns++;
  for (const m of s.mobs) if (m.hidden && manhattan(m, s.hero) === 1) reveal(c, m);
  checkClear(c);
  if (s.status === 'play') {
    // A kill in your own turn earns a free step: once in a row, unless something says otherwise.
    s.free = c.credited > 0 && s.mobs.length > 0 && (!s.free || has(s, 'unbroken') || s.hero.kind === 'wick');
    if (s.free) c.emit('free', {});
    else if (has(s, 'quick') && s.turns % 5 === 0) c.emit('quick', {});
    else world(c);
  }
  refresh(s, events);
  return events;
}

function world(c) {
  const { s } = c;
  s.tick++;
  c.phase = 1;
  mobPhase(c);
  c.phase = 2;
  if (s.status === 'play') hazards(c);
  if (s.status === 'play' && has(s, 'pact') && !s.cleared && s.hero.ember < s.hero.maxEmber) kindle(c, 1, spotOf(s.hero));
  if (s.comboClock > 0 && --s.comboClock === 0) s.combo = 0;
  if (s.dusk && !s.cleared && s.status === 'play' && s.tick >= s.dusk && (s.tick - s.dusk) % DUSK_EVERY === 0) nightfall(c);
  checkClear(c);
}

// Dawdle, and the dark sends company.
function nightfall(c) {
  const { s } = c;
  if (s.tick === s.dusk) c.emit('dusk', {});
  const deepening = Math.floor((s.tick - s.dusk) / DUSK_DEEPENS);
  if (s.mobs.filter((m) => m.stray).length >= 3 + deepening) return;
  const dist = distances(s, s.hero);
  const all = s.tiles.map((_, i) => ({ x: i % s.w, y: Math.floor(i / s.w) }));
  const spots = all.filter((t) => tileAt(s, t.x, t.y) === 'floor' && free(s, t.x, t.y) && manhattan(t, s.hero) >= 4 && dist[t.y * s.w + t.x] < Infinity);
  if (spots.length) spawn(c, deepening ? 'skeleton' : 'bones', spots[randInt(s, spots.length)], true);
}

/** What an action would do before the foes answer: {events, state}, on a copy. */
export function preview(s, action) {
  const state = cloneState(s);
  const events = [];
  if (isLegal(state, action)) heroPhase(begin(state, events), action);
  return { events, state };
}

/** The whole turn, on a copy. */
export function foresee(s, action) {
  const state = cloneState(s);
  return { events: act(state, action), state };
}

/** The first step of a shortest safe walk to (tx,ty), as {dx,dy}, or null. */
export function pathStep(s, tx, ty) {
  const { hero } = s;
  if (!inside(s, tx, ty) || heroAt(s, tx, ty)) return null;
  const goal = ty * s.w + tx;
  const danger = new Set(s.threats.filter((t) => t.damage).map((t) => t.y * s.w + t.x));
  const first = new Map([[hero.y * s.w + hero.x, null]]);
  const queue = [hero.y * s.w + hero.x];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    for (const [dx, dy] of DIRS) {
      const x = (i % s.w) + dx;
      const y = Math.floor(i / s.w) + dy;
      const j = y * s.w + x;
      if (!inside(s, x, y) || first.has(j)) continue;
      const tile = s.tiles[j];
      const mob = mobAt(s, x, y);
      const through = ((walkable(s, x, y) && tile !== 'stairs') || tile === 'door') && !solidAt(s, x, y) && !mob && !s.fire[j];
      const bumpable = j === goal && (walkable(s, x, y) || solidAt(s, x, y) || mob || (tile === 'locked' && hero.keys > 0));
      if (!through && !bumpable) continue;
      if (first.get(i) === null && (danger.has(j) || (tile === 'spikes' && s.spikesUp))) continue;
      first.set(j, first.get(i) ?? { dx, dy });
      if (j === goal) return first.get(j);
      queue.push(j);
    }
  }
  return null;
}
