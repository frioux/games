// A stand-in player, the yardstick for pacing: heads for the best thing with a clear way to it,
// squirts no more than it has to, runs from hunters, lunges for its life or for a good meal, and
// takes mutations. The tests and pace.js share it. Beside it, a clumsier one that plays more like a
// person with a phone, for judging what is fair.
import { canLunge, createGame, isDanger, isEdible, isForbidden, isTarget, squirtsLeft, step, KINDS, SIGHT, TICK } from './engine.js';

const EVERY = 15; // ticks between decisions

function decide(s, canUseLunge) {
  const p = s.player;
  const thrifty = s.goal.type === 'thrift';
  const hunters = [];
  const solids = []; // each with the distance from its middle worth keeping
  const foods = [];
  for (const t of s.things) {
    if (t.kind === 'glob') continue;
    const dx = t.x - p.x;
    const dy = t.y - p.y;
    const d = Math.hypot(dx, dy);
    const near = d - t.r - p.r < 8 * p.r;
    if (KINDS[t.kind].type === 'hazard') {
      if (near) solids.push({ t, dx, dy, d, keep: t.r + 1.5 * p.r });
    } else if (isDanger(s, t)) {
      if (d - t.r < 8 * p.r) hunters.push({ t, dx, dy, d });
    } else if (isEdible(s, t)) {
      if (s.forbidden.includes(t.kind)) {
        if (near && isForbidden(s, t)) solids.push({ t, dx, dy, d, keep: 1.3 * p.r });
        continue;
      }
      const target = isTarget(s, t);
      if (!target && !t.gold && (t.r < 0.25 * p.r || (t.mood === 'flee' && d > 4 * p.r))) continue;
      const score = (d + 3 * p.r) / (t.r * t.r * (t.gold ? 3 : 1) + 0.02 * p.mass);
      foods.push({ t, dx, dy, d, target, score: target ? score / 100 : score });
    } else if (near) solids.push({ t, dx, dy, d, keep: t.r + 0.8 * p.r });
  }
  const chased = hunters.some((h) => h.d - h.t.r < (h.t.mood === 'hunt' ? 6 : 3.5) * p.r);
  const blocked = (x, y, length) => solids.some((o) => {
    const along = Math.max(0, Math.min(length, o.dx * x + o.dy * y));
    return Math.hypot(o.dx - x * along, o.dy - y * along) < o.keep;
  });
  foods.sort((a, b) => a.score - b.score);
  const best = foods.find((f) =>
    !blocked(f.dx / f.d, f.dy / f.d, f.d) &&
    !hunters.some((h) => Math.hypot(h.t.x - f.t.x, h.t.y - f.t.y) < h.t.r + 3 * p.r));
  let gx = best ? best.dx / best.d : 1;
  let gy = best ? best.dy / best.d : 0;
  // A meal in flight that is the point of the level is worth sprinting after.
  const pace = chased ? 5.5 : best?.target && best.t.mood === 'flee' ? 4.5 : thrifty ? (squirtsLeft(s) > 6 ? 1.6 : 1) : 2;
  const risky = hunters.some((h) => (h.dx * gx + h.dy * gy) / h.d > 0.5 && h.d - h.t.r < 5 * p.r);
  if (chased || !best || risky) {
    let top = -Infinity;
    const [wx, wy] = [gx, gy];
    for (let i = 0; i < 24; i++) {
      const x = Math.cos((i * Math.PI) / 12);
      const y = Math.sin((i * Math.PI) / 12);
      let value = (x * wx + y * wy) * (chased ? 0.3 : 2);
      for (const h of hunters) {
        const gap = (Math.hypot(h.dx - x * pace * p.r, h.dy - y * pace * p.r) - h.t.r) / p.r;
        value -= Math.max(0, 7 - gap) ** 2 / 4;
      }
      if (blocked(x, y, 5 * p.r)) value -= 4;
      if (value > top) [top, gx, gy] = [value, x, y];
    }
  }
  if (canUseLunge && canLunge(s)) {
    const cornered = hunters.some((h) => h.t.mood === 'hunt' && h.d - h.t.r < 1.6 * p.r);
    const pounce = !chased && best && best.d > 1.6 * p.r && best.d < 4.6 * p.r &&
      (best.t.mood === 'flee' || best.t.gold || best.t.name) && best.t.r > 0.45 * p.r && !blocked(gx, gy, 6 * p.r);
    if (cornered || pounce) return { aim: { x: gx, y: gy }, lunge: true };
    // With barbs, anything big is a meal to be had in slices.
    const quarry = s.mutations.barbs && [...hunters, ...solids].find((o) =>
      KINDS[o.t.kind].type !== 'hazard' && !s.forbidden.includes(o.t.kind) && o.d - o.t.r - p.r < 2 * p.r && (isTarget(s, o.t) || o.t.r < 2.5 * p.r));
    if (quarry) return { aim: { x: quarry.dx, y: quarry.dy }, lunge: true };
  }
  const x = gx * pace * p.r - p.vx;
  const y = gy * pace * p.r - p.vy;
  return { aim: Math.hypot(x, y) > 0.7 * p.r ? { x, y } : null };
}

const SIDEWAYS = 8.3; // player radii to the side edge of a phone held upright
const NOTICES = 0.3; // seconds before the casual player acts on what is in front of it
const PONDERS = [2, 6]; // and between which it gets round to taking a mutation

// Someone on a sofa: sees only the screen, holds the finger down a good deal, goes for whatever looks
// nice, runs straight away from trouble, and does all of it a moment late.
function muddle(s, luck, canUseLunge) {
  const p = s.player;
  const thrifty = s.goal.type === 'thrift';
  let fear = null;
  let best = null;
  let top = 0;
  const solids = [];
  const dangers = [];
  const foods = [];
  for (const t of s.things) {
    if (t.kind === 'glob') continue;
    const dx = t.x - p.x;
    const dy = t.y - p.y;
    if (Math.abs(dx) > SIDEWAYS * p.r + t.r || Math.abs(dy) > SIGHT * p.r + t.r) continue;
    const d = Math.hypot(dx, dy);
    const gap = d - t.r - p.r;
    if (isDanger(s, t)) {
      dangers.push(t);
      if (gap < (t.mood === 'hunt' ? 5 : 2) * p.r && (!fear || gap < fear.gap)) fear = { dx, dy, d, gap, t };
    } else if (!isEdible(s, t) || isForbidden(s, t)) {
      if (gap < 6 * p.r) solids.push({ dx, dy, d, keep: t.r + (isForbidden(s, t) ? 2.2 : 1) * p.r });
    } else if (!s.forbidden.includes(t.kind)) foods.push({ dx, dy, d, t });
  }
  for (const food of foods) {
    const { d, t } = food;
    const nice = (t.r / p.r + (t.gold ? 0.6 : 0) + (isTarget(s, t) ? 1 : 0)) * (0.6 + 0.8 * luck());
    const value = nice / (d / p.r + 2) * (t.mood === 'flee' ? 0.7 : 1);
    // Nobody reaches for a meal in a beetle's lap.
    if (value > top && !dangers.some((h) => Math.hypot(h.x - t.x, h.y - t.y) < h.r + 2.5 * p.r)) [top, best] = [value, food];
  }
  // Turns aside from what is squarely in the way, if it is seen in time.
  const round = (way, far, solid) => {
    for (const o of solid) {
      if (o.d > far) continue;
      const off = Math.atan2(o.dy, o.dx) - way;
      if (Math.cos(off) > 0 && Math.abs(Math.sin(off)) * o.d < o.keep) way -= Math.sign(Math.sin(off) || 1) * 0.8;
    }
    return way;
  };
  if (fear) {
    const away = round(Math.atan2(-fear.dy, -fear.dx) + (luck() - 0.5) * 0.7, 5 * p.r, solids);
    return { aim: { x: Math.cos(away), y: Math.sin(away) }, lunge: canUseLunge && fear.gap < 1.5 * p.r && fear.t.mood === 'hunt' && luck() < 0.6 };
  }
  const about = Math.atan2(p.aimY, p.aimX) + 0.6;
  const danger = dangers.map((t) => ({ dx: t.x - p.x, dy: t.y - p.y, d: Math.hypot(t.x - p.x, t.y - p.y) - t.r, keep: t.r + 1.5 * p.r }));
  const straight = best ? Math.atan2(best.dy, best.dx) + (luck() - 0.5) * 0.25 : about;
  const way = round(straight, best ? best.d : 6 * p.r, [...solids, ...danger]);
  const x = Math.cos(way);
  const y = Math.sin(way);
  const along = (p.vx * x + p.vy * y) / p.r;
  if (thrifty) return { aim: along < 0.5 && (!best || best.t.r > 0.3 * p.r) ? { x, y } : null, lunge: false };
  const pounce = canUseLunge && best && way === straight && best.d < 5 * p.r && best.d > 2 * p.r && best.t.r > 0.45 * p.r && luck() < 0.15;
  return { aim: along < 3 ? { x, y } : null, lunge: pounce };
}

/** The casual player, as a function like createPilot's. The same seed plays the same way. */
export function createCasual({ seed = 1, lunge = true } = {}) {
  let dice = seed >>> 0;
  const luck = () => {
    dice = (Math.imul(dice, 1664525) + 1013904223) >>> 0;
    return dice / 4294967296;
  };
  for (let i = 0; i < 5; i++) luck();
  let tick = 0;
  let input = { aim: null };
  let next = input;
  let pondering = null; // ticks until it takes one of the mutations on offer
  return (s) => {
    let pick = null;
    if (s.offer) {
      pondering ??= ticksPer(PONDERS[0] + luck() * (PONDERS[1] - PONDERS[0]));
      if (pondering-- <= 0) {
        pick = Math.floor(luck() * s.offer.length);
        pondering = null;
      }
    }
    if (tick++ % ticksPer(NOTICES)) return { aim: input.aim, pick };
    input = next;
    next = muddle(s, luck, lunge);
    return { ...input, pick };
  };
}

// Returns a function from a state to the input for its next tick. `favour` lists mutations to take
// whenever they are offered, `shun` ones to leave; otherwise it takes the first, which is as good as
// a random one.
export function createPilot({ lunge = true, favour = [], shun = [] } = {}) {
  let tick = 0;
  let input = { aim: null };
  return (s) => {
    if (tick++ % EVERY === 0) input = decide(s, lunge);
    else input = { aim: input.aim };
    if (!s.offer) return input;
    const liked = s.offer.findIndex((id) => favour.includes(id));
    const fine = s.offer.findIndex((id) => !shun.includes(id));
    return { ...input, pick: liked >= 0 ? liked : Math.max(0, fine) };
  };
}

// A whole level, played to its end. `watch` is called after every tick, and stops the run by
// returning false. options: those of createGame and createPilot, or `casual` for the other player.
export function play(level, seed, watch, options = {}) {
  const s = createGame(level, seed, options);
  const pilot = options.casual ? createCasual({ seed, ...options }) : createPilot(options);
  while (!s.result) {
    step(s, pilot(s));
    if (watch?.(s) === false) break;
  }
  return s;
}

export const ticksPer = (seconds) => Math.round(seconds / TICK);
