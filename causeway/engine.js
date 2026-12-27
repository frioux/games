// The rules of Causeway, with no drawing and no clock of their own.
//
//   game = createGame({ seed, weapon, weapons, meta, dread })
//   step(game, { target })   one tick; target is where on the causeway the Watch is heading (0..100)
//   choose(game, index)      takes one of game.cards while game.phase is 'pick'
//
// The causeway is WIDTH wide and LENGTH long. The Murk comes from y = 0; the Watch stands at SQUAD_Y.
// A rail runs down each edge: lanterns slide down one, and a sealed sea chest sits on the other.
import { WEAPONS, FOES, BOSSES, CARDS } from './content.js';

export const TICK = 1 / 60;
export const WIDTH = 100;
export const LENGTH = 160;
export const SQUAD_Y = 140;
export const RAIL = 22; // width of each rail
export const VAULT_Y = 62; // where the sea chest's gate stands
export const AURA = 12; // reach of a Hexer

const CHASE_Y = 96; // below this the Murk turns towards the Watch
const TILE_SPEED = 24;
const TILE_EVERY = 1.1; // seconds between lanterns
const MAX_STREAMS = 10; // a volley is drawn as at most this many shots, each carrying its share
const MAX_ALIVE = 340;
const SQUAD_SPEED = 75;
const VAULT_TILES = 4;
const VAULT_REST = 7; // seconds before a new chest washes up
const TOUGH = 0.5; // how hard the first stage presses
const HARDEN = 1.18; // and how much tougher the Murk gets each stage, beyond the Watch's own growth

/**
 * The size of Watch a stage is built for. It climbs steeply at first, when a lantern is one keeper,
 * and settles to about an eighth more each stage.
 */
export const expected = (stage) => 5 * stage ** 1.6 * 1.07 ** stage;
/** The Murk arriving each second. */
export const spawnRate = (stage) => Math.min(30, 4 + 0.9 * stage);
export const hordeSize = (stage) => Math.min(600, 60 + 16 * stage);
/** Base health of the Murk on a stage: what a Watch of the expected size can just about hold. */
export const foeHp = (stage, dread = 0) => ((expected(stage) * 3.2 * TOUGH * HARDEN ** (stage ** 2 / (stage + 10))) / spawnRate(stage)) * (1 + 0.5 * dread);
/** Keepers in one plain lantern. A Murkling that gets through costs as many. */
export const gateValue = (stage) => Math.max(1, Math.round((expected(stage + 1) - expected(stage)) / 20));
/** How far the Watch spreads to either side of its centre. */
export const halfWidth = (n) => Math.min(14, 2 + Math.sqrt(Math.max(0, n)) * 0.9);
export const isBossStage = (stage) => stage % 5 === 0;

function random(game) {
  let t = (game.seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function createGame({ seed = 1, weapon = 'bow', weapons = ['bow'], meta = {}, dread = 0 } = {}) {
  const game = {
    seed: seed | 0,
    dread,
    meta: { recruits: 0, edge: 0, drill: 0, quarter: 0, sapper: 0, bounty: 0, vanguard: 0, rally: 0, ...meta },
    unlocked: weapons,
    weapon,
    sidearm: null, // { id, power }
    cards: null, // the three on offer while phase is 'pick'
    taken: Object.fromEntries(Object.keys(CARDS).map((id) => [id, 0])),
    phase: 'fight', // 'fight' | 'pick' | 'over'
    stage: 0,
    stageDone: false,
    picks: 0, // card picks owed
    time: 0,
    squad: { x: WIDTH / 2, n: 5, guard: 0 },
    peak: 0,
    rallied: false,
    foes: [],
    shots: [],
    tiles: [],
    blasts: [], // explosions waiting for the next tick
    vault: null,
    vaultSide: random({ seed: seed | 0 }) < 0.5 ? -1 : 1, // -1: the chest is on the left rail
    vaultRest: 0,
    vaultsThisStage: 0,
    tileClock: 0,
    queue: 0, // Murk still to arrive this stage
    spawnOwed: 0,
    bossDue: false,
    boss: null,
    cooldown: [0, 0],
    reaped: 0,
    nextId: 1,
    kills: 0,
    bosses: 0,
    vaults: 0,
    coins: 0,
    seen: {},
    mods: null,
    events: [],
  };
  game.squad.n = 5 + 2 * game.meta.recruits;
  game.peak = game.squad.n;
  refresh(game);
  startStage(game, 1);
  return game;
}

/** Works out every multiplier from the pearls spent and the cards taken. */
function refresh(game) {
  const { meta, taken } = game;
  game.mods = {
    dmg: (1 + 0.06 * meta.edge) * (1 + 0.25 * taken.keen),
    rate: (1 + 0.04 * meta.drill) * (1 + 0.12 * taken.swift),
    vault: (1 + 0.15 * meta.sapper) * (1 + 0.6 * taken.sapper),
    gate: (1 + 0.1 * meta.quarter) * (1 + 0.25 * taken.bounty),
    coin: (1 + 0.1 * meta.bounty) * (1 + 0.3 * taken.plunder) * (1 + 0.5 * game.dread),
    crit: 0.08 * taken.crit,
    pierce: taken.pierce,
    blast: taken.blast ? 3 + 2 * taken.blast : 0,
    chill: 0.15 * taken.chill,
    reach: RAIL + 5 * taken.magnet,
    speed: SQUAD_SPEED * (1 + 0.2 * taken.fleet),
    guard: 3 * meta.vanguard + 6 * taken.guard,
    reapEvery: taken.reap ? Math.round(40 / taken.reap) : 0,
  };
}

function startStage(game, stage) {
  game.stage = stage;
  game.stageDone = false;
  game.queue = hordeSize(stage);
  game.spawnOwed = 0;
  game.bossDue = isBossStage(stage);
  game.boss = null;
  game.squad.guard = game.mods.guard;
  game.vaultsThisStage = 0;
  // After every boss the rails change sides.
  if (stage > 1 && (stage - 1) % 5 === 0) {
    game.vaultSide = -game.vaultSide;
    game.vault = null;
  }
  if (!game.vault) newVault(game);
  game.events.push({ t: 'stage', stage, boss: game.bossDue });
}

function newVault(game) {
  const stage = game.stage;
  const hp = foeHp(stage, game.dread) * spawnRate(stage) * 8 * 2 ** game.vaultsThisStage;
  const roll = random(game);
  const prize = roll < 0.1 ? 'relic' : roll < 0.3 ? 'coins' : 'troops';
  let tiles;
  if (prize === 'relic') tiles = [{ kind: 'relic', value: 1 }];
  else if (prize === 'coins') tiles = Array.from({ length: VAULT_TILES }, () => ({ kind: 'coins', value: 4 + stage }));
  else {
    const value = Math.round(gateValue(stage) * 3 * game.mods.gate);
    tiles = Array.from({ length: VAULT_TILES }, () => ({ kind: 'troops', value }));
  }
  game.vault = { side: game.vaultSide, hp, max: hp, prize, tiles };
}

const railX = (side) => (side < 0 ? RAIL / 2 : WIDTH - RAIL / 2);
const inRail = (x, side) => (side < 0 ? x < RAIL : x > WIDTH - RAIL);

// ---------------------------------------------------------------------------------------------
// The Murk

function addFoe(game, kind, x, y, extra) {
  const base = FOES[kind] ?? extra;
  const hp = base.hp * foeHp(game.stage, game.dread) * (extra?.hpScale ?? 1);
  const foe = {
    id: game.nextId++, kind, x, y, r: base.r, hp, max: hp,
    speed: base.speed * Math.min(1.5, 1 + 0.012 * game.stage) * (1 + 0.05 * game.dread),
    bite: base.bite, coin: base.coin ?? 0, armoured: base.armoured === true,
    age: 0, phase: random(game) * 6.283, slow: 0, slowT: 0, burn: 0, burnT: 0, hurt: 0,
    dead: false, faded: false, immune: false, boss: null, clock: 0,
  };
  game.foes.push(foe);
  if (!game.seen[kind]) {
    game.seen[kind] = true;
    game.events.push({ t: 'met', kind });
  }
  return foe;
}

function pickKind(game) {
  const stage = game.stage;
  let total = 0;
  const weights = [];
  for (const [kind, foe] of Object.entries(FOES)) {
    const weight = stage < foe.from ? 0 : foe.weight * Math.min(1, (stage - foe.from + 1) / 4);
    weights.push([kind, weight]);
    total += weight;
  }
  let roll = random(game) * total;
  for (const [kind, weight] of weights) {
    roll -= weight;
    if (roll < 0) return kind;
  }
  return 'grunt';
}

function spawn(game) {
  const stage = game.stage;
  const rate = spawnRate(stage);
  if (game.queue > 0 && game.foes.length < MAX_ALIVE) game.spawnOwed += rate * TICK;
  const row = clamp(Math.round(rate / 2.5), 3, 12);
  if (game.spawnOwed >= row && game.queue > 0) {
    const count = Math.min(row, game.queue);
    game.spawnOwed -= row;
    game.queue -= count;
    for (let i = 0; i < count; i++) {
      const kind = pickKind(game);
      const x = kind === 'raider'
        ? railX(-game.vaultSide) + (random(game) - 0.5) * 8
        : RAIL + 4 + ((WIDTH - 2 * RAIL - 8) * (i + 0.5)) / count + (random(game) - 0.5) * 3;
      addFoe(game, kind, x, -3 - random(game) * 3);
    }
  }
  if (game.bossDue && game.queue <= hordeSize(stage) / 2) {
    game.bossDue = false;
    const round = Math.floor(stage / 5) - 1;
    const boss = BOSSES[round % BOSSES.length];
    const foe = addFoe(game, boss.id, WIDTH / 2, -8, { ...boss, hpScale: 1 + 0.35 * Math.floor(round / BOSSES.length) });
    foe.boss = boss.id;
    foe.speed = boss.speed; // bosses do not hurry
    game.boss = foe;
    game.events.push({ t: 'boss', id: boss.id });
  }
}

/** Hurts a foe, and kills it if that is enough. */
function damage(game, foe, amount) {
  if (foe.dead) return;
  if (foe.immune) {
    foe.hurt = 0.05;
    return;
  }
  if (foe.kind !== 'hexer') {
    for (const other of game.foes) {
      if (other.kind === 'hexer' && !other.dead && (other.x - foe.x) ** 2 + (other.y - foe.y) ** 2 < AURA * AURA) {
        amount *= 0.5;
        break;
      }
    }
  }
  foe.hp -= amount;
  foe.hurt = 0.12;
  if (foe.hp <= 0) kill(game, foe);
}

function kill(game, foe) {
  foe.dead = true;
  game.kills++;
  game.coins += foe.coin * (1 + 0.05 * game.stage) * game.mods.coin;
  game.events.push({ t: 'kill', kind: foe.kind, x: foe.x, y: foe.y, r: foe.r, boss: foe.boss !== null });
  if (foe.kind === 'clot') {
    for (let i = -1; i <= 1; i++) addFoe(game, 'mite', clamp(foe.x + i * 2.5, 2, WIDTH - 2), foe.y - 1);
  }
  if (foe.kind === 'bloat') game.blasts.push({ x: foe.x, y: foe.y, r: 9, dmg: 4 * foeHp(game.stage, game.dread) });
  if (foe.boss) {
    game.bosses++;
    game.boss = null;
    game.coins += (20 + 4 * game.stage) * game.mods.coin;
    game.events.push({ t: 'bossdown', id: foe.boss });
  }
  if (game.mods.reapEvery && ++game.reaped >= game.mods.reapEvery) {
    game.reaped = 0;
    gain(game, gateValue(game.stage), foe.x, foe.y);
  }
}

function gain(game, amount, x, y) {
  game.squad.n += amount;
  game.peak = Math.max(game.peak, game.squad.n);
  game.events.push({ t: 'gain', value: amount, x, y });
}

/** A foe reaches the Watch, or gets past it. */
function bite(game, foe) {
  const squad = game.squad;
  if (!foe.boss) foe.dead = true;
  if (squad.guard > 0) {
    squad.guard--;
    game.events.push({ t: 'guard', x: foe.x, y: foe.y });
    return;
  }
  const lost = Math.min(squad.n, Math.max(1, Math.round(foe.bite * gateValue(game.stage))));
  squad.n -= lost;
  game.events.push({ t: 'bite', value: lost, x: squad.x, y: SQUAD_Y });
  if (squad.n > 0) return;
  if (game.meta.rally && !game.rallied) {
    game.rallied = true;
    squad.n = Math.max(5, Math.round(game.peak * 0.3));
    // The rally throws back everything close.
    for (const other of game.foes) {
      if (other.boss) other.y = Math.min(other.y, 60);
      else if (other.y > 50) other.dead = true;
    }
    game.events.push({ t: 'rally' });
    return;
  }
  game.phase = 'over';
  game.events.push({ t: 'over' });
}

function moveBoss(game, foe) {
  foe.clock += TICK;
  if (foe.boss === 'brood' && foe.clock >= 2 && foe.y > 0) {
    foe.clock = 0;
    for (let i = -1; i <= 1; i++) addFoe(game, 'runner', clamp(foe.x + i * 5, 2, WIDTH - 2), foe.y + 4);
  }
  if (foe.boss === 'sealed') foe.immune = foe.clock % 7 < 3;
  let speed = foe.speed;
  if (foe.boss === 'undertow') {
    const beat = foe.clock % 6;
    if (beat < 4.6) {
      foe.x = clamp(foe.x + Math.cos(foe.clock * 1.3) * 26 * TICK, 26, WIDTH - 26);
      speed *= 0.5;
    } else speed *= 6;
  }
  return speed;
}

function stepFoes(game) {
  const squad = game.squad;
  const reach = halfWidth(squad.n);
  for (const blast of game.blasts.splice(0)) {
    game.events.push({ t: 'boom', x: blast.x, y: blast.y, r: blast.r });
    for (const foe of game.foes) {
      if (!foe.dead && (foe.x - blast.x) ** 2 + (foe.y - blast.y) ** 2 < (blast.r + foe.r) ** 2) damage(game, foe, blast.dmg);
    }
  }
  const count = game.foes.length; // newcomers wait for the next tick
  for (let i = 0; i < count; i++) {
    const foe = game.foes[i];
    if (foe.dead) continue;
    foe.age += TICK;
    foe.hurt = Math.max(0, foe.hurt - TICK);
    if (foe.burnT > 0) {
      foe.burnT -= TICK;
      damage(game, foe, foe.burn * TICK);
      if (foe.dead) continue;
    }
    let speed = foe.boss ? moveBoss(game, foe) : foe.speed;
    if (foe.slowT > 0) {
      foe.slowT -= TICK;
      speed *= 1 - (foe.boss ? foe.slow / 2 : foe.slow);
    } else foe.slow = 0;
    if (foe.kind === 'runner') foe.x += Math.sin(foe.age * 5 + foe.phase) * 11 * TICK;
    if (foe.kind === 'shade') foe.faded = (foe.age + foe.phase) % 3 < 1.1;
    if (foe.kind === 'raider') {
      for (const tile of game.tiles) {
        if (!tile.gone && tile.side !== game.vaultSide && Math.abs(tile.y - foe.y) < 3.5 && !tile.vault) {
          tile.gone = true;
          game.events.push({ t: 'eat', x: foe.x, y: foe.y });
        }
      }
    }
    foe.y += speed * TICK;
    if (foe.y > CHASE_Y || foe.boss) {
      const turn = foe.boss ? 0.6 : 1.3;
      foe.x += clamp((squad.x - foe.x) * 2, -speed * turn, speed * turn) * TICK;
    }
    foe.x = clamp(foe.x, 2, WIDTH - 2);
    if (foe.boss) {
      foe.y = Math.min(foe.y, SQUAD_Y - foe.r - 2);
      const touching = SQUAD_Y - foe.y < foe.r + 3 && Math.abs(foe.x - squad.x) < reach + foe.r;
      foe.biteClock = Math.max(0, (foe.biteClock ?? 0) - TICK);
      if (touching && foe.biteClock === 0) {
        foe.biteClock = 0.6;
        bite(game, foe);
      }
    } else if (
      (Math.abs(foe.y - SQUAD_Y) < foe.r + 3 && Math.abs(foe.x - squad.x) < reach + foe.r)
      || foe.y > LENGTH + 4
    ) bite(game, foe);
    if (game.phase === 'over') return;
  }
  if (game.foes.some((foe) => foe.dead)) game.foes = game.foes.filter((foe) => !foe.dead);
}

// ---------------------------------------------------------------------------------------------
// The Watch

function fire(game, id, power) {
  const weapon = WEAPONS[id];
  const squad = game.squad;
  const streams = Math.min(squad.n, weapon.streams ?? MAX_STREAMS);
  const reach = halfWidth(squad.n);
  const dmg = (weapon.dmg * game.mods.dmg * power * squad.n) / streams;
  const pellets = weapon.pellets ?? 1;
  for (let i = 0; i < streams; i++) {
    const x = streams === 1 ? squad.x : squad.x - reach + (2 * reach * (i + 0.5)) / streams;
    for (let p = 0; p < pellets; p++) {
      const angle = pellets > 1 ? (p / (pellets - 1) - 0.5) * weapon.spread : 0;
      game.shots.push({
        x, y: SQUAD_Y - 3, vx: Math.sin(angle) * weapon.speed, vy: -Math.cos(angle) * weapon.speed,
        dmg, w: id, pierce: (weapon.pierce ?? 0) + game.mods.pierce,
        life: weapon.range ? weapon.range / weapon.speed : 9, hit: null, dead: false,
      });
    }
  }
  game.events.push({ t: 'shoot', w: id });
}

function strike(game, shot, foe) {
  const weapon = WEAPONS[shot.w];
  let dmg = shot.dmg;
  if (game.mods.crit && random(game) < game.mods.crit) {
    dmg *= 3;
    game.events.push({ t: 'crit', x: foe.x, y: foe.y });
  }
  const plain = !weapon.pierce && !weapon.splash && !weapon.chain && !weapon.burn;
  game.events.push({ t: 'hit', w: shot.w, x: shot.x, y: shot.y });
  const slow = Math.min(0.75, (weapon.slow ?? 0) + game.mods.chill);
  if (slow) {
    foe.slow = Math.max(foe.slow, slow);
    foe.slowT = 2.5;
  }
  if (weapon.burn) {
    foe.burn = Math.max(foe.burn, (shot.dmg * weapon.burn) / 3);
    foe.burnT = 3;
  }
  const radius = Math.max(weapon.splash ?? 0, game.mods.blast);
  if (radius) {
    const share = weapon.splash ? dmg : dmg * 0.25;
    if (weapon.splash) game.events.push({ t: 'boom', x: foe.x, y: foe.y, r: radius });
    for (const other of game.foes) {
      if (other !== foe && !other.dead && (other.x - foe.x) ** 2 + (other.y - foe.y) ** 2 < (radius + other.r) ** 2) {
        damage(game, other, share);
      }
    }
  }
  if (weapon.chain) {
    const near = game.foes
      .filter((other) => other !== foe && !other.dead && !other.faded && (other.x - foe.x) ** 2 + (other.y - foe.y) ** 2 < 16 * 16)
      .sort((a, b) => (a.x - foe.x) ** 2 + (a.y - foe.y) ** 2 - (b.x - foe.x) ** 2 - (b.y - foe.y) ** 2)
      .slice(0, weapon.chain);
    if (near.length) game.events.push({ t: 'zap', points: [foe, ...near].map((each) => ({ x: each.x, y: each.y })) });
    for (const other of near) damage(game, other, dmg * 0.7);
  }
  damage(game, foe, foe.armoured && plain ? dmg * 0.3 : dmg);
  if (shot.pierce > 0) {
    shot.pierce--;
    (shot.hit ??= []).push(foe.id);
  } else shot.dead = true;
}

function stepShots(game) {
  const vault = game.vault;
  for (const shot of game.shots) {
    const before = shot.y;
    shot.x += shot.vx * TICK;
    shot.y += shot.vy * TICK;
    shot.life -= TICK;
    if (shot.life <= 0 || shot.y < -4 || shot.x < 0 || shot.x > WIDTH) shot.dead = true;
    if (vault && before > VAULT_Y && shot.y <= VAULT_Y && inRail(shot.x, vault.side)) {
      shot.dead = true;
      vault.hp -= shot.dmg * game.mods.vault;
      game.events.push({ t: 'chip', x: shot.x, y: VAULT_Y });
      if (vault.hp <= 0) breakVault(game);
      continue;
    }
    if (shot.dead) continue;
    for (const foe of game.foes) {
      if (foe.dead || foe.faded) continue;
      const dy = foe.y - shot.y;
      if (dy > 12 || dy < -12) continue;
      const dx = foe.x - shot.x;
      const touch = foe.r + 0.9;
      if (dx * dx + dy * dy > touch * touch || shot.hit?.includes(foe.id)) continue;
      strike(game, shot, foe);
      if (shot.dead) break;
    }
  }
  game.shots = game.shots.filter((shot) => !shot.dead);
}

function breakVault(game) {
  const vault = game.vault;
  if (!vault) return;
  vault.tiles.forEach((tile, i) => {
    game.tiles.push({ id: game.nextId++, side: vault.side, y: VAULT_Y - 4 - i * 9, kind: tile.kind, value: tile.value, vault: true, gone: false });
  });
  game.vault = null;
  game.vaultRest = VAULT_REST;
  game.vaults++;
  game.vaultsThisStage++;
  game.events.push({ t: 'vault', side: vault.side });
}

function stepTiles(game) {
  const squad = game.squad;
  game.tileClock += TICK;
  if (game.tileClock >= TILE_EVERY) {
    game.tileClock -= TILE_EVERY;
    const value = Math.max(1, Math.round(gateValue(game.stage) * game.mods.gate));
    game.tiles.push({ id: game.nextId++, side: -game.vaultSide, y: 0, kind: 'troops', value, vault: false, gone: false });
  }
  if (!game.vault) {
    game.vaultRest -= TICK;
    if (game.vaultRest <= 0) newVault(game);
  }
  const reach = game.mods.reach + halfWidth(squad.n) * 0.5;
  for (const tile of game.tiles) {
    if (tile.gone) continue;
    tile.y += TILE_SPEED * TICK;
    if (tile.y < SQUAD_Y - 1) continue;
    const near = tile.side < 0 ? squad.x <= reach : squad.x >= WIDTH - reach;
    if (near) {
      tile.gone = true;
      if (tile.kind === 'troops') gain(game, tile.value, railX(tile.side), SQUAD_Y);
      else if (tile.kind === 'coins') {
        game.coins += tile.value * game.mods.coin;
        game.events.push({ t: 'pearls', value: Math.round(tile.value * game.mods.coin), x: railX(tile.side), y: SQUAD_Y });
      } else {
        game.picks++;
        game.events.push({ t: 'relic' });
      }
    } else if (tile.y > SQUAD_Y + 8) tile.gone = true;
  }
  game.tiles = game.tiles.filter((tile) => !tile.gone);
}

// ---------------------------------------------------------------------------------------------
// Cards

function deal(game) {
  const pool = Object.keys(CARDS).filter((id) => {
    if (CARDS[id].max && game.taken[id] >= CARDS[id].max) return false;
    if (id === 'sidearm') return game.sidearm ? game.sidearm.power < 1 : game.unlocked.some((w) => w !== game.weapon);
    return true;
  });
  const cards = [];
  while (cards.length < 3 && pool.length) {
    const id = pool.splice(Math.floor(random(game) * pool.length), 1)[0];
    const card = { id, name: CARDS[id].name, text: CARDS[id].text, icon: CARDS[id].icon, level: game.taken[id] + 1 };
    if (id === 'sidearm') {
      if (game.sidearm) {
        card.name = `${WEAPONS[game.sidearm.id].name} drill`;
        card.text = 'The sidearm hits 25% harder';
      } else {
        const others = game.unlocked.filter((w) => w !== game.weapon);
        card.weapon = others[Math.floor(random(game) * others.length)];
        card.name = `Sidearm: ${WEAPONS[card.weapon].name}`;
        card.text = 'A second weapon, at half strength';
      }
    }
    cards.push(card);
  }
  game.cards = cards;
  game.phase = 'pick';
}

export function choose(game, index) {
  const card = game.phase === 'pick' ? game.cards[index] : null;
  if (!card) return;
  game.events = [];
  game.taken[card.id]++;
  if (card.id === 'sidearm') {
    if (game.sidearm) game.sidearm.power += 0.25;
    else game.sidearm = { id: card.weapon, power: 0.5 };
  }
  refresh(game);
  if (card.id === 'recruits') gain(game, Math.round(8 * gateValue(game.stage) * game.mods.gate), game.squad.x, SQUAD_Y);
  if (card.id === 'guard') game.squad.guard += 6;
  game.events.push({ t: 'card', id: card.id });
  game.cards = null;
  game.picks--;
  if (game.picks > 0) return deal(game);
  game.phase = 'fight';
  if (game.stageDone) startStage(game, game.stage + 1);
}

// ---------------------------------------------------------------------------------------------

export function step(game, input = {}) {
  game.events = [];
  if (game.phase !== 'fight') return;
  game.time += TICK;
  const squad = game.squad;
  if (Number.isFinite(input.target)) {
    const reach = game.mods.speed * TICK;
    squad.x = clamp(squad.x + clamp(input.target - squad.x, -reach, reach), 4, WIDTH - 4);
  }

  spawn(game);
  const slots = [[game.weapon, 1], game.sidearm ? [game.sidearm.id, game.sidearm.power] : null];
  slots.forEach((slot, i) => {
    if (!slot) return;
    game.cooldown[i] -= TICK;
    if (game.cooldown[i] <= 0) {
      game.cooldown[i] += 1 / (WEAPONS[slot[0]].rate * game.mods.rate);
      fire(game, slot[0], slot[1]);
    }
  });
  stepShots(game);
  stepFoes(game);
  if (game.phase === 'over') return;
  stepTiles(game);

  if (!game.stageDone && game.queue === 0 && !game.bossDue && game.foes.length === 0) {
    game.stageDone = true;
    game.picks++;
    game.coins += (5 + 2 * game.stage) * game.mods.coin;
    game.events.push({ t: 'clear', stage: game.stage });
  }
  if (game.picks > 0) deal(game);
}

/** What a finished (or abandoned) run comes to. */
export function summary(game) {
  return {
    stage: game.stage, kills: game.kills, bosses: game.bosses, vaults: game.vaults,
    peak: game.peak, pearls: Math.floor(game.coins), dread: game.dread, seen: Object.keys(game.seen),
  };
}
