// The rules of Ooze: no DOM, no clocks, and the same level, seed and inputs always give the same run.
//
// The world is seen from above, in world units, y pointing down. The player is a slime mould that
// only moves by squirting bits of itself away. A circle's radius is the square root of its mass, so
// absorbing something adds areas. Every speed and distance scales with a radius, which makes the
// game feel the same at 6 units as at 6 million.
//
// state = createGame(level, seed, { pool })
//     level is a level id, or a level object as described in worlds/index.js. pool lists the
//     mutations (ids from mutations.js) that may be offered; by default those that need no stars.
// step(state, { aim, lunge, pick })   advances TICK seconds.
//     aim     null, or { x, y }, the way to travel
//     lunge   true to lunge along the aim (the last one if there is none), or { x, y } to lunge that
//             way. Costs LUNGE_SHARE of the mass, thrown off as one lump, and has to recover:
//             state.lungeWait counts down. While state.lunging is above 0 the mould snatches
//             anything it can absorb on touch.
//     pick    while state.offer is a list of mutations, takes one by its place in the list. The world
//             does not wait for it, and an offer never lapses: it stands until something is picked.
//             Picks earned in the meantime queue in state.owed, and the next offer is made in the
//             step that takes the one before. What an offer holds depends only on the seed, on how
//             many came before it and on what has been picked, never on when.
//
// What appears depends on how the player is getting on (see TEMPO), so the same level is kinder to
// someone who is stuck than to someone who is running away with it.
//
// The state is plain data and survives JSON, so a run can be put away and taken up again.
//
// state.events lists what the step did, each { type, ... }:
//     'spit' {x, y}, 'bump' {x, y}, 'gulp' {kind, x, y} (a creature swallowed a droplet)
//     'eat' {kind, x, y, r, id, streak, points, gold, boss, name}
//     'unlock' {kind, hunter}   the player has just grown enough to absorb this kind
//     'hurt' {kind, x, y}, 'shell' {kind, x, y} (a thick hide took the hit instead)
//     'spat' {kind, x, y}   something forbidden was spat out again; state.slips more can be
//     'lunge' {x, y, dx, dy}, 'tear' {kind, x, y, r} (barbs), 'burst' {x, y, r} (spores)
//     'frenzy', 'calm', 'streak' {n} (a streak of 3 or more that has lapsed), 'close' {kind, x, y}
//     'treat' {effect, kind, x, y}   a golden treat was absorbed: 'spurt', 'frenzy', 'hush',
//                                    'clock' or 'mutation'
//     'offer' (state.offer is new), 'mutate' {id, rank}
//     'boss' {kind} (it has arrived), 'turn' {kind} (it can now be absorbed)
//     'rivalEaten' {name, kind, by} (by is null, or the name of the rival that did it)
//     'spare'   absorbing a boss grew a lost spare life back
//     'steal' {name, x, y}   a rival took a golden treat
//     'world' {id}   the Long Ooze has moved on; 'regrow' {kind, by, times} a spare life was used
//     'die' {kind, x, y}, 'win', 'fail'
//
// A run is over once state.result is 'won' or 'failed'; state.reason is then 'eaten', 'time',
// 'forbidden', 'apex', 'goal', 'beaten' (a rival got there first) or 'spent' (out of squirts),
// state.culprit the kind that ended an 'eaten', 'forbidden' or 'beaten' run, state.culpritName its
// name if it was a rival, state.culpritTimes how many times the player's radius it was, and
// state.stars what was earned.

import { RIVALS } from './kinds.js';
import { ALL_MUTATIONS, MUTATIONS, poolFor } from './mutations.js';
import { LEVELS, WORLDS, worldOf } from './worlds/index.js';

export const TICK = 1 / 120;
export const SIGHT = 18; // the view shows this many player radii to the far edge of the longer side
export const EAT_RATIO = 1.15;
export const canEat = (eaterR, foodR) => eaterR >= foodR * EAT_RATIO;

export const KINDS = Object.assign(
  { glob: { type: 'glob', temper: null, minR: 0, maxR: Infinity, label: 'glob', plural: 'globs' } },
  RIVALS,
  ...WORLDS.map((world) => world.kinds),
);

const SQUIRT_EVERY = 0.18;
const SQUIRT_SHARE = 0.008; // of the player's mass
const SQUIRT_PUSH = 0.9; // velocity gained, in player radii per second
const GLOB_SPEED = 5;
const GLOB_DRAG = 1.5;
const GLOB_GRACE = 0.5;
const GLOB_LIFE = 20;
const DRAG = 0.45;
const MAX_SPEED = 6; // player radii per second
const BOUNCE = 0.2;
const BUMP_EVERY = 0.25;

const HUNT_CAP = 2.5; // player radii per second: however big the hunter, hard squirting outruns it
const NOTICE = 9; // hunter radii
const NOTICE_CAP = 6; // player radii, so a huge hunter does not set off from far off screen
const GIVE_UP = 14; // hunter radii
const HUNT_FOR = 5;
const SULK_FOR = 6;
const WIND_UP = 0.6; // a hunter's pause on spotting the player: the warning to get going
const PACK = 1; // hunters after the player at once
const SCARE = 6; // player radii
const SPRINT_FOR = 3;
const TIRED_FOR = 2;
const TIRED_PACE = 0.3;
const NEWBORN = 1;

export const LUNGE_SHARE = 0.07; // of the player's mass
export const LUNGE_EVERY = 3;
const LUNGE_FOR = 0.28;
const LUNGE_SPEED = 15; // player radii per second
const LUNGE_LEAST = 0.6; // of the starting mass: with less than this there is nothing to throw off
const SNATCH = 0.7; // of a thing's radius: how much sooner a lunge absorbs it
const DAZE = 1.2; // seconds a creature reels from being lunged into

// Eating without a pause builds a streak, and a long enough one tips into a frenzy.
const STREAK_LAPSE = [1.8, 2.1, 2.4]; // seconds without a meal, by rank of hot blood
const FRENZY_AT = [9, 7, 5]; // meals
const FRENZY_FOR = [4, 4, 6];
const FRENZY_GAIN = 1.15; // a meal is worth this much more
const FRENZY_PULL = 1.6; // player radii beyond the skin
const FRENZY_PACE = 1.35;
const CLOSE = 0.45; // player radii between skin and jaws that make an escape a close one

// Golden treats: one of the ordinary meals, gilded, and usually with a hunter close by.
const TREAT_EVERY = [18, 30];
const TREAT_KEEPS = 45;
const SPURT = 1.25;
const HUSH_FOR = 6;
const CLOCK_GAIN = 12;

const PICK_AT = 1.25; // times the starting radius for the first mutation
const PICK_EVERY = 2; // and this many times more for each one after
const CHOICES = 3;

// What the ranks of the mutations do, by rank from none.
const SQUIRT_COST = [1, 0.65, 0.42];
const SQUIRT_FORCE = [1, 1.25, 1.5];
const BITE = [EAT_RATIO, 1, 0.9];
const FEEL = [0, 1.1, 1.9]; // player radii beyond the skin
const FEEL_SIZE = [0, 0.4, 0.6];
const HIDE_EVERY = [0, 25, 12];
const FERMENT = [0, 0.04, 0.08]; // extra for each meal of the streak, up to FERMENT_MOST meals
const FERMENT_MOST = 10;
const TEAR = [0, 0.18, 0.32]; // of the player's mass, torn off what is lunged into and absorbed
const TEAR_MOST = 0.25; // of the mass of what it is torn off
const GUM_FOR = [0, 3, 5];
const GUM_PACE = [1, 0.35, 0.2];
const KEEN = [1, 0.6, 0.35]; // how far off creatures notice
const PUSH_ON = [0, 1, 1.7]; // player radii per second
const LURE_FOR = 5;
const DOZE = 8;
const DOPED = [0, 1.4, 2]; // times the player's radius: how big a sleeper can be and still be a meal
const DROPS = [0, 2, 3];
const DROP_REACH = [0, 1.9, 2.5];
export const DROP_SIZE = 0.26;
const DROP_BITE = 0.36; // of the player's radius: the biggest thing a droplet can take
const BURST_AT = [9, 0.6, 0.5]; // of the player's radius
const BURST_REACH = [0, 5, 8];
const BURST_DAZE = 2.2;
const HOMING_AFTER = 0.8;

const BOSS_AFTER = 8; // seconds into a level
const BOSS_MANNERS = [5.5, 7]; // seconds it hunts for, and rests for, unless the level says otherwise
const CHAPTER_LEAST = 30; // seconds in each world of the Long Ooze, however fast the player is growing
const BOSS_OUTGROWS = 1.5; // and the least it is, times that radius, if there is one so big
const BOSS_LEAD = 1.7; // times the player's radius that a boss of the Long Ooze is on arriving

const RIVAL_PLAN = 0.17; // seconds between decisions
const RIVAL_CRUISE = 2.3; // own radii per second
const RIVAL_FLEE = 3.6;
const RIVAL_COST = 0.004; // of its mass per second at a cruise
const RIVAL_DRIP = 0.9;
const RIVAL_LEAD = 2; // times the player's radius: one bigger than that has had enough, and can be caught up
// Per temper: how near a threat may come and how far it looks for food (own radii), how much a big
// meal draws it, and how far off it takes an interest in a player it could absorb.
const TEMPERS = {
  greedy: { caution: 3, view: 14, greed: 2.4, spite: 5 },
  skittish: { caution: 7, view: 10, greed: 1.6, spite: 0 },
  bully: { caution: 3.5, view: 11, greed: 2, spite: 10 },
};
const NAMES = {
  greedy: ['Gob', 'Old Glutton', 'Seconds', 'Big Helping'],
  skittish: ['Dribble', 'Smidgen', 'Quiver', 'Little Smear'],
  bully: ['Blot', 'Brute', 'Lord Clot', 'Mucker'],
};

const REGROW = 0.6; // of the biggest radius so far, after a spare life
const POINTS = { world: 1000, boss: 1500, rival: 800, close: 150 };

const HURT_SHARE = 0.15; // of the player's mass, lost to a hazard
const HURT_EVERY = 1;
const HURT_GLOBS = 6;
const RECOIL = 2.5; // player radii per second, away from a hazard
const SLIPS = 3; // forbidden things forgiven in a level
const MERCY_FOR = 2; // seconds after a slip in which nothing forbidden can be absorbed

const POPULATION = 235; // things within FIELD of the player, unless the level is crowded
const PER_STEP = 3;
const CLEARING = 4; // player radii left empty at the start
const SAFE = 0.9; // of R: no hunter that could eat the player starts nearer
const NEAR = 1.25; // of R: nothing appears nearer than this later on
const FIELD = 2.4;
const FORGET = 3.2;
const SPECK = 0.1; // of the player's radius: smaller things are forgotten
const HAZARD_SPECK = 0.25; // of the player's radius: smaller hazards are forgotten sooner, to be fair
const APEXES = 4; // kept about once the player is big enough to absorb one
const LOOMS = 0.6; // of that size: when the one and only apex of the Long Ooze is first about
const TIDY_SPARE = 3; // more than are needed, of each thing on a tidying list
const STOCK = 24; // targets of a collecting level kept about, unless the level says otherwise

// How much of what appears is of each size, in player radii. Food worth having leans towards the
// small end of its band (`lean`), which is what paces the run. Hunters start rare, so that a new
// mould has room to find its feet; whatever share they do not take is food worth having.
const EDIBLE = 1 / EAT_RATIO;
const HUNTERS = [0.03, 0.13]; // the share at the start, and once the player has grown GROWN times
const GROWN = 10;
const HAZARDS = 0.04;
const solid = (k) => k.type !== 'hazard';
const LEAN = 4;
// The world keeps an eye on how fast the player is growing (state.flow, against state.tempo). A
// mould that is stuck finds bigger meals and fewer hunters; one that is running away with it finds
// crumbs. It only affects what has yet to appear, which is off screen.
const TEMPO = 0.014; // the growth it aims for, in e-foldings of the radius per second
const FLOW_OVER = 12; // seconds it looks back
const KINDEST = 0.3;
// Growing makes everything nearby a meal, which would let a good streak run through three worlds in
// a second. So a mould that is outgrowing its size of a few seconds ago gets fuller and fuller, and
// less and less from more food, until it has settled.
const SETTLES_IN = 5; // seconds, unless the level says otherwise
const FULL_AT = 1.65; // times the radius it has settled to
const PECKISH = 0.6; // of the way there: until then a meal is worth all of itself
const FULL_GAIN = 0.2;
const MEANEST = 5;
// And one that has got nowhere for a while comes upon a patch of food, just out of sight on its way:
// somewhere to go, and close enough together for a streak.
const PATCH_WHEN = 0.35; // of the tempo: growing slower than this is getting nowhere
const PATCH_EVERY = 9; // seconds at the least
const PATCH_OF = [9, 14];
const PATCH_SPACING = 1.7; // player radii
const PATCH_NEAR = 1.37; // its middle, in SIGHTs: near enough to help, with even its edge out of sight
const WORTH = { bands: [{ lo: 0.3, hi: 0.65, only: solid }] };
const DUST = { share: 0.18, bands: [{ lo: 0.2, hi: 0.3, only: solid }] };
const IN_THE_WAY = {
  share: 0.2,
  bands: [
    { lo: EDIBLE, hi: EAT_RATIO, only: solid },
    { lo: EAT_RATIO, hi: 3.2, only: (k) => solid(k) && k.temper !== 'hunter' },
  ],
};
const HUNTING = { bands: [{ lo: EAT_RATIO, hi: 3.2, only: (k) => k.temper === 'hunter' }] };
const PRICKLY = { bands: [{ lo: 0.4, hi: 2.2, only: (k) => k.type === 'hazard' }] };
const TRIES = 40;
const SLIPS_BY = 0.3; // of the player's radius

// mulberry32, with its whole state in one number.
function random(state) {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rng ^ (state.rng >>> 15), 1 | state.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const between = (state, lo, hi) => lo + random(state) * (hi - lo);

// Returns { kind, r } for something that suits the player's size.
function choose(state) {
  const size = state.player.r;
  const grown = state.chapters ? 1 : Math.max(0, Math.min(1, Math.log(size / state.start) / Math.log(GROWN)));
  const flow = state.flow / state.tempo;
  const leaning = state.lean * Math.max(KINDEST, Math.min(MEANEST, flow));
  const [first, later] = state.hunters;
  const hunters = (first + (later - first) * grown) * Math.max(0.4, Math.min(1.3, flow));
  const roster = state.chapters ? state.roster.filter((kind) => kind !== state.goal.apex) : state.roster;
  const hazards = roster.some((kind) => KINDS[kind].type === 'hazard') ? HAZARDS : 0;
  for (let tries = 0; tries < TRIES; tries++) {
    let roll = random(state);
    const mix =
      (roll -= hunters) < 0 ? HUNTING
      : (roll -= IN_THE_WAY.share) < 0 ? IN_THE_WAY
      : (roll -= DUST.share) < 0 ? DUST
      : (roll -= hazards) < 0 ? PRICKLY
      : WORTH;
    const options = [];
    let total = 0;
    for (const band of mix.bands) {
      for (const kind of roster) {
        const k = KINDS[kind];
        const lo = Math.max(k.minR, band.lo * size);
        const hi = Math.min(k.maxR, band.hi * size);
        if (hi <= lo || (band.only && !band.only(k))) continue;
        total += (hi - lo) / (k.maxR - k.minR);
        options.push({ kind, lo, hi, lean: mix === WORTH ? leaning : 1, upTo: total });
      }
    }
    // Some sizes have, say, no hunter big enough: roll again.
    if (!options.length) continue;
    const pick = random(state) * total;
    const { kind, lo, hi, lean } = options.find((o) => pick < o.upTo) ?? options.at(-1);
    return { kind, r: lo + (hi - lo) * random(state) ** lean };
  }
  // The player has outgrown the roster: carry on with the largest things there are.
  const largest = roster.filter((kind) => solid(KINDS[kind])).sort((a, b) => KINDS[b].maxR - KINDS[a].maxR).slice(0, 3);
  const kind = largest[Math.floor(random(state) * largest.length)];
  const { minR, maxR } = KINDS[kind];
  return { kind, r: between(state, (minR + maxR) / 2, maxR) };
}

function makeThing(state, kind, x, y, r) {
  const heading = random(state) * Math.PI * 2;
  const creature = KINDS[kind].type === 'creature';
  // Every thing has every property, whether it uses it or not: the engine runs much faster for it.
  const thing = {
    id: state.nextId++, kind, x, y, vx: 0, vy: 0, mass: r * r, r, heading, mood: 'idle', age: 0,
    want: heading, // where a creature is turning to
    whim: creature ? between(state, 0, 2) : 0, // seconds until it changes its mind
    spent: 0, // seconds into a flight or hunt
    sulk: 0, // seconds it goes on ignoring the player
    gap: 99, // the nearest a hunt has come, in player radii between skin and jaws
    stun: 0, // seconds left asleep or reeling
    slow: 0, // seconds left gummed up
    boss: false,
    doped: 0, // times the player's radius: how big it can be, asleep from a decoy, and still be a meal
    gold: null, // the effect of a golden treat
    mine: false, // a droplet of the player's
    from: null, // or the kind of the rival it came from
    lure: 0, // seconds left that it draws hunters
    name: null, // rivals only, as are the rest
    appetite: 0, // the share of a meal's mass it keeps
    goX: 0, goY: 0, // where it is heading
    plan: 0, // seconds until it thinks again
    drip: 0, // seconds since it last paid for its travels
    detour: 0, // seconds left of going round something
  };
  state.things.push(thing);
  return thing;
}

// Puts something between `near` and `far` from the player, uniformly by area.
function scatter(state, { kind, r }, near, far) {
  const distance = Math.sqrt(between(state, near * near, far * far));
  const angle = random(state) * Math.PI * 2;
  const { x, y } = state.player;
  return makeThing(state, kind, x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, r);
}

const rank = (state, id) => state.mutations[id] ?? 0;

// Whether something could absorb the player.
export function isDanger(state, thing) {
  const { type, temper } = KINDS[thing.kind];
  return (temper === 'hunter' || type === 'rival') && !thing.stun && canEat(thing.r, state.player.r);
}

/** How many times something's radius the player's must be to absorb it. */
export const biteOf = (state) => BITE[rank(state, 'maw')];

export function isEdible(state, thing) {
  const { type } = KINDS[thing.kind];
  if (type === 'glob' || type === 'hazard') return false;
  return state.player.r >= thing.r * biteOf(state) || (thing.stun > 0 && thing.r <= thing.doped * state.player.r);
}

/** Whether absorbing a thing would end the run. Small ones slip by unharmed: that would be bad luck, not a mistake. */
export const isForbidden = (state, thing) => thing.r >= SLIPS_BY * state.player.r && state.forbidden.includes(thing.kind);

/** Whether a thing is of a kind the level still asks for. */
export function isTarget(state, thing) {
  const { goal } = state;
  if (goal.type === 'collect') return thing.kind === goal.kind;
  if (goal.type === 'tidy') return (state.eaten[thing.kind] ?? 0) < (goal.set[thing.kind] ?? 0);
  if (goal.type === 'rivals') return KINDS[thing.kind].type === 'rival';
  return goal.type === 'boss' ? Boolean(thing.boss) : thing.kind === goal.apex;
}

export const rivalsOf = (state) => state.things.filter((t) => t.name !== null);
export const bossOf = (state) => state.things.find((t) => t.boss) ?? null;

/** Where the daughter drops are: { x, y, r } each. */
export function dropsOf(state) {
  const n = rank(state, 'drops');
  const { x, y, r } = state.player;
  return Array.from({ length: DROPS[n] }, (_, i) => {
    const angle = state.time * 2.6 + (i / DROPS[n]) * Math.PI * 2;
    return { x: x + Math.cos(angle) * r * DROP_REACH[n], y: y + Math.sin(angle) * r * DROP_REACH[n], r: r * DROP_SIZE };
  });
}

// The last thing to find should not be down to luck: the apex, or the things being collected.
function stock(state, kind, near, far) {
  const { minR, maxR } = KINDS[kind];
  const r = between(state, minR, Math.max(minR, Math.min(maxR, state.player.r / biteOf(state))));
  return scatter(state, { kind, r }, near, far);
}

// The kinds to keep about and how many of each, leaving out what is still too big to absorb.
function staplesOf(state) {
  const { goal } = state;
  const wanted =
    goal.type === 'collect' ? [[goal.kind, goal.stock ?? STOCK]]
    : goal.type === 'tidy' ? Object.entries(goal.set)
      .map(([kind, n]) => [kind, n - (state.eaten[kind] ?? 0)])
      .filter(([, left]) => left > 0)
      .map(([kind, left]) => [kind, left + TIDY_SPARE])
    : goal.apex && state.roster.includes(goal.apex) ? [[goal.apex, state.chapters ? 1 : APEXES]]
    : [];
  // The end of the Long Ooze looms before it can be absorbed.
  const soon = state.chapters ? LOOMS : 1;
  return wanted.filter(([kind]) => state.player.r >= KINDS[kind].minR * biteOf(state) * soon);
}

function fillStart(state) {
  const { player } = state;
  const R = SIGHT * player.r;
  if (state.goal.type !== 'size' && !state.chapters) {
    for (const [kind, count] of staplesOf(state)) {
      for (let i = 0; i < count; i++) stock(state, kind, CLEARING * player.r * 2, FIELD * R);
    }
  }
  while (state.things.length < state.population) {
    const pick = choose(state);
    const clear = CLEARING * player.r + pick.r;
    scatter(state, pick, isDanger(state, pick) ? SAFE * R : clear, FIELD * R);
  }
}

// ---------------------------------------------------------------- bosses, rivals and treats

// One hunter that never loses the scent.
function enterBoss(state, { kind, r }) {
  const boss = scatter(state, { kind, r }, 1.05 * SIGHT * state.player.r, 1.3 * SIGHT * state.player.r);
  boss.boss = true;
  state.bossTurned = false;
  boss.age = NEWBORN;
  boss.sulk = 2;
  state.events.push({ type: 'boss', kind });
}

function enterRival(state, { temper, size = 1, appetite = 0.7, name }, near, far) {
  const kind = `rival${temper[0].toUpperCase()}${temper.slice(1)}`;
  const rival = scatter(state, { kind, r: state.player.r * size }, near, far);
  const names = NAMES[temper].filter((each) => !rivalsOf(state).some((t) => t.name === each));
  rival.name = name ?? names[Math.floor(random(state) * names.length)];
  rival.appetite = appetite;
  rival.plan = random(state) * RIVAL_PLAN;
}

function gild(state) {
  const { r } = state.player;
  const R = SIGHT * r;
  const kinds = state.meals.filter((kind) => KINDS[kind].minR < 0.65 * r && KINDS[kind].maxR > 0.4 * r);
  if (!kinds.length) return;
  const kind = kinds[Math.floor(random(state) * kinds.length)];
  const size = between(state, Math.max(KINDS[kind].minR, 0.4 * r), Math.min(KINDS[kind].maxR, 0.65 * r));
  const treat = scatter(state, { kind, r: size }, NEAR * R, 1.8 * R);
  const effects = ['spurt', 'frenzy', 'hush'];
  if (state.nextPick && canMutate(state)) effects.push('mutation');
  if (CLOCKED.has(state.goal.type)) effects.push('clock');
  treat.gold = effects[Math.floor(random(state) * effects.length)];
  // Where there is treasure there is usually a guard.
  const guards = state.roster.filter((k) => KINDS[k].temper === 'hunter' && KINDS[k].maxR > 1.25 * r && KINDS[k].minR < 2 * r);
  if (!guards.length || random(state) < 0.35) return;
  const guard = guards[Math.floor(random(state) * guards.length)];
  const girth = between(state, Math.max(KINDS[guard].minR, 1.25 * r), Math.min(KINDS[guard].maxR, 2 * r));
  const angle = random(state) * Math.PI * 2;
  makeThing(state, guard, treat.x + Math.cos(angle) * 4 * r, treat.y + Math.sin(angle) * 4 * r, girth);
}

// Seeds a patch of one kind of food, laid out like the seeds of a sunflower.
function sowPatch(state) {
  const { player } = state;
  const { r } = player;
  const ripe = state.meals.filter((kind) => {
    const k = KINDS[kind];
    return !state.forbidden.includes(kind) && k.temper !== 'hunter' && k.minR < 0.55 * r && k.maxR > 0.35 * r;
  });
  if (!ripe.length) return;
  const kind = ripe[Math.floor(random(state) * ripe.length)];
  const { minR, maxR } = KINDS[kind];
  const moving = Math.hypot(player.vx, player.vy) > 0.3 * r;
  const ahead = moving ? Math.atan2(player.vy, player.vx) : Math.atan2(player.aimY, player.aimX);
  const angle = ahead + between(state, -0.5, 0.5);
  const n = Math.round(between(state, ...PATCH_OF));
  const distance = PATCH_NEAR * SIGHT * r;
  const x = player.x + Math.cos(angle) * distance;
  const y = player.y + Math.sin(angle) * distance;
  for (let i = 0; i < n; i++) {
    const out = PATCH_SPACING * r * Math.sqrt(i);
    const turn = i * 2.4;
    makeThing(state, kind, x + Math.cos(turn) * out, y + Math.sin(turn) * out, between(state, Math.max(minR, 0.35 * r), Math.min(maxR, 0.55 * r)));
  }
}

const isSpecial = (t) => t.boss || t.name !== null;

function tend(state) {
  const { player } = state;
  const R = SIGHT * player.r;
  const forget = (FORGET * R) ** 2;
  const field = (FIELD * R) ** 2;
  const staples = staplesOf(state);
  const stocked = staples.map(() => 0);
  let count = 0;
  let kept = 0;
  let gilded = 0;
  for (const t of state.things) {
    if (t.kind !== 'glob') {
      const d = (t.x - player.x) ** 2 + (t.y - player.y) ** 2;
      if (isSpecial(t)) {
        // These keep up with the player, unless it has left them far behind in size.
        if (t.r < (t.boss ? 0.3 : 0.15) * player.r && state.chapters) continue;
        if (d > (2.2 * R) ** 2) {
          const angle = random(state) * Math.PI * 2;
          t.x = player.x + Math.cos(angle) * 1.3 * R;
          t.y = player.y + Math.sin(angle) * 1.3 * R;
        }
      } else {
        const staple = staples.findIndex(([kind]) => kind === t.kind);
        const speck = KINDS[t.kind].type === 'hazard' ? HAZARD_SPECK : staple >= 0 ? 0 : SPECK;
        if (d > forget || t.r < speck * player.r) continue;
        if (t.gold && t.age > TREAT_KEEPS) t.gold = null;
        if (t.gold) gilded++;
        if (d <= field) {
          count++;
          if (staple >= 0 && (state.chapters || isEdible(state, t))) stocked[staple]++;
        }
      }
    }
    state.things[kept++] = t;
  }
  state.things.length = kept;

  staples.forEach(([kind, n], i) => {
    if (stocked[i] < n) stock(state, kind, NEAR * R, FIELD * R);
  });
  for (let i = 0; i < PER_STEP && count < state.population; i++, count++) {
    scatter(state, choose(state), NEAR * R, FIELD * R);
  }

  state.patchWait -= TICK;
  if (state.patchWait <= 0 && state.flow < PATCH_WHEN * state.tempo) {
    state.patchWait = PATCH_EVERY;
    sowPatch(state);
  }

  state.treatWait -= TICK;
  if (state.treatWait <= 0) {
    state.treatWait = between(state, ...TREAT_EVERY) / (rank(state, 'nose') ? 2 : 1) / state.treats;
    if (gilded < 2) gild(state);
  }
}

// The kinds a level forbids, from its list or its predicate.
function forbiddenIn(level) {
  const rule = level.forbidden;
  if (!rule) return [];
  return typeof rule === 'function' ? level.roster.filter((kind) => rule(KINDS[kind], kind)) : [...rule];
}

const mealsOf = (roster, forbidden = []) => roster.filter((kind) => KINDS[kind].type !== 'hazard' && !forbidden.includes(kind));

// Smallest first, so that what the player has unlocked is always the start of the list.
const bySize = (roster) => [...roster].sort((a, b) => KINDS[a].minR - KINDS[b].minR);

const TIMED = new Set(['race', 'boss', 'rivals', 'tidy']); // measured in seconds taken
const CLOCKED = new Set(['size', 'collect', 'frenzy', 'points']); // running to the end of the clock
export const isTimed = (goal) => TIMED.has(goal.type);
export const lowerIsBetter = (goal) => isTimed(goal) || goal.type === 'thrift';

export function createGame(level, seed, { pool = poolFor(0) } = {}) {
  const def = typeof level === 'string' ? LEVELS[level] : level;
  const { start, goal, chapters = null } = def;
  const roster = bySize(chapters?.[0].roster ?? def.roster);
  const forbidden = forbiddenIn(def);
  const meals = mealsOf(roster, forbidden);
  const state = {
    level: def.id,
    goal: { ...goal },
    start,
    limit: def.time ?? null, // seconds; null is no limit
    roster,
    forbidden,
    meals, // what can ever be worth absorbing
    hunters: [...(def.hunters ?? HUNTERS)],
    lean: def.lean ?? LEAN,
    settles: def.settles ?? SETTLES_IN,
    dice: seed | 0, // what the offers are drawn from
    rng: seed | 0,
    time: 0,
    timeLeft: def.time ?? null,
    player: { x: 0, y: 0, vx: 0, vy: 0, mass: start ** 2, r: start, aimX: 0, aimY: -1 },
    things: [],
    eaten: {},
    biggest: start,
    unlocked: meals.filter((kind) => canEat(start, KINDS[kind].minR)),
    result: null,
    reason: null,
    culprit: null,
    culpritName: null,
    culpritTimes: null,
    stars: 0,
    events: [],
    nextId: 1,
    cooldown: 0, // until the next squirt
    bumpWait: 0,
    hurtWait: 0,
    slips: def.forbidden ? SLIPS : 0, // how many more forbidden things can be spat out
    mercy: 0, // seconds left in which nothing forbidden can be absorbed
    lungeWait: 0,
    lunging: 0,
    lungeX: 0,
    lungeY: 0,
    streak: 0, // meals without a lapse
    streakLeft: 0,
    heat: 0, // of them, how many count towards the next frenzy
    frenzy: 0, // seconds left of one
    patchWait: PATCH_EVERY, // until a mould that is stuck may be shown a patch of food
    treatWait: between({ rng: ~seed }, 8, 14), // until the next golden treat
    hideWait: 0, // until a thick hide has grown back
    pool: pool.filter((id) => ALL_MUTATIONS.includes(id)),
    mutations: {}, // id -> rank
    offer: null,
    offers: 0, // made so far
    owed: 0, // earned and not yet offered
    nextPick: def.mutations === false ? null : start * PICK_AT, // the radius that earns the next one
    pickEvery: def.pickEvery ?? PICK_EVERY,
    lastPick: start,
    points: 0,
    longest: 0,
    frenzies: 0,
    squirts: 0,
    catch: null, // { kind, r }, the biggest meal
    absorbedRivals: 0,
    bossDown: false,
    bossTurned: false,
    manners: [...(def.manners ?? BOSS_MANNERS)], // of bosses
    tempo: def.tempo ?? TEMPO,
    flow: (def.tempo ?? TEMPO) / 2,
    flowR: start, // the radius it was last reckoned from
    settledR: start,
    population: Math.round(POPULATION * (def.crowd ?? 1)),
    treats: def.treats ?? 1, // how many times more often than usual golden treats turn up
    chapters,
    chapter: 0,
    world: chapters?.[0].world ?? def.world ?? worldOf(def.id)?.id ?? null, // whose ground this is
    bossDue: chapters?.[0].boss ?? def.boss ?? null, // the boss yet to come
    arrived: 0, // when the player came to this world
    spares: def.spares ?? 0,
    sparesMost: def.spares ?? 0,
  };
  fillStart(state);
  const R = SIGHT * start;
  for (const rival of [...(def.rivals ?? []), ...(chapters?.[0].rivals ?? [])]) enterRival(state, rival, 0.45 * R, 0.8 * R);
  return state;
}

// What a run is measured by: radius reached, number collected, frenzies had, squirts used, points
// won or seconds taken.
export function score(state) {
  const { goal } = state;
  switch (goal.type) {
    case 'collect': return state.eaten[goal.kind] ?? 0;
    case 'frenzy': return state.frenzies;
    case 'thrift': return state.squirts;
    case 'points': case 'long': return state.points;
    case 'size': return state.player.r;
    default: return state.time;
  }
}

// The stars a run would earn if it were passed as it stands.
export function starsFor(state) {
  const { goal } = state;
  if (goal.type === 'long') return 0;
  if (goal.type === 'size') {
    if (goal.apex && state.eaten[goal.apex]) return 3;
    return [goal.r, goal.gold, goal.top].filter((r) => r !== undefined && state.player.r >= r).length;
  }
  const value = score(state);
  return goal.stars.filter((n) => (lowerIsBetter(goal) ? value <= n + 1e-9 : value >= n)).length;
}

function finish(state, result, reason, culprit = null) {
  state.result = result;
  state.reason = reason;
  state.culprit = culprit?.kind ?? null;
  state.culpritName = culprit?.name ?? null;
  state.culpritTimes = culprit ? culprit.r / state.player.r : null;
  state.longest = Math.max(state.longest, state.streak);
  state.offer = null;
  state.stars = result === 'won' ? starsFor(state) : 0;
  if (reason !== 'eaten') state.events.push({ type: result === 'won' ? 'win' : 'fail' });
}

// Whether a goal that ends the run the moment it is met has been.
function isMet(state) {
  const { goal, player } = state;
  switch (goal.type) {
    case 'race': case 'thrift': return player.r >= goal.r;
    case 'boss': return state.bossDown;
    case 'rivals': return !rivalsOf(state).length;
    case 'tidy': return Object.entries(goal.set).every(([kind, n]) => (state.eaten[kind] ?? 0) >= n);
    default: return false;
  }
}

/** Squirts left on a level that counts them. */
export const squirtsLeft = (state) => Math.max(0, state.goal.stars[0] - state.squirts);

// Ends the run if the goal, a rival or the clock says so.
function judge(state) {
  const { goal, player } = state;
  if (isMet(state)) return finish(state, 'won', 'goal');
  if (goal.type === 'race') {
    const winner = rivalsOf(state).find((t) => t.r >= goal.r);
    if (winner) return finish(state, 'failed', 'beaten', winner);
  }
  if (goal.type === 'thrift' && !squirtsLeft(state) && Math.hypot(player.vx, player.vy) < 0.12 * player.r) {
    return finish(state, 'failed', 'spent');
  }
  if (state.limit === null || state.timeLeft > 0) return;
  const passed = CLOCKED.has(goal.type) && starsFor(state) > 0;
  finish(state, passed ? 'won' : 'failed', 'time');
}

function resize(body, mass) {
  body.mass = mass;
  body.r = Math.sqrt(mass);
}

// Throws a lump of the player off, away from (dx, dy).
function shed(state, mass, dx, dy, speed) {
  const p = state.player;
  resize(p, p.mass - mass);
  const out = p.r + Math.sqrt(mass) * 1.2;
  const glob = makeThing(state, 'glob', p.x - dx * out, p.y - dy * out, Math.sqrt(mass));
  glob.mass = mass; // exactly, so that nothing is lost to rounding
  glob.vx = -dx * speed;
  glob.vy = -dy * speed;
  glob.heading = Math.atan2(glob.vy, glob.vx);
  glob.mine = true;
  return glob;
}

function squirt(state) {
  const p = state.player;
  if (state.goal.type === 'thrift' && !squirtsLeft(state) && !state.frenzy) return;
  const n = rank(state, 'nozzle');
  const push = SQUIRT_PUSH * SQUIRT_FORCE[n] * p.r;
  p.vx += p.aimX * push;
  p.vy += p.aimY * push;
  state.cooldown = SQUIRT_EVERY;
  if (state.frenzy > 0) return; // on the house
  state.squirts++;
  // Squirting never wears the mould below the size it began: smaller, creeping is free.
  if (p.mass < state.start ** 2) return;
  const glob = shed(state, p.mass * SQUIRT_SHARE * SQUIRT_COST[n], p.aimX, p.aimY, GLOB_SPEED * p.r);
  state.events.push({ type: 'spit', x: glob.x, y: glob.y });
}

export const canLunge = (state) =>
  state.lungeWait <= 0 && state.player.mass >= state.start ** 2 * LUNGE_LEAST && state.goal.type !== 'thrift';

/** Seconds a lunge takes to recover. */
export const lungeEvery = (state) => (rank(state, 'spring') ? LUNGE_EVERY * 0.6 : LUNGE_EVERY);

function lunge(state, way) {
  const p = state.player;
  if (!canLunge(state)) return;
  const length = Math.hypot(way.x ?? 0, way.y ?? 0);
  if (length > 0) {
    p.aimX = way.x / length;
    p.aimY = way.y / length;
  }
  const n = rank(state, 'spring');
  const lump = shed(state, p.mass * LUNGE_SHARE * (n ? 0.5 : 1), p.aimX, p.aimY, 2 * p.r);
  if (rank(state, 'decoy')) lump.lure = LURE_FOR;
  state.lungeX = p.aimX;
  state.lungeY = p.aimY;
  state.lunging = LUNGE_FOR * (n > 1 ? 1.35 : 1);
  state.lungeWait = lungeEvery(state);
  state.events.push({ type: 'lunge', x: p.x, y: p.y, dx: p.aimX, dy: p.aimY });
}

const topSpeed = (state) => MAX_SPEED * state.player.r * (state.frenzy > 0 ? FRENZY_PACE : 1);

function movePlayer(state, aim, lungeWay) {
  const p = state.player;
  state.cooldown = Math.max(0, state.cooldown - TICK);
  state.lungeWait = Math.max(0, state.lungeWait - TICK);
  const length = aim ? Math.hypot(aim.x, aim.y) : 0;
  p.steered = length > 0;
  if (length > 0) {
    p.aimX = aim.x / length;
    p.aimY = aim.y / length;
  }
  if (lungeWay) lunge(state, lungeWay);
  if (state.lunging > 0) {
    state.lunging = Math.max(0, state.lunging - TICK);
    const speed = state.lunging > 0 ? LUNGE_SPEED * p.r : topSpeed(state) * 0.8;
    p.vx = state.lungeX * speed;
    p.vy = state.lungeY * speed;
  } else {
    if (length > 0 && state.cooldown < 1e-9) squirt(state);
    const drag = Math.exp(-DRAG * TICK);
    p.vx *= drag;
    p.vy *= drag;
    const speed = Math.hypot(p.vx, p.vy);
    const top = topSpeed(state);
    if (speed > top) {
      p.vx *= top / speed;
      p.vy *= top / speed;
    }
  }
  p.x += p.vx * TICK;
  p.y += p.vy * TICK;
}

function turnTowards(thing, want, rate) {
  const off = Math.atan2(Math.sin(want - thing.heading), Math.cos(want - thing.heading));
  const most = rate * TICK;
  thing.heading += Math.max(-most, Math.min(most, off));
}

// Slipping away with the jaws all but shut is worth something.
function closeCall(state, t) {
  state.lungeWait = 0;
  state.points += POINTS.close;
  state.events.push({ type: 'close', kind: t.kind, x: state.player.x, y: state.player.y });
}

// Sets the creature's mood and returns its pace as a share of its speed.
function think(state, t, kind, distance, towards, chasing, lure, prey) {
  const p = state.player;
  t.sulk = Math.max(0, t.sulk - TICK);
  const hunts = kind.temper === 'hunter' && canEat(t.r, p.r);
  const keen = KEEN[rank(state, 'scent')];

  // A lump of slime is easier than a whole mould, but only to one that was after the mould.
  if (hunts && lure && (t.mood === 'hunt' || t.mood === 'lured') && Math.hypot(lure.x - t.x, lure.y - t.y) < NOTICE * t.r) {
    t.mood = 'lured';
    t.want = Math.atan2(lure.y - t.y, lure.x - t.x);
    return 1;
  }
  if (t.mood === 'lured') t.mood = 'idle';

  if (t.mood === 'hunt') {
    t.spent += TICK;
    t.gap = Math.min(t.gap, (distance - t.r) / p.r - 1);
    if (!hunts) t.mood = 'idle';
    else if (t.boss ? t.spent > state.manners[0] : distance > GIVE_UP * t.r || t.spent > HUNT_FOR) {
      if (t.gap < CLOSE) closeCall(state, t);
      t.mood = 'idle';
      t.sulk = t.boss ? state.manners[1] : SULK_FOR;
      t.want = towards + Math.PI;
      t.whim = 2;
    }
  } else if (hunts) {
    t.mood = 'idle';
    const notice = t.boss ? Infinity : Math.min(NOTICE * t.r, NOTICE_CAP * p.r + t.r) * keen;
    if (t.age >= NEWBORN && !t.sulk && distance < notice && (chasing < PACK || t.boss)) {
      t.mood = 'hunt';
      t.spent = 0;
      t.gap = 99;
    }
  } else if (kind.temper !== 'placid' && isEdible(state, t)) {
    if (t.mood === 'flee') {
      t.spent = (t.spent + TICK) % (SPRINT_FOR + TIRED_FOR);
      if (distance > SCARE * p.r * 1.5) t.mood = 'idle';
    } else if (distance < SCARE * p.r * keen) {
      t.mood = 'flee';
      t.spent = 0;
    }
  } else {
    t.mood = 'idle';
  }

  if (t.mood === 'hunt') {
    t.want = towards;
    return t.spent < WIND_UP ? 0 : 1;
  }
  if (t.mood === 'flee') {
    t.want = towards + Math.PI;
    return t.spent < SPRINT_FOR ? 1 : TIRED_PACE;
  }
  // Other oozes are fair game too, though nobody runs far for one.
  if (kind.temper === 'hunter') {
    for (const other of prey) {
      if (!canEat(t.r, other.r) || Math.hypot(other.x - t.x, other.y - t.y) > NOTICE * 0.6 * t.r) continue;
      t.want = Math.atan2(other.y - t.y, other.x - t.x);
      return 0.8;
    }
  }
  if (t.boss && hunts && distance > 7 * p.r + t.r) {
    t.want = towards;
    return 0.6;
  }
  t.whim -= TICK;
  if (t.whim <= 0) {
    t.whim = between(state, 1, 3);
    t.want = t.heading + between(state, -1.2, 1.2);
  }
  return kind.stroll;
}

// Chooses a rival's direction, pace and mood from what is around it.
function plan(state, t) {
  const p = state.player;
  const { caution, view, greed, spite } = TEMPERS[KINDS[t.kind].temper];
  const away = Math.hypot(p.x - t.x, p.y - t.y);
  let fearX = 0;
  let fearY = 0;
  let best = 0;
  let goal = null;
  const weigh = (other, worth) => {
    const d = Math.hypot(other.x - t.x, other.y - t.y);
    if (d > view * t.r) return;
    const value = (worth * other.r ** greed) / t.r ** greed / (d / t.r + 2);
    if (value > best) [best, goal] = [value, other];
  };
  const fear = (other, reach) => {
    const dx = t.x - other.x;
    const dy = t.y - other.y;
    const d = Math.hypot(dx, dy) || 1;
    const gap = Math.max(0.1, (d - other.r) / t.r - 1);
    if (gap > reach) return;
    fearX += dx / d / gap;
    fearY += dy / d / gap;
  };

  for (const other of state.things) {
    if (other === t) continue;
    const { type, temper } = KINDS[other.kind];
    if (type === 'hazard') fear(other, 0.5);
    else if (canEat(t.r, other.r)) {
      if (type === 'glob' ? other.age >= GLOB_GRACE : other.r > 0.15 * t.r) weigh(other, (type === 'rival' ? 1.5 : 1) * (other.gold ? 3 : 1));
    } else if ((temper === 'hunter' || type === 'rival') && !other.stun && canEat(other.r, t.r)) fear(other, caution);
  }
  if (canEat(p.r, t.r)) fear(p, caution);
  const covets = canEat(t.r, p.r) && !t.sulk && away < spite * t.r;
  if (covets) weigh(p, 4);

  const scared = fearX || fearY;
  if (scared) {
    if (t.mood !== 'flee') t.spent = 0;
    t.mood = 'flee';
    [t.goX, t.goY] = [fearX, fearY];
  } else if (goal === p) {
    if (t.mood !== 'hunt') [t.spent, t.gap] = [0, 99];
    t.mood = 'hunt';
    [t.goX, t.goY] = [p.x - t.x, p.y - t.y];
  } else {
    t.mood = 'idle';
    if (away > SIGHT * p.r * 1.5) [t.goX, t.goY] = [p.x - t.x, p.y - t.y];
    else if (goal) [t.goX, t.goY] = [goal.x - t.x, goal.y - t.y];
    else if (!t.goX && !t.goY) [t.goX, t.goY] = [Math.cos(t.heading), Math.sin(t.heading)];
  }
  const length = Math.hypot(t.goX, t.goY) || 1;
  t.goX /= length;
  t.goY /= length;
}

function moveRival(state, t) {
  const p = state.player;
  t.sulk = Math.max(0, t.sulk - TICK);
  t.detour = Math.max(0, t.detour - TICK);
  t.plan -= TICK;
  if (t.plan <= 0 && !t.detour) {
    t.plan = RIVAL_PLAN;
    plan(state, t);
  }
  let pace = RIVAL_CRUISE;
  if (t.mood === 'flee') {
    t.spent = (t.spent + TICK) % (SPRINT_FOR + TIRED_FOR);
    pace = t.spent < SPRINT_FOR ? RIVAL_FLEE : RIVAL_FLEE * 0.45;
  } else if (t.mood === 'hunt') {
    t.spent += TICK;
    t.gap = Math.min(t.gap, (Math.hypot(p.x - t.x, p.y - t.y) - t.r) / p.r - 1);
    pace = t.spent < WIND_UP ? 0 : Math.min(RIVAL_FLEE, (HUNT_CAP * p.r) / t.r);
    if (t.spent > HUNT_FOR) {
      if (t.gap < CLOSE) closeCall(state, t);
      t.mood = 'idle';
      t.sulk = SULK_FOR;
    }
  }
  if (t.slow > 0) pace *= GUM_PACE[rank(state, 'sticky')];
  if (t.stun > 0) pace = 0;
  const ease = Math.min(1, 3 * TICK);
  t.vx += (t.goX * pace * t.r - t.vx) * ease;
  t.vy += (t.goY * pace * t.r - t.vy) * ease;
  if (Math.hypot(t.vx, t.vy) > 0.05 * t.r) t.heading = Math.atan2(t.vy, t.vx);

  // It pays for its travels as the player does, a droplet at a time.
  t.drip += TICK;
  if (t.drip < RIVAL_DRIP || pace < 1 || t.r <= state.start * 0.8) return;
  t.drip = 0;
  const mass = t.mass * RIVAL_COST * RIVAL_DRIP * (pace / RIVAL_CRUISE);
  resize(t, t.mass - mass);
  const r = Math.sqrt(mass);
  const glob = makeThing(state, 'glob', t.x - t.goX * (t.r + r), t.y - t.goY * (t.r + r), r);
  glob.mass = mass;
  glob.vx = -t.goX * 3 * t.r;
  glob.vy = -t.goY * 3 * t.r;
  glob.age = GLOB_LIFE - 6;
  glob.from = t.kind;
}

function moveThings(state) {
  const p = state.player;
  const drag = Math.exp(-GLOB_DRAG * TICK);
  const homing = rank(state, 'homing');
  const prey = [];
  let lure = null;
  let chasing = 0;
  let stale = false;
  for (const t of state.things) {
    if (t.name !== null) prey.push(t);
    else if (t.mood === 'hunt' && !t.boss) chasing++;
    if (t.lure > 0) lure = t;
    if (t.kind === 'glob' && t.age + TICK >= GLOB_LIFE) stale = true;
  }
  // Over the length there is now, because a rival adds droplets.
  for (let i = 0, n = state.things.length; i < n; i++) {
    const t = state.things[i];
    t.age += TICK;
    const kind = KINDS[t.kind];
    if (t.stun > 0) t.stun = Math.max(0, t.stun - TICK);
    if (t.slow > 0) t.slow = Math.max(0, t.slow - TICK);
    if (kind.type === 'glob') {
      if (t.lure > 0) t.lure = Math.max(0, t.lure - TICK);
      if (homing && t.mine && !t.lure && t.age > HOMING_AFTER) {
        const dx = p.x - t.x;
        const dy = p.y - t.y;
        const d = Math.hypot(dx, dy) || 1;
        const speed = 3 * p.r + Math.hypot(p.vx, p.vy);
        t.vx = (dx / d) * speed;
        t.vy = (dy / d) * speed;
      } else {
        t.vx *= drag;
        t.vy *= drag;
      }
    } else if (kind.type === 'creature') {
      if (t.stun > 0) {
        t.vx = t.vy = 0;
        continue;
      }
      const dx = p.x - t.x;
      const dy = p.y - t.y;
      const hunted = t.mood === 'hunt';
      const pace = think(state, t, kind, Math.hypot(dx, dy), Math.atan2(dy, dx), chasing, lure, prey);
      if (!t.boss) chasing += (t.mood === 'hunt') - hunted;
      turnTowards(t, t.want, t.mood === 'hunt' || t.mood === 'lured' ? 2.2 : t.mood === 'flee' ? 4 : 1.2);
      let speed = kind.speed * t.r * pace;
      if (t.mood === 'hunt') speed = Math.min(speed, HUNT_CAP * p.r);
      if (t.slow > 0) speed *= GUM_PACE[rank(state, 'sticky')];
      t.vx = Math.cos(t.heading) * speed;
      t.vy = Math.sin(t.heading) * speed;
    } else if (kind.type === 'rival') moveRival(state, t);
    else continue;
    t.x += t.vx * TICK;
    t.y += t.vy * TICK;
  }
  if (stale) state.things = state.things.filter((t) => t.kind !== 'glob' || t.age < GLOB_LIFE);
}

// Feelers and a frenzy draw food in.
function pull(state) {
  const p = state.player;
  const n = rank(state, 'feelers');
  const reach = p.r * (1 + Math.max(FEEL[n], state.frenzy > 0 ? FRENZY_PULL : 0));
  if (reach <= p.r) return;
  const biggest = p.r * Math.max(FEEL_SIZE[n], state.frenzy > 0 ? 0.5 : 0);
  const speed = (state.frenzy > 0 ? 4 : 2.2) * p.r;
  for (const t of state.things) {
    if (t.r > biggest || t.boss || !isEdible(state, t) || state.forbidden.includes(t.kind)) continue;
    const dx = p.x - t.x;
    const dy = p.y - t.y;
    const d = Math.hypot(dx, dy);
    if (d > reach || !d) continue;
    t.x += (dx / d) * speed * TICK;
    t.y += (dy / d) * speed * TICK;
  }
}

// Creatures swallow any glob they touch.
function gulp(state) {
  const globs = state.things.filter((t) => t.kind === 'glob');
  if (!globs.length) return;
  // Most droplets are near the player and most creatures are not.
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const g of globs) {
    left = Math.min(left, g.x - g.r);
    right = Math.max(right, g.x + g.r);
    top = Math.min(top, g.y - g.r);
    bottom = Math.max(bottom, g.y + g.r);
  }
  const gone = new Set();
  for (const t of state.things) {
    const kind = KINDS[t.kind];
    if (kind.type !== 'creature' && kind.type !== 'rival') continue;
    if (t.x + t.r < left || t.x - t.r > right || t.y + t.r < top || t.y - t.r > bottom) continue;
    for (const g of globs) {
      if (g.from === t.kind) continue; // its own
      const reach = t.r + g.r;
      const dx = g.x - t.x;
      const dy = g.y - t.y;
      if (dx * dx + dy * dy >= reach * reach || gone.has(g)) continue;
      gone.add(g);
      // A boss stays the size the level was made for.
      if (!t.boss) resize(t, Math.max(t.mass, Math.min(t.mass + g.mass, (1.5 * kind.maxR) ** 2)));
      if (g.mine) t.slow = Math.max(t.slow, GUM_FOR[rank(state, 'sticky')]);
      if (g.lure) {
        t.stun = DOZE;
        t.sulk = SULK_FOR; // and wakes with a sore head
        t.doped = DOPED[rank(state, 'decoy')];
      }
      state.events.push({ type: 'gulp', kind: t.kind, x: g.x, y: g.y });
    }
  }
  if (gone.size) state.things = state.things.filter((t) => !gone.has(t));
}

function startFrenzy(state) {
  state.heat = 0;
  state.frenzy = FRENZY_FOR[rank(state, 'hotblood')];
  state.frenzies++;
  state.events.push({ type: 'frenzy' });
}

function treat(state, thing) {
  const effect = thing.gold;
  const p = state.player;
  if (effect === 'spurt' || rank(state, 'nose') > 1) resize(p, p.mass * SPURT);
  if (effect === 'frenzy') startFrenzy(state);
  else if (effect === 'mutation') earnPick(state);
  else if (effect === 'clock') state.limit += CLOCK_GAIN;
  else if (effect === 'hush') {
    for (const t of state.things) if (isDanger(state, t)) t.stun = HUSH_FOR;
  }
  state.events.push({ type: 'treat', effect, kind: thing.kind, x: thing.x, y: thing.y });
}

function burst(state) {
  const p = state.player;
  const reach = BURST_REACH[rank(state, 'bloom')] * p.r;
  for (const t of state.things) {
    const { type } = KINDS[t.kind];
    if (type !== 'creature' && type !== 'rival') continue;
    if (Math.hypot(t.x - p.x, t.y - p.y) < reach + t.r) t.stun = Math.max(t.stun, BURST_DAZE);
  }
  state.events.push({ type: 'burst', x: p.x, y: p.y, r: reach });
}

// What share of a meal's mass goes to growth, by how full the mould is.
function relish(state) {
  const fullness = Math.log(state.player.r / state.settledR) / Math.log(FULL_AT);
  return Math.max(FULL_GAIN, Math.min(1, 1 - ((1 - FULL_GAIN) * (fullness - PECKISH)) / (1 - PECKISH)));
}

function absorb(state, thing) {
  const p = state.player;
  const event = { type: 'eat', kind: thing.kind, x: thing.x, y: thing.y, r: thing.r, id: thing.id };
  state.events.push(event);
  if (thing.kind === 'glob') return resize(p, p.mass + thing.mass);

  state.streak++;
  state.streakLeft = STREAK_LAPSE[rank(state, 'hotblood')];
  if (!state.frenzy) state.heat++;
  const share = thing.r / p.r;
  const ferment = 1 + FERMENT[rank(state, 'ferment')] * Math.min(FERMENT_MOST, state.streak - 1);
  const gain = relish(state) * ferment * (state.frenzy > 0 ? FRENZY_GAIN : 1);
  // One bigger than the player, taken asleep, is more than it can keep down.
  resize(p, p.mass + Math.min(thing.mass, p.mass) * gain);
  const special = thing.boss ? POINTS.boss : thing.name ? POINTS.rival : 0;
  const points = Math.round((10 * Math.ceil(10 * Math.min(1.3, share)) + special) * (1 + 0.1 * Math.min(20, state.streak - 1)) * (state.frenzy > 0 ? 2 : 1));
  state.points += points;
  Object.assign(event, { streak: state.streak, points, gold: thing.gold ?? null, boss: Boolean(thing.boss), name: thing.name ?? null });
  state.eaten[thing.kind] = (state.eaten[thing.kind] ?? 0) + 1;
  if (!state.catch || thing.r > state.catch.r) state.catch = { kind: thing.kind, r: thing.r };

  if (thing.kind === state.goal.apex) return finish(state, 'won', 'apex');
  if (thing.boss) {
    state.bossDown = true;
    if (state.spares < state.sparesMost) {
      state.spares++;
      state.events.push({ type: 'spare' });
    }
    if (state.nextPick) earnPick(state);
  }
  if (thing.name) {
    state.absorbedRivals++;
    state.events.push({ type: 'rivalEaten', name: thing.name, kind: thing.kind, by: null });
  }
  if (thing.gold) treat(state, thing);
  if (!state.frenzy && state.heat >= FRENZY_AT[rank(state, 'hotblood')]) startFrenzy(state);
  if (share >= BURST_AT[rank(state, 'bloom')]) burst(state);
  if (state.lunging > 0 && rank(state, 'spring') > 1) state.lungeWait = 0;
  const push = PUSH_ON[rank(state, 'slipstream')] * p.r;
  if (push && p.steered) {
    p.vx += p.aimX * push;
    p.vy += p.aimY * push;
  }
}

/** Meals still needed for a frenzy, as a share done from 0 to 1. */
export const heatOf = (state) => state.heat / FRENZY_AT[rank(state, 'hotblood')];
/** How long the streak has left, as a share from 0 to 1. */
export const streakShare = (state) => state.streakLeft / STREAK_LAPSE[rank(state, 'hotblood')];

function cool(state) {
  if (state.frenzy > 0) {
    state.frenzy = Math.max(0, state.frenzy - TICK);
    if (state.frenzy) return; // a streak does not lapse during one
    // Full up: the streak that fed it is spent.
    state.longest = Math.max(state.longest, state.streak);
    state.streak = state.heat = 0;
    state.events.push({ type: 'calm' });
    return;
  }
  if (!state.streak) return;
  state.streakLeft = Math.max(0, state.streakLeft - TICK);
  if (state.streakLeft) return;
  state.longest = Math.max(state.longest, state.streak);
  if (state.streak >= 3) state.events.push({ type: 'streak', n: state.streak });
  state.streak = state.heat = 0;
}

// Tears a lump off something too big to absorb whole, and absorbs that.
function tear(state, t, nx, ny) {
  const p = state.player;
  const x = p.x - nx * p.r;
  const y = p.y - ny * p.r;
  const lost = Math.min(t.mass * TEAR_MOST, p.mass * TEAR[rank(state, 'barbs')]);
  resize(t, t.mass - lost);
  resize(p, p.mass + lost);
  if (state.streak) state.streakLeft = STREAK_LAPSE[rank(state, 'hotblood')];
  state.events.push({ type: 'tear', kind: t.kind, x, y, r: t.r });
}

// A thick hide takes the blow, if it has grown back.
function shrug(state, t, nx, ny) {
  const n = rank(state, 'hide');
  if (!n || state.hideWait > 0) return false;
  const p = state.player;
  state.hideWait = HIDE_EVERY[n];
  p.x = t.x + nx * (p.r + t.r);
  p.y = t.y + ny * (p.r + t.r);
  p.vx = nx * MAX_SPEED * p.r;
  p.vy = ny * MAX_SPEED * p.r;
  t.stun = 2.5;
  if (t.mood === 'hunt') t.mood = 'idle';
  state.events.push({ type: 'shell', kind: t.kind, x: p.x - nx * p.r, y: p.y - ny * p.r });
  return true;
}

// Pushes the player out of something solid.
function bump(state, t, nx, ny) {
  const p = state.player;
  const reach = p.r + t.r;
  p.x = t.x + nx * reach;
  p.y = t.y + ny * reach;
  const inward = p.vx * nx + p.vy * ny;
  if (inward >= 0) return;
  p.vx -= (1 + BOUNCE) * inward * nx;
  p.vy -= (1 + BOUNCE) * inward * ny;
  // Leaning on something is not a knock.
  if (state.bumpWait > 0 || -inward < 0.3 * p.r) return;
  state.bumpWait = BUMP_EVERY;
  state.events.push({ type: 'bump', x: p.x - nx * p.r, y: p.y - ny * p.r });
}

// Some of the player sprays off in globs, which it can gather up again, and it is thrown back.
function spray(state, type, { kind }, nx, ny) {
  const p = state.player;
  p.vx += nx * RECOIL * p.r;
  p.vy += ny * RECOIL * p.r;
  state.events.push({ type, kind, x: p.x - nx * p.r, y: p.y - ny * p.r });
  const lost = Math.min(p.mass * HURT_SHARE, p.mass - state.start ** 2);
  if (lost <= 0) return;
  resize(p, p.mass - lost);
  const size = Math.sqrt(lost / HURT_GLOBS);
  for (let i = 0; i < HURT_GLOBS; i++) {
    const angle = Math.atan2(ny, nx) + (i / (HURT_GLOBS - 1) - 0.5) * 4;
    const out = p.r + size * 1.2;
    const glob = makeThing(state, 'glob', p.x + Math.cos(angle) * out, p.y + Math.sin(angle) * out, size);
    glob.mass = lost / HURT_GLOBS;
    glob.vx = Math.cos(angle) * GLOB_SPEED * p.r;
    glob.vy = Math.sin(angle) * GLOB_SPEED * p.r;
    glob.heading = angle;
  }
}

function hurt(state, hazard, nx, ny) {
  if (state.hurtWait > 0) return;
  state.hurtWait = HURT_EVERY;
  spray(state, 'hurt', hazard, nx, ny);
}

// The first few forbidden things are spat out again, at a price; the next one ends the run.
function slip(state, t, nx, ny) {
  if (state.mercy > 0) return bump(state, t, nx, ny);
  if (!state.slips) return finish(state, 'failed', 'forbidden', t);
  state.slips--;
  state.mercy = MERCY_FOR;
  state.lunging = 0;
  bump(state, t, nx, ny);
  spray(state, 'spat', t, nx, ny);
}

// With a spare life, a scrap of the mould survives and starts again, smaller, somewhere quieter.
function regrow(state, culprit) {
  const p = state.player;
  const times = culprit.r / p.r;
  state.spares--;
  resize(p, Math.max(state.start, state.biggest * REGROW) ** 2);
  Object.assign(p, { vx: 0, vy: 0 });
  state.settledR = state.flowR = p.r;
  state.lunging = state.frenzy = state.streak = state.heat = state.streakLeft = 0;
  // A boss that has had its fill goes away, to come back once there is more to come back for.
  if (culprit.boss) state.bossDue = { kind: culprit.kind, r: culprit.r };
  state.things = state.things.filter((t) => isSpecial(t) && !(culprit.boss && t === culprit));
  for (const t of state.things) {
    const angle = Math.atan2(t.y - p.y, t.x - p.x);
    Object.assign(t, { x: p.x + Math.cos(angle) * SIGHT * p.r * 1.3, y: p.y + Math.sin(angle) * SIGHT * p.r * 1.3, sulk: SULK_FOR, mood: 'idle' });
  }
  fillStart(state);
  state.events.push({ type: 'regrow', kind: culprit.kind, by: culprit.name ?? null, times });
}

// The distance from the middle of a thing at which the player absorbs it. A lunge never makes an
// accident with something forbidden more likely.
const mouth = (state, t) => state.player.r + (state.lunging > 0 && !state.forbidden.includes(t.kind) ? SNATCH * t.r : 0);

function touch(state) {
  const p = state.player;
  state.hurtWait = Math.max(0, state.hurtWait - TICK);
  state.bumpWait = Math.max(0, state.bumpWait - TICK);
  state.hideWait = Math.max(0, state.hideWait - TICK);
  state.mercy = Math.max(0, state.mercy - TICK);
  const gone = new Set();
  let culprit = null;
  // Over a copy, because a hazard adds globs.
  for (const t of [...state.things]) {
    const dx = p.x - t.x;
    const dy = p.y - t.y;
    const reach = p.r + t.r;
    const square = dx * dx + dy * dy;
    if (square >= reach * reach) continue;
    const distance = Math.sqrt(square);
    if (t.kind === 'glob') {
      if (t.age < GLOB_GRACE) continue;
      gone.add(t);
      absorb(state, t);
      continue;
    }
    if (state.forbidden.length && state.forbidden.includes(t.kind) && !isForbidden(state, t)) continue;
    // Dead centre has no way out, so go back the way we were not aiming.
    const nx = distance ? dx / distance : -p.aimX;
    const ny = distance ? dy / distance : -p.aimY;
    const lunged = state.lunging > 0;
    if (KINDS[t.kind].type === 'hazard') {
      state.lunging = 0;
      if (state.hurtWait > 0 || !shrug(state, t, nx, ny)) hurt(state, t, nx, ny);
      else state.hurtWait = HURT_EVERY;
      bump(state, t, nx, ny);
    } else if (isEdible(state, t)) {
      if (distance >= mouth(state, t)) continue;
      if (state.forbidden.includes(t.kind)) {
        slip(state, t, nx, ny);
        if (state.result) break;
        continue;
      }
      gone.add(t);
      absorb(state, t);
      if (state.result) break;
    } else if (isDanger(state, t) && !(lunged && rank(state, 'barbs'))) {
      if (distance >= t.r) continue;
      if (shrug(state, t, nx, ny)) continue;
      culprit = t;
      break;
    } else {
      if (lunged) {
        state.lunging = 0;
        if (KINDS[t.kind].type !== 'food') t.stun = Math.max(t.stun, DAZE);
        bump(state, t, nx, ny);
        if (rank(state, 'barbs')) tear(state, t, nx, ny);
      } else bump(state, t, nx, ny);
    }
  }
  if (!state.result && !culprit) sweep(state, gone);
  if (gone.size) state.things = state.things.filter((t) => !gone.has(t));
  if (!culprit) return;
  if (state.spares > 0) return regrow(state, culprit);
  state.events.push({ type: 'die', kind: culprit.kind, x: p.x, y: p.y });
  finish(state, 'failed', 'eaten', culprit);
}

// The daughter drops take what they brush against.
function sweep(state, gone) {
  const biggest = DROP_BITE * state.player.r;
  for (const drop of dropsOf(state)) {
    for (const t of state.things) {
      if (t.r > biggest || gone.has(t) || !isEdible(state, t) || state.forbidden.includes(t.kind)) continue;
      if (Math.hypot(t.x - drop.x, t.y - drop.y) >= drop.r + 0.6 * t.r) continue;
      gone.add(t);
      absorb(state, t);
      if (state.result) return;
    }
  }
}

// The rivals eat, are eaten, and are kept out of what is solid.
function rivalry(state) {
  const gone = new Set();
  for (const me of rivalsOf(state)) {
    if (gone.has(me)) continue;
    for (const t of state.things) {
      if (t === me || gone.has(t)) continue;
      const dx = me.x - t.x;
      const dy = me.y - t.y;
      const reach = me.r + t.r;
      const square = dx * dx + dy * dy;
      if (square >= reach * reach) continue;
      const distance = Math.sqrt(square) || 1e-9;
      const { type, temper } = KINDS[t.kind];
      if (type === 'glob') continue; // gulped already
      if (type !== 'hazard' && canEat(me.r, t.r)) {
        if (distance >= me.r || t.kind === state.goal.apex) continue; // the apex is the player's
        gone.add(t);
        if (me.r < RIVAL_LEAD * state.player.r) resize(me, me.mass + t.mass * me.appetite * (t.gold ? 2 : 1));
        if (t.name) state.events.push({ type: 'rivalEaten', name: t.name, kind: t.kind, by: me.name });
        if (t.gold) state.events.push({ type: 'steal', name: me.name, x: t.x, y: t.y });
      } else if (temper === 'hunter' && !t.stun && canEat(t.r, me.r)) {
        if (distance >= t.r) continue;
        gone.add(me);
        state.events.push({ type: 'rivalEaten', name: me.name, kind: me.kind, by: `${/^[aeiou]/.test(KINDS[t.kind].label) ? 'an' : 'a'} ${KINDS[t.kind].label}` });
        break;
      } else if (type !== 'rival' || t.id > me.id) {
        // In the way: step back, and round it for a moment.
        me.x = t.x + (dx / distance) * reach;
        me.y = t.y + (dy / distance) * reach;
        if (me.detour) continue;
        const side = Math.sign(me.goX * dy - me.goY * dx) || 1;
        me.goX = dx / distance * 0.35 + (dy / distance) * side;
        me.goY = dy / distance * 0.35 - (dx / distance) * side;
        me.detour = 0.7;
      }
    }
  }
  if (gone.size) state.things = state.things.filter((t) => !gone.has(t));
}

// Takes the Long Ooze on into its next world.
function moveOn(state) {
  const next = state.chapters[++state.chapter];
  state.world = next.world;
  state.arrived = state.time;
  state.roster = bySize(next.roster);
  state.meals = mealsOf(state.roster);
  state.unlocked = state.meals.filter((kind) => isEdible(state, { kind, r: KINDS[kind].minR }));
  state.bossDue = next.boss ?? null;
  // Every world has a new way of changing, a taste of those the player's stars have yet to open.
  const taste = ALL_MUTATIONS.find((id) => !state.pool.includes(id));
  if (taste) state.pool.push(taste);
  state.points += POINTS.world * state.chapter;
  state.events.push({ type: 'world', id: next.world });
  const R = SIGHT * state.player.r;
  for (const rival of next.rivals ?? []) enterRival(state, rival, 1.1 * R, 1.4 * R);
}

function grow(state) {
  const { r } = state.player;
  state.biggest = Math.max(state.biggest, r);
  state.flow += (Math.log(r / state.flowR) / TICK - state.flow) * (TICK / FLOW_OVER);
  state.flowR = r;
  state.settledR *= (r / state.settledR) ** (TICK / state.settles);
  const { meals, unlocked } = state;
  while (unlocked.length < meals.length) {
    const kind = meals[unlocked.length];
    if (r < KINDS[kind].minR * biteOf(state)) break;
    unlocked.push(kind);
    const hunter = KINDS[kind].temper === 'hunter';
    state.events.push({ type: 'unlock', kind, hunter });
    // The tables turn: every one of them that is now small enough bolts.
    if (hunter) {
      for (const t of state.things) if (t.kind === kind && isEdible(state, t)) Object.assign(t, { mood: 'flee', spent: 0 });
    }
  }
  const boss = bossOf(state);
  if (boss && !state.bossTurned && isEdible(state, boss)) {
    state.bossTurned = true;
    state.events.push({ type: 'turn', kind: boss.kind });
  }
  while (state.nextPick && r >= state.nextPick) {
    state.lastPick = state.nextPick;
    state.nextPick *= state.pickEvery;
    earnPick(state);
  }
  if (state.bossDue && !boss) {
    const { kind, r: usual } = state.bossDue;
    if (state.chapters ? r >= usual / BOSS_LEAD : state.time >= BOSS_AFTER) {
      enterBoss(state, { kind, r: state.chapters ? Math.min(KINDS[kind].maxR, Math.max(usual, BOSS_OUTGROWS * r)) : usual });
      state.bossDue = null;
    }
  }
  if (!state.chapters) return;
  const settled = state.time - state.arrived >= CHAPTER_LEAST;
  if (settled && state.chapter < state.chapters.length - 1 && r >= state.chapters[state.chapter].until) moveOn(state);
}

// ---------------------------------------------------------------- mutations

const mostRank = (id) => MUTATIONS[id].ranks.length;

// How many more ranks there are to take, beyond the picks already waiting to be made.
const ranksLeft = (state) => state.pool.reduce((sum, id) => sum + mostRank(id) - rank(state, id), 0) - state.owed - (state.offer ? 1 : 0);

/** Whether there is any mutation left to be earned. */
export const canMutate = (state) => ranksLeft(state) > 0;

function earnPick(state) {
  if (canMutate(state)) state.owed++;
}

// The offers of a seed come from their own dice, so they do not depend on how the run was played.
function makeOffer(state) {
  const roll = { rng: Math.imul(state.dice ^ 0x5bd1e995, 0x27d4eb2f) + Math.imul(++state.offers, 0x9e3779b9) };
  for (let i = 0; i < 4; i++) random(roll);
  const open = state.pool.map((id) => ({ id, luck: random(roll) })).filter(({ id }) => rank(state, id) < mostRank(id));
  if (!open.length) {
    state.owed = 0;
    return;
  }
  state.owed--;
  state.offer = open.sort((a, b) => a.luck - b.luck).slice(0, CHOICES).map(({ id }) => id);
  state.events.push({ type: 'offer' });
}

function choosePick(state, pick) {
  const id = state.offer[pick];
  if (!id) return;
  state.offer = null;
  state.mutations[id] = rank(state, id) + 1;
  state.events.push({ type: 'mutate', id, rank: state.mutations[id] });
}

export function step(state, { aim = null, lunge: lungeWay = null, pick = null } = {}) {
  state.events.length = 0;
  if (state.result) return state;
  if (state.offer && pick !== null) choosePick(state, pick);

  state.time += TICK;
  // Rounded, so that the clock runs out on a whole tick.
  if (state.limit !== null) state.timeLeft = Math.max(0, Math.round((state.limit - state.time) / TICK) * TICK);
  movePlayer(state, aim, lungeWay);
  moveThings(state);
  pull(state);
  gulp(state);
  cool(state);
  touch(state);
  if (!state.result) rivalry(state);
  if (!state.result) grow(state);
  if (!state.result) judge(state);
  if (!state.result) tend(state);
  if (!state.result && !state.offer && state.owed > 0) makeOffer(state);
  return state;
}
