import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, canEat, KINDS, TICK, SIGHT, EAT_RATIO, START_RADIUS } from './engine.js';

const near = (a, b, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
const types = (events) => events.map((e) => e.type);

// A mould of radius `r` at the origin in a bare garden. The garden grows back, but out of sight.
function bare(r = 10) {
  const s = createGame(1);
  s.things = [];
  Object.assign(s.player, { r, mass: r * r });
  s.unlocked = Object.keys(KINDS).filter((kind) => canEat(r, KINDS[kind].minR)); // nothing new to announce
  return s;
}

function place(s, kind, x, y, r = KINDS[kind].minR, extra = {}) {
  const thing = {
    id: s.nextId++, kind, x, y, r, mass: r * r, vx: 0, vy: 0, heading: 0, mood: 'idle', age: 5,
    want: 0, whim: 1e9, spent: 0, sulk: 0, ...extra,
  };
  s.things.push(thing);
  return thing;
}

function run(s, seconds, input = () => ({})) {
  const events = [];
  for (let i = Math.round(seconds / TICK); i > 0; i--) {
    step(s, input(s));
    events.push(...s.events);
  }
  return events;
}

const distance = (s, t) => Math.hypot(t.x - s.player.x, t.y - s.player.y);
const globs = (s) => s.things.filter((t) => t.kind === 'glob');

// Heads for the best thing with a clear way to it, one tap at a time, and runs from hunters.
function decide(s) {
  const p = s.player;
  const hunters = [];
  const solids = [];
  const foods = [];
  for (const t of s.things) {
    if (t.kind === 'glob') continue;
    const dx = t.x - p.x;
    const dy = t.y - p.y;
    const d = Math.hypot(dx, dy);
    if (KINDS[t.kind].temper === 'hunter' && canEat(t.r, p.r)) {
      if (d - t.r < 8 * p.r) hunters.push({ t, dx, dy, d });
    } else if (canEat(p.r, t.r)) {
      if (t.r < 0.25 * p.r || (t.mood === 'flee' && t.kind !== 'cat' && d > 4 * p.r)) continue;
      const score = (d + 3 * p.r) / (t.r * t.r + 0.02 * p.mass);
      foods.push({ t, dx, dy, d, score: t.kind === 'cat' ? score / 100 : score });
    } else if (d - t.r - p.r < 8 * p.r) solids.push({ t, dx, dy, d });
  }
  const chased = hunters.some((h) => h.d - h.t.r < (h.t.mood === 'hunt' ? 6 : 3.5) * p.r);
  const blocked = (x, y, length) => solids.some((o) => {
    const along = Math.max(0, Math.min(length, o.dx * x + o.dy * y));
    return Math.hypot(o.dx - x * along, o.dy - y * along) < o.t.r + 0.8 * p.r;
  });
  foods.sort((a, b) => a.score - b.score);
  const best = foods.find((f) =>
    !blocked(f.dx / f.d, f.dy / f.d, f.d) &&
    !hunters.some((h) => Math.hypot(h.t.x - f.t.x, h.t.y - f.t.y) < h.t.r + 3 * p.r));
  let gx = best ? best.dx / best.d : 1;
  let gy = best ? best.dy / best.d : 0;
  const pace = chased ? 5.5 : 2;
  const risky = hunters.some((h) => (h.dx * gx + h.dy * gy) / h.d > 0.5 && h.d - h.t.r < 5 * p.r);
  if (chased || !best || risky) {
    let top = -Infinity;
    const [wx, wy] = [gx, gy];
    for (let i = 0; i < 24; i++) {
      const x = Math.cos((i * Math.PI) / 12);
      const y = Math.sin((i * Math.PI) / 12);
      let score = (x * wx + y * wy) * (chased ? 0.3 : 2);
      for (const h of hunters) {
        const gap = (Math.hypot(h.dx - x * pace * p.r, h.dy - y * pace * p.r) - h.t.r) / p.r;
        score -= Math.max(0, 7 - gap) ** 2 / 4;
      }
      if (blocked(x, y, 5 * p.r)) score -= 4;
      if (score > top) [top, gx, gy] = [score, x, y];
    }
  }
  const x = gx * pace * p.r - p.vx;
  const y = gy * pace * p.r - p.vy;
  return Math.hypot(x, y) > 0.7 * p.r ? { x, y } : null;
}

// Decides every eighth of a second and holds that until the next.
function autopilot() {
  let tick = 0;
  let aim = null;
  return (s) => {
    if (tick++ % 15 === 0) aim = decide(s);
    return { aim };
  };
}

test('the same seed and inputs give the same run', () => {
  const play = (seed) => {
    const s = createGame(seed);
    run(s, 30, autopilot());
    return s;
  };
  assert.deepEqual(play(42), play(42));
  assert.notDeepEqual(play(42).things, play(43).things);
});

test('a new game starts small, aimed up, with what it can already eat unlocked', () => {
  const s = createGame(1);
  assert.deepEqual(s.player, { x: 0, y: 0, vx: 0, vy: 0, mass: 36, r: START_RADIUS, aimX: 0, aimY: -1 });
  assert.deepEqual(s.unlocked, ['spore', 'crumb', 'aphid', 'seed']);
  assert.deepEqual([s.dead, s.won, s.killer, s.biggest, s.eaten], [false, false, null, START_RADIUS, {}]);
});

test('a squirt costs a little of the mass and pushes along the aim', () => {
  const s = bare(10);
  step(s, { aim: { x: 3, y: 4 } });
  near(s.player.mass, 99.2);
  near(s.player.r, Math.sqrt(99.2));
  near(Math.hypot(s.player.vx, s.player.vy), 9 * Math.exp(-0.45 * TICK));
  near(s.player.aimX, 0.6);
  near(s.player.aimY, 0.8);
  assert.ok(s.player.vx > 0 && s.player.vy > 0);

  const [glob] = globs(s);
  near(glob.mass, 0.8);
  assert.ok(glob.x < 0 && glob.y < 0, 'behind');
  assert.ok(glob.vx < 0 && glob.vy < 0, 'flying away');
  assert.ok(distance(s, glob) > s.player.r + glob.r);
  assert.deepEqual(types(s.events), ['spit']);
});

test('squirts are spaced out, a tap is exactly one, and an empty aim is none', () => {
  const held = bare(20);
  assert.equal(run(held, 1, () => ({ aim: { x: 1, y: 0 } })).filter((e) => e.type === 'spit').length, 6);

  const tapped = bare(20);
  const taps = [];
  for (let i = 0; i < 6; i++) {
    step(tapped, { aim: i % 2 ? null : { x: 1, y: 0 } });
    taps.push(...types(tapped.events));
  }
  assert.deepEqual(taps, ['spit']);
  run(tapped, 0.2);
  step(tapped, { aim: { x: 1, y: 0 } });
  assert.deepEqual(types(tapped.events), ['spit']);

  run(tapped, 0.2);
  step(tapped, { aim: { x: 0, y: 0 } });
  assert.deepEqual(tapped.events, []);
});

test('a mould at its smallest creeps for free', () => {
  const s = bare(5);
  step(s, { aim: { x: 1, y: 0 } });
  assert.equal(s.player.mass, 25);
  assert.ok(s.player.vx > 0);
  assert.equal(globs(s).length, 0);
});

test('drag slows the mould and its speed is capped', () => {
  const s = bare(10);
  s.player.vx = 20;
  run(s, 2);
  near(s.player.vx, 20 * Math.exp(-0.9));
  s.player.vx = 500;
  step(s);
  near(s.player.vx, 60);
});

test('food is absorbed from EAT_RATIO up, once its centre is inside', () => {
  const big = 10 * EAT_RATIO;
  const s = bare(big);
  place(s, 'berry', big - 0.01, 0, 10);
  step(s);
  assert.deepEqual(s.events.filter((e) => e.type === 'eat'), [{ type: 'eat', kind: 'berry', x: big - 0.01, y: 0, r: 10 }]);
  near(s.player.mass, big * big + 100);
  assert.deepEqual(s.eaten, { berry: 1 });
  assert.equal(s.things.filter((t) => t.kind === 'berry' && distance(s, t) < 50).length, 0);

  const outside = bare(big);
  place(outside, 'berry', big + 0.01, 0, 10);
  step(outside);
  assert.deepEqual(outside.eaten, {});
  assert.equal(outside.player.x, 0, 'and it is not in the way');

  const short = bare(big - 0.001);
  place(short, 'berry', big - 0.01, 0, 10);
  step(short);
  assert.deepEqual(short.eaten, {});
});

test('a glob cannot be taken back for half a second, then it can', () => {
  const s = bare(10);
  place(s, 'glob', 0, 0, 1, { age: 0 });
  run(s, 0.49);
  assert.equal(globs(s).length, 1);
  const events = run(s, 0.03);
  assert.equal(globs(s).length, 0);
  near(s.player.mass, 101);
  assert.deepEqual(types(events), ['eat']);
  assert.equal(events[0].kind, 'glob');
  assert.deepEqual(s.eaten, {});
});

test('a glob soaks away after twenty seconds', () => {
  const s = bare(10);
  place(s, 'glob', 100, 0, 1, { age: 0 });
  run(s, 19.9);
  assert.equal(globs(s).length, 1);
  run(s, 0.2);
  assert.equal(globs(s).length, 0);
});

test('creatures swallow globs and grow, up to a limit', () => {
  const s = bare(10);
  const aphid = place(s, 'aphid', 200, 0, 5);
  place(s, 'glob', 200, 0, 2, { age: 0 });
  step(s);
  near(aphid.mass, 29);
  near(aphid.r, Math.sqrt(29));
  assert.deepEqual(types(s.events), ['gulp']);
  assert.equal(s.events[0].kind, 'aphid');
  assert.equal(globs(s).length, 0);

  place(s, 'glob', aphid.x, aphid.y, 40, { age: 0 });
  step(s);
  near(aphid.r, 1.5 * KINDS.aphid.maxR);
});

for (const [name, kind, mine, theirs] of [
  ['food too big to absorb', 'mushroom', 10, 30],
  ['food only a little smaller', 'berry', 11, 10],
  ['a snail too big to absorb', 'snail', 10, 30],
  ['a timid creature too big to absorb', 'ladybird', 8, 12],
  ['a hunter too small to eat the player', 'ant', 8, 8.5],
]) {
  test(`${name} is solid`, () => {
    const s = bare(mine);
    const t = place(s, kind, mine + theirs - 1, 0, theirs);
    s.player.vx = 4 * mine;
    step(s);
    near(distance(s, t), s.player.r + t.r, 0.01);
    assert.ok(s.player.vx <= 0, 'no longer moving into it');
    assert.equal(s.dead, false);
    assert.ok(types(s.events).includes('bump'));
    assert.equal(s.things.includes(t), true);
  });
}

test('knocks are reported at most four times a second', () => {
  const s = bare(10);
  place(s, 'mushroom', 39, 0, 30);
  const events = run(s, 1, () => {
    s.player.vx = 40;
    return {};
  });
  const bumps = events.filter((e) => e.type === 'bump').length;
  assert.ok(bumps >= 3 && bumps <= 4, `${bumps}`);
});

test('a bigger hunter eats the player once the middle is inside it, and the run stops', () => {
  const s = bare(8);
  place(s, 'beetle', 20.1, 0, 20, { age: 0 });
  step(s);
  assert.equal(s.dead, false, 'overlapping is not yet eating');
  s.things[0].x = 19;
  step(s);
  assert.equal(s.dead, true);
  assert.equal(s.killer, 'beetle');
  assert.deepEqual(types(s.events), ['die']);
  const after = structuredClone({ ...s, events: [] });
  step(s, { aim: { x: 1, y: 0 } });
  assert.deepEqual(s, after);
});

test('a hunter pauses on noticing, gives chase, then tires of it', () => {
  const s = bare(8);
  const ant = place(s, 'ant', 40, 0, 10, { age: 0, heading: Math.PI });
  run(s, 0.9);
  assert.equal(ant.mood, 'idle', 'too new to notice');
  run(s, 0.2);
  assert.equal(ant.mood, 'hunt');
  const x = ant.x;
  run(s, 0.3);
  assert.equal(ant.x, x, 'winding up');
  run(s, 0.6);
  assert.ok(ant.x < x, 'coming');

  // Stay just ahead of it until it gives up.
  run(s, 6, () => {
    s.player.x = ant.x - 40;
    return {};
  });
  assert.equal(ant.mood, 'idle');
  run(s, 3, () => {
    s.player.x = ant.x - 40;
    return {};
  });
  assert.equal(ant.mood, 'idle', 'and sulks');
});

test('a hunter left far behind gives up', () => {
  const s = bare(8);
  const ant = place(s, 'ant', 40, 0, 10);
  step(s);
  assert.equal(ant.mood, 'hunt');
  s.player.x = -200;
  step(s);
  assert.equal(ant.mood, 'idle');
});

test('a timid creature flees what could absorb it, then tires', () => {
  const s = bare(10);
  const aphid = place(s, 'aphid', 40, 0, 5);
  const speed = () => Math.hypot(aphid.vx, aphid.vy);
  // Follow it so that it keeps fleeing.
  const follow = () => {
    s.player.x = aphid.x - 40;
    s.player.y = aphid.y;
    return {};
  };
  run(s, 1, follow);
  assert.equal(aphid.mood, 'flee');
  assert.ok(aphid.x > 40);
  near(speed(), KINDS.aphid.speed * 5);
  run(s, 2.5, follow);
  assert.equal(aphid.mood, 'flee');
  assert.ok(speed() < KINDS.aphid.speed * 5 * 0.5);
  s.player.x = aphid.x - 500;
  step(s);
  assert.equal(aphid.mood, 'idle');
});

test('each new size of meal is unlocked once, smallest first', () => {
  const s = createGame(1);
  s.things = [];
  const seen = [];
  for (let r = START_RADIUS; r < 320; r *= 1.05) {
    Object.assign(s.player, { r, mass: r * r });
    step(s);
    s.things = [];
    seen.push(...s.events.filter((e) => e.type === 'unlock').map((e) => e.kind));
    Object.assign(s.player, { r: r * 0.9, mass: (r * 0.9) ** 2 });
    step(s);
    assert.deepEqual(s.events, []);
  }
  const all = Object.keys(KINDS).filter((k) => k !== 'glob');
  assert.deepEqual(seen, all.slice(4));
  assert.deepEqual(s.unlocked, all);
  assert.ok(s.biggest >= 300);
});

test('absorbing a cat wins and the run stops', () => {
  const s = bare(320);
  place(s, 'cat', 100, 0, 260);
  step(s);
  assert.equal(s.won, true);
  assert.ok(types(s.events).includes('win'));
  assert.equal(s.eaten.cat, 1);
  const { time } = s;
  step(s);
  assert.deepEqual([s.time, s.events], [time, []]);
});

test('the garden starts full, with room around the player and no hunter close', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = createGame(seed);
    const R = SIGHT * START_RADIUS;
    assert.ok(s.things.length >= 220 && s.things.length <= 260);
    for (const t of s.things) {
      assert.ok(distance(s, t) <= 2.4 * R);
      assert.ok(distance(s, t) >= 4 * START_RADIUS + t.r - 1e-9);
      if (KINDS[t.kind].temper === 'hunter' && canEat(t.r, START_RADIUS)) assert.ok(distance(s, t) >= 0.9 * R);
      assert.ok(t.r >= KINDS[t.kind].minR && t.r <= KINDS[t.kind].maxR, `${t.kind} ${t.r}`);
    }
  }
});

test('the garden stays stocked as the player travels, and only off screen', () => {
  const s = createGame(3);
  let spawned = 0;
  for (let i = 0; i < 120 * 90; i++) {
    const next = s.nextId;
    step(s, { aim: i % 60 ? null : { x: Math.cos(i / 3000), y: Math.sin(i / 3000) } });
    s.dead = false; // this is about the garden, not about surviving it
    const R = SIGHT * s.player.r;
    for (const t of s.things) {
      if (t.id >= next && t.kind !== 'glob') {
        spawned++;
        assert.ok(distance(s, t) >= 1.5 * R - 1e-6, `${t.kind} appeared ${distance(s, t) / R} R away`);
      }
    }
    if (i % 600 === 599) {
      const around = s.things.filter((t) => t.kind !== 'glob' && distance(s, t) <= 2.4 * R).length;
      assert.ok(around >= 210 && around <= 280, `${around} things around at ${s.time}`);
    }
  }
  assert.ok(spawned > 100);
});

test('far things and specks are forgotten', () => {
  const s = bare(100);
  const R = SIGHT * 100;
  const far = place(s, 'apple', 3.3 * R, 0);
  const kept = place(s, 'apple', 3.1 * R, 0);
  const speck = place(s, 'berry', 500, 0, 10 - 0.1);
  const small = place(s, 'berry', 600, 0, 10 + 0.1);
  step(s);
  assert.deepEqual([far, kept, speck, small].map((t) => s.things.includes(t)), [false, true, false, true]);
});

test('what appears suits the size of the player', () => {
  for (const [r, hunters] of [[6, 0.03], [40, 0.09], [150, 0.13], [300, 0]]) {
    let total = 0;
    let edible = 0;
    let worth = 0;
    let dangerous = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const s = createGame(seed);
      s.things = [];
      Object.assign(s.player, { r, mass: r * r });
      run(s, 1);
      for (const t of s.things) {
        total++;
        assert.ok(t.r <= Math.max(3.2 * r, KINDS[t.kind].maxR));
        if (canEat(r, t.r)) {
          edible++;
          if (t.r >= 0.3 * r) worth++;
        } else if (KINDS[t.kind].temper === 'hunter' && canEat(t.r, r)) dangerous++;
      }
    }
    const share = (n) => n / total;
    assert.ok(share(edible) > 0.6 && share(edible) < 0.85, `r ${r}: edible ${share(edible)}`);
    assert.ok(Math.abs(share(dangerous) - hunters) < 0.04, `r ${r}: hunters ${share(dangerous)}`);
    assert.ok(share(total - edible - dangerous) > 0.1 && share(total - edible - dangerous) < 0.32, `r ${r}`);
    assert.ok(worth / edible > 0.6, `r ${r}: worth eating ${worth / edible}`);
  }
});

test('once a cat can be absorbed, there are cats about', () => {
  const s = bare(320);
  run(s, 0.1);
  assert.ok(s.things.filter((t) => t.kind === 'cat' && canEat(320, t.r)).length >= 4);
});

test('an autopilot grows a great deal', () => {
  const sizes = [1, 2, 3, 9, 10].map((seed) => {
    const s = createGame(seed);
    const pilot = autopilot();
    while (s.time < 240 && !s.dead && !s.won) step(s, pilot(s));
    assert.ok(s.player.r > START_RADIUS * 0.95, `seed ${seed} shrank to ${s.player.r}`);
    return Math.round(s.biggest);
  });
  assert.ok(sizes.filter((r) => r >= 60).length >= 3, `${sizes}`);
});

test('a second of a full garden simulates quickly', () => {
  const s = createGame(5);
  run(s, 1); // let the engine warm up
  const start = performance.now();
  run(s, 1, () => ({ aim: { x: 1, y: 0 } }));
  const ms = performance.now() - start;
  assert.ok(ms < 50, `${ms} ms`);
});
