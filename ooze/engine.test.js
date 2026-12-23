import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, step, canEat, score, starsFor, KINDS, TICK, SIGHT, EAT_RATIO } from './engine.js';
import { createPilot } from './pilot.js';
import { LEVELS, WORLDS } from './worlds/index.js';

const near = (a, b, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
const types = (events) => events.map((e) => e.type);

const START = 6;
const CAT = 'garden-cat'; // the level with the whole garden in it

// A level of garden things for trying out the rules.
const trial = (extra = {}) => ({
  id: 'trial', name: 'Trial', brief: '', start: START, time: 60,
  roster: ['spore', 'crumb', 'aphid', 'seed', 'ant', 'berry', 'ladybird', 'thistle'],
  goal: { type: 'size', r: 12, gold: 20, top: 30 },
  ...extra,
});

// A mould of radius `r` at the origin in a bare garden. The garden grows back, but out of sight.
function bare(r = 10, level = CAT) {
  const s = createGame(level, 1);
  s.things = [];
  Object.assign(s.player, { r, mass: r * r });
  s.unlocked = s.meals.filter((kind) => canEat(r, KINDS[kind].minR)); // nothing new to announce
  s.settledR = s.flowR = r;
  s.nextPick = null; // and no mutations
  s.treatWait = Infinity;
  s.patchWait = Infinity;
  return s;
}

function place(s, kind, x, y, r = KINDS[kind].minR, extra = {}) {
  const thing = {
    id: s.nextId++, kind, x, y, r, mass: r * r, vx: 0, vy: 0, heading: 0, mood: 'idle', age: 5,
    want: 0, whim: 1e9, spent: 0, sulk: 0, gap: 99, stun: 0, slow: 0, boss: false, gold: null, mine: false,
    from: null, lure: 0, name: null, appetite: 0, goX: 0, goY: 0, plan: 0, drip: 0, detour: 0, ...extra,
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

test('the same seed and inputs give the same run', () => {
  const play = (seed) => {
    const s = createGame(CAT, seed);
    run(s, 30, createPilot());
    return s;
  };
  assert.deepEqual(play(42), play(42));
  assert.notDeepEqual(play(42).things, play(43).things);
});

test('a new game starts small, aimed up, with what it can already eat unlocked', () => {
  const s = createGame(CAT, 1);
  assert.deepEqual(s.player, { x: 0, y: 0, vx: 0, vy: 0, mass: 36, r: START, aimX: 0, aimY: -1 });
  assert.deepEqual(s.unlocked, ['spore', 'crumb', 'aphid', 'seed']);
  assert.deepEqual([s.result, s.reason, s.culprit, s.stars, s.biggest, s.eaten], [null, null, null, 0, START, {}]);
  assert.deepEqual([s.level, s.timeLeft], [CAT, s.limit]);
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
  assert.deepEqual(s.events.filter((e) => e.type === 'eat'), [{
    type: 'eat', kind: 'berry', x: big - 0.01, y: 0, r: 10, id: 236, streak: 1, points: 90, gold: null, boss: false, name: null,
  }]);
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
    assert.equal(s.result, null);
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
  assert.equal(s.result, null, 'overlapping is not yet eating');
  s.things[0].x = 19;
  step(s);
  assert.deepEqual([s.result, s.reason, s.culprit, s.stars], ['failed', 'eaten', 'beetle', 0]);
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
  const s = bare(START);
  const seen = [];
  for (let r = START; r < 320; r *= 1.05) {
    Object.assign(s.player, { r, mass: r * r });
    step(s);
    s.things = [];
    seen.push(...s.events.filter((e) => e.type === 'unlock').map((e) => e.kind));
    Object.assign(s.player, { r: r * 0.9, mass: (r * 0.9) ** 2 });
    step(s);
    assert.deepEqual(s.events, []);
  }
  assert.deepEqual(seen, s.meals.slice(4));
  assert.deepEqual(s.unlocked, s.meals);
  assert.ok(s.biggest >= 300);
});

test('absorbing the apex wins at once with three stars, and the run stops', () => {
  const s = bare(320);
  place(s, 'cat', 100, 0, 260);
  step(s);
  assert.deepEqual([s.result, s.reason, s.stars], ['won', 'apex', 3]);
  assert.ok(types(s.events).includes('win'));
  assert.equal(s.eaten.cat, 1);
  const { time } = s;
  step(s);
  assert.deepEqual([s.time, s.events], [time, []]);
});

test('the garden starts full, with room around the player and no hunter close', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = createGame(CAT, seed);
    const R = SIGHT * START;
    assert.ok(s.things.length >= 220 && s.things.length <= 260);
    for (const t of s.things) {
      assert.ok(distance(s, t) <= 2.4 * R);
      assert.ok(distance(s, t) >= 4 * START + t.r - 1e-9);
      if (KINDS[t.kind].temper === 'hunter' && canEat(t.r, START)) assert.ok(distance(s, t) >= 0.9 * R);
      assert.ok(t.r >= KINDS[t.kind].minR && t.r <= KINDS[t.kind].maxR, `${t.kind} ${t.r}`);
    }
  }
});

test('the garden stays stocked as the player travels, and only off screen', () => {
  const s = createGame({ ...trial(), roster: ['spore', 'crumb', 'aphid', 'seed', 'ant', 'berry', 'ladybird', 'beetle', 'mushroom'], time: 600 }, 3);
  let spawned = 0;
  for (let i = 0; i < 120 * 90; i++) {
    const next = s.nextId;
    const { patchWait } = s;
    step(s, { aim: i % 60 ? null : { x: Math.cos(i / 3000), y: Math.sin(i / 3000) } });
    s.result = null; // this is about the garden, not about surviving it
    const R = SIGHT * s.player.r;
    for (const t of s.things) {
      if (t.id >= next && t.kind !== 'glob') {
        spawned++;
        const patch = s.patchWait > patchWait; // laid around a point, so its near edge is closer
        assert.ok(distance(s, t) >= (patch ? 1 : 1.25) * R - 1e-6, `${t.kind} appeared ${distance(s, t) / R} R away`);
      }
    }
    if (i % 600 === 599) {
      const around = s.things.filter((t) => t.kind !== 'glob' && distance(s, t) <= 2.4 * R).length;
      assert.ok(around >= 210 && around <= 330, `${around} things around at ${s.time}`);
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
      const s = createGame({ ...LEVELS[CAT], mutations: false }, seed);
      s.things = [];
      Object.assign(s.player, { r, mass: r * r });
      Object.assign(s, { settledR: r, flowR: r, flow: s.tempo }); // growing at just the pace it likes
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
    assert.ok(Math.abs(share(dangerous) - hunters) < 0.05, `r ${r}: hunters ${share(dangerous)}`);
    assert.ok(share(total - edible - dangerous) > 0.1 && share(total - edible - dangerous) < 0.32, `r ${r}`);
    assert.ok(worth / edible > 0.6, `r ${r}: worth eating ${worth / edible}`);
  }
});

test('once the apex can be absorbed, there are a few about', () => {
  const s = bare(320);
  run(s, 0.1);
  assert.ok(s.things.filter((t) => t.kind === 'cat' && canEat(320, t.r)).length >= 4);
});

test('a second of a full garden simulates quickly', () => {
  const s = createGame(CAT, 5);
  run(s, 1); // let the engine warm up
  const start = performance.now();
  run(s, 1, () => ({ aim: { x: 1, y: 0 } }));
  const ms = performance.now() - start;
  assert.ok(ms < 50, `${ms} ms`);
});

// The mould sits still in an empty garden while the clock runs.
const wait = (s, seconds) => {
  const events = [];
  for (let i = Math.round(seconds / TICK); i > 0; i--) {
    s.things = [];
    step(s);
    events.push(...s.events);
  }
  return events;
};

test('a size level runs to the end of its clock, and passes if big enough then', () => {
  for (const [r, result, stars] of [[11, 'failed', 0], [12, 'won', 1], [20, 'won', 2], [30, 'won', 3]]) {
    const s = bare(r, trial());
    wait(s, 59);
    assert.equal(s.result, null, 'however big');
    near(s.timeLeft, 1);
    const events = wait(s, 1);
    assert.deepEqual([s.result, s.reason, s.stars, s.timeLeft], [result, 'time', stars, 0]);
    assert.equal(types(events).at(-1), result === 'won' ? 'win' : 'fail');
    near(s.time, 60);
    near(score(s), r);
  }
});

test('a collecting level counts one kind until the clock ends', () => {
  const level = trial({ goal: { type: 'collect', kind: 'berry', stars: [1, 2, 3] } });
  for (const [meals, result] of [[0, 'failed'], [1, 'won'], [3, 'won'], [4, 'won']]) {
    const s = bare(30, level);
    for (let i = 0; i < meals; i++) place(s, 'berry', 0, 0, 10);
    step(s);
    assert.equal(s.result, null);
    wait(s, 60);
    assert.deepEqual([s.result, s.reason, s.stars, score(s)], [result, 'time', Math.min(3, meals), meals]);
  }
});

test('a race ends the moment the size is reached, with stars for speed', () => {
  const level = trial({ goal: { type: 'race', r: 20, stars: [30, 20, 10] } });
  for (const [seconds, stars] of [[5, 3], [15, 2], [25, 1], [45, 0]]) {
    const s = bare(10, level);
    wait(s, seconds);
    Object.assign(s.player, { r: 20, mass: 400 });
    wait(s, TICK);
    assert.deepEqual([s.result, s.reason, s.stars], ['won', 'goal', stars]);
    near(score(s), seconds + TICK);
  }
  const slow = bare(10, level);
  wait(slow, 60);
  assert.deepEqual([slow.result, slow.reason, slow.stars], ['failed', 'time', 0]);
});

test('something forbidden is spat out three times, and then fails the level, by list or by rule', () => {
  for (const forbidden of [['aphid'], (kind) => kind.type === 'creature']) {
    const s = bare(10, trial({ forbidden }));
    assert.ok(s.forbidden.includes('aphid'));
    assert.ok(!s.meals.includes('aphid'), 'never announced as food');
    place(s, 'seed', 0, 0, 5);
    step(s);
    assert.equal(s.result, null);
    for (let slips = 3; slips; slips--) {
      s.things = [];
      const { mass } = s.player;
      place(s, 'aphid', s.player.x, s.player.y, 5);
      step(s);
      assert.deepEqual([s.result, s.slips, types(s.events).includes('spat')], [null, slips - 1, true]);
      assert.ok(s.player.mass < mass, 'at a price');
      assert.equal(s.eaten.aphid, undefined);
      place(s, 'aphid', s.player.x, s.player.y, 5);
      step(s);
      assert.equal(s.slips, slips - 1, 'and never two at once');
      s.mercy = 0;
    }
    s.things = [];
    place(s, 'aphid', s.player.x, s.player.y, 5);
    step(s);
    assert.deepEqual([s.result, s.reason, s.culprit, s.stars], ['failed', 'forbidden', 'aphid', 0]);
    assert.ok(types(s.events).includes('fail'));
  }
});

test('a hazard costs a share of the mass in globs, not too often, and stays put', () => {
  const s = bare(20, trial());
  const thistle = place(s, 'thistle', 34, 0, 15);
  s.player.vx = 40;
  step(s);
  assert.deepEqual(s.events.find((e) => e.type === 'hurt').kind, 'thistle');
  near(s.player.mass, 340);
  near(globs(s).reduce((sum, g) => sum + g.mass, 0), 60);
  assert.ok(s.player.vx < 0, 'thrown back');
  near(distance(s, thistle), s.player.r + thistle.r, 1e-6);
  assert.deepEqual([thistle.x, thistle.y], [34, 0]);

  const lean = () => {
    s.player.x = thistle.x - s.player.r - thistle.r + 0.1;
    s.player.y = 0;
    return {};
  };
  assert.equal(run(s, 0.9, lean).filter((e) => e.type === 'hurt').length, 0);
  assert.equal(run(s, 0.3, lean).filter((e) => e.type === 'hurt').length, 1);
});

test('a hazard is never absorbed, and never costs a mould its starting size', () => {
  const big = bare(100, trial());
  place(big, 'thistle', 0, 0, 30);
  step(big);
  assert.deepEqual(big.eaten, {});
  assert.ok(big.player.r < 100);

  const small = bare(START, trial());
  place(small, 'thistle', 12, 0, 12);
  step(small);
  assert.equal(small.player.r, START);
  assert.deepEqual(types(small.events).filter((t) => t === 'hurt'), ['hurt']);
  assert.equal(globs(small).length, 0);
});

test('outgrowing the roster leaves the garden full of its largest things', () => {
  const s = bare(5000, trial());
  run(s, 3);
  const around = s.things.filter((t) => t.kind !== 'glob');
  assert.ok(around.length <= 260);
  const fresh = createGame(trial({ start: 5000, goal: { type: 'size', r: 6000 } }), 1);
  assert.equal(fresh.things.length, 235);
  assert.ok(fresh.things.every((t) => KINDS[t.kind].type !== 'hazard' && t.r >= KINDS[t.kind].minR && t.r <= KINDS[t.kind].maxR));
});

test('a collecting level keeps its targets about from the start', () => {
  const level = trial({ start: 14, goal: { type: 'collect', kind: 'ladybird', stars: [1, 2, 3], stock: 12 } });
  const s = createGame(level, 1);
  assert.ok(s.things.filter((t) => t.kind === 'ladybird' && canEat(14, t.r)).length >= 12);
});

test('stars are counted from where a run stands', () => {
  const s = bare(25, trial());
  assert.equal(starsFor(s), 2);
});

test('the engine names no kind of thing', () => {
  const source = readFileSync(new URL('./engine.js', import.meta.url), 'utf8');
  for (const world of WORLDS) {
    for (const kind of Object.keys(world.kinds)) assert.ok(!new RegExp(`['.]${kind}\\b`).test(source), kind);
  }
});
