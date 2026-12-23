// Windfall: a headless player, for tests and balance. It sees the state a person would see, reacts late, and
// steers by trying sixteen directions and keeping the one that looks best.
//
//   play(state, { skill, seconds }) -> { status, time, stuck }   plays a run (or what is left of one) out.
//   skill 1 dodges, dashes and uses its Surge well. skill 0.5 is a sensible first-timer: slow to react, only
//   half minding what is coming, and rarely quick enough with the dash. skill 0 walks up to things and hopes.

import { choose, step, TICK } from './engine.js';
import { CHARMS, WEAPONS } from './content.js';
import { circleFree, clearPath, dist, inLine, solid, tileAt } from './terrain.js';

const REACH = { sling: 5, gullwing: 4.2, storm: 3.4, blades: 1.5, gourd: 4.8, lance: 4, sickle: 1.7, nettle: 1.8, lens: 4.8, comet: 2 };
const TAU = Math.PI * 2;

export function play(s, { skill = 1, seconds = 2400, onEvent, prefer } = {}) {
  const mind = { move: { mx: 0, my: 0 }, wait: 0, field: null, goalAt: -1, fieldAge: 0, gate: null, map: null, since: 0, asked: [], swing: 1, seed: 7 };
  const limit = s.tick + seconds / TICK;
  while (s.tick < limit && s.status !== 'dead' && s.status !== 'won') {
    if (s.offer?.stall !== undefined) mind.asked.push(s.stalls[s.offer.stall]);
    const events = s.offer ? choose(s, pick(s, prefer)) : step(s, think(s, mind, skill));
    if (onEvent) for (const e of events) onEvent(e, s);
    if (mind.map !== s.map) Object.assign(mind, { map: s.map, since: s.tick, gate: null, field: null, asked: [] });
    // Four minutes on one island is lost, not slow.
    if (s.tick - mind.since > 240 / TICK) return { status: 'stuck', time: s.stats.time };
  }
  return { status: s.status, time: s.stats.time };
}

// ---------------------------------------------------------------- menus

function pick(s, prefer) {
  const { offer } = s;
  const hand = [s.hero.weapon, s.hero.offhand].filter(Boolean);
  const wanted = hand.map((w) => WEAPONS[w.id].evolve.charm);
  if (offer.type === 'bargain') return s.hero.hp >= 4 ? 0 : -1;
  if (offer.type === 'arms' && offer.canSkip) return -1;
  let best = -1;
  let top = offer.type === 'shop' ? 0 : -Infinity;
  offer.choices.forEach((c, i) => {
    if (!c.affordable) return;
    let v = 1;
    if (c.kind === 'charm') v = { common: 1, rare: 1.6, legendary: 3 }[c.rarity] + (wanted.includes(c.id) ? 4 : 0) + (CHARMS[c.id].family === 'fang' ? 0.6 : 0) + (c.id === 'stoutheart' ? 0.8 : 0);
    else if (c.kind === 'heart') v = s.hero.maxHp - s.hero.hp >= 2 ? 6 : -1;
    else if (c.kind === 'restock') v = -1;
    else if (c.kind === 'upgrade') v = c.hand ? 2 : 3;
    if (prefer?.includes(c.id)) v += 50;
    if (v > top) [best, top] = [i, v];
  });
  return best;
}

// ---------------------------------------------------------------- moving

function think(s, m, skill) {
  const h = s.hero;
  const awake = s.enemies.filter((e) => !e.asleep);
  const threat = danger(s, h.x, h.y, 0, h);
  const input = { ...m.move, dash: false, surge: false };
  if (h.surge >= 100 && s.status === 'play') {
    const near = awake.filter((e) => dist(e, h) < 6);
    input.surge = near.length >= (skill ? 4 : 2) || near.some((e) => e.boss || e.elite) || (h.hp <= 2 && near.length > 1);
  }
  // A person needs a moment to see and to act.
  if (--m.wait > 0) return input;
  m.wait = skill === 1 ? 7 : 16;
  const { keep, goal: end } = aim(s, m, awake);
  const goal = reachable(s, m, end);
  const range = goal.buried || goal !== end ? 0 : keep ?? 0;
  if (s.status === 'cleared' && goal.isle && dist(goal, h) < 0.62) {
    m.move = { mx: 0, my: 0 };
    return { ...input, ...m.move };
  }
  // Wedged on a corner: five seconds without going anywhere earns half a second of walking somewhere else.
  if (!m.anchor || dist(m.anchor, h) > 2.5) m.anchor = { x: h.x, y: h.y, tick: s.tick };
  if (s.tick - m.anchor.tick > 300 && (h.weapon?.id !== 'lens' || !awake.length)) {
    m.anchor = null;
    m.seed = (m.seed * 48271) % 2147483647;
    const a = m.seed % TAU;
    m.move = { mx: Math.cos(a), my: Math.sin(a) };
    m.wait = 30;
    return { ...input, ...m.move };
  }
  const field = fieldTo(s, m, goal);
  let best = { mx: 0, my: 0 };
  let top = -Infinity;
  for (let i = -1; i < 16; i++) {
    const mx = i < 0 ? 0 : Math.cos((i / 16) * TAU);
    const my = i < 0 ? 0 : Math.sin((i / 16) * TAU);
    const near = { x: h.x + mx * 0.6, y: h.y + my * 0.6 };
    const far = { x: h.x + mx * 1.4, y: h.y + my * 1.4 };
    if (i >= 0 && !circleFree(s.map, near.x, near.y, h.r, h.flying || (m.stranded && h.unlimited))) continue;
    let v = 0;
    if (skill) v -= (danger(s, near.x, near.y, 0.15, h) * 9 + danger(s, far.x, far.y, 0.35, h) * 5) * skill;
    const at = tileAt(s.map, far.x, far.y);
    if (!h.flying && [0.3, 0.6, 0.9, 1.4].some((d) => tileAt(s.map, h.x + mx * d, h.y + my * d) === 'thorn')) v -= 600;
    if (at === 'void' && !s.updraft) v -= h.flying ? 6 : 1;
    if (s.crumbling.includes(Math.floor(far.y) * s.map.w + Math.floor(far.x))) v -= 4;
    if (range && dist(h, goal) < 9 && clearPath(s.map, h.x, h.y, goal.x, goal.y, !h.flying)) {
      const d = dist(far, goal);
      v -= Math.abs(d - range) * (d < range ? 1.6 : 1);
      // Keep circling: standing still is for beams.
      const turn = (mx * (goal.y - h.y) - my * (goal.x - h.x)) / (dist(goal, h) || 1);
      // A lance only flies the way you walk, so walk at them.
      const facing = (mx * (goal.x - h.x) + my * (goal.y - h.y)) / (dist(goal, h) || 1);
      v += h.weapon?.id === 'lens' ? (i < 0 ? 1.2 : 0) : h.weapon?.id === 'lance' && facing > 0.8 ? 1.5 : m.swing * turn * 0.5 - (i < 0 ? 0.8 : 0);
    } else {
      const walk = field[Math.floor(far.y) * s.map.w + Math.floor(far.x)];
      const walkNear = field[Math.floor(near.y) * s.map.w + Math.floor(near.x)];
      v -= Math.min(walk < 0 ? 400 : walk, walkNear < 0 ? 400 : walkNear) * 1.3 + dist(near, goal) * 0.25;
    }
    if (v > top) [best, top] = [{ mx, my }, v];
  }
  m.seed = (m.seed * 48271) % 2147483647;
  if (m.seed % 23 === 0) m.swing = -m.swing;
  m.move = best;
  Object.assign(input, best);
  if (skill && h.dashCharges > 0 && !h.dashing && h.invuln <= 0 && (threat > 0.8 || danger(s, h.x + best.mx, h.y + best.my, 0.1, h) > 1.4)) input.dash = skill === 1 ? m.seed % 4 !== 0 : m.seed % 4 === 0;
  // Do not dawdle on the way to the next fight.
  if (!awake.length && h.dashCharges === h.dashMax && dist(goal, h) > 5) input.dash = true;
  return input;
}

// Stranded on an islet, the way off is by its vent, or by wing.
function reachable(s, m, goal) {
  const h = s.hero;
  m.stranded = false;
  if (h.flying || goal.flying || fieldTo(s, m, h)[Math.floor(goal.y) * s.map.w + Math.floor(goal.x)] >= 0) return goal;
  m.stranded = true;
  if (h.unlimited) return goal;
  return s.vents.filter((v) => dist(v, h) < 5).sort((a, b) => dist(a, h) - dist(b, h))[0] ?? goal;
}

// Where to be, and how close to it.
function aim(s, m, awake) {
  const h = s.hero;
  if (s.map.type === 'crumble') return { goal: m.gate ??= s.gates[0] };
  if (s.status === 'cleared') {
    const here = (p) => fieldTo(s, m, h)[Math.floor(p.y) * s.map.w + Math.floor(p.x)] >= 0;
    const hurt = h.hp <= 2;
    const loot = s.pickups.filter((p) => (p.kind === 'chest' ? !(s.trap && (s.trap.opened > 1 || hurt)) : p.kind === 'heart' && h.hp < h.maxHp) && here(p));
    const stall = s.stalls.filter((t) => !t.sold && !m.asked.includes(t) && t.item !== 'restock' && h.motes >= t.price && !(t.item === 'heart' && h.maxHp - h.hp < 2));
    const next = loot[0] ?? stall[0];
    if (next) return { goal: next };
    m.gate ??= s.gates.slice().sort((a, b) => worth(s, b) - worth(s, a))[0];
    return { goal: m.gate };
  }
  const heart = s.pickups.find((p) => p.kind === 'heart' && h.hp < h.maxHp && dist(p, h) < 6);
  if (heart && awake.length < 4) return { goal: heart };
  const foes = awake.length ? awake : s.enemies;
  let goal = null;
  for (const e of foes) if (!e.buried && (!goal || dist(e, h) + (e.kind === 'drum' ? -3 : 0) < dist(goal, h))) goal = e;
  const keep = REACH[h.weapon.id] + (goal?.boss ? 0.9 : goal?.elite ? 0.4 : 0);
  return { goal: goal ?? s.spawns[0] ?? foes[0] ?? { x: s.map.w / 2, y: s.map.h / 2 }, keep };
}

function worth(s, g) {
  const weak = s.hero.hp <= s.hero.maxHp / 2;
  return ({ arms: s.hero.offhand ? 0 : 4, hone: 3, pick: 3, charm: 2, feast: weak ? 5 : 0.5 }[g.reward] ?? 2) - g.danger * (weak ? 1.5 : 0.3) + (g.isle === 'peddler' && s.hero.motes > 60 ? 2 : 0);
}

// How bad it would be to stand at a point `soon` seconds from now: 0 is safe, 1 is about to be hit.
function danger(s, x, y, soon, h) {
  const at = { x, y };
  let sum = 0;
  for (const t of s.telegraphs) {
    const left = (1 - t.progress) * t.dur;
    if (t.shape === 'ring') continue;
    const inside = t.shape === 'circle' ? Math.hypot(t.x - x, t.y - y) < t.r + 0.35 : inLine(t, x, y, 0.4);
    if (inside) sum += left < 0.22 + soon ? 1.2 : 0.6;
  }
  for (const b of s.shots) {
    if (!b.hostile) continue;
    const px = b.x + b.vx * (soon + 0.12);
    const py = b.y + b.vy * (soon + 0.12);
    const d = Math.hypot(px - x, py - y);
    if (d < 0.75) sum += 1;
    else if (d < 1.2) sum += 0.25;
  }
  for (const r of s.rays) if (inLine({ x: r.x, y: r.y, x2: r.x + Math.cos(r.a) * r.len, y2: r.y + Math.sin(r.a) * r.len, width: r.width }, x, y, 0.6)) sum += 1;
  for (const e of s.enemies) {
    if (e.asleep || e.dead) continue;
    if ((e.mode === 'charge' || e.mode === 'swoop') && inLine({ x: e.x, y: e.y, x2: e.x + e.dirX * 3, y2: e.y + e.dirY * 3, width: e.r * 2 }, x, y, 0.35)) sum += 1;
    const near = dist(e, at) - e.r;
    if (near < 0.7 && (REACH[h.weapon.id] > 2.5 || e.kind === 'puff')) sum += 0.3;
  }
  return sum;
}

// Walking distance to a goal from everywhere, redone when the goal changes tile or the ground may have.
function fieldTo(s, m, goal) {
  const { w, h } = s.map;
  const from = Math.floor(goal.y) * w + Math.floor(goal.x);
  if (m.field && m.goalAt === from && s.tick - m.fieldAge < 60 && m.field.length === w * h) return m.field;
  const field = new Int16Array(w * h).fill(-1);
  field[from] = 0;
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const x = i % w;
    const y = (i - x) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = (y + dy) * w + x + dx;
      if (solid(s.map, x + dx, y + dy, s.hero.flying) || field[j] >= 0 || (!s.hero.flying && s.map.tiles[j] === 'thorn')) continue;
      field[j] = field[i] + 1;
      queue.push(j);
    }
  }
  Object.assign(m, { field, goalAt: from, fieldAge: s.tick });
  return field;
}
