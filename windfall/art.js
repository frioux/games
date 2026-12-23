// Windfall art: the kite-courier, icons and the home screen vignette. All vector, no images.

import { arc, curve, ell, eyes, INK, paint, poly, setTint, shade, star, stroke } from './brush.js';
import { CHARMS } from './content.js';
import { CREATURE_ART, drawCreature } from './creatures.js';

const TAU = Math.PI * 2;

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

// Strokes whatever `path` traces twice, ink then colour, for a fat outlined line.
function tube(c, path, color, width, edge = W * 1.7) {
  for (const [w, style] of [[width + edge, INK], [width, color]]) {
    c.beginPath();
    path();
    c.lineWidth = w;
    c.strokeStyle = style;
    c.stroke();
  }
}

const line = (c, p, color, width, edge) => tube(c, () => {
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
}, color, width, edge);

const ring = (c, x, y, r, a0, a1, color, width, edge) => tube(c, () => c.arc(x, y, r, a0, a1), color, width, edge);

// A filled arrowhead with its point at (x,y), aiming along `angle`.
function arrowhead(c, x, y, angle, s, fill) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  poly(c, [0, 0, -s, -s * 0.85, -s, s * 0.85], fill, W);
  c.restore();
}

// Overlapping circles [x,y,r] merged into one outlined puff.
function cloud(c, parts, fill) {
  for (const [x, y, r] of parts) ell(c, x, y, r, r, fill, W * 1.7);
  for (const [x, y, r] of parts) ell(c, x, y, r, r, fill);
}

function flame(c, x, y, s, outer = '#ff8a2a', inner = '#ffe93d') {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  curve(c, [0, -1, 0.15, -0.55, 0.45, -0.3, 0.85, 0.1, 0.65, 0.55, 0.45, 0.95, 0, 0.95, -0.55, 0.95, -0.68, 0.42, -0.78, -0.05, -0.45, -0.45, -0.35, -0.05, -0.12, -0.1, -0.3, -0.6, 0, -1], outer, W / s);
  curve(c, [0.05, -0.15, 0.5, 0.35, 0.3, 0.65, 0.05, 0.9, -0.22, 0.65, -0.42, 0.3, 0.05, -0.15], inner);
  c.restore();
}

function snowflake(c, x, y, r, width = 0.13) {
  for (const [color, w] of [[INK, width + W * 1.6], ['#ffffff', width]]) {
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6 - Math.PI / 2;
      const u = Math.cos(a);
      const v = Math.sin(a);
      stroke(c, [x, y, x + u * r, y + v * r], color, w);
      stroke(c, [x + (u * 0.82 - v * 0.24) * r, y + (v * 0.82 + u * 0.24) * r, x + u * r * 0.56, y + v * r * 0.56, x + (u * 0.82 + v * 0.24) * r, y + (v * 0.82 - u * 0.24) * r], color, w);
    }
  }
}

function note(c, x, y, s, fill) {
  line(c, [x + s * 0.28, y, x + s * 0.28, y - s * 1.2, x + s * 0.7, y - s * 0.85], fill, s * 0.2);
  ell(c, x, y, s * 0.42, s * 0.32, fill, W, INK, -0.35);
}

function crown(c, x, y, s, fill = '#ffc93d') {
  poly(c, [x - s, y + s * 0.5, x - s, y - s * 0.55, x - s * 0.45, y - s * 0.05, x, y - s * 0.7, x + s * 0.45, y - s * 0.05, x + s, y - s * 0.55, x + s, y + s * 0.5], fill, W);
}

function slingFork(c, wood, band) {
  stroke(c, [0, 0.8, 0, 0.15, -0.5, -0.45], INK, 0.42);
  stroke(c, [0, 0.15, 0.5, -0.45], INK, 0.42);
  stroke(c, [0, 0.78, 0, 0.15, -0.5, -0.43], wood, 0.22);
  stroke(c, [0, 0.15, 0.5, -0.43], wood, 0.22);
  stroke(c, [-0.5, -0.45, 0, -0.18, 0.5, -0.45], band, 0.1);
}

// A wind-wing boomerang, centred, about 1.7 across.
function boomerang(c, fill, stripe) {
  curve(c, [-0.8, -0.55, 0.05, -0.55, 0.62, -0.68, 0.72, -0.05, 0.55, 0.8, 0.25, 0.78, 0.3, 0.05, 0.15, -0.15, -0.8, -0.18, -0.95, -0.37, -0.8, -0.55], fill, W);
  stroke(c, [-0.55, -0.37, 0.25, -0.38, 0.48, -0.2, 0.45, 0.5], stripe, 0.13);
}

function bladeRing(c, count, fill, hub) {
  for (let i = 0; i < count; i++) {
    c.save();
    c.rotate((i * TAU) / count);
    curve(c, [0, -0.2, 0.15, -0.95, 0.8, -0.65, 0.35, -0.55, 0.28, 0.05], fill, W);
    c.restore();
  }
  ell(c, 0, 0, 0.26, 0.26, hub, W);
}

function gourdShape(c, fill, gloss, band) {
  ell(c, 0, 0.32, 0.58, 0.5, fill, W);
  ell(c, 0, -0.24, 0.36, 0.32, fill, W);
  ell(c, 0, -0.04, 0.3, 0.12, fill);
  ell(c, -0.24, 0.18, 0.12, 0.18, gloss, 0, INK, 0.5);
  stroke(c, [0, -0.54, 0.08, -0.76], INK, 0.16);
  stroke(c, [-0.34, -0.05, 0.34, -0.05], band, 0.11);
}

function lanceBolt(c, core) {
  stroke(c, [-0.8, 0.8, 0.2, -0.2], INK, 0.3);
  stroke(c, [-0.8, 0.8, 0.2, -0.2], core, 0.13);
  poly(c, [0.85, -0.85, 0.48, 0.12, 0.16, -0.16, -0.12, -0.48], '#ffffff', W);
}

// Handle from lower left, crescent blade hooking over to the right.
function sickleShape(c, blade, grip) {
  line(c, [-0.66, 0.82, -0.28, 0.16], grip, 0.2);
  curve(c, [-0.44, 0.22, -0.95, -0.75, 0.05, -0.88, 0.8, -0.9, 0.9, 0.2, 0.55, -0.45, 0, -0.45, -0.45, -0.42, -0.14, 0.12, -0.44, 0.22], blade, W);
  stroke(c, [-0.5, -0.42, -0.2, -0.68, 0.3, -0.68], '#ffffff', 0.09);
}

function leafShape(c, x, y, len, angle, fill) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  curve(c, [0, 0, len * 0.5, -len * 0.55, len, 0, len * 0.5, len * 0.55, 0, 0], fill, W);
  stroke(c, [len * 0.15, 0, len * 0.7, 0], '#2e7a35', 0.07);
  c.restore();
}

function flailBall(c, x, y, r, fill, core) {
  star(c, x, y, r * 1.45, r * 0.95, 8, 0.1, fill, W);
  ell(c, x, y, r * 0.8, r * 0.8, core, W * 0.8);
  ell(c, x - r * 0.28, y - r * 0.3, r * 0.22, r * 0.17, '#ffffff');
}

function chain(c, p) {
  for (let i = 0; i < p.length; i += 2) ell(c, p[i], p[i + 1], 0.15, 0.15, '#c3cde0', W);
  for (let i = 0; i < p.length; i += 2) ell(c, p[i], p[i + 1], 0.04, 0.04, INK);
}

// A round glass on a handle, with the light it gathers.
function lensShape(c, x, y, r, rim) {
  line(c, [x - r * 0.7, y + r * 0.7, x - r * 1.55, y + r * 1.55], '#c9803f', 0.19);
  ell(c, x, y, r, r, rim, W);
  ell(c, x, y, r * 0.7, r * 0.7, '#bdf4ff', W * 0.8);
  arc(c, x, y, r * 0.45, 3.4, 4.6, '#ffffff', 0.1);
}

const WEAPON_GLYPHS = {
  sling(c) {
    slingFork(c, '#c9803f', '#7a3b3b');
    ell(c, 0, -0.45, 0.3, 0.27, '#e8eef8', W);
    ell(c, -0.1, -0.55, 0.08, 0.06, '#ffffff');
  },
  gullwing(c) {
    boomerang(c, '#ffffff', '#2f63e0');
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
    bladeRing(c, 3, '#eef4ff', '#ff3d8b');
  },
  gourd(c) {
    gourdShape(c, '#ff8a2a', '#ffc46b', '#8a3b1f');
    sparkle(c, 0.34, -0.72, 0.3, '#ffe93d');
  },
  lance(c) {
    lanceBolt(c, '#59e3ff');
    stroke(c, [-0.7, 0.3, -0.35, -0.05], '#ffffff', 0.1);
    stroke(c, [-0.3, 0.72, 0.08, 0.34], '#ffffff', 0.1);
  },
  sickle(c) {
    sickleShape(c, '#dbe8ff', '#c9803f');
    arc(c, -0.05, -0.05, 0.92, 0.55, 1.45, '#ffffff', 0.11);
  },
  nettle(c) {
    leafShape(c, -0.05, 0.55, 0.95, -2.75, '#5cc04a');
    leafShape(c, 0.05, 0.55, 0.95, -0.4, '#8fe06a');
    stroke(c, [0, 0.85, 0, 0], INK, 0.16);
    star(c, 0, -0.27, 0.66, 0.38, 9, -Math.PI / 2, '#d65cf0', W);
    ell(c, 0, -0.27, 0.26, 0.26, '#ffe93d', W * 0.8);
  },
  comet(c) {
    chain(c, [-0.78, 0.76, -0.56, 0.54, -0.34, 0.32]);
    flailBall(c, 0.2, -0.22, 0.47, '#ffb22e', '#ff6a3d');
  },
  lens(c) {
    poly(c, [0.0, -0.05, 0.92, 0.45, 0.45, 0.92, -0.05, 0.0], '#ffe93d', W * 0.8);
    lensShape(c, -0.18, -0.18, 0.55, '#ffc22e');
    sparkle(c, 0.66, 0.66, 0.34);
  },
};

// The fourth level: the same idea, louder.
const EVOLVED_GLYPHS = {
  sling(c) {
    slingFork(c, '#ffd23f', '#c02a3a');
    flame(c, 0.02, -0.6, 0.52);
    ell(c, 0, -0.37, 0.27, 0.24, '#8a4a5a', W);
    ell(c, -0.09, -0.45, 0.07, 0.05, '#ffb25c');
  },
  gullwing(c) {
    for (let i = 0; i < 3; i++) {
      c.save();
      c.rotate((i * TAU) / 3);
      c.translate(0.02, -0.5);
      c.rotate(-0.3);
      c.scale(0.56, 0.56);
      boomerang(c, '#ffffff', '#ff3d8b');
      c.restore();
    }
    ell(c, 0, 0, 0.19, 0.19, '#59e3ff', W);
  },
  storm(c) {
    line(c, [0, 0.9, 0, 0], '#ffc93d', 0.2);
    boltShape(c, -0.66, 0.1, 0.58);
    boltShape(c, 0.66, 0.1, 0.58);
    ell(c, 0, -0.04, 0.34, 0.34, '#59e3ff', W);
    ell(c, -0.1, -0.14, 0.09, 0.07, '#ffffff');
    crown(c, 0, -0.66, 0.42);
  },
  blades(c) {
    bladeRing(c, 6, '#8ff0ff', '#ffcf2e');
    ell(c, 0, 0, 0.11, 0.11, '#ff3d8b');
  },
  gourd(c) {
    curve(c, [0.3, -0.98, 1.15, -0.55, 0.85, 0.35, 0.75, -0.35, 0.3, -0.98], '#fff3ad', W);
    c.save();
    c.translate(-0.12, 0.12);
    gourdShape(c, '#ffd23f', '#fff6b8', '#c0401f');
    c.restore();
    flame(c, -0.66, -0.55, 0.34);
  },
  lance(c) {
    for (const [dx, dy, k] of [[-0.48, -0.42, 0.55], [0.48, 0.42, 0.55], [0, 0, 1]]) {
      c.save();
      c.translate(dx, dy);
      c.scale(k, k);
      lanceBolt(c, '#ffe93d');
      c.restore();
    }
  },
  // A golden blade throwing crescents of wind.
  sickle(c) {
    for (const [x, y, k] of [[0.58, 0.38, 1], [0.34, 0.72, 0.65]]) {
      c.save();
      c.translate(x, y);
      c.rotate(0.6);
      c.scale(k, k);
      curve(c, [-0.12, -0.6, 0.65, 0, -0.12, 0.6, 0.24, 0, -0.12, -0.6], '#8ff0ff', W / k);
      c.restore();
    }
    c.save();
    c.translate(-0.12, -0.1);
    sickleShape(c, '#ffd23f', '#8a4a2b');
    c.restore();
    sparkle(c, -0.72, -0.7, 0.3);
  },
  nettle(c) {
    for (let i = 0; i < 5; i++) leafShape(c, 0, 0, 0.98, (i * TAU) / 5 + Math.PI / 2, '#8fe06a');
    star(c, 0, 0, 0.7, 0.45, 10, -Math.PI / 2, '#ff5fb0', W);
    ell(c, 0, 0, 0.34, 0.34, '#ffe93d', W);
    for (const [x, y] of [[-0.11, -0.08], [0.12, -0.06], [0, 0.13]]) ell(c, x, y, 0.06, 0.06, '#c05a10');
  },
  comet(c) {
    flame(c, -0.7, -0.56, 0.36);
    flame(c, 0.72, 0.3, 0.36);
    chain(c, [-0.2, 0.2, 0, 0, 0.2, -0.2]);
    flailBall(c, -0.45, 0.45, 0.34, '#ff6a1f', '#ffd23f');
    flailBall(c, 0.45, -0.45, 0.34, '#ff6a1f', '#ffd23f');
  },
  lens(c) {
    for (const a of [0.1, 0.8, 1.5]) {
      c.save();
      c.translate(-0.22, -0.22);
      c.rotate(a);
      poly(c, [0.3, -0.09, 1.22, -0.17, 1.22, 0.17, 0.3, 0.09], '#ffffff', W * 0.8);
      c.restore();
    }
    star(c, -0.25, -0.25, 0.75, 0.55, 12, 0, '#ff8a2a', W);
    lensShape(c, -0.25, -0.25, 0.5, '#ffc22e');
  },
};

// What the Surge button does: bold, few shapes, no badge.
const SURGE_GLYPHS = {
  // Pebbles flung out in a spiral.
  sling(c) {
    for (let i = 0; i < 3; i++) {
      c.save();
      c.rotate((i * TAU) / 3);
      tube(c, () => {
        c.moveTo(0, 0);
        c.quadraticCurveTo(0.62, -0.04, 0.58, 0.46);
      }, '#ffffff', 0.11, 0.16);
      ell(c, 0.55, 0.5, 0.29, 0.29, '#ffcf2e', W);
      ell(c, 0.47, 0.42, 0.08, 0.06, '#ffffff');
      c.restore();
    }
    ell(c, 0, 0, 0.2, 0.2, '#e8eef8', W);
  },
  // Wings sweeping round.
  gullwing(c) {
    ring(c, 0, 0, 0.86, 1.9, 4.1, '#ffe93d', 0.14);
    ring(c, 0, 0, 0.86, -1.2, 1, '#ffe93d', 0.14);
    for (const [x, y, turn, k] of [[-0.42, 0.4, Math.PI - 0.5, 0.66], [0.26, -0.2, -0.5, 0.92]]) {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.scale(k, k);
      boomerang(c, '#ffffff', '#2f63e0');
      c.restore();
    }
  },
  storm(c) {
    ell(c, 0, 0.68, 0.82, 0.27, '#59e3ff', W);
    ell(c, 0, 0.68, 0.42, 0.11, '#ffffff');
    boltShape(c, 0, -0.15, 0.85);
  },
  // The ring swelling, and dragging everything in.
  blades(c) {
    for (let i = 0; i < 4; i++) {
      c.save();
      c.rotate((i * TAU) / 4);
      curve(c, [0.08, -0.5, 0.25, -1.08, 0.95, -0.82, 0.55, -0.72, 0.5, -0.38, 0.32, -0.55, 0.08, -0.5], '#eef4ff', W);
      c.restore();
    }
    for (const turn of [0, Math.PI]) {
      ring(c, 0, 0, 0.32, turn + 0.3, turn + 2.5, '#ff3d8b', 0.13, 0.17);
    }
    ell(c, 0, 0, 0.09, 0.09, '#ffffff', W * 0.6);
  },
  // A gourd coming down hard.
  gourd(c) {
    star(c, 0, 0.3, 1.02, 0.66, 9, 0.2, '#ffe14a', W);
    for (const x of [-0.5, 0.5]) line(c, [x, -0.95, x * 0.9, -0.55], '#ffffff', 0.1, 0.16);
    c.save();
    c.translate(0, 0.18);
    c.scale(0.82, 0.82);
    gourdShape(c, '#ff7a1a', '#ffc46b', '#8a3b1f');
    c.restore();
  },
  // A beam as wide as a house.
  lance(c) {
    poly(c, [-0.88, 0.42, -0.42, 0.88, 0.72, -0.26, 0.26, -0.72], '#59e3ff', W);
    stroke(c, [-0.55, 0.55, 0.45, -0.45], '#ffffff', 0.22);
    star(c, 0.45, -0.45, 0.56, 0.24, 8, 0.2, '#fff3ad', W);
    sparkle(c, -0.55, -0.45, 0.28);
    sparkle(c, 0.5, 0.55, 0.28);
  },
  // A sickle flashing through, again and again.
  sickle(c) {
    for (const [y, x0, x1] of [[0.02, -0.95, -0.55], [0.36, -0.98, -0.66], [0.7, -0.85, -0.6]]) line(c, [x0, y, x1, y], '#ffffff', 0.09, 0.15);
    c.save();
    c.translate(0.12, 0);
    c.rotate(0.3);
    sickleShape(c, '#ffffff', '#c9803f');
    c.restore();
    sparkle(c, 0.55, 0.55, 0.42, '#ffe93d');
  },
  // Thorns bursting up in rings.
  nettle(c) {
    star(c, 0, 0, 0.98, 0.56, 11, -Math.PI / 2, '#5cc04a', W);
    star(c, 0, 0, 0.64, 0.36, 8, -Math.PI / 2, '#c6f46a', W);
    ell(c, 0, 0, 0.27, 0.27, '#d65cf0', W);
  },
  // A great beam sweeping round.
  lens(c) {
    ring(c, 0, 0, 0.76, -0.1, 4.0, '#ffb22e', 0.13);
    arrowhead(c, Math.cos(4.45) * 0.76, Math.sin(4.45) * 0.76, 4.45 + Math.PI / 2, 0.34, '#ffb22e');
    poly(c, [-0.02, -0.14, 0.82, -0.88, 0.98, -0.55, 0.12, 0.1], '#fff3ad', W);
    ell(c, 0, 0, 0.4, 0.4, '#ffd23f', W);
    ell(c, 0, 0, 0.19, 0.19, '#ffffff');
  },
  // The star swinging wide and wild.
  comet(c) {
    ring(c, 0, 0, 0.66, 0.9, 4.1, '#ffffff', 0.14);
    chain(c, [-0.08, 0.1, 0.12, -0.1]);
    flailBall(c, 0.4, -0.4, 0.4, '#ffb22e', '#ff6a3d');
  },
};

const CHARM_GLYPHS = {
  // ember
  kindle(c) {
    flame(c, 0, 0, 0.92);
  },
  // A keg with a lit fuse.
  powder(c) {
    curve(c, [-0.5, -0.35, -0.85, 0.25, -0.5, 0.85, 0, 0.95, 0.5, 0.85, 0.85, 0.25, 0.5, -0.35, 0, -0.25, -0.5, -0.35], '#c9803f', W);
    ell(c, 0, -0.34, 0.5, 0.15, '#e0a05a', W);
    for (const y of [0, 0.56]) stroke(c, [-0.64, y, 0, y + 0.1, 0.64, y], '#4a3a66', 0.14);
    stroke(c, [0, -0.36, 0.08, -0.62, 0.36, -0.68], INK, 0.11);
    star(c, 0.5, -0.7, 0.34, 0.14, 7, 0.3, '#ffe93d', W * 0.8);
  },
  // One fire becoming three.
  wildfire(c) {
    flame(c, -0.55, 0.32, 0.5, '#ff5a1f');
    flame(c, 0.55, 0.32, 0.5, '#ff5a1f');
    flame(c, 0, -0.14, 0.75);
  },
  // A dash with a wall of fire behind it.
  emberwake(c) {
    for (const [x, y, s] of [[-0.62, 0.55, 0.36], [-0.22, 0.34, 0.42], [-0.66, -0.02, 0.3]]) flame(c, x, y, s);
    poly(c, [0.9, -0.82, 0.74, 0.12, 0.48, -0.16, 0.16, 0.12, -0.14, -0.2, 0.18, -0.48, -0.1, -0.7], '#ffffff', W);
  },
  // A little sun on its orbit.
  secondsun(c) {
    ring(c, 0, 0, 0.66, 0, TAU, '#ffffff', 0.08, W * 1.2);
    ell(c, 0, 0, 0.22, 0.22, '#59e3ff', W);
    star(c, 0.45, -0.46, 0.52, 0.34, 10, 0, '#ff8a2a', W);
    ell(c, 0.45, -0.46, 0.25, 0.25, '#ffe93d', W * 0.6);
  },

  // frost
  frostbite(c) {
    snowflake(c, 0, 0, 0.84);
  },
  // A foe frozen solid in a block of ice.
  rime(c) {
    poly(c, [-0.72, -0.45, -0.25, -0.88, 0.8, -0.72, 0.82, 0.5, 0.35, 0.86, -0.7, 0.75], '#bdf4ff', W);
    ell(c, 0.02, 0.14, 0.4, 0.38, '#6a5a9a', W * 0.8);
    eyes(c, 0.02, 0.1, 0.16, 0.12, 0, 0.2, W * 0.5);
    stroke(c, [-0.55, -0.3, -0.55, 0.2], '#ffffff', 0.12);
    stroke(c, [-0.35, -0.64, 0.05, -0.68], '#ffffff', 0.12);
  },
  // Ice flying apart.
  shatter(c) {
    for (const [turn, far, fill] of [[0.2, 0.98, '#ffffff'], [1.45, 0.82, '#8fe0ff'], [2.6, 0.95, '#ffffff'], [3.75, 0.88, '#8fe0ff'], [5.0, 0.98, '#ffffff']]) {
      c.save();
      c.rotate(turn);
      poly(c, [0, -far, 0.24, -0.48, 0, -0.24, -0.2, -0.5], fill, W);
      c.restore();
    }
    star(c, 0, 0, 0.3, 0.12, 6, 0, '#ffffff', W * 0.6);
  },
  // Spikes of ice snapping out all round.
  coldsnap(c) {
    star(c, 0, 0, 0.98, 0.5, 8, -Math.PI / 2, '#ffffff', W);
    ell(c, 0, 0, 0.45, 0.45, '#3fb6f0', W);
    stroke(c, [-0.2, 0, 0.2, 0], '#ffffff', 0.12);
    stroke(c, [-0.1, -0.18, 0.1, 0.18], '#ffffff', 0.12);
    stroke(c, [0.1, -0.18, -0.1, 0.18], '#ffffff', 0.12);
  },
  // A winter moon over a drift.
  midwinter(c) {
    curve(c, [0.05, -0.92, -0.95, -0.75, -0.85, 0.15, -0.65, 0.75, 0.2, 0.55, -0.4, 0.35, -0.4, -0.15, -0.4, -0.65, 0.05, -0.92], '#fff3ad', W);
    snowflake(c, 0.42, -0.2, 0.46, 0.09);
    curve(c, [-0.9, 0.85, -0.45, 0.45, 0.05, 0.68, 0.5, 0.35, 0.9, 0.85, 0, 0.98, -0.9, 0.85], '#ffffff', W);
  },

  // spark
  static(c) {
    star(c, 0, 0, 0.95, 0.52, 9, 0.2, '#59e3ff', W);
    boltShape(c, 0, 0, 0.62);
  },
  // Lightning leaping from one to the next.
  conductor(c) {
    const zig = [-0.6, 0.55, -0.45, -0.05, -0.15, 0.1, 0, -0.58, 0.2, 0.02, 0.48, -0.1, 0.6, 0.55];
    line(c, zig, '#ffe93d', 0.14);
    for (const [x, y] of [[-0.6, 0.55], [0, -0.6], [0.6, 0.55]]) ell(c, x, y, 0.27, 0.27, '#59e3ff', W);
  },
  // A dash with lightning on its heels.
  stormstep(c) {
    boltShape(c, -0.45, 0.02, 0.82);
    poly(c, [0.02, -0.62, 0.4, -0.62, 0.95, 0, 0.4, 0.62, 0.02, 0.62, 0.5, 0], '#ffffff', W);
  },
  tempest(c) {
    boltShape(c, -0.42, 0.42, 0.45);
    boltShape(c, 0.45, 0.42, 0.45);
    cloud(c, [[-0.45, -0.3, 0.34], [0.05, -0.48, 0.46], [0.52, -0.26, 0.31]], '#dbe6ff');
    boltShape(c, 0, 0.32, 0.66);
  },

  // gale
  tailwind(c) {
    for (const [y, x0, x1] of [[-0.45, -0.7, 0.35], [0.05, -0.85, 0.55], [0.52, -0.6, 0.2]]) {
      tube(c, () => {
        c.moveTo(x0, y);
        c.lineTo(x1, y);
        c.arc(x1, y - 0.18, 0.18, Math.PI / 2, -Math.PI * 0.8, true);
      }, '#ffffff', 0.14, 0.16);
    }
  },
  secondwind(c) {
    poly(c, [-0.82, -0.62, -0.1, 0, -0.82, 0.62, -0.82, 0.26, -0.5, 0, -0.82, -0.26], '#ffffff', W);
    poly(c, [0.05, -0.62, 0.82, 0, 0.05, 0.62, 0.05, 0.26, 0.38, 0, 0.05, -0.26], '#ffcf2e', W);
  },
  slipstream(c) {
    tube(c, () => {
      c.moveTo(-0.75, 0.65);
      c.bezierCurveTo(0.3, 0.6, -0.55, -0.25, 0.25, -0.3);
    }, '#ffffff', 0.24, 0.2);
    ell(c, 0.52, -0.48, 0.32, 0.32, '#ffcf2e', W);
    ell(c, -0.62, 0.05, 0.13, 0.13, '#ffffff', W * 0.7);
    ell(c, 0.4, 0.45, 0.17, 0.17, '#ffffff', W * 0.7);
  },
  galestep(c) {
    curve(c, [-0.55, -0.7, -0.1, -0.7, -0.05, -0.65, 0, -0.05, 0.3, 0.05, 0.75, 0.15, 0.7, 0.55, 0, 0.6, -0.6, 0.55, -0.55, -0.7], '#c9803f', W);
    stroke(c, [-0.55, -0.42, -0.06, -0.42], '#ffcf2e', 0.16);
    for (const [x, y] of [[0.55, -0.55], [0.82, -0.15], [0.25, -0.75]]) sparkle(c, x, y, 0.22);
  },
  momentum(c) {
    stroke(c, [-0.85, 0.75, -0.2, 0.1], '#ffffff', 0.14);
    stroke(c, [-0.85, 0.3, -0.4, -0.15], '#ffffff', 0.14);
    stroke(c, [-0.4, 0.8, 0.05, 0.35], '#ffffff', 0.14);
    ell(c, 0.22, -0.2, 0.44, 0.44, '#ffcf2e', W);
    poly(c, [0.05, -0.02, 0.05, -0.5, 0.52, -0.5, 0.38, -0.36, 0.2, -0.02], '#ffffff', W * 0.8);
  },
  // A hooded figure and the fading double it left behind.
  afterimage(c) {
    const figure = (x, fill, ink, face) => {
      curve(c, [x - 0.45, 0.85, x - 0.45, -0.05, x, -0.05, x + 0.45, -0.05, x + 0.45, 0.85, x, 0.7, x - 0.45, 0.85], fill, W, ink);
      ell(c, x, -0.36, 0.38, 0.38, fill, W, ink);
      if (face) eyes(c, x + 0.04, -0.34, 0.15, 0.1, 0.4, 0, W * 0.5);
    };
    c.setLineDash([0.16, 0.16]);
    figure(-0.45, 'rgba(255,255,255,0.45)', '#ffffff', false);
    c.setLineDash([]);
    figure(0.3, '#2f63e0', INK, true);
  },

  // sky
  wings(c) {
    featherWing(c, -1);
    featherWing(c, 1);
    ell(c, 0, 0.18, 0.14, 0.2, '#ffcf2e', W);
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
    cloud(c, [[-0.45, 0.55, 0.3], [0.05, 0.45, 0.4], [0.5, 0.58, 0.27]], '#ffffff');
  },
  // Sharp feathers raining down.
  featherfall(c) {
    for (const [x, y, k] of [[-0.55, -0.12, 0.72], [0.55, -0.2, 0.72], [0.02, 0.18, 0.92]]) {
      c.save();
      c.translate(x, y);
      c.scale(k, k);
      c.rotate(0.22);
      curve(c, [0, 0.82, -0.45, 0.25, -0.3, -0.45, -0.18, -0.8, 0.08, -0.82, 0.42, -0.4, 0.32, 0.1, 0.25, 0.42, 0, 0.82], '#ffffff', W);
      stroke(c, [0, -0.62, 0, 0.82], '#2f8fd0', 0.1);
      c.restore();
    }
  },

  // heart
  stoutheart(c) {
    heartShape(c, 0, 0, 0.82, '#ff4d6d');
    poly(c, [-0.13, -0.33, 0.13, -0.33, 0.13, -0.1, 0.36, -0.1, 0.36, 0.16, 0.13, 0.16, 0.13, 0.39, -0.13, 0.39, -0.13, 0.16, -0.36, 0.16, -0.36, -0.1, -0.13, -0.1], '#ffffff', W * 0.7);
  },
  leech(c) {
    curve(c, [0, -0.88, 0.7, -0.05, 0.6, 0.35, 0.45, 0.82, 0, 0.82, -0.45, 0.82, -0.6, 0.35, -0.7, -0.05, 0, -0.88], '#e8235a', W);
    ell(c, -0.24, 0.2, 0.11, 0.2, '#ff9bb0', 0, INK, 0.35);
    poly(c, [0.05, 0.1, 0.18, 0.48, 0.3, 0.1], '#ffffff', W * 0.6);
  },
  aegis(c) {
    curve(c, [0, -0.85, 0.4, -0.6, 0.72, -0.58, 0.72, 0.45, 0, 0.9, -0.72, 0.45, -0.72, -0.58, -0.4, -0.6, 0, -0.85], '#59e3ff', W);
    curve(c, [0, -0.56, 0.25, -0.4, 0.45, -0.38, 0.45, 0.28, 0, 0.6, -0.45, 0.28, -0.45, -0.38, -0.25, -0.4, 0, -0.56], '#ffffff');
    star(c, 0, -0.02, 0.28, 0.12, 5, -Math.PI / 2, '#ffcf2e', W * 0.7);
  },
  // A shot bouncing off a mirror.
  mirror(c) {
    ell(c, 0.28, 0, 0.56, 0.82, '#ffcf2e', W);
    ell(c, 0.28, 0, 0.37, 0.62, '#dff8ff', W * 0.8);
    stroke(c, [0.2, -0.35, 0.45, -0.1], '#ffffff', 0.13);
    line(c, [-0.9, -0.7, -0.12, 0.02, -0.62, 0.5], '#ff3d6e', 0.13);
    arrowhead(c, -0.9, 0.77, Math.PI * 0.75, 0.38, '#ff3d6e');
  },
  // A heart under a halo.
  grace(c) {
    heartShape(c, 0, 0.24, 0.7, '#ffffff');
    heartShape(c, 0, 0.24, 0.34, '#ff4d6d', 0);
    tube(c, () => c.ellipse(0, -0.64, 0.55, 0.2, 0, 0, TAU), '#ffe93d', 0.13);
  },
  phoenix(c) {
    curve(c, [-0.45, 0.55, -0.85, -0.05, -0.35, -0.3, -0.45, -0.7, 0.2, -0.55, 0.45, -0.98, 0.9, -0.9, 0.92, -0.35, 0.55, -0.25, 0.75, 0.05, 0.2, 0.15, 0.25, 0.55, -0.45, 0.55], '#ff6a1f', W);
    curve(c, [-0.4, 0.45, -0.5, -0.1, 0.05, -0.35, 0.35, -0.75, 0.75, -0.78, 0.55, -0.4, 0.3, 0.2, -0.4, 0.45], '#ffd23f');
    stroke(c, [-0.8, 0.9, -0.2, 0.2, 0.55, -0.6], INK, 0.14);
    sparkle(c, 0.6, 0.55, 0.32, '#ffe93d');
  },

  // fang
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
    for (const [r, color] of [[0.6, '#ffffff'], [0.95, '#ffcf2e']]) ring(c, -0.38, 0.1, r, -0.8, 0.8, color, 0.12, 0.12);
  },
  // One hit, and a splinter off toward another.
  ricochet(c) {
    line(c, [-0.85, -0.62, -0.05, 0.55, 0.45, -0.2], '#ffffff', 0.15);
    arrowhead(c, 0.82, -0.75, -0.98, 0.46, '#ffcf2e');
    star(c, -0.05, 0.55, 0.42, 0.17, 6, 0.3, '#ffe93d', W);
  },
  // A cracked heart that will not stop.
  berserk(c) {
    flame(c, -0.56, -0.38, 0.44);
    flame(c, 0.56, -0.38, 0.44);
    heartShape(c, 0, 0.14, 0.78, '#d8173c');
    stroke(c, [0.08, -0.12, -0.13, 0.2, 0.1, 0.38, -0.04, 0.72], '#ffffff', 0.12);
    for (const s of [-1, 1]) stroke(c, [s * 0.56, -0.02, s * 0.22, 0.12], INK, 0.14);
  },
  glass(c) {
    curve(c, [0.6, -0.85, 0.85, 0.1, 0.05, 0.45, -0.4, 0.55, -0.45, 0.4, -0.65, -0.35, 0.6, -0.85], '#bdf4ff', W);
    stroke(c, [-0.68, 0.82, 0.4, -0.55], INK, W);
    stroke(c, [-0.3, -0.15, 0.02, -0.02, -0.02, 0.2, 0.35, 0.22], '#ffffff', 0.09);
    stroke(c, [0.02, -0.02, 0.3, -0.12], '#ffffff', 0.09);
  },
  sunforged(c) {
    star(c, 0, 0, 0.98, 0.6, 10, -Math.PI / 2, '#ffcf2e', W);
    ell(c, 0, 0, 0.55, 0.55, '#fff3ad', W);
    poly(c, [0, -0.82, 0.18, -0.55, 0.14, 0.2, -0.14, 0.2, -0.18, -0.55], '#ffffff', W);
    poly(c, [-0.42, 0.18, 0.42, 0.18, 0.42, 0.36, -0.42, 0.36], '#ff8a2a', W);
    poly(c, [-0.11, 0.36, 0.11, 0.36, 0.11, 0.72, -0.11, 0.72], '#c9803f', W);
  },

  // hoard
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
  // Motes circling.
  halo(c) {
    tube(c, () => c.arc(0, 0, 0.64, 0, TAU), '#ffffff', 0.07, 0.13);
    ell(c, 0, 0, 0.24, 0.24, '#2f63e0', W);
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 - Math.PI / 2;
      moteShape(c, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.42, W * 0.9);
    }
  },
  // A fat clasp purse.
  purse(c) {
    curve(c, [-0.55, -0.35, -1.1, 0.35, -0.7, 0.72, -0.45, 0.9, 0, 0.9, 0.45, 0.9, 0.7, 0.72, 1.1, 0.35, 0.55, -0.35, 0, -0.45, -0.55, -0.35], '#d8467a', W);
    line(c, [-0.55, -0.34, 0, -0.42, 0.55, -0.34], '#ffcf2e', 0.13);
    for (const s of [-1, 1]) ell(c, s * 0.14, -0.66, 0.15, 0.15, '#ffcf2e', W);
    moteShape(c, 0, 0.28, 0.42, W * 0.8);
  },
  // Four leaves.
  leaf(c) {
    stroke(c, [0, 0, 0.12, 0.55, 0.42, 0.9], INK, 0.2);
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(0, -0.08);
      c.rotate((i * TAU) / 4 + Math.PI / 4);
      heartShape(c, 0, -0.47, 0.44, '#4fc94a');
      stroke(c, [0, -0.1, 0, -0.42], '#c6f46a', 0.09);
      c.restore();
    }
  },

  // friend
  sprite(c) {
    for (const s of [-1, 1]) ell(c, s * 0.62, 0.05, 0.34, 0.21, '#dff8ff', W, INK, s * -0.6);
    star(c, 0, -0.45, 0.55, 0.3, 9, -Math.PI / 2, '#d65cf0', W);
    ell(c, 0, 0.24, 0.45, 0.47, '#7ed957', W);
    eyes(c, 0, 0.14, 0.18, 0.14, 0, 0.3, W * 0.5);
    arc(c, 0, 0.36, 0.14, 0.4, 2.7, INK, 0.08);
  },
  pup(c) {
    for (const s of [-1, 1]) ell(c, s * 0.66, -0.18, 0.24, 0.48, '#9fc4f0', W, INK, s * -0.45);
    cloud(c, [[-0.35, -0.15, 0.36], [0.35, -0.15, 0.36], [0, -0.38, 0.42], [-0.3, 0.3, 0.38], [0.3, 0.3, 0.38], [0, 0.2, 0.45]], '#ffffff');
    for (const s of [-1, 1]) ell(c, s * 0.24, -0.08, 0.09, 0.12, INK);
    ell(c, 0, 0.22, 0.15, 0.11, INK);
    curve(c, [-0.13, 0.42, 0, 0.82, 0.13, 0.42, 0, 0.48, -0.13, 0.42], '#ff6b9a', W * 0.6);
  },
  hive(c) {
    for (const [y, rx] of [[-0.45, 0.34], [-0.14, 0.52], [0.2, 0.65], [0.56, 0.6]]) ell(c, -0.15, y, rx, 0.23, '#ffc93d', W);
    ell(c, -0.15, 0.48, 0.17, 0.2, INK);
    ell(c, 0.55, -0.62, 0.17, 0.22, '#dff8ff', W * 0.8, INK, 0.5);
    ell(c, 0.6, -0.36, 0.34, 0.25, '#ffe93d', W);
    stroke(c, [0.55, -0.57, 0.52, -0.17], INK, 0.1);
    stroke(c, [0.73, -0.54, 0.72, -0.2], INK, 0.1);
  },

  // song
  overcharge(c) {
    poly(c, [-0.2, -0.92, 0.2, -0.92, 0.2, -0.72, -0.2, -0.72], '#c3cde0', W);
    c.beginPath();
    c.roundRect(-0.55, -0.72, 1.1, 1.62, 0.2);
    paint(c, '#ffffff', W);
    poly(c, [-0.4, 0.05, 0.4, 0.05, 0.4, 0.74, -0.4, 0.74], '#5fe06a');
    boltShape(c, 0, 0.05, 0.66);
  },
  // An anchor: nothing shifts you.
  unshaken(c) {
    tube(c, () => {
      c.arc(0, -0.62, 0.2, Math.PI / 2, Math.PI / 2 + TAU);
      c.lineTo(0, 0.7);
      c.moveTo(-0.38, -0.18);
      c.lineTo(0.38, -0.18);
      c.moveTo(0.72, 0.18);
      c.arc(0, 0.06, 0.68, 0.18, Math.PI - 0.18);
    }, '#ffffff', 0.17);
    for (const s of [-1, 1]) arrowhead(c, s * 0.74, -0.02, -Math.PI / 2 + s * 0.25, 0.34, '#ffffff');
  },
  // Once more: a note inside a turning arrow.
  encore(c) {
    ring(c, 0, 0, 0.74, -0.2, 4.6, '#ffcf2e', 0.15);
    arrowhead(c, Math.cos(5.15) * 0.74, Math.sin(5.15) * 0.74, 5.15 + Math.PI / 2, 0.42, '#ffcf2e');
    note(c, -0.14, 0.26, 0.52, '#ffffff');
  },
  // Notes climbing, louder and louder.
  crescendo(c) {
    note(c, -0.68, 0.64, 0.42, '#ffffff');
    note(c, -0.14, 0.46, 0.6, '#ffcf2e');
    note(c, 0.48, 0.28, 0.82, '#ff6ba8');
  },
};

// One emblem for each family.
const FAMILY_GLYPHS = {
  ember: (c) => flame(c, 0, 0, 0.95),
  frost: (c) => snowflake(c, 0, 0, 0.86, 0.15),
  spark: (c) => boltShape(c, 0, 0, 0.95),
  gale(c) {
    tube(c, () => {
      c.arc(0.02, 0.05, 0.2, 2.2, -0.3 + TAU);
      c.arc(0, 0, 0.45, 0.1, Math.PI * 1.25);
      c.arc(0.06, -0.02, 0.76, Math.PI * 1.25, TAU + 0.35);
    }, '#ffffff', 0.17);
  },
  sky(c) {
    featherWing(c, -1);
    featherWing(c, 1);
    cloud(c, [[-0.28, 0.42, 0.25], [0.05, 0.3, 0.34], [0.36, 0.45, 0.22]], '#ffffff');
  },
  heart(c) {
    heartShape(c, 0, 0.04, 0.86, '#ff4266');
    ell(c, -0.4, -0.3, 0.17, 0.12, '#ffb3c2', 0, INK, -0.7);
  },
  fang(c) {
    for (const s of [-1, 1]) curve(c, [s * 0.14, -0.55, s * 0.8, -0.6, s * 0.72, -0.1, s * 0.62, 0.5, s * 0.34, 0.9, s * 0.38, 0.3, s * 0.14, -0.55], '#ffffff', W);
    curve(c, [-0.86, -0.5, 0, -0.98, 0.86, -0.5, 0, -0.55, -0.86, -0.5], '#ff5f7e', W);
  },
  hoard(c) {
    moteShape(c, -0.5, 0.42, 0.48);
    moteShape(c, 0.5, 0.42, 0.48);
    moteShape(c, 0, -0.25, 0.72);
  },
  // A paw print.
  friend(c) {
    for (const [x, y, rot] of [[-0.66, -0.1, -0.5], [-0.25, -0.57, -0.15], [0.25, -0.57, 0.15], [0.66, -0.1, 0.5]]) ell(c, x, y, 0.19, 0.25, '#ffffff', W, INK, rot);
    curve(c, [0, -0.08, 0.45, -0.02, 0.6, 0.45, 0.62, 0.9, 0.2, 0.75, 0, 0.66, -0.2, 0.75, -0.62, 0.9, -0.6, 0.45, -0.45, -0.02, 0, -0.08], '#ffffff', W);
  },
  song(c) {
    line(c, [-0.28, 0.5, -0.28, -0.55, 0.66, -0.78, 0.66, 0.27], '#ffffff', 0.17);
    ell(c, -0.5, 0.55, 0.32, 0.25, '#ffffff', W, INK, -0.35);
    ell(c, 0.44, 0.32, 0.32, 0.25, '#ffffff', W, INK, -0.35);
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
  // Crossed weapons: two blades, hilts down.
  arms(c) {
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      c.rotate(Math.PI / 4);
      poly(c, [0, -1.1, 0.19, -0.82, 0.19, 0.34, -0.19, 0.34, -0.19, -0.82], '#ffffff', W);
      stroke(c, [0, -0.75, 0, 0.2], '#a9bcdc', 0.08);
      line(c, [0, 0.45, 0, 0.82], '#c9803f', 0.14);
      line(c, [-0.33, 0.4, 0.33, 0.4], '#59e3ff', 0.13);
      ell(c, 0, 0.93, 0.15, 0.15, '#59e3ff', W);
      c.restore();
    }
  },
};

const ISLE_GLYPHS = {
  // A tent with someone asleep near it.
  camps(c) {
    poly(c, [-0.92, 0.72, -0.25, -0.5, 0.42, 0.72], '#ff8a4a', W);
    poly(c, [-0.5, 0.72, -0.25, 0.02, 0, 0.72], '#4a2a5a', W * 0.7);
    line(c, [-0.25, -0.5, -0.25, -0.82], '#c9803f', 0.08);
    poly(c, [-0.25, -0.92, 0.12, -0.8, -0.25, -0.66], '#ffe93d', W * 0.8);
    for (const [x, y, s] of [[0.3, -0.12, 0.17], [0.62, -0.58, 0.24]]) line(c, [x - s, y - s, x + s, y - s, x - s, y + s, x + s, y + s], '#ffffff', 0.1);
  },
  elite(c) {
    for (const s of [-1, 1]) curve(c, [s * 0.35, -0.42, s * 1.05, -0.4, s * 0.85, -0.95, s * 0.65, -0.6, s * 0.15, -0.6], '#ffeac2', W);
    curve(c, [-0.62, 0, -0.62, -0.7, 0, -0.68, 0.62, -0.7, 0.62, 0, 0.55, 0.45, 0.3, 0.5, 0.25, 0.85, 0, 0.85, -0.25, 0.85, -0.3, 0.5, -0.55, 0.45, -0.62, 0], '#ff5f5f', W);
    poly(c, [-0.45, -0.2, -0.08, -0.02, -0.18, 0.2, -0.42, 0.14], INK);
    poly(c, [0.45, -0.2, 0.08, -0.02, 0.18, 0.2, 0.42, 0.14], INK);
    for (const x of [-0.16, 0.02]) stroke(c, [x + 0.07, 0.5, x + 0.07, 0.75], INK, 0.07);
  },
  // Arrows closing in from all sides.
  ambush(c) {
    for (let i = 0; i < 4; i++) {
      c.save();
      c.rotate((i * TAU) / 4 + Math.PI / 4);
      poly(c, [-0.16, -1.08, 0.16, -1.08, 0.16, -0.68, 0.38, -0.68, 0, -0.28, -0.38, -0.68, -0.16, -0.68], '#ffffff', W);
      c.restore();
    }
    ell(c, 0, 0, 0.19, 0.19, '#ffe93d', W);
  },
  // An island cracking in two.
  crumble(c) {
    for (const s of [-1, 1]) {
      c.save();
      c.translate(s * 0.11, s > 0 ? 0.12 : -0.04);
      c.rotate(s * 0.11);
      poly(c, [s * 0.92, -0.3, 0, -0.3, s * 0.2, 0, 0, 0.22, s * 0.13, 0.5, s * 0.36, 0.34, s * 0.66, 0.32], '#a4634f', W);
      poly(c, [s * 0.98, -0.36, s * 0.02, -0.36, s * 0.14, -0.1, s * 0.9, -0.08], '#8fd44f', W);
      c.restore();
    }
    for (const [x, y, r] of [[-0.3, 0.72, 0.13], [0.12, 0.84, 0.1]]) ell(c, x, y, r, r, '#c98a5c', W);
    line(c, [-0.55, -0.45, -0.55, -0.72], '#c9803f', 0.08);
    ell(c, -0.55, -0.74, 0.2, 0.2, '#ff8fb0', W);
  },
  // A stopwatch.
  gauntlet(c) {
    line(c, [0, -0.62, 0, -0.84], '#c3cde0', 0.16);
    ell(c, 0, -0.9, 0.22, 0.11, '#ffcf2e', W);
    line(c, [0.5, -0.45, 0.66, -0.62], '#ffcf2e', 0.12);
    ell(c, 0, 0.16, 0.76, 0.76, '#ffcf2e', W);
    ell(c, 0, 0.16, 0.55, 0.55, '#ffffff', W * 0.8);
    poly(c, [0, 0.16, 0, -0.33, 0.25, -0.26, 0.42, -0.08], '#ff5f7e');
    stroke(c, [0, -0.24, 0, 0.16, 0.28, 0.34], INK, 0.12);
  },
  // A balance.
  trial(c) {
    line(c, [0, -0.66, 0, 0.74], '#ffcf2e', 0.15);
    line(c, [-0.42, 0.8, 0.42, 0.8], '#ffcf2e', 0.14);
    line(c, [-0.66, -0.42, 0.66, -0.64], '#ffcf2e', 0.13);
    ell(c, 0, -0.56, 0.17, 0.17, '#ff3d6e', W);
    for (const [x, y] of [[-0.66, -0.42], [0.66, -0.64]]) {
      stroke(c, [x - 0.26, y + 0.62, x, y, x + 0.26, y + 0.62], INK, 0.08);
      curve(c, [x - 0.33, y + 0.6, x, y + 1.1, x + 0.33, y + 0.6, x, y + 0.6, x - 0.33, y + 0.6], '#ffffff', W);
    }
  },
  // Eyes in a cave mouth.
  lair(c) {
    curve(c, [-0.95, 0.75, -0.95, 0, -0.55, -0.3, -0.45, -0.85, 0.05, -0.75, 0.5, -0.9, 0.62, -0.35, 0.98, -0.05, 0.95, 0.75, 0, 0.85, -0.95, 0.75], '#b9a0b0', W);
    curve(c, [-0.65, 0.76, -0.6, -0.42, 0, -0.45, 0.6, -0.42, 0.65, 0.76, 0, 0.82, -0.65, 0.76], '#1c0f30', W);
    for (const s of [-1, 1]) curve(c, [s * 0.09, 0.19, s * 0.22, -0.08, s * 0.47, -0.02, s * 0.38, 0.27, s * 0.09, 0.19], '#ffe93d');
    for (const x of [-0.3, 0, 0.3]) poly(c, [x - 0.1, -0.26, x + 0.1, -0.26, x, 0], '#ffffff', W * 0.5);
  },
  // A chest behind bars.
  vault(c) {
    curve(c, [-0.66, -0.02, -0.62, -0.55, 0, -0.55, 0.62, -0.55, 0.66, -0.02, 0, -0.02, -0.66, -0.02], '#e0803a', W);
    poly(c, [-0.66, -0.02, 0.66, -0.02, 0.66, 0.66, -0.66, 0.66], '#c9602a', W);
    stroke(c, [-0.62, 0.06, 0.62, 0.06], '#ffcf2e', 0.13);
    ell(c, 0, 0.14, 0.16, 0.18, '#fff3ad', W * 0.8);
    for (const x of [-0.46, 0.46]) line(c, [x, -0.82, x, 0.86], '#dbe6ff', 0.09, 0.15);
    for (const y of [-0.82, 0.86]) line(c, [-0.8, y, 0.8, y], '#dbe6ff', 0.11, 0.15);
  },
  // A candle on a stone altar.
  shrine(c) {
    poly(c, [-0.82, 0.42, 0.82, 0.42, 0.82, 0.62, -0.82, 0.62], '#e8ddff', W);
    poly(c, [-0.6, 0.62, 0.6, 0.62, 0.7, 0.9, -0.7, 0.9], '#b0a0d8', W);
    poly(c, [-0.2, -0.22, 0.2, -0.22, 0.2, 0.42, -0.2, 0.42], '#fff3dc', W);
    stroke(c, [0.08, -0.18, 0.08, 0.08], '#e8cfa8', 0.1);
    flame(c, 0, -0.58, 0.34);
    for (const s of [-1, 1]) sparkle(c, s * 0.62, -0.12, 0.25, '#ffe93d');
  },
  peddler(c) {
    curve(c, [-0.28, -0.4, -0.95, 0.2, -0.65, 0.65, -0.45, 0.85, 0, 0.82, 0.45, 0.85, 0.65, 0.65, 0.95, 0.2, 0.28, -0.4], '#c9803f', W);
    poly(c, [-0.28, -0.4, -0.5, -0.82, -0.12, -0.66, 0, -0.85, 0.14, -0.66, 0.5, -0.82, 0.28, -0.4], '#e0a05a', W);
    stroke(c, [-0.3, -0.4, 0.3, -0.4], '#ff3d8b', 0.14);
    moteShape(c, 0, 0.22, 0.45, W * 0.8);
  },
  boss(c) {
    poly(c, [-0.8, 0.55, -0.9, -0.55, -0.38, -0.05, 0, -0.82, 0.38, -0.05, 0.9, -0.55, 0.8, 0.55], '#ffc93d', W);
    poly(c, [-0.8, 0.4, 0.8, 0.4, 0.8, 0.66, -0.8, 0.66], '#ff9d1f', W);
    ell(c, 0, 0.12, 0.17, 0.2, '#ff3d6e', W * 0.7);
    for (const [x, y] of [[-0.9, -0.55], [0, -0.82], [0.9, -0.55]]) ell(c, x, y, 0.13, 0.13, '#ffffff', W * 0.8);
  },
};

const BARGAIN_GLYPHS = {
  // A bone snapped in two.
  brittle(c) {
    for (const s of [-1, 1]) {
      c.save();
      c.rotate(-Math.PI / 4);
      c.translate(s * 0.05, s * 0.08);
      c.rotate(s * 0.13);
      for (const y of [-0.21, 0.21]) ell(c, s * 0.82, y, 0.25, 0.25, '#fff3dc', W * 1.7);
      poly(c, [s * 0.8, -0.18, s * 0.08, -0.18, s * 0.2, -0.04, s * 0.02, 0.06, s * 0.1, 0.18, s * 0.8, 0.18], '#fff3dc', W);
      for (const y of [-0.21, 0.21]) ell(c, s * 0.82, y, 0.25, 0.25, '#fff3dc');
      c.restore();
    }
    sparkle(c, -0.45, -0.48, 0.34, '#ffe93d');
    sparkle(c, 0.5, 0.46, 0.28, '#ffe93d');
  },
  // A great toothy maw.
  hunger(c) {
    ell(c, 0, 0.02, 0.92, 0.82, '#c04ae0', W);
    ell(c, 0, 0.08, 0.68, 0.56, '#3a0f3a', W);
    ell(c, 0, 0.44, 0.34, 0.17, '#ff5f9a');
    for (const x of [-0.42, -0.14, 0.14, 0.42]) poly(c, [x - 0.14, -0.4, x + 0.14, -0.4, x, -0.06], '#ffffff', W * 0.6);
    for (const x of [-0.3, 0.3]) poly(c, [x - 0.13, 0.55, x + 0.13, 0.55, x, 0.26], '#ffffff', W * 0.6);
  },
  // Too many little ones.
  swarm(c) {
    for (const [x, y, k] of [[-0.46, -0.36, 0.38], [0.5, -0.3, 0.38], [0, 0.34, 0.52]]) {
      for (const s of [-1, 1]) {
        stroke(c, [x + s * k * 0.3, y - k * 0.6, x + s * k * 0.75, y - k * 1.35], INK, 0.09);
        ell(c, x + s * k * 0.75, y - k * 1.35, 0.09, 0.09, '#ffd23f', W * 0.6);
      }
      ell(c, x, y, k, k * 0.9, '#ff5f7e', W);
      eyes(c, x, y, k * 0.34, k * 0.27, 0, 0.3, W * 0.5);
    }
  },
  // A thermometer about to burst.
  fever(c) {
    tube(c, () => {
      c.moveTo(-0.2, 0.42);
      c.lineTo(-0.2, -0.62);
    }, '#ffffff', 0.34, 0.2);
    ell(c, -0.2, 0.52, 0.4, 0.4, '#ffffff', W);
    ell(c, -0.2, 0.52, 0.24, 0.24, '#ff3d4f');
    stroke(c, [-0.2, 0.5, -0.2, -0.55], '#ff3d4f', 0.17);
    for (const y of [-0.45, -0.15, 0.15]) stroke(c, [0.1, y, 0.28, y], '#ffffff', 0.09);
    flame(c, 0.6, -0.28, 0.42);
  },
  // Cracked earth under a hard sun.
  dryspell(c) {
    star(c, 0, -0.4, 0.6, 0.38, 10, 0, '#ff8a2a', W);
    ell(c, 0, -0.4, 0.3, 0.3, '#ffe93d', W * 0.6);
    curve(c, [-0.95, 0.45, -0.6, 0.18, 0, 0.2, 0.6, 0.18, 0.95, 0.45, 0.8, 0.9, 0, 0.88, -0.8, 0.9, -0.95, 0.45], '#d8a060', W);
    stroke(c, [-0.3, 0.22, -0.15, 0.5, -0.35, 0.68, -0.25, 0.86], INK, 0.09);
    stroke(c, [-0.15, 0.5, 0.2, 0.58, 0.3, 0.86], INK, 0.09);
    stroke(c, [0.2, 0.58, 0.52, 0.42, 0.85, 0.52], INK, 0.09);
  },
  // A mote on a ball and chain.
  debt(c) {
    chain(c, [0.3, -0.05, 0.5, -0.3, 0.55, -0.62]);
    ell(c, 0.4, -0.76, 0.2, 0.2, null, 0.22);
    ell(c, 0.4, -0.76, 0.2, 0.2, null, 0.1, '#c3cde0');
    ell(c, -0.14, 0.3, 0.64, 0.64, '#8492ad', W);
    moteShape(c, -0.14, 0.3, 0.45, W * 0.8);
  },
  // An ear that hears the thunder, and is heard.
  thunder(c) {
    curve(c, [-0.55, 0.3, -1.0, -0.2, -0.75, -0.65, -0.4, -1.0, 0.1, -0.8, 0.55, -0.55, 0.4, -0.05, 0.3, 0.2, 0.05, 0.4, -0.05, 0.85, -0.38, 0.78, -0.62, 0.68, -0.55, 0.3], '#ffd3ac', W);
    stroke(c, [-0.55, -0.2, -0.45, -0.6, -0.05, -0.6, 0.15, -0.45, 0.08, -0.15, -0.25, 0.05, -0.28, 0.32], '#a85f5a', 0.11);
    boltShape(c, 0.52, 0.22, 0.68);
  },
};

// The peddler's cart, rattled about.
function cart(c) {
  c.save();
  c.rotate(-0.16);
  for (const [x, color] of [[-0.3, '#ff6ba8'], [0.08, '#59e3ff'], [0.42, '#8fe06a']]) ell(c, x, -0.35 - Math.abs(x) * 0.15, 0.22, 0.24, color, W);
  poly(c, [-0.66, -0.22, 0.68, -0.22, 0.52, 0.42, -0.5, 0.42], '#c9803f', W);
  stroke(c, [-0.55, 0.06, 0.56, 0.06], '#8a4a2b', 0.09);
  line(c, [0.62, -0.18, 0.9, -0.42], '#e0a05a', 0.11);
  for (const x of [-0.34, 0.34]) {
    ell(c, x, 0.55, 0.24, 0.24, '#8492ad', W);
    ell(c, x, 0.55, 0.07, 0.07, INK);
  }
  c.restore();
  for (const s of [-1, 1]) {
    arc(c, 0, 0.05, 0.98, s > 0 ? -0.75 : Math.PI + 0.25, s > 0 ? -0.25 : Math.PI + 0.75, '#ffffff', 0.1);
    arc(c, 0, 0.05, 0.98, s > 0 ? 0.4 : Math.PI - 0.7, s > 0 ? 0.7 : Math.PI - 0.4, '#ffffff', 0.1);
  }
}

const SHOP_GLYPHS = { heart: loaf, charm: charmStar, hone: whetstone, restock: cart };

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
    tube(c, () => {
      c.arc(0, -0.26, 0.36, Math.PI, Math.PI * 2.3);
      c.quadraticCurveTo(0, 0.05, 0, 0.26);
    }, '#ffffff', 0.22, 0.2);
    ell(c, 0, 0.68, 0.16, 0.16, '#ffffff', W);
  },
  pause(c) {
    for (const x of [-0.38, 0.38]) stroke(c, [x, -0.55, x, 0.55], INK, 0.48);
    for (const x of [-0.38, 0.38]) stroke(c, [x, -0.55, x, 0.55], '#ffffff', 0.28);
  },
  sound(c) {
    poly(c, [-0.85, -0.3, -0.45, -0.3, 0, -0.72, 0, 0.72, -0.45, 0.3, -0.85, 0.3], '#ffffff', W);
    for (const r of [0.42, 0.78]) ring(c, 0.05, 0, r, -0.85, 0.85, '#ffffff', 0.14, 0.16);
  },
  muted(c) {
    poly(c, [-0.85, -0.3, -0.45, -0.3, 0, -0.72, 0, 0.72, -0.45, 0.3, -0.85, 0.3], '#ffffff', W);
    line(c, [0.28, -0.3, 0.86, 0.3], '#ff6b81', 0.17, 0.17);
    line(c, [0.86, -0.3, 0.28, 0.3], '#ff6b81', 0.17, 0.17);
  },
  // The currency banked between runs.
  feather(c) {
    curve(c, [-0.5, 0.55, -0.85, -0.2, -0.1, -0.6, 0.35, -1.0, 0.92, -0.92, 0.98, -0.35, 0.65, 0, 0.55, 0.1, 0.32, 0.12, 0.5, 0.25, 0.28, 0.4, 0, 0.66, -0.5, 0.55], '#ffd93d', 0.13);
    curve(c, [-0.4, 0.42, -0.5, -0.2, 0.1, -0.48, 0.5, -0.8, 0.78, -0.75, 0.2, -0.3, -0.4, 0.42], '#fffbe0');
    stroke(c, [-0.88, 0.92, -0.42, 0.45, 0.55, -0.55], INK, 0.14);
  },
  surge(c) {
    star(c, 0, 0, 1, 0.56, 8, -Math.PI / 2, '#ff4d8d', W);
    boltShape(c, 0, 0, 0.76);
  },
  // Three curling wind lines.
  flow(c) {
    for (const [y, x0, x1, up] of [[-0.3, -0.82, 0.28, true], [0.1, -0.92, 0.66, true], [0.5, -0.66, 0.16, false]]) {
      const r = 0.23;
      tube(c, () => {
        c.moveTo(x0, y);
        c.lineTo(x1, y);
        if (up) c.arc(x1, y - r, r, Math.PI / 2, -Math.PI * 0.85, true);
        else c.arc(x1, y + r, r, -Math.PI / 2, Math.PI * 0.85);
      }, '#ffffff', 0.13, 0.16);
    }
  },
  clock(c) {
    line(c, [0, -0.6, 0, -0.82], '#ffffff', 0.16, 0.18);
    ell(c, 0, -0.86, 0.22, 0.11, '#ffcf2e', W);
    line(c, [0.55, -0.47, 0.68, -0.61], '#ffcf2e', 0.1, 0.18);
    ell(c, 0, 0.14, 0.76, 0.76, '#ffffff', 0.14);
    stroke(c, [0, -0.3, 0, 0.14, 0.33, 0.33], INK, 0.16);
  },
  // A small red warning flame, for danger pips.
  danger(c) {
    curve(c, [0, -0.95, 0.2, -0.45, 0.6, -0.05, 0.9, 0.45, 0.5, 0.75, 0.3, 0.95, 0, 0.93, -0.3, 0.95, -0.5, 0.75, -0.9, 0.45, -0.6, -0.05, -0.2, -0.45, 0, -0.95], '#ff3d4f', 0.14);
    curve(c, [0, -0.05, 0.38, 0.42, 0.22, 0.62, 0, 0.8, -0.22, 0.62, -0.38, 0.42, 0, -0.05], '#ffc93d');
  },
  // Two arrows circling: draw again.
  reroll(c) {
    for (const turn of [0, Math.PI]) {
      c.save();
      c.rotate(turn);
      ring(c, 0, 0, 0.62, Math.PI * 1.02, Math.PI * 1.67, '#ffffff', 0.19, 0.19);
      arrowhead(c, Math.cos(-0.12 * Math.PI) * 0.66, Math.sin(-0.12 * Math.PI) * 0.66, 0.34 * Math.PI, 0.5, '#ffffff');
      c.restore();
    }
  },
  // A mote split in two, shedding bits.
  scrap(c) {
    for (const [s, p] of [
      [-1, [0, -0.95, 0.12, -0.42, -0.1, -0.08, 0.14, 0.24, -0.04, 0.5, 0, 0.95, -0.28, 0.28, -0.8, 0, -0.28, -0.28]],
      [1, [0, -0.95, 0.12, -0.42, -0.1, -0.08, 0.14, 0.24, -0.04, 0.5, 0, 0.95, 0.28, 0.28, 0.8, 0, 0.28, -0.28]],
    ]) {
      c.save();
      c.translate(s * 0.18, s * 0.05);
      c.rotate(s * 0.18);
      poly(c, p, '#ffd12e', 0.13);
      c.restore();
    }
    for (const [x, y] of [[-0.72, -0.62], [0.74, 0.64]]) moteShape(c, x, y, 0.27, W * 0.7);
  },
  // Two arrows trading places.
  swap(c) {
    line(c, [-0.75, -0.4, 0.3, -0.4], '#ffffff', 0.19, 0.19);
    arrowhead(c, 0.92, -0.4, 0, 0.48, '#ffffff');
    line(c, [0.75, 0.42, -0.3, 0.42], '#ffcf2e', 0.19, 0.19);
    arrowhead(c, -0.92, 0.42, Math.PI, 0.48, '#ffcf2e');
  },
  lock(c) {
    tube(c, () => {
      c.moveTo(-0.38, 0.05);
      c.lineTo(-0.38, -0.36);
      c.arc(0, -0.36, 0.38, Math.PI, TAU);
      c.lineTo(0.38, 0.05);
    }, '#dbe6ff', 0.2, 0.2);
    c.beginPath();
    c.roundRect(-0.66, -0.12, 1.32, 0.98, 0.2);
    paint(c, '#ffcf2e', W);
    ell(c, 0, 0.26, 0.15, 0.15, INK);
    stroke(c, [0, 0.3, 0, 0.55], INK, 0.14);
  },
  check(c) {
    line(c, [-0.68, 0.04, -0.2, 0.52, 0.72, -0.48], '#7fe85a', 0.3, 0.24);
  },
};

// Badge colours say what sort of thing this is at a glance.
const CHARM_BADGES = {
  ember: ['#ffb25c', '#e0481f'], frost: ['#a8e6ff', '#3a86d8'], spark: ['#fff07a', '#e0a010'], gale: ['#7ff0d0', '#1a9080'],
  sky: ['#bcd6ff', '#5a74e0'], heart: ['#ffa8bc', '#d83a68'], fang: ['#ff8a70', '#b02a3a'], hoard: ['#ffdc6a', '#c07818'],
  friend: ['#b8ee80', '#3f9a3a'], song: ['#d9b0ff', '#6a32b8'],
};
const REWARD_BADGES = {
  charm: ['#c58bff', '#6a32b8'], pick: ['#ff9bd8', '#b8338c'], hone: ['#7cc8ff', '#3a6fe0'], feast: ['#8fe06a', '#2e9a4e'],
  arms: ['#ffd45c', '#f0782a'],
};
const ISLE_BADGES = {
  camps: ['#a8e07a', '#3f8a4a'], elite: ['#ffb45c', '#d85a1f'], ambush: ['#ff8a70', '#b02a3a'], crumble: ['#bfe6ff', '#5a8ad0'],
  gauntlet: ['#8fd8ff', '#2f6fd0'], trial: ['#ff9bd8', '#8a2fb8'], lair: ['#d05a70', '#5a1838'], vault: ['#ffe07a', '#b8781a'],
  shrine: ['#a58bff', '#3a2080'], peddler: ['#35d6c0', '#12877f'], boss: ['#8a5ad6', '#2e1b47'],
};
const WEAPON_BADGE = ['#ffd45c', '#f0782a'];
const EVOLVED_BADGE = ['#ffdf4a', '#e0208c'];
const BARGAIN_BADGE = ['#7a4ab0', '#24103c'];
const SHOP_BADGES = { heart: REWARD_BADGES.feast, charm: REWARD_BADGES.charm, hone: REWARD_BADGES.hone, restock: ISLE_BADGES.peddler };

const BADGED = {
  weapon: [WEAPON_GLYPHS, () => WEAPON_BADGE],
  evolved: [EVOLVED_GLYPHS, () => EVOLVED_BADGE],
  charm: [CHARM_GLYPHS, (id) => CHARM_BADGES[CHARMS[id]?.family]],
  family: [FAMILY_GLYPHS, (id) => CHARM_BADGES[id]],
  reward: [REWARD_GLYPHS, (id) => REWARD_BADGES[id]],
  isle: [ISLE_GLYPHS, (id) => ISLE_BADGES[id]],
  bargain: [BARGAIN_GLYPHS, () => BARGAIN_BADGE],
  shop: [SHOP_GLYPHS, (id) => SHOP_BADGES[id]],
};

// Each creature inside its badge: [size, nudge x, nudge y], so that its whole silhouette is framed.
const CREATURE_FIT = {
  mite: [0.64, 0, 0.13], spitter: [0.62, -0.02, -0.11], puff: [0.57, -0.01, 0.11], ram: [0.68, 0, -0.07], gull: [0.51, 0, 0.02],
  splitter: [0.68, 0, -0.01], mole: [0.59, 0, -0.04], lobber: [0.68, 0, 0.25], wisp: [0.57, 0.13, -0.01], shellback: [0.68, 0, -0.03],
  coil: [0.6, 0, 0.13], drum: [0.62, 0, 0.01], shade: [0.53, 0, -0.03], gazer: [0.61, -0.03, -0.04], splitling: [0.68, 0, 0.03],
  roc: [0.34, 0, 0.03], stag: [0.35, 0, -0.1], thunderhead: [0.51, -0.01, 0], twins: [0.5, 0.14, 0.08], crown: [0.44, 0.05, 0.08],
  moth: [0.41, 0, -0.11], queen: [0.55, 0, 0.15], anvil: [0.5, 0.16, -0.01], wraith: [0.5, 0, -0.04],
};

function badge(c, [top, bottom], burst) {
  const g = c.createLinearGradient(0, -1, 0, 1);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  c.beginPath();
  c.roundRect(-0.96, -0.96, 1.92, 1.92, 0.5);
  c.fillStyle = g;
  c.fill();
  if (burst) {
    // A sunburst behind, clipped to the badge.
    c.save();
    c.clip();
    c.fillStyle = 'rgba(255,250,200,0.55)';
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 1.6, a - 0.12, a + 0.12);
      c.fill();
    }
    c.restore();
    c.beginPath();
    c.roundRect(-0.96, -0.96, 1.92, 1.92, 0.5);
  }
  c.lineWidth = 0.08;
  c.strokeStyle = INK;
  c.stroke();
  if (burst) {
    c.beginPath();
    c.roundRect(-0.87, -0.87, 1.74, 1.74, 0.42);
    c.lineWidth = 0.07;
    c.strokeStyle = '#ffe98a';
    c.stroke();
  }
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
  setTint(null);
  if (kind === 'creature' && CREATURE_ART[id]) {
    badge(c, ['#d8f4ff', '#86c5f0']);
    const [fit, dx, dy] = CREATURE_FIT[id] ?? [0.6, 0, 0];
    c.translate(dx, dy);
    drawCreature(c, id, fit, 0.4, 0, id === 'gull' || id === 'roc' ? -1 : 1, 'chase', 1, 0.07);
  } else {
    let glyph;
    let scale = 0.72;
    if (kind === 'ui') {
      glyph = UI_GLYPHS[id];
      scale = 0.92;
    } else if (kind === 'surge') {
      glyph = SURGE_GLYPHS[id];
      scale = 0.9;
    } else if (BADGED[kind]) {
      const [glyphs, colors] = BADGED[kind];
      badge(c, colors(id) ?? CHARM_BADGES.gale, kind === 'evolved');
      glyph = glyphs[id];
      if (kind === 'evolved') scale = 0.76;
    }
    c.scale(scale, scale);
    (glyph ?? UI_GLYPHS.unknown)(c);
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
  setTint(null);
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
