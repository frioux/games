import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, step, gapCentre, gapFor, speedFor, reachFor,
  TICK, WATER_Y, RADIUS, GRAVITY, FLAP_VELOCITY, MAX_FALL, DEW_POINTS, GATE_HALF_WIDTH,
} from './engine.js';

// One hand-placed gate; the rest are far away so they cannot interfere.
function withGate({ x = 100, y = 300, gap = 160, bob = 0, dew = null } = {}) {
  const s = createGame(1);
  s.gates = [
    { index: 0, x, y, gap, bob, phase: 0, dew, passed: false },
    { index: 1, x: 1e6, y: 300, gap, bob: 0, phase: 0, dew: null, passed: false },
  ];
  s.y = y;
  return s;
}

// Holds height `target` and runs until the firefly passes `until` or dies.
function hover(s, target, until) {
  const events = [];
  while (!s.dead && s.distance < until) {
    step(s, { flap: s.y > target && s.vy >= 0 });
    events.push(...s.events);
  }
  return events;
}

// Flies the generated course, aiming a little below the middle of the next gap.
function autopilot(s) {
  const gate = s.gates.find((g) => g.x + GATE_HALF_WIDTH + RADIUS >= s.distance);
  return { flap: s.y > gapCentre(gate, s.time) + 26 && s.vy >= 0 };
}

test('the same seed and inputs give the same run', () => {
  const run = (seed) => {
    const s = createGame(seed);
    for (let i = 0; i < 3000; i++) step(s, autopilot(s));
    return s;
  };
  assert.deepEqual(run(42), run(42));
  assert.notDeepEqual(run(42).gates, run(43).gates);
});

test('gravity pulls down and a flap pushes up', () => {
  const s = createGame(1);
  const y = s.y;
  step(s);
  assert.equal(s.vy, GRAVITY * TICK);
  assert.ok(s.y > y);
  step(s, { flap: true });
  assert.equal(s.vy, FLAP_VELOCITY);
  assert.deepEqual(s.events, ['flap']);
  for (let i = 0; i < 180; i++) step(s);
  assert.ok(s.vy <= MAX_FALL);
});

test('the ceiling clamps without killing', () => {
  const s = createGame(1);
  for (let i = 0; i < 200; i++) step(s, { flap: true });
  assert.equal(s.y, RADIUS);
  assert.equal(s.dead, false);
});

test('falling into the water ends the run, and a dead run stays put', () => {
  const s = createGame(1);
  for (let i = 0; i < 600 && !s.dead; i++) step(s);
  assert.equal(s.dead, true);
  assert.deepEqual(s.events, ['die']);
  assert.ok(s.y + RADIUS >= WATER_Y);
  const { y, distance, time } = s;
  step(s, { flap: true });
  assert.deepEqual([s.y, s.distance, s.time, s.events], [y, distance, time, []]);
});

test('threading a gate scores one point, once', () => {
  const s = withGate();
  const events = hover(s, 320, 260);
  assert.equal(s.dead, false);
  assert.equal(s.score, 1);
  assert.equal(s.passed, 1);
  assert.equal(events.filter((e) => e === 'gate').length, 1);
});

for (const [side, target] of [['upper', 150], ['lower', 470]]) {
  test(`the ${side} bramble ends the run`, () => {
    const s = withGate({ x: 250 });
    s.y = target;
    hover(s, target, 500);
    assert.equal(s.dead, true);
    assert.equal(s.score, 0);
    assert.ok(s.distance < 250);
    assert.ok(s.y + RADIUS < WATER_Y, 'not the water');
  });
}

test('a dewdrop is worth bonus points once, and only when touched', () => {
  const s = withGate({ dew: { offset: 40, taken: false } });
  s.y = 340;
  const events = hover(s, 355, 260);
  assert.equal(events.filter((e) => e === 'dew').length, 1);
  assert.equal(s.score, 1 + DEW_POINTS);

  const missed = withGate({ dew: { offset: -55, taken: false } });
  hover(missed, 340, 260);
  assert.equal(missed.score, 1);
  assert.equal(missed.gates[0].dew.taken, false);
});

test('difficulty ramps gently between its bounds', () => {
  for (let n = 0; n < 500; n++) {
    assert.ok(gapFor(n) >= 132 && gapFor(n) <= 186);
    assert.ok(speedFor(n) >= 132 && speedFor(n) <= 188);
    assert.ok(gapFor(n + 1) <= gapFor(n));
    assert.ok(speedFor(n + 1) >= speedFor(n));
  }
  assert.equal(gapFor(500), 132);
  assert.equal(speedFor(500), 188);
});

test('every gap is reachable from the one before, across many seeds', () => {
  let bobbing = 0;
  let dews = 0;
  for (let seed = 0; seed < 100; seed++) {
    const s = createGame(seed);
    const gates = [...s.gates];
    // Ask for more gates by moving the firefly along; only the generator is under test.
    while (gates.length < 80) {
      s.distance = gates.at(-1).x - 110;
      s.y = gapCentre(gates.at(-1), s.time + TICK);
      s.vy = 0;
      s.gates = s.gates.filter((g) => g.x > s.distance + 100 || g === gates.at(-1));
      step(s);
      assert.equal(s.dead, false);
      for (const gate of s.gates) if (gate.index === gates.length) gates.push(gate);
    }
    for (const [i, gate] of gates.entries()) {
      assert.equal(gate.index, i);
      assert.ok(gate.y - gate.bob - gate.gap / 2 >= 40, 'top vine has room');
      assert.ok(gate.y + gate.bob + gate.gap / 2 <= WATER_Y - 40, 'bottom vine has room');
      if (i < 10) assert.equal(gate.bob, 0);
      if (gate.bob) bobbing++;
      if (gate.dew) {
        dews++;
        assert.ok(Math.abs(gate.dew.offset) > 30, 'off centre');
        assert.ok(Math.abs(gate.dew.offset) < gate.gap / 2 - RADIUS, 'inside the gap');
      }
      if (i) {
        const previous = gates[i - 1];
        const worst = Math.abs(gate.y - previous.y) + gate.bob + previous.bob;
        assert.ok(worst <= reachFor(i) + 1e-9, `seed ${seed} gate ${i}: ${worst}`);
      }
    }
  }
  assert.ok(bobbing > 1000);
  assert.ok(dews > 1500);
});

test('the reach allowed between gates is within what the physics can do', () => {
  for (let n = 0; n < 100; n++) {
    const seconds = (220 - 2 * (GATE_HALF_WIDTH + RADIUS)) / speedFor(n);
    // Falling from rest, and climbing with a flap five times a second.
    let drop = 0;
    let climb = 0;
    let down = 0;
    let up = 0;
    for (let i = 0; i * TICK < seconds; i++) {
      down = Math.min(MAX_FALL, down + GRAVITY * TICK);
      drop += down * TICK;
      up = i % 24 === 0 ? FLAP_VELOCITY : up + GRAVITY * TICK;
      climb -= up * TICK;
    }
    assert.ok(reachFor(n) <= drop, `drop ${n}`);
    assert.ok(reachFor(n) <= climb, `climb ${n}`);
  }
});

test('a simple pilot can fly far on generated courses', () => {
  for (let seed = 0; seed < 25; seed++) {
    const s = createGame(seed);
    while (!s.dead && s.passed < 100) step(s, autopilot(s));
    assert.equal(s.passed, 100, `seed ${seed} died after ${s.passed}`);
  }
});
