// Windfall: the hero. Moving, dashing, perfect dodges, flying, being hurt, flow and what is picked up.
// The contract for the state these functions change is at the top of engine.js.

import { blast, damageEnemy, fireShot, freeze, knock, nearest, startSurge, zap } from './arms.js';
import { DT, emit, grown, hasSet, headwind, level, owes } from './common.js';
import { FLOW, HERO, STREAKS } from './content.js';
import { circleFree, clamp, dist, inLine, moveCircle, pushOut, tileAt, unit } from './terrain.js';

const FOCUS = 2.5;
const FLOW_REST = 1.5;
const STREAK_TIME = 4;
// How long before a blow lands a dash still counts as dodging it.
const LAST_MOMENT = 0.28;
const MAX_MOTES = 60;

// ---------------------------------------------------------------- flow, streak and the Surge meter

export function gainFlow(s, n) {
  const h = s.hero;
  h.flow = Math.min(100, h.flow + n);
  h.flowRest = FLOW_REST;
  s.stats.flowPeak = Math.max(s.stats.flowPeak, h.flow);
  retier(s);
}

function loseFlow(s, n) {
  s.hero.flow = Math.max(0, s.hero.flow - n);
  retier(s);
}

// A tier is reached at its mark and lost only a little below it, so it does not flicker.
function retier(s) {
  const h = s.hero;
  const was = h.flowTier;
  while (h.flowTier < FLOW.length - 1 && h.flow >= FLOW[h.flowTier + 1].from) h.flowTier++;
  while (h.flowTier > 0 && h.flow < FLOW[h.flowTier].from - 6) h.flowTier--;
  if (h.flowTier !== was) emit(s, 'flow', { tier: h.flowTier, up: h.flowTier > was });
}

export function gainSurge(s, n) {
  const h = s.hero;
  if (h.surge >= 100 || s.surging) return;
  h.surge = Math.min(100, h.surge + n * (1 + 0.3 * level(s, 'overcharge')) * (owes(s, 'thunder') ? 2 : 1) * (1 + 0.1 * h.flowTier));
  if (h.surge >= 100) emit(s, 'surgeReady', {});
}

export function addStreak(s) {
  const k = s.streak;
  k.n++;
  k.left = STREAK_TIME;
  s.stats.streakBest = Math.max(s.stats.streakBest, k.n);
  const step = STREAKS.findIndex((m) => m.at === k.n);
  if (step >= 0) {
    emit(s, 'streak', { n: k.n, text: STREAKS[step].text, step: step + 1 });
    gainSurge(s, 6);
  }
}

function updateFlow(s) {
  const h = s.hero;
  if (s.status !== 'play') return;
  s.streak.left -= DT;
  if (s.streak.left <= 0) s.streak.n = 0;
  h.flowRest -= DT;
  if (h.flowRest > 0) return;
  const drain = (5 + h.flowTier * 3) * (owes(s, 'hunger') ? 2 : 1) * (headwind(s, 7) ? 1.5 : 1) * (level(s, 'unshaken') ? 0.6 : 1);
  loseFlow(s, drain * DT);
}

// ---------------------------------------------------------------- hearts

export function heal(s, n) {
  const h = s.hero;
  const amount = Math.min(n, h.maxHp - h.hp);
  if (amount <= 0) return;
  h.hp += amount;
  emit(s, 'heal', { amount, hp: h.hp });
}

export function addMotes(s, n) {
  n *= hasSet(s, 'hoard') ? 2 : 1;
  s.hero.motes += n;
  s.stats.motes += n;
}

function loseHearts(s, amount, by) {
  const h = s.hero;
  amount = Math.min(amount, h.hp);
  h.hp -= amount;
  h.invuln = HERO.invuln;
  h.flash = 0.3;
  s.stats.damage += amount;
  s.hurtHere = true;
  s.streak.n = 0;
  loseFlow(s, level(s, 'unshaken') ? 8 : 30);
  emit(s, 'heroHurt', { amount, hp: h.hp, by });
  if (h.hp <= 0 && level(s, 'phoenix') && !h.risen) {
    h.risen = true;
    h.hp = Math.min(3, h.maxHp);
    h.invuln = 2;
    emit(s, 'revive', { hp: h.hp });
    blast(s, h.x, h.y, 3.5, grown(s, 14), 'static', 12);
  }
  if (h.hp <= 0) {
    s.status = 'dead';
    s.offer = null;
    emit(s, 'dead', { by });
  }
}

// An attack reaches the hero. Returns false if it passed them by. `foe` is the attacker, if it is close.
export function hurtHero(s, amount, by, foe = null) {
  const h = s.hero;
  if (s.status === 'dead') return false;
  if (h.dashing || h.dashGrace > 0) {
    if (by !== 'thorn') perfectDodge(s);
    return false;
  }
  if (h.invuln > 0) return false;
  if (h.aegis) {
    h.aegis = false;
    h.invuln = HERO.invuln;
    emit(s, 'heroBlock', { x: h.x, y: h.y });
    return true;
  }
  loseHearts(s, amount * (owes(s, 'brittle') ? 2 : 1), by);
  if (s.status === 'dead') return true;
  const shock = level(s, 'static');
  if (shock) blast(s, h.x, h.y, 3, grown(s, 8 * shock), 'static', 9);
  if (foe && level(s, 'mirror')) damageEnemy(s, foe, grown(s, 14), h.x, h.y, 'reflect');
  return true;
}

// ---------------------------------------------------------------- dashing and the perfect dodge

const covers = (t, h) => (t.shape === 'circle' ? Math.hypot(h.x - t.x, h.y - t.y) < t.r + h.r : t.shape === 'line' && inLine(t, h.x, h.y, h.r));

// Is a blow about to land on the hero this very moment? Aiming lines do no harm themselves, so they do not count.
function inDanger(s) {
  const h = s.hero;
  return s.telegraphs.some((t) => t.hurts && (1 - t.progress) * t.dur <= LAST_MOMENT && covers(t, h))
    || s.shots.some((b) => b.hostile && dist(b, h) < 1.35 && b.vx * (h.x - b.x) + b.vy * (h.y - b.y) > 0)
    || s.enemies.some((e) => (e.mode === 'charge' || e.mode === 'swoop') && !e.struck && dist(e, h) < e.r + h.r + 1.5
      && e.dirX * (h.x - e.x) + e.dirY * (h.y - e.y) > 0);
}

function perfectDodge(s) {
  const h = s.hero;
  if (h.dodged) return;
  h.dodged = true;
  h.focus = FOCUS;
  h.dashCharges = Math.min(h.dashMax, h.dashCharges + 1);
  if (h.dashCharges === h.dashMax) h.dashRecharge = 1;
  s.stats.perfects++;
  emit(s, 'perfect', { x: h.x, y: h.y });
  gainFlow(s, 14);
  gainSurge(s, 9);
  if (hasSet(s, 'sky')) h.airLeft = h.airMax;
  if (level(s, 'coldsnap')) {
    emit(s, 'explode', { x: h.x, y: h.y, r: 3.4, kind: 'frost' });
    for (const e of s.enemies) if (!e.dead && dist(e, h) < 3.4 + e.r) freeze(s, e, 1.8);
  }
  if (level(s, 'grace') && ++h.graces >= 4) {
    h.graces = 0;
    heal(s, 1);
  }
}

function startDash(s, dx, dy) {
  const h = s.hero;
  if (h.dashCharges === h.dashMax) h.dashRecharge = 0;
  h.dashCharges--;
  h.dodged = false;
  if (inDanger(s)) perfectDodge(s);
  h.dashing = true;
  h.dashTime = HERO.dashTime;
  h.dashDir = unit(dx, dy);
  h.shoved.length = 0;
  h.zapped.length = 0;
  h.wakeAt = 0;
  const length = speed(s) * HERO.dashSpeed * HERO.dashTime;
  h.dashLeft = length;
  h.dashOver = false;
  if (!h.flying) {
    // Sky can be dashed across only when the dash comes down on solid ground beyond it.
    let landing = 0;
    let crossed = false;
    let over = false;
    for (let d = 0.1; d <= length + 1e-9; d += 0.1) {
      const x = h.x + h.dashDir.x * d;
      const y = h.y + h.dashDir.y * d;
      if (!circleFree(s.map, x, y, h.r, true)) break;
      if (tileAt(s.map, x, y) === 'void') over = true;
      else if (circleFree(s.map, x, y, h.r, false)) {
        landing = d;
        crossed = over;
      }
    }
    if (crossed) {
      h.dashOver = true;
      h.dashLeft = landing;
    }
  }
  emit(s, 'dash', { x: h.x, y: h.y, dx: h.dashDir.x, dy: h.dashDir.y });
  if (level(s, 'afterimage')) s.decoys.push({ x: h.x, y: h.y, r: h.r, life: 1, flying: false });
  if ([h.weapon, h.offhand].some((w) => w?.id === 'lance' && w.level === 4)) {
    for (let i = 0; i < 8; i++) fireShot(s, 'lance', h.x, h.y, (i / 8) * Math.PI * 2, 17, { r: 0.45, damage: 7, pierce: 99, range: 7 });
  }
}

// What a dash does to those it passes. Anyone small enough is thrown aside, and off the island if it is near.
function dashThrough(s) {
  const h = s.hero;
  const gale = level(s, 'galestep');
  const n = s.enemies.length;
  for (let i = 0; i < n; i++) {
    const e = s.enemies[i];
    if (e.dead || e.buried || h.shoved.includes(e.id) || dist(e, h) > e.r + h.r + 0.35) continue;
    h.shoved.push(e.id);
    // Thrown the way the dash goes, and a little to the side it was passed on.
    const side = unit(e.x - h.x + h.dashDir.x * 1.6, e.y - h.y + h.dashDir.y * 1.6);
    knock(s, e, e.x - side.x, e.y - side.y, gale ? 30 : 17, true);
    if (!e.boss) emit(s, 'shove', { id: e.id, x: e.x, y: e.y });
    if (gale) damageEnemy(s, e, grown(s, 9), h.x, h.y, 'gale');
  }
  if (level(s, 'stormstep')) {
    const e = nearest(s, h.x, h.y, 2.6, h.zapped);
    if (e) {
      h.zapped.push(e.id);
      zap(s, h, e, grown(s, 8));
    }
  }
  if (level(s, 'emberwake')) {
    h.wakeAt -= DT;
    if (h.wakeAt <= 0) {
      h.wakeAt = 0.045;
      s.fields.push({ x: h.x, y: h.y, r: 0.7, life: 1, dur: 2.6, damage: grown(s, 2.2) });
    }
  }
}

// ---------------------------------------------------------------- flight

const flightTime = (s) => [0, 1.6, 3.5, 0][level(s, 'wings')];

export function setAir(s) {
  const h = s.hero;
  h.unlimited = level(s, 'wings') === 3 || s.updraft;
  h.airMax = h.flying ? h.airMax : flightTime(s) || 3;
  h.air = h.unlimited ? 1 : clamp(h.airLeft / h.airMax, 0, 1);
}

export function fillAir(s) {
  s.hero.airLeft = flightTime(s);
  setAir(s);
}

function liftOff(s, seconds, source) {
  const h = s.hero;
  if (!h.flying) {
    h.flying = true;
    h.flightAge = 0;
    s.stats.flights++;
    emit(s, 'liftoff', { x: h.x, y: h.y, source });
  }
  h.airLeft = Math.max(h.airLeft, seconds);
  h.airMax = Math.max(flightTime(s), seconds);
}

function endFlight(s) {
  const h = s.hero;
  h.flying = false;
  h.pushTime = 0;
  const under = tileAt(s.map, h.x, h.y);
  if (under === 'void' || under === 'rock') {
    fall(s);
    return;
  }
  pushOut(s.map, h, h.r, false);
  emit(s, 'land', { x: h.x, y: h.y });
  if (level(s, 'divebomb')) blast(s, h.x, h.y, 2.8, grown(s, 14), 'divebomb', 14);
}

// Swept back onto the island, one heart the poorer.
function fall(s) {
  const h = s.hero;
  const from = { x: h.x, y: h.y };
  const to = safeGround(s, h.lastGround);
  h.x = to.x;
  h.y = to.y;
  h.airLeft = 0;
  h.lastGround = { ...to };
  emit(s, 'sweptBack', { from, to: { ...to } });
  loseHearts(s, 1, 'fall');
}

// Where a fall returns to: the spot itself, or the nearest open ground if that has gone or soon will.
function safeGround(s, at) {
  const { map } = s;
  const sound = (x, y) => tileAt(map, x, y) === 'ground' && !s.crumbling.includes(Math.floor(y) * map.w + Math.floor(x))
    && circleFree(map, x, y, s.hero.r, false);
  if (sound(at.x, at.y)) return { x: at.x, y: at.y };
  let best = { x: s.gates[0]?.x ?? at.x, y: s.gates[0]?.y ?? at.y };
  let bestD = Infinity;
  for (let i = 0; i < map.tiles.length; i++) {
    const x = (i % map.w) + 0.5;
    const y = Math.floor(i / map.w) + 0.5;
    const d = Math.hypot(x - at.x, y - at.y);
    if (d < bestD && sound(x, y)) {
      best = { x, y };
      bestD = d;
    }
  }
  return best;
}

export const speed = (s) => HERO.speed * (1 + 0.15 * level(s, 'tailwind') + FLOW[s.hero.flowTier].speed + (s.status === 'cleared' ? 0.2 : 0))
  * (s.progress.trial === 'frenzy' ? 1.2 : 1);

// Something outside pushes the hero: a gust, or a foe that drags.
export function pushHero(s, dx, dy) {
  const h = s.hero;
  if (!h.dashing) moveCircle(s.map, h, dx * DT, dy * DT, h.r, h.flying);
}

// ---------------------------------------------------------------- the hero's tick

export function updateHero(s, input) {
  const h = s.hero;
  let mx = input.mx || 0;
  let my = input.my || 0;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  h.moving = len > 0.15;
  if (h.moving) {
    h.facing.x = mx / Math.min(len, 1);
    h.facing.y = my / Math.min(len, 1);
    h.moveTime += DT;
    h.stillTime = 0;
  } else {
    mx = 0;
    my = 0;
    h.stillTime += DT;
    if (h.stillTime > 0.15) h.moveTime = 0;
  }
  h.momentum = level(s, 'momentum') ? Math.min(1, h.moveTime / 2) : 0;
  for (const timer of ['invuln', 'flash', 'thornCool', 'focus', 'encore', 'dashGrace']) h[timer] = Math.max(0, h[timer] - DT);
  updateFlow(s);

  if (h.dashCharges < h.dashMax) {
    h.dashRecharge += (DT / HERO.dashRecharge) * (hasSet(s, 'gale') ? 2 : 1);
    if (h.dashRecharge >= 1) {
      h.dashCharges++;
      h.dashRecharge = h.dashCharges < h.dashMax ? 0 : 1;
    }
  }
  if (input.surge && h.surge >= 100 && !s.surging && s.status === 'play' && s.clearWait <= 0) startSurge(s);
  if (input.dash && !h.dashing && h.dashCharges > 0) startDash(s, h.moving ? mx : h.facing.x, h.moving ? my : h.facing.y);

  const startX = h.x;
  const startY = h.y;
  if (h.dashing) {
    const step = Math.min(h.dashLeft, speed(s) * HERO.dashSpeed * DT);
    moveCircle(s.map, h, h.dashDir.x * step, h.dashDir.y * step, h.r, h.flying || h.dashOver);
    h.dashLeft -= step;
    h.dashTime -= DT;
    dashThrough(s);
    if (h.dashTime <= 0 || h.dashLeft <= 1e-6) {
      h.dashing = false;
      h.dashTime = 0;
      h.dashOver = false;
      h.dashGrace = 0.06;
      // Coming down among thorns leaves a moment to step out of them.
      h.thornCool = Math.max(h.thornCool, 0.35);
      if (!h.flying) pushOut(s.map, h, h.r, false);
    }
  } else if (h.moving) {
    const v = speed(s) * (h.flying ? 1.15 : 1) * DT;
    // Holding the stick against open sky for a moment takes off.
    const push = unit(mx, my);
    const wings = level(s, 'wings');
    if (!h.flying && wings && tileAt(s.map, h.x + push.x * (h.r + 0.15), h.y + push.y * (h.r + 0.15)) === 'void') {
      h.pushTime += DT;
      if (h.pushTime >= 0.12 && (wings === 3 || h.airLeft >= 0.6)) liftOff(s, wings === 3 ? 1 : h.airLeft, 'wings');
    } else {
      h.pushTime = 0;
    }
    moveCircle(s.map, h, mx * v, my * v, h.r, h.flying);
  }
  h.vx = (h.x - startX) / DT;
  h.vy = (h.y - startY) / DT;

  if (s.updraft && !h.flying) liftOff(s, 1, 'vent');
  for (const vent of s.vents) {
    vent.ready = Math.min(1, vent.ready + DT / 6);
    if (vent.ready >= 1 && !h.unlimited && dist(vent, h) < 0.6) {
      vent.ready = 0;
      liftOff(s, 3, 'vent');
    }
  }

  if (h.flying) {
    h.flightAge += DT;
    if (!h.unlimited) h.airLeft -= DT;
    if (!h.dashing && !s.updraft) {
      // Letting go of the stick over ground sets down; otherwise flight runs until the meter does.
      const down = h.stillTime > 0.3 && h.flightAge > 0.6 && circleFree(s.map, h.x, h.y, h.r, false);
      if ((!h.unlimited && h.airLeft <= 0) || down) endFlight(s);
    }
  } else {
    const full = flightTime(s);
    h.airLeft = Math.min(full, h.airLeft + (full * DT) / 0.8);
    const under = tileAt(s.map, h.x, h.y);
    if (under === 'ground' && !h.dashing && circleFree(s.map, h.x, h.y, h.r, false)) {
      h.lastGround.x = h.x;
      h.lastGround.y = h.y;
    }
    // The bush is round: cutting the corner of its tile is no harm.
    const pricked = under === 'thorn' && Math.hypot(h.x - Math.floor(h.x) - 0.5, h.y - Math.floor(h.y) - 0.5) < 0.45;
    if (pricked && h.thornCool <= 0 && hurtHero(s, 1, 'thorn')) h.thornCool = 0.8;
  }
  // Ground can crumble away in the middle of a dash.
  dropHero(s);
  h.height = clamp(h.height + (h.flying ? DT : -DT) / 0.18, 0, 1);
  setAir(s);
}

// The tile under the hero may have just gone.
export function dropHero(s) {
  const h = s.hero;
  if (!h.flying && !h.dashing && tileAt(s.map, h.x, h.y) === 'void') fall(s);
}

// ---------------------------------------------------------------- pickups

export function drop(s, kind, x, y, value, cache = false) {
  if (kind === 'mote' && !cache && s.pickups.length > MAX_MOTES) {
    const other = s.pickups.find((m) => m.kind === 'mote' && !m.cache);
    if (other) {
      other.value += value;
      return;
    }
  }
  s.pickups.push({ id: s.nextId++, kind, x, y, r: kind === 'chest' ? 0.45 : 0.22, value, pulled: false, cache, v: 3 });
}

// Returns the value of a chest the hero has just touched, or 0. A chest opens a menu, so one at a time.
export function updatePickups(s) {
  const h = s.hero;
  const magnet = (level(s, 'magnet') ? 6 : 2) + h.flowTier * 0.5;
  let kept = 0;
  let chest = 0;
  for (const p of s.pickups) {
    const d = dist(p, h);
    const wanted = p.kind === 'mote' || (p.kind === 'heart' && h.hp < h.maxHp);
    if (wanted && d < magnet) p.pulled = true;
    if (p.pulled && wanted) {
      p.v = Math.min(20, p.v + 34 * DT);
      const step = Math.min(d, p.v * DT);
      const a = unit(h.x - p.x, h.y - p.y);
      p.x += a.x * step;
      p.y += a.y * step;
    }
    const reach = p.kind === 'chest' ? h.r + p.r : 0.45;
    if (dist(p, h) < reach && (wanted || (p.kind === 'chest' && !chest))) {
      emit(s, 'pickup', { kind: p.kind, x: p.x, y: p.y, value: p.value });
      if (p.kind === 'mote') {
        addMotes(s, p.value);
        if (level(s, 'magnet')) gainSurge(s, 0.7);
      } else if (p.kind === 'heart') heal(s, p.value);
      else chest = p.value;
      continue;
    }
    s.pickups[kept++] = p;
  }
  s.pickups.length = kept;
  return chest;
}
