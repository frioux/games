// The rules of Glimmer: no DOM, no clocks, and the same seed and inputs always give the same run.
//
// Units are logical pixels in a world WORLD_HEIGHT tall, y pointing down. The firefly's world x is
// `state.distance`; a gate's `x` is the middle of its vines on the same axis.
//
// state = createGame(seed)
// step(state, { flap })   advances TICK seconds; state.events lists what happened
//                         ('flap', 'gate', 'dew', 'die')

export const TICK = 1 / 120;
export const WORLD_HEIGHT = 640;
export const WATER_Y = 584;
export const RADIUS = 9; // hitbox, smaller than the drawn firefly
export const GATE_HALF_WIDTH = 23; // hitbox, narrower than the drawn vines
export const DEW_RADIUS = 9;
export const DEW_POINTS = 3;

export const GRAVITY = 1400;
export const FLAP_VELOCITY = -400;
export const MAX_FALL = 520;

const SPACING = 220;
const FIRST_GATE = 420;
const AHEAD = 1400; // further than the widest view can see
const BEHIND = 500;
const BOB_AFTER = 10;
const BOB_RATE = 1.7; // radians per second

export const gapFor = (n) => Math.max(132, 186 - n * 1.4);
export const speedFor = (n) => Math.min(188, 132 + n * 1.4);

// How far apart two neighbouring gap centres may be, bobbing included: what the firefly can
// comfortably climb or drop in the open air between the gates.
export function reachFor(n) {
  const seconds = (SPACING - 2 * (GATE_HALF_WIDTH + RADIUS)) / speedFor(n);
  return Math.min(150, 190 * seconds);
}

// mulberry32, with its whole state in one number.
function random(state) {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rng ^ (state.rng >>> 15), 1 | state.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const gapCentre = (gate, time) => gate.y + gate.bob * Math.sin(time * BOB_RATE + gate.phase);

function addGate(state) {
  const index = state.made++;
  const previous = state.gates.at(-1) ?? { x: FIRST_GATE - SPACING, y: WATER_Y / 2, bob: 0 };
  const gap = gapFor(index);
  const bob = index >= BOB_AFTER && random(state) < 0.35 ? 14 + random(state) * 14 : 0;
  const reach = reachFor(index) - bob - previous.bob;
  const low = Math.max(gap / 2 + 56 + bob, previous.y - reach);
  const high = Math.min(WATER_Y - gap / 2 - 48 - bob, previous.y + reach);
  const gate = {
    index,
    x: previous.x + SPACING,
    y: low + random(state) * (high - low),
    gap,
    bob,
    phase: random(state) * Math.PI * 2,
    dew: null,
    passed: false,
  };
  // Off centre, so that fetching it means flying closer to the thorns.
  if (index >= 2 && random(state) < 0.35) {
    const side = random(state) < 0.5 ? -1 : 1;
    gate.dew = { offset: side * (gap / 2 - 28), taken: false };
  }
  state.gates.push(gate);
}

function fillGates(state) {
  while (!state.gates.length || state.gates.at(-1).x < state.distance + AHEAD) addGate(state);
  while (state.gates[0].x < state.distance - BEHIND) state.gates.shift();
}

export function createGame(seed) {
  const state = {
    rng: seed | 0,
    time: 0,
    distance: 0,
    y: WATER_Y * 0.45,
    vy: 0,
    score: 0,
    passed: 0,
    dead: false,
    gates: [],
    made: 0,
    events: [],
  };
  fillGates(state);
  return state;
}

function touches(x, y, left, top, right, bottom) {
  const dx = x - Math.max(left, Math.min(x, right));
  const dy = y - Math.max(top, Math.min(y, bottom));
  return dx * dx + dy * dy < RADIUS * RADIUS;
}

function hitsBramble(state, gate) {
  const centre = gapCentre(gate, state.time);
  const left = gate.x - GATE_HALF_WIDTH;
  const right = gate.x + GATE_HALF_WIDTH;
  return (
    touches(state.distance, state.y, left, -WORLD_HEIGHT, right, centre - gate.gap / 2) ||
    touches(state.distance, state.y, left, centre + gate.gap / 2, right, WORLD_HEIGHT)
  );
}

export function step(state, { flap = false } = {}) {
  state.events.length = 0;
  if (state.dead) return state;

  state.time += TICK;
  state.distance += speedFor(state.passed) * TICK;
  if (flap) {
    state.vy = FLAP_VELOCITY;
    state.events.push('flap');
  } else {
    state.vy = Math.min(MAX_FALL, state.vy + GRAVITY * TICK);
  }
  state.y += state.vy * TICK;
  // The top of the sky is soft.
  if (state.y < RADIUS) {
    state.y = RADIUS;
    state.vy = Math.max(0, state.vy);
  }

  if (state.y + RADIUS >= WATER_Y) state.dead = true;
  for (const gate of state.gates) {
    if (hitsBramble(state, gate)) state.dead = true;
  }
  if (state.dead) {
    state.events.push('die');
    return state;
  }

  for (const gate of state.gates) {
    if (gate.dew && !gate.dew.taken) {
      const dy = gapCentre(gate, state.time) + gate.dew.offset - state.y;
      if (Math.hypot(gate.x - state.distance, dy) < RADIUS + DEW_RADIUS) {
        gate.dew.taken = true;
        state.score += DEW_POINTS;
        state.events.push('dew');
      }
    }
    if (!gate.passed && state.distance > gate.x + GATE_HALF_WIDTH + RADIUS) {
      gate.passed = true;
      state.passed++;
      state.score++;
      state.events.push('gate');
    }
  }
  fillGates(state);
  return state;
}
