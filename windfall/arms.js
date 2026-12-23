// Windfall: everything the hero attacks with. Damage and what charms make of it, the ten weapons, their
// Surges, and what outlives an attack: shots, gourds, mines, fire, stars, friends.
// The contract for the state these functions change is at the top of engine.js.

import { depthOf, DT, emit, grown, hasSet, level, owes, toughness } from './common.js';
import { CREATURES, FLOW, WEAPONS } from './content.js';
import { addEnemy, pokeCamp, telegraph } from './foes.js';
import { randInt, random } from './gen.js';
import { addStreak, drop, gainFlow, gainSurge, heal } from './hero.js';
import { circleFree, clamp, clearPath, dist, inLine, moveCircle, tileAt, unit } from './terrain.js';

const TAU = Math.PI * 2;
export const MAX_ENEMIES = 32;
const MAX_SHOTS = 130;
const LEAN = 0.7;
// The other hand is not quite as strong.
const OFFHAND = 0.7;
const BEAM_TICK = 0.16;
// How hot the Sun Lens must be before it burns up shots and its victims burst.
const HOT = 0.6;
// Attacks from the hands themselves, which set off charms that care about hits.
const DIRECT = new Set(['weapon', 'gourd', 'meteor', 'bloom', 'beam', 'comet', 'surge']);

// ---------------------------------------------------------------- damage

function damageMultiplier(s) {
  const h = s.hero;
  return 1 + 0.25 * level(s, 'heavy') + 0.5 * level(s, 'glass') + 0.5 * level(s, 'sunforged') + 0.6 * h.momentum
    + (h.flying ? 0.5 * level(s, 'skyborn') : 0) + (h.focus > 0 ? 0.4 : 0) + (owes(s, 'brittle') ? 0.6 : 0)
    + (level(s, 'berserk') && h.hp <= 2 ? 0.5 : 0) + (level(s, 'purse') ? Math.min(0.5, h.motes / 300) : 0);
}

const haste = (s) => 1 + 0.2 * level(s, 'quickhands') + 0.3 * level(s, 'sunforged') + FLOW[s.hero.flowTier].haste
  + (owes(s, 'fever') ? 0.4 : 0) + (level(s, 'berserk') && s.hero.hp <= 2 ? 0.3 : 0) + (s.hero.encore > 0 ? 1 : 0)
  + (s.progress.trial === 'frenzy' ? 0.3 : 0);

// Seconds until a keeper starts to tire and takes ever more damage, so no fight drags on.
export const TIRES = 75;

// (sx,sy) is where the blow comes from, which matters to armour. Burning ticks skip crits and armour.
export function damageEnemy(s, e, base, sx, sy, source) {
  if (e.dead || e.buried || e.guard > 0) return;
  if (e.asleep) pokeCamp(s, e.camp);
  let amount = base * damageMultiplier(s);
  let crit = false;
  if (source !== 'burn') {
    if (random(s) < 0.15 * level(s, 'keeneye')) {
      crit = true;
      amount *= hasSet(s, 'fang') ? 3 : 2;
    }
    if (e.kind === 'shellback' && e.frozen <= 0) {
      const from = unit(sx - e.x, sy - e.y);
      if (from.x * e.facing.x + from.y * e.facing.y > 0.35) amount *= 0.45;
    }
  }
  if ((e.slowed > 0 || e.frozen > 0) && hasSet(s, 'frost')) amount *= 1.4;
  if (e.mode === 'stunned') amount *= 1.75;
  if (e.boss) amount *= 1 + Math.max(0, e.age - TIRES) / 30;
  e.flash = 0.12;
  if (e.shield > 0) {
    const soaked = Math.min(e.shield, amount);
    e.shield -= soaked;
    e.hp -= amount - soaked;
  } else {
    e.hp -= amount;
  }
  const killed = e.hp <= 1e-6;
  emit(s, 'hit', { id: e.id, x: e.x, y: e.y, amount: Math.max(1, Math.round(amount)), crit, killed, source });
  if (DIRECT.has(source)) {
    onHit(s, e);
    if (s.progress.trial === 'toss' && !e.dead) knock(s, e, s.hero.x, s.hero.y, 19, true);
  }
  if (e.dead) return;
  if (e.boss) {
    // A long fight keeps the flow going as well as a crowd would.
    gainFlow(s, Math.min(3, (amount / e.maxHp) * 130));
    if (source !== 'surge') gainSurge(s, Math.min(4, (amount / e.maxHp) * 260));
    if (!killed && e.phase < 3 && e.hp < e.maxHp * (1 - e.phase / 3)) nextPhase(s, e, e.phase + 1);
  }
  if (killed) kill(s, e, source);
}

function nextPhase(s, e, phase) {
  Object.assign(e, { phase, guard: 1.2, mode: 'recover', t: 1.2, cool: 0.4, count: 0 });
  s.telegraphs = s.telegraphs.filter((t) => t.owner !== e.id);
  s.rays = s.rays.filter((r) => r.owner !== e.id);
  for (const b of s.shots) if (b.hostile) b.gone = true;
  emit(s, 'bossPhase', { id: e.id, kind: e.kind, phase });
}

// What the hero's own blows set off.
function onHit(s, e) {
  s.hits++;
  if (level(s, 'kindle')) ignite(s, e);
  if (level(s, 'frostbite')) {
    if (level(s, 'rime') && e.slowed > 0 && !e.boss && ++e.chill >= 6) freeze(s, e, 1.5);
    e.slowed = 1 + 0.5 * level(s, 'frostbite');
  }
  const spark = level(s, 'conductor');
  if (spark && s.hits % 8 === 0) {
    const struck = [];
    let from = { x: e.x, y: e.y - 6 };
    for (let at = e, i = 0; at && i < 2 + spark; i++) {
      struck.push(at.id);
      const here = { x: at.x, y: at.y };
      zap(s, from, at, grown(s, 5 + 2 * spark));
      from = here;
      at = nearest(s, from.x, from.y, 3.5, struck);
    }
  }
  if (level(s, 'ricochet') && s.hits % 3 === 0) {
    const other = nearest(s, e.x, e.y, 6, [e.id]);
    if (other) fireShot(s, 'splinter', e.x, e.y, Math.atan2(other.y - e.y, other.x - e.x), 13, { damage: grown(s, 4), range: 8, hitIds: [e.id], source: 'splinter' });
  }
}

function ignite(s, e) {
  e.burning = 2.4;
  e.burnPower = Math.max(1, level(s, 'kindle'));
}

// A burning foe takes a tick of damage, and with Wildfire passes the fire on.
export function burnTick(s, e) {
  if (level(s, 'wildfire')) {
    const other = s.enemies.find((o) => !o.dead && !o.asleep && o.burning <= 0 && dist(o, e) < 1.6 + e.r);
    if (other) ignite(s, other);
  }
  damageEnemy(s, e, grown(s, 0.9 * e.burnPower) * (hasSet(s, 'ember') ? 3 : 1), e.x, e.y, 'burn');
}

export function freeze(s, e, seconds) {
  if (e.boss) {
    e.slowed = Math.max(e.slowed, seconds);
    return;
  }
  if (e.thaw > 0 || e.buried) return;
  if (e.asleep) pokeCamp(s, e.camp);
  e.frozen = seconds;
  e.chill = 0;
  e.thaw = seconds + 2.5;
  halt(s, e);
  emit(s, 'freeze', { id: e.id, x: e.x, y: e.y });
}

export function stun(s, e, seconds) {
  if (e.boss) return;
  e.stun = Math.max(e.stun, seconds);
  halt(s, e);
}

// Break off whatever attack a foe was in the middle of.
function halt(s, e) {
  e.mode = 'chase';
  e.cool = Math.max(e.cool, 0.5);
  s.telegraphs = s.telegraphs.filter((t) => t.owner !== e.id);
  s.rays = s.rays.filter((r) => r.owner !== e.id);
}

// Charm lightning from one point to a foe.
export function zap(s, from, e, damage) {
  emit(s, 'lightning', { points: [{ x: from.x, y: from.y }, { x: e.x, y: e.y }] });
  const { x, y } = from;
  damageEnemy(s, e, damage, x, y, 'bolt');
  if (e.dead || !hasSet(s, 'spark')) return;
  stun(s, e, 0.5);
  damageEnemy(s, e, damage, x, y, 'bolt');
}

export function kill(s, e, source) {
  const h = s.hero;
  e.hp = 0;
  e.dead = true;
  emit(s, 'enemyDie', { id: e.id, kind: e.kind, x: e.x, y: e.y, elite: e.elite, boss: e.boss, source });
  s.stats.kills++;
  s.telegraphs = s.telegraphs.filter((t) => t.owner !== e.id);
  s.rays = s.rays.filter((r) => r.owner !== e.id);
  if (level(s, 'leech') && ++h.leech >= 20) {
    h.leech = 0;
    heal(s, 1);
  }
  const spot = circleFree(s.map, e.x, e.y, 0.2, false) ? e : h.lastGround;
  addStreak(s);
  if (e.boss) {
    fellBoss(s, e, spot);
    return;
  }
  const c = CREATURES[e.kind];
  // The deeper camps are bigger, so each foe counts for less.
  gainFlow(s, (2 + c.cost * 1.1) / (1 + depthOf(s) * 0.07) + (e.elite ? 10 : 0));
  gainSurge(s, (1.4 + c.cost * 1.3) / (1 + depthOf(s) * 0.05) + (e.elite ? 12 : 0));
  if (hasSet(s, 'sky')) h.airLeft = Math.min(h.airMax, h.airLeft + 0.6);
  // An elite carries a lucky chest; now and then anything else drops a plain one.
  if (e.elite) drop(s, 'chest', spot.x, spot.y, 2);
  else if (c.from < 99 && random(s) < 0.01 * (level(s, 'leaf') ? 3 : 1)) drop(s, 'chest', spot.x, spot.y, 1);
  const worth = e.elite ? 10 : c.cost > 1 ? Math.ceil(c.cost / 2) : random(s) < 0.6 ? 1 : 0;
  const pay = Math.floor((worth * FLOW[h.flowTier].motes) / (e.elite ? 1 : 1 + depthOf(s) * 0.13) + random(s) * 0.99);
  if (worth && pay) drop(s, 'mote', spot.x, spot.y, pay);
  if (!owes(s, 'dryspell') && random(s) < 0.012 * (h.hp <= 2 ? 2 : 1) * (h.flowTier >= 3 ? 2 : 1)) drop(s, 'heart', spot.x, spot.y, 1);

  // Young born of a foe felled over open sky start where it was thrown from.
  const nest = spot === e ? e : e.home ?? spot;
  if (e.kind === 'splitter') {
    const count = e.elite ? 4 : 2;
    for (let i = 0; i < count; i++) spill(s, 'splitling', nest, i, count);
  }
  if (e.twists.includes('splitting')) for (let i = 0; i < 3; i++) spill(s, e.kind, nest, i, 3);
  if (e.twists.includes('bursting')) telegraph(s, { shape: 'ring', attack: 'deathring', owner: -e.id, by: e.kind, x: e.x, y: e.y, r: 2, inner: 0.4, dur: 0.7 });
  // Fell a powder puff among its friends.
  if (e.kind === 'puff' && source !== 'spent') s.fuses.push({ x: e.x, y: e.y, left: 0.16, r: 1.9, damage: 9 * toughness(s) ** 0.8, kind: 'burst' });

  if (s.progress.trial === 'powder') telegraph(s, { shape: 'circle', attack: 'burst', owner: -e.id, by: 'puff', x: e.x, y: e.y, r: 1.7, dur: 0.6 });

  const keg = level(s, 'powder');
  if (keg) s.fuses.push({ x: e.x, y: e.y, left: 0.12, r: 1.3 + 0.35 * keg, damage: grown(s, 2 + 4 * keg), kind: 'powder' });
  if (level(s, 'wildfire') && e.burning > 0) {
    for (const o of s.enemies) if (!o.dead && !o.asleep && dist(o, e) < 2.8) ignite(s, o);
    emit(s, 'explode', { x: e.x, y: e.y, r: 1.2, kind: 'fire' });
  }
  if (level(s, 'shatter') && (e.slowed > 0 || e.frozen > 0)) {
    for (let i = 0; i < 6; i++) fireShot(s, 'shard', e.x, e.y, (i / 6) * TAU + e.id, 11, { damage: grown(s, 5), pierce: 1, range: 4.5, hitIds: [e.id], source: 'shard' });
  }
  if (source !== 'bee') for (let i = 0; i < level(s, 'hive'); i++) fireShot(s, 'bee', e.x, e.y, random(s) * TAU, 7, { damage: grown(s, 5), range: 26, source: 'bee' });
}

function fellBoss(s, e, spot) {
  gainFlow(s, 40);
  for (let i = 0; i < 10; i++) drop(s, 'mote', spot.x + random(s) - 0.5, spot.y + random(s) - 0.5, 3);
  const twin = s.enemies.find((o) => o.boss && !o.dead);
  if (twin) {
    // Left alone, the other one loses its temper.
    nextPhase(s, twin, 3);
    return;
  }
  // The rest scatter with it.
  s.spawns = [];
  for (const other of s.enemies) {
    if (other.dead) continue;
    other.dead = true;
    emit(s, 'enemyDie', { id: other.id, kind: other.kind, x: other.x, y: other.y, elite: false, boss: false, source: 'fled' });
  }
  for (const b of s.shots) if (b.hostile) b.gone = true;
  s.telegraphs = [];
  s.rays = [];
}

// Children of a burst creature, thrown outward from where it stood.
function spill(s, kind, from, i, n) {
  if (s.enemies.length >= MAX_ENEMIES + 8) return;
  const a = (i / n) * TAU;
  const child = addEnemy(s, kind, from.x, from.y, { kx: Math.cos(a) * 6, ky: Math.sin(a) * 6, cool: 0.8 });
  emit(s, 'spawn', { id: child.id, kind, x: child.x, y: child.y, elite: false });
}

// Push a foe away from a point. `far` throws it off its feet: it may go over the edge, or into a rock.
export function knock(s, e, fromX, fromY, force, far = false) {
  if (e.boss) return;
  const d = unit(e.x - fromX, e.y - fromY);
  const f = e.elite ? force * 0.55 : force;
  e.kx = d.x * f;
  e.ky = d.y * f;
  if (far && !e.flying) {
    if (!e.thrown) e.home = { x: e.x, y: e.y };
    e.thrown = true;
  }
  if (e.asleep) pokeCamp(s, e.camp);
}

// Hurt every foe in a circle. A hard enough `push` throws them.
export function blast(s, x, y, radius, damage, kind, push) {
  emit(s, 'explode', { x, y, r: radius, kind });
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || Math.hypot(e.x - x, e.y - y) > radius + e.r) continue;
    if (push) knock(s, e, x, y, push, push >= 12);
    if (kind === 'meteor') ignite(s, e);
    damageEnemy(s, e, damage, x, y, kind);
  }
}

// Blasts with a moment's delay, so a chain of them ripples.
export function updateFuses(s) {
  const due = s.fuses.filter((f) => (f.left -= DT) <= 0);
  if (!due.length) return;
  s.fuses = s.fuses.filter((f) => f.left > 0);
  for (const f of due) blast(s, f.x, f.y, f.r, f.damage, f.kind, 9);
}

// ---------------------------------------------------------------- aiming and shooting

export function nearest(s, x, y, range, skip) {
  let best = null;
  let bestD = range;
  for (const e of s.enemies) {
    if (e.dead || e.buried || skip?.includes(e.id)) continue;
    const d = Math.hypot(e.x - x, e.y - y) - e.r;
    if (d <= bestD && clearPath(s.map, x, y, e.x, e.y, false)) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

export function fireShot(s, kind, x, y, angle, speed, extra) {
  // A sky full of hostile shots must not choke off the hero's own.
  if (s.shots.length >= MAX_SHOTS && s.shots.filter((b) => !b.hostile).length >= MAX_SHOTS) return;
  s.shots.push({
    id: s.nextId++, hostile: false, kind, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    r: 0.18, damage: 0, pierce: 0, hitIds: [], returning: false, out: 0, range: 0, back: 1, speed, echo: false, source: 'weapon', ...extra,
  });
}

function lob(s, sx, sy, tx, ty, extra) {
  s.gourds.push({ id: s.nextId++, x: sx, y: sy, sx, sy, tx, ty, progress: 0, dur: 0.6, radius: 1.6, damage: 9, split: 0, small: false, kind: 'gourd', pull: false, burn: false, ...extra });
}

// Lightning that leaps from the target to the closest foe not yet struck.
function strike(s, target, jumps, damage, grow = 0) {
  const h = s.hero;
  const points = [{ x: h.x, y: h.y }];
  const struck = [];
  let at = { x: h.x, y: h.y };
  for (let e = target, i = 0; e && i <= jumps; i++) {
    points.push({ x: e.x, y: e.y });
    struck.push(e.id);
    const from = at;
    at = { x: e.x, y: e.y };
    damageEnemy(s, e, damage * (1 + grow * i), from.x, from.y, 'weapon');
    e = nearest(s, at.x, at.y, 3.8, struck);
  }
  emit(s, 'lightning', { points });
}

// ---------------------------------------------------------------- the two hands

export const newHand = () => ({ cool: 0.4, echo: 0, again: 0, aim: 0, heat: 0, stars: [] });

const wields = (s, id, lvl) => [s.hero.weapon, s.hero.offhand].some((w) => w?.id === id && w.level === lvl);

// Attack once. Returns false when there is nothing to do, so the weapon stays ready.
function attack(s, hand, arm, power, echo) {
  const h = s.hero;
  const { id, level: lvl } = arm;
  const w = WEAPONS[id].levels[lvl - 1];
  const damage = w.damage * power;
  let aim;
  if (id === 'nettle') {
    if (s.status !== 'play' || !nearest(s, h.x, h.y, 11)) return false;
    const side = { x: -h.facing.y, y: h.facing.x };
    for (const off of w.pair ? [-0.7, 0.7] : [0]) {
      const x = h.x + side.x * off;
      const y = h.y + side.y * off;
      if (tileAt(s.map, x, y) !== 'rock') plant(s, x, y, w, damage);
    }
    aim = { x: 0, y: 0 };
  } else if (id === 'lance') {
    if (!s.enemies.length) return false;
    aim = unit(h.facing.x, h.facing.y);
    let a = Math.atan2(aim.y, aim.x);
    // Roughly the right way is close enough: a bolt leans up to 40 degrees toward a foe ahead.
    let lean = LEAN;
    for (const e of s.enemies) {
      if (e.dead || e.buried || dist(e, h) > w.range) continue;
      const off = Math.atan2(e.y - h.y, e.x - h.x) - Math.atan2(aim.y, aim.x);
      const turn = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(turn) >= Math.abs(lean)) continue;
      lean = turn;
    }
    if (lean !== LEAN) a += lean;
    else if (!h.moving) return false;
    aim = { x: Math.cos(a), y: Math.sin(a) };
    for (const back of lvl >= 3 ? [0, Math.PI] : [0]) {
      for (let i = 0; i < w.rank; i++) {
        const off = (i - (w.rank - 1) / 2) * 1.1;
        fireShot(s, 'lance', h.x - aim.y * off, h.y + aim.x * off, a + back, 17, { r: w.width, damage, pierce: 99, range: w.range, drive: 9 });
      }
    }
  } else {
    if (id === 'gullwing' && !echo && s.shots.filter((b) => b.kind === 'gullwing' && !b.echo && !b.surge).length >= (lvl === 4 ? w.count : 1)) return false;
    const target = nearest(s, h.x, h.y, w.range);
    if (!target) return false;
    aim = unit(target.x - h.x, target.y - h.y);
    const angle = Math.atan2(aim.y, aim.x);
    if (id === 'sling') {
      for (const off of [[0], [-0.06, 0.06], [0, -0.17, 0.17], [0, -0.2, 0.2]][lvl - 1]) {
        fireShot(s, w.burst ? 'meteor' : 'pebble', h.x, h.y, angle + off, 13, { damage, skips: w.skips, range: w.range + 1, burst: w.burst });
      }
    } else if (id === 'gullwing') {
      // The first flies true; a second goes wide to sweep the crowd.
      for (let i = 0; i < (lvl === 4 ? 1 : w.count); i++) {
        fireShot(s, 'gullwing', h.x, h.y, angle + i * 0.5, w.speed, { r: w.r, damage, pierce: 99, range: w.range, back: w.back, echo, hunt: lvl === 4 && !echo });
      }
    } else if (id === 'gourd') {
      lob(s, h.x, h.y, target.x, target.y, { dur: w.flight, radius: w.radius, damage, split: w.split, pull: Boolean(w.pull), burn: Boolean(w.pull) });
    } else if (id === 'storm') {
      strike(s, target, w.jumps, damage, w.grow);
    } else {
      hand.aim = angle;
      slash(s, w, angle, damage);
      if (w.twice && !echo) hand.again = 0.17;
      for (let i = 0; i < (echo ? 0 : w.waves ?? 0); i++) {
        fireShot(s, 'crescent', h.x, h.y, angle + (i - 1) * 0.5, 11, { r: 0.55, damage: damage * 0.5, pierce: 99, range: 6 });
      }
    }
  }
  emit(s, 'shoot', { weapon: id, evolved: lvl === 4, x: h.x, y: h.y, dx: aim.x, dy: aim.y, echo });
  return true;
}

function slash(s, w, angle, damage) {
  const h = s.hero;
  emit(s, 'slash', { x: h.x, y: h.y, angle, arc: w.arc, r: w.range });
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || e.buried || dist(e, h) > w.range + e.r) continue;
    const off = Math.atan2(e.y - h.y, e.x - h.x) - angle;
    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > w.arc + 0.2) continue;
    gainSurge(s, e.boss ? 0.3 : 0.5);
    knock(s, e, h.x, h.y, 7);
    damageEnemy(s, e, damage, h.x, h.y, 'weapon');
  }
  // A swing this big also bats shots out of the air.
  for (const b of s.shots) {
    if (!b.hostile || b.gone || dist(b, h) > w.range + 0.3) continue;
    b.gone = true;
    emit(s, 'fizzle', { x: b.x, y: b.y });
  }
}

export function updateArms(s) {
  const h = s.hero;
  for (const b of s.beams) b.life -= DT / b.dur;
  s.beams = s.beams.filter((b) => b.life > 1e-6);
  s.blades = [];
  s.stars = [];
  if (h.weapon) updateHand(s, s.hands[0], h.weapon, 1, true);
  if (h.offhand) updateHand(s, s.hands[1], h.offhand, OFFHAND, false);
}

function updateHand(s, hand, arm, power, main) {
  const w = WEAPONS[arm.id].levels[arm.level - 1];
  if (arm.id === 'blades') updateBlades(s, hand, w, power, main);
  else if (arm.id === 'lens') updateLens(s, hand, w, power);
  else if (arm.id === 'comet') updateComet(s, hand, w, power, main);
  else {
    hand.cool -= DT;
    if (hand.again > 0 && (hand.again -= DT) <= 0) slash(s, w, hand.aim, w.damage * power);
    if (hand.echo > 0 && (hand.echo -= DT) <= 0) attack(s, hand, arm, power, true);
    if (hand.cool <= 0 && attack(s, hand, arm, power, false)) {
      hand.cool = w.cooldown / haste(s);
      if (echoes(s)) hand.echo = 0.12;
    }
  }
}

const echoes = (s) => (level(s, 'crescendo') && s.hero.flowTier >= 3) || (level(s, 'echo') && random(s) < 0.2 * level(s, 'echo'));

function updateBlades(s, hand, w, power, main) {
  const h = s.hero;
  const quick = haste(s);
  const surge = main && s.surging?.id === 'blades' ? s.surging : null;
  // A Surge swells the ring and draws foes onto it.
  const swell = surge ? clamp(Math.min(surge.t * 4, (surge.dur - surge.t) * 4), 0, 1) : 0;
  const spread = w.spread ? w.spread * Math.min(1, h.moveTime / 2) : 0;
  const orbit = w.orbit + spread + swell * (surge?.evolved ? 3 : 2);
  hand.aim = (hand.aim + w.spin * DT * (1 + (quick - 1) / 2) * (1 + swell)) % TAU;
  const mine = [];
  for (let i = 0; i < w.count; i++) {
    const a = hand.aim + (i / w.count) * TAU;
    mine.push({ x: h.x + Math.cos(a) * orbit, y: h.y + Math.sin(a) * orbit, r: 0.45 + swell * 0.35 });
  }
  s.blades.push(...mine);
  for (const shot of s.shots) {
    if (!shot.hostile || shot.gone || !mine.some((b) => Math.hypot(shot.x - b.x, shot.y - b.y) < shot.r + b.r)) continue;
    shot.gone = true;
    emit(s, 'fizzle', { x: shot.x, y: shot.y });
  }
  // Everything from the hero out to the blade tips is being swept, so foes pressed close are cut too.
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || e.buried) continue;
    const d = dist(e, h);
    if (surge && d < orbit + 3 && d > 1 && !e.boss && !e.asleep) moveCircle(s.map, e, ((h.x - e.x) / d) * 3 * DT, ((h.y - e.y) / d) * 3 * DT, Math.min(e.r, 0.45), e.flying);
    if (e.rehit > 0) continue;
    const near = e.r + 0.45;
    if (d > orbit + near || (d >= orbit && !mine.some((b) => Math.hypot(e.x - b.x, e.y - b.y) < near))) continue;
    e.rehit = w.rehit / quick;
    if (!surge) knock(s, e, h.x, h.y, 3);
    const echoed = echoes(s);
    emit(s, 'shoot', { weapon: 'blades', evolved: Boolean(w.spread), x: e.x, y: e.y, dx: 0, dy: 0, echo: echoed });
    const damage = w.damage * power + (surge ? grown(s, 5) : 0);
    damageEnemy(s, e, damage, h.x, h.y, 'weapon');
    if (echoed) damageEnemy(s, e, damage, h.x, h.y, 'weapon');
  }
}

function updateLens(s, hand, w, power) {
  const h = s.hero;
  const full = w.pierce ? 0.8 : w.beams > 1 ? 0.8 : 1;
  // A dash keeps its heat; walking lets it go.
  hand.heat = clamp(hand.heat + (h.dashing ? 0 : h.moving ? -DT / (w.pierce ? 4 : 1.1) : DT / full), 0, 1);
  const hot = hand.heat >= HOT;
  const targets = [];
  const skip = [];
  for (let i = 0; i < w.beams; i++) {
    const e = nearest(s, h.x, h.y, w.range, skip);
    if (!e) break;
    skip.push(e.id);
    targets.push(e);
  }
  hand.cool -= DT * haste(s);
  const tick = hand.cool <= 0 && targets.length > 0;
  if (tick) hand.cool = BEAM_TICK;
  const damage = w.damage * power * (1 + (w.heat - 1) * hand.heat);
  targets.forEach((e, i) => {
    const a = unit(e.x - h.x, e.y - h.y);
    const end = w.pierce ? { x: h.x + a.x * w.range, y: h.y + a.y * w.range } : e;
    const beam = { x: h.x, y: h.y, x2: end.x, y2: end.y, width: 0.16 + hand.heat * 0.3 + (w.pierce ? 0.14 : 0), kind: 'lens', heat: hand.heat, life: 1, dur: DT };
    s.beams.push(beam);
    if (hot) {
      for (const b of s.shots) {
        if (!b.hostile || b.gone || !inLine(beam, b.x, b.y, b.r)) continue;
        b.gone = true;
        emit(s, 'fizzle', { x: b.x, y: b.y });
      }
    }
    if (!tick) return;
    if (!i) emit(s, 'shoot', { weapon: 'lens', evolved: Boolean(w.pierce), x: h.x, y: h.y, dx: a.x, dy: a.y, echo: false });
    const hits = w.pierce ? s.enemies.filter((o) => !o.dead && !o.buried && inLine(beam, o.x, o.y, o.r)) : [e];
    const times = echoes(s) ? 2 : 1;
    for (const o of hits) {
      for (let k = 0; k < times; k++) damageEnemy(s, o, damage, h.x, h.y, 'beam');
      if (hot) o.slowed = Math.max(o.slowed, 0.4);
      if (hot && o.dead) s.fuses.push({ x: o.x, y: o.y, left: 0.08, r: 1.7, damage: damage * 5, kind: 'fire' });
    }
  });
}

// A star on a chain: it keeps its own speed, and the chain only stops it going further.
function updateComet(s, hand, w, power, main) {
  const h = s.hero;
  const surge = main && s.surging?.id === 'comet' ? s.surging : null;
  while (hand.stars.length < w.count) hand.stars.push({ x: h.x, y: h.y + (hand.stars.length ? -1 : 1), vx: 7, vy: 0, burst: 0 });
  hand.stars.length = w.count;
  const chain = w.chain + (surge ? 1.6 : 0);
  hand.stars.forEach((b, i) => {
    if (dist(b, h) > chain + 6) Object.assign(b, { x: h.x, y: h.y + 1 });
    const turn = i ? -1 : 1;
    let out = unit(b.x - h.x, b.y - h.y);
    // It never quite hangs still: a lazy swing, or in a Surge a furious one.
    if (Math.hypot(b.vx, b.vy) < (surge ? 30 : 6.5 * haste(s))) {
      const push = (surge ? 90 : 16) * turn * DT;
      b.vx -= out.y * push;
      b.vy += out.x * push;
    }
    b.vx *= 0.992;
    b.vy *= 0.992;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    if (dist(b, h) > chain) {
      out = unit(b.x - h.x, b.y - h.y);
      b.x = h.x + out.x * chain;
      b.y = h.y + out.y * chain;
      // Speed along the chain, as the hero feels it, becomes swing rather than being lost.
      const pull = (b.vx - h.vx) * out.x + (b.vy - h.vy) * out.y;
      if (pull > 0) {
        const side = Math.sign(b.vy * out.x - b.vx * out.y) || turn;
        b.vx += -out.x * pull - out.y * side * pull * 0.35;
        b.vy += -out.y * pull + out.x * side * pull * 0.35;
      }
    }
    const v = Math.hypot(b.vx, b.vy);
    const cap = surge ? 34 : 22;
    if (v > cap) {
      b.vx *= cap / v;
      b.vy *= cap / v;
    }
    b.burst = Math.max(0, b.burst - DT);
    const hard = v > 9;
    s.stars.push({ x: b.x, y: b.y, r: w.r, vx: b.vx, vy: b.vy, burning: Boolean(w.burst), fast: hard });
    const n = s.enemies.length;
    for (let k = 0; k < n; k++) {
      const e = s.enemies[k];
      if (e.dead || e.buried || e.rehit > 0 || Math.hypot(e.x - b.x, e.y - b.y) > e.r + w.r) continue;
      e.rehit = 0.3;
      knock(s, e, h.x, h.y, hard && w.fling ? 17 : 7, Boolean(hard && w.fling));
      emit(s, 'shoot', { weapon: 'comet', evolved: Boolean(w.burst), x: e.x, y: e.y, dx: 0, dy: 0, echo: false, hard });
      const damage = w.damage * power * clamp(v / 9, 0.45, 1.9) + (surge ? grown(s, 5) : 0);
      if (hard && w.burst && b.burst <= 0) {
        b.burst = 0.35;
        blast(s, b.x, b.y, w.burst, damage * 0.6, 'meteor', 0);
      }
      damageEnemy(s, e, damage, h.x, h.y, 'comet');
      if (echoes(s)) damageEnemy(s, e, damage, h.x, h.y, 'comet');
      b.vx *= 0.9;
      b.vy *= 0.9;
    }
  });
}

// ---------------------------------------------------------------- mines, fire, gusts, doubles

function plant(s, x, y, w, damage, extra = {}) {
  const own = s.mines.filter((m) => !m.seeded);
  if (own.length >= w.max) own[0].life = 0;
  s.mines.push({ id: s.nextId++, x, y, vx: 0, vy: 0, radius: w.radius, damage, armed: 0, life: 9, seeded: false, reseed: w.reseed ?? 0, ...extra });
}

export function updateMines(s) {
  if (!s.mines.length) return;
  const fresh = [];
  for (const m of s.mines) {
    m.armed = Math.min(1, m.armed + DT / 0.35);
    m.life -= DT;
    // Blooms creep toward a foe that comes near; seedlings go looking for one.
    const prey = m.armed >= 1 && nearest(s, m.x, m.y, m.seeded ? 6 : 3.5);
    const a = prey ? unit(prey.x - m.x, prey.y - m.y) : { x: 0, y: 0 };
    const creep = m.seeded ? 2.6 : 1.8;
    m.x += (m.vx + a.x * creep) * DT;
    m.y += (m.vy + a.y * creep) * DT;
    m.vx *= 0.93;
    m.vy *= 0.93;
    if (m.armed < 1 || m.life <= 0) continue;
    if (!s.enemies.some((e) => !e.dead && !e.buried && !e.asleep && Math.hypot(e.x - m.x, e.y - m.y) < e.r + 0.75)) continue;
    m.life = 0;
    blast(s, m.x, m.y, m.radius, m.damage, 'bloom', m.radius > 1.5 ? 8 : 4);
    for (let i = 0; i < m.reseed; i++) {
      const to = random(s) * TAU;
      fresh.push({ ...m, id: s.nextId++, vx: Math.cos(to) * 7, vy: Math.sin(to) * 7, damage: m.damage * 0.6, radius: m.radius * 0.8, armed: -0.6, life: 5, seeded: true, reseed: 0 });
    }
  }
  s.mines = s.mines.filter((m) => m.life > 0).concat(fresh).slice(-40);
}

export function updateFields(s) {
  if (!s.fields.length) return;
  for (const f of s.fields) f.life -= DT / f.dur;
  s.fields = s.fields.filter((f) => f.life > 0).slice(-60);
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || e.buried || e.flying || e.fieldHit > 0) continue;
    const f = s.fields.find((p) => Math.hypot(p.x - e.x, p.y - e.y) < p.r + e.r * 0.6);
    if (!f) continue;
    e.fieldHit = 0.4;
    ignite(s, e);
    damageEnemy(s, e, f.damage, f.x, f.y, 'fire');
  }
}

export function updateTrails(s) {
  const h = s.hero;
  const slip = level(s, 'slipstream');
  if (slip && h.moving) {
    s.trailWait -= DT;
    if (s.trailWait <= 0) {
      s.trailWait = 0.1;
      s.trails.push({ x: h.x, y: h.y, r: 0.6, life: 1, dur: 0.6 + slip * 0.45 });
    }
  }
  if (!s.trails.length) return;
  for (const t of s.trails) t.life -= DT / t.dur;
  s.trails = s.trails.filter((t) => t.life > 0);
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || e.trailHit > 0) continue;
    const t = s.trails.find((p) => Math.hypot(p.x - e.x, p.y - e.y) < p.r + e.r);
    if (!t) continue;
    e.trailHit = 0.4;
    damageEnemy(s, e, grown(s, 1.6 + 1.4 * slip), t.x, t.y, 'trail');
  }
}

export function updateDecoys(s) {
  for (const d of s.decoys) {
    d.life -= DT / 1.2;
    if (d.life <= 0) blast(s, d.x, d.y, 2.2, grown(s, 12), 'decoy', 13);
  }
  s.decoys = s.decoys.filter((d) => d.life > 0);
}

// ---------------------------------------------------------------- charms that attack by themselves

export function updateCompany(s) {
  const h = s.hero;
  if (level(s, 'tempest') && s.status === 'play' && (s.tempest -= DT) <= 0) {
    const struck = [];
    for (let i = 0; i < 3; i++) {
      const e = nearest(s, h.x, h.y, 7, struck);
      if (!e || e.asleep) break;
      struck.push(e.id);
      emit(s, 'explode', { x: e.x, y: e.y, r: 0.7, kind: 'strike' });
      zap(s, h, e, grown(s, 10));
    }
    if (struck.length) s.tempest = 2.6;
  }
  if (level(s, 'featherfall') && h.flying && s.status === 'play' && (s.featherWait -= DT) <= 0) {
    s.featherWait = 0.16;
    const e = nearest(s, h.x, h.y, 5.5);
    if (e) fireShot(s, 'quill', h.x, h.y, Math.atan2(e.y - h.y, e.x - h.x) + (random(s) - 0.5) * 0.5, 15, { damage: grown(s, 3.2), range: 7, source: 'quill' });
  }

  // Motes and a small sun wheel about the hero.
  s.orbit = (s.orbit + DT * 3.4) % TAU;
  s.halo = [];
  const motes = level(s, 'halo') ? Math.min(7, Math.floor(h.motes / 8)) : 0;
  for (let i = 0; i < motes; i++) {
    const a = -s.orbit + (i / motes) * TAU;
    s.halo.push({ x: h.x + Math.cos(a) * 1.35, y: h.y + Math.sin(a) * 1.35, r: 0.3, kind: 'mote' });
  }
  if (level(s, 'secondsun')) s.halo.push({ x: h.x + Math.cos(s.orbit) * 2.7, y: h.y + Math.sin(s.orbit) * 2.7, r: 0.75, kind: 'sun' });
  if (s.halo.length) {
    const n = s.enemies.length;
    for (let i = 0; i < n; i++) {
      const e = s.enemies[i];
      if (e.dead || e.buried || e.haloHit > 0) continue;
      const b = s.halo.find((o) => Math.hypot(o.x - e.x, o.y - e.y) < o.r + e.r);
      if (!b) continue;
      e.haloHit = 0.4;
      if (b.kind === 'sun') ignite(s, e);
      damageEnemy(s, e, grown(s, b.kind === 'sun' ? 8 : 3.5), b.x, b.y, 'halo');
    }
  }
  updateFriends(s);
}

function updateFriends(s) {
  const h = s.hero;
  const want = [...Array(level(s, 'sprite')).fill('sprite'), ...Array(level(s, 'pup')).fill('pup')];
  if (s.friends.length !== want.length) s.friends = want.map((kind, i) => ({ kind, x: h.x + i, y: h.y, vx: 0, vy: 0, cool: 0.5 }));
  const quick = hasSet(s, 'friend') ? 2 : 1;
  s.friends.forEach((f, i) => {
    f.cool -= DT * quick;
    if (dist(f, h) > 14) Object.assign(f, { x: h.x, y: h.y });
    const prey = f.kind === 'pup' && f.cool <= 0 ? nearest(s, h.x, h.y, 7) : null;
    const goal = prey && !prey.asleep ? prey : { x: h.x + Math.cos(i * 2.4 + 0.8) * 1.1, y: h.y - 0.4 + Math.sin(i * 2.4 + 0.8) * 0.8 };
    const d = dist(goal, f);
    const v = Math.min(goal === prey ? 9 : 7, d * 6);
    const a = unit(goal.x - f.x, goal.y - f.y);
    f.vx += (a.x * v - f.vx) * 0.2;
    f.vy += (a.y * v - f.vy) * 0.2;
    f.x += f.vx * DT;
    f.y += f.vy * DT;
    if (goal === prey && d < prey.r + 0.4) {
      f.cool = 0.7;
      knock(s, prey, f.x, f.y, 15, true);
      damageEnemy(s, prey, grown(s, 7), f.x, f.y, 'friend');
    } else if (f.kind === 'sprite' && f.cool <= 0) {
      const e = nearest(s, f.x, f.y, 7);
      if (!e || e.asleep) return;
      f.cool = 0.75;
      fireShot(s, 'thistle', f.x, f.y, Math.atan2(e.y - f.y, e.x - f.x), 10, { damage: grown(s, 4.5), range: 9, source: 'friend' });
    }
  });
}

// ---------------------------------------------------------------- friendly shots

// How sharply each shot that seeks can turn.
const SEEKERS = { bee: 0.22, splinter: 0.1, thistle: 0.08 };

function steer(b, to, turn, speed) {
  const a = unit(to.x - b.x, to.y - b.y);
  const v = unit(b.vx / b.speed + a.x * turn, b.vy / b.speed + a.y * turn);
  b.vx = v.x * speed;
  b.vy = v.y * speed;
}

export function updateFriendlyShot(s, b) {
  const h = s.hero;
  if (b.hunt) {
    updateHunter(s, b);
    return;
  }
  if (b.returning) {
    const home = unit(h.x - b.x, h.y - b.y);
    b.vx = home.x * b.speed * 1.15;
    b.vy = home.y * b.speed * 1.15;
  } else if (SEEKERS[b.kind]) {
    const e = nearest(s, b.x, b.y, 9, b.hitIds);
    if (e) steer(b, e, SEEKERS[b.kind], b.speed);
  }
  b.x += b.vx * DT;
  b.y += b.vy * DT;
  b.out += Math.hypot(b.vx, b.vy) * DT;
  if (b.returning) {
    // The way home passes over rock, so a thrown wing is never lost.
    if (Math.hypot(b.x - h.x, b.y - h.y) < h.r + 0.3) {
      b.gone = true;
      if (!b.surge) emit(s, 'caught', { x: b.x, y: b.y });
      return;
    }
  } else {
    const rock = tileAt(s.map, b.x, b.y) === 'rock' && !b.surge;
    if (rock || b.out >= b.range) {
      if (b.kind === 'gullwing') {
        b.returning = true;
        b.hitIds.length = 0;
      } else {
        if (b.burst) blast(s, b.x, b.y, b.burst, b.damage, 'meteor', 3);
        else if (rock) emit(s, 'fizzle', { x: b.x, y: b.y });
        b.gone = true;
        return;
      }
    }
  }
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || e.buried || Math.abs(e.x - b.x) > e.r + b.r || Math.hypot(e.x - b.x, e.y - b.y) > e.r + b.r || b.hitIds.includes(e.id)) continue;
    b.hitIds.push(e.id);
    // A wing gathers force with every foe it cuts, up to twice its own.
    if (b.kind === 'gullwing') b.gather = Math.min(2, (b.gather ?? 0.88) + 0.12);
    if (b.burst) {
      blast(s, b.x, b.y, b.burst, b.damage, 'meteor', 3);
      b.gone = true;
      return;
    }
    damageEnemy(s, e, b.damage * (b.returning ? b.back : 1) * (b.gather ?? 1), b.x - b.vx * 0.1, b.y - b.vy * 0.1, b.source);
    // A lance's bolt carries foes along with it, over the edge if that is where it is going.
    if (b.drive && !e.dead) knock(s, e, e.x - b.vx, e.y - b.vy, b.drive, true);
    if (b.pierce-- > 0) continue;
    const next = b.skips > 0 && nearest(s, b.x, b.y, 4.5, b.hitIds);
    if (!next) {
      b.gone = true;
      return;
    }
    // A pebble skips on to somebody else.
    b.skips--;
    b.out = 0;
    b.range = 5.5;
    const on = unit(next.x - b.x, next.y - b.y);
    b.vx = on.x * b.speed;
    b.vy = on.y * b.speed;
    return;
  }
}

// An evolved wing never comes home. It picks a foe, cuts it, and picks another.
function updateHunter(s, b) {
  const h = s.hero;
  if (!wields(s, 'gullwing', 4)) {
    b.gone = true;
    return;
  }
  b.rest = Math.max(0, (b.rest ?? 0) - DT);
  const prey = nearest(s, b.x, b.y, 12, b.hitIds) ?? nearest(s, b.x, b.y, 12);
  steer(b, prey && !prey.asleep && dist(prey, h) < 11 ? prey : h, 0.17, b.speed * (0.8 + haste(s) * 0.2));
  b.x += b.vx * DT;
  b.y += b.vy * DT;
  if (b.rest > 0) return;
  const e = s.enemies.find((o) => !o.dead && !o.buried && Math.hypot(o.x - b.x, o.y - b.y) < o.r + b.r);
  if (!e) return;
  b.rest = 0.14;
  b.hitIds = [e.id];
  damageEnemy(s, e, b.damage, b.x - b.vx * 0.1, b.y - b.vy * 0.1, 'weapon');
}

export function updateGourds(s) {
  if (!s.gourds.length) return;
  for (const g of s.gourds) {
    g.progress = Math.min(1, g.progress + DT / g.dur);
    g.x = g.sx + (g.tx - g.sx) * g.progress;
    g.y = g.sy + (g.ty - g.sy) * g.progress;
    if (!g.pull) continue;
    for (const e of s.enemies) {
      const d = Math.hypot(g.tx - e.x, g.ty - e.y);
      if (e.dead || e.boss || e.asleep || d > g.radius * 1.5 || d < 0.3) continue;
      const v = (e.elite ? 2 : 4.5) * DT;
      moveCircle(s.map, e, ((g.tx - e.x) / d) * v, ((g.ty - e.y) / d) * v, Math.min(e.r, 0.45), e.flying);
    }
  }
  const landed = s.gourds.filter((g) => g.progress >= 1);
  s.gourds = s.gourds.filter((g) => g.progress < 1);
  for (const g of landed) {
    blast(s, g.tx, g.ty, g.radius, g.damage, g.kind, g.radius > 4 ? 16 : g.small || g.pull ? 5 : 13);
    if (g.burn) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const r = i ? g.radius * 0.5 : 0;
        s.fields.push({ x: g.tx + Math.cos(a) * r, y: g.ty + Math.sin(a) * r, r: g.radius * 0.45, life: 1, dur: 2.2, damage: grown(s, 2) });
      }
    }
    for (let k = 0; k < g.split; k++) {
      const a = random(s) + (k / g.split) * TAU;
      lob(s, g.tx, g.ty, g.tx + Math.cos(a) * 2.2, g.ty + Math.sin(a) * 2.2, { dur: 0.3, radius: 1.1, damage: g.damage * 0.45, small: true });
    }
  }
}

// ---------------------------------------------------------------- the Surge

// How long each one lasts, plain and evolved.
const SURGE_TIME = {
  sling: [1.2, 1.6], gullwing: [0.1, 0.7], storm: [0.1, 1], blades: [2.6, 3.4], gourd: [1, 0.1],
  lance: [0.1, 0.6], sickle: [0.6, 1.1], nettle: [0.8, 1.2], lens: [1.5, 2], comet: [2.6, 1.4],
};

export function startSurge(s) {
  const h = s.hero;
  const { id, level: lvl } = h.weapon;
  const evolved = lvl === 4;
  h.surge = 0;
  h.invuln = Math.max(h.invuln, 1);
  s.surging = { id, evolved, t: 0, dur: SURGE_TIME[id][evolved ? 1 : 0], n: 0, facing: { ...h.facing }, struck: [] };
  // The release itself clears a little room.
  for (const b of s.shots) if (b.hostile && dist(b, h) < 4) b.gone = true;
  for (const e of s.enemies) if (!e.dead && dist(e, h) < 2.2 + e.r) knock(s, e, h.x, h.y, 13, true);
  emit(s, 'surge', { id, evolved, x: h.x, y: h.y });
}

export function updateSurge(s) {
  const g = s.surging;
  if (!g) return;
  const h = s.hero;
  const P = grown(s, 15);
  const at = g.t;
  g.t += DT;
  // Runs `fn(i)` for each beat of a rhythm that has come due.
  const every = (gap, count, fn) => {
    while (g.n < count && at >= g.n * gap - 1e-9) fn(g.n++);
  };
  const inSight = (r) => s.enemies.filter((e) => !e.dead && !e.buried && dist(e, h) < r);
  const anyone = (r) => {
    const prey = inSight(r);
    return prey.length ? prey[randInt(s, prey.length)] : null;
  };
  const beam = (angle, length, width, damage, dur) => {
    const b = { x: h.x, y: h.y, x2: h.x + Math.cos(angle) * length, y2: h.y + Math.sin(angle) * length, width, kind: 'surge', heat: 1, life: 1, dur };
    s.beams.push(b);
    for (const e of s.enemies.slice()) if (!e.dead && inLine(b, e.x, e.y, e.r)) damageEnemy(s, e, damage, h.x, h.y, 'surge');
  };
  if (g.id === 'sling' && g.evolved) {
    every(0.1, 16, () => {
      const a = random(s) * TAU;
      const to = anyone(10) ?? { x: h.x + Math.cos(a) * 4, y: h.y + Math.sin(a) * 4 };
      lob(s, to.x + 3, to.y - 7, to.x, to.y, { dur: 0.38, radius: 1.9, damage: P * 1.3, kind: 'meteor' });
    });
  } else if (g.id === 'sling') {
    every(0.028, 42, (i) => fireShot(s, 'pebble', h.x, h.y, i * 2.4, 12, { damage: P * 0.55, pierce: 2, range: 9, source: 'surge', surge: true }));
  } else if (g.id === 'gullwing') {
    every(0.55, g.evolved ? 2 : 1, (k) => {
      const n = g.evolved ? 14 : 8;
      for (let i = 0; i < n; i++) {
        fireShot(s, 'gullwing', h.x, h.y, ((i + k / 2) / n) * TAU, 12, { r: g.evolved ? 0.9 : 0.6, damage: P * 0.8, pierce: 99, range: g.evolved ? 9 : 7, back: 1.4, source: 'surge', surge: true });
      }
    });
  } else if (g.id === 'storm') {
    every(0.4, g.evolved ? 3 : 1, () => {
      for (const e of inSight(10)) {
        emit(s, 'explode', { x: e.x, y: e.y, r: 1, kind: 'strike' });
        if (g.evolved) stun(s, e, 1);
        damageEnemy(s, e, P * (g.evolved ? 1.3 : 1.9), e.x, e.y - 5, 'surge');
      }
    });
  } else if (g.id === 'gourd' && g.evolved) {
    every(1, 1, () => {
      const e = crowd(s, 9) ?? { x: h.x + g.facing.x * 3, y: h.y + g.facing.y * 3 };
      lob(s, e.x, e.y - 9, e.x, e.y, { dur: 1.1, radius: 5, damage: P * 4.5, pull: true, burn: true });
    });
  } else if (g.id === 'gourd') {
    every(0.09, 10, () => {
      const a = random(s) * TAU;
      const r = 1.5 + random(s) * 3.5;
      const to = anyone(7) ?? { x: h.x + Math.cos(a) * r, y: h.y + Math.sin(a) * r };
      lob(s, h.x, h.y, to.x, to.y, { dur: 0.45, radius: 1.8, damage: P });
    });
  } else if (g.id === 'lance' && g.evolved) {
    every(0.35, 2, (k) => {
      for (let i = 0; i < 16; i++) beam(((i + k / 2) / 16) * TAU, 12, 0.9, P * 1.3, 0.4);
    });
  } else if (g.id === 'lance') {
    every(1, 1, () => beam(Math.atan2(h.facing.y, h.facing.x), 15, 3.2, P * 3, 0.5));
  } else if (g.id === 'sickle') {
    h.invuln = Math.max(h.invuln, 0.4);
    every(0.1, g.evolved ? 10 : 5, () => reap(s, g, P * 2.2));
  } else if (g.id === 'nettle') {
    every(0.22, g.evolved ? 5 : 3, (k) => {
      const n = 6 + k * 4;
      for (let i = 0; i < n; i++) {
        const a = ((i + k / 2) / n) * TAU;
        const r = 1.5 + k * 1.5;
        blast(s, h.x + Math.cos(a) * r, h.y + Math.sin(a) * r, 1, P * 0.9, 'thorns', 8);
      }
      if (!g.evolved || k < 4) return;
      const w = WEAPONS.nettle.levels[3];
      for (let i = 0; i < 14; i++) plant(s, h.x + (random(s) - 0.5) * 9, h.y + (random(s) - 0.5) * 9, w, w.damage, { seeded: true, reseed: 1 });
    });
  } else if (g.id === 'lens') {
    every(0.05, Math.round(g.dur / 0.05), (i) => {
      const arms = g.evolved ? 4 : 1;
      for (let k = 0; k < arms; k++) {
        beam((i * 0.05 * TAU * (g.evolved ? 1 : 1.35)) / g.dur + (k / arms) * TAU, 9, 1.1, P * (g.evolved ? 0.5 : 0.75), 0.12);
      }
    });
  } else if (g.id === 'comet' && g.evolved) {
    every(1, 1, () => {
      const e = crowd(s, 10) ?? h;
      lob(s, e.x + 5, e.y - 12, e.x, e.y, { dur: 1, radius: 4.6, damage: P * 4.5, kind: 'meteor', burn: true });
    });
  }
  // The blades' Surge, and the star's plain one, live with the weapons themselves.
  if (g.t < g.dur) return;
  s.surging = null;
  if (g.id === 'blades' && g.evolved) blast(s, h.x, h.y, 5.4, P * 2, 'thorns', 18);
  if (level(s, 'encore')) h.encore = 4;
}

// Flash to the next foe and cut it down in passing.
function reap(s, g, damage) {
  const h = s.hero;
  const e = nearest(s, h.x, h.y, 8, g.struck) ?? (g.evolved ? nearest(s, h.x, h.y, 8) : null);
  if (!e) return;
  g.struck.push(e.id);
  const from = { x: h.x, y: h.y };
  const a = unit(e.x - h.x, e.y - h.y);
  // Past the foe if there is footing there, else this side of it, else strike from here.
  for (const off of [e.r + 0.5, -(e.r + 0.5)]) {
    const x = e.x + a.x * off;
    const y = e.y + a.y * off;
    if (!circleFree(s.map, x, y, h.r, h.flying)) continue;
    h.x = x;
    h.y = y;
    break;
  }
  emit(s, 'reap', { from, to: { x: h.x, y: h.y }, x: e.x, y: e.y });
  damageEnemy(s, e, damage, from.x, from.y, 'surge');
}

// The foe with the most others around it.
function crowd(s, range) {
  let best = null;
  let most = 0;
  for (const e of s.enemies) {
    if (e.dead || e.buried || dist(e, s.hero) > range) continue;
    const n = s.enemies.filter((o) => !o.dead && dist(o, e) < 3).length + (e.boss ? 5 : 0);
    if (n > most) [best, most] = [e, n];
  }
  return best;
}
