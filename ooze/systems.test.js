// The rules laid over the plain eating and growing: lunges, streaks, treats, mutations, rivals,
// bosses, the newer goals, the Long Ooze and the daily.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canLunge, canMutate, createGame, dropsOf, heatOf, isDanger, isEdible, isForbidden, rivalsOf, score, squirtsLeft, starsFor, step,
  KINDS, LUNGE_EVERY, LUNGE_SHARE, SIGHT, TICK,
} from './engine.js';
import { ALL_MUTATIONS, MUTATIONS, poolFor } from './mutations.js';
import { createPilot, play } from './pilot.js';
import { TIERS, daily, longOoze } from './runs.js';
import { JOURNEY, WORLDS } from './worlds/index.js';

const near = (a, b, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
const RIGHT = { x: 1, y: 0 };

const trial = (extra = {}) => ({
  id: 'trial', name: 'Trial', brief: '', start: 6, time: 60,
  roster: ['spore', 'crumb', 'aphid', 'seed', 'ant', 'berry', 'ladybird', 'beetle', 'mushroom', 'thistle'],
  goal: { type: 'size', r: 12, gold: 20, top: 30 },
  ...extra,
});

// A mould of radius `r` with nothing round it but what a test puts there.
function bare(r = 10, level = trial(), mutations = {}) {
  const s = createGame(level, 1);
  s.things = [];
  Object.assign(s.player, { r, mass: r * r });
  Object.assign(s, { settledR: r, flowR: r, nextPick: null, treatWait: 1e9, patchWait: 1e9, mutations, population: 0 });
  s.unlocked = [...s.meals];
  return s;
}

const blank = createGame(trial(), 1).things[0];
function place(s, kind, x, y, r = KINDS[kind].minR, extra = {}) {
  const thing = { ...blank, id: s.nextId++, kind, x, y, r, mass: r * r, vx: 0, vy: 0, heading: 0, mood: 'idle', age: 5, want: 0, whim: 1e9, ...extra };
  s.things.push(thing);
  return thing;
}

function run(s, seconds, input = () => ({})) {
  const events = [];
  for (let i = Math.round(seconds / TICK); i > 0 && !s.result; i--) {
    step(s, input(s));
    events.push(...s.events.map((e) => ({ ...e })));
  }
  return events;
}
const of = (events, type) => events.filter((e) => e.type === type);

// ---------------------------------------------------------------- the lunge

test('a lunge costs a lump of slime, goes several times the mould’s length, and has to recover', () => {
  const s = bare(10);
  const events = run(s, 0.4, () => ({ lunge: s.time ? null : RIGHT }));
  assert.equal(of(events, 'lunge').length, 1);
  near(s.player.mass, 100 * (1 - LUNGE_SHARE));
  near(s.things.find((t) => t.mine).mass, 100 * LUNGE_SHARE);
  assert.ok(s.player.x > 40 && s.player.x < 60, `${s.player.x}`);
  assert.ok(!canLunge(s));
  assert.equal(of(run(s, 0.1, () => ({ lunge: true })), 'lunge').length, 0);
  run(s, LUNGE_EVERY);
  assert.ok(canLunge(s));
});

test('a mould worn small enough has nothing to lunge with', () => {
  const s = bare(4);
  assert.ok(!canLunge(s));
  step(s, { lunge: RIGHT });
  assert.equal(s.player.mass, 16);
});

test('a lunge snatches what plain drifting would only brush', () => {
  for (const [input, eaten] of [[{ lunge: RIGHT }, 1], [{}, 0]]) {
    const s = bare(10);
    place(s, 'berry', 11.5 + 1, 0, 6, { stun: 9 });
    step(s, input);
    assert.equal(s.eaten.berry ?? 0, eaten);
  }
});

test('lunging into something big sets it reeling, and a reeling hunter does not bite', () => {
  const s = bare(10);
  const ant = place(s, 'ant', 20, 0, 9.5);
  run(s, 0.1, () => ({ lunge: s.time ? null : RIGHT }));
  assert.ok(ant.stun > 0.9);
  const beetle = place(s, 'beetle', 0, 0, 20, { stun: 1 });
  assert.ok(!isDanger(s, beetle));
  beetle.stun = 0;
  assert.ok(isDanger(s, beetle));
});

// ---------------------------------------------------------------- streaks, frenzies and treats

const feast = (s, n) => {
  const events = [];
  for (let i = 0; i < n; i++) {
    place(s, 'spore', s.player.x, s.player.y, 2);
    step(s);
    events.push(...s.events.map((e) => ({ ...e })));
  }
  return events;
};

test('meals in a row make a streak, worth more points each, and it lapses', () => {
  const s = bare(10);
  const meals = of(feast(s, 5), 'eat');
  assert.deepEqual(meals.map((e) => e.streak), [1, 2, 3, 4, 5]);
  assert.ok(meals[4].points > meals[0].points);
  assert.ok(heatOf(s) > 0.5 && heatOf(s) < 1);
  assert.deepEqual(of(run(s, 3), 'streak'), [{ type: 'streak', n: 5 }]);
  assert.deepEqual([s.streak, s.heat, s.longest], [0, 0, 5]);
});

test('a long enough streak is a frenzy: faster, free to move, drawing food in; then it is spent', () => {
  const s = bare(10);
  const events = feast(s, 9);
  assert.equal(of(events, 'frenzy').length, 1);
  assert.equal(s.frenzies, 1);
  const crumb = place(s, 'crumb', 25, 0, 3);
  const { mass } = s.player;
  step(s, { aim: RIGHT });
  assert.equal(s.player.mass, mass, 'squirts are free');
  assert.ok(crumb.x < 25, 'drawn in');
  assert.equal(of(run(s, 5), 'calm').length, 1);
  assert.equal(s.streak, 0);
});

test('a mould that has just shot up is stuffed, and gets little from more until it settles', () => {
  const s = bare(10);
  s.settledR = 5;
  place(s, 'berry', 0, 0, 5);
  step(s);
  near(s.player.mass, 100 + 25 * 0.2);
});

test('golden treats do what they say', () => {
  const taste = (gold, setUp = () => {}) => {
    const s = bare(10);
    setUp(s);
    place(s, 'seed', 0, 0, 5, { gold });
    step(s);
    assert.equal(of(s.events, 'treat')[0].effect, gold);
    return s;
  };
  near(taste('spurt').player.mass, 125 * 1.25);
  assert.ok(taste('frenzy').frenzy > 0);
  near(taste('clock').limit, 72);
  assert.equal(taste('mutation', (s) => { s.nextPick = 1e9; }).offer.length, 3);
  const hushed = taste('hush', (s) => place(s, 'beetle', 60, 0, 20));
  assert.ok(hushed.things.find((t) => t.kind === 'beetle').stun > 5);
});

test('a mould that is getting nowhere comes upon a patch of food, ahead and out of sight', () => {
  const s = bare(10);
  Object.assign(s, { patchWait: 0, flow: 0 });
  s.player.vx = 20;
  step(s);
  assert.ok(s.things.length >= 9);
  for (const t of s.things) assert.ok(isEdible(s, t) && t.x > SIGHT * 5 && Math.hypot(t.x, t.y) > SIGHT * 10);
  const { length } = s.things;
  step(s);
  assert.equal(s.things.length, length, 'not another at once');
  const t = bare(10);
  Object.assign(t, { patchWait: 0, flow: t.tempo });
  step(t);
  assert.equal(t.things.length, 0, 'none for one that is doing well');
});

test('golden treats turn up off screen, on things that can be absorbed', () => {
  let seen = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const s = createGame(trial({ mutations: false }), seed);
    run(s, 20, () => {
      for (const t of s.things) {
        if (!t.gold || t.age) continue;
        seen++;
        assert.ok(isEdible(s, t));
        assert.ok(Math.hypot(t.x - s.player.x, t.y - s.player.y) > SIGHT * s.player.r);
      }
      return {};
    });
  }
  assert.ok(seen >= 5, `${seen}`);
});

// ---------------------------------------------------------------- mutations

test('growing brings an offer of three, and the game goes on until one is taken, however late', () => {
  const s = createGame(trial(), 3);
  Object.assign(s.player, { r: 8, mass: 64 });
  step(s);
  assert.equal(s.offer.length, 3);
  assert.equal(new Set(s.offer).size, 3);
  s.things = [];
  Object.assign(s, { population: 0, nextPick: null, treatWait: 1e9, patchWait: 1e9 });
  const { time, offer } = s;
  assert.equal(of(run(s, 40, () => ({ aim: RIGHT })), 'mutate').length, 0, 'and none is taken for the player');
  assert.ok(s.time > time + 39.9 && s.player.x > 100);
  assert.deepEqual(s.offer, offer, 'and it does not lapse');
  step(s, { pick: 7 });
  assert.ok(s.offer, 'there is no eighth');
  const id = s.offer[1];
  const { x } = s.player;
  step(s, { aim: RIGHT, pick: 1 });
  assert.deepEqual([s.offer, s.mutations], [null, { [id]: 1 }]);
  assert.ok(s.player.x > x, 'without missing a step');
});

test('taking a mutation gives nothing around the player a rest', () => {
  const s = bare(8, trial());
  s.owed = 1;
  step(s);
  const beetle = place(s, 'beetle', -200, 0, 20);
  step(s, { pick: 0 });
  assert.equal(beetle.stun, 0);
});

test('picks earned while an offer stands wait their turn, and never outnumber what is left to take', () => {
  const s = bare(10, trial());
  s.owed = 1;
  step(s);
  const first = s.offer;
  Object.assign(s, { nextPick: 5, lastPick: 5, pickEvery: 1.5 }); // 5, 7.5: two more are due
  step(s);
  place(s, 'seed', 0, 0, 5, { gold: 'mutation' });
  step(s);
  assert.deepEqual([s.owed, s.offer], [3, first]);
  step(s, { pick: 0 });
  assert.equal(of(s.events, 'mutate').length, 1);
  assert.equal(of(s.events, 'offer').length, 1, 'the next at once');
  assert.equal(s.owed, 2);
  assert.notEqual(s.offer, first);
  for (let i = 0; i < 9; i++) step(s, { pick: 0 });
  assert.deepEqual([s.owed, s.offer, Object.values(s.mutations).reduce((a, b) => a + b)], [0, null, 4]);

  const last = createGame(trial(), 1, { pool: ['homing', 'nose'] }); // three ranks between them
  last.owed = 1;
  step(last);
  assert.ok(canMutate(last));
  last.owed = 2;
  assert.ok(!canMutate(last));
  place(last, 'spore', 0, 0, 2, { gold: 'mutation' });
  step(last);
  assert.equal(last.owed, 2);
});

test('when a mutation is taken makes no difference to what comes next', () => {
  const offersOf = (wait) => {
    const s = createGame(trial({ time: 1e6 }), 21, { pool: ALL_MUTATIONS });
    Object.assign(s, { things: [], population: 0, nextPick: null, owed: 6, treatWait: 1e9, patchWait: 1e9 });
    const seen = [];
    while (s.offer || s.owed) {
      run(s, wait);
      seen.push(s.offer.join());
      step(s, { pick: 1 });
    }
    return seen;
  };
  assert.equal(offersOf(0.1).length, 6);
  assert.deepEqual(offersOf(0.1), offersOf(7));
});

test('a run with late picks replays exactly, and can be put away with an offer standing and more to come', () => {
  const late = () => {
    let since = 0;
    const pilot = createPilot();
    return (s) => {
      const input = pilot(s);
      since = s.offer ? since + 1 : 0;
      return { ...input, pick: since > 700 ? 2 : null };
    };
  };
  const [a, b] = [createGame(longOoze(0), 5), createGame(longOoze(0), 5)];
  const pilots = [late(), late()];
  let copy = b;
  let kept = 0;
  for (let i = 0; i < 60 / TICK && !a.result; i++) {
    if (i === 10 / TICK) a.owed = copy.owed = 3;
    step(a, pilots[0](a));
    step(copy, pilots[1](copy));
    if (i % 400 === 0) {
      if (copy.offer && copy.owed) kept++;
      copy = JSON.parse(JSON.stringify(copy));
    }
  }
  assert.ok(kept > 1);
  assert.ok(Object.keys(a.mutations).length > 1);
  assert.deepEqual(JSON.parse(JSON.stringify(copy)), JSON.parse(JSON.stringify(a)));
});

test('offers depend on the seed and not on how the run went, and never on more than there is', () => {
  const offers = (greed) => {
    const s = createGame(trial({ time: 1e6 }), 11, { pool: ALL_MUTATIONS });
    const seen = [];
    s.nextPick = null;
    for (let i = 0; i < 40; i++) {
      s.owed = 1;
      for (let wait = 0; wait <= greed; wait++) step(s, { aim: RIGHT });
      s.result = null;
      if (!s.offer) break;
      seen.push(s.offer.join());
      step(s, { pick: 0 });
      s.things = [];
    }
    return [seen, s];
  };
  const [first, s] = offers(1);
  assert.deepEqual(first, offers(9)[0]);
  const ranks = ALL_MUTATIONS.reduce((sum, id) => sum + MUTATIONS[id].ranks.length, 0);
  assert.equal(first.length, ranks);
  for (const id of ALL_MUTATIONS) assert.equal(s.mutations[id], MUTATIONS[id].ranks.length);
});

test('stars open mutations, a few at first and in the end all', () => {
  assert.ok(poolFor(0).length >= 5);
  assert.deepEqual(poolFor(200), ALL_MUTATIONS);
  const total = WORLDS.flatMap((w) => w.levels).length * 3;
  for (const id of ALL_MUTATIONS) assert.ok(MUTATIONS[id].stars <= total * 0.6, id);
});

test('each mutation does what it says', () => {
  // feelers
  let s = bare(10, trial(), { feelers: 1 });
  const crumb = place(s, 'crumb', 20, 0, 3);
  step(s);
  assert.ok(crumb.x < 20);
  // nozzle
  s = bare(10, trial(), { nozzle: 2 });
  step(s, { aim: RIGHT });
  assert.ok(s.player.mass > 99.5 && s.player.vx > 10);
  // hide: a bite
  s = bare(8, trial(), { hide: 1 });
  const beetle = place(s, 'beetle', 5, 0, 20);
  step(s);
  assert.deepEqual([s.result, s.events.at(-1).type], [null, 'shell']);
  assert.ok(beetle.stun > 0 && s.hideWait > 20);
  Object.assign(beetle, { x: s.player.x, y: s.player.y, stun: 0 });
  step(s);
  assert.equal(s.reason, 'eaten', 'only the one');
  // hide: a prick
  s = bare(20, trial(), { hide: 1 });
  place(s, 'thistle', 30, 0, 15);
  step(s);
  near(s.player.mass, 400);
  // spring
  s = bare(10, trial(), { spring: 1 });
  step(s, { lunge: RIGHT });
  near(s.player.mass, 100 * (1 - LUNGE_SHARE / 2));
  // ferment
  s = bare(10, trial(), { ferment: 1 });
  s.streak = 5;
  s.streakLeft = 1;
  place(s, 'seed', 0, 0, 5);
  step(s);
  assert.ok(s.player.mass > 125);
  // barbs
  s = bare(10, trial(), { barbs: 1 });
  const mushroom = place(s, 'mushroom', 40, 0, 28);
  const events = run(s, 0.2, () => ({ lunge: s.time ? null : RIGHT }));
  assert.equal(of(events, 'tear').length, 1);
  assert.ok(mushroom.r < 28);
  assert.ok(s.player.mass > 100, 'and gets more than the lunge cost');
  // sticky
  s = bare(10, trial(), { sticky: 1 });
  const ant = place(s, 'ant', 100, 0, 9);
  place(s, 'glob', 100, 0, 1, { mine: true });
  step(s);
  assert.ok(ant.slow > 2);
  // hot blood
  s = bare(10, trial(), { hotblood: 2 });
  assert.equal(of(feast(s, 5), 'frenzy').length, 1);
  // scent
  for (const [mutations, mood] of [[{}, 'flee'], [{ scent: 2 }, 'idle']]) {
    s = bare(10, trial(), mutations);
    const aphid = place(s, 'aphid', 45, 0, 5);
    step(s);
    assert.equal(aphid.mood, mood);
  }
  // slipstream
  s = bare(10, trial(), { slipstream: 1 });
  place(s, 'seed', 0, 0, 5);
  step(s);
  assert.equal(s.player.vx, 0, 'not unless it is going somewhere');
  s.cooldown = 1;
  place(s, 'seed', 0, 0, 5);
  step(s, { aim: RIGHT });
  assert.ok(s.player.vx > 5);
  // maw
  s = bare(10, trial(), { maw: 2 });
  assert.ok(isEdible(s, { kind: 'berry', r: 11 }));
  // decoy
  s = bare(8, trial(), { decoy: 1 });
  const hunter = place(s, 'beetle', -60, 0, 20, { mood: 'hunt' });
  const other = place(s, 'beetle', -60, 90, 20, { sulk: 9 });
  step(s, { lunge: RIGHT });
  run(s, 0.2);
  assert.equal(hunter.mood, 'lured');
  run(s, 3);
  assert.ok(hunter.stun > 0, 'and falls asleep');
  assert.notEqual(other.mood, 'lured', 'one that was not hunting is left out of it');
  assert.ok(!isEdible(s, { ...hunter, r: 12 }));
  assert.ok(isEdible(s, { ...hunter, r: 10 }), 'soft enough to absorb');
  assert.ok(!isEdible(s, { ...hunter, r: 10, stun: 0 }), 'until it wakes');
  // drops
  s = bare(10, trial(), { drops: 1 });
  const [drop] = dropsOf(s);
  place(s, 'spore', drop.x, drop.y, 2);
  run(s, 0.05);
  assert.equal(s.eaten.spore, 1);
  // bloom
  s = bare(10, trial(), { bloom: 1 });
  const aphid = place(s, 'aphid', 40, 0, 5);
  place(s, 'berry', 0, 0, 8.5);
  step(s);
  assert.ok(aphid.stun > 2);
  // homing
  s = bare(10, trial(), { homing: 1 });
  step(s, { aim: RIGHT });
  run(s, 4);
  near(s.player.mass, 100, 1e-6);
  // nose
  s = bare(10, trial(), { nose: 1 });
  for (let i = 0; i < 20; i++) {
    s.treatWait = 0;
    step(s);
    assert.ok(s.treatWait <= 15);
  }
});

// ---------------------------------------------------------------- rivals and bosses

const duel = (temper, extra = {}) => trial({ rivals: [{ temper, size: 1 }], goal: { type: 'rivals', stars: [50, 40, 30] }, ...extra });

test('a rival eats what it can, grows, and pays for its travels', () => {
  const s = bare(6, trial());
  const gob = place(s, 'rivalGreedy', 60, 0, 10, { name: 'Gob', appetite: 1 });
  place(s, 'seed', 90, 0, 6);
  run(s, 4);
  assert.ok(gob.mass > 120, `${gob.mass}`);
  const { mass } = gob;
  run(s, 4);
  assert.ok(gob.mass < mass);
});

test('a rival flees what could absorb it, and a bully goes for what it could absorb', () => {
  const s = bare(12);
  const small = place(s, 'rivalSkittish', 40, 0, 8, { name: 'Dribble' });
  run(s, 1);
  assert.equal(small.mood, 'flee');
  assert.ok(small.x > 40);
  const t = bare(8);
  const big = place(t, 'rivalBully', 60, 0, 12, { name: 'Blot' });
  run(t, 0.3);
  assert.equal(big.mood, 'hunt');
  assert.equal(big.x < 60 && big.vx < -1, false, 'after a pause to warn');
  run(t, 8);
  assert.deepEqual([t.reason, t.culprit, t.culpritName], ['eaten', 'rivalBully', 'Blot']);
  assert.ok(t.culpritTimes > 1.15);
});

test('rivals absorb each other, hunters absorb rivals, and the player hears of it', () => {
  const s = bare(6);
  place(s, 'rivalGreedy', 200, 0, 20, { name: 'Gob', appetite: 1 });
  place(s, 'rivalSkittish', 210, 0, 8, { name: 'Dribble' });
  step(s);
  assert.deepEqual(of(s.events, 'rivalEaten'), [{ type: 'rivalEaten', name: 'Dribble', kind: 'rivalSkittish', by: 'Gob' }]);
  place(s, 'beetle', 200, 0, 26);
  step(s);
  assert.equal(of(s.events, 'rivalEaten')[0].by, 'a beetle');
  assert.deepEqual(rivalsOf(s), []);
});

test('absorbing the last rival wins, and one never wanders out of reach', () => {
  const s = bare(12, duel('greedy'));
  const gob = place(s, 'rivalGreedy', 5000, 0, 8, { name: 'Gob' });
  step(s);
  assert.ok(Math.hypot(gob.x, gob.y) < 2.2 * SIGHT * 12);
  Object.assign(gob, { x: s.player.x, y: s.player.y });
  step(s);
  assert.deepEqual([s.result, s.reason, s.absorbedRivals], ['won', 'goal', 1]);
});

test('a rival that reaches the size first wins the race', () => {
  const s = bare(6, trial({ rivals: [{ temper: 'greedy', name: 'Gob' }], goal: { type: 'race', r: 20, stars: [50, 40, 30] } }));
  place(s, 'rivalGreedy', 200, 0, 21, { name: 'Gob' });
  step(s);
  assert.deepEqual([s.result, s.reason, s.culpritName], ['failed', 'beaten', 'Gob']);
});

test('a boss keeps coming, says when the tables turn, and is the goal', () => {
  const level = trial({ boss: { kind: 'beetle', r: 24 }, goal: { type: 'boss', stars: [50, 40, 30] } });
  const s = createGame({ ...level, mutations: false }, 2);
  assert.equal(s.things.some((t) => t.boss), false, 'not at once');
  assert.equal(of(run(s, 9), 'boss').length, 1, 'and it is announced');
  const boss = s.things.find((t) => t.boss);
  s.things = [boss];
  s.population = 0;
  boss.x = 1e5;
  step(s);
  assert.ok(Math.hypot(boss.x - s.player.x, boss.y - s.player.y) < 2 * SIGHT * 6, 'found again');
  run(s, 3, () => ({ aim: { x: s.player.x - boss.x, y: s.player.y - boss.y } }));
  assert.equal(boss.mood, 'hunt');
  Object.assign(s.player, { r: 28, mass: 784 });
  step(s);
  assert.equal(of(s.events, 'turn').length, 1);
  Object.assign(boss, { x: s.player.x, y: s.player.y });
  step(s);
  assert.deepEqual([s.result, s.reason], ['won', 'goal']);
});

test('an escape with the jaws all but shut is a close call, and readies the lunge', () => {
  const s = bare(8);
  const beetle = place(s, 'beetle', 30, 0, 20, { mood: 'hunt', spent: 4.99, gap: 0.1 });
  s.lungeWait = 2;
  const events = run(s, 0.05);
  assert.equal(of(events, 'close').length, 1);
  assert.equal(s.lungeWait, 0);
  assert.equal(beetle.mood, 'idle');
});

// ---------------------------------------------------------------- the newer goals

test('a tidying level asks for so many of each, and keeps them about', () => {
  const level = trial({ start: 12, goal: { type: 'tidy', set: { seed: 2, crumb: 1 }, stars: [50, 40, 30] } });
  const s = createGame({ ...level, mutations: false }, 1);
  assert.ok(s.things.filter((t) => t.kind === 'seed' && isEdible(s, t)).length >= 5);
  for (const kind of ['seed', 'seed', 'crumb']) {
    assert.equal(s.result, null);
    place(s, kind, s.player.x, s.player.y);
    step(s);
  }
  assert.deepEqual([s.result, s.stars], ['won', 3]);
});

test('a thrifty level counts squirts, and ends when they are gone and the mould is at rest', () => {
  const s = bare(10, trial({ goal: { type: 'thrift', r: 20, stars: [5, 4, 2] } }));
  run(s, 3, () => ({ aim: RIGHT, lunge: RIGHT }));
  assert.deepEqual([s.squirts, squirtsLeft(s), s.result], [5, 0, null]);
  run(s, 20, () => ({ aim: RIGHT }));
  assert.deepEqual([s.result, s.reason], ['failed', 'spent']);
  const t = bare(10, trial({ goal: { type: 'thrift', r: 20, stars: [5, 4, 2] } }));
  step(t, { aim: RIGHT });
  Object.assign(t.player, { r: 20, mass: 400 });
  step(t);
  assert.deepEqual([t.result, t.stars, score(t)], ['won', 3, 1]);
});

test('a frenzy level counts frenzies, and a points level points', () => {
  const s = bare(10, trial({ goal: { type: 'frenzy', stars: [1, 2, 3] } }));
  assert.equal(starsFor(s), 0);
  feast(s, 9);
  assert.equal(starsFor(s), 1);
  const p = bare(10, trial({ goal: { type: 'points', stars: [10, 1000, 100000] } }));
  feast(p, 9);
  assert.equal(starsFor(p), 1);
  run(p, 60);
  assert.deepEqual([p.result, p.reason], ['won', 'time']);
});

test('something forbidden but tiny slips by unharmed', () => {
  const s = bare(30, trial({ forbidden: ['aphid'] }));
  const aphid = place(s, 'aphid', 0, 0, 5);
  assert.ok(!isForbidden(s, aphid));
  step(s);
  assert.deepEqual([s.result, s.things.includes(aphid)], [null, true]);
  assert.ok(isForbidden(bare(10, trial({ forbidden: ['aphid'] })), aphid));
});

// ---------------------------------------------------------------- the Long Ooze and the daily

test('every world of the Long Ooze feeds the mould from where it opens to where it closes', () => {
  const { chapters, start } = longOoze(0);
  assert.deepEqual(chapters.map((c) => c.world), JOURNEY.map((w) => w.id));
  let from = start;
  for (const { roster, until = KINDS.skyMoon.minR * 1.15, boss } of chapters) {
    for (let r = from; r <= until; r *= 1.05) {
      const meals = roster.map((kind) => KINDS[kind]).filter((k) => k.type !== 'hazard');
      assert.ok(meals.some((k) => k.maxR > 0.3 * r && k.minR < 0.87 * r), `nothing to eat at ${r}`);
      assert.ok(meals.some((k) => k.maxR > r), `nothing bigger at ${r}`);
    }
    const { minR, maxR } = KINDS[boss.kind];
    assert.ok(boss.r >= minR && boss.r <= maxR && boss.r * 1.15 < until && boss.r > from * 1.15, boss.kind);
    from = until;
  }
});

test('a spare life starts the mould again, smaller', () => {
  const s = createGame(longOoze(0), 5);
  Object.assign(s, { biggest: 20, nextPick: 1e9 });
  Object.assign(s.player, { r: 12, mass: 144 });
  place(s, 'beetle', 0, 0, 20);
  step(s);
  const [event] = of(s.events, 'regrow');
  near(event.times, 20 / 12);
  assert.deepEqual([s.result, s.spares], [null, 1]);
  near(s.player.r, 12);
  assert.ok(s.things.length > 200);
  s.spares = 0;
  place(s, 'beetle', s.player.x, s.player.y, 20);
  step(s);
  assert.equal(s.reason, 'eaten');
});

test('the autopilot reaches the Moon, through every world, and the run can be put away on the way', () => {
  let finished = 0;
  for (let seed = 1; seed <= 3; seed++) {
    let s = createGame(longOoze(0), seed);
    const pilot = createPilot();
    const worlds = ['garden'];
    while (!s.result && s.time < 1200) {
      step(s, pilot(s));
      for (const e of s.events) if (e.type === 'world') worlds.push(e.id);
      if (of(s.events, 'world').length && seed === 1) s = JSON.parse(JSON.stringify(s));
    }
    if (s.result !== 'won') continue;
    finished++;
    assert.deepEqual(worlds, JOURNEY.map((w) => w.id));
    assert.equal(s.reason, 'apex');
    assert.ok(s.time > 150, 'and not in a flash');
  }
  assert.ok(finished >= 2, `${finished} of 3`);
});

test('a state taken through JSON carries on exactly as it would have', () => {
  const s = createGame(longOoze(2), 9);
  run(s, 20, createPilot());
  const copy = JSON.parse(JSON.stringify(s));
  for (const each of [s, copy]) run(each, 20, createPilot());
  assert.deepEqual(copy, JSON.parse(JSON.stringify(s)));
});

test('the tiers get harder and are all well formed', () => {
  TIERS.forEach(({ name, about }, tier) => {
    assert.ok(name && about);
    const s = createGame(longOoze(tier), 1);
    assert.equal(s.spares, 2 - tier);
  });
});

test('a daily is the same all day, changes overnight, and can be scored', () => {
  assert.deepEqual(daily('2026-12-23'), daily('2026-12-23'));
  const seen = new Set();
  const seeds = new Set();
  for (let i = 0; i < 60; i++) {
    const date = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    const { level, seed } = daily(date);
    seen.add(`${level.world} ${level.name}`);
    seeds.add(seed);
    const s = createGame(level, seed, { pool: ALL_MUTATIONS });
    run(s, 0.1);
    assert.equal(s.world, level.world);
    assert.equal(s.result, null, date);
  }
  assert.equal(seeds.size, 60);
  assert.ok(seen.size > 20, `${seen.size} kinds of day`);
});

test('the autopilot scores on most days', () => {
  let stars = 0;
  for (const date of ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28']) {
    const { level, seed } = daily(date);
    stars += play(level, seed, null, { pool: ALL_MUTATIONS }).stars;
  }
  assert.ok(stars >= 6 && stars <= 17, `${stars}`);
});

test('a boss that follows into the next world does not turn twice', () => {
  const s = createGame(longOoze(0), 5);
  Object.assign(s, { things: [], population: 0, patchWait: 1e9, treatWait: 1e9, nextPick: null, bossDue: null, time: 60 });
  Object.assign(s.player, { r: 40, mass: 1600 });
  place(s, 'beetle', 200, 0, 26, { boss: true });
  const events = run(s, 0.2);
  assert.equal(of(events, 'world').length, 1);
  assert.equal(of(events, 'turn').length, 1);
});

test('getting fuller is gradual, and a steady eater never notices', () => {
  const worth = (settledR) => {
    const s = bare(10);
    s.settledR = settledR;
    place(s, 'berry', 0, 0, 5);
    step(s);
    return (s.player.mass - 100) / 25;
  };
  near(worth(10), 1);
  near(worth(8), 1);
  assert.ok(worth(6.8) < 1 && worth(6.8) > worth(6.4) && worth(6.4) > 0.2);
});

test('nothing offers a change once there is nothing left to change', () => {
  const mutations = Object.fromEntries(ALL_MUTATIONS.map((id) => [id, MUTATIONS[id].ranks.length]));
  const s = createGame(trial(), 1, { pool: ALL_MUTATIONS });
  assert.ok(canMutate(s));
  s.mutations = mutations;
  s.owed = 2;
  assert.ok(!canMutate(s));
  run(s, 30, createPilot());
  assert.equal(s.offer, null);
  assert.ok(s.time > 29.9);
  assert.ok(!s.things.some((t) => t.gold === 'mutation'));
});

test('a frenzy moves for nothing, on a thrifty level too', () => {
  const s = bare(10, trial({ goal: { type: 'thrift', r: 20, stars: [9, 5, 2] } }));
  s.frenzy = 1;
  run(s, 0.8, () => ({ aim: RIGHT }));
  assert.ok(s.player.vx > 0);
  assert.equal(s.squirts, 0);
});

test('oozes of one temper have different names', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = createGame(trial({ rivals: Array.from({ length: 4 }, () => ({ temper: 'bully' })) }), seed);
    assert.equal(new Set(rivalsOf(s).map((t) => t.name)).size, 4);
  }
});

test('there is one Moon at the end of the Long Ooze, and no other ooze can have it', () => {
  const s = createGame(longOoze(0), 5);
  const sky = s.chapters.length - 1;
  Object.assign(s, { chapter: sky, world: 'sky', roster: s.chapters[sky].roster, bossDue: null, nextPick: null, things: [] });
  Object.assign(s.player, { r: 2.2e6, mass: 2.2e6 ** 2 });
  Object.assign(s, { settledR: 2.2e6, flowR: 2.2e6 });
  run(s, 2);
  const moons = () => s.things.filter((t) => t.kind === 'skyMoon');
  assert.equal(moons().length, 1);
  assert.ok(!isEdible(s, moons()[0]));
  const [{ x, y, id }] = moons();
  place(s, 'rivalGreedy', x, y, 6e6, { name: 'Gob', appetite: 0.7, goX: 0, goY: 0, stun: 1 });
  run(s, 0.1);
  assert.equal(moons()[0].id, id);
});

test('a rival far ahead of the player grows no bigger', () => {
  const s = bare(10);
  for (const [r, grows] of [[15, true], [21, false]]) {
    const rival = place(s, 'rivalGreedy', 500, 0, r, { name: 'Gob', appetite: 0.7, goX: 0, goY: 0 });
    place(s, 'seed', 500, 0, 5);
    const { mass } = rival;
    step(s);
    assert.equal(rival.mass > mass, grows);
    s.things = [];
  }
});

test('nobody wins and dies in the same step', () => {
  const s = bare(10, trial({ goal: { type: 'race', r: 11, stars: [50, 40, 30] } }), { drops: 2 });
  s.player.r = 10.9;
  s.player.mass = 10.9 ** 2;
  for (const { x, y } of dropsOf(s)) place(s, 'aphid', x, y, 3.8);
  place(s, 'beetle', 0, 0, 20);
  step(s);
  assert.equal(s.reason, 'eaten');
  assert.equal(of(s.events, 'win').length, 0);
});

test('a boss that has eaten the mould leaves, comes back, and is worth a spare life', () => {
  const s = createGame(longOoze(1), 5);
  s.bossDue = null;
  s.things = s.things.filter((t) => !t.boss);
  place(s, 'beetle', s.player.x, s.player.y, 26, { boss: true });
  step(s);
  assert.deepEqual([of(s.events, 'regrow').length, s.spares], [1, 0]);
  assert.ok(!s.things.some((t) => t.boss) && s.bossDue.kind === 'beetle');
  s.bossDue = null;
  Object.assign(s.player, { r: 32, mass: 1024 });
  s.things = [];
  place(s, 'beetle', s.player.x, s.player.y, 26, { boss: true });
  step(s);
  assert.deepEqual([of(s.events, 'spare').length, s.spares], [1, 1]);
});

test('every boss level lets the mould grow back once', () => {
  const levels = WORLDS.flatMap((w) => w.levels).filter((level) => level.goal.type === 'boss');
  assert.ok(levels.length >= 3);
  for (const level of levels) assert.equal(level.spares, 1, level.id);
});

test('no world of the Long Ooze goes by in a flash, and each brings a new mutation', () => {
  const s = createGame(longOoze(0), 5);
  const { length } = s.pool;
  Object.assign(s, { things: [], population: 0, nextPick: null, bossDue: null });
  Object.assign(s.player, { r: 200, mass: 40000 });
  assert.equal(of(run(s, 29), 'world').length, 0);
  assert.equal(of(run(s, 2), 'world').length, 1);
  assert.equal(s.world, 'kitchen');
  assert.equal(s.pool.length, length + 1);
  assert.equal(new Set(s.pool).size, s.pool.length);
});

test('a whole run with everything in it replays exactly, put away at any point or not', () => {
  for (const [level, seconds] of [[longOoze(2), 90], ['pond-crowd', 60], ['kitchen-spider', 60]]) {
    const straight = createGame(level, 21, { pool: ALL_MUTATIONS });
    let kept = createGame(level, 21, { pool: ALL_MUTATIONS });
    const pilots = [createPilot(), createPilot()];
    for (let i = 0; i < seconds / TICK && !straight.result; i++) {
      step(straight, pilots[0](straight));
      step(kept, pilots[1](kept));
      if (i % 997 === 0) kept = JSON.parse(JSON.stringify(kept));
    }
    assert.deepEqual(JSON.parse(JSON.stringify(kept)), JSON.parse(JSON.stringify(straight)));
  }
});

test('lunging works with a choice still to make, and hurts on a hazard like anything else', () => {
  const s = createGame(trial(), 3);
  Object.assign(s.player, { r: 8, mass: 64 });
  step(s);
  assert.ok(s.offer);
  step(s, { lunge: RIGHT });
  assert.ok(s.lunging > 0 && s.offer);
  const pricked = bare(20);
  place(pricked, 'thistle', 50, 0, 15);
  assert.equal(of(run(pricked, 0.4, (g) => ({ lunge: g.time ? null : RIGHT })), 'hurt').length, 1);
});

test('someone clumsy, seeing only the screen, gets a star on the first level more often than not', () => {
  let passed = 0;
  for (let seed = 1; seed <= 8; seed++) passed += play('garden-bed', seed, null, { casual: true }).stars > 0;
  assert.ok(passed >= 5, `${passed} of 8`);
});
