// Windfall's creatures and bosses, all drawn from brush.js primitives.

import { arc, brows, curve, ell, eyes, INK, paint, poly, star, stroke } from './brush.js';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- creatures
// Each is drawn around (0,0) with radius 1. o = {t, fx, fy, mode, phase, line}

function mite(c, o) {
  const { t, fx, fy, line } = o;
  const scurry = o.mode === 'windup' ? 0 : t * 22;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = -0.35 + i * 0.45;
      const k = Math.sin(scurry + i * 2.1 + side) * 0.2;
      stroke(c, [side * 0.6, y, side * 1.15, y - 0.15 + k, side * 1.3, y + 0.25 + k], INK, line * 1.5);
    }
  }
  stroke(c, [-0.25, -0.7, -0.55, -1.3 + Math.sin(t * 9) * 0.1], INK, line);
  stroke(c, [0.25, -0.7, 0.55, -1.3 - Math.sin(t * 9) * 0.1], INK, line);
  ell(c, -0.55, -1.3, 0.14, 0.14, '#ffd23f', line * 0.7);
  ell(c, 0.55, -1.3, 0.14, 0.14, '#ffd23f', line * 0.7);
  ell(c, 0, 0, 0.95, 0.85, '#ff5f7e', line);
  ell(c, -0.3, -0.42, 0.32, 0.18, '#ffa3b5');
  eyes(c, fx * 0.25, fy * 0.2 - 0.05, 0.3, 0.25, fx, fy, line * 0.6);
  if (o.mode === 'windup') {
    poly(c, [-0.35, 0.35, -0.18, 0.62, 0, 0.38, 0.18, 0.62, 0.35, 0.35], '#ffffff', line * 0.7);
  }
}

function spitter(c, o) {
  const { t, fx, fy, line } = o;
  const charge = o.mode === 'windup' ? 1 : 0;
  // A ring of petals around a violet seed pod.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + Math.sin(t * 2) * 0.08;
    ell(c, Math.cos(a) * 0.9, Math.sin(a) * 0.7 + 0.2, 0.5, 0.25, i % 2 ? '#ff9be0' : '#ffc4ee', line, INK, a);
  }
  ell(c, 0, 0, 0.82 + charge * 0.1, 0.85 + charge * 0.1, '#8b4fe0', line);
  ell(c, -0.28, -0.45, 0.28, 0.17, '#bf96ff');
  eyes(c, -fx * 0.05, -0.28, 0.27, 0.2, fx, fy, line * 0.6);
  // The snout points where it will spit.
  const sx = fx * 0.55;
  const sy = fy * 0.45 + 0.25;
  ell(c, sx, sy, 0.36 + charge * 0.12, 0.36 + charge * 0.12, '#5b2aa8', line);
  ell(c, sx + fx * 0.06, sy + fy * 0.06, 0.18 + charge * 0.1, 0.18 + charge * 0.1, charge ? '#ffe45c' : '#2e1b47');
}

function ram(c, o) {
  const { t, line } = o;
  const run = o.mode === 'charge' ? t * 30 : o.mode === 'windup' ? t * 16 : t * 9;
  c.rotate(Math.atan2(o.fy, o.fx));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) ell(c, -0.45 + i * 0.85 + Math.sin(run + i * 3 + side) * 0.13, side * 0.72, 0.24, 0.17, '#5a2a1e', line);
  }
  ell(c, -0.8, 0, 0.28, 0.2, '#ffd7a8', line);
  curve(c, [-0.85, 0, -0.8, -0.95, 0.15, -0.82, 0.85, -0.7, 0.85, 0, 0.85, 0.7, 0.15, 0.82, -0.8, 0.95, -0.85, 0], '#c4562f', line);
  curve(c, [-0.6, -0.1, -0.4, -0.65, 0.15, -0.55, 0.05, -0.2, -0.6, -0.1], '#e07a48');
  ell(c, 0.72, 0, 0.45, 0.5, '#8d3522', line);
  ell(c, 1.08, -0.17, 0.09, 0.09, INK);
  ell(c, 1.08, 0.17, 0.09, 0.09, INK);
  const red = o.mode === 'windup' || o.mode === 'charge';
  ell(c, 0.82, -0.28, 0.13, 0.11, red ? '#fff35c' : '#ffffff', line * 0.6);
  ell(c, 0.82, 0.28, 0.13, 0.11, red ? '#fff35c' : '#ffffff', line * 0.6);
  // Curled horns.
  for (const s of [-1, 1]) {
    curve(c, [0.55, s * 0.35, 0.25, s * 1.3, 0.95, s * 1.12, 1.45, s * 0.9, 1.25, s * 0.45, 1.15, s * 0.82, 0.82, s * 0.82, 0.55, s * 0.8, 0.82, s * 0.38], '#ffeac2', line);
    stroke(c, [0.66, s * 0.82, 0.8, s * 1.02], '#c99b62', line);
    stroke(c, [0.98, s * 0.86, 1.14, s * 1], '#c99b62', line);
  }
}

function lobber(c, o) {
  const { t, fx, fy, line } = o;
  const puff = 1 + Math.sin(t * 4) * 0.04;
  for (const s of [-1, 1]) {
    ell(c, s * 0.82, 0.55, 0.42, 0.28, '#1f7fc4', line);
    ell(c, s * 0.98, 0.72, 0.25, 0.13, '#ffb347', line * 0.8);
  }
  ell(c, 0, 0.1, 0.95 * puff, 0.8 / puff, '#2ea3e8', line);
  ell(c, 0, 0.42, 0.6, 0.35, '#bfeaff');
  for (const s of [-1, 1]) {
    ell(c, s * 0.45, -0.52, 0.32, 0.32, '#2ea3e8', line);
    ell(c, s * 0.45 + fx * 0.08, -0.55 + fy * 0.08, 0.19, 0.21, '#ffffff');
    ell(c, s * 0.45 + fx * 0.15, -0.55 + fy * 0.15, 0.1, 0.12, INK);
  }
  stroke(c, [-0.45, 0.14, 0, 0.3, 0.45, 0.14], INK, line);
  // The bomb it carries on its head.
  const b = o.mode === 'recover' ? 0.18 : 0.34;
  ell(c, 0, -0.95, b, b, '#3d2b52', line);
  ell(c, -b * 0.35, -0.95 - b * 0.35, b * 0.25, b * 0.2, '#8d76a8');
  stroke(c, [b * 0.4, -0.95 - b * 0.8, b * 0.9, -1.0 - b * 1.3], '#8a5a2b', line);
  star(c, b * 0.9, -1.0 - b * 1.3, 0.2, 0.08, 5, t * 12, '#ffd23f');
}

function shellback(c, o) {
  const { t, line } = o;
  c.rotate(Math.atan2(o.fy, o.fx));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = -0.5 + i * 0.45 + Math.sin(t * 8 + i * 2 + s) * 0.1;
      ell(c, x, s * 0.82, 0.19, 0.25, '#2f3a55', line, INK, s * (1 - i) * 0.5);
    }
  }
  // Soft pink rear: the weak spot.
  ell(c, -0.62, 0, 0.45, 0.55, '#ff8fa8', line);
  ell(c, -0.78, -0.18, 0.13, 0.1, '#ffd0da');
  ell(c, -0.05, 0, 0.72, 0.82, '#2f8f8a', line);
  stroke(c, [-0.72, 0, 0.45, 0], '#1d5c66', line * 1.6);
  for (const x of [-0.4, 0]) stroke(c, [x, -0.72, x + 0.14, 0, x, 0.72], '#1d5c66', line * 1.3);
  arc(c, -0.1, 0, 0.52, 3.6, 4.5, '#7fd8c8', line * 2);
  ell(c, 0.6, 0, 0.3, 0.36, '#3b4661', line);
  ell(c, 0.72, -0.15, 0.09, 0.09, '#ffe45c');
  ell(c, 0.72, 0.15, 0.09, 0.09, '#ffe45c');
  // Thick front plate, the armour.
  c.beginPath();
  c.arc(0, 0, 1.18, -1.15, 1.15);
  c.arc(0.05, 0, 0.72, 0.95, -0.95, true);
  c.closePath();
  paint(c, '#e8eef8', line);
  arc(c, 0, 0, 1.0, -0.9, -0.2, '#ffffff', line * 1.5);
  for (const a of [-0.6, 0, 0.6]) ell(c, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.09, 0.09, '#8492ad', line * 0.5);
}

function splitter(c, o, small) {
  const { t, fx, fy, line } = o;
  const w = Math.sin(t * (small ? 11 : 6)) * 0.08;
  ell(c, 0, 0.55, 1.05 + w, 0.4, '#f0a800', line);
  curve(c, [-1 - w, 0.45, -1 - w, -0.95 + w, 0, -0.95 + w, 1 + w, -0.95 + w, 1 + w, 0.45, 0, 1.05, -1 - w, 0.45], '#ffcb1f', line);
  ell(c, -0.42, -0.5, 0.26, 0.15, '#fff3ad', 0, INK, -0.6);
  if (small) {
    eyes(c, fx * 0.2, fy * 0.15 - 0.05, 0.3, 0.26, fx, fy, line * 0.6);
    return;
  }
  // Two faces waiting to part.
  stroke(c, [0, -0.9, -0.14, -0.45, 0.12, 0, -0.1, 0.45, 0, 0.8], '#b86b00', line * 1.6);
  for (const s of [-1, 1]) {
    ell(c, s * 0.46 + fx * 0.1, fy * 0.1 - 0.12, 0.22, 0.25, '#ffffff', line * 0.6);
    ell(c, s * 0.46 + fx * 0.2, fy * 0.2 - 0.12, 0.12, 0.14, INK);
    arc(c, s * 0.46, 0.3, 0.14, 0.3, 2.8, INK, line);
  }
}

function gull(c, o) {
  const { t, line } = o;
  const swoop = o.mode === 'swoop';
  const flap = swoop ? -0.35 : Math.sin(t * 9) * 0.45;
  c.rotate(Math.atan2(o.fy, o.fx));
  poly(c, [-0.6, 0, -1.35, -0.42, -1.1, 0, -1.35, 0.42], '#dfe8f5', line);
  for (const s of [-1, 1]) {
    const tipX = -0.55 - (swoop ? 0.6 : 0) + flap * 0.4;
    const span = s * (1.75 - Math.abs(flap) * 0.5);
    curve(c, [0.35, s * 0.3, 0.45, span * 0.75, tipX, span, -0.3, span * 0.55, -0.45, s * 0.25], '#ffffff', line);
    poly(c, [tipX, span, tipX + 0.55, span * 0.85, tipX + 0.15, span * 0.68], '#4a5578', line * 0.6);
  }
  ell(c, 0, 0, 0.82, 0.45, '#ffffff', line);
  ell(c, 0.62, 0, 0.36, 0.34, '#ffffff', line);
  poly(c, [0.88, -0.17, 1.42, 0, 0.88, 0.17], '#ff9d1f', line * 0.8);
  ell(c, 0.7, -0.16, 0.08, 0.08, INK);
  ell(c, 0.7, 0.16, 0.08, 0.08, INK);
  stroke(c, [0.55, -0.3, 0.86, -0.17], INK, line);
  stroke(c, [0.55, 0.3, 0.86, 0.17], INK, line);
}

function wisp(c, o) {
  const { t, fx, fy, line } = o;
  const sway = Math.sin(t * 5) * 0.2;
  const casting = o.mode === 'windup';
  curve(c, [-0.85, -0.05, -0.85, -1.05, sway * 0.6, -1.45, 0.2, -0.95, 0.85, -0.5, 1.15, 0.6, 0.45, 0.7, 0.55 + sway, 1.35, 0.1 + sway, 1.5, 0.15, 1.05, -0.15, 0.9, -0.85, 0.8, -0.85, -0.05], '#7a5cff', line);
  ell(c, 0, 0.05, 0.7, 0.68, '#59e3ff');
  ell(c, 0, 0.12, 0.45, 0.42, casting ? '#ffffff' : '#d4fbff');
  eyes(c, fx * 0.18, fy * 0.15, 0.26, 0.17, fx, fy, 0, INK, '#ffffff');
  for (let i = 0; i < 3; i++) {
    const a = t * (casting ? 8 : 2.5) + (i * TAU) / 3;
    ell(c, Math.cos(a) * 1.25, Math.sin(a) * 0.55 + 0.1, 0.14, 0.14, '#c6b5ff', line * 0.6);
  }
}

function roc(c, o) {
  const { t, line } = o;
  const angry = o.phase === 2;
  const swoop = o.mode === 'swoop';
  const flap = swoop ? -0.5 : Math.sin(t * (angry ? 6.5 : 4)) * (o.mode === 'windup' ? 0.15 : 0.4);
  c.rotate(Math.atan2(o.fy, o.fx));
  const back = angry ? '#b5251f' : '#b8561c';
  const front = angry ? '#ff5a2e' : '#f08a24';
  const tip = angry ? '#ffd23f' : '#ffe0a0';
  // Tail fan.
  for (let i = -2; i <= 2; i++) ell(c, -1.2 - (2 - Math.abs(i)) * 0.08, i * 0.22, 0.55, 0.16, i % 2 ? front : back, line, INK, -i * 0.18);
  for (const s of [-1, 1]) {
    const span = s * (2.35 - Math.abs(flap) * 0.7);
    const lag = (swoop ? -0.9 : 0) + flap * 0.6;
    // Splayed primaries at the wing tip.
    for (let i = 0; i < 5; i++) {
      const x = -0.3 - i * 0.26 + lag;
      const y = span * (1 - i * 0.1);
      ell(c, x, y * 0.96, 0.52, 0.14, i % 2 ? back : tip, line * 0.8, INK, s * (1.95 - i * 0.14));
    }
    curve(c, [0.6, s * 0.4, 0.95, span * 0.7, -0.1 + lag, span * 0.92, -0.7 + lag, span * 0.62, -0.75, s * 0.45], back, line);
    curve(c, [0.55, s * 0.4, 0.75, span * 0.55, 0.05 + lag * 0.6, span * 0.68, -0.35 + lag * 0.4, span * 0.45, -0.35, s * 0.4], front, line * 0.7);
  }
  ell(c, -0.1, 0, 1.05, 0.62, front, line);
  ell(c, 0.15, 0, 0.62, 0.42, '#ffd9a0');
  for (let i = 0; i < 3; i++) stroke(c, [-0.1 + i * 0.22, -0.18, -0.22 + i * 0.22, 0, -0.1 + i * 0.22, 0.18], '#c9741f', line);
  // Crest, head and hooked beak.
  for (let i = -1; i <= 1; i++) poly(c, [0.85, i * 0.2 - 0.12, 0.1 - (i ? 0 : 0.25), i * 0.55, 0.85, i * 0.2 + 0.12], angry ? '#ffd23f' : '#d63d2e', line * 0.8);
  ell(c, 1.02, 0, 0.45, 0.42, '#fff2d6', line);
  curve(c, [1.3, -0.26, 1.85, -0.22, 2.05, 0.05, 1.8, 0, 1.3, 0.26], '#ffc21f', line);
  for (const s of [-1, 1]) {
    ell(c, 1.15, s * 0.2, 0.13, 0.12, angry ? '#ff2a1f' : '#ffe45c', line * 0.7);
    ell(c, 1.18, s * 0.2, 0.055, 0.07, INK);
    stroke(c, [0.92, s * 0.36, 1.34, s * 0.19], INK, line * 1.6);
  }
}

function thunderhead(c, o) {
  const { t, fx, fy, line } = o;
  const angry = o.phase === 2;
  const casting = o.mode === 'windup';
  const dark = angry ? '#4a2a78' : '#56648c';
  const mid = angry ? '#6b3fa6' : '#7787b0';
  const light = angry ? '#9867d6' : '#a9b8da';
  // Forked sparks dangling beneath.
  for (let i = 0; i < (angry ? 5 : 3); i++) {
    if (Math.sin(t * 13 + i * 2.3) < (casting ? -0.6 : 0.1)) continue;
    const x = -0.9 + i * (angry ? 0.45 : 0.9);
    poly(c, [x, 0.55, x + 0.28, 0.55, x + 0.12, 0.95, x + 0.34, 0.95, x - 0.12, 1.55, x + 0.02, 1.1, x - 0.18, 1.1], '#ffe93d', line * 0.7);
  }
  const bob = Math.sin(t * 3) * 0.05;
  const puffs = [-1.05, 0.15, 0.55, -0.65, -0.4, 0.68, 0, -0.62, 0.8, 0.68, -0.4, 0.66, 1.1, 0.18, 0.55];
  for (let i = 0; i < puffs.length; i += 3) ell(c, puffs[i], puffs[i + 1] + (i % 2 ? bob : -bob), puffs[i + 2], puffs[i + 2], dark, line * 2.4);
  for (let i = 0; i < puffs.length; i += 3) ell(c, puffs[i], puffs[i + 1] + (i % 2 ? bob : -bob), puffs[i + 2], puffs[i + 2], dark);
  ell(c, 0, 0.3, 1.25, 0.55, dark);
  for (let i = 3; i < puffs.length - 3; i += 3) ell(c, puffs[i], puffs[i + 1] - 0.1, puffs[i + 2] * 0.72, puffs[i + 2] * 0.65, mid);
  ell(c, -0.2, -0.82, 0.34, 0.18, light);
  ell(c, -0.62, -0.5, 0.2, 0.12, light);
  for (const s of [-1, 1]) {
    ell(c, s * 0.42 + fx * 0.12, -0.02 + fy * 0.1, 0.27, 0.2, '#fff8b0', line);
    ell(c, s * 0.42 + fx * 0.2, fy * 0.16, 0.1, 0.11, angry ? '#ff2a5a' : INK);
    poly(c, [s * 0.78, -0.48, s * 0.1, -0.2, s * 0.12, -0.08, s * 0.8, -0.3], INK);
  }
  if (casting) ell(c, 0, 0.45, 0.28, 0.24, INK);
  else poly(c, [-0.42, 0.45, -0.2, 0.34, 0, 0.46, 0.2, 0.34, 0.42, 0.45, 0.2, 0.52, 0, 0.62, -0.2, 0.52], INK);
}

function crown(c, o) {
  const { t, fx, fy, line } = o;
  const angry = o.phase === 2;
  const gold = angry ? '#ff3d6e' : '#ffc93d';
  const pale = angry ? '#ffb0c4' : '#fff0a8';
  // Corona.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + t * (angry ? 0.9 : 0.35);
    const len = 1.45 + Math.sin(t * 5 + i * 1.7) * 0.14 + (i % 2) * 0.22;
    poly(c, [Math.cos(a - 0.17) * 1.05, Math.sin(a - 0.17) * 1.05, Math.cos(a) * len, Math.sin(a) * len, Math.cos(a + 0.17) * 1.05, Math.sin(a + 0.17) * 1.05], i % 2 ? gold : pale, line * 0.6);
  }
  ell(c, 0, 0, 1.17, 1.17, gold, line);
  ell(c, 0.05, 0.04, 1.02, 1.02, '#1c0f33');
  arc(c, 0.05, 0.04, 0.82, 2.2, 3.9, '#4a2f78', line * 2.5);
  // The crown itself.
  poly(c, [-0.85, -0.82, -1.0, -1.85, -0.48, -1.32, 0, -2.1, 0.48, -1.32, 1.0, -1.85, 0.85, -0.82, 0, -1.08], gold, line);
  ell(c, 0, -1.34, 0.14, 0.17, angry ? '#59e3ff' : '#ff3d6e', line * 0.7);
  ell(c, -0.62, -1.2, 0.08, 0.1, '#59e3ff', line * 0.5);
  ell(c, 0.62, -1.2, 0.08, 0.1, '#59e3ff', line * 0.5);
  // One great eye; in the second phase two lesser ones open.
  curve(c, [-0.68, 0.04, 0, -0.55, 0.68, 0.04, 0, 0.58, -0.68, 0.04], pale, line);
  ell(c, fx * 0.2, 0.04 + fy * 0.14, 0.25, 0.27, angry ? '#ff1f4f' : '#ff9d1f');
  ell(c, fx * 0.26, 0.04 + fy * 0.18, 0.08, 0.22, INK);
  ell(c, fx * 0.2 - 0.09, -0.06 + fy * 0.14, 0.06, 0.06, '#ffffff');
  if (angry) {
    for (const s of [-1, 1]) {
      curve(c, [s * 0.28, 0.6, s * 0.52, 0.38, s * 0.78, 0.55, s * 0.52, 0.8, s * 0.28, 0.6], pale, line * 0.7);
      ell(c, s * 0.52 + fx * 0.06, 0.59 + fy * 0.04, 0.07, 0.1, '#ff1f4f');
    }
    for (let i = 0; i < 4; i++) {
      const a = -t * 1.6 + (i * TAU) / 4;
      star(c, Math.cos(a) * 1.95, Math.sin(a) * 1.5, 0.3, 0.1, 4, a, '#ff3d6e', line * 0.7);
    }
  }
}

// ---------------------------------------------------------------- shared bits

// Boss colours by temper: calm, angry, furious.
const temper = (o, calm, angry, furious) => (o.phase >= 3 ? furious : o.phase === 2 ? angry : calm);

// A fat outlined line along quadratic groups: start pair, then (cx,cy,x,y).
function tube(c, p, color, width, line) {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 4) c.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]);
  paint(c, null, width + line * 2);
  paint(c, null, width, color);
}

// A soft halo, two see-through discs.
function halo(c, x, y, r, color) {
  c.save();
  c.globalAlpha *= 0.3;
  ell(c, x, y, r, r, color);
  ell(c, x, y, r * 0.7, r * 0.7, color);
  c.restore();
}

// A jagged crackle between two points that jumps about with t.
function zap(c, x0, y0, x1, y1, t, seed, line) {
  const p = [x0, y0];
  for (let i = 1; i < 4; i++) {
    const k = Math.sin(Math.floor(t * 18) * 7.3 + seed * 3.1 + i * 2.6) * 0.18;
    p.push(x0 + ((x1 - x0) * i) / 4 - k, y0 + ((y1 - y0) * i) / 4 + k);
  }
  p.push(x1, y1);
  stroke(c, p, INK, line * 2.6);
  stroke(c, p, '#fff35c', line * 1.3);
}

// Stars circling a dazed head.
function dizzy(c, x, y, rx, t, line) {
  for (let i = 0; i < 3; i++) {
    const a = t * 4.5 + (i * TAU) / 3;
    star(c, x + Math.cos(a) * rx, y + Math.sin(a) * rx * 0.45, 0.24, 0.11, 5, a, '#ffe93d', line * 0.7);
  }
}

// An eye shut in a dazed cross.
function crossEye(c, x, y, r, line) {
  stroke(c, [x - r, y - r, x + r, y + r], INK, line * 1.6);
  stroke(c, [x - r, y + r, x + r, y - r], INK, line * 1.6);
}

// ---------------------------------------------------------------- more creatures

function puff(c, o) {
  const { t, fx, fy, line } = o;
  const armed = o.mode === 'windup';
  const hot = armed && Math.floor(t * 11) % 2 === 0;
  const s = armed ? 1.2 + Math.sin(t * 30) * 0.05 : 1;
  const run = t * (armed ? 0 : 17);
  for (const side of [-1, 1]) {
    const k = Math.sin(run + (side > 0 ? Math.PI : 0));
    const x = side * 0.36 + k * 0.2;
    const y = 1.08 - Math.max(0, k) * 0.22;
    stroke(c, [side * 0.3, 0.5, x, y], INK, line * 2.2);
    ell(c, x + fx * 0.08, y + 0.04, 0.27, 0.16, '#ff8a3d', line);
  }
  c.save();
  c.translate(0, armed ? 0 : -Math.abs(Math.sin(run)) * 0.12);
  c.scale(s, s);
  // Fluff: a scalloped ball of seed tufts.
  const tuft = hot ? '#ffb02e' : '#ffffff';
  const body = armed ? (hot ? '#ff7a1a' : '#ffffff') : '#fff6d8';
  const wob = (i) => Math.sin(t * 6 + i * 2) * 0.04;
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU;
    ell(c, Math.cos(a) * (0.78 + wob(i)), Math.sin(a) * (0.74 + wob(i)), 0.27, 0.27, tuft, line * 2);
  }
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU;
    ell(c, Math.cos(a) * (0.78 + wob(i)), Math.sin(a) * (0.74 + wob(i)), 0.27, 0.27, tuft);
  }
  ell(c, 0, 0, 0.8, 0.77, body);
  ell(c, -0.36, -0.46, 0.25, 0.14, '#ffffff', 0, INK, -0.6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5;
    ell(c, Math.cos(a) * 0.7, Math.sin(a) * 0.66, 0.06, 0.06, '#f2b84a');
  }
  eyes(c, fx * 0.18, fy * 0.12, 0.3, 0.23, fx, fy, line * 0.7);
  brows(c, fx * 0.18, fy * 0.12, 0.3, 0.22, line * 0.8);
  if (armed) ell(c, fx * 0.15, 0.45, 0.2, 0.17, INK);
  else arc(c, fx * 0.15, 0.3, 0.22, 0.4, 2.7, INK, line * 1.3);
  // The lit fuse.
  ell(c, 0.05, -0.82, 0.24, 0.14, '#5b4a7a', line);
  const tip = Math.sin(t * 8) * 0.08;
  tube(c, [0.05, -0.88, 0.05, -1.35, 0.45 + tip, -1.3], '#c98a45', line * 1.5, line * 0.8);
  halo(c, 0.47 + tip, -1.32, armed ? 0.55 : 0.36, '#ffb02e');
  star(c, 0.47 + tip, -1.32, armed ? 0.42 : 0.3, 0.11, 6, t * 14, '#ffd23f', line * 0.7);
  ell(c, 0.47 + tip, -1.32, 0.09, 0.09, '#ffffff');
  c.restore();
}

// Heaped earth with clods; used by the burrower underground.
function mound(c, o, shake) {
  const { t, fx, fy, line } = o;
  const jx = shake ? Math.sin(t * 61) * 0.09 : 0;
  // Fin of raised soil trailing behind.
  for (let i = 3; i >= 1; i--) {
    const x = -fx * (0.55 + i * 0.42) + Math.sin(t * 14 + i * 2) * 0.05;
    const y = 0.3 - fy * (0.4 + i * 0.34);
    const k = 0.5 - i * 0.09;
    curve(c, [x - k, y + k * 0.5, x - k * 0.5, y - k, x + Math.sin(t * 9 + i) * 0.08, y - k * 0.8, x + k * 0.6, y - k * 0.7, x + k, y + k * 0.5, x, y + k, x - k, y + k * 0.5], '#a5652f', line);
  }
  c.save();
  c.translate(jx, 0);
  ell(c, 0, 0.42, 1.18, 0.5, '#7a4526', line);
  const lift = shake ? 0.3 : Math.sin(t * 16) * 0.08;
  curve(c, [-1, 0.45, -0.9, -0.35 - lift, -0.3, -0.45 - lift, 0.05, -0.95 - lift, 0.45, -0.45 - lift, 0.95, -0.3 - lift, 1, 0.45, 0, 0.85, -1, 0.45], '#c07c3e', line);
  curve(c, [-0.7, 0.05, -0.55, -0.4 - lift, -0.15, -0.4 - lift, -0.35, -0.1, -0.7, 0.05], '#e0a35c');
  for (const [x, y, r] of [[0.35, -0.05, 0.19], [-0.25, 0.3, 0.15], [0.62, 0.32, 0.12]]) ell(c, x, y - lift * 0.5, r, r * 0.8, '#8a5029', line * 0.7);
  stroke(c, [-0.1, -0.7 - lift, 0.08, -0.35 - lift, -0.08, -0.1, 0.12, 0.15], '#5a2f1c', line * 1.4);
  if (shake) {
    stroke(c, [-0.75, -0.05, -0.45, 0.12, -0.5, 0.35], '#5a2f1c', line * 1.4);
    stroke(c, [0.8, -0.1, 0.5, 0.05, 0.52, 0.25], '#5a2f1c', line * 1.4);
  }
  c.restore();
  // Flying crumbs.
  for (let i = 0; i < 6; i++) {
    const k = (t * (shake ? 2.6 : 1.8) + i / 6) % 1;
    const side = i % 2 ? 1 : -1;
    const x = side * (0.55 + k * 0.85) - fx * k * 0.5;
    const y = 0.25 - Math.sin(k * Math.PI) * (shake ? 1.25 : 0.75) - (i % 3) * 0.08;
    ell(c, x, y, 0.15 * (1 - k * 0.5), 0.13 * (1 - k * 0.5), i % 3 ? '#c07c3e' : '#7a4526', line * 0.7);
  }
}

function mole(c, o) {
  const { t, fx, fy, line } = o;
  if (o.mode === 'dig' || o.mode === 'windup') {
    mound(c, o, o.mode === 'windup');
    return;
  }
  const bob = Math.sin(t * 8) * 0.06;
  for (const s of [-1, 1]) ell(c, s * 0.45, 0.92, 0.3, 0.17, '#f28fa8', line);
  curve(c, [-0.88, 0.7, -1.0, -0.95 + bob, 0, -0.95 + bob, 1.0, -0.95 + bob, 0.88, 0.7, 0, 1.15, -0.88, 0.7], '#8d4f86', line);
  ell(c, -0.36, -0.55 + bob, 0.27, 0.15, '#b877b0', 0, INK, -0.5);
  ell(c, 0, 0.52, 0.5, 0.36, '#d6a3c4');
  for (const s of [-1, 1]) {
    ell(c, s * 0.32 + fx * 0.1, -0.34 + bob + fy * 0.06, 0.15, 0.17, '#ffffff', line * 0.7);
    ell(c, s * 0.32 + fx * 0.15, -0.33 + bob + fy * 0.1, 0.08, 0.09, INK);
  }
  // The star nose, twitching.
  const nx = fx * 0.22;
  const ny = 0.12 + fy * 0.1 + bob;
  star(c, nx, ny, 0.4 + Math.sin(t * 12) * 0.03, 0.18, 8, Math.sin(t * 7) * 0.15, '#ff7f9f', line * 0.8);
  ell(c, nx, ny, 0.16, 0.15, '#ffc0cf', line * 0.6);
  ell(c, nx - 0.05, ny, 0.035, 0.05, INK);
  ell(c, nx + 0.05, ny, 0.035, 0.05, INK);
  // Big spade paws, claws up.
  for (const s of [-1, 1]) {
    const x = s * 0.98;
    const y = 0.22 + Math.sin(t * 8 + s * 1.5) * 0.12;
    for (let i = 0; i < 3; i++) {
      const cx = x + s * (i * 0.23 - 0.14);
      const top = y - 0.82 + Math.abs(i - 1) * 0.13;
      poly(c, [cx - 0.14, y - 0.18, cx + s * 0.1, top, cx + 0.14, y - 0.18], '#fff3d6', line * 0.8);
    }
    ell(c, x, y, 0.38, 0.34, '#f28fa8', line);
    ell(c, x - 0.1, y - 0.1, 0.12, 0.08, '#ffc0cf');
  }
}

function coil(c, o) {
  const { t, fx, fy, line } = o;
  const live = o.mode === 'windup';
  for (const s of [-1, 1]) ell(c, s * 0.55, 0.98 + Math.sin(t * 9 + s * 1.6) * 0.06, 0.3, 0.17, '#5b4a7a', line);
  // The winding: a squat stack of copper turns.
  ell(c, 0, 0.6, 0.98, 0.4, '#b9521f', line);
  for (const [y, rx] of [[0.32, 0.94], [-0.04, 0.82], [-0.38, 0.68]]) {
    ell(c, 0, y, rx, 0.3, '#f08436', line);
    arc(c, 0, y - 0.04, rx * 0.72, 3.5, 4.4, '#ffd09a', line * 1.6);
  }
  // Face plate.
  curve(c, [-0.55, 0.18, -0.55, -0.2, 0, -0.2, 0.55, -0.2, 0.55, 0.18, 0.5, 0.66, 0, 0.66, -0.5, 0.66, -0.55, 0.18], '#ffcf8f', line);
  eyes(c, fx * 0.1, 0.14 + fy * 0.05, 0.24, 0.17, fx, fy, line * 0.6);
  brows(c, fx * 0.1, 0.14 + fy * 0.05, 0.24, 0.15, line * 0.7);
  stroke(c, [-0.18, 0.47, -0.09, 0.42, 0, 0.48, 0.09, 0.42, 0.18, 0.47], INK, line);
  // Neck and ball terminal.
  poly(c, [-0.18, -0.55, -0.1, -0.85, 0.1, -0.85, 0.18, -0.55], '#8d86a8', line);
  const y = -1.12 + Math.sin(t * 5) * 0.03;
  halo(c, 0, y, live ? 0.9 : 0.55, '#8ff4ff');
  const r = live ? 0.48 + Math.sin(t * 24) * 0.04 : 0.4;
  ell(c, 0, y, r, r, live ? '#ffffff' : '#59e3ff', line);
  ell(c, 0, y, r * 0.55, r * 0.55, live ? '#fff9a8' : '#b8f6ff');
  ell(c, -r * 0.38, y - r * 0.4, r * 0.22, r * 0.17, '#ffffff');
  if (live) {
    for (let i = 0; i < 4; i++) {
      const a = [-2.9, -0.25, -2.0, -1.1][i] + Math.sin(t * 7 + i) * 0.2;
      zap(c, Math.cos(a) * r, y + Math.sin(a) * r, Math.cos(a) * 1.15, y + Math.sin(a) * 0.95, t, i, line);
    }
  } else if (Math.sin(t * 6) > 0.6) zap(c, -0.34, y - 0.2, -0.78, y - 0.5, t, 2, line * 0.7);
}

function drum(c, o) {
  const { t, fx, fy, line } = o;
  const fast = o.mode === 'windup';
  const beat = t * (fast ? 19 : 7);
  for (const s of [-1, 1]) {
    const step = Math.max(0, Math.sin(t * 8 + (s > 0 ? Math.PI : 0)));
    ell(c, s * 0.45, 1.05 - step * 0.14, 0.3, 0.18, '#5b4a7a', line);
  }
  // Kettle belly and skin.
  curve(c, [-0.98, -0.25, -1.08, 1.05, 0, 1.08, 1.08, 1.05, 0.98, -0.25, 0, -0.1, -0.98, -0.25], '#e8344e', line);
  ell(c, -0.62, 0.32, 0.12, 0.27, '#ff7a8c', 0, INK, 0.35);
  ell(c, 0, -0.28, 1.04, 0.42, '#ffc93d', line);
  ell(c, 0, -0.3, 0.84, 0.31, '#fff0cc', line * 0.7);
  for (let i = 0; i < 5; i++) ell(c, -0.76 + i * 0.38, -0.02 + Math.sin((i / 4) * Math.PI) * 0.17, 0.07, 0.07, '#fff0a8', line * 0.6);
  eyes(c, fx * 0.1, 0.42 + fy * 0.05, 0.3, 0.18, fx, fy, line * 0.6);
  brows(c, fx * 0.1, 0.42 + fy * 0.05, 0.3, 0.16, line * 0.8);
  if (fast) ell(c, fx * 0.08, 0.8, 0.2, 0.14, INK);
  else arc(c, fx * 0.08, 0.68, 0.18, 0.4, 2.7, INK, line * 1.3);
  // Mallet arms take turns.
  for (const s of [-1, 1]) {
    const up = (Math.sin(beat + (s > 0 ? Math.PI : 0)) + 1) / 2;
    const x = s * (0.42 + up * 0.55);
    const y = -0.36 - up * 0.95;
    tube(c, [s * 0.98, 0.28, s * 1.45, -0.05 - up * 0.3, s * 1.14, -0.4 - up * 0.45], '#e8344e', line * 2, line);
    stroke(c, [s * 1.14, -0.4 - up * 0.45, x, y], INK, line * 3);
    stroke(c, [s * 1.14, -0.4 - up * 0.45, x, y], '#d99a54', line * 1.4);
    ell(c, s * 1.14, -0.4 - up * 0.45, 0.16, 0.16, '#ff7a8c', line * 0.8);
    ell(c, x, y, 0.26, 0.24, '#fff6e0', line);
    if (up < 0.18) {
      for (const a of [-2.3, -1.57, -0.84]) stroke(c, [x + Math.cos(a) * 0.36, y + Math.sin(a) * 0.36, x + Math.cos(a) * 0.62, y + Math.sin(a) * 0.62], fast ? '#fff35c' : '#ffffff', line * 1.5);
    }
  }
}

// A pale hooked claw hand.
function claw(c, x, y, s, lift, line) {
  c.save();
  c.translate(x, y);
  c.scale(s, 1);
  c.rotate(-lift);
  for (let i = 0; i < 3; i++) {
    const a = -0.75 + i * 0.65;
    const k = Math.cos(a);
    const n = Math.sin(a);
    curve(c, [k * 0.08 + n * 0.11, n * 0.08 - k * 0.11, k * 0.55 + n * 0.18, n * 0.55 - k * 0.18, k * 0.62 - n * 0.16, n * 0.62 + k * 0.16, k * 0.35 - n * 0.02, n * 0.35, k * 0.08 - n * 0.11, n * 0.08 + k * 0.11], '#f4eaff', line * 0.8);
  }
  ell(c, 0, 0, 0.2, 0.19, '#4b2a80', line);
  c.restore();
}

// The shadow thief ('shade' is already the tint helper's name).
function thief(c, o) {
  const { t, fx, fy, line } = o;
  const up = o.mode === 'windup';
  const w = Math.sin(t * 6) * 0.12;
  const bob = Math.sin(t * 3) * 0.07;
  c.translate(0, bob);
  // Inky body trailing in tatters, rimmed in violet so it shows on dark ground.
  const body = [0, -1.3, 0.95, -1.15, 0.85, -0.1, 0.95, 0.45, 1.05 + w, 1.05, 0.55, 0.75, 0.45 - w, 1.4, 0.1, 0.85, -0.2 + w, 1.55, -0.35, 0.8, -0.8 - w, 1.2, -0.7, 0.55, -0.9, 0.3, -0.85, -0.1, -0.95, -1.15, -0.2, -1.25, 0.25 + w, -1.55, 0.05, -1.35, 0, -1.3];
  curve(c, body, '#35195c', line * 2.6);
  curve(c, body, null, line * 0.9, '#c493ff');
  arc(c, -0.05, -0.45, 0.66, 3.5, 4.4, '#8b55d6', line * 2);
  ell(c, fx * 0.08, -0.42, 0.62, 0.55, '#12081f', line, '#7b47c4');
  for (const s of [-1, 1]) {
    const x = s * 0.25 + fx * 0.18;
    const y = -0.44 + fy * 0.12;
    halo(c, x, y, 0.27, up ? '#ff5f9e' : '#bffcff');
    ell(c, x, y, 0.17, up ? 0.09 : 0.14, up ? '#ffd0e4' : '#eafffe', 0, INK, s * -0.35);
  }
  for (const s of [-1, 1]) {
    const x = s * (up ? 1.02 : 0.9);
    const y = up ? -0.7 + Math.sin(t * 22 + s) * 0.05 : 0.22 + Math.sin(t * 4 + s * 2) * 0.1;
    claw(c, x, y, s, up ? 1.1 : -0.25, line);
  }
}

function gazer(c, o) {
  const { t, fx, fy, line } = o;
  const squint = o.mode === 'windup';
  const beam = o.mode === 'beam';
  c.translate(0, Math.sin(t * 2.5) * 0.08);
  // Orbiting rubble.
  for (let i = 0; i < 3; i++) {
    const a = t * (beam ? 3 : 1.1) + (i * TAU) / 3;
    const x = Math.cos(a) * 1.4;
    const y = Math.sin(a) * 0.55 + 0.45;
    poly(c, [x - 0.17, y, x - 0.04, y - 0.17, x + 0.18, y - 0.04, x + 0.07, y + 0.16], '#c9bfe0', line);
  }
  if (beam || squint) halo(c, 0, 0, 1.45, beam ? '#fff3a0' : '#ff3d5e');
  // Stone ring.
  ell(c, 0, 0, 1.15, 1.12, '#a596c4', line);
  arc(c, 0, 0, 0.99, 3.4, 4.5, '#ddd4f2', line * 2.4);
  for (const a of [0.35, 1.9, 2.75, 5.2]) stroke(c, [Math.cos(a) * 1.13, Math.sin(a) * 1.1, Math.cos(a + 0.12) * 0.96, Math.sin(a + 0.12) * 0.94, Math.cos(a) * 0.84, Math.sin(a) * 0.82], '#5e4f82', line * 1.3);
  ell(c, 0, 0, 0.84, 0.82, '#fffaf0', line);
  for (const s of [-1, 1]) stroke(c, [s * 0.8, 0.18, s * 0.56, 0.1, s * 0.42, 0.26], '#ff7f9f', line * 0.8);
  const ix = fx * 0.27;
  const iy = fy * 0.25;
  const r = beam ? 0.52 : 0.43;
  ell(c, ix, iy, r, r, beam ? '#ffd23f' : squint ? '#ff1f3f' : '#19b8a6', line);
  ell(c, ix, iy, r * 0.66, r * 0.66, beam ? '#ffffff' : squint ? '#ff7a5c' : '#7ff0d8');
  if (beam) star(c, ix, iy, 0.68, 0.14, 8, t * 5, '#ffffff', line * 0.5);
  else {
    ell(c, ix + fx * 0.04, iy + fy * 0.04, squint ? 0.08 : 0.17, squint ? 0.26 : 0.19, INK);
    ell(c, ix - 0.16, iy - 0.18, 0.11, 0.1, '#ffffff');
  }
  // Stone lids: heavy when idle, narrowed to a slit when aiming, gone when firing.
  if (!beam) {
    const blink = !squint && t % 3.4 < 0.14 ? 1 : 0;
    const top = blink ? 0.04 : squint ? -0.22 : -0.55;
    const bottom = blink ? 0.04 : squint ? 0.3 : 0.68;
    for (const [edge, dir] of [[top, -1], [bottom, 1]]) {
      c.beginPath();
      c.moveTo(-0.86, 0);
      c.quadraticCurveTo(0, edge * 1.6, 0.86, 0);
      c.ellipse(0, 0, 0.86, 0.84, 0, 0, dir * Math.PI, dir < 0);
      c.closePath();
      paint(c, '#8c7cb0', line);
    }
  }
}

// ---------------------------------------------------------------- more bosses

function stag(c, o) {
  const { t, line } = o;
  const { mode } = o;
  const fast = mode === 'charge' || mode === 'swoop';
  const low = fast || mode === 'windup';
  const stunned = mode === 'stunned';
  const tired = mode === 'recover';
  const hide = temper(o, '#e39a4a', '#d9622f', '#b92a3c');
  const deep = temper(o, '#a8642c', '#99351f', '#741634');
  const mane = temper(o, '#f4fdff', '#ffe9c4', '#ffd0d8');
  const cloud = temper(o, '#d6f6ff', '#e2d2ff', '#ffb4c8');
  const swirl = temper(o, '#5fbfe8', '#9a6fe0', '#e8407a');
  c.rotate(Math.atan2(o.fy, o.fx));
  // Wind streaming behind.
  if (fast) {
    for (const [y, x] of [[-0.8, -1.5], [0.05, -1.75], [0.85, -1.45]]) {
      const k = (t * 3 + y) % 0.4;
      stroke(c, [x - k, y, x - 0.75 - k, y], '#ffffff', line * 2);
    }
  }
  // Legs and hooves.
  const gait = t * (fast ? 20 : tired || stunned ? 0 : 6);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const reach = Math.sin(gait + i * Math.PI + (s > 0 ? 0.7 : 0)) * (fast ? 0.34 : 0.14);
      const x = -0.75 + i * 1.05;
      tube(c, [x, s * 0.35, x + reach * 0.5, s * 0.78, x + reach, s * 0.82], hide, 0.22, line);
      ell(c, x + reach + 0.1, s * 0.83, 0.17, 0.14, '#4a2a3e', line);
    }
  }
  // Body with a white tail flag.
  curve(c, [-1.15, 0, -1.6, -0.36, -1.5, -0.02 + Math.sin(t * 7) * 0.1, -1.6, 0.36, -1.15, 0], mane, line);
  curve(c, [-1.25, 0, -1.2, -0.72, -0.45, -0.62, 0, -0.45, 0.5, -0.6, 0.95, -0.4, 0.95, 0, 0.95, 0.4, 0.5, 0.6, 0, 0.45, -0.45, 0.62, -1.2, 0.72, -1.25, 0], hide, line);
  stroke(c, [-1.0, 0, -0.1, 0], deep, line * 2);
  for (const s of [-1, 1]) {
    ell(c, -0.75, s * 0.3, 0.1, 0.08, mane);
    ell(c, -0.42, s * 0.33, 0.07, 0.06, mane);
    ell(c, -0.95, s * 0.22, 0.06, 0.05, mane);
  }
  // Mane of wind: a ruff of licks curling back from the neck.
  const flick = (i) => Math.sin(t * (fast ? 16 : 7) + i * 1.9) * 0.09;
  const hx = low ? 1.42 : 1.2;
  for (const s of [-1, 1]) {
    curve(c, [0.95, s * 0.2, 0.7, s * 0.85, -0.15, s * 0.8 + flick(s), 0.3, s * 0.55, -0.2, s * 0.42 + flick(s + 2), 0.35, s * 0.3, -0.05, s * 0.08 + flick(s + 4), 0.6, 0, 0.95, s * 0.2], mane, line * 0.9);
  }
  // Great cloud antlers: a heavy beam out from the brow with two forward tines, all billowing at the ends.
  for (const s of [-1, 1]) {
    const lean = low ? 0.45 : 0;
    const sway = Math.sin(t * 2.6 + s) * 0.05;
    const tip = [hx - 0.45 + lean * 1.3 + sway, s * (1.85 - lean * 0.3)];
    const beamPath = [hx - 0.1, s * 0.3, hx - 0.45, s * 1.25, tip[0], tip[1]];
    const tines = [
      [[hx - 0.27, s * 0.95, hx + 0.25, s * 0.85, hx + 0.6 + lean, s * (1.15 - lean * 0.2) + sway], 0.23],
      [[hx - 0.36, s * 1.42, hx + 0.1, s * 1.45, hx + 0.35 + lean, s * (1.82 - lean * 0.25) + sway], 0.2],
    ];
    for (const [p] of tines) tube(c, p, cloud, 0.17, line);
    tube(c, beamPath, cloud, 0.26, line);
    for (const [p] of tines) tube(c, p, cloud, 0.17, 0);
    for (const [p, k] of [[tip, 0.4], ...tines.map(([p, k]) => [p.slice(4), k])]) {
      // A scalloped puff: outlines first, then the fills merge.
      const puffs = [[0, 0, k], [-k * 0.8, s * k * 0.1, k * 0.62], [-k * 0.15, s * k * 0.78, k * 0.55]];
      for (const [dx, dy, r] of puffs) ell(c, p[0] + dx, p[1] + dy, r, r, cloud, line * 2);
      for (const [dx, dy, r] of puffs) ell(c, p[0] + dx, p[1] + dy, r, r, cloud);
      const spin = s * t * (fast || mode === 'windup' ? 9 : 2.5);
      arc(c, p[0], p[1], k * 0.62, spin, spin + 4.4, swirl, line * 1.4);
      arc(c, p[0], p[1], k * 0.25, spin + 2.5, spin + 6, swirl, line * 1.1);
    }
  }
  // Head, on top of everything, so the face is never lost.
  for (const s of [-1, 1]) curve(c, [hx - 0.05, s * 0.35, hx - 0.4, s * 0.95, hx - 0.62, s * 0.78, hx - 0.42, s * 0.42, hx - 0.25, s * 0.2], deep, line);
  curve(c, [hx - 0.42, 0, hx - 0.38, -0.66, hx + 0.22, -0.56, hx + 0.82, -0.32, hx + 0.9, 0, hx + 0.82, 0.32, hx + 0.22, 0.56, hx - 0.38, 0.66, hx - 0.42, 0], hide, line);
  ell(c, hx + 0.66, 0, 0.27, 0.26, mane, line * 0.7);
  ell(c, hx + 0.82, 0, 0.13, 0.17, INK);
  ell(c, hx - 0.08, 0, 0.17, 0.12, temper(o, '#f7bd72', '#ee8a4c', '#d9485a'));
  for (const s of [-1, 1]) {
    const x = hx + 0.22;
    const y = s * 0.32;
    if (stunned) {
      crossEye(c, x, y, 0.12, line);
      continue;
    }
    if (o.phase >= 3) halo(c, x, y, 0.32, '#fff35c');
    ell(c, x, y, 0.19, 0.17, temper(o, '#ffffff', '#fff35c', '#fff35c'), line * 0.7);
    ell(c, x + 0.05, y, 0.09, tired ? 0.04 : 0.1, INK);
    stroke(c, tired ? [x - 0.2, y - s * 0.1, x + 0.2, y - s * 0.1] : [x - 0.22, y + s * 0.2, x + 0.22, y - s * 0.06], INK, line * 1.8);
  }
  if (tired) ell(c, hx + 1.1 + (t % 0.8) * 0.25, 0.1, 0.14 + (t % 0.8) * 0.1, 0.11, '#ffffff', line * 0.6);
  if (stunned) dizzy(c, hx + 0.15, 0, 0.9, t, line);
}

function twins(c, o) {
  const { t, fx, fy, line } = o;
  const { mode } = o;
  const casting = mode === 'windup';
  const stunned = mode === 'stunned';
  const tired = mode === 'recover';
  const fast = mode === 'charge' || mode === 'swoop';
  const metal = temper(o, '#f7b52c', '#a672ee', '#f0465a');
  const dark = temper(o, '#b9741a', '#6a3fb0', '#a5213f');
  const gloss = temper(o, '#ffe79a', '#d9c0ff', '#ffb0ae');
  const sway = stunned ? Math.sin(t * 3) * 0.3 : Math.sin(t * (casting ? 22 : fast ? 9 : 2.8)) * (casting ? 0.07 : 0.16);
  c.translate(0, Math.sin(t * 2.2) * 0.07);
  // A scrap of storm it hangs from.
  for (const [x, y, r] of [[-0.45, -1.38, 0.27], [0, -1.52, 0.36], [0.45, -1.38, 0.27]]) ell(c, x, y, r, r, '#7787b0', line * 2);
  for (const [x, y, r] of [[-0.45, -1.38, 0.27], [0, -1.52, 0.36], [0.45, -1.38, 0.27]]) ell(c, x, y, r, r, '#c3d0ee');
  c.translate(0, -1.2);
  c.rotate(sway);
  c.translate(0, 1.2);
  ell(c, 0, -1.05, 0.25, 0.25, null, line * 4.4);
  ell(c, 0, -1.05, 0.25, 0.25, null, line * 2.2, metal);
  // Clapper tongue, swinging late.
  const lag = Math.sin(t * (casting ? 22 : 2.8) - 1.2) * 0.25;
  ell(c, 0, 0.72, 0.62, 0.28, '#3a1538', line);
  curve(c, [-0.22, 0.65, -0.32 + lag, 1.45, lag, 1.5, 0.32 + lag, 1.45, 0.22, 0.65, 0, 0.55, -0.22, 0.65], '#ff6f91', line);
  stroke(c, [0, 0.8, lag * 0.8, 1.25], '#c93a62', line);
  // The bell.
  c.beginPath();
  c.moveTo(-1.12, 0.72);
  c.quadraticCurveTo(-0.78, 0.45, -0.76, -0.2);
  c.quadraticCurveTo(-0.7, -1.02, 0, -1.02);
  c.quadraticCurveTo(0.7, -1.02, 0.76, -0.2);
  c.quadraticCurveTo(0.78, 0.45, 1.12, 0.72);
  c.quadraticCurveTo(0, 1.02, -1.12, 0.72);
  c.closePath();
  paint(c, metal, line);
  ell(c, -0.46, -0.55, 0.12, 0.3, gloss, 0, INK, 0.45);
  curve(c, [-1.17, 0.7, 0, 0.45, 1.17, 0.7, 1.22, 0.9, 1.05, 0.94, 0, 1.14, -1.05, 0.94, -1.22, 0.9, -1.17, 0.7], dark, line);
  arc(c, 0, -0.32, 0.55, 4.15, 5.27, gloss, line * 1.6);
  // Glaring face.
  for (const s of [-1, 1]) {
    const x = s * 0.3 + fx * 0.08;
    const y = -0.2 + fy * 0.06;
    if (stunned) {
      crossEye(c, x, y, 0.13, line);
      continue;
    }
    if (casting || o.phase >= 3) halo(c, x, y, 0.32, '#ffffff');
    ell(c, x, y, 0.21, tired ? 0.11 : 0.2, temper(o, '#ffffff', '#fff8b0', '#fff35c'), line * 0.8);
    ell(c, x + fx * 0.07, y + fy * 0.05, 0.09, tired ? 0.07 : 0.11, INK);
    poly(c, tired
      ? [x - 0.26, y - 0.22, x + 0.26, y - 0.22, x + 0.26, y - 0.1, x - 0.26, y - 0.1]
      : [x + s * 0.3, y - 0.42, x - s * 0.26, y - 0.14, x - s * 0.22, y - 0.01, x + s * 0.32, y - 0.24], INK);
  }
  if (casting) ell(c, 0, 0.3, 0.28, 0.21, INK);
  else if (tired || stunned) arc(c, 0, 0.42, 0.22, 3.6, 5.8, INK, line * 1.6);
  else poly(c, [-0.38, 0.22, -0.19, 0.3, 0, 0.21, 0.19, 0.3, 0.38, 0.22, 0.24, 0.45, 0, 0.5, -0.24, 0.45], INK);
  if (casting) {
    for (const s of [-1, 1]) {
      zap(c, s * 1.1, 0.8, s * 1.65, 0.25, t, s + 2, line);
      zap(c, s * 1.05, 0.9, s * 1.55, 1.45, t, s + 5, line);
      zap(c, s * 1.1, 0.8, s * 0.15, 1.02, t, s + 8, line);
    }
  }
  if (stunned) dizzy(c, 0, -1.0, 1.0, t, line);
}

function moth(c, o) {
  const { t, fx, fy, line } = o;
  const { mode } = o;
  const casting = mode === 'windup';
  const stunned = mode === 'stunned';
  const tired = mode === 'recover';
  const fast = mode === 'charge' || mode === 'swoop';
  const wing = temper(o, '#dcffd2', '#e6d8ff', '#ffd2dc');
  const inner = temper(o, '#a6efc4', '#bda4f7', '#ff93ad');
  const edge = temper(o, '#c96fd6', '#7a4fd0', '#c4204f');
  const moon = temper(o, '#ffe36b', '#fff2a0', '#fff35c');
  const beat = Math.sin(t * (fast ? 13 : casting ? 2 : tired || stunned ? 1.6 : 5));
  const spread = tired || stunned ? 0.86 + beat * 0.04 : casting ? 1.05 : 0.86 + beat * 0.16;
  const droop = tired || stunned ? 0.25 : -beat * 0.1;
  c.translate(0, Math.sin(t * 2.4) * 0.08);
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s * spread, 1);
    // Hind wing with its long luna tail.
    const tail = Math.sin(t * 3 + s) * 0.14;
    curve(c, [0.15, 0.1, 1.45, 0.05 + droop, 1.3, 0.75 + droop, 1.15, 1.1, 1.0 + tail, 1.5, 1.15 + tail, 2.05, 0.8 + tail, 2.0, 0.65, 1.45, 0.5, 1.15, 0.05, 1.1, 0.15, 0.1], wing, line);
    ell(c, 0.68, 0.66 + droop * 0.6, 0.27, 0.27, edge, line * 0.8);
    ell(c, 0.68, 0.66 + droop * 0.6, 0.17, 0.17, casting ? '#ffffff' : moon);
    // Fore wing.
    curve(c, [0.12, -0.35, 0.8, -1.55 + droop, 2.05, -1.35 + droop * 1.6, 1.85, -0.55 + droop, 1.5, 0.12 + droop, 0.8, 0.3, 0.12, 0.25], wing, line);
    curve(c, [0.2, -0.2, 0.75, -0.95 + droop, 1.35, -0.8 + droop, 1.05, 0 + droop * 0.5, 0.2, 0.15], inner);
    curve(c, [0.22, -0.55, 0.85, -1.45 + droop, 1.95, -1.33 + droop * 1.6, 0.95, -1.08 + droop, 0.22, -0.55], edge);
    // Eye spot with a crescent moon in it.
    const ex = 1.27;
    const ey = -0.55 + droop;
    if (casting) halo(c, ex, ey, 0.66 + Math.sin(t * 14) * 0.06, moon);
    ell(c, ex, ey, 0.4, 0.4, casting ? '#ffffff' : edge, line);
    ell(c, ex, ey, 0.28, 0.28, casting ? moon : '#2e1b47');
    c.beginPath();
    c.arc(ex, ey, 0.21, 0.9, 5.4);
    c.quadraticCurveTo(ex - 0.02, ey, ex + 0.13, ey + 0.165);
    c.closePath();
    paint(c, casting ? '#ffffff' : moon);
    c.restore();
  }
  // Furry body, ruff and feathered antennae.
  curve(c, [-0.28, 0.1, -0.42, 0.9, 0, 1.2, 0.42, 0.9, 0.28, 0.1, 0, -0.1, -0.28, 0.1], '#fff6e4', line);
  for (const y of [0.5, 0.75, 0.97]) arc(c, 0, y - 0.22, 0.28, 0.8, 2.35, edge, line * 1.6);
  for (const s of [-1, 1]) {
    const bend = Math.sin(t * 4 + s) * 0.08 + (tired || stunned ? 0.4 : 0);
    const tx = s * (0.85 + bend * 0.4);
    const ty = -1.6 + bend;
    const feather = temper(o, '#ffd257', '#ffd257', '#ffb02e');
    curve(c, [s * 0.14, -0.75, s * 0.2, ty + 0.1, tx, ty, tx + s * 0.1, ty + 0.55, s * 0.14, -0.75], feather, line);
    stroke(c, [s * 0.14, -0.75, tx - s * 0.1, ty + 0.12], '#a8641c', line * 1.2);
  }
  for (const [x, y] of [[-0.34, 0.08], [0.34, 0.08], [0, 0.18]]) ell(c, x, y, 0.23, 0.2, '#ffffff', line * 0.8);
  ell(c, 0, -0.42, 0.52, 0.47, '#fff6e4', line);
  for (const s of [-1, 1]) {
    const x = s * 0.23 + fx * 0.06;
    const y = -0.44 + fy * 0.05;
    if (stunned) {
      crossEye(c, x, y, 0.11, line);
      continue;
    }
    ell(c, x, y, 0.18, 0.21, temper(o, '#2e1b47', '#5a2aa8', '#e01f4f'), line * 0.7);
    ell(c, x - 0.05, y - 0.08, 0.065, 0.07, '#ffffff');
    if (tired) {
      c.beginPath();
      c.ellipse(x, y, 0.18, 0.21, 0, Math.PI, TAU);
      c.closePath();
      paint(c, inner, line * 0.7);
    }
    else if (o.phase >= 2) stroke(c, [x + s * 0.2, y - 0.32, x - s * 0.08, y - 0.2], INK, line * 1.8);
  }
  if (stunned) dizzy(c, 0, -0.95, 0.8, t, line);
}

function queen(c, o) {
  const { t, fx, fy, line } = o;
  const { mode } = o;
  const casting = mode === 'windup';
  const stunned = mode === 'stunned';
  const tired = mode === 'recover';
  const fast = mode === 'charge' || mode === 'swoop';
  const shell = temper(o, '#ff5f7e', '#f03a52', '#c91f6b');
  const band = temper(o, '#8b2f7a', '#7a1f55', '#3d1650');
  const scurry = casting || tired || stunned ? 0 : t * (fast ? 24 : 9);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = -0.05 + i * 0.36;
      const k = Math.sin(scurry + i * 2.1 + side) * 0.16;
      tube(c, [side * 0.6, y, side * 1.25, y - 0.3 + k, side * 1.45, y + 0.34 + k], band, line * 1.3, line * 0.9);
    }
  }
  // Swollen striped abdomen, pulsing.
  const pulse = 1 + Math.sin(t * (casting ? 14 : 3)) * (casting ? 0.08 : 0.03);
  c.save();
  c.translate(-fx * 0.2, -0.62 - fy * 0.08);
  c.scale(pulse, pulse);
  ell(c, 0, 0, 1.08, 0.98, shell, line);
  c.save();
  c.beginPath();
  c.ellipse(0, 0, 1.08, 0.98, 0, 0, TAU);
  c.clip();
  for (const y of [-0.6, -0.1, 0.4]) stroke(c, [-1.2, y - 0.14, -0.55, y + 0.08, 0, y + 0.13, 0.55, y + 0.08, 1.2, y - 0.14], band, 0.22);
  c.restore();
  ell(c, 0, 0, 1.08, 0.98, null, line);
  ell(c, -0.55, -0.55, 0.24, 0.13, '#ffc0cc', 0, INK, -0.6);
  c.restore();
  // Head, a royal mite's.
  ell(c, 0, 0.45, 0.88, 0.72, shell, line);
  ell(c, -0.45, 0.2, 0.2, 0.11, '#ffa3b5', 0, INK, -0.6);
  if (stunned) {
    for (const s of [-1, 1]) {
      ell(c, s * 0.34, 0.34, 0.25, 0.26, '#ffffff', line * 0.7);
      crossEye(c, s * 0.34, 0.34, 0.11, line);
    }
  } else {
    eyes(c, fx * 0.16, 0.34 + fy * 0.08, 0.34, 0.25, fx, fy, line * 0.7, temper(o, '#ffffff', '#fff35c', '#fff35c'));
    if (tired) {
      for (const s of [-1, 1]) {
        c.beginPath();
        c.ellipse(s * 0.34, 0.34 + fy * 0.08, 0.25, 0.275, 0, Math.PI, TAU);
        c.closePath();
        paint(c, band, line * 0.7);
      }
    } else brows(c, fx * 0.16, 0.34 + fy * 0.08, 0.34, 0.24, line);
  }
  if (casting) {
    ell(c, 0, 0.84, 0.3, 0.22, INK);
    poly(c, [-0.24, 0.7, -0.13, 0.86, -0.02, 0.68], '#ffffff');
    poly(c, [0.02, 0.68, 0.13, 0.86, 0.24, 0.7], '#ffffff');
  } else {
    for (const s of [-1, 1]) poly(c, [s * 0.08, 0.76, s * 0.34, 0.74, s * 0.2, 1.02], '#ffffff', line * 0.7);
  }
  // Crown.
  c.save();
  c.translate(0, stunned ? -0.12 : 0);
  c.rotate(stunned ? 0.35 : Math.sin(t * 3) * 0.04);
  poly(c, [-0.55, -0.12, -0.78, -0.95, -0.3, -0.52, 0, -1.12, 0.3, -0.52, 0.78, -0.95, 0.55, -0.12, 0, -0.28], '#ffc93d', line);
  for (const [x, y] of [[-0.78, -0.98], [0, -1.15], [0.78, -0.98]]) ell(c, x, y, 0.12, 0.12, '#fff0a8', line * 0.7);
  ell(c, 0, -0.46, 0.13, 0.15, o.phase >= 3 ? '#fff35c' : '#59e3ff', line * 0.7);
  stroke(c, [-0.45, -0.24, 0, -0.38], '#fff0a8', line * 1.4);
  c.restore();
  if (stunned) dizzy(c, 0, -1.1, 1.0, t, line);
}

function anvil(c, o) {
  const { t, fx, fy, line } = o;
  const { mode } = o;
  const jump = mode === 'jump';
  const casting = mode === 'windup';
  const stunned = mode === 'stunned';
  const tired = mode === 'recover';
  const iron = temper(o, '#7c88b8', '#8a6a9c', '#9c4a62');
  const top = temper(o, '#c5cff2', '#d8bbe0', '#ffaf9a');
  const low = temper(o, '#565f8c', '#5f4472', '#6c2846');
  const fire = tired || stunned ? '#c4562f' : temper(o, '#ff9d1f', '#ff7a1a', '#ff4a1f');
  const core = tired || stunned ? '#ff8a3d' : temper(o, '#ffe45c', '#ffe45c', '#fff9b0');
  const stomp = jump || tired || stunned ? 0 : Math.sin(t * 7);
  c.translate(casting ? Math.sin(t * 50) * 0.05 : 0, casting ? 0.12 : -Math.abs(stomp) * 0.07);
  if (jump) {
    for (const x of [-0.75, 0, 0.75]) stroke(c, [x, 1.3, x, 1.75 + ((t * 4 + x) % 0.3)], '#ffffff', line * 2);
  }
  for (const s of [-1, 1]) {
    const lift = Math.max(0, stomp * s) * 0.18;
    ell(c, s * 0.68, (jump ? 0.9 : 1.14) - lift, 0.3, jump ? 0.15 : 0.22, low, line);
  }
  // Foot, waist, then the horned head of the anvil.
  poly(c, [-0.98, 0.98, -0.6, 0.45, 0.6, 0.45, 0.98, 0.98], low, line);
  curve(c, [-1.0, -0.4, -0.62, 0.05, -0.75, 0.68, 0, 0.9, 0.75, 0.68, 0.62, 0.05, 1.0, -0.4, 0, -0.2, -1.0, -0.4], iron, line);
  curve(c, [-1.15, -0.95, -1.75, -0.98, -2.0, -0.85, -1.6, -0.38, -1.0, -0.28, -1.0, -0.6, -1.15, -0.95], iron, line);
  poly(c, [-1.18, -0.98, 1.38, -0.98, 1.38, -0.34, 1.02, -0.28, -1.1, -0.28], iron, line);
  poly(c, [-1.18, -0.98, -0.95, -1.24, 1.22, -1.24, 1.38, -0.98], top, line);
  stroke(c, [-0.95, -0.82, -0.3, -0.82], top, line * 2);
  for (const x of [-0.92, 1.12]) ell(c, x, -0.55, 0.09, 0.09, top, line * 0.6);
  if (o.phase >= 2) stroke(c, [0.75, -0.95, 0.62, -0.72, 0.8, -0.55, 0.68, -0.32], fire, line * 1.6);
  if (o.phase >= 3) stroke(c, [-0.72, -0.95, -0.6, -0.7, -0.78, -0.5], fire, line * 1.6);
  // Eyes under the brow of the top slab.
  for (const s of [-1, 1]) {
    const x = s * 0.4 + fx * 0.07;
    const y = -0.46 + fy * 0.04;
    if (stunned) {
      ell(c, x, y, 0.2, 0.18, '#ffffff', line * 0.7);
      crossEye(c, x, y, 0.1, line);
      continue;
    }
    ell(c, x, y, 0.2, tired ? 0.09 : 0.17, temper(o, '#ffffff', '#fff35c', '#fff35c'), line * 0.8);
    ell(c, x + fx * 0.07, y + fy * 0.05, 0.08, tired ? 0.06 : 0.1, INK);
    stroke(c, tired ? [x - 0.24, y - 0.13, x + 0.24, y - 0.13] : [x + s * 0.27, y - 0.3, x - s * 0.2, y - 0.1], INK, line * 2.4);
  }
  // Furnace mouth.
  const open = jump ? 1.3 : casting ? 1.15 : tired || stunned ? 0.65 : 1;
  if (jump || casting) halo(c, 0, 0.45, 0.62, fire);
  c.save();
  c.translate(0, 0.3);
  c.scale(open, open);
  curve(c, [-0.52, -0.2, 0, -0.34, 0.52, -0.2, 0.55, 0.42, 0, 0.45, -0.55, 0.42, -0.52, -0.2], '#3a1538', line);
  for (let i = -1; i <= 1; i++) {
    const h = 0.22 + Math.sin(t * 13 + i * 2.4) * 0.09 + (jump || casting ? 0.16 : 0);
    curve(c, [i * 0.25 - 0.19, 0.33, i * 0.25 - 0.17, 0.08, i * 0.25 + 0.03, 0.2 - h, i * 0.25 + 0.17, 0.08, i * 0.25 + 0.19, 0.33], fire);
  }
  ell(c, 0, 0.27, 0.27, 0.1, core);
  for (const x of [-0.24, 0.24]) poly(c, [x - 0.1, -0.24, x + 0.1, -0.24, x, -0.02], '#c5cff2', line * 0.6);
  c.restore();
  if (jump || casting) {
    for (let i = 0; i < 5; i++) {
      const k = (t * 1.8 + i / 5) % 1;
      ell(c, Math.sin(i * 2.4) * (0.5 + k), 0.5 + k * 0.7, 0.08 * (1 - k * 0.6), 0.08 * (1 - k * 0.6), '#ffe45c', line * 0.5);
    }
  }
  if (stunned) dizzy(c, 0, -1.4, 0.95, t, line);
}

function wraith(c, o) {
  const { t, fx, fy, line } = o;
  const { mode } = o;
  const casting = mode === 'windup';
  const stunned = mode === 'stunned';
  const tired = mode === 'recover';
  const fast = mode === 'charge' || mode === 'swoop';
  const robe = temper(o, '#70588f', '#5b3a86', '#7c2350');
  const fold = temper(o, '#8f76b0', '#7e56b4', '#ad3a66');
  const flame = temper(o, '#6dff5a', '#b6ff2e', '#e4ff3a');
  const w = Math.sin(t * (fast ? 11 : 4)) * 0.13;
  const side = fx < -0.15 ? -1 : 1;
  c.translate(0, Math.sin(t * 2.6) * 0.09 + (tired ? 0.15 : 0));
  // Ragged robe and hood.
  curve(c, [0, -1.55, 0.85, -1.35, 0.78, -0.35, 1.05, 0.3, 1.15 + w, 1.3, 0.7, 0.9, 0.55 - w, 1.55, 0.25, 0.95, -0.05 + w, 1.7, -0.3, 0.95, -0.65 - w, 1.5, -0.7, 0.85, -1.15 + w, 1.2, -1.05, 0.3, -0.78, -0.35, -0.85, -1.35, -0.2, -1.5, 0.1 + w, -1.85, 0.12, -1.55, 0, -1.55], robe, line);
  stroke(c, [-0.45, 0.15, -0.58 - w * 0.4, 0.95], fold, line * 2.4);
  stroke(c, [0.1, 0.3, 0.16 + w * 0.4, 1.05], fold, line * 2.4);
  arc(c, -0.05, -0.65, 0.68, 3.4, 4.5, fold, line * 2.6);
  ell(c, fx * 0.1, -0.65, 0.56, 0.6, '#180b26', line);
  for (const s of [-1, 1]) {
    const x = s * 0.22 + fx * 0.17;
    const y = -0.72 + fy * 0.08;
    if (stunned) {
      stroke(c, [x - 0.1, y - 0.1, x + 0.1, y + 0.1], flame, line * 1.4);
      stroke(c, [x - 0.1, y + 0.1, x + 0.1, y - 0.1], flame, line * 1.4);
      continue;
    }
    halo(c, x, y, 0.24, flame);
    ell(c, x, y, 0.14, tired ? 0.05 : 0.12, o.phase >= 3 ? '#fff35c' : '#eaffd8', 0, INK, s * (tired ? 0.2 : -0.35));
  }
  stroke(c, [fx * 0.15 - 0.2, -0.37, fx * 0.15 - 0.1, -0.45, fx * 0.15, -0.36, fx * 0.15 + 0.1, -0.45, fx * 0.15 + 0.2, -0.37], '#8d76a8', line);
  // The other hand, bony.
  claw(c, -side * 0.98, casting ? -0.55 : 0.15 + w * 0.3, -side, casting ? 0.9 : -0.5, line);
  // Sleeve, and the lantern swinging below the hand.
  const hx = side * 1.38;
  const hy = casting ? -0.82 : tired || stunned ? 0.2 : -0.28;
  tube(c, [side * 0.6, -0.1, side * 1.0, 0.1, hx, hy], fold, 0.32, line);
  ell(c, hx, hy, 0.18, 0.17, '#e8e0d0', line);
  c.save();
  c.translate(hx, hy);
  c.rotate(Math.sin(t * (casting ? 9 : fast ? 7 : 2.8)) * (casting ? 0.18 : 0.3));
  halo(c, 0, 0.72, casting ? 1.05 + Math.sin(t * 16) * 0.08 : 0.72, flame);
  stroke(c, [0, 0, 0, 0.32], INK, line * 2);
  poly(c, [-0.34, 0.42, 0, 0.22, 0.34, 0.42], '#c99436', line);
  poly(c, [-0.3, 0.42, 0.3, 0.42, 0.38, 1.02, -0.38, 1.02], casting ? '#efffd8' : '#c8ffb8', line);
  const lick = Math.sin(t * 14) * 0.07;
  curve(c, [-0.19, 0.84, -0.22, 0.62, lick, 0.42 - (casting ? 0.1 : 0), 0.22, 0.62, 0.19, 0.84, 0, 1.02, -0.19, 0.84], temper(o, '#2fd43f', '#7ad600', '#c2d600'), line * 0.6);
  ell(c, 0, 0.83, 0.09, 0.11, '#f6ffd0');
  stroke(c, [-0.34, 0.42, -0.38, 1.02], '#c99436', line * 1.6);
  stroke(c, [0.34, 0.42, 0.38, 1.02], '#c99436', line * 1.6);
  poly(c, [-0.44, 1.02, 0.44, 1.02, 0.34, 1.18, -0.34, 1.18], '#c99436', line);
  c.restore();
  if (stunned) dizzy(c, 0, -1.45, 0.85, t, line);
}

export const CREATURE_ART = {
  mite, spitter, ram, lobber, shellback,
  splitter: (c, o) => splitter(c, o, false),
  splitling: (c, o) => splitter(c, o, true),
  gull, wisp, roc, thunderhead, crown,
  puff, mole, coil, drum, shade: thief, gazer, stag, twins, moth, queen, anvil, wraith,
};

// The death pop takes each creature's main colour.
export const CREATURE_COLOR = {
  mite: '#ff5f7e', spitter: '#a56cf5', ram: '#e0703f', lobber: '#2ea3e8', shellback: '#c9d4e8',
  splitter: '#ffcb1f', splitling: '#ffcb1f', gull: '#ffffff', wisp: '#59e3ff',
  roc: '#f08a24', thunderhead: '#8d9cc4', crown: '#ffc93d',
  puff: '#fff0c0', mole: '#c07c3e', coil: '#f08436', drum: '#e8344e', shade: '#8b55d6', gazer: '#a596c4',
  stag: '#e39a4a', twins: '#f7b52c', moth: '#c8f7c8', queen: '#ff5f7e', anvil: '#7c88b8', wraith: '#6dff5a',
};

const scratch = { t: 0, fx: 0, fy: 1, mode: 'chase', phase: 1, line: 0.1 };

// Draw a creature centred on the current origin with radius r (in the context's units).
export function drawCreature(c, kind, r, t, fx, fy, mode, phase, line) {
  scratch.t = t;
  scratch.fx = fx;
  scratch.fy = fy;
  scratch.mode = mode;
  scratch.phase = phase;
  scratch.line = line / r;
  c.save();
  c.scale(r, r);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  CREATURE_ART[kind](c, scratch);
  c.restore();
}
