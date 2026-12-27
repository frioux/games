import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, step, choose, summary, foeHp, gateValue, expected, isBossStage,
  TICK, WIDTH, RAIL, SQUAD_Y, VAULT_Y,
} from './engine.js';
import { aim, pick } from './pilot.js';
import { WEAPONS, WEAPON_IDS, FOES, CARDS, META, metaCost } from './content.js';

// A game with nothing on the causeway: no horde on its way, no lanterns, no chest.
function quiet(options = {}) {
  const game = createGame({ seed: 7, ...options });
  game.queue = 0;
  game.tileClock = -1e6;
  game.vault = null;
  game.vaultRest = 1e6;
  game.stageDone = true; // so that an empty causeway does not end the stage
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
    if (game.phase === 'pick') choose(game, pick(game));
    else step(game, { target: aim(game) });
  }
  return game;
}

test('the Murk and the lanterns both grow with the stage', () => {
  for (let stage = 1; stage < 80; stage++) {
    assert.ok(foeHp(stage + 1) > foeHp(stage));
    assert.ok(gateValue(stage + 1) >= gateValue(stage));
    assert.ok(expected(stage + 1) > expected(stage));
  }
  assert.equal(gateValue(1), 1);
  assert.ok(foeHp(3, 2) > foeHp(3, 0));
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
  game.stageDone = false;
  game.queue = 50;
  game.squad.x = RAIL / 2;
  game.tiles.push({ id: 99, side: -1, y: SQUAD_Y - 2, kind: 'relic', value: 1, vault: true, gone: false });
  run(game, 1);
  assert.equal(game.phase, 'pick');
  choose(game, 0);
  assert.equal(game.phase, 'fight');
  assert.equal(game.stage, 1);
});

test('clearing a stage deals three different cards, and taking one starts the next stage', () => {
  const game = quiet();
  game.stageDone = false;
  step(game);
  assert.equal(game.phase, 'pick');
  assert.equal(new Set(game.cards.map((card) => card.id)).size, 3);
  assert.ok(game.cards.every((card) => CARDS[card.id]));
  const before = game.coins;
  assert.ok(before > 0, 'a stage held pays pearls');
  step(game); // nothing moves while the cards are out
  assert.equal(game.time, TICK);
  choose(game, 0);
  assert.equal(game.phase, 'fight');
  assert.equal(game.stage, 2);
  assert.ok(game.queue > 0);
});

test('cards do what they say', () => {
  const game = quiet();
  const take = (id) => {
    game.phase = 'pick';
    game.picks = 1;
    game.stageDone = false;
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
      game.phase = 'fight';
      game.picks = 1;
      game.stageDone = false;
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
  game.stageDone = true;
  game.picks = 1;
  game.phase = 'pick';
  game.cards = [{ id: 'swift' }];
  game.foes = [];
  choose(game, 0);
  assert.equal(game.stage, 5);
  game.squad.n = 1e9;
  const events = [];
  while (game.phase === 'fight') {
    step(game, { target: aim(game) });
    events.push(...game.events);
  }
  assert.ok(events.some((event) => event.t === 'boss'));
  assert.ok(events.some((event) => event.t === 'bossdown'));
  assert.equal(game.bosses, 1);
  assert.equal(game.phase, 'pick');
});

test('the same seed plays out the same way', () => {
  const a = play({ seed: 11 }, 6);
  const b = play({ seed: 11 }, 6);
  assert.deepEqual(summary(a), summary(b));
  assert.equal(a.time, b.time);
});

test('a fresh Watch gets past the first boss, and the Murk still wins in the end', () => {
  const stages = [1, 2, 3, 4].map((seed) => play({ seed }, 120).stage);
  assert.ok(stages.filter((stage) => stage > 5).length >= 3, `stages reached: ${stages}`);
  assert.ok(stages.every((stage) => stage < 120), `stages reached: ${stages}`);
});

test('every weapon can carry a run, and pearls spent in the armoury carry it further', () => {
  const full = Object.fromEntries(Object.entries(META).map(([id, good]) => [id, good.max]));
  for (const weapon of WEAPON_IDS) {
    const game = play({ seed: 2, weapon, weapons: WEAPON_IDS, meta: full }, 12);
    assert.ok(game.stage >= 12, `${weapon} fell on stage ${game.stage}`);
  }
});

test('armoury prices climb', () => {
  for (const id of Object.keys(META)) assert.ok(metaCost(id, 3) > metaCost(id, 2));
});
