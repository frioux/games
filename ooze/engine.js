// The rules of Ooze: no DOM, no clocks, and the same level, seed and inputs always give the same run.
//
// The world is seen from above, in world units, y pointing down. The player is a slime mould that
// only moves by squirting bits of itself away. A circle's radius is the square root of its mass, so
// absorbing something adds areas. Every speed and distance scales with a radius, which makes the
// game feel the same at 6 units as at 6 million.
//
// state = createGame(level, seed)   level is a level id, or a level object as described in
//                                   worlds/index.js.
// step(state, { aim })   advances TICK seconds. aim is null, or { x, y }, the way to travel.
//                        state.events lists what happened, each { type, ... }:
//                        'spit' {x, y}, 'eat' {kind, x, y, r}, 'bump' {x, y}, 'unlock' {kind},
//                        'gulp' {kind, x, y}, 'hurt' {kind, x, y}, 'die' {kind, x, y}, 'win', 'fail'
//
// A run is over once state.result is 'won' or 'failed'; state.reason is then 'eaten', 'time',
// 'forbidden', 'apex' or 'goal', state.culprit the kind that ended an 'eaten' or 'forbidden' run,
// and state.stars what was earned.

import { LEVELS, WORLDS } from './worlds/index.js';

export const TICK = 1 / 120;
export const SIGHT = 18; // the view shows this many player radii to the far edge of the longer side
export const EAT_RATIO = 1.15;
export const canEat = (eaterR, foodR) => eaterR >= foodR * EAT_RATIO;

export const KINDS = Object.assign(
  { glob: { type: 'glob', temper: null, minR: 0, maxR: Infinity, label: 'glob', plural: 'globs' } },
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

const HURT_SHARE = 0.15; // of the player's mass, lost to a hazard
const HURT_EVERY = 1;
const HURT_GLOBS = 6;
const RECOIL = 2.5; // player radii per second, away from a hazard

const POPULATION = 235; // things within FIELD of the player
const PER_STEP = 3;
const CLEARING = 4; // player radii left empty at the start
const SAFE = 0.9; // of R: no hunter that could eat the player starts nearer
const NEAR = 1.5; // of R: nothing appears nearer than this later on
const FIELD = 2.4;
const FORGET = 3.2;
const SPECK = 0.1; // of the player's radius: smaller things are forgotten
const HAZARD_SPECK = 0.25; // of the player's radius: smaller hazards are forgotten sooner, to be fair
const APEXES = 4; // kept about once the player is big enough to absorb one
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
  const grown = Math.max(0, Math.min(1, Math.log(size / state.start) / Math.log(GROWN)));
  const [first, later] = state.hunters;
  const hunters = first + (later - first) * grown;
  const hazards = state.roster.some((kind) => KINDS[kind].type === 'hazard') ? HAZARDS : 0;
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
      for (const kind of state.roster) {
        const k = KINDS[kind];
        const lo = Math.max(k.minR, band.lo * size);
        const hi = Math.min(k.maxR, band.hi * size);
        if (hi <= lo || (band.only && !band.only(k))) continue;
        total += (hi - lo) / (k.maxR - k.minR);
        options.push({ kind, lo, hi, lean: mix === WORTH ? state.lean : 1, upTo: total });
      }
    }
    // Some sizes have, say, no hunter big enough: roll again.
    if (!options.length) continue;
    const pick = random(state) * total;
    const { kind, lo, hi, lean } = options.find((o) => pick < o.upTo) ?? options.at(-1);
    return { kind, r: lo + (hi - lo) * random(state) ** lean };
  }
  // The player has outgrown the roster: carry on with the largest things there are.
  const largest = state.roster.filter((kind) => solid(KINDS[kind])).sort((a, b) => KINDS[b].maxR - KINDS[a].maxR).slice(0, 3);
  const kind = largest[Math.floor(random(state) * largest.length)];
  const { minR, maxR } = KINDS[kind];
  return { kind, r: between(state, (minR + maxR) / 2, maxR) };
}

function makeThing(state, kind, x, y, r) {
  const heading = random(state) * Math.PI * 2;
  const thing = { id: state.nextId++, kind, x, y, vx: 0, vy: 0, mass: r * r, r, heading, mood: 'idle', age: 0 };
  if (KINDS[kind].type === 'creature') {
    thing.want = heading; // where it is turning to
    thing.whim = between(state, 0, 2); // seconds until it changes its mind
    thing.spent = 0; // seconds into a flight or hunt
    thing.sulk = 0; // seconds a hunter goes on ignoring the player
  }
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

const isDanger = (player, thing) => KINDS[thing.kind].temper === 'hunter' && canEat(thing.r, player.r);

// The last thing to find should not be down to luck: the apex, or the thing being collected.
function stock(state, near, far) {
  const { kind } = state.staple;
  const { minR, maxR } = KINDS[kind];
  const r = between(state, minR, Math.min(maxR, state.player.r * EDIBLE));
  return scatter(state, { kind, r }, near, far);
}

const stockable = (state) => state.staple && canEat(state.player.r, KINDS[state.staple.kind].minR);

function fillStart(state) {
  const { player } = state;
  const R = SIGHT * player.r;
  if (state.goal.type === 'collect' && stockable(state)) {
    for (let i = 0; i < state.staple.count; i++) stock(state, CLEARING * player.r * 2, FIELD * R);
  }
  while (state.things.length < POPULATION) {
    const pick = choose(state);
    const clear = CLEARING * player.r + pick.r;
    const danger = isDanger(player, pick);
    scatter(state, pick, danger ? SAFE * R : clear, FIELD * R);
  }
}

function tend(state) {
  const { player, staple } = state;
  const R = SIGHT * player.r;
  const forget = (FORGET * R) ** 2;
  const field = (FIELD * R) ** 2;
  let count = 0;
  let stocked = 0;
  let kept = 0;
  for (const t of state.things) {
    if (t.kind !== 'glob') {
      const d = (t.x - player.x) ** 2 + (t.y - player.y) ** 2;
      const speck = KINDS[t.kind].type === 'hazard' ? HAZARD_SPECK : t.kind === staple?.kind ? 0 : SPECK;
      if (d > forget || t.r < speck * player.r) continue;
      if (d <= field) {
        count++;
        if (t.kind === staple?.kind && canEat(player.r, t.r)) stocked++;
      }
    }
    state.things[kept++] = t;
  }
  state.things.length = kept;

  if (stockable(state) && stocked < staple.count) stock(state, NEAR * R, FIELD * R);
  for (let i = 0; i < PER_STEP && count < POPULATION; i++, count++) {
    scatter(state, choose(state), NEAR * R, FIELD * R);
  }
}

// The kinds a level forbids, from its list or its predicate.
function forbiddenIn(level) {
  const rule = level.forbidden;
  if (!rule) return [];
  return typeof rule === 'function' ? level.roster.filter((kind) => rule(KINDS[kind], kind)) : [...rule];
}

export function createGame(level, seed) {
  const def = typeof level === 'string' ? LEVELS[level] : level;
  const { start, goal } = def;
  // Smallest first, so that what the player has unlocked is always the start of the list.
  const roster = [...def.roster].sort((a, b) => KINDS[a].minR - KINDS[b].minR);
  const forbidden = forbiddenIn(def);
  const meals = roster.filter((kind) => KINDS[kind].type !== 'hazard' && !forbidden.includes(kind));
  const state = {
    level: def.id,
    goal: { ...goal },
    start,
    limit: def.time,
    roster,
    forbidden,
    meals, // what can ever be worth absorbing
    hunters: [...(def.hunters ?? HUNTERS)],
    lean: def.lean ?? LEAN,
    staple:
      goal.type === 'collect' ? { kind: goal.kind, count: goal.stock ?? STOCK }
      : goal.apex ? { kind: goal.apex, count: APEXES }
      : null,
    rng: seed | 0,
    time: 0,
    timeLeft: def.time,
    player: { x: 0, y: 0, vx: 0, vy: 0, mass: start ** 2, r: start, aimX: 0, aimY: -1 },
    things: [],
    eaten: {},
    biggest: start,
    unlocked: meals.filter((kind) => canEat(start, KINDS[kind].minR)),
    result: null,
    reason: null,
    culprit: null,
    stars: 0,
    events: [],
    nextId: 1,
    cooldown: 0, // until the next squirt
    bumpWait: 0,
    hurtWait: 0,
  };
  fillStart(state);
  return state;
}

// What a run is measured by: radius reached, number collected, or seconds taken.
export function score(state) {
  const { goal } = state;
  if (goal.type === 'collect') return state.eaten[goal.kind] ?? 0;
  return goal.type === 'race' ? state.time : state.player.r;
}

// The stars a run would earn if it were passed as it stands.
export function starsFor(state) {
  const { goal } = state;
  if (goal.type === 'collect') return goal.stars.filter((n) => score(state) >= n).length;
  if (goal.type === 'race') return goal.stars.filter((seconds) => state.time <= seconds + 1e-9).length;
  if (goal.apex && state.eaten[goal.apex]) return 3;
  return [goal.r, goal.gold, goal.top].filter((r) => r !== undefined && state.player.r >= r).length;
}

function finish(state, result, reason, culprit = null) {
  state.result = result;
  state.reason = reason;
  state.culprit = culprit;
  state.stars = result === 'won' ? starsFor(state) : 0;
  if (reason !== 'eaten') state.events.push({ type: result === 'won' ? 'win' : 'fail' });
}

// Ends the run if the goal or the clock says so.
function judge(state) {
  const { goal, player } = state;
  if (goal.type === 'race' && player.r >= goal.r) return finish(state, 'won', 'goal');
  if (state.timeLeft > 0) return;
  const passed =
    goal.type === 'size' ? player.r >= goal.r
    : goal.type === 'collect' ? score(state) >= goal.stars[0]
    : false;
  finish(state, passed ? 'won' : 'failed', 'time');
}

function resize(body, mass) {
  body.mass = mass;
  body.r = Math.sqrt(mass);
}

function squirt(state) {
  const p = state.player;
  const push = SQUIRT_PUSH * p.r;
  p.vx += p.aimX * push;
  p.vy += p.aimY * push;
  state.cooldown = SQUIRT_EVERY;
  // Squirting never wears the mould below the size it began: smaller, creeping is free.
  if (p.mass < state.start ** 2) return;

  const mass = p.mass * SQUIRT_SHARE;
  const speed = GLOB_SPEED * p.r;
  resize(p, p.mass - mass);
  const out = p.r + Math.sqrt(mass) * 1.2;
  const glob = makeThing(state, 'glob', p.x - p.aimX * out, p.y - p.aimY * out, Math.sqrt(mass));
  glob.mass = mass; // exactly, so that nothing is lost to rounding
  glob.vx = -p.aimX * speed;
  glob.vy = -p.aimY * speed;
  glob.heading = Math.atan2(glob.vy, glob.vx);
  state.events.push({ type: 'spit', x: glob.x, y: glob.y });
}

function movePlayer(state, aim) {
  const p = state.player;
  state.cooldown = Math.max(0, state.cooldown - TICK);
  const length = aim ? Math.hypot(aim.x, aim.y) : 0;
  if (length > 0) {
    p.aimX = aim.x / length;
    p.aimY = aim.y / length;
    if (state.cooldown < 1e-9) squirt(state);
  }
  const drag = Math.exp(-DRAG * TICK);
  p.vx *= drag;
  p.vy *= drag;
  const speed = Math.hypot(p.vx, p.vy);
  const top = MAX_SPEED * p.r;
  if (speed > top) {
    p.vx *= top / speed;
    p.vy *= top / speed;
  }
  p.x += p.vx * TICK;
  p.y += p.vy * TICK;
}

function turnTowards(thing, want, rate) {
  const off = Math.atan2(Math.sin(want - thing.heading), Math.cos(want - thing.heading));
  const most = rate * TICK;
  thing.heading += Math.max(-most, Math.min(most, off));
}

// Sets the creature's mood and returns its pace as a share of its speed.
function think(state, t, kind, distance, towards, chasing) {
  const p = state.player;
  t.sulk = Math.max(0, t.sulk - TICK);
  const hunts = kind.temper === 'hunter' && canEat(t.r, p.r);

  if (t.mood === 'hunt') {
    t.spent += TICK;
    if (!hunts) t.mood = 'idle';
    else if (distance > GIVE_UP * t.r || t.spent > HUNT_FOR) {
      t.mood = 'idle';
      t.sulk = SULK_FOR;
      t.want = towards + Math.PI;
      t.whim = 2;
    }
  } else if (hunts) {
    t.mood = 'idle';
    const notice = Math.min(NOTICE * t.r, NOTICE_CAP * p.r + t.r);
    if (t.age >= NEWBORN && !t.sulk && distance < notice && chasing < PACK) {
      t.mood = 'hunt';
      t.spent = 0;
    }
  } else if (kind.temper !== 'placid' && canEat(p.r, t.r)) {
    if (t.mood === 'flee') {
      t.spent = (t.spent + TICK) % (SPRINT_FOR + TIRED_FOR);
      if (distance > SCARE * p.r * 1.5) t.mood = 'idle';
    } else if (distance < SCARE * p.r) {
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
  t.whim -= TICK;
  if (t.whim <= 0) {
    t.whim = between(state, 1, 3);
    t.want = t.heading + between(state, -1.2, 1.2);
  }
  return kind.stroll;
}

function moveThings(state) {
  const p = state.player;
  const drag = Math.exp(-GLOB_DRAG * TICK);
  let chasing = 0;
  for (const t of state.things) if (t.mood === 'hunt') chasing++;
  for (const t of state.things) {
    t.age += TICK;
    const kind = KINDS[t.kind];
    if (kind.type === 'glob') {
      t.vx *= drag;
      t.vy *= drag;
    } else if (kind.type === 'creature') {
      const dx = p.x - t.x;
      const dy = p.y - t.y;
      const hunted = t.mood === 'hunt';
      const pace = think(state, t, kind, Math.hypot(dx, dy), Math.atan2(dy, dx), chasing);
      chasing += (t.mood === 'hunt') - hunted;
      turnTowards(t, t.want, t.mood === 'hunt' ? 2.2 : t.mood === 'flee' ? 4 : 1.2);
      let speed = kind.speed * t.r * pace;
      if (t.mood === 'hunt') speed = Math.min(speed, HUNT_CAP * p.r);
      t.vx = Math.cos(t.heading) * speed;
      t.vy = Math.sin(t.heading) * speed;
    } else continue;
    t.x += t.vx * TICK;
    t.y += t.vy * TICK;
  }
}

// Creatures swallow any glob they touch.
function gulp(state) {
  const globs = state.things.filter((t) => t.kind === 'glob');
  if (!globs.length) return;
  const gone = new Set();
  for (const t of state.things) {
    const kind = KINDS[t.kind];
    if (kind.type !== 'creature') continue;
    for (const g of globs) {
      const reach = t.r + g.r;
      const dx = g.x - t.x;
      const dy = g.y - t.y;
      if (dx * dx + dy * dy >= reach * reach || gone.has(g)) continue;
      gone.add(g);
      resize(t, Math.max(t.mass, Math.min(t.mass + g.mass, (1.5 * kind.maxR) ** 2)));
      state.events.push({ type: 'gulp', kind: t.kind, x: g.x, y: g.y });
    }
  }
  if (gone.size) state.things = state.things.filter((t) => !gone.has(t));
}

function absorb(state, thing) {
  const p = state.player;
  resize(p, p.mass + thing.mass);
  state.events.push({ type: 'eat', kind: thing.kind, x: thing.x, y: thing.y, r: thing.r });
  if (thing.kind === 'glob') return;
  state.eaten[thing.kind] = (state.eaten[thing.kind] ?? 0) + 1;
  if (state.forbidden.includes(thing.kind)) finish(state, 'failed', 'forbidden', thing.kind);
  else if (thing.kind === state.goal.apex) finish(state, 'won', 'apex');
}

// Pushes the player out of something solid.
function bump(state, t, dx, dy, distance) {
  const p = state.player;
  // Dead centre has no way out, so go back the way we were not aiming.
  const nx = distance ? dx / distance : -p.aimX;
  const ny = distance ? dy / distance : -p.aimY;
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

// A hazard bites: some of the player sprays off in globs, which it can gather up again.
function hurt(state, hazard, dx, dy, distance) {
  if (state.hurtWait > 0) return;
  state.hurtWait = HURT_EVERY;
  const p = state.player;
  const nx = distance ? dx / distance : -p.aimX;
  const ny = distance ? dy / distance : -p.aimY;
  const x = p.x - nx * p.r;
  const y = p.y - ny * p.r;
  p.vx += nx * RECOIL * p.r;
  p.vy += ny * RECOIL * p.r;
  state.events.push({ type: 'hurt', kind: hazard.kind, x, y });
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

function touch(state) {
  const p = state.player;
  state.hurtWait = Math.max(0, state.hurtWait - TICK);
  state.bumpWait = Math.max(0, state.bumpWait - TICK);
  const gone = new Set();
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
    } else if (KINDS[t.kind].type === 'hazard') {
      hurt(state, t, dx, dy, distance);
      bump(state, t, dx, dy, distance);
    } else if (canEat(p.r, t.r)) {
      if (distance >= p.r) continue;
      gone.add(t);
      absorb(state, t);
      if (state.result) break;
    } else if (isDanger(p, t)) {
      if (distance >= t.r) continue;
      state.events.push({ type: 'die', kind: t.kind, x: p.x, y: p.y });
      finish(state, 'failed', 'eaten', t.kind);
      break;
    } else {
      bump(state, t, dx, dy, distance);
    }
  }
  if (gone.size) state.things = state.things.filter((t) => !gone.has(t));
}

function grow(state) {
  const { r } = state.player;
  const { meals, unlocked } = state;
  state.biggest = Math.max(state.biggest, r);
  while (unlocked.length < meals.length) {
    const kind = meals[unlocked.length];
    if (!canEat(r, KINDS[kind].minR)) break;
    unlocked.push(kind);
    state.events.push({ type: 'unlock', kind });
  }
}

export function step(state, { aim = null } = {}) {
  state.events.length = 0;
  if (state.result) return state;

  state.time += TICK;
  // Rounded, so that the clock runs out on a whole tick.
  state.timeLeft = Math.max(0, Math.round((state.limit - state.time) / TICK) * TICK);
  movePlayer(state, aim);
  moveThings(state);
  state.things = state.things.filter((t) => t.kind !== 'glob' || t.age < GLOB_LIFE);
  gulp(state);
  touch(state);
  grow(state);
  if (!state.result) judge(state);
  if (!state.result) tend(state);
  return state;
}
