// Windfall's drawing primitives: vector shapes in a caller-chosen unit (a creature's radius, a tile,
// half an icon), outlined in a deep plum so everything stays readable on bright grass and pale sky.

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

export function shade(color) {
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

export function paint(c, fill, line, ink) {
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
export function curve(c, p, fill, line = 0, ink) {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 4) c.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]);
  c.closePath();
  paint(c, fill, line, ink);
}

export function stroke(c, p, color, width) {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.lineWidth = width;
  c.strokeStyle = shade(color);
  c.stroke();
}

export function arc(c, x, y, r, a0, a1, color, width) {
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
export function eyes(c, x, y, gap, r, lx, ly, line, white = '#ffffff', pupil = INK) {
  for (const side of [-1, 1]) {
    ell(c, x + side * gap, y, r, r * 1.1, white, line);
    ell(c, x + side * gap + lx * r * 0.45, y + ly * r * 0.45, r * 0.55, r * 0.6, pupil);
  }
}

export function brows(c, x, y, gap, r, line) {
  stroke(c, [x - gap - r, y - r * 1.6, x - gap + r, y - r * 0.8], INK, line * 1.6);
  stroke(c, [x + gap + r, y - r * 1.6, x + gap - r, y - r * 0.8], INK, line * 1.6);
}
