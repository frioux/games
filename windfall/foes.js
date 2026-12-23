// Windfall: everything that is against the hero. Creatures and how each one fights, keepers, warnings
// and what they turn into, hostile shots, how foes arrive, the weather of each sky, and falling ground.
// The contract for the state these functions change is at the top of engine.js.

import { burnTick, damageEnemy, kill, knock, MAX_ENEMIES, stun, TIRES } from './arms.js';
import { depthAt, depthOf, DT, emit, headwind, level, owes, toughness } from './common.js';
import { BOSSES, CREATURES, TWISTS } from './content.js';
import { randInt, random } from './gen.js';
import { dropHero, gainFlow, gainSurge, hurtHero, pushHero } from './hero.js';
import { AROUND, canWalk, circleFree, clamp, clearPath, dist, inLine, moveCircle, pushOut, solid, tileAt, unit } from './terrain.js';

const TAU = Math.PI * 2;
// A sleeping camp wakes when the hero comes this close to any of its foes.
const WAKE = 6;
const MAX_HOSTILE = 120;
// Warnings that show where something will come from, and do no harm themselves.
const AIMS = new Set(['spit', 'feather', 'wispring', 'ring', 'deathring', 'gaze', 'charge', 'swoop', 'rocswoop', 'blinkdash', 'stagcharge', 'toll']);
const WIND = { calm: [7, 11], warn: 1.3, on: 1.5 };

// ---------------------------------------------------------------- arriving

/** Put a foe straight onto the island. `extra` overrides fields, e.g. { elite: true, twists: ['swift'] }. */
export function addEnemy(s, kind, x, y, extra = {}) {
  const boss = Boolean(BOSSES[kind]);
  const c = boss ? BOSSES[kind] : CREATURES[kind];
  const elite = Boolean(extra.elite);
  let hp = c.hp * (boss ? (headwind(s, 1) ? 1.25 : 1) * (headwind(s, 6) ? 1.25 : 1) : toughness(s) * (elite ? 4.5 : 1));
  if (boss && !c.keeper) hp *= 1 + (depthOf(s) - depthAt(c.sky, 0)) * 0.1;
  const e = {
    id: s.nextId++, kind, x, y, r: c.r * (elite ? 1.5 : 1), hp, maxHp: hp, facing: unit(s.hero.x - x, s.hero.y - y),
    flying: c.flying || s.updraft, boss, elite, twists: [], shield: 0, mode: 'chase', flash: 0, burning: 0, slowed: 0, frozen: 0, stun: 0,
    buried: false, hidden: false, guard: 0, phase: 1, age: 0, asleep: false, camp: -1, hop: 0, angry: 0,
    burnTick: 0, burnPower: 0, chill: 0, thaw: 0, t: 0, cool: boss ? 1.2 : 0.7 + random(s), step: 0, count: 0,
    tx: 0, ty: 0, kx: 0, ky: 0, thrown: false, home: null, dirX: 0, dirY: 0, travel: 0, struck: false, smash: null,
    rehit: 0, trailHit: 0, fieldHit: 0, haloHit: 0, call: 3, dead: false,
    ...extra,
  };
  if (e.twists.includes('shielded')) e.shield = hp * 0.4;
  s.enemies.push(e);
  return e;
}

export function twistsFor(s) {
  const pool = Object.keys(TWISTS);
  return Array.from({ length: headwind(s, 5) ? 2 : 1 }, () => pool.splice(randInt(s, pool.length), 1)[0]);
}

// Put a group to sleep at each camp up the island. Any groups left over arrive once the camps are beaten.
export function station(s, camps) {
  const k = Math.min(s.waveList.length, camps.length);
  s.waveList.slice(0, k).forEach((group, i) => {
    const camp = camps[Math.ceil(((i + 1) * camps.length) / k) - 1];
    let spots = [];
    for (const entry of group) {
      // A big group shares its spots: a camp's own middle may be a rock.
      if (!spots.length) spots = camp.spots.slice();
      const elite = entry.startsWith('elite:');
      const at = spots.length ? spots.splice(randInt(s, spots.length), 1)[0] : camp;
      const a = random(s) * TAU;
      addEnemy(s, elite ? entry.slice(6) : entry, at.x, at.y, {
        elite, twists: elite ? twistsFor(s) : [], asleep: true, camp: i, facing: { x: Math.cos(a), y: Math.sin(a) },
      });
    }
  });
  s.progress.wave = k;
}

export function pokeCamp(s, camp) {
  let first = null;
  let count = 0;
  for (const e of s.enemies) {
    if (!e.asleep || e.camp !== camp) continue;
    e.asleep = false;
    e.cool = 0.4 + random(s) * 0.6;
    first ??= e;
    count++;
  }
  if (!first) return;
  emit(s, 'wake', { x: first.x, y: first.y, count });
  gainFlow(s, 4);
}

// A warning on the ground, then the foe.
function warn(s, kind, elite = false) {
  const h = s.hero;
  const boss = BOSSES[kind];
  let at = s.map.boss;
  if (boss?.count) at = { x: at.x + (s.spawns.length ? 3 : -3), y: at.y };
  if (!boss) {
    const spots = s.map.spawns;
    if (!spots.length) return;
    for (let tries = 0; tries < 12; tries++) {
      at = spots[randInt(s, spots.length)];
      const d = dist(at, h);
      if (d > 4.5 && d < 13 && tileAt(s.map, at.x, at.y) !== 'void') break;
    }
  }
  s.spawns.push({ x: at.x, y: at.y, kind, elite, twists: elite ? twistsFor(s) : [], progress: 0, dur: boss ? 1.3 : 0.75 });
  emit(s, 'spawnWarn', { x: at.x, y: at.y, kind });
}

export function updateWaves(s) {
  if (s.spawns.length) {
    for (const w of s.spawns) {
      w.progress = Math.min(1, w.progress + DT / w.dur);
      if (w.progress < 1 || tileAt(s.map, w.x, w.y) === 'void') continue;
      const e = addEnemy(s, w.kind, w.x, w.y, { elite: w.elite, twists: w.twists });
      emit(s, 'spawn', { id: e.id, kind: e.kind, x: e.x, y: e.y, elite: e.elite });
    }
    s.spawns = s.spawns.filter((w) => w.progress < 1);
  }
  if (s.status !== 'play') return;
  if (s.siege) {
    updateSiege(s);
    return;
  }
  const p = s.progress;
  if (p.wave >= s.waveList.length || s.spawns.length || s.enemies.length > (p.boss || !p.wave ? 0 : 2)) return;
  s.waveWait -= DT;
  if (s.waveWait > 0) return;
  s.waveWait = 0.6;
  emit(s, 'waveStart', { wave: p.wave + 1, waves: p.waves });
  for (const entry of s.waveList[p.wave++]) {
    const elite = entry.startsWith('elite:');
    if (s.spawns.length < MAX_ENEMIES) warn(s, elite ? entry.slice(6) : entry, elite);
  }
}

// The creatures that can turn up here.
export const known = (s) => Object.keys(CREATURES).filter((k) => CREATURES[k].from <= depthOf(s) && (CREATURES[k].sky ?? s.progress.sky) === s.progress.sky);

/** A group of creatures worth `budget`. */
export function muster(s, budget) {
  const pool = known(s);
  const group = [];
  budget *= (headwind(s, 2) ? 1.3 : 1) * (owes(s, 'swarm') ? 1.4 : 1);
  while (budget >= 1 && group.length < 16) {
    let kind = pool[randInt(s, pool.length)];
    if (CREATURES[kind].cost > budget || (kind === 'drum' && group.includes('drum'))) kind = 'mite';
    // Mites come in packs.
    const n = kind === 'mite' ? Math.min(4, Math.floor(budget)) : 1;
    for (let i = 0; i < n; i++) group.push(kind);
    budget -= CREATURES[kind].cost * n;
  }
  return group;
}

// An ambush: they keep coming until the time is up, and then the wind carries off whoever is left.
function updateSiege(s) {
  const g = s.siege;
  g.left -= DT;
  s.progress.timer = Math.max(0, g.left);
  if (g.left <= 0) {
    s.siege = null;
    s.spawns = [];
    emit(s, 'turn', { x: s.hero.x, y: s.hero.y });
    for (const e of s.enemies.slice()) if (!e.dead) kill(s, e, 'turn');
    return;
  }
  g.wait -= DT;
  if (g.left < 2.5 || (g.wait > 0 && s.enemies.length + s.spawns.length > 2) || s.enemies.length + s.spawns.length > 15) return;
  g.wait = 3;
  for (const kind of muster(s, 4 + depthOf(s) * 0.45 + (g.total - g.left) * 0.09)) warn(s, kind);
}

// ---------------------------------------------------------------- warnings and what they turn into

export function telegraph(s, t) {
  const full = { id: s.nextId++, progress: 0, damage: 1, hurts: !AIMS.has(t.attack), ...t };
  s.telegraphs.push(full);
  emit(s, 'telegraph', { id: full.id, shape: full.shape, attack: full.attack, x: full.x, y: full.y });
  return full;
}

function enemyShot(s, kind, x, y, angle, speed, by, extra) {
  if (s.shots.length > MAX_HOSTILE && s.shots.filter((b) => b.hostile).length > MAX_HOSTILE) return;
  s.shots.push({
    id: s.nextId++, hostile: true, kind, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    r: 0.22, damage: 1, life: 6, by, homing: 0, returning: false, grazed: false, ...extra,
  });
}

function fan(s, kind, e, angle, count, spread, speed) {
  for (let i = 0; i < count; i++) enemyShot(s, kind, e.x, e.y, angle + (i - (count - 1) / 2) * spread, speed, e.kind);
}

function circleOut(s, kind, x, y, count, speed, by, from = 0) {
  for (let k = 0; k < count; k++) enemyShot(s, kind, x, y, from + (k / count) * TAU, speed, by);
}

// Hits foes as well: lightning and falling stones do not care who is under them.
function strikeFoes(s, t, damage) {
  for (const e of s.enemies.slice()) {
    if (e.dead || e.boss || Math.hypot(e.x - t.x, e.y - t.y) > t.r + e.r) continue;
    stun(s, e, 1);
    damageEnemy(s, e, damage * toughness(s), t.x, t.y, 'strike');
  }
}

export function updateTelegraphs(s) {
  for (const t of s.telegraphs) t.progress = Math.min(1, t.progress + DT / t.dur);
  const due = s.telegraphs.filter((t) => t.progress >= 1);
  if (!due.length) return;
  s.telegraphs = s.telegraphs.filter((t) => t.progress < 1);
  for (const t of due) {
    if (s.status === 'dead') return;
    const e = s.enemies.find((m) => m.id === t.owner && !m.dead);
    // An owner struck down this very tick takes its attack with it. Weather and death rings have no owner.
    if (e || t.owner <= 0) land(s, t, e);
  }
}

function land(s, t, e) {
  const h = s.hero;
  const by = e?.kind ?? t.by;
  // Blows along the ground miss a hero in the air, except where everyone is in the air.
  const low = !h.flying || s.updraft;
  const inside = () => (t.shape === 'line' ? inLine(t, h.x, h.y, h.r * 0.5) : Math.hypot(h.x - t.x, h.y - t.y) < t.r + h.r * 0.6);
  const boom = (kind) => emit(s, 'explode', { x: t.x, y: t.y, r: t.r, kind });
  const aim = Math.atan2(t.y2 - t.y, t.x2 - t.x);
  switch (t.attack) {
    case 'bite':
    case 'claw':
      if (low && inside()) hurtHero(s, t.damage, by, e);
      if (e) rest(e, t.attack === 'claw' ? 0.9 : 0.55, t.attack === 'claw' ? 1.8 : 0.7);
      break;
    case 'blast':
      boom('blast');
      if (low && inside()) hurtHero(s, t.damage, by);
      break;
    case 'burst':
      // It takes its friends along, and a puff goes up with it.
      boom('burst');
      if (inside()) hurtHero(s, t.damage, by);
      for (const o of s.enemies.slice()) {
        if (o === e || o.dead || dist(o, t) > t.r + o.r) continue;
        knock(s, o, t.x, t.y, 10);
        damageEnemy(s, o, 9 * toughness(s) ** 0.8, t.x, t.y, 'burst');
      }
      if (e) kill(s, e, 'spent');
      break;
    case 'erupt':
      boom('erupt');
      if (e) {
        e.buried = false;
        rest(e, 1.5, 2.4);
      }
      if (low && inside()) hurtHero(s, t.damage, by, e);
      break;
    case 'slam':
      boom('slam');
      if (low && inside()) hurtHero(s, t.damage, by, e);
      if (t.shots) circleOut(s, 'wisp', t.x, t.y, t.shots, 3.6, by, t.id);
      if (e) rest(e, 0.7, 1);
      break;
    case 'jump':
      boom('slam');
      if (e) {
        e.x = t.x;
        e.y = t.y;
        e.hop = 0;
        pushOut(s.map, e, girth(e), false);
      }
      if (low && inside()) hurtHero(s, t.damage, by, e);
      circleOut(s, 'spark', t.x, t.y, 8 + (e?.phase ?? 1) * 2, 4, by, t.id);
      if (e && --e.count > 0) leap(s, e);
      else if (e) rest(e, 1, 1.1);
      break;
    case 'strike':
    case 'collapse':
      boom('strike');
      if (inside()) hurtHero(s, t.damage, by);
      break;
    case 'bolt':
      boom('strike');
      if (inside()) hurtHero(s, t.damage, by);
      strikeFoes(s, t, 16);
      break;
    case 'rockfall':
      boom('erupt');
      if (inside()) hurtHero(s, t.damage, by);
      strikeFoes(s, t, 12);
      setTile(s, t.x, t.y, 'rock');
      break;
    case 'rain':
    case 'dart':
    case 'quake':
    case 'arc':
      emit(s, 'line', { attack: t.attack, x: t.x, y: t.y, x2: t.x2, y2: t.y2, width: t.width });
      if (inside() && (low || t.attack !== 'quake')) hurtHero(s, t.damage, by);
      if (e && t.rest) rest(e, 0.6, t.rest);
      break;
    case 'deathring':
      circleOut(s, 'wisp', t.x, t.y, 8, 3.2, by);
      break;
    case 'spit':
      if (!e) break;
      enemyShot(s, 'seed', e.x, e.y, aim, 5.2 + depthOf(s) * 0.1, by);
      if (e.elite) fan(s, 'seed', e, aim, 2, 0.6, 5);
      rest(e, 0.3, 1.9);
      break;
    case 'wispring':
      if (!e) break;
      circleOut(s, 'wisp', e.x, e.y, 8, 3.2, by, e.step * 0.4);
      rest(e, 0.6, 2.4);
      break;
    case 'gaze':
      if (!e) break;
      e.mode = 'beam';
      e.t = t.sweep;
      s.rays.push({ owner: e.id, x: e.x, y: e.y, a: aim, turn: t.turn, len: t.len, width: 0.5 });
      emit(s, 'ray', { x: e.x, y: e.y });
      break;
    case 'charge':
    case 'swoop':
    case 'rocswoop':
    case 'stagcharge':
    case 'blinkdash': {
      if (!e) break;
      const d = unit(t.x2 - e.x, t.y2 - e.y);
      e.mode = t.attack === 'charge' || t.attack === 'stagcharge' ? 'charge' : 'swoop';
      e.dirX = d.x;
      e.dirY = d.y;
      e.travel = Math.hypot(t.x2 - e.x, t.y2 - e.y);
      e.struck = false;
      break;
    }
    case 'feather':
      if (!e) break;
      fan(s, 'feather', e, aim, 3 + e.phase * 2, 0.22, 6);
      if (--e.count > 0) featherAim(s, e);
      else rest(e, 0.4, 0.8);
      break;
    case 'toll':
    case 'ring': {
      // A ring of shots with a way through it, near where the hero stands.
      if (!e) break;
      const n = t.attack === 'toll' ? 16 : 22;
      const gap = Math.atan2(h.y - e.y, h.x - e.x) + t.gap;
      for (let k = 2; k < n - 1; k++) enemyShot(s, t.attack === 'toll' ? 'spark' : 'eclipse', e.x, e.y, gap + (k / n) * TAU, t.shotSpeed, by);
      if (--e.count > 0) ringAim(s, e, t.attack, -t.gap, t.shotSpeed);
      else rest(e, 0.4, 0.9);
    }
  }
}

export function updateHostileShot(s, b) {
  const h = s.hero;
  if (b.homing) {
    const want = unit(h.x - b.x, h.y - b.y);
    const v = unit(b.vx + want.x * 0.12, b.vy + want.y * 0.12);
    b.vx = v.x * b.homing;
    b.vy = v.y * b.homing;
  }
  const crawl = level(s, 'midwinter') && dist(b, h) < 4.5 ? 0.5 : 1;
  b.x += b.vx * DT * crawl;
  b.y += b.vy * DT * crawl;
  b.life -= DT;
  const rock = tileAt(s.map, b.x, b.y) === 'rock';
  if (rock) emit(s, 'fizzle', { x: b.x, y: b.y });
  if (rock || b.life <= 0 || b.x < 0 || b.y < 0 || b.x > s.map.w || b.y > s.map.h) {
    b.gone = true;
    return;
  }
  const d = dist(b, h);
  if (d < b.r + h.r * 0.8) {
    if (hurtHero(s, b.damage, b.by)) b.gone = true;
    else if (h.dashing && level(s, 'mirror')) {
      const e = s.enemies.reduce((best, o) => (!o.dead && !o.asleep && (!best || dist(o, b) < dist(best, b)) ? o : best), null);
      const a = e ? Math.atan2(e.y - b.y, e.x - b.x) : Math.atan2(-b.vy, -b.vx);
      Object.assign(b, { hostile: false, kind: 'splinter', vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, speed: 14, damage: 12 * toughness(s) ** 0.7, pierce: 1, hitIds: [], out: 0, range: 14, back: 1, source: 'reflect', homing: 0 });
      emit(s, 'reflect', { x: b.x, y: b.y });
    }
  } else if (!b.grazed && d < b.r + h.r + 0.45 && h.invuln <= 0 && !h.dashing) {
    b.grazed = true;
    gainFlow(s, 3);
    gainSurge(s, 1.5);
    emit(s, 'graze', { x: b.x, y: b.y });
  }
}

// Burning stares that turn after the hero.
export function updateRays(s) {
  const h = s.hero;
  for (const r of s.rays) {
    const e = s.enemies.find((m) => m.id === r.owner && !m.dead);
    if (!e) continue;
    r.x = e.x;
    r.y = e.y;
    const want = Math.atan2(h.y - r.y, h.x - r.x) - r.a;
    r.a += clamp(Math.atan2(Math.sin(want), Math.cos(want)), -r.turn * DT, r.turn * DT);
    e.facing = { x: Math.cos(r.a), y: Math.sin(r.a) };
    const beam = { x: r.x, y: r.y, x2: r.x + Math.cos(r.a) * r.len, y2: r.y + Math.sin(r.a) * r.len, width: r.width };
    if (inLine(beam, h.x, h.y, h.r * 0.6)) hurtHero(s, 1, e.kind);
  }
}

// ---------------------------------------------------------------- moving

// Stand still for a moment, then wait `cool` more before the next attack.
function rest(e, recover, cool) {
  e.mode = 'recover';
  e.t = recover;
  e.cool = e.boss ? cool * (1.25 - 0.2 * e.phase) : cool;
}

function windup(s, e, t) {
  e.mode = 'windup';
  const quick = (e.twists.includes('swift') ? 0.75 : 1) * (headwind(s, 3) ? 0.87 : 1) * (owes(s, 'fever') ? 0.85 : 1) * (e.boss && headwind(s, 6) ? 0.88 : 1)
    * (s.gentle && !s.progress.sky ? 1.3 : 1);
  return telegraph(s, { owner: e.id, ...t, dur: t.dur * quick });
}

function pace(s, e) {
  return (e.twists.includes('swift') ? 1.5 : 1) * (e.angry > 0 ? 1.4 : 1) * (e.slowed > 0 ? (e.boss ? 0.8 : 0.55) : 1)
    * (e.twists.includes('raging') ? 1 + 0.9 * (1 - e.hp / e.maxHp) : 1) * (s.progress.trial === 'frenzy' ? 1.3 : 1)
    * (owes(s, 'fever') ? 1.2 : 1) * (s.weather?.kind === 'eclipse' && s.weather.phase === 'on' ? 1.2 : 1);
}

function face(e, x, y, turn) {
  const want = unit(x - e.x, y - e.y);
  if (!turn) {
    e.facing = want;
    return;
  }
  // Slow turners can be circled round.
  const a = Math.atan2(e.facing.y, e.facing.x);
  const d = Math.atan2(want.y, want.x) - a;
  const next = a + clamp(Math.atan2(Math.sin(d), Math.cos(d)), -turn * DT, turn * DT);
  e.facing = { x: Math.cos(next), y: Math.sin(next) };
}

// Big walkers still have to get down one-tile paths, so terrain sees them as slimmer than blows do.
const girth = (e) => Math.min(e.r, 0.45);

function go(s, e, dx, dy, v) {
  const step = v * pace(s, e) * DT;
  moveCircle(s.map, e, dx * step, dy * step, girth(e), e.flying);
}

// Who foes are after: the hero, or the double a dash left behind.
function mark(s, e) {
  const h = s.hero;
  let best = h;
  if (!e.boss) for (const d of s.decoys) if (dist(d, e) < dist(best, e) + 2) best = d;
  return best;
}

// Walking distance from the hero's tile, so foes can find their way over bridges and around rocks.
export function updateFlowField(s) {
  const { map, flow, queue } = s;
  const h = s.hero;
  const at = h.flying ? h.lastGround : h;
  const from = Math.floor(at.y) * map.w + Math.floor(at.x);
  if (from === s.flowAt) return;
  s.flowAt = from;
  flow.fill(-1);
  flow[from] = 0;
  queue[0] = from;
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const i = queue[head];
    const x = i % map.w;
    const y = (i - x) / map.w;
    for (let k = 0; k < 4; k++) {
      const nx = x + AROUND[k][0];
      const ny = y + AROUND[k][1];
      const j = ny * map.w + nx;
      if (solid(map, nx, ny, false) || flow[j] >= 0) continue;
      flow[j] = flow[i] + 1;
      queue[tail++] = j;
    }
  }
}

// Head for a target: straight if the ground allows, else along the flow field.
function approach(s, e, to, v) {
  const goal = to.flying && !s.updraft ? to.lastGround : to;
  if (e.flying || (dist(e, goal) < 6 && canWalk(s.map, e, goal, girth(e)))) {
    const d = unit(goal.x - e.x, goal.y - e.y);
    go(s, e, d.x, d.y, v);
    return;
  }
  const { w } = s.map;
  const tx = Math.floor(e.x);
  const ty = Math.floor(e.y);
  let best = s.flow[ty * w + tx];
  if (best < 0) best = 32000;
  let next = null;
  for (let k = 0; k < 8; k++) {
    const [dx, dy] = AROUND[k];
    if (solid(s.map, tx + dx, ty + dy, false) || (k > 3 && (solid(s.map, tx + dx, ty, false) || solid(s.map, tx, ty + dy, false)))) continue;
    const f = s.flow[(ty + dy) * w + tx + dx];
    if (f >= 0 && f < best) {
      best = f;
      next = { x: tx + dx + 0.5, y: ty + dy + 0.5 };
    }
  }
  if (!next) return;
  const d = unit(next.x - e.x, next.y - e.y);
  go(s, e, d.x, d.y, v);
}

function retreat(s, e, from, v) {
  const d = unit(e.x - from.x, e.y - from.y);
  go(s, e, d.x, d.y, v);
}

// Over the edge. The small are gone for good; an elite climbs back, much the worse for it.
function plummet(s, e, thrown) {
  emit(s, 'plummet', { id: e.id, kind: e.kind, x: e.x, y: e.y });
  if (thrown) {
    s.stats.shoves++;
    gainFlow(s, 6);
    gainSurge(s, 3);
  }
  const loss = e.maxHp * 0.35;
  if (!e.elite || e.hp <= loss) {
    kill(s, e, 'fell');
    return;
  }
  e.hp -= loss;
  const back = e.home ?? s.hero.lastGround;
  Object.assign(e, { x: back.x, y: back.y, kx: 0, ky: 0, thrown: false });
  stun(s, e, 1.2);
  emit(s, 'hit', { id: e.id, x: e.x, y: e.y, amount: Math.round(loss), crit: true, killed: false, source: 'fell' });
}

// Whether there is no way to walk from one place to another.
function cutOff(map, from, to) {
  const goal = Math.floor(to.y) * map.w + Math.floor(to.x);
  const seen = new Set([Math.floor(from.y) * map.w + Math.floor(from.x)]);
  for (const i of seen) {
    if (i === goal) return false;
    const x = i % map.w;
    const y = (i - x) / map.w;
    for (let k = 0; k < 4; k++) {
      if (!solid(map, x + AROUND[k][0], y + AROUND[k][1], false)) seen.add((y + AROUND[k][1]) * map.w + x + AROUND[k][0]);
    }
  }
  return true;
}

function slideBack(s, e) {
  const x = e.x;
  const y = e.y;
  const want = Math.hypot(e.kx, e.ky) * DT;
  moveCircle(s.map, e, e.kx * DT, e.ky * DT, girth(e), e.flying || e.thrown);
  if (e.thrown && want > 0.1 && Math.hypot(e.x - x, e.y - y) < want * 0.35) {
    // Thrown into a rock.
    e.kx = e.ky = 0;
    stun(s, e, 0.9);
    emit(s, 'crash', { x: e.x, y: e.y });
    damageEnemy(s, e, 6 * toughness(s) ** 0.7, x, y, 'crash');
    if (e.dead) return;
  }
  e.kx *= 0.86;
  e.ky *= 0.86;
  const force = Math.abs(e.kx) + Math.abs(e.ky);
  if (e.thrown && force < 5 && tileAt(s.map, e.x, e.y) === 'void') {
    plummet(s, e, true);
    return;
  }
  if (force < 0.1) {
    e.kx = e.ky = 0;
    // Thrown so far that it came down on an islet, with no way back: gone, as surely as over the edge.
    if (e.thrown && e.home && cutOff(s.map, e.home, e)) plummet(s, e, true);
    e.thrown = false;
  }
}

export function updateEnemies(s) {
  const h = s.hero;
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead) continue;
    if (e.asleep) {
      if (dist(e, h) >= WAKE) continue;
      pokeCamp(s, e.camp);
    }
    for (const timer of ['flash', 'slowed', 'rehit', 'trailHit', 'fieldHit', 'haloHit', 'guard', 'angry', 'thaw']) if (e[timer] > 0) e[timer] = Math.max(0, e[timer] - DT);
    if (level(s, 'midwinter') && dist(e, h) < 4.5) e.slowed = Math.max(e.slowed, 0.2);
    if (e.burning > 0) {
      e.burning = Math.max(0, e.burning - DT);
      e.burnTick += DT;
      if (e.burnTick >= 0.5) {
        e.burnTick = 0;
        burnTick(s, e);
        if (e.dead) continue;
      }
    }
    if (e.kx || e.ky) {
      slideBack(s, e);
      if (e.dead) continue;
    }
    // Stopped in the middle of a charge, with nothing underfoot.
    if (!e.flying && !e.boss && !e.thrown && e.mode !== 'charge' && tileAt(s.map, e.x, e.y) === 'void') {
      plummet(s, e, true);
      continue;
    }
    if (e.frozen > 0 || e.stun > 0) {
      e.frozen = Math.max(0, e.frozen - DT);
      e.stun = Math.max(0, e.stun - DT);
      continue;
    }
    if (e.boss) {
      const before = e.age;
      e.age += DT;
      if (before < TIRES && e.age >= TIRES) emit(s, 'bossTires', { id: e.id, kind: e.kind });
    }
    if (e.twists.length) twist(s, e, h);
    // Deeper creatures attack more often.
    e.cool -= DT * (e.twists.includes('swift') || e.angry > 0 ? 1.4 : 1) * (e.slowed > 0 ? 0.7 : 1) * (e.boss ? 1 : 1 + depthOf(s) * 0.06);
    if (e.mode === 'charge' || e.mode === 'swoop') rush(s, e);
    else if (e.mode === 'recover' || e.mode === 'stunned') {
      e.t -= DT;
      if (e.t <= 0) e.mode = 'chase';
    } else if (e.mode === 'beam') {
      e.t -= DT;
      if (e.t > 0) continue;
      s.rays = s.rays.filter((r) => r.owner !== e.id);
      rest(e, 0.8, 2.2);
    } else if (e.mode === 'spin') spin(s, e);
    else if (e.mode === 'jump') {
      const t = s.telegraphs.find((o) => o.owner === e.id && o.attack === 'jump');
      if (!t) {
        e.hop = 0;
        rest(e, 0.5, 1);
        continue;
      }
      // In the air for the second half of the warning.
      e.hop = clamp((t.progress - 0.3) / 0.7, 0, 1);
      if (e.hop > 0) {
        e.x += (t.x - e.x) * Math.min(1, DT / ((1 - t.progress) * t.dur + DT));
        e.y += (t.y - e.y) * Math.min(1, DT / ((1 - t.progress) * t.dur + DT));
      }
    } else if (e.mode !== 'windup') {
      if (e.boss) updateBoss(s, e);
      else behave(s, e, mark(s, e));
    }
  }
  separate(s);
}

function twist(s, e, h) {
  const d = dist(e, h);
  if (e.twists.includes('dragging') && d < 6.5 && d > 1.5 && e.mode !== 'recover') {
    const a = unit(e.x - h.x, e.y - h.y);
    pushHero(s, a.x * 1.7, a.y * 1.7);
  }
  if (e.twists.includes('charged') && (e.call -= DT) <= 0 && d < 9) {
    e.call = 3;
    telegraph(s, { owner: 0, by: e.kind, shape: 'circle', attack: 'strike', x: h.x, y: h.y, r: 1.4, dur: 1.05 });
  }
}

// Charging and swooping: a straight run along the telegraphed line that hurts on contact.
function rush(s, e) {
  const h = s.hero;
  const ram = e.mode === 'charge';
  const v = e.boss ? (e.kind === 'crown' ? 20 : 14.5) : ram ? 11 : 9.5;
  const step = Math.min(e.travel, v * DT * (e.twists.includes('swift') ? 1.3 : 1));
  const { x, y } = e;
  // A ram has eyes only for the hero, and will run straight off a cliff.
  moveCircle(s.map, e, e.dirX * step, e.dirY * step, e.boss ? 0.3 : girth(e), e.flying || !e.boss);
  e.travel -= step;
  e.facing = { x: e.dirX, y: e.dirY };
  if (!e.struck && !(ram && h.flying && !s.updraft) && dist(e, h) < e.r + h.r) e.struck = hurtHero(s, e.boss && s.progress.sky ? 2 : 1, e.kind, e);
  if (e.dead || (e.travel > 1e-6 && Math.hypot(e.x - x, e.y - y) >= step * 0.3)) return;
  if (!e.flying && tileAt(s.map, e.x, e.y) === 'void') plummet(s, e, true);
  else if (e.smash) {
    // The stag has met a stone.
    setTile(s, e.smash.x, e.smash.y, 'ground');
    Object.assign(e, { smash: null, mode: 'stunned', t: 3, cool: 0.6, count: 0 });
    emit(s, 'crash', { x: e.x, y: e.y });
  } else if (e.count > 0) {
    e.count--;
    AGAIN[e.kind](s, e);
  } else rest(e, ram ? 0.9 : 0.25, ram ? 1.7 : 1.5);
}

// ---------------------------------------------------------------- how each creature fights

function behave(s, e, to) {
  const c = CREATURES[e.kind];
  const d = dist(e, to);
  const a = unit(to.x - e.x, to.y - e.y);
  const high = to.flying && !s.updraft;
  const sees = () => clearPath(s.map, e.x, e.y, to.x, to.y, false);
  e.hidden = e.kind === 'shade' && d > Math.min(3, (s.light || 6) * 0.6);
  face(e, to.x, to.y, e.kind === 'shellback' ? 1.5 : 0);
  const keep = (near, far) => {
    if (d < near) retreat(s, e, to, c.speed);
    else if (d > far || !sees()) approach(s, e, to, c.speed);
  };
  switch (e.kind) {
    case 'spitter':
      if (e.cool <= 0 && d < 9 && sees()) {
        windup(s, e, { shape: 'line', attack: 'spit', x: e.x, y: e.y, x2: e.x + a.x * 8, y2: e.y + a.y * 8, width: 0.4, dur: 0.6 });
      } else keep(4, 6.5);
      break;
    case 'puff':
      if (d < 1.4 && !high) windup(s, e, { shape: 'circle', attack: 'burst', x: e.x, y: e.y, r: e.elite ? 2.6 : 1.8, dur: 0.62 });
      else approach(s, e, to, c.speed);
      break;
    case 'ram':
      if (e.cool <= 0 && d < 7.5 && !high && canWalk(s.map, e, to, 0.3)) {
        // The run goes on past the hero until it meets a rock, or the edge and a step beyond.
        let reach = 0;
        while (reach < d + 3 && circleFree(s.map, e.x + a.x * (reach + 0.25), e.y + a.y * (reach + 0.25), 0.3, false)) reach += 0.25;
        if (reach < d + 3 && circleFree(s.map, e.x + a.x * (reach + 0.5), e.y + a.y * (reach + 0.5), 0.3, true)) reach += 1.2;
        windup(s, e, { shape: 'line', attack: 'charge', x: e.x, y: e.y, x2: e.x + a.x * reach, y2: e.y + a.y * reach, width: e.r * 2, dur: 0.75 });
      } else approach(s, e, to, c.speed);
      break;
    case 'mole':
      if (e.cool > 0 && !e.buried) {
        keep(3, 5);
        break;
      }
      if (!e.buried) e.travel = 0;
      e.buried = true;
      e.travel += DT;
      // It cannot hold its breath for ever: caught up or not, it comes up in the end.
      if ((d < 0.9 && !high) || e.travel > 4) {
        windup(s, e, { shape: 'circle', attack: 'erupt', x: e.x, y: e.y, r: e.elite ? 2 : 1.35, dur: 0.6 });
        break;
      }
      e.mode = 'chase';
      approach(s, e, to, c.speed);
      break;
    case 'lobber':
      if (e.cool <= 0 && d < 9) {
        e.cool = 2.7;
        const at = high ? to.lastGround : to;
        telegraph(s, { owner: e.id, shape: 'circle', attack: 'blast', x: at.x, y: at.y, r: e.elite ? 2.2 : 1.5, dur: 1.05 });
      } else keep(4.5, 7.5);
      break;
    case 'gull':
      if (e.cool <= 0 && d < 8) {
        windup(s, e, { shape: 'line', attack: 'swoop', x: e.x, y: e.y, x2: to.x + a.x * 2.5, y2: to.y + a.y * 2.5, width: e.r * 2, dur: 0.65 });
      } else {
        // Wheel round the hero, closing to about four tiles.
        const pull = clamp((d - 4) / 2, -1, 1);
        const side = e.id % 2 ? 1 : -1;
        const v = unit(a.x * pull - a.y * side, a.y * pull + a.x * side);
        go(s, e, v.x, v.y, c.speed);
      }
      break;
    case 'wisp':
      if (e.cool <= 0 && s.map.spawns.length) {
        blink(s, e);
        e.step++;
        windup(s, e, { shape: 'ring', attack: 'wispring', x: e.x, y: e.y, r: 1.6, inner: 0.4, dur: 0.8 });
      } else approach(s, e, to, c.speed * 0.7);
      break;
    case 'coil': {
      if (e.cool > 0 || d > 8) {
        keep(3.5, 5.5);
        break;
      }
      // Lightning leaps to the nearest other coil, or without one straight at the hero.
      const twin = s.enemies.filter((o) => o !== e && o.kind === 'coil' && !o.dead && !o.asleep && dist(o, e) < 10).sort((p, q) => dist(p, e) - dist(q, e))[0];
      const end = twin ?? { x: e.x + a.x * 6.5, y: e.y + a.y * 6.5 };
      if (twin) {
        twin.cool = Math.max(twin.cool, 1.8);
        twin.mode = 'windup';
      }
      const t = windup(s, e, { shape: 'line', attack: 'arc', x: e.x, y: e.y, x2: end.x, y2: end.y, width: 0.8, dur: 0.85, rest: 1.6 });
      if (twin) {
        twin.mode = 'recover';
        twin.t = t.dur;
      }
      break;
    }
    case 'drum':
      if (e.cool <= 0) {
        e.cool = 3.2;
        for (const o of s.enemies) if (!o.dead && !o.asleep && o !== e && dist(o, e) < 8) o.angry = 3;
        emit(s, 'drumbeat', { x: e.x, y: e.y, r: 8 });
      } else keep(6, 8.5);
      break;
    case 'shade': {
      if (d > 6.5) {
        approach(s, e, to, c.speed);
        break;
      }
      if (e.cool > 0 || high) {
        // Prowl just out of reach.
        const side = e.id % 2 ? 1 : -1;
        const v = unit(a.x * clamp(d - 5, -1, 1) - a.y * side, a.y * clamp(d - 5, -1, 1) + a.x * side);
        go(s, e, v.x, v.y, c.speed * 0.7);
        break;
      }
      const back = { x: to.x - (to.facing?.x ?? 0) * 1.4, y: to.y - (to.facing?.y ?? 1) * 1.4 };
      if (circleFree(s.map, back.x, back.y, girth(e), e.flying)) Object.assign(e, back);
      face(e, to.x, to.y);
      e.hidden = false;
      windup(s, e, { shape: 'circle', attack: 'claw', x: e.x + e.facing.x * 0.7, y: e.y + e.facing.y * 0.7, r: e.elite ? 1.9 : 1.4, dur: 0.6 });
      break;
    }
    case 'gazer':
      if (e.cool <= 0 && d < 8) {
        // It aims a little to one side and sweeps across.
        const from = Math.atan2(a.y, a.x) + (random(s) < 0.5 ? 0.6 : -0.6);
        windup(s, e, { shape: 'line', attack: 'gaze', x: e.x, y: e.y, x2: e.x + Math.cos(from) * 9, y2: e.y + Math.sin(from) * 9, width: 0.5, dur: 0.85, sweep: 1.8, turn: 0.55, len: 8.5 });
      } else keep(3.5, 6);
      break;
    default: {
      // Biters: mites, shellbacks, splitters.
      const reach = e.r + to.r + 0.25;
      if (e.cool <= 0 && !high && d < reach) windup(s, e, { shape: 'circle', attack: 'bite', x: e.x, y: e.y, r: e.r + 0.7, dur: 0.42 });
      else if (d > reach - 0.3) approach(s, e, to, c.speed);
    }
  }
}

// Jump to a spawn point a few tiles from the hero, or stay put if none suits.
function blink(s, e) {
  const spots = s.map.spawns;
  for (let tries = 0; tries < 8 && spots.length; tries++) {
    const at = spots[randInt(s, spots.length)];
    const d = dist(at, s.hero);
    if (d > 3 && d < 7) {
      e.x = at.x;
      e.y = at.y;
      return;
    }
  }
}

function separate(s) {
  const list = s.enemies;
  const still = (e) => e.dead || e.buried || e.mode === 'charge' || e.mode === 'swoop' || e.mode === 'jump' || e.thrown;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (still(a)) continue;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      const reach = a.r + b.r;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (Math.abs(dx) >= reach || Math.abs(dy) >= reach || a.flying !== b.flying || still(b)) continue;
      const d = Math.hypot(dx, dy);
      if (d >= reach) continue;
      const push = (reach - d) * 0.25;
      const ux = d > 1e-6 ? dx / d : 1;
      const uy = d > 1e-6 ? dy / d : 0;
      if (!a.boss) moveCircle(s.map, a, -ux * push, -uy * push, girth(a), a.flying);
      if (!b.boss) moveCircle(s.map, b, ux * push, uy * push, girth(b), b.flying);
    }
  }
}

// ---------------------------------------------------------------- keepers and lair bosses

// What each one does, in order, in each of its three phases.
const PATTERNS = {
  roc: [['swoop', 'feather', 'swoop', 'call'], ['swoop', 'feather', 'gale', 'swoop', 'call'], ['swoop', 'gale', 'feather', 'swoop', 'shed']],
  stag: [['charge', 'stomp', 'charge'], ['stones', 'charge', 'stomp', 'charge'], ['stones', 'charge', 'gale', 'charge', 'stomp']],
  thunderhead: [['strike', 'rain', 'sparks', 'strike', 'rain'], ['chase', 'rain', 'sparks', 'strike'], ['chase', 'cross', 'sparks', 'strike', 'chase']],
  twins: [['arc', 'toll', 'arc'], ['arc', 'arc', 'toll'], ['toll', 'dive', 'toll', 'chase']],
  crown: [['ring', 'dash', 'ring', 'collapse', 'dash'], ['ring', 'dash', 'spiral', 'collapse', 'dash'], ['spiral', 'dash', 'ring', 'collapse', 'dash', 'shed']],
  moth: [['spiral', 'dive', 'lamps'], ['spiral', 'dive', 'lamps', 'brood', 'dive'], ['spiral', 'lamps', 'dive', 'lamps', 'spiral', 'dive']],
  queen: [['brood', 'slam', 'charge'], ['brood', 'charge', 'slam'], ['charge', 'brood', 'slam', 'charge']],
  anvil: [['leap', 'quake'], ['leap', 'quake', 'leap'], ['leap', 'quake']],
  wraith: [['sparks', 'gaze', 'slip'], ['slip', 'sparks', 'gaze', 'slip'], ['slip', 'gaze', 'slip', 'sparks']],
};
const SUMMONS = { roc: 'gull', queen: 'mite', moth: 'wisp' };

function updateBoss(s, e) {
  const h = s.hero;
  face(e, h.x, h.y);
  const d = dist(e, h);
  if (e.cool > 0) {
    // Between attacks a boss drifts to a comfortable distance, and the bells to either side of the hero.
    const v = BOSSES[e.kind].speed;
    const twin = e.kind === 'twins' && s.enemies.find((o) => o.boss && o !== e && !o.dead);
    if (twin) {
      const a = s.tick * 0.012 + (e.id < twin.id ? 0 : Math.PI);
      const to = unit(h.x + Math.cos(a) * 4.4 - e.x, h.y + Math.sin(a) * 4.4 - e.y);
      go(s, e, to.x, to.y, v * 1.6);
    } else if (d > 6) approach(s, e, h, v);
    else if (d < 3) go(s, e, -e.facing.x, -e.facing.y, v * 0.6);
    return;
  }
  const pattern = PATTERNS[e.kind][e.phase - 1];
  MOVES[pattern[e.step++ % pattern.length]](s, e, h);
}

const inside = (s, x, y) => ({ x: clamp(x, 2, s.map.w - 2), y: clamp(y, 2, s.map.h - 2) });

function swoopAt(s, e, past, attack, dur, damage = 1) {
  const h = s.hero;
  const a = unit(h.x - e.x, h.y - e.y);
  const to = inside(s, h.x + a.x * past, h.y + a.y * past);
  windup(s, e, { shape: 'line', attack, x: e.x, y: e.y, x2: to.x, y2: to.y, width: e.r * 2, dur, damage });
}

function groundCharge(s, e) {
  const h = s.hero;
  const a = unit(h.x - e.x, h.y - e.y);
  let reach = 0;
  while (reach < 16 && circleFree(s.map, e.x + a.x * (reach + 0.25), e.y + a.y * (reach + 0.25), 0.3, false)) reach += 0.25;
  // A stone at the end of the run? Then this is going to hurt.
  e.smash = null;
  for (let r = reach; r < reach + 1.1 && !e.smash; r += 0.2) {
    const x = e.x + a.x * r;
    const y = e.y + a.y * r;
    if (tileAt(s.map, x, y) === 'rock') e.smash = { x, y };
  }
  windup(s, e, { shape: 'line', attack: 'stagcharge', x: e.x, y: e.y, x2: e.x + a.x * reach, y2: e.y + a.y * reach, width: e.r * 2, dur: e.phase === 3 ? 0.7 : 0.9 });
}

const AGAIN = {
  roc: (s, e) => swoopAt(s, e, 6, 'rocswoop', 0.6),
  stag: groundCharge,
  queen: groundCharge,
  crown: (s, e) => swoopAt(s, e, 3, 'blinkdash', 0.6, 2),
  moth: (s, e) => swoopAt(s, e, 5, 'rocswoop', 0.55),
  twins: (s, e) => swoopAt(s, e, 4, 'rocswoop', 0.55),
};

function featherAim(s, e) {
  const h = s.hero;
  const a = unit(h.x - e.x, h.y - e.y);
  windup(s, e, { shape: 'line', attack: 'feather', x: e.x, y: e.y, x2: e.x + a.x * 9, y2: e.y + a.y * 9, width: 0.6, dur: 0.55 });
}

function ringAim(s, e, attack, gap, shotSpeed) {
  windup(s, e, { shape: 'ring', attack, x: e.x, y: e.y, r: 2.6, inner: e.r, dur: 1 - e.phase * 0.13, gap, shotSpeed });
}

function leap(s, e) {
  const h = s.hero;
  windup(s, e, { shape: 'circle', attack: 'jump', x: h.flying ? h.lastGround.x : h.x, y: h.flying ? h.lastGround.y : h.y, r: 2.3, dur: 1.05 - e.phase * 0.1, damage: 1 });
  e.mode = 'jump';
}

function strikeAt(s, e, x, y, r, dur, damage = 1, attack = 'strike') {
  telegraph(s, { owner: e.id, shape: 'circle', attack, x, y, r, dur, damage });
}

const MOVES = {
  swoop(s, e) {
    e.count = e.phase - 1;
    swoopAt(s, e, 6, 'rocswoop', 1.15 - e.phase * 0.13);
  },
  dive(s, e) {
    e.count = e.phase;
    AGAIN[e.kind](s, e);
  },
  dash(s, e) {
    blink(s, e);
    e.count = e.phase === 1 ? 0 : 2;
    AGAIN.crown(s, e);
  },
  charge(s, e) {
    e.count = e.phase - 1;
    groundCharge(s, e);
  },
  feather(s, e) {
    e.count = 2 + e.phase;
    featherAim(s, e);
  },
  gale(s, e, h) {
    // One beat of the wings, and a wall of wind to lean into.
    const a = unit(h.x - e.x, h.y - e.y);
    s.weather = { kind: 'gust', phase: 'warn', left: 0.7, dx: a.x, dy: a.y, once: true };
    emit(s, 'gust', { dx: a.x, dy: a.y });
    rest(e, 0.6, 0.5);
  },
  call: summon,
  brood: summon,
  stomp(s, e, h) {
    if (dist(e, h) > 5) {
      // Too far off to stamp on: run them down instead.
      e.count = 0;
      groundCharge(s, e);
      return;
    }
    windup(s, e, { shape: 'circle', attack: 'slam', x: e.x, y: e.y, r: 2.8, dur: 0.9, shots: 8 + e.phase * 3 });
  },
  slam(s, e) {
    windup(s, e, { shape: 'circle', attack: 'slam', x: e.x, y: e.y, r: 2.6, dur: 0.8, shots: 6 + e.phase * 2 });
  },
  stones(s, e, h) {
    for (let i = 0; i < 4; i++) {
      const at = inside(s, h.x + (random(s) - 0.5) * 11, h.y + (random(s) - 0.5) * 11);
      strikeAt(s, e, Math.floor(at.x) + 0.5, Math.floor(at.y) + 0.5, 1.1, 1.1 + i * 0.12, 1, 'rockfall');
    }
    rest(e, 1, 1);
  },
  strike(s, e, h) {
    strikeAt(s, e, h.x, h.y, 1.8, 1);
    for (let i = 2 + e.phase * 3; i > 0; i--) strikeAt(s, e, h.x + (random(s) - 0.5) * 11, h.y + (random(s) - 0.5) * 11, 1.5, 1 + random(s) * 0.5);
    rest(e, 1.1, 1.5);
  },
  chase(s, e, h) {
    // Bolts walk after the hero, each where they will be if they keep going.
    for (let i = 0; i < 7; i++) strikeAt(s, e, h.x + h.vx * 0.22 * i, h.y + h.vy * 0.22 * i, 1.3, 0.75 + i * 0.24);
    rest(e, 1.6, 1.2);
  },
  rain(s, e) {
    lanes(s, e, random(s) < 0.5);
    rest(e, 1.5, 1.8);
  },
  cross(s, e) {
    lanes(s, e, true);
    lanes(s, e, false, 1.3);
    rest(e, 2.4, 1.6);
  },
  sparks(s, e) {
    const n = 2 + e.phase;
    for (let i = 0; i < n; i++) enemyShot(s, 'spark', e.x, e.y, (i / n) * TAU, 2.7, e.kind, { homing: 2.7, life: 5, r: 0.3 });
    rest(e, 0.6, 1.3);
  },
  arc(s, e, h) {
    const twin = s.enemies.find((o) => o.boss && o !== e && !o.dead);
    if (!twin) {
      MOVES.toll(s, e, h);
      return;
    }
    const a = unit(twin.x - e.x, twin.y - e.y);
    windup(s, e, { shape: 'line', attack: 'arc', x: e.x - a.x * 2, y: e.y - a.y * 2, x2: twin.x + a.x * 2, y2: twin.y + a.y * 2, width: 1, dur: 0.95 - e.phase * 0.08, rest: 1.3 });
  },
  toll(s, e) {
    e.count = e.phase === 3 ? 2 : 1;
    ringAim(s, e, 'toll', (random(s) < 0.5 ? -1 : 1) * 0.4, 3.8);
  },
  ring(s, e) {
    e.count = 1 + e.phase;
    ringAim(s, e, 'ring', (random(s) < 0.5 ? -1 : 1) * 0.5, 3.6);
  },
  spiral(s, e) {
    Object.assign(e, { mode: 'spin', t: 1.6 + e.phase * 0.5, tx: random(s) * TAU, ty: random(s) < 0.5 ? -1 : 1, call: 0.5 });
    emit(s, 'spin', { x: e.x, y: e.y });
  },
  collapse(s, e, h) {
    for (let i = 0; i < 2 + e.phase; i++) {
      strikeAt(s, e, h.x + (i ? (random(s) - 0.5) * 8 : 0), h.y + (i ? (random(s) - 0.5) * 8 : 0), 1.7, 1.05 + i * 0.15, 2, 'collapse');
    }
    rest(e, 1, 1.4);
  },
  lamps(s, e, h) {
    // A wheel of circles closing on the hero, one after another round the clock.
    const n = 5 + e.phase;
    const from = random(s) * TAU;
    for (let i = 0; i < n; i++) strikeAt(s, e, h.x + Math.cos(from + (i / n) * TAU) * 2.5, h.y + Math.sin(from + (i / n) * TAU) * 2.5, 1.5, 0.95 + i * 0.16, 1, 'collapse');
    rest(e, 1.3, 1.1);
  },
  quake(s, e, h) {
    const from = Math.atan2(h.y - e.y, h.x - e.x);
    const n = 3 + e.phase;
    for (let i = 0; i < n; i++) {
      const a = from + (i / n) * TAU;
      telegraph(s, { owner: e.id, shape: 'line', attack: 'quake', x: e.x, y: e.y, x2: e.x + Math.cos(a) * 11, y2: e.y + Math.sin(a) * 11, width: 1.2, dur: 0.85 });
    }
    rest(e, 1.1, 0.8);
  },
  leap(s, e) {
    e.count = e.phase;
    leap(s, e);
  },
  slip(s, e, h) {
    const back = { x: h.x - h.facing.x * 1.6, y: h.y - h.facing.y * 1.6 };
    e.x = back.x;
    e.y = back.y;
    face(e, h.x, h.y);
    windup(s, e, { shape: 'circle', attack: 'claw', x: e.x + e.facing.x * 0.9, y: e.y + e.facing.y * 0.9, r: 1.9, dur: 0.7 });
  },
  gaze(s, e, h) {
    const from = Math.atan2(h.y - e.y, h.x - e.x) + (random(s) < 0.5 ? 0.8 : -0.8);
    windup(s, e, { shape: 'line', attack: 'gaze', x: e.x, y: e.y, x2: e.x + Math.cos(from) * 11, y2: e.y + Math.sin(from) * 11, width: 0.5, dur: 0.8, sweep: 2.4, turn: 0.75 + e.phase * 0.1, len: 11 });
  },
  shed(s, e) {
    // In its fury it breaks up the edge of the arena, once.
    if (!s.shed) {
      s.shed = true;
      shedEdge(s);
    }
    rest(e, 0.6, 0.6);
  },
};

function summon(s, e) {
  const kind = SUMMONS[e.kind];
  const want = kind === 'mite' ? 4 + e.phase * 2 : 1 + e.phase;
  for (let i = s.enemies.filter((m) => m.kind === kind).length; i < want; i++) warn(s, kind);
  rest(e, 0.9, 1.2);
}

// Lanes fall one after another across the island, with gaps to stand in.
function lanes(s, e, across, wait = 0) {
  const flip = random(s) < 0.5;
  const size = across ? s.map.h : s.map.w;
  let at = 3 + random(s) * 4;
  for (let i = 0; at < size - 2; i++, at += 5.4 - e.phase * 0.4) {
    const p = flip ? size - at : at;
    const line = across ? { x: 1, y: p, x2: s.map.w - 1, y2: p } : { x: p, y: 1, x2: p, y2: s.map.h - 1 };
    telegraph(s, { owner: e.id, shape: 'line', attack: 'rain', ...line, width: 2, dur: 1 + wait + i * 0.2 });
  }
}

// A turning fountain of shots.
function spin(s, e) {
  e.t -= DT;
  e.call -= DT;
  if (e.call <= 0) {
    e.call = 0.16;
    const arms = e.phase === 3 ? 3 : 2;
    for (let i = 0; i < arms; i++) enemyShot(s, e.kind === 'crown' ? 'eclipse' : 'wisp', e.x, e.y, e.tx + (i / arms) * TAU, 3.7, e.kind);
    e.tx += 0.27 * e.ty;
  }
  if (e.t <= 0) rest(e, 0.7, 1);
}

// ---------------------------------------------------------------- the ground itself

function setTile(s, x, y, tile) {
  const i = Math.floor(y) * s.map.w + Math.floor(x);
  const was = s.map.tiles[i];
  if (was === tile || !['ground', 'rock'].includes(was)) return;
  // A stone never lands on a gate, or on the hero.
  if (tile === 'rock' && (dist(s.hero, { x, y }) < 1.2 || s.map.gateSpots.some((g) => dist(g, { x, y }) < 2.5))) return;
  s.map.tiles[i] = tile;
  if (tile === 'rock') s.stones.push(i);
  s.flowAt = -1;
  emit(s, 'terrain', { kind: tile === 'rock' ? 'stone' : 'smash', tiles: [{ x: Math.floor(x), y: Math.floor(y) }] });
}

// The stones a keeper called down go with it, so that none can wall off the way out.
export function clearStones(s) {
  const tiles = s.stones.filter((i) => s.map.tiles[i] === 'rock');
  s.stones = [];
  if (!tiles.length) return;
  for (const i of tiles) s.map.tiles[i] = 'ground';
  s.flowAt = -1;
  emit(s, 'terrain', { kind: 'smash', tiles: tiles.map((i) => ({ x: i % s.map.w, y: Math.floor(i / s.map.w) })) });
}

/** Tiles that will give way, each `at` seconds from now: [{ i, at }]. They crack a moment before. */
export function crumble(s, list) {
  s.fall = list.map(({ i, at }) => ({ i, at: Math.round((s.fallClock + at) * 4) / 4 })).sort((a, b) => a.at - b.at);
}

// The land falls away from the start upward, all but the ground by the gates.
export function crumbleBehind(s, speed) {
  const { w, tiles, gateSpots } = s.map;
  const safe = Math.max(...gateSpots.map((g) => g.y)) + 2;
  const from = s.hero.y + 3;
  const list = [];
  tiles.forEach((t, i) => {
    const y = Math.floor(i / w);
    if (t !== 'void' && y > safe) list.push({ i, at: 3 + Math.max(0, from - y) / speed + random(s) * 0.9 });
  });
  crumble(s, list);
}

function shedEdge(s) {
  const { w, h, tiles, gateSpots } = s.map;
  const mid = { x: w / 2, y: h / 2 };
  const list = [];
  tiles.forEach((t, i) => {
    const x = (i % w) + 0.5;
    const y = Math.floor(i / w) + 0.5;
    const d = Math.hypot((x - mid.x) / 7.5, (y - mid.y) / 8.5);
    // A path stays open from the middle to each gate.
    if (t === 'void' || d < 1 || gateSpots.some((g) => inLine({ x: g.x, y: g.y, x2: mid.x, y2: mid.y, width: 4 }, x, y, 0) || dist(g, { x, y }) < 2.6)) return;
    list.push({ i, at: 1.4 + (1.7 - Math.min(1.7, d)) * 3 + random(s) * 0.6 });
  });
  crumble(s, list);
}

export function updateGround(s) {
  if (!s.fall.length && !s.crumbling.length) return;
  s.fallClock += DT;
  const cracked = s.fall.filter((f) => f.at - 1 <= s.fallClock && !s.crumbling.includes(f.i));
  if (cracked.length) {
    s.crumbling.push(...cracked.map((f) => f.i));
    emit(s, 'crack', { x: (cracked[0].i % s.map.w) + 0.5, y: Math.floor(cracked[0].i / s.map.w) + 0.5 });
  }
  const due = s.fall.filter((f) => f.at <= s.fallClock);
  if (!due.length) return;
  s.fall = s.fall.filter((f) => f.at > s.fallClock);
  const gone = due.map((f) => f.i);
  s.crumbling = s.crumbling.filter((i) => !gone.includes(i));
  for (const i of gone) s.map.tiles[i] = 'void';
  s.flowAt = -1;
  const lost = (p) => tileAt(s.map, p.x, p.y) === 'void';
  s.vents = s.vents.filter((v) => !lost(v));
  emit(s, 'terrain', { kind: 'crumble', tiles: gone.map((i) => ({ x: i % s.map.w, y: Math.floor(i / s.map.w) })) });
  s.pickups = s.pickups.filter((p) => p.pulled || p.kind === 'chest' && !p.cache || !lost(p) || !gone.includes(Math.floor(p.y) * s.map.w + Math.floor(p.x)));
  for (const e of s.enemies) if (!e.dead && !e.flying && !e.boss && lost(e)) plummet(s, e, false);
  for (const e of s.enemies) if (e.boss && !e.flying && lost(e)) Object.assign(e, { x: s.map.w / 2, y: s.map.h / 2 });
  dropHero(s);
}

// ---------------------------------------------------------------- weather, light and traps

export function updateWeather(s) {
  const h = s.hero;
  const awake = s.enemies.some((e) => !e.asleep && !e.dead);
  const w = s.weather;
  if (w) {
    w.left -= DT;
    if (w.kind === 'gust') {
      if (w.phase === 'on') {
        const v = 2.6 * Math.min(1, w.left * 3);
        pushHero(s, w.dx * v, w.dy * v);
        for (const e of s.enemies) if (!e.dead && !e.asleep && !e.boss && !e.buried) moveCircle(s.map, e, w.dx * v * DT, w.dy * v * DT, girth(e), e.flying);
        for (const b of s.shots) {
          b.x += w.dx * v * 0.6 * DT;
          b.y += w.dy * v * 0.6 * DT;
        }
      }
      if (w.left <= 0) turnWeather(s, w, () => {
        const a = random(s) * TAU;
        w.dx = Math.cos(a);
        w.dy = Math.sin(a);
        emit(s, 'gust', { dx: w.dx, dy: w.dy });
      });
    } else if (w.kind === 'storm') {
      // Bolts fall near the hero whenever there is a fight, and do not care whom they hit.
      if (awake && s.status === 'play' && w.left <= 0) {
        w.left = 2.6 + random(s) * 1.6;
        const a = random(s) * TAU;
        const off = random(s) * 2.4;
        telegraph(s, { owner: 0, by: 'lightning', shape: 'circle', attack: 'bolt', x: h.x + Math.cos(a) * off, y: h.y + Math.sin(a) * off, r: 1.6, dur: 1.2 });
      }
    } else if (w.left <= 0) turnWeather(s, w, () => emit(s, 'eclipse', {}));
  }
  if (owes(s, 'thunder') && awake && s.status === 'play' && (s.hunted -= DT) <= 0) {
    s.hunted = 4.5;
    telegraph(s, { owner: 0, by: 'lightning', shape: 'circle', attack: 'bolt', x: h.x, y: h.y, r: 1.5, dur: 1.1 });
  }
  // The dark: flow pushes it back, an eclipse lets it in.
  if (s.dark) {
    const want = s.dark + h.flowTier * 0.8 - (w?.kind === 'eclipse' && w.phase === 'on' ? 1.9 : 0) + (s.status === 'cleared' ? 6 : 0);
    s.light += (want - s.light) * Math.min(1, DT * 3);
  }
}

// calm -> warn -> on -> calm. A gust called up by a boss blows once.
function turnWeather(s, w, onWarn) {
  if (w.phase === 'calm') {
    w.phase = 'warn';
    w.left = WIND.warn;
    onWarn();
  } else if (w.phase === 'warn') {
    w.phase = 'on';
    w.left = w.kind === 'eclipse' ? 4 : WIND.on;
  } else {
    w.phase = 'calm';
    w.left = WIND.calm[0] + random(s) * (WIND.calm[1] - WIND.calm[0]);
    if (w.once) s.weather = null;
  }
}

// A vault: every chest opened wakes more darts and falling stones.
export function updateTrap(s) {
  const g = s.trap;
  if (!g || !g.opened) return;
  g.wait -= DT;
  if (g.wait > 0) return;
  g.wait = [0, 1.7, 1.25, 0.8][g.opened];
  const h = s.hero;
  const across = random(s) < 0.5;
  for (let i = 0; i < g.opened; i++) {
    const off = i ? (random(s) - 0.5) * 9 : 0;
    const line = across ? { x: 1, y: h.y + off, x2: s.map.w - 1, y2: h.y + off } : { x: h.x + off, y: 1, x2: h.x + off, y2: s.map.h - 1 };
    telegraph(s, { owner: 0, by: 'trap', shape: 'line', attack: 'dart', ...line, width: 0.9, dur: 0.95 });
  }
  if (g.opened > 1) telegraph(s, { owner: 0, by: 'trap', shape: 'circle', attack: 'blast', x: h.x + h.vx * 0.5, y: h.y + h.vy * 0.5, r: 1.4, dur: 1.1 });
}
