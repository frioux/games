import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, step, choose, unpick, summary, foeHp, gateValue, expected, isBossStage, pay, rank, marchTo, wardenX,
  TICK, WIDTH, RAIL, SQUAD_Y, VAULT_Y, WARDEN_Y,
} from './engine.js';
import { aim, pick } from './pilot.js';
import { WEAPONS, WEAPON_IDS, FOES, CARDS, META, WORKS, metaCost, workCost, emberGain, emberNeed, flameOf } from './content.js';
import * as store from './storage.js';

// A game with nothing on the causeway: no horde on its way, no lanterns, no chest.
function quiet(options = {}) {
  const game = createGame({ seed: 7, ...options });
  game.queue = 1; // never to arrive, so that an empty causeway does not end the stage
  game.spawnOwed = -Infinity;
  game.tileClock = -1e6;
  game.vault = null;
  game.vaultRest = 1e6;
  return game;
}

function foe(game, kind, x, y, extra = {}) {
  const base = FOES[kind];
  const hp = base.hp * foeHp(game.stage);
  const made = {
    id: game.nextId++, kind, x, y, r: base.r, hp, max: hp, speed: 0, bite: base.bite, coin: base.coin,
    armoured: base.armoured === true, age: 0, phase: 0, slow: 0, slowT: 0, burn: 0, burnT: 0, hurt: 0,
    dead: false, faded: false, immune: false, boss: null, clock: 0, ...extra,
  };
  game.foes.push(made);
  return made;
}

function run(game, seconds, input = {}) {
  const events = [];
  for (let i = 0; i < seconds / TICK && game.phase === 'fight'; i++) {
    step(game, input);
    events.push(...game.events);
  }
  return events;
}

function play(options, maxStage = 200) {
  const game = createGame(options);
  while (game.phase !== 'over' && game.stage < maxStage) {
    step(game, { target: aim(game) });
    if (game.cards) choose(game, pick(game));
  }
  return game;
}

test('the Murk and the lanterns both grow with the stage', () => {
  for (let stage = 1; stage < 80; stage++) {
    assert.ok(foeHp(stage + 1) > foeHp(stage));
    assert.ok(gateValue(stage + 1) >= gateValue(stage));
    assert.ok(expected(stage + 1) > expected(stage));
    assert.ok(pay(stage + 1) > pay(stage));
    assert.ok(rank(stage + 1) >= rank(stage));
  }
  assert.equal(gateValue(1), 1);
  assert.equal(rank(1), 0);
  assert.ok(rank(40) >= 2, 'the Murk is a thousand times tougher every dozen stages or so');
  assert.ok(isBossStage(5) && !isBossStage(6));
});

test('the Watch shoots what stands in front of it', () => {
  const game = quiet();
  foe(game, 'grunt', 50, 100);
  const events = run(game, 3);
  assert.equal(game.foes.length, 0);
  assert.equal(game.kills, 1);
  assert.ok(events.some((event) => event.t === 'kill'));
  assert.ok(game.coins > 0);
});

test('a shot off to one side misses', () => {
  const game = quiet();
  const target = foe(game, 'grunt', 85, 100);
  run(game, 3);
  assert.equal(target.hp, target.max);
});

test('a foe that reaches the Watch costs keepers, and a shield takes the bite instead', () => {
  const game = quiet();
  foe(game, 'grunt', 50, SQUAD_Y - 1, { hp: 1e9 });
  step(game);
  assert.equal(game.squad.n, 4);
  assert.equal(game.foes.length, 0);

  game.squad.guard = 1;
  foe(game, 'brute', 50, SQUAD_Y - 1, { hp: 1e9 });
  step(game);
  assert.equal(game.squad.n, 4);
  assert.equal(game.squad.guard, 0);
});

test('a foe that slips past still costs keepers', () => {
  const game = quiet();
  game.squad.x = 10;
  foe(game, 'grunt', 95, 163, { hp: 1e9, speed: 60 });
  run(game, 0.2);
  assert.equal(game.squad.n, 4);
});

test('the last keeper falling ends the run, unless the Watch can rally', () => {
  const game = quiet();
  for (let i = 0; i < 5; i++) foe(game, 'grunt', 50, SQUAD_Y - 1, { hp: 1e9 });
  step(game);
  assert.equal(game.phase, 'over');
  assert.equal(summary(game).stage, 1);

  const brave = quiet({ meta: { rally: 1 } });
  for (let i = 0; i < 5; i++) foe(brave, 'grunt', 50, SQUAD_Y - 1, { hp: 1e9 });
  step(brave);
  assert.equal(brave.phase, 'fight');
  assert.ok(brave.squad.n >= 5);
  for (let i = 0; i < brave.squad.n + 1; i++) foe(brave, 'grunt', 50, SQUAD_Y - 1, { hp: 1e9 });
  step(brave);
  assert.equal(brave.phase, 'over');
});

test('lanterns are caught only from their rail', () => {
  for (const [x, caught] of [[WIDTH - RAIL / 2, true], [WIDTH / 2, false]]) {
    const game = quiet();
    game.squad.x = x;
    game.tiles.push({ id: 99, side: 1, y: SQUAD_Y - 10, kind: 'troops', value: 3, vault: false, gone: false });
    run(game, 1.5);
    assert.equal(game.squad.n, caught ? 8 : 5);
    assert.equal(game.tiles.length, 0);
  }
});

test('lanterns come down the rail opposite the chest', () => {
  const game = createGame({ seed: 3 });
  run(game, 2);
  assert.ok(game.tiles.length > 0);
  assert.ok(game.tiles.every((tile) => tile.side === -game.vaultSide));
  assert.equal(game.vault.side, game.vaultSide);
});

test('shooting the gate opens the chest, and what spills can be caught', () => {
  const game = quiet();
  game.vault = { side: -1, hp: 20, max: 20, prize: 'troops', tiles: [{ kind: 'troops', value: 7 }, { kind: 'troops', value: 7 }] };
  game.squad.x = WIDTH / 2;
  run(game, 3);
  assert.equal(game.vault.hp, 20, 'shots up the middle do not touch the gate');
  game.squad.x = RAIL / 2;
  const events = run(game, 6);
  assert.ok(events.some((event) => event.t === 'vault'));
  assert.equal(game.vaults, 1);
  assert.equal(game.squad.n, 5 + 14);
});

test('a gate stops shots meant for anything behind it', () => {
  const game = quiet();
  game.vault = { side: -1, hp: 1e9, max: 1e9, prize: 'troops', tiles: [] };
  game.squad.x = RAIL / 2;
  const behind = foe(game, 'grunt', RAIL / 2, VAULT_Y - 10);
  run(game, 3);
  assert.equal(behind.hp, behind.max);
});

test('a relic from the chest deals cards in the middle of a stage', () => {
  const game = quiet();
  game.squad.x = RAIL / 2;
  game.tiles.push({ id: 99, side: -1, y: SQUAD_Y - 2, kind: 'relic', value: 1, vault: true, gone: false });
  run(game, 1);
  assert.equal(game.cards.length, 3);
  choose(game, 0);
  assert.equal(game.cards, null);
  assert.equal(game.stage, 1);
});

test('clearing a stage deals three different cards, and the next stage does not wait for one to be taken', () => {
  const game = quiet();
  game.queue = 0;
  const before = game.coins;
  step(game);
  assert.equal(game.stage, 2);
  assert.ok(game.queue > 0);
  assert.equal(new Set(game.cards.map((card) => card.id)).size, 3);
  assert.ok(game.cards.every((card) => CARDS[card.id]));
  assert.ok(game.coins > before, 'a stage held pays pearls');
  const cards = game.cards;
  run(game, 1);
  assert.ok(game.time > 0.9, 'the march goes on');
  assert.equal(game.cards, cards, 'and the offer stands');
  choose(game, 0);
  assert.equal(game.cards, null);
  assert.equal(game.stage, 2);
});

test('picks earned while an offer stands queue up behind it', () => {
  const game = quiet();
  game.picks = 1;
  step(game);
  const first = game.cards;
  game.picks++;
  step(game);
  assert.equal(game.cards, first);
  choose(game, 0);
  assert.ok(game.cards && game.cards !== first, 'the next is dealt at once');
  assert.equal(game.picks, 1);
  choose(game, 2);
  assert.equal(game.cards, null);
  assert.equal(game.picks, 0);
  assert.equal(Object.values(game.taken).reduce((a, b) => a + b), 2);
});

test('a run an older version kept while it was stopped for cards goes on, its offer still standing', () => {
  const game = createGame({ seed: 5 });
  const cards = [{ id: 'swift' }];
  Object.assign(game, { phase: 'pick', stageDone: true, spoils: 0, picks: 1, cards, queue: 0 });
  unpick(game);
  assert.equal(game.phase, 'fight');
  assert.equal(game.stage, 2);
  step(game);
  assert.equal(game.cards, cards);
  assert.equal(game.picks, 1);
});

test('cards do what they say', () => {
  const game = quiet();
  const take = (id) => {
    game.picks = 1;
    game.cards = [{ id }];
    choose(game, 0);
  };
  take('keen');
  assert.equal(game.mods.dmg, 1.25);
  take('keen');
  assert.equal(game.mods.dmg, 1.5, 'damage cards add up, they do not compound');
  take('recruits');
  assert.equal(game.squad.n, 5 + 8);
  take('guard');
  assert.equal(game.squad.guard, 6);
  take('pierce');
  step(game);
  assert.equal(game.shots[0].pierce, 1);
});

test('a sidearm is offered only once a second weapon is unlocked', () => {
  const offered = (weapons) => {
    const game = quiet({ weapons });
    for (let i = 0; i < 40; i++) {
      game.picks = 1;
      step(game);
      const card = game.cards.find((each) => each.id === 'sidearm');
      if (card) return card;
      game.cards = null;
    }
    return null;
  };
  assert.equal(offered(['bow']), null);
  const card = offered(['bow', 'harpoon']);
  assert.equal(card.weapon, 'harpoon');
});

test('a sidearm fires alongside the main weapon', () => {
  const game = quiet();
  game.sidearm = { id: 'harpoon', power: 0.5 };
  step(game);
  assert.deepEqual(new Set(game.shots.map((shot) => shot.w)), new Set(['bow', 'harpoon']));
});

test('a Shellback shrugs off arrows but not harpoons', () => {
  const hurt = (weapon) => {
    const game = quiet({ weapon });
    const shell = foe(game, 'shell', 50, 120, { hp: 1e6, max: 1e6 });
    run(game, 1 / WEAPONS[weapon].rate + 0.4);
    return (1e6 - shell.hp) / WEAPONS[weapon].dmg;
  };
  assert.ok(hurt('harpoon') > hurt('bow') * 2.5);
});

test('a harpoon goes through a line of foes; an arrow stops at the first', () => {
  for (const [weapon, struck] of [['bow', 1], ['harpoon', 3]]) {
    const game = quiet({ weapon });
    game.squad.n = 1;
    const line = [120, 110, 100].map((y) => foe(game, 'grunt', 50, y, { hp: 1e6, max: 1e6 }));
    run(game, 0.3);
    assert.equal(line.filter((each) => each.hp < each.max).length, struck);
  }
});

test('a keg hurts everything near the bang, and a storm rod leaps', () => {
  for (const weapon of ['keg', 'storm']) {
    const game = quiet({ weapon });
    game.squad.n = 1;
    const near = [foe(game, 'grunt', 50, 110, { hp: 1e6, max: 1e6 }), foe(game, 'grunt', 56, 106, { hp: 1e6, max: 1e6 })];
    const far = foe(game, 'grunt', 90, 60, { hp: 1e6, max: 1e6 });
    run(game, 0.6);
    assert.ok(near.every((each) => each.hp < each.max), weapon);
    assert.equal(far.hp, far.max);
  }
});

test('rime slows and pitch burns', () => {
  const cold = quiet({ weapon: 'rime' });
  const slowed = foe(cold, 'brute', 50, 120, { hp: 1e6, max: 1e6 });
  run(cold, 0.5);
  assert.ok(slowed.slow > 0.4 && slowed.slowT > 0);

  const hot = quiet({ weapon: 'pitch' });
  hot.squad.n = 1;
  const burning = foe(hot, 'brute', 50, 120, { hp: 1e6, max: 1e6 });
  run(hot, 0.3);
  hot.squad.x = 5; // walk away: the fire keeps working
  const left = burning.hp;
  run(hot, 1, { target: 5 });
  assert.ok(burning.hp < left);
});

test('a faded Shade cannot be shot, and a Hexer halves the harm near it', () => {
  const game = quiet();
  const shade = foe(game, 'grunt', 50, 100, { faded: true });
  run(game, 2);
  assert.equal(shade.hp, shade.max);

  const lost = (hexed) => {
    const g = quiet();
    const target = foe(g, 'brute', 50, 110, { hp: 1e6, max: 1e6 });
    if (hexed) foe(g, 'hexer', 58, 112, { hp: 1e9 });
    run(g, 2);
    return 1e6 - target.hp;
  };
  assert.ok(Math.abs(lost(true) / lost(false) - 0.5) < 0.01);
});

test('a Clot bursts into Driblets and a Bloat takes its neighbours with it', () => {
  const game = quiet();
  foe(game, 'clot', 50, 100, { hp: 0.1 });
  run(game, 1.2);
  assert.equal(game.foes.filter((each) => each.kind === 'mite').length + game.kills - 1, 3);

  const bang = quiet();
  foe(bang, 'bloat', 50, 100, { hp: 0.1 });
  const neighbour = foe(bang, 'grunt', 55, 97, { hp: foeHp(1) * 3 });
  bang.squad.x = 46; // so that only the Bloat is in the line of fire
  run(bang, 1.2, { target: 46 });
  assert.ok(neighbour.dead || neighbour.hp < neighbour.max);
});

test('a Pilferer eats the lanterns it walks over', () => {
  const game = quiet();
  game.vaultSide = -1;
  game.squad.x = 30;
  game.tiles.push({ id: 99, side: 1, y: 50, kind: 'troops', value: 3, vault: false, gone: false });
  foe(game, 'raider', WIDTH - RAIL / 2, 51, { hp: 1e9 });
  const events = run(game, 0.1, { target: 30 });
  assert.equal(game.tiles.length, 0);
  assert.ok(events.some((event) => event.t === 'eat'));
});

test('every fifth stage brings a boss, and it must fall before the stage ends', () => {
  const game = createGame({ seed: 5, meta: { recruits: 10 } });
  game.stage = 4;
  game.queue = 0;
  step(game);
  assert.equal(game.stage, 5);
  game.squad.n = 1e9;
  const events = [];
  while (game.stage === 5) {
    step(game, { target: aim(game) });
    events.push(...game.events);
  }
  assert.ok(events.some((event) => event.t === 'boss'));
  assert.ok(events.some((event) => event.t === 'bossdown'));
  assert.equal(game.bosses, 1);
});

test('the same seed plays out the same way', () => {
  const a = play({ seed: 11 }, 6);
  const b = play({ seed: 11 }, 6);
  assert.deepEqual(summary(a), summary(b));
  assert.equal(a.time, b.time);
});

test('a fresh Watch falls early, with enough pearls to light the beacon', () => {
  const runs = [1, 2, 3, 4].map((seed) => summary(play({ seed }, 40)));
  const stages = runs.map((each) => each.stage);
  assert.ok(stages.every((stage) => stage >= 3 && stage <= 8), `stages reached: ${stages}`);
  assert.ok(runs.every((each) => each.time < 240), 'and inside four minutes');
  assert.ok(runs.every((each) => emberGain(each.pearls) >= 1), `pearls: ${runs.map((each) => each.pearls)}`);
});

test('the beacon makes the Watch larger, and a larger Watch gets further and gathers far more', () => {
  const dim = summary(play({ seed: 3 }, 60));
  const bright = summary(play({ seed: 3, flame: 100 }, 60));
  assert.equal(createGame({ flame: 100 }).squad.n, 500);
  assert.ok(bright.stage >= dim.stage + 6, `${dim.stage} then ${bright.stage}`);
  assert.ok(bright.pearls > dim.pearls * 20);
  assert.ok(bright.breeze >= dim.stage, 'and what stopped the small Watch gives the large one no trouble');
});

test('every weapon can carry a run', () => {
  for (const weapon of WEAPON_IDS) {
    const game = play({ seed: 2, weapon, weapons: WEAPON_IDS, flame: 300 }, 12);
    assert.ok(game.stage >= 12, `${weapon} fell on stage ${game.stage}`);
  }
});

test('a march starts past the early stages, with a Watch and cards to match', () => {
  assert.equal(marchTo(0), 1);
  assert.equal(marchTo(3), 2);
  assert.equal(marchTo(40), 34);
  const game = createGame({ seed: 4, start: 12, flame: 3 });
  assert.equal(game.stage, 12);
  assert.ok(game.squad.n > expected(12) * 2);
  assert.ok(game.coins > 0, 'it is paid for the stages it passed');
  assert.equal(game.picks, 4);
  assert.equal(Object.values(game.taken).reduce((a, b) => a + b), 11 - 4);
  step(game);
  for (let i = 0; i < 4; i++) choose(game, 0);
  assert.equal(game.cards, null);
  assert.equal(game.stage, 12);
  assert.equal(summary(game).breeze, 11);
});

test('a stage is no trouble only if the Watch came through it nearly whole', () => {
  const end = (lost) => {
    const game = quiet();
    game.queue = 0;
    game.squad.n = 100;
    game.stageN = 100;
    game.stageLost = lost;
    step(game);
    return game.breeze;
  };
  assert.equal(end(2), 1);
  assert.equal(end(30), 0);
});

test('a bite takes at least a hundredth of the Watch, and more from a Watch the beacon has swollen', () => {
  const game = quiet();
  game.squad.n = 1000;
  foe(game, 'grunt', 50, SQUAD_Y - 1, { hp: 1e9 });
  step(game);
  assert.equal(game.squad.n, 990);

  const lit = quiet({ flame: 50 });
  foe(lit, 'grunt', 50, SQUAD_Y - 1, { hp: 1e9 });
  step(lit);
  assert.equal(lit.squad.n, 250 - 50);
});

test('a Watch that has been worn down is bitten harder, so losing does not drag on', () => {
  const bitten = (now, crest) => {
    const game = quiet();
    game.squad.n = now;
    game.crest = crest;
    foe(game, 'grunt', 50, SQUAD_Y - 1, { hp: 1e9 });
    step(game);
    return now - game.squad.n;
  };
  assert.equal(bitten(1000, 1000), 10);
  assert.equal(bitten(500, 1000), 20, 'at half its crest, twice the bite');
  assert.equal(bitten(100, 1000), 100, 'and a remnant is swept away');
});

test('wardens pace from rail to rail and shoot what the Watch cannot reach', () => {
  const game = quiet({ works: { wardens: 2, drill: 3 } });
  game.squad.x = 10;
  const far = foe(game, 'grunt', 80, 100, { hp: 1e6, max: 1e6 });
  const seenAt = new Set();
  for (let i = 0; i < 600; i++) {
    step(game, { target: 10 });
    seenAt.add(Math.round(wardenX(game, 0) / 10));
  }
  assert.ok(far.hp < far.max);
  assert.ok(seenAt.size >= 8, 'they cover the width of the causeway');
  assert.ok(game.shots.every((shot) => shot.y <= SQUAD_Y));
  assert.ok(WARDEN_Y < SQUAD_Y);
  assert.equal(quiet().wardens, 0);
});

test('prices climb, and embers come faster the more pearls are burned at once', () => {
  for (const id of Object.keys(META)) if (META[id].max !== 1) assert.ok(metaCost(id, 3) > metaCost(id, 2));
  for (const id of Object.keys(WORKS)) assert.ok(workCost(id, 3) > workCost(id, 2));
  assert.equal(emberGain(emberNeed(1) - 1), 0);
  assert.equal(emberGain(emberNeed(1)), 1);
  assert.equal(emberGain(emberNeed(7)), 7);
  assert.ok(emberGain(1e12) > 1e5);
  assert.equal(flameOf(0), 1);
});

test('rekindling burns the pearls and the armoury for embers, which buy weapons and wardens for good', () => {
  assert.equal(store.rekindle(), 0, 'there is nothing to burn at first');
  assert.deepEqual(store.ownedWeapons(), ['bow']);
  store.recordRun({ stage: 30, kills: 9, bosses: 1, vaults: 1, peak: 50, pearls: 40000, seen: ['grunt'], breeze: 20, start: 1, time: 200 });
  assert.equal(store.skip(), marchTo(20));
  assert.equal(store.startStage(), store.skip());
  store.setMarching(false);
  assert.equal(store.startStage(), 1);
  assert.ok(store.buy('edge'));
  assert.ok(store.pearls() < 40000);
  const offer = store.emberOffer();
  assert.equal(offer, emberGain(40000), 'pearls spent in the armoury still count');
  assert.equal(store.rekindle(), offer);
  assert.equal(store.pearls(), 0);
  assert.equal(store.meta().edge, 0);
  assert.equal(store.flame(), 1 + offer);
  assert.equal(store.emberOffer(), 0);
  assert.ok(store.skip() <= marchTo(20));

  assert.ok(store.buyWeapon('grape'));
  assert.ok(!store.buyWeapon('grape'));
  assert.deepEqual(store.ownedWeapons(), ['bow', 'grape']);
  assert.ok(store.workShown('wardens') && !store.workShown('drill'));
  assert.ok(store.buyWork('wardens'));
  assert.ok(store.workShown('drill'));
  assert.equal(store.works().wardens, 1);
  assert.equal(store.flame(), 1 + offer, 'spending embers does not dim the beacon');
});

test('the night watch gathers pearls while the game is put down, up to eight hours’ worth', () => {
  store.leave(1000);
  assert.equal(store.comeBack(1000 + 3600e3), 0, 'not without a night watch');
  while (store.embers() < workCost('night', 0)) {
    store.recordRun({ stage: 40, kills: 0, bosses: 0, vaults: 0, peak: 1, pearls: 1e9, seen: [], breeze: 30, start: 1, time: 100 });
    store.rekindle();
  }
  store.recordRun({ stage: 40, kills: 0, bosses: 0, vaults: 0, peak: 1, pearls: 6000, seen: [], breeze: 30, start: 1, time: 100 });
  assert.ok(store.buyWork('night'));
  const before = store.pearls();
  store.leave(1000);
  assert.equal(store.comeBack(1000 + 3600e3), 6000 / 100 * 3600 * 0.05);
  assert.equal(store.pearls(), before + 10800);
  assert.equal(store.comeBack(1000 + 7200e3), 0, 'and only once');
  store.leave(1000);
  assert.equal(store.comeBack(1000 + 100 * 3600e3), 10800 * 8);
});

test('a boss far off lumbers after the Watch, but one that has reached it is hard to get away from', () => {
  // The Watch runs across the causeway from under a boss.
  const flee = (y) => {
    const game = quiet();
    game.squad.n = 1e9;
    game.squad.x = 20;
    const boss = foe(game, 'grunt', 20, y, { boss: 'wall', r: 8, bite: 5, speed: 5, hp: 1e30, max: 1e30 });
    const bites = run(game, 1.5, { target: 80 }).filter((event) => event.t === 'bite').length;
    return { bites, gap: Math.abs(boss.x - game.squad.x) };
  };
  const far = flee(30);
  assert.equal(far.bites, 0);
  assert.ok(far.gap > 30, `a distant boss is left behind (${far.gap})`);
  const close = flee(SQUAD_Y - 10);
  assert.ok(close.bites >= 3, `a boss at the Watch keeps biting as it flees (${close.bites})`);
  assert.ok(close.gap < 5, `and is still on it at the end (${close.gap})`);
});
