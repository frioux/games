// A stand-in player, the yardstick for pacing: heads for the best thing with a clear way to it,
// squirts no more than it has to, and runs from hunters. The tests and pace.js share it.
import { canEat, createGame, step, KINDS, TICK } from './engine.js';

const EVERY = 15; // ticks between decisions

function decide(s) {
  const p = s.player;
  const wanted = s.staple?.kind;
  const hunters = [];
  const solids = []; // each with the distance from its middle worth keeping
  const foods = [];
  for (const t of s.things) {
    if (t.kind === 'glob') continue;
    const dx = t.x - p.x;
    const dy = t.y - p.y;
    const d = Math.hypot(dx, dy);
    const { type, temper } = KINDS[t.kind];
    const near = d - t.r - p.r < 8 * p.r;
    if (type === 'hazard') {
      if (near) solids.push({ t, dx, dy, d, keep: t.r + 1.5 * p.r });
    } else if (temper === 'hunter' && canEat(t.r, p.r)) {
      if (d - t.r < 8 * p.r) hunters.push({ t, dx, dy, d });
    } else if (canEat(p.r, t.r)) {
      if (s.forbidden.includes(t.kind)) {
        if (near) solids.push({ t, dx, dy, d, keep: 1.3 * p.r });
        continue;
      }
      const target = t.kind === wanted;
      if (!target && (t.r < 0.25 * p.r || (t.mood === 'flee' && d > 4 * p.r))) continue;
      const score = (d + 3 * p.r) / (t.r * t.r + 0.02 * p.mass);
      foods.push({ t, dx, dy, d, score: target ? score / 100 : score });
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
  const pace = chased ? 5.5 : best && best.t.kind === wanted && best.t.mood === 'flee' ? 4.5 : 2;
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
  const x = gx * pace * p.r - p.vx;
  const y = gy * pace * p.r - p.vy;
  return Math.hypot(x, y) > 0.7 * p.r ? { x, y } : null;
}

// Returns a function from a state to the input for its next tick.
export function createPilot() {
  let tick = 0;
  let aim = null;
  return (s) => {
    if (tick++ % EVERY === 0) aim = decide(s);
    return { aim };
  };
}

// A whole level, played to its end. `watch` is called after every tick.
export function play(level, seed, watch) {
  const s = createGame(level, seed);
  const pilot = createPilot();
  while (!s.result) {
    step(s, pilot(s));
    watch?.(s);
  }
  return s;
}

export const ticksPer = (seconds) => Math.round(seconds / TICK);
