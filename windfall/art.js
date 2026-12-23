// Windfall art: creatures, the kite-courier, icons and the home screen vignette. All vector, no images.
// Shapes are drawn in a caller-chosen unit (a creature's radius, a tile, half an icon), outlined in a
// deep plum so everything stays readable on bright grass and pale sky.

import { CHARMS } from './content.js';

export const INK = '#2e1b47';
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- tint and primitives

// Hit flash, burning and slowed recolour a whole sprite. Mixed colours are cached per tint.
const TINTS = { flash: ['#ffffff', 0.85], burn: ['#ff7a1a', 0.5], slow: ['#8fe0ff', 0.55], sleep: ['#5a6390', 0.45] };
const caches = { flash: new Map(), burn: new Map(), slow: new Map(), sleep: new Map() };
let tint = null;

export function setTint(name) {
  tint = name;
}

const channel = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);

function shade(color) {
  if (!tint || color[0] !== '#') return color;
  let out = caches[tint].get(color);
  if (!out) {
    const [to, k] = TINTS[tint];
    out = '#';
    for (let i = 0; i < 3; i++) out += Math.round(channel(color, i) * (1 - k) + channel(to, i) * k).toString(16).padStart(2, '0');
    caches[tint].set(color, out);
  }
  return out;
}

function paint(c, fill, line, ink) {
  if (fill) {
    c.fillStyle = shade(fill);
    c.fill();
  }
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = shade(ink ?? INK);
    c.stroke();
  }
}

export function ell(c, x, y, rx, ry, fill, line = 0, ink, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  paint(c, fill, line, ink);
}

// Points are a flat list x0,y0,x1,y1...
export function poly(c, p, fill, line = 0, ink) {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  paint(c, fill, line, ink);
}

// A closed blob: first pair is the start, then quadratic (cx,cy,x,y) groups.
function curve(c, p, fill, line = 0, ink) {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 4) c.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]);
  c.closePath();
  paint(c, fill, line, ink);
}

function stroke(c, p, color, width) {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.lineWidth = width;
  c.strokeStyle = shade(color);
  c.stroke();
}

function arc(c, x, y, r, a0, a1, color, width) {
  c.beginPath();
  c.arc(x, y, r, a0, a1);
  c.lineWidth = width;
  c.strokeStyle = shade(color);
  c.stroke();
}

export function star(c, x, y, outer, inner, points, rot, fill, line = 0, ink) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i * Math.PI) / points;
    const r = i % 2 ? inner : outer;
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
  paint(c, fill, line, ink);
}

// Two eyes that glance toward (lx,ly).
function eyes(c, x, y, gap, r, lx, ly, line, white = '#ffffff', pupil = INK) {
  for (const side of [-1, 1]) {
    ell(c, x + side * gap, y, r, r * 1.1, white, line);
    ell(c, x + side * gap + lx * r * 0.45, y + ly * r * 0.45, r * 0.55, r * 0.6, pupil);
  }
}

function brows(c, x, y, gap, r, line) {
  stroke(c, [x - gap - r, y - r * 1.6, x - gap + r, y - r * 0.8], INK, line * 1.6);
  stroke(c, [x + gap + r, y - r * 1.6, x + gap - r, y - r * 0.8], INK, line * 1.6);
}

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

const CREATURE_ART = {
  mite, spitter, ram, lobber, shellback,
  splitter: (c, o) => splitter(c, o, false),
  splitling: (c, o) => splitter(c, o, true),
  gull, wisp, roc, thunderhead, crown,
};

// The death pop takes each creature's main colour.
export const CREATURE_COLOR = {
  mite: '#ff5f7e', spitter: '#a56cf5', ram: '#e0703f', lobber: '#2ea3e8', shellback: '#c9d4e8',
  splitter: '#ffcb1f', splitling: '#ffcb1f', gull: '#ffffff', wisp: '#59e3ff',
  roc: '#f08a24', thunderhead: '#8d9cc4', crown: '#ffc93d',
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

// ---------------------------------------------------------------- the kite-courier

// A kite tail of ribbon with little bows, along points [x0,y0,x1,y1,...] from the neck outward.
export function drawTail(c, p, width) {
  const n = p.length / 2;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < n; i++) {
      const w = width * (1 - (i / n) * 0.65);
      c.beginPath();
      c.moveTo(p[i * 2 - 2], p[i * 2 - 1]);
      c.lineTo(p[i * 2], p[i * 2 + 1]);
      c.lineWidth = pass ? w : w + width * 0.5;
      c.strokeStyle = shade(pass ? '#ffcf2e' : INK);
      c.stroke();
    }
  }
  for (let i = 3; i < n; i += 3) {
    const x = p[i * 2];
    const y = p[i * 2 + 1];
    const dx = x - p[i * 2 - 2];
    const dy = y - p[i * 2 - 1];
    const d = Math.hypot(dx, dy) || 1;
    const ox = (-dy / d) * width;
    const oy = (dx / d) * width;
    const ax = (dx / d) * width * 0.7;
    const ay = (dy / d) * width * 0.7;
    poly(c, [x, y, x + ox - ax, y + oy - ay, x + ox + ax, y + oy + ay, x, y, x - ox - ax, y - oy - ay, x - ox + ax, y - oy + ay], '#ff3d8b', width * 0.22);
  }
}

function wing(c, side, spread, t, level, line) {
  const beat = Math.sin(t * 8) * 0.07 * spread;
  const reach = 0.36 + spread * (0.6 + level * 0.06);
  const lift = -0.05 - spread * 0.22 + beat;
  const root = side * 0.14;
  const tipX = side * (reach + 0.16);
  const tipY = lift - 0.14 + (1 - spread) * 0.42;
  poly(c, [root, -0.08, tipX, tipY, side * (reach * 0.82 + 0.12), tipY + 0.3, side * (reach * 0.5 + 0.1), tipY + 0.27, side * (reach * 0.35), tipY + 0.48, root, 0.2], '#eafcff', line);
  poly(c, [root, -0.03, tipX - side * 0.12, tipY + 0.07, side * (reach * 0.55), tipY + 0.2], '#5fd8f5');
  stroke(c, [root, -0.05, tipX, tipY], level === 3 ? '#ff3d8b' : '#2b8fd0', line * 1.6);
}

// The courier, centred on the body; about one unit tall. o = {t, fx, fy, moving, spread, wings, flying}
export function drawHero(c, o) {
  const { t, fx, fy, spread, wings } = o;
  const line = 0.055;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const bob = o.flying ? Math.sin(t * 4) * 0.02 : o.moving ? Math.abs(Math.sin(t * 13)) * -0.06 : Math.sin(t * 2.5) * 0.012;
  if (wings && fy >= -0.3) for (const s of [-1, 1]) wing(c, s, spread, t, wings, line);
  // Boots.
  for (const s of [-1, 1]) {
    const step = o.moving && !o.flying ? Math.sin(t * 13 + (s > 0 ? Math.PI : 0)) * 0.09 : 0;
    const dangle = o.flying ? 0.06 : 0;
    ell(c, s * 0.13 + fx * step, 0.33 + fy * step * 0.5 + dangle, 0.1, 0.085, '#8a4a2b', line);
  }
  c.translate(0, bob);
  // Tunic, belt and satchel.
  curve(c, [-0.27, 0.3, -0.27, -0.14, 0, -0.14, 0.27, -0.14, 0.27, 0.3, 0, 0.42, -0.27, 0.3], '#2f63e0', line);
  stroke(c, [-0.24, 0.17, 0.24, 0.17], '#ffcf2e', 0.075);
  stroke(c, [-0.18, -0.05, 0.19, 0.2], '#6b3a22', 0.05);
  ell(c, 0.2, 0.22, 0.11, 0.1, '#c9803f', line);
  // Hands.
  for (const s of [-1, 1]) ell(c, s * 0.29 + fx * 0.04, 0.09 - spread * 0.1, 0.075, 0.075, '#ffd3ac', line * 0.8);
  // Head: cream hood with a feather, face toward where they are heading.
  ell(c, 0, -0.3, 0.33, 0.31, '#fff3dc', line);
  curve(c, [-0.05, -0.56, -fx * 0.45, -0.95, -fx * 0.38 - 0.02, -0.68, -fx * 0.15, -0.68, 0.1, -0.54], '#ff3d8b', line * 0.8);
  if (fy > -0.55) {
    ell(c, fx * 0.09, -0.26 + fy * 0.04, 0.235, 0.215, '#ffd3ac', line * 0.8);
    for (const s of [-1, 1]) ell(c, fx * 0.15 + s * 0.085, -0.25 + fy * 0.05, 0.036, 0.05, INK);
    ell(c, fx * 0.12 - 0.13, -0.18, 0.04, 0.028, '#ff8f8f');
    ell(c, fx * 0.12 + 0.15, -0.18, 0.04, 0.028, '#ff8f8f');
  }
  // Goggles pushed up on the hood.
  stroke(c, [-0.3, -0.42, 0, -0.47, 0.3, -0.42], '#6b3a22', 0.065);
  for (const s of [-1, 1]) ell(c, fx * 0.08 + s * 0.11, -0.455, 0.085, 0.072, '#59e3ff', line * 0.9);
  // Scarf knot.
  ell(c, -fx * 0.06, -0.04, 0.21, 0.085, '#ffcf2e', line);
  if (wings && fy < -0.3) for (const s of [-1, 1]) wing(c, s, spread, t, wings, line);
}

// ---------------------------------------------------------------- icons
// Glyphs live in a box from -1 to 1. W is the standard outline.

const W = 0.11;

function heartShape(c, x, y, s, fill, line = W, ink) {
  c.beginPath();
  c.moveTo(x, y + s * 0.85);
  c.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.75, y - s * 1.15, x, y - s * 0.4);
  c.bezierCurveTo(x + s * 0.75, y - s * 1.15, x + s * 1.5, y - s * 0.1, x, y + s * 0.85);
  c.closePath();
  paint(c, fill, line, ink);
}

export function moteShape(c, x, y, s, line = W) {
  star(c, x, y, s, s * 0.45, 4, -Math.PI / 2, '#ffd12e', line);
  star(c, x, y, s * 0.5, s * 0.22, 4, -Math.PI / 2, '#fffbe0');
}

function boltShape(c, x, y, s, fill = '#ffe93d') {
  poly(c, [x + s * 0.25, y - s, x - s * 0.55, y + s * 0.12, x - s * 0.08, y + s * 0.12, x - s * 0.3, y + s, x + s * 0.6, y - s * 0.22, x + s * 0.1, y - s * 0.22, x + s * 0.5, y - s], fill, W);
}

function featherWing(c, side) {
  curve(c, [side * 0.06, 0.25, side * 0.2, -0.75, side * 0.95, -0.65, side * 0.8, -0.4, side * 0.86, -0.22, side * 0.62, -0.12, side * 0.7, 0.1, side * 0.42, 0.14, side * 0.46, 0.4, side * 0.06, 0.25], '#ffffff', W);
  stroke(c, [side * 0.2, -0.05, side * 0.62, -0.38], '#9fdcef', W);
}

function sparkle(c, x, y, s, fill = '#ffffff') {
  star(c, x, y, s, s * 0.28, 4, 0, fill, W * 0.7);
}

const WEAPON_GLYPHS = {
  sling(c) {
    stroke(c, [0, 0.8, 0, 0.15, -0.5, -0.45], INK, 0.42);
    stroke(c, [0, 0.15, 0.5, -0.45], INK, 0.42);
    stroke(c, [0, 0.78, 0, 0.15, -0.5, -0.43], '#c9803f', 0.22);
    stroke(c, [0, 0.15, 0.5, -0.43], '#c9803f', 0.22);
    stroke(c, [-0.5, -0.45, 0, -0.18, 0.5, -0.45], '#7a3b3b', 0.1);
    ell(c, 0, -0.45, 0.3, 0.27, '#e8eef8', W);
    ell(c, -0.1, -0.55, 0.08, 0.06, '#ffffff');
  },
  gullwing(c) {
    curve(c, [-0.8, -0.55, 0.05, -0.55, 0.62, -0.68, 0.72, -0.05, 0.55, 0.8, 0.25, 0.78, 0.3, 0.05, 0.15, -0.15, -0.8, -0.18, -0.95, -0.37, -0.8, -0.55], '#ffffff', W);
    stroke(c, [-0.55, -0.37, 0.25, -0.38, 0.48, -0.2, 0.45, 0.5], '#2f63e0', 0.13);
    arc(c, 0, 0, 0.92, 2, 2.9, '#ffffff', 0.1);
  },
  storm(c) {
    stroke(c, [-0.65, 0.75, 0.15, -0.1], INK, 0.34);
    stroke(c, [-0.65, 0.75, 0.15, -0.1], '#c9803f', 0.16);
    ell(c, 0.25, -0.22, 0.27, 0.27, '#59e3ff', W);
    boltShape(c, 0.52, -0.42, 0.5);
    boltShape(c, -0.45, -0.4, 0.38);
  },
  blades(c) {
    for (let i = 0; i < 3; i++) {
      c.save();
      c.rotate((i * TAU) / 3);
      curve(c, [0, -0.2, 0.15, -0.95, 0.8, -0.65, 0.35, -0.55, 0.28, 0.05], '#eef4ff', W);
      c.restore();
    }
    ell(c, 0, 0, 0.26, 0.26, '#ff3d8b', W);
  },
  gourd(c) {
    ell(c, 0, 0.32, 0.58, 0.5, '#ff8a2a', W);
    ell(c, 0, -0.24, 0.36, 0.32, '#ff8a2a', W);
    ell(c, 0, -0.04, 0.3, 0.12, '#ff8a2a');
    ell(c, -0.24, 0.18, 0.12, 0.18, '#ffc46b', 0, INK, 0.5);
    stroke(c, [0, -0.54, 0.08, -0.76], INK, 0.16);
    stroke(c, [-0.34, -0.05, 0.34, -0.05], '#8a3b1f', 0.11);
    sparkle(c, 0.34, -0.72, 0.3, '#ffe93d');
  },
  lance(c) {
    stroke(c, [-0.8, 0.8, 0.2, -0.2], INK, 0.3);
    stroke(c, [-0.8, 0.8, 0.2, -0.2], '#59e3ff', 0.13);
    poly(c, [0.85, -0.85, 0.48, 0.12, 0.16, -0.16, -0.12, -0.48], '#ffffff', W);
    stroke(c, [-0.7, 0.3, -0.35, -0.05], '#ffffff', 0.1);
    stroke(c, [-0.3, 0.72, 0.08, 0.34], '#ffffff', 0.1);
  },
};

const CHARM_GLYPHS = {
  wings(c) {
    featherWing(c, -1);
    featherWing(c, 1);
    ell(c, 0, 0.18, 0.14, 0.2, '#ffcf2e', W);
  },
  tailwind(c) {
    for (const [y, x0, x1] of [[-0.45, -0.7, 0.35], [0.05, -0.85, 0.55], [0.52, -0.6, 0.2]]) {
      for (const [color, width] of [[INK, 0.3], ['#ffffff', 0.14]]) {
        c.beginPath();
        c.moveTo(x0, y);
        c.lineTo(x1, y);
        c.arc(x1, y - 0.18, 0.18, Math.PI / 2, -Math.PI * 0.8, true);
        c.lineWidth = width;
        c.strokeStyle = color;
        c.stroke();
      }
    }
  },
  secondwind(c) {
    poly(c, [-0.82, -0.62, -0.1, 0, -0.82, 0.62, -0.82, 0.26, -0.5, 0, -0.82, -0.26], '#ffffff', W);
    poly(c, [0.05, -0.62, 0.82, 0, 0.05, 0.62, 0.05, 0.26, 0.38, 0, 0.05, -0.26], '#ffcf2e', W);
  },
  galestep(c) {
    curve(c, [-0.55, -0.7, -0.1, -0.7, -0.05, -0.65, 0, -0.05, 0.3, 0.05, 0.75, 0.15, 0.7, 0.55, 0, 0.6, -0.6, 0.55, -0.55, -0.7], '#c9803f', W);
    stroke(c, [-0.55, -0.42, -0.06, -0.42], '#ffcf2e', 0.16);
    for (const [x, y] of [[0.55, -0.55], [0.82, -0.15], [0.25, -0.75]]) sparkle(c, x, y, 0.22);
  },
  slipstream(c) {
    for (const [width, color] of [[0.44, INK], [0.24, '#ffffff']]) {
      c.beginPath();
      c.moveTo(-0.75, 0.65);
      c.bezierCurveTo(0.3, 0.6, -0.55, -0.25, 0.25, -0.3);
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    }
    ell(c, 0.52, -0.48, 0.32, 0.32, '#ffcf2e', W);
    ell(c, -0.62, 0.05, 0.13, 0.13, '#ffffff', W * 0.7);
    ell(c, 0.4, 0.45, 0.17, 0.17, '#ffffff', W * 0.7);
  },
  momentum(c) {
    stroke(c, [-0.85, 0.75, -0.2, 0.1], '#ffffff', 0.14);
    stroke(c, [-0.85, 0.3, -0.4, -0.15], '#ffffff', 0.14);
    stroke(c, [-0.4, 0.8, 0.05, 0.35], '#ffffff', 0.14);
    ell(c, 0.22, -0.2, 0.44, 0.44, '#ffcf2e', W);
    poly(c, [0.05, -0.02, 0.05, -0.5, 0.52, -0.5, 0.38, -0.36, 0.2, -0.02], '#ffffff', W * 0.8);
  },
  quickhands(c) {
    for (const [x, y] of [[-0.35, -0.42], [0.28, 0], [-0.35, 0.42]]) {
      stroke(c, [x - 0.5, y, x, y], '#ffffff', 0.11);
      poly(c, [x + 0.02, y - 0.25, x + 0.55, y, x + 0.02, y + 0.25], '#ffcf2e', W);
    }
  },
  heavy(c) {
    stroke(c, [-0.55, 0.7, 0.15, -0.1], INK, 0.34);
    stroke(c, [-0.55, 0.7, 0.15, -0.1], '#c9803f', 0.16);
    c.save();
    c.translate(0.22, -0.22);
    c.rotate(Math.PI / 4);
    poly(c, [-0.62, -0.34, 0.62, -0.34, 0.62, 0.34, -0.62, 0.34], '#e8eef8', W);
    stroke(c, [-0.36, -0.34, -0.36, 0.34], '#8492ad', 0.1);
    stroke(c, [0.36, -0.34, 0.36, 0.34], '#8492ad', 0.1);
    c.restore();
  },
  keeneye(c) {
    curve(c, [-0.88, 0, 0, -0.85, 0.88, 0, 0, 0.85, -0.88, 0], '#ffffff', W);
    ell(c, 0, 0, 0.36, 0.36, '#2f63e0', W);
    ell(c, 0, 0, 0.15, 0.15, INK);
    ell(c, -0.12, -0.12, 0.08, 0.08, '#ffffff');
  },
  echo(c) {
    ell(c, -0.38, 0.1, 0.36, 0.36, '#ffffff', W);
    for (const [r, color] of [[0.6, '#ffffff'], [0.95, '#ffcf2e']]) {
      arc(c, -0.38, 0.1, r, -0.8, 0.8, INK, 0.24);
      arc(c, -0.38, 0.1, r, -0.8, 0.8, color, 0.12);
    }
  },
  kindle(c) {
    curve(c, [0, -0.9, 0.2, -0.45, 0.45, -0.2, 0.8, 0.2, 0.55, 0.55, 0.35, 0.85, 0, 0.82, -0.5, 0.82, -0.6, 0.35, -0.68, -0.05, -0.32, -0.3, -0.28, 0.02, -0.1, -0.02, -0.25, -0.5, 0, -0.9], '#ff8a2a', W);
    curve(c, [0.05, -0.1, 0.5, 0.35, 0.25, 0.6, 0, 0.82, -0.22, 0.6, -0.4, 0.3, 0.05, -0.1], '#ffe93d');
  },
  frostbite(c) {
    for (const [color, width] of [[INK, 0.3], ['#ffffff', 0.13]]) {
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        const x = Math.cos(a);
        const y = Math.sin(a);
        stroke(c, [0, 0, x * 0.82, y * 0.82], color, width);
        stroke(c, [x * 0.5 - y * 0.2 + x * 0.16, y * 0.5 + x * 0.2 + y * 0.16, x * 0.5, y * 0.5, x * 0.5 + y * 0.2 + x * 0.16, y * 0.5 - x * 0.2 + y * 0.16], color, width);
      }
    }
  },
  divebomb(c) {
    for (const [r, color] of [[0.85, '#ffffff'], [0.5, '#ffcf2e']]) {
      ell(c, 0, 0.55, r, r * 0.36, null, 0.22);
      ell(c, 0, 0.55, r, r * 0.36, null, 0.11, color);
    }
    poly(c, [-0.22, -0.9, 0.22, -0.9, 0.22, -0.2, 0.55, -0.2, 0, 0.52, -0.55, -0.2, -0.22, -0.2], '#ff8a2a', W);
  },
  skyborn(c) {
    star(c, 0, -0.28, 0.66, 0.28, 5, -Math.PI / 2, '#ffcf2e', W);
    for (const [x, y, r] of [[-0.45, 0.55, 0.3], [0.05, 0.45, 0.4], [0.5, 0.58, 0.27]]) ell(c, x, y, r, r, '#ffffff', W * 1.6);
    for (const [x, y, r] of [[-0.45, 0.55, 0.3], [0.05, 0.45, 0.4], [0.5, 0.58, 0.27]]) ell(c, x, y, r, r, '#ffffff');
  },
  stoutheart(c) {
    heartShape(c, 0, 0, 0.82, '#ff4d6d');
    poly(c, [-0.13, -0.33, 0.13, -0.33, 0.13, -0.1, 0.36, -0.1, 0.36, 0.16, 0.13, 0.16, 0.13, 0.39, -0.13, 0.39, -0.13, 0.16, -0.36, 0.16, -0.36, -0.1, -0.13, -0.1], '#ffffff', W * 0.7);
  },
  leech(c) {
    curve(c, [0, -0.88, 0.7, -0.05, 0.6, 0.35, 0.45, 0.82, 0, 0.82, -0.45, 0.82, -0.6, 0.35, -0.7, -0.05, 0, -0.88], '#e8235a', W);
    ell(c, -0.24, 0.2, 0.11, 0.2, '#ff9bb0', 0, INK, 0.35);
    poly(c, [0.05, 0.1, 0.18, 0.48, 0.3, 0.1], '#ffffff', W * 0.6);
  },
  static(c) {
    star(c, 0, 0, 0.95, 0.52, 9, 0.2, '#59e3ff', W);
    boltShape(c, 0, 0, 0.62);
  },
  aegis(c) {
    curve(c, [0, -0.85, 0.4, -0.6, 0.72, -0.58, 0.72, 0.45, 0, 0.9, -0.72, 0.45, -0.72, -0.58, -0.4, -0.6, 0, -0.85], '#59e3ff', W);
    curve(c, [0, -0.56, 0.25, -0.4, 0.45, -0.38, 0.45, 0.28, 0, 0.6, -0.45, 0.28, -0.45, -0.38, -0.25, -0.4, 0, -0.56], '#ffffff');
    star(c, 0, -0.02, 0.28, 0.12, 5, -Math.PI / 2, '#ffcf2e', W * 0.7);
  },
  // A long burning plume.
  phoenix(c) {
    curve(c, [-0.45, 0.55, -0.85, -0.05, -0.35, -0.3, -0.45, -0.7, 0.2, -0.55, 0.45, -0.98, 0.9, -0.9, 0.92, -0.35, 0.55, -0.25, 0.75, 0.05, 0.2, 0.15, 0.25, 0.55, -0.45, 0.55], '#ff6a1f', W);
    curve(c, [-0.4, 0.45, -0.5, -0.1, 0.05, -0.35, 0.35, -0.75, 0.75, -0.78, 0.55, -0.4, 0.3, 0.2, -0.4, 0.45], '#ffd23f');
    stroke(c, [-0.8, 0.9, -0.2, 0.2, 0.55, -0.6], INK, 0.14);
    sparkle(c, 0.6, 0.55, 0.32, '#ffe93d');
  },
  tempest(c) {
    boltShape(c, -0.42, 0.42, 0.45);
    boltShape(c, 0.45, 0.42, 0.45);
    for (const [x, y, r] of [[-0.45, -0.3, 0.34], [0.05, -0.48, 0.46], [0.52, -0.26, 0.31]]) ell(c, x, y, r, r, '#ffffff', W * 1.6);
    for (const [x, y, r] of [[-0.45, -0.3, 0.34], [0.05, -0.48, 0.46], [0.52, -0.26, 0.31]]) ell(c, x, y, r, r, '#dbe6ff');
    boltShape(c, 0, 0.32, 0.66);
  },
  sunforged(c) {
    star(c, 0, 0, 0.98, 0.6, 10, -Math.PI / 2, '#ffcf2e', W);
    ell(c, 0, 0, 0.55, 0.55, '#fff3ad', W);
    poly(c, [0, -0.82, 0.18, -0.55, 0.14, 0.2, -0.14, 0.2, -0.18, -0.55], '#ffffff', W);
    poly(c, [-0.42, 0.18, 0.42, 0.18, 0.42, 0.36, -0.42, 0.36], '#ff8a2a', W);
    poly(c, [-0.11, 0.36, 0.11, 0.36, 0.11, 0.72, -0.11, 0.72], '#c9803f', W);
  },
  magnet(c) {
    for (const [width, color] of [[0.56, INK], [0.36, '#ff3d4f']]) {
      c.beginPath();
      c.moveTo(-0.48, -0.55);
      c.lineTo(-0.48, 0.1);
      c.arc(0, 0.1, 0.48, Math.PI, 0, true);
      c.lineTo(0.48, -0.55);
      c.lineWidth = width;
      c.lineCap = 'butt';
      c.strokeStyle = color;
      c.stroke();
    }
    c.lineCap = 'round';
    for (const x of [-0.48, 0.48]) poly(c, [x - 0.18, -0.75, x + 0.18, -0.75, x + 0.18, -0.4, x - 0.18, -0.4], '#eef4ff', W * 0.8);
    sparkle(c, 0, -0.55, 0.28, '#ffcf2e');
  },
  glass(c) {
    curve(c, [0.6, -0.85, 0.85, 0.1, 0.05, 0.45, -0.4, 0.55, -0.45, 0.4, -0.65, -0.35, 0.6, -0.85], '#bdf4ff', W);
    stroke(c, [-0.68, 0.82, 0.4, -0.55], INK, W);
    stroke(c, [-0.3, -0.15, 0.02, -0.02, -0.02, 0.2, 0.35, 0.22], '#ffffff', 0.09);
    stroke(c, [0.02, -0.02, 0.3, -0.12], '#ffffff', 0.09);
  },
};

function loaf(c) {
  curve(c, [-0.82, 0.45, -0.9, -0.5, 0, -0.55, 0.9, -0.5, 0.82, 0.45, 0, 0.66, -0.82, 0.45], '#e59a3c', W);
  ell(c, 0, -0.14, 0.6, 0.24, '#ffc56b');
  for (const x of [-0.35, 0.02, 0.39]) stroke(c, [x - 0.1, -0.28, x + 0.08, 0.04], '#a85f1f', 0.1);
  for (const x of [-0.3, 0.2]) stroke(c, [x, -0.62, x + 0.14, -0.74, x + 0.04, -0.92], '#ffffff', 0.1);
}

function whetstone(c) {
  poly(c, [-0.85, 0.25, 0.45, -0.05, 0.85, 0.25, -0.45, 0.6], '#b9c6dc', W);
  poly(c, [-0.85, 0.25, -0.45, 0.6, -0.45, 0.82, -0.85, 0.47], '#7b89a8', W);
  poly(c, [-0.45, 0.6, 0.85, 0.25, 0.85, 0.47, -0.45, 0.82], '#94a2c0', W);
  poly(c, [-0.55, -0.15, 0.55, -0.85, 0.7, -0.62, -0.3, 0.1], '#ffffff', W);
  sparkle(c, 0.02, 0.12, 0.34, '#ffe93d');
}

function charmStar(c) {
  star(c, 0, 0.05, 0.88, 0.4, 5, -Math.PI / 2, '#ffcf2e', W);
  star(c, 0, 0.05, 0.42, 0.2, 5, -Math.PI / 2, '#fff3ad');
  sparkle(c, 0.66, -0.65, 0.3);
}

const REWARD_GLYPHS = {
  charm: charmStar,
  // Three cards fanned out: choose from several.
  pick(c) {
    for (const [turn, gem] of [[-0.55, '#59e3ff'], [0.55, '#8fe06a'], [0, '#ff4d8d']]) {
      c.save();
      c.translate(0, 0.9);
      c.rotate(turn);
      poly(c, [-0.36, -1.62, 0.36, -1.62, 0.36, -0.5, -0.36, -0.5], '#ffffff', W);
      star(c, 0, -1.08, 0.27, 0.15, 4, -Math.PI / 2, gem, W * 0.6);
      c.restore();
    }
  },
  hone: whetstone,
  feast: loaf,
  peddler(c) {
    curve(c, [-0.28, -0.4, -0.95, 0.2, -0.65, 0.65, -0.45, 0.85, 0, 0.82, 0.45, 0.85, 0.65, 0.65, 0.95, 0.2, 0.28, -0.4], '#c9803f', W);
    poly(c, [-0.28, -0.4, -0.5, -0.82, -0.12, -0.66, 0, -0.85, 0.14, -0.66, 0.5, -0.82, 0.28, -0.4], '#e0a05a', W);
    stroke(c, [-0.3, -0.4, 0.3, -0.4], '#ff3d8b', 0.14);
    moteShape(c, 0, 0.22, 0.45, W * 0.8);
  },
  elite(c) {
    for (const s of [-1, 1]) curve(c, [s * 0.35, -0.42, s * 1.05, -0.4, s * 0.85, -0.95, s * 0.65, -0.6, s * 0.15, -0.6], '#ffeac2', W);
    curve(c, [-0.62, 0, -0.62, -0.7, 0, -0.68, 0.62, -0.7, 0.62, 0, 0.55, 0.45, 0.3, 0.5, 0.25, 0.85, 0, 0.85, -0.25, 0.85, -0.3, 0.5, -0.55, 0.45, -0.62, 0], '#ff5f5f', W);
    poly(c, [-0.45, -0.2, -0.08, -0.02, -0.18, 0.2, -0.42, 0.14], INK);
    poly(c, [0.45, -0.2, 0.08, -0.02, 0.18, 0.2, 0.42, 0.14], INK);
    for (const x of [-0.16, 0.02]) stroke(c, [x + 0.07, 0.5, x + 0.07, 0.75], INK, 0.07);
  },
  boss(c) {
    poly(c, [-0.8, 0.55, -0.9, -0.55, -0.38, -0.05, 0, -0.82, 0.38, -0.05, 0.9, -0.55, 0.8, 0.55], '#ffc93d', W);
    poly(c, [-0.8, 0.4, 0.8, 0.4, 0.8, 0.66, -0.8, 0.66], '#ff9d1f', W);
    ell(c, 0, 0.12, 0.17, 0.2, '#ff3d6e', W * 0.7);
    for (const [x, y] of [[-0.9, -0.55], [0, -0.82], [0.9, -0.55]]) ell(c, x, y, 0.13, 0.13, '#ffffff', W * 0.8);
  },
};

const SHOP_GLYPHS = { heart: loaf, charm: charmStar, hone: whetstone };

const UI_GLYPHS = {
  heart(c) {
    heartShape(c, 0, 0.06, 0.9, '#ff4266', 0.14);
    ell(c, -0.42, -0.3, 0.19, 0.13, '#ffb3c2', 0, INK, -0.7);
  },
  heartEmpty(c) {
    heartShape(c, 0, 0.06, 0.9, 'rgba(46,27,71,0.38)', 0.14, '#ffffff');
  },
  mote(c) {
    moteShape(c, 0, 0, 0.98, 0.13);
  },
  dash(c) {
    for (const y of [-0.4, 0, 0.4]) stroke(c, [-0.9, y, -0.35 - Math.abs(y) * 0.4, y], '#ffffff', 0.14);
    poly(c, [-0.25, -0.62, 0.2, -0.62, 0.88, 0, 0.2, 0.62, -0.25, 0.62, 0.36, 0], '#ffffff', W);
  },
  unknown(c) {
    for (const [width, color] of [[0.42, INK], [0.22, '#ffffff']]) {
      c.beginPath();
      c.arc(0, -0.26, 0.36, Math.PI, Math.PI * 2.3);
      c.quadraticCurveTo(0, 0.05, 0, 0.26);
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    }
    ell(c, 0, 0.68, 0.16, 0.16, '#ffffff', W);
  },
  pause(c) {
    for (const x of [-0.38, 0.38]) stroke(c, [x, -0.55, x, 0.55], INK, 0.48);
    for (const x of [-0.38, 0.38]) stroke(c, [x, -0.55, x, 0.55], '#ffffff', 0.28);
  },
  sound(c) {
    poly(c, [-0.85, -0.3, -0.45, -0.3, 0, -0.72, 0, 0.72, -0.45, 0.3, -0.85, 0.3], '#ffffff', W);
    for (const r of [0.42, 0.78]) {
      arc(c, 0.05, 0, r, -0.85, 0.85, INK, 0.3);
      arc(c, 0.05, 0, r, -0.85, 0.85, '#ffffff', 0.14);
    }
  },
  muted(c) {
    poly(c, [-0.85, -0.3, -0.45, -0.3, 0, -0.72, 0, 0.72, -0.45, 0.3, -0.85, 0.3], '#ffffff', W);
    for (const [color, width] of [[INK, 0.34], ['#ff6b81', 0.17]]) {
      stroke(c, [0.28, -0.3, 0.86, 0.3], color, width);
      stroke(c, [0.86, -0.3, 0.28, 0.3], color, width);
    }
  },
};

// Badge colours say what sort of thing this is at a glance.
const CHARM_BADGES = {
  move: ['#35d6c0', '#12877f'], attack: ['#ff8a70', '#d8364f'], flight: ['#7cc8ff', '#3a6fe0'],
  survival: ['#8fe06a', '#2e9a4e'], risk: ['#c58bff', '#6a32b8'],
};
const REWARD_BADGES = {
  charm: ['#c58bff', '#6a32b8'], pick: ['#ff9bd8', '#b8338c'], hone: ['#7cc8ff', '#3a6fe0'], feast: ['#8fe06a', '#2e9a4e'],
  peddler: ['#35d6c0', '#12877f'], elite: ['#ffb45c', '#d85a1f'], boss: ['#8a5ad6', '#2e1b47'],
};
const WEAPON_BADGE = ['#ffd45c', '#f0782a'];
const SHOP_BADGES = { heart: REWARD_BADGES.feast, charm: REWARD_BADGES.charm, hone: REWARD_BADGES.hone };

function badge(c, [top, bottom]) {
  const g = c.createLinearGradient(0, -1, 0, 1);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  c.beginPath();
  c.roundRect(-0.96, -0.96, 1.92, 1.92, 0.5);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = 0.08;
  c.strokeStyle = INK;
  c.stroke();
  c.beginPath();
  c.roundRect(-0.82, -0.84, 1.64, 0.6, 0.32);
  c.fillStyle = 'rgba(255,255,255,0.18)';
  c.fill();
}

export function drawIcon(canvas, kind, id) {
  const c = canvas.getContext('2d');
  const size = Math.min(canvas.width, canvas.height);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.setTransform(size / 2, 0, 0, size / 2, canvas.width / 2, canvas.height / 2);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  tint = null;
  let glyph;
  if (kind === 'weapon') {
    badge(c, WEAPON_BADGE);
    glyph = WEAPON_GLYPHS[id];
  } else if (kind === 'charm') {
    // Wings counts as movement for the engine, but it is what flight is about.
    badge(c, CHARM_BADGES[id === 'wings' ? 'flight' : CHARMS[id]?.group] ?? CHARM_BADGES.move);
    glyph = CHARM_GLYPHS[id];
  } else if (kind === 'reward') {
    badge(c, REWARD_BADGES[id] ?? REWARD_BADGES.charm);
    glyph = REWARD_GLYPHS[id];
  } else if (kind === 'shop') {
    badge(c, SHOP_BADGES[id] ?? REWARD_BADGES.peddler);
    glyph = SHOP_GLYPHS[id];
  } else if (kind === 'ui') {
    glyph = UI_GLYPHS[id];
    c.scale(0.92, 0.92);
  } else if (kind === 'creature' && CREATURE_ART[id]) {
    badge(c, ['#d8f4ff', '#86c5f0']);
    // Wide silhouettes are shrunk to fit inside the badge.
    const fit = { mite: 0.6, ram: 0.56, shellback: 0.64, gull: 0.48, wisp: 0.54, spitter: 0.56, roc: 0.34, thunderhead: 0.55, crown: 0.4, lobber: 0.6 }[id] ?? 0.68;
    const flying = id === 'gull' || id === 'roc';
    c.translate(0, id === 'crown' ? 0.12 : id === 'lobber' ? 0.14 : 0);
    drawCreature(c, id, fit, 0.4, 0, flying ? -1 : 1, 'chase', 1, 0.07);
  }
  if (glyph) {
    if (kind !== 'ui') c.scale(0.72, 0.72);
    glyph(c);
  } else if (kind !== 'creature') {
    UI_GLYPHS.unknown(c);
  }
  c.restore();
}

// ---------------------------------------------------------------- home screen vignette

const tail = new Array(24);

function puffCloud(c, x, y, s, color) {
  c.fillStyle = color;
  c.beginPath();
  for (const [dx, dy, r] of [[-1.1, 0.15, 0.55], [-0.45, -0.2, 0.8], [0.4, -0.05, 0.72], [1.1, 0.2, 0.48]]) {
    c.moveTo(x + (dx + r) * s, y + dy * s);
    c.arc(x + dx * s, y + dy * s, r * s, 0, TAU);
  }
  c.rect(x - 1.1 * s, y + 0.15 * s, 2.2 * s, 0.53 * s);
  c.fill();
}

export function drawHeroScene(canvas, time) {
  const c = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  if (!w || !h) return;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  tint = null;
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#6db8ff');
  g.addColorStop(0.55, '#ffc7d9');
  g.addColorStop(1, '#ffe3a8');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const u = Math.min(w / 8, h / 5.5);
  c.translate(w / 2, h / 2);
  // Low sun.
  ell(c, u * 2.4, -u * 0.6, u * 1.1, u * 1.1, 'rgba(255,244,190,0.45)');
  ell(c, u * 2.4, -u * 0.6, u * 0.68, u * 0.68, '#fff3b8');
  const wrap = w / u + 5;
  const drift = (i, speed) => ((((i * 3.7 - time * speed) % wrap) + wrap) % wrap) - wrap / 2;
  for (let i = 0; i < 4; i++) puffCloud(c, drift(i, 0.25) * u, (-1.4 + (i % 3) * 0.55) * u, u * 0.5, 'rgba(255,255,255,0.65)');
  // The island, with a rocky root hanging below it.
  c.save();
  c.scale(u, u);
  c.translate(-0.3, 1.2 + Math.sin(time * 0.8) * 0.08);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  curve(c, [-2.45, 0, -2.2, 0.6, -1.75, 0.65, -1.6, 0.75, -1.35, 1.15, -1.05, 0.95, -0.75, 1.0, -0.3, 1.75, -0.05, 1.2, 0.35, 1.05, 0.6, 1.45, 0.9, 0.95, 1.35, 0.85, 1.55, 1.05, 1.8, 0.65, 2.3, 0.55, 2.45, 0], '#a4634f', 0.07);
  curve(c, [-0.3, 0.3, -0.35, 1.2, -0.3, 1.7, -0.1, 1.2, 0.35, 1.05, 0.6, 1.45, 0.9, 0.95, 1.35, 0.85, 1.55, 1.0, 1.8, 0.65, 2.3, 0.55, 2.4, 0.1, 1, 0.5, -0.3, 0.3], '#7a4550');
  for (const [x, y] of [[-1.7, 0.45], [-0.9, 0.7], [0.1, 0.75], [1.1, 0.6], [1.85, 0.35]]) stroke(c, [x, y, x + 0.45, y + 0.02], '#c98a5c', 0.09);
  ell(c, 0, 0.08, 2.46, 0.56, '#4e8f33', 0.07);
  ell(c, 0, 0, 2.42, 0.5, '#8fd44f');
  ell(c, -0.3, -0.06, 1.7, 0.3, '#b4ea6a');
  for (let i = 0; i < 9; i++) ell(c, -2 + i * 0.5, 0.45 - Math.abs(i - 4) * 0.035, 0.1, 0.13 + (i % 3) * 0.05, '#4e8f33');
  for (const [x, y, color] of [[-0.9, 0.12, '#ff7fb0'], [-0.35, 0.28, '#ffffff'], [0.45, 0.02, '#ffd23f'], [0.95, 0.25, '#ff7fb0']]) ell(c, x, y, 0.08, 0.06, color, 0.025);
  for (const [x, k] of [[-1.55, 1], [1.55, 0.75]]) {
    stroke(c, [x, 0, x, -0.55 * k], '#8a4a2b', 0.15);
    for (const [dx, dy, r] of [[-0.26, -0.68, 0.34], [0.26, -0.7, 0.32], [0, -0.98, 0.4]]) ell(c, x + dx * k, dy * k, r * k, r * k, '#ff8fb0', 0.11);
    for (const [dx, dy, r] of [[-0.26, -0.68, 0.34], [0.26, -0.7, 0.32], [0, -0.98, 0.4]]) ell(c, x + dx * k, dy * k, r * k, r * k, '#ff8fb0');
    ell(c, x - 0.14 * k, -1.1 * k, 0.2 * k, 0.15 * k, '#ffc0d2');
  }
  c.restore();
  // The courier, gliding in a lazy figure of eight.
  c.save();
  c.scale(u, u);
  const x = Math.sin(time * 0.7) * 1.4;
  const y = -0.95 + Math.sin(time * 1.4) * 0.25;
  const heading = Math.cos(time * 0.7);
  for (let i = 0; i < 12; i++) {
    const past = time - i * 0.075;
    tail[i * 2] = Math.sin(past * 0.7) * 1.4 - Math.sign(heading) * i * 0.11 * Math.min(1, Math.abs(heading) * 3);
    tail[i * 2 + 1] = -0.99 + Math.sin(past * 1.4) * 0.25 + i * 0.03 + Math.sin(time * 9 - i * 0.8) * 0.02 * i;
  }
  drawTail(c, tail, 0.14);
  c.translate(x, y);
  c.scale(1.35, 1.35);
  c.rotate(heading * 0.14);
  drawHero(c, { t: time, fx: heading * 0.7, fy: 0.5, moving: false, flying: true, spread: 1, wings: 2 });
  c.restore();
  for (let i = 0; i < 3; i++) puffCloud(c, drift(i + 0.5, 0.7) * u, (2 + (i % 2) * 0.35) * u, u * 0.8, 'rgba(255,255,255,0.85)');
  c.strokeStyle = 'rgba(255,255,255,0.8)';
  c.lineWidth = u * 0.035;
  c.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const sx = drift(i * 1.3, 3.2) * u;
    const sy = (-1.9 + i * 0.75) * u;
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(sx + u * 0.7, sy);
    c.stroke();
  }
  c.restore();
}
