// The rules of Ooze: no DOM, no clocks, and the same seed and inputs always give the same run.
//
// The garden is seen from above, in world units, y pointing down. The player is a slime mould that
// only moves by squirting bits of itself away. A circle's radius is the square root of its mass, so
// absorbing something adds areas. Every speed and distance scales with a radius, which makes the
// game feel the same at 6 units as at 300.
//
// state = createGame(seed)
// step(state, { aim })   advances TICK seconds. aim is null, or { x, y }, the way to travel.
//                        state.events lists what happened, each { type, ... }:
//                        'spit' {x, y}, 'eat' {kind, x, y, r}, 'bump' {x, y}, 'unlock' {kind},
//                        'gulp' {kind, x, y}, 'die' {kind, x, y}, 'win'

export const TICK = 1 / 120;
export const SIGHT = 18; // the view shows this many player radii to the far edge of the longer side
export const EAT_RATIO = 1.15;
export const START_RADIUS = 6;
export const canEat = (eaterR, foodR) => eaterR >= foodR * EAT_RATIO;

const food = (minR, maxR, label, plural) => ({ type: 'food', temper: null, minR, maxR, label, plural });
// speed is flat out, in the creature's own radii per second; stroll is the share of it used when idle.
const creature = (temper, minR, maxR, speed, stroll, label, plural) =>
  ({ type: 'creature', temper, minR, maxR, speed, stroll, label, plural });
// 3.45 is half the top speed of a player only just big enough to absorb the creature.
const timid = (minR, maxR, label, plural) => creature('timid', minR, maxR, 3.45, 0.2, label, plural);
// 2.2 is a little over 40% of the top speed of a player only just small enough to be eaten: faster
// than it cruises, so it has to spend some of itself to get away, but not all of itself.
const hunter = (minR, maxR, label, plural) => creature('hunter', minR, maxR, 2.2, 0.25, label, plural);

export const KINDS = {
  spore: food(2, 3, 'spore', 'spores'),
  crumb: food(3, 5, 'crumb', 'crumbs'),
  aphid: timid(4, 6, 'aphid', 'aphids'),
  seed: food(5, 9, 'seed', 'seeds'),
  ant: hunter(7, 10, 'ant', 'ants'),
  berry: food(10, 18, 'berry', 'berries'),
  ladybird: timid(12, 16, 'ladybird', 'ladybirds'),
  beetle: hunter(18, 26, 'beetle', 'beetles'),
  mushroom: food(20, 40, 'mushroom', 'mushrooms'),
  snail: creature('placid', 30, 45, 0.15, 1, 'snail', 'snails'),
  strawberry: food(40, 70, 'strawberry', 'strawberries'),
  mouse: timid(55, 75, 'mouse', 'mice'),
  frog: hunter(80, 110, 'frog', 'frogs'),
  apple: food(90, 140, 'apple', 'apples'),
  robin: hunter(130, 170, 'robin', 'robins'),
  pumpkin: food(180, 260, 'pumpkin', 'pumpkins'),
  cat: hunter(260, 320, 'cat', 'cats'),
  glob: { type: 'glob', temper: null, minR: 0, maxR: Infinity, label: 'glob', plural: 'globs' },
};

const GARDEN = Object.keys(KINDS).filter((kind) => kind !== 'glob');

const SQUIRT_EVERY = 0.18;
const SQUIRT_SHARE = 0.008; // of the player's mass
const SQUIRT_PUSH = 0.9; // velocity gained, in player radii per second
const SQUIRT_MIN_MASS = START_RADIUS ** 2; // squirting never wears the mould below the size it began: smaller, creeping is free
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

const POPULATION = 235; // things within FIELD of the player
const PER_STEP = 3;
const CLEARING = 4; // player radii left empty at the start
const SAFE = 0.9; // of R: no hunter that could eat the player starts nearer
const NEAR = 1.5; // of R: nothing appears nearer than this later on
const FIELD = 2.4;
const FORGET = 3.2;
const SPECK = 0.1; // of the player's radius: smaller things are forgotten
const CATS = 4; // kept about once the player is big enough to absorb one

// How much of what appears is of each size, in player radii. Food worth having leans towards the
// small end of its band (`lean`), which is what paces the run. Hunters start rare, so that a new
// mould has room to find its feet; whatever share they do not take is food worth having.
const EDIBLE = 1 / EAT_RATIO;
const HUNTERS_AT_FIRST = 0.03;
const HUNTERS_LATER = 0.13;
const LATER = 60; // the player radius by which hunters are as common as they get
const WORTH = { bands: [{ lo: 0.3, hi: 0.65, lean: 4 }] };
const DUST = { share: 0.18, bands: [{ lo: 0.2, hi: 0.3 }] };
const IN_THE_WAY = {
  share: 0.2,
  bands: [
    { lo: EDIBLE, hi: EAT_RATIO },
    { lo: EAT_RATIO, hi: 3.2, only: (k) => k.temper !== 'hunter' },
  ],
};
const HUNTING = { bands: [{ lo: EAT_RATIO, hi: 3.2, only: (k) => k.temper === 'hunter' }] };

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
  for (;;) {
    const roll = random(state);
    const grown = Math.min(1, Math.log(size / START_RADIUS) / Math.log(LATER / START_RADIUS));
    const hunters = HUNTERS_AT_FIRST + (HUNTERS_LATER - HUNTERS_AT_FIRST) * Math.max(0, grown);
    const { bands } =
      roll < hunters ? HUNTING
      : roll < hunters + IN_THE_WAY.share ? IN_THE_WAY
      : roll < hunters + IN_THE_WAY.share + DUST.share ? DUST
      : WORTH;
    const options = [];
    let total = 0;
    for (const band of bands) {
      for (const kind of GARDEN) {
        const k = KINDS[kind];
        const lo = Math.max(k.minR, band.lo * size);
        const hi = Math.min(k.maxR, band.hi * size);
        if (hi <= lo || (band.only && !band.only(k))) continue;
        total += (hi - lo) / (k.maxR - k.minR);
        options.push({ kind, lo, hi, lean: band.lean ?? 1, upTo: total });
      }
    }
    // Some sizes have, say, no hunter big enough: roll again.
    if (!options.length) continue;
    const pick = random(state) * total;
    const { kind, lo, hi, lean } = options.find((o) => pick < o.upTo) ?? options.at(-1);
    return { kind, r: lo + (hi - lo) * random(state) ** lean };
  }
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

function fillStart(state) {
  const { player } = state;
  const R = SIGHT * player.r;
  while (state.things.length < POPULATION) {
    const pick = choose(state);
    const clear = CLEARING * player.r + pick.r;
    const danger = isDanger(player, pick);
    scatter(state, pick, danger ? SAFE * R : clear, FIELD * R);
  }
}

function tend(state) {
  const { player } = state;
  const R = SIGHT * player.r;
  const forget = (FORGET * R) ** 2;
  const field = (FIELD * R) ** 2;
  let count = 0;
  let cats = 0;
  let kept = 0;
  for (const t of state.things) {
    if (t.kind !== 'glob') {
      const d = (t.x - player.x) ** 2 + (t.y - player.y) ** 2;
      if (d > forget || t.r < SPECK * player.r) continue;
      if (d <= field) {
        count++;
        if (t.kind === 'cat' && canEat(player.r, t.r)) cats++;
      }
    }
    state.things[kept++] = t;
  }
  state.things.length = kept;

  // The last thing to find should not be down to luck.
  if (cats < CATS && canEat(player.r, KINDS.cat.minR)) {
    const r = between(state, KINDS.cat.minR, Math.min(KINDS.cat.maxR, player.r * EDIBLE));
    scatter(state, { kind: 'cat', r }, NEAR * R, FIELD * R);
  }
  for (let i = 0; i < PER_STEP && count < POPULATION; i++, count++) {
    scatter(state, choose(state), NEAR * R, FIELD * R);
  }
}

export function createGame(seed) {
  const state = {
    rng: seed | 0,
    time: 0,
    player: { x: 0, y: 0, vx: 0, vy: 0, mass: START_RADIUS ** 2, r: START_RADIUS, aimX: 0, aimY: -1 },
    things: [],
    eaten: {},
    biggest: START_RADIUS,
    unlocked: GARDEN.filter((kind) => canEat(START_RADIUS, KINDS[kind].minR)),
    dead: false,
    killer: null,
    won: false,
    events: [],
    nextId: 1,
    cooldown: 0, // until the next squirt
    bumpWait: 0,
  };
  fillStart(state);
  return state;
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
  if (p.mass < SQUIRT_MIN_MASS) return;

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
  if (thing.kind === 'cat') {
    state.won = true;
    state.events.push({ type: 'win' });
  }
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

function touch(state) {
  const p = state.player;
  state.bumpWait = Math.max(0, state.bumpWait - TICK);
  const gone = new Set();
  for (const t of state.things) {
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
    } else if (canEat(p.r, t.r)) {
      if (distance >= p.r) continue;
      gone.add(t);
      absorb(state, t);
      if (state.won) break;
    } else if (isDanger(p, t)) {
      if (distance >= t.r) continue;
      state.dead = true;
      state.killer = t.kind;
      state.events.push({ type: 'die', kind: t.kind, x: p.x, y: p.y });
      break;
    } else {
      bump(state, t, dx, dy, distance);
    }
  }
  if (gone.size) state.things = state.things.filter((t) => !gone.has(t));
}

function grow(state) {
  const { r } = state.player;
  state.biggest = Math.max(state.biggest, r);
  // Kinds are listed smallest first, so what is unlocked is always the start of the list.
  while (state.unlocked.length < GARDEN.length) {
    const kind = GARDEN[state.unlocked.length];
    if (!canEat(r, KINDS[kind].minR)) break;
    state.unlocked.push(kind);
    state.events.push({ type: 'unlock', kind });
  }
}

export function step(state, { aim = null } = {}) {
  state.events.length = 0;
  if (state.dead || state.won) return state;

  state.time += TICK;
  movePlayer(state, aim);
  moveThings(state);
  state.things = state.things.filter((t) => t.kind !== 'glob' || t.age < GLOB_LIFE);
  gulp(state);
  touch(state);
  grow(state);
  if (!state.dead && !state.won) tend(state);
  return state;
}
