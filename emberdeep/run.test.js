import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOONS, GATES, HEROES, ITEMS, KEEPSAKES, SKILLS } from './content.js';
import { carryOf, legalActions, newHero } from './engine.js';
import { fly } from './pilot.js';
import { actionOf, bankOf, canTake, floorsCleared, FLOORS, play, replay, runActions, runScore, seededRun, startRun, tokenOf, totals } from './run.js';

// A run that has just walked through the exit that promises `gate`.
function cleared(gate, { hero = {}, ...options } = {}) {
  const state = startRun({ seed: 'run', ...options });
  Object.assign(state.hero, hero);
  return Object.assign(state, { status: 'floorDone', exit: gate });
}
const stopAt = (gate, options) => play(cleared(gate, options), { type: 'descend' }).state;
const rich = (more) => ({ gems: 200, hp: 3, maxHp: 6, ...more });
const take = (state, i) => play(state, { type: 'take', i }).events;
const indexOf = (state, kind) => state.stop.options.findIndex((o) => o.kind === kind);
const kinds = (state) => state.stop.options.map((o) => o.kind);

test('each gate leads to its stop, and on to the next floor', () => {
  for (const gate of Object.keys(GATES).filter((g) => g !== 'skull')) {
    const state = stopAt(gate);
    assert.equal(state.status, 'stop', gate);
    assert.equal(state.stop.gate, gate);
    assert.equal(state.stop.many, !['hearth', 'forge'].includes(gate));
    assert.ok(state.stop.options.every((o) => !o.done));
    assert.deepEqual(state.run.route, [gate]);
    assert.deepEqual(legalActions(state), []);
    assert.equal(runActions(state)[0].type, 'descend');
    const next = play(state, { type: 'descend' }).state;
    assert.equal(next.status, 'play');
    assert.equal(next.run.depth, 2);
    assert.equal(next.stop, undefined);
  }
});

test('champions: no stop, an elite floor and a rare reward', () => {
  const next = play(cleared('skull'), { type: 'descend' }).state;
  assert.equal(next.status, 'play');
  assert.equal(next.run.depth, 2);
  assert.equal(next.reward, 'rare');
  assert.ok(next.mobs.filter((m) => m.affix).length >= 2);
});

test('the hero carries everything down', () => {
  const state = cleared('skull', { hero: { gems: 17, hp: 2, ember: 4, boons: ['edge'], atk: 2, fell: 9 } });
  const before = carryOf(state);
  assert.deepEqual(carryOf(play(state, { type: 'descend' }).state), before);
});

test('descending and taking only work when there is something to leave', () => {
  const state = startRun({ seed: 'run' });
  assert.equal(play(state, { type: 'descend' }).state, state);
  assert.deepEqual(play(state, { type: 'take', i: 0 }).events, []);
  assert.equal(canTake(state, 0), false);
  assert.deepEqual(runActions(cleared('forge')), [{ type: 'descend' }]);
});

test('market: boons, carried things and a heal, each for gems', () => {
  const state = stopAt('market', { hero: rich() });
  assert.deepEqual(kinds(state), ['boon', 'boon', 'boon', 'item', 'item', 'heal']);
  for (const [i, option] of state.stop.options.entries()) {
    const price = { boon: () => ({ 0: 8, 1: 10, 2: 14, 3: 20 })[BOONS[option.id].rarity], item: () => ITEMS[option.id].price, heal: () => 7 }[option.kind]();
    assert.equal(option.cost.gems, price);
    const { gems, hp } = state.hero;
    const held = state.hero.inv[option.id] ?? 0;
    const events = take(state, i);
    assert.equal(events.find((e) => e.type === 'buy').kind, option.kind);
    assert.equal(state.hero.gems, gems - price);
    if (option.kind === 'boon') assert.ok(state.hero.boons.includes(option.id));
    if (option.kind === 'item') assert.equal(state.hero.inv[option.id], held + 1);
    if (option.kind === 'heal') assert.equal(state.hero.hp, Math.min(state.hero.maxHp, hp + 2));
    assert.deepEqual(take(state, i), [], 'only once');
  }
});

test('market: nothing on credit, no heal when whole or hungry', () => {
  const poor = stopAt('market', { hero: { gems: 0, hp: 2 } });
  assert.ok(poor.stop.options.every((_, i) => !canTake(poor, i)));
  assert.deepEqual(runActions(poor), [{ type: 'descend' }]);
  const whole = stopAt('market', { hero: { gems: 50 } });
  assert.equal(canTake(whole, indexOf(whole, 'heal')), false);
  const hungry = stopAt('market', { hero: rich({ boons: ['hunger'] }) });
  assert.equal(canTake(hungry, indexOf(hungry, 'heal')), false);
});

test('lean tiers charge half as much again, a haggler a third less', () => {
  const costs = (options) => stopAt('market', options).stop.options.map((o) => o.cost.gems);
  const plain = costs({});
  assert.deepEqual(costs({ tier: 3 }), stopAt('market', { tier: 3 }).stop.options.map((o) => o.cost.gems));
  assert.equal(costs({ tier: 3 }).at(-1), Math.round(7 * 1.5));
  assert.equal(costs({ hero: { boons: ['haggle'] } }).at(-1), Math.round((7 * 2) / 3));
  assert.equal(costs({ tier: 3, hero: { boons: ['haggle'] } }).at(-1), 7);
  assert.equal(plain.at(-1), 7);
});

test('markets grow dearer on the way down', () => {
  const state = cleared('market', { hero: rich() });
  state.run.depth = 8;
  assert.equal(play(state, { type: 'descend' }).state.stop.options.at(-1).cost.gems, Math.round(7 * 1.84));
});

test('hearth: one of rest, a heart or a bigger lantern', () => {
  const rest = stopAt('hearth', { hero: rich({ hp: 1 }) });
  assert.deepEqual(kinds(rest), ['heal', 'heart', 'wick']);
  take(rest, 0);
  assert.equal(rest.hero.hp, 5);
  assert.ok(rest.stop.options.slice(1).every((o) => o.closed) && !canTake(rest, 1));

  assert.equal(stopAt('hearth', { tier: 3 }).stop.options[0].gain, 3);

  const heart = stopAt('hearth', { hero: rich() });
  take(heart, 1);
  assert.deepEqual([heart.hero.hp, heart.hero.maxHp], [4, 7]);

  const hungry = stopAt('hearth', { hero: rich({ boons: ['hunger'] }) });
  take(hungry, 1);
  assert.deepEqual([hungry.hero.hp, hungry.hero.maxHp], [3, 7]);

  const glass = stopAt('hearth', { hero: rich({ boons: ['glass'], hp: 1, maxHp: 3 }) });
  take(glass, 1);
  assert.deepEqual([glass.hero.hp, glass.hero.maxHp], [2, 3]);

  const wick = stopAt('hearth', { hero: rich({ ember: 0 }) });
  take(wick, 2);
  assert.deepEqual([wick.hero.ember, wick.hero.maxEmber], [6, 6]);
});

test('forge: a new skill or a temper, three skills at most', () => {
  const state = stopAt('forge');
  assert.deepEqual(kinds(state), ['skill', 'skill', 'temper']);
  assert.ok(state.stop.options.slice(0, 2).every((o) => SKILLS[o.id] && o.id !== 'heave'));
  const learnt = state.stop.options[0].id;
  take(state, 0);
  assert.deepEqual(state.hero.skills, [{ id: 'heave', plus: false }, { id: learnt, plus: false }]);
  assert.equal(canTake(state, 2), false);

  const temper = stopAt('forge');
  take(temper, 2);
  assert.equal(temper.hero.skills[0].plus, true);

  const skills = ['heave', 'dash', 'bolt'].map((id) => ({ id, plus: false }));
  assert.deepEqual(kinds(stopAt('forge', { hero: { skills } })), ['temper', 'temper', 'temper']);
  const done = stopAt('forge', { hero: { skills: skills.map((k) => ({ ...k, plus: true })) } });
  assert.deepEqual(kinds(done), ['wick']);
});

test('altar: rare boons for a heart, a curse with a bribe, gems for blood', () => {
  const state = stopAt('altar', { hero: rich({ gems: 0 }) });
  assert.deepEqual(kinds(state), ['boon', 'boon', 'boon', 'gems']);
  const [a, b, curse, blood] = state.stop.options;
  assert.ok([a, b].every((o) => BOONS[o.id].rarity >= 2 && o.cost.maxHp === 1));
  assert.equal(BOONS[curse.id].rarity, 0);
  take(state, 0);
  assert.equal(state.hero.maxHp, a.id === 'hearty' ? 6 : 5);
  assert.ok(state.hero.boons.includes(a.id));
  take(state, 2);
  assert.equal(state.hero.gems, 15);
  assert.equal(state.run.gems, 15);
  const hp = state.hero.hp;
  assert.equal(blood.cost.hp, 2);
  if (hp > 2) {
    take(state, 3);
    assert.equal(state.hero.hp, hp - 2);
    assert.equal(state.hero.gems, 27);
  }
});

test('altar: it will not take your last heart', () => {
  const state = stopAt('altar', { hero: { hp: 2, maxHp: 2 } });
  assert.equal(canTake(state, 0), false, 'maximum would drop to 1');
  assert.equal(canTake(state, 3), false, 'would kill');
});

test('vault: four chests, one bites and shuts the rest', () => {
  const state = stopAt('vault', { hero: { hp: 5, gems: 0 } });
  assert.deepEqual(kinds(state), ['chest', 'chest', 'chest', 'chest']);
  const loot = state.stop.options.map((o) => o.loot.kind);
  assert.deepEqual([...loot].sort(), ['bite', 'boon', 'gems', 'item']);
  const bite = loot.indexOf('bite');
  for (const i of [0, 1, 2, 3].filter((n) => n !== bite)) {
    const { kind, id } = state.stop.options[i].loot;
    const events = take(state, i);
    assert.equal(events[0].type, 'open');
    if (kind === 'gems') assert.equal(state.hero.gems, 12);
    if (kind === 'boon') assert.ok(state.hero.boons.includes(id));
    if (kind === 'item') assert.ok(state.hero.inv[id] >= 1);
  }
  const hp = state.hero.hp;
  assert.ok(take(state, bite).some((e) => e.type === 'bite'));
  assert.equal(state.hero.hp, Math.max(1, hp - 2));

  const early = stopAt('vault', { hero: { hp: 1 } });
  const first = early.stop.options.findIndex((o) => o.loot.kind === 'bite');
  take(early, first);
  assert.equal(early.hero.hp, 1, 'it never kills');
  assert.ok(early.stop.options.every((o, i) => i === first || o.closed));
});

test('a shared seed names its hero too', () => {
  const heroes = new Set();
  for (let n = 0; n < 60; n++) {
    const options = seededRun(`day${n}`);
    assert.deepEqual(seededRun(`day${n}`), options);
    assert.equal(options.seed, `day${n}`);
    heroes.add(startRun(options).hero.kind);
  }
  assert.deepEqual([...heroes].sort(), Object.keys(HEROES).sort());
});

test('totals, score and bank', () => {
  const state = startRun({ seed: 'score' });
  Object.assign(state, { earned: 10, kills: 4, turns: 30, tally: { crash: 2, bestCombo: 3 } });
  Object.assign(state.run, { gems: 5, kills: 1, turns: 10, tally: { crash: 1, bestCombo: 2 } });
  assert.deepEqual(totals(state), { gems: 15, kills: 5, turns: 40, tally: { crash: 3, bestCombo: 3 } });
  assert.equal(floorsCleared(state), 0);
  assert.equal(runScore(state), 5 * 5 + 15 * 5 + 3 * 20);
  assert.equal(bankOf(state), Math.floor(15 / 4), 'a quarter of all the gems ever earned');
  state.hero.gems = 80;
  assert.equal(bankOf(state), 3, 'what is left unspent does not matter');
  state.hero.gems = 8;

  state.status = 'floorDone';
  state.exit = 'market';
  assert.equal(floorsCleared(state), 1);
  assert.equal(bankOf(state), 3 + 3);
  const stop = play(state, { type: 'descend' }).state;
  assert.deepEqual(totals(stop), { gems: 15, kills: 5, turns: 40, tally: { crash: 3, bestCombo: 3 } }, 'not counted twice');
  assert.equal(floorsCleared(stop), 1);

  state.status = 'won';
  state.run.depth = FLOORS;
  state.run.tier = 2;
  assert.equal(floorsCleared(state), 9);
  const { gems, kills, turns, tally } = totals(state);
  assert.equal(runScore(state), Math.round((900 + kills * 5 + gems * 5 + tally.bestCombo * 20 + 500 + 500 - turns) * 1.4));
  assert.equal(bankOf(state), Math.floor(gems / 4) + 27 + 25);
});

test('every hero starts with their own kit', () => {
  for (const [id, hero] of Object.entries(HEROES)) {
    const { hero: h } = startRun({ seed: 'kit', hero: id });
    assert.equal(h.kind, id);
    assert.deepEqual(h.skills, [{ id: hero.skill, plus: false }]);
    for (const item of Object.keys(ITEMS)) assert.equal(h.inv[item], hero.inv[item] ?? 0, `${id} ${item}`);
    assert.equal(h.gems, hero.gems);
    if (id !== 'hollow') {
      assert.equal(h.maxHp, hero.hp);
      assert.equal(h.hp, hero.hp);
      assert.deepEqual(h.boons, []);
    }
  }
  assert.deepEqual(newHero('keeper'), newHero('keeper'));
});

test('the Hollow starts with a rare boon and a curse', () => {
  for (let n = 0; n < 60; n++) {
    const state = startRun({ seed: `hollow${n}`, hero: 'hollow' });
    const [rare, curse] = state.hero.boons;
    assert.ok(BOONS[rare].rarity >= 2, rare);
    assert.equal(BOONS[curse].rarity, 0, curse);
    assert.ok(state.hero.maxHp <= 4 && state.hero.hp >= 1);
    assert.deepEqual(startRun({ seed: `hollow${n}`, hero: 'hollow' }).hero.boons, state.hero.boons);
  }
});

test('keepsakes add to the kit', () => {
  const plain = startRun({ seed: 'keep' }).hero;
  for (const [id, keepsake] of Object.entries(KEEPSAKES)) {
    const state = startRun({ seed: 'keep', keepsake: id });
    assert.equal(state.hero.gems, plain.gems + (keepsake.gems ?? 0), id);
    for (const item of Object.keys(ITEMS)) assert.equal(state.hero.inv[item], plain.inv[item] + (keepsake.inv?.[item] ?? 0), `${id} ${item}`);
    assert.equal(state.hero.maxEmber, plain.maxEmber + (keepsake.maxEmber ?? 0), id);
    assert.equal(state.hero.ember, keepsake.maxEmber ? state.hero.maxEmber : plain.ember, id);
    assert.equal(state.reward, keepsake.charm ? 'rare' : 'boon', id);
  }
  assert.equal(play(cleared('skull', { keepsake: 'charm' }), { type: 'descend' }).state.reward, 'rare');
});

test('tiers: one heart fewer at the last, never below two', () => {
  assert.equal(startRun({ seed: 'tier', tier: 4 }).hero.maxHp, 6);
  assert.equal(startRun({ seed: 'tier', tier: 5 }).hero.maxHp, 5);
  assert.equal(startRun({ seed: 'tier', hero: 'hollow', tier: 5, pool: ['boots', 'edge', 'pact'] }).hero.maxHp, 3);
  const state = startRun({ seed: 'tier', tier: 5, pool: ['edge'] });
  assert.equal(state.tier, 5);
  assert.deepEqual(state.pool, ['edge']);
});

test('every kind of action survives being written down', () => {
  const dirs = [{ dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }];
  const actions = [
    { type: 'wait' }, { type: 'reroll' }, { type: 'skip' }, { type: 'descend' },
    { type: 'take', i: 0 }, { type: 'take', i: 5 }, { type: 'leave', i: 0 }, { type: 'leave', i: 1 }, ...Object.keys(BOONS).map((id) => ({ type: 'boon', id })),
    ...dirs.map((d) => ({ type: 'move', ...d })),
    ...[0, 1, 2].flatMap((slot) => [{ type: 'skill', slot }, ...dirs.map((d) => ({ type: 'skill', slot, ...d }))]),
    { type: 'use', item: 'potion' }, { type: 'use', item: 'frost' },
    ...['bomb', 'knife', 'blink'].flatMap((item) => dirs.map((d) => ({ type: 'use', item, ...d }))),
  ];
  const tokens = actions.map(tokenOf);
  assert.equal(new Set(tokens).size, tokens.length);
  assert.ok(tokens.every((t) => t && !t.includes(' ')));
  assert.deepEqual(tokens.map(actionOf), actions);
});

test('a log replays into the same run', () => {
  const seen = new Set();
  for (const hero of Object.keys(HEROES)) {
    const options = { seed: 'log3', hero, tier: hero === 'ash' ? 3 : 0, keepsake: 'purse' };
    const log = [];
    let stops = 0;
    // `watch` sees the state after the action, which was played on it in place, except when going down.
    fly(options, undefined, (state, action) => {
      log.push(tokenOf(action));
      if (action.type === 'descend' || ['dead', 'won'].includes(state.status)) return;
      if (state.status !== 'play') seen.add(state.status);
      if (log.length % 41 === 1 || (state.status !== 'play' && stops++ % 3 === 0)) {
        assert.deepEqual(replay(options, log.join(' ')), state, `${hero} after ${log.length}`);
      }
    });
    assert.equal(replay(options, log.join(' ')), null, 'a finished run is not resumed');
  }
  assert.deepEqual([...seen].sort(), ['choosing', 'floorDone', 'stop']);
});

test('nonsense does not replay', () => {
  const options = { seed: 'log' };
  assert.deepEqual(replay(options, ''), startRun(options));
  for (const log of ['x', '>', '$0', '*', '+edge', '9u', 'Pz', 'u  u', ' ']) assert.equal(replay(options, log), null, JSON.stringify(log));
  assert.equal(replay({ seed: 'log', hero: 'nobody' }, ''), null);
  assert.equal(replay({ seed: 'log', keepsake: 'nothing-of-the-sort' }, ''), null);
  assert.equal(replay(options, 7), null);
});
