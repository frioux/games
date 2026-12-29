// The rules of Causeway, with no drawing and no clock of their own.
//
//   game = createGame({ seed, weapon, weapons, meta, works, flame, start })
//   step(game, { target })   one tick; target is where on the causeway the Watch is heading (0..100)
//   choose(game, index)      takes one of game.cards, whenever there are any
//
// The march does not wait for a card to be taken, and an offer never lapses. Picks earned in the meantime
// queue in game.picks, and the next three are dealt as soon as one is taken.
//
// The causeway is WIDTH wide and LENGTH long. The Murk comes from y = 0; the Watch stands at SQUAD_Y.
// A rail runs down each edge: lanterns slide down one, and a sealed sea chest sits on the other.
import { WEAPONS, FOES, BOSSES, CARDS, PEARL_GROWTH, wardenShare } from './content.js';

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
const BITE_SHARE = 0.01; // the least one bite takes: this share of the Watch at its largest, so a Watch that is losing does not lose ever more slowly
const EASY = 0.05; // a stage held with no more than this share of the Watch lost was no trouble
const LUNGE = 0.85; // a boss right at the Watch follows it sideways at this share of the Watch's own pace
const BOSS_BITES = 0.4; // seconds between a boss's bites
const WARDEN_SPEED = 26;
export const WARDEN_Y = SQUAD_Y - 9; // wardens patrol a little ahead of the Watch
const SPOILS = 4; // cards the player picks after marching past the early stages; the rest come from this list, in turn
const SEASONED = ['keen', 'swift', 'bounty', 'crit', 'keen', 'pierce', 'swift', 'blast', 'keen', 'reap', 'sapper', 'plunder'];
const HARDEN = 1.5; // and how much tougher the Murk gets each stage, beyond the Watch's own growth

/**
 * The size of Watch a stage is built for. It climbs steeply at first, when a lantern is one keeper,
 * and settles to about an eighth more each stage.
 */
export const expected = (stage) => 5 * stage ** 1.6 * 1.07 ** stage;
/** The Murk arriving each second. */
export const spawnRate = (stage) => Math.min(30, 4 + 0.9 * stage);
export const hordeSize = (stage) => Math.min(600, 60 + 16 * stage);
/** Base health of the Murk on a stage: what a Watch of the expected size can just about hold. */
export const foeHp = (stage) => (expected(stage) * 3.2 * TOUGH * HARDEN ** (stage - 1)) / spawnRate(stage);
/** How many thousandfolds tougher the Murk is than on the first stage. The view paints each rank its own colour. */
export const rank = (stage) => Math.floor(Math.log(foeHp(stage) / foeHp(1)) / Math.log(1000) + 1e-9);
/** What pearls are worth on a stage: they grow as the Murk does. */
export const pay = (stage) => PEARL_GROWTH ** (stage - 1);
/** How many stages further a Watch this many times stronger can expect to get. */
export const stagesWorth = (power) => Math.log(power) / Math.log(HARDEN * 1.07);
/** The stage a run may start on, given how far the last one went without trouble. */
export const marchTo = (breeze) => Math.max(1, breeze - Math.min(6, Math.ceil(breeze * 0.2)));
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

export function createGame({ seed = 1, weapon = 'bow', weapons = ['bow'], meta = {}, works = {}, flame = 1, start = 1 } = {}) {
  const game = {
    seed: seed | 0,
    flame, // what the beacon multiplies every keeper gained by
    start,
    meta: { recruits: 0, edge: 0, drill: 0, quarter: 0, sapper: 0, bounty: 0, vanguard: 0, rally: 0, ...meta },
    wardens: works.wardens ?? 0,
    wardenPower: wardenShare(works.drill ?? 0),
    wardenCool: [],
    breeze: start - 1, // the last stage, in an unbroken run from the start, held without trouble
    breezing: true,
    stageLost: 0, // keepers lost this stage, and how many there were when it began
    stageN: 0,
    unlocked: weapons,
    weapon,
    sidearm: null, // { id, power }
    cards: null, // the three on offer, until one is taken
    taken: Object.fromEntries(Object.keys(CARDS).map((id) => [id, 0])),
    phase: 'fight', // 'fight' | 'over'
    stage: 0,
    picks: 0, // card picks owed, the one on offer included
    time: 0,
    squad: { x: WIDTH / 2, n: 5, guard: 0 },
    peak: 0,
    crest: 0, // the largest the Watch has been since it last rallied: bites are measured against this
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
  refresh(game);
  // A Watch that marches past the early stages arrives as large as they would have made it.
  const grown = start > 1 ? (expected(start) / expected(1)) * game.mods.gate : 1;
  game.squad.n = Math.round((5 + 2 * game.meta.recruits) * flame * grown);
  game.peak = game.squad.n;
  // It is paid for the stages it passed, and has picked up most of their cards on the way.
  for (let stage = 1; stage < start; stage++) game.coins += (5 + 0.1 * hordeSize(stage)) * pay(stage) * game.mods.coin;
  game.picks = Math.min(SPOILS, start - 1);
  for (let i = 0; i < start - 1 - game.picks; i++) {
    const id = SEASONED[i % SEASONED.length];
    game.taken[CARDS[id].max && game.taken[id] >= CARDS[id].max ? 'keen' : id]++;
  }
  refresh(game);
  startStage(game, start);
  return game;
}

/** Works out every multiplier from the pearls spent and the cards taken. */
function refresh(game) {
  const { meta, taken } = game;
  game.mods = {
    dmg: 1.08 ** meta.edge * (1 + 0.25 * taken.keen),
    rate: (1 + 0.05 * meta.drill) * (1 + 0.12 * taken.swift),
    vault: (1 + 0.25 * meta.sapper) * (1 + 0.6 * taken.sapper),
    gate: 1.08 ** meta.quarter * (1 + 0.25 * taken.bounty),
    coin: 1.1 ** meta.bounty * (1 + 0.3 * taken.plunder),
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
  game.queue = hordeSize(stage);
  game.spawnOwed = 0;
  game.bossDue = isBossStage(stage);
  game.boss = null;
  game.squad.guard = game.mods.guard;
  game.stageLost = 0;
  game.stageN = game.squad.n;
  game.vaultsThisStage = 0;
  // After every boss the rails change sides.
  if (stage > 1 && (stage - 1) % 5 === 0) {
    game.vaultSide = -game.vaultSide;
    game.vault = null;
  }
  if (!game.vault) newVault(game);
  game.events.push({ t: 'stage', stage, boss: game.bossDue });
  if (stage > 1 && rank(stage) > rank(stage - 1)) game.events.push({ t: 'rank', rank: rank(stage) });
}

/** Keepers in one lantern, as this Watch counts them. */
const lantern = (game) => Math.max(1, Math.round(gateValue(game.stage) * game.mods.gate * game.flame));

function newVault(game) {
  const stage = game.stage;
  const hp = foeHp(stage) * spawnRate(stage) * 8 * 2 ** game.vaultsThisStage;
  const roll = random(game);
  const prize = roll < 0.1 ? 'relic' : roll < 0.3 ? 'coins' : 'troops';
  let tiles;
  if (prize === 'relic') tiles = [{ kind: 'relic', value: 1 }];
  else if (prize === 'coins') tiles = Array.from({ length: VAULT_TILES }, () => ({ kind: 'coins', value: 5 * pay(stage) }));
  else {
    const value = lantern(game) * 3;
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
  const hp = base.hp * foeHp(game.stage) * (extra?.hpScale ?? 1);
  const foe = {
    id: game.nextId++, kind, x, y, r: base.r, hp, max: hp,
    speed: base.speed * Math.min(1.5, 1 + 0.012 * game.stage), rank: rank(game.stage),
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
  // A causeway swept nearly clean fills up three times as fast, so a Watch far too strong for a stage is soon past it.
  if (game.queue > 0 && game.foes.length < MAX_ALIVE) game.spawnOwed += rate * TICK * (game.foes.length < rate ? 3 : 1);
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
  game.coins += foe.coin * pay(game.stage) * game.mods.coin;
  game.events.push({ t: 'kill', kind: foe.kind, x: foe.x, y: foe.y, r: foe.r, rank: foe.rank, boss: foe.boss !== null });
  if (foe.kind === 'clot') {
    for (let i = -1; i <= 1; i++) addFoe(game, 'mite', clamp(foe.x + i * 2.5, 2, WIDTH - 2), foe.y - 1);
  }
  if (foe.kind === 'bloat') game.blasts.push({ x: foe.x, y: foe.y, r: 9, dmg: 4 * foeHp(game.stage) });
  if (foe.boss) {
    game.bosses++;
    game.boss = null;
    game.coins += 25 * pay(game.stage) * game.mods.coin;
    game.events.push({ t: 'bossdown', id: foe.boss });
  }
  if (game.mods.reapEvery && ++game.reaped >= game.mods.reapEvery) {
    game.reaped = 0;
    gain(game, lantern(game), foe.x, foe.y);
  }
}

function gain(game, amount, x, y) {
  game.squad.n += amount;
  game.peak = Math.max(game.peak, game.squad.n);
  game.crest = Math.max(game.crest, game.squad.n);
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
  game.crest = Math.max(game.crest, squad.n);
  // A Watch that has been worn down is bitten harder still (at half its crest, twice as hard), so one that is losing is soon lost.
  const rout = game.crest / squad.n;
  const lost = Math.min(squad.n, Math.max(1, Math.round(foe.bite * Math.max(gateValue(game.stage) * game.flame, game.crest * BITE_SHARE * rout))));
  squad.n -= lost;
  game.stageLost += lost;
  game.events.push({ t: 'bite', value: lost, x: squad.x, y: SQUAD_Y });
  if (squad.n > 0) return;
  if (game.meta.rally && !game.rallied) {
    game.rallied = true;
    squad.n = Math.max(5, Math.round(game.peak * 0.3));
    game.crest = squad.n; // a rallied Watch is measured afresh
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
      // It only drifts while it is still far off: close to, it is after the Watch.
      if (foe.y <= CHASE_Y) foe.x = clamp(foe.x + Math.cos(foe.clock * 1.3) * 26 * TICK, 26, WIDTH - 26);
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
    let slowed = 1;
    if (foe.slowT > 0) {
      foe.slowT -= TICK;
      slowed = 1 - (foe.boss ? foe.slow / 2 : foe.slow);
      speed *= slowed;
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
    if (foe.boss) {
      // A boss lumbers after the Watch from afar, but the closer it gets the harder it lunges:
      // once it is all the way there, the Watch can barely get out from under it.
      const near = clamp((foe.y - CHASE_Y) / (SQUAD_Y - foe.r - 2 - CHASE_Y), 0, 1) ** 2;
      const pace = Math.max(speed * 0.6, near * game.mods.speed * LUNGE * slowed);
      foe.x += clamp((squad.x - foe.x) * (2 + 10 * near), -pace, pace) * TICK;
    } else if (foe.y > CHASE_Y) {
      foe.x += clamp((squad.x - foe.x) * 2, -speed * 1.3, speed * 1.3) * TICK;
    }
    foe.x = clamp(foe.x, 2, WIDTH - 2);
    if (foe.boss) {
      foe.y = Math.min(foe.y, SQUAD_Y - foe.r - 2);
      const touching = SQUAD_Y - foe.y < foe.r + 3 && Math.abs(foe.x - squad.x) < reach + foe.r;
      foe.biteClock = Math.max(0, (foe.biteClock ?? 0) - TICK);
      if (touching && foe.biteClock === 0) {
        foe.biteClock = BOSS_BITES;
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

/** One volley: from the whole Watch, or from a warden standing at wardenAt, who shoots a share of the Watch's strength. */
function fire(game, id, power, wardenAt = null) {
  const weapon = WEAPONS[id];
  const squad = game.squad;
  const lone = wardenAt !== null;
  const streams = lone ? 1 : Math.min(squad.n, weapon.streams ?? MAX_STREAMS);
  const reach = halfWidth(squad.n);
  const centre = lone ? wardenAt : squad.x;
  const dmg = (weapon.dmg * game.mods.dmg * power * squad.n) / streams;
  const pellets = weapon.pellets ?? 1;
  for (let i = 0; i < streams; i++) {
    const x = streams === 1 ? centre : centre - reach + (2 * reach * (i + 0.5)) / streams;
    for (let p = 0; p < pellets; p++) {
      const angle = pellets > 1 ? (p / (pellets - 1) - 0.5) * weapon.spread : 0;
      game.shots.push({
        x, y: (lone ? WARDEN_Y : SQUAD_Y) - 3, vx: Math.sin(angle) * weapon.speed, vy: -Math.cos(angle) * weapon.speed,
        dmg, w: id, pierce: (weapon.pierce ?? 0) + game.mods.pierce,
        life: weapon.range ? weapon.range / weapon.speed : 9, hit: null, dead: false,
      });
    }
  }
  if (!lone) game.events.push({ t: 'shoot', w: id });
}

/** Where warden i stands: they pace from rail to rail, evenly apart. */
export function wardenX(game, i) {
  const span = WIDTH - 16;
  const t = ((game.time * WARDEN_SPEED) / span + (2 * i) / game.wardens) % 2;
  return 8 + span * (t < 1 ? t : 2 - t);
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
    const value = lantern(game);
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
        game.events.push({ t: 'pearls', value: tile.value * game.mods.coin, x: railX(tile.side), y: SQUAD_Y });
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
}

export function choose(game, index) {
  const card = game.phase === 'fight' ? game.cards?.[index] : null;
  if (!card) return;
  game.events = [];
  game.taken[card.id]++;
  if (card.id === 'sidearm') {
    if (game.sidearm) game.sidearm.power += 0.25;
    else game.sidearm = { id: card.weapon, power: 0.5 };
  }
  refresh(game);
  if (card.id === 'recruits') gain(game, 8 * lantern(game), game.squad.x, SQUAD_Y);
  if (card.id === 'guard') game.squad.guard += 6;
  game.events.push({ t: 'card', id: card.id });
  game.cards = null;
  game.picks--;
  if (game.picks > 0) deal(game);
}

/** Gets a run kept by an older version going again, which stopped the march for its cards. */
export function unpick(game) {
  game.phase = 'fight';
  if (game.stageDone) startStage(game, game.stage + 1);
  delete game.stageDone;
  delete game.spoils;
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
  for (let i = 0; i < game.wardens; i++) {
    game.wardenCool[i] = (game.wardenCool[i] ?? i / game.wardens / WEAPONS[game.weapon].rate) - TICK;
    if (game.wardenCool[i] <= 0) {
      game.wardenCool[i] += 1 / (WEAPONS[game.weapon].rate * game.mods.rate);
      fire(game, game.weapon, game.wardenPower, wardenX(game, i));
    }
  }
  stepShots(game);
  stepFoes(game);
  if (game.phase === 'over') return;
  stepTiles(game);

  if (game.queue === 0 && !game.bossDue && game.foes.length === 0) {
    game.picks++;
    game.coins += 5 * pay(game.stage) * game.mods.coin;
    if (game.breezing && game.stageLost <= game.stageN * EASY) game.breeze = game.stage;
    else game.breezing = false;
    game.events.push({ t: 'clear', stage: game.stage });
    startStage(game, game.stage + 1);
  }
  if (game.picks > 0 && !game.cards) deal(game);
}

/** What a finished (or abandoned) run comes to. */
export function summary(game) {
  return {
    stage: game.stage, kills: game.kills, bosses: game.bosses, vaults: game.vaults,
    peak: game.peak, pearls: Math.floor(game.coins), seen: Object.keys(game.seen),
    breeze: game.breeze, start: game.start, time: game.time,
  };
}
