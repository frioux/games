// The shared brush box for every world's drawings, in the manner of a hand-tinted natural history
// plate: a flat wash, one soft shade, one highlight and a sepia ink line that swells on one side.
// Safe to import without a DOM.

export const TAU = Math.PI * 2;
export const INK = '#3a2718';
export const SHADE = 'rgba(70,28,34,0.24)';
export const SHINE = 'rgba(255,250,228,0.55)';

// A repeatable number in [0, 1) for a thing and a slot.
export const hash = (seed, n = 0) => {
  const s = Math.sin(seed * 127.1 + n * 311.7 + 74.7) * 43758.5453;
  return s - Math.floor(s);
};
export const pick = (list, seed) => list[Math.floor(hash(seed, 9) * list.length)];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const smooth = (a, b, v) => {
  const x = clamp((v - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};

// ---------------------------------------------------------------- primitives

export function oval(c, x, y, rx, ry, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU);
}

export function dot(c, x, y, rx, ry, fill, rot = 0) {
  oval(c, x, y, rx, ry, rot);
  c.fillStyle = fill;
  c.fill();
}

// Stroke the current path with a slanted nib, so that the line is heavier in places.
export function nib(c, width, colour = INK) {
  c.save();
  c.lineWidth = width * 0.78;
  c.strokeStyle = colour;
  c.lineJoin = 'round';
  c.rotate(-0.8);
  c.scale(1, 1.65);
  c.stroke();
  c.restore();
}

export function inked(c, o, fill, weight = 1, ink) {
  c.fillStyle = fill;
  c.fill();
  nib(c, o.line * weight, ink);
}

export function wash(c, o, x, y, rx, ry, fill, rot = 0, weight = 1) {
  oval(c, x, y, rx, ry, rot);
  inked(c, o, fill, weight);
}

// The soft shade: a crescent on the side away from the light.
export function shade(c, o, x, y, rx, ry, rot = 0) {
  const away = Math.atan2(-o.ly, -o.lx) - rot;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const ex = Math.cos(away) * rx * 0.3, ey = Math.sin(away) * ry * 0.3;
  c.beginPath();
  c.ellipse(x, y, rx * 0.93, ry * 0.93, rot, away - 1.5, away + 1.5);
  const a = away - 1.5, qx = Math.cos(a) * rx * 0.93, qy = Math.sin(a) * ry * 0.93;
  c.quadraticCurveTo(x + ex * cos - ey * sin, y + ex * sin + ey * cos, x + qx * cos - qy * sin, y + qx * sin + qy * cos);
  c.fillStyle = SHADE;
  c.fill();
}

export function shine(c, o, x, y, rx, ry, fill = SHINE) {
  dot(c, x + o.lx * rx * 0.52, y + o.ly * ry * 0.52, rx * 0.26, ry * 0.15, fill, Math.atan2(o.lx, -o.ly));
}

// A wash of a slightly irregular round shape.
export function lumpy(c, x, y, rx, ry, wobble, seed, n = 11) {
  const point = (i) => {
    const a = (i / n) * TAU;
    const k = 1 + (hash(seed, i % n) - 0.5) * wobble;
    return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k];
  };
  let [px, py] = point(0);
  let [qx, qy] = point(1);
  c.beginPath();
  c.moveTo((px + qx) / 2, (py + qy) / 2);
  for (let i = 2; i <= n + 1; i++) {
    [px, py] = [qx, qy];
    [qx, qy] = point(i);
    c.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2);
  }
  c.closePath();
}

export function line(c, width, colour, x0, y0, x1, y1, x2, y2) {
  c.beginPath();
  c.moveTo(x0, y0);
  if (x2 === undefined) c.lineTo(x1, y1);
  else c.quadraticCurveTo(x1, y1, x2, y2);
  c.lineWidth = width;
  c.strokeStyle = colour;
  c.lineCap = 'round';
  c.stroke();
}

// A jointed leg: hip, knee, foot.
export function leg(c, width, colour, hx, hy, kx, ky, fx, fy) {
  c.beginPath();
  c.moveTo(hx, hy);
  c.lineTo(kx, ky);
  c.lineTo(fx, fy);
  c.lineWidth = width;
  c.strokeStyle = colour;
  c.lineCap = c.lineJoin = 'round';
  c.stroke();
}

// Six legs walking in two tripods.
export function sixLegs(c, o, width, colour, spread, reach) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const step = Math.sin(o.phase + i * Math.PI + (side > 0 ? Math.PI : 0)) * 0.16;
      const x = 0.34 - i * 0.34;
      const fan = (1 - i) * reach;
      leg(c, width, colour, x, side * 0.15, x + fan * 0.55 + step * 0.5, side * spread * 0.82, x + fan + step, side * spread * (i === 1 ? 1.08 : 0.98));
    }
  }
}

export function eye(c, x, y, r, look, white = '#fff8e4') {
  dot(c, x, y, r, r, white);
  nib(c, r * 0.3);
  const lx = look === undefined ? 0.25 : Math.cos(look) * 0.38;
  const ly = look === undefined ? 0 : Math.sin(look) * 0.38;
  dot(c, x + lx * r, y + ly * r, r * 0.58, r * 0.58, '#1d120c');
  dot(c, x + lx * r - r * 0.2, y + ly * r - r * 0.2, r * 0.17, r * 0.17, '#fff');
}

export const prowl = (o) => (o.mood === 'hunt' ? o.look : undefined);

// ---------------------------------------------------------------- ground
// Detail at several scales, each fading in and out with the zoom. It stays flat, pale and without
// ink or cast shadows, so that none of it looks like something to eat.

// A repeatable number in [0, 1) for a cell of the ground, a layer of it and a slot.
export function cellRandom(ix, iy, layer, n) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(layer * 31 + n, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Calls visit(ix, iy, x, y) for each square cell of side `size` that could show in `box`, allowing
// for drawings that spill `spill` cells beyond their own.
export function eachCell(box, size, spill, visit) {
  const x1 = Math.floor((box.right + spill * size) / size);
  const y1 = Math.floor((box.bottom + spill * size) / size);
  for (let iy = Math.floor((box.top - spill * size) / size); iy <= y1; iy++) {
    for (let ix = Math.floor((box.left - spill * size) / size); ix <= x1; ix++) visit(ix, iy, ix * size, iy * size);
  }
}

// The same, filling whatever paths the visits add in `colour`, a row at a time: one path with thousands
// of grains in it takes the browser far longer than many small ones.
export function fillCells(c, box, size, colour, visit) {
  let row = null;
  c.fillStyle = colour;
  c.beginPath();
  eachCell(box, size, 0, (ix, iy, x, y) => {
    if (row !== null && iy !== row) {
      c.fill();
      c.beginPath();
    }
    row = iy;
    visit(ix, iy, x, y);
  });
  c.fill();
}

// Adds an ellipse to the current path, so that many can be filled at once.
export function blot(c, x, y, rx, ry, rot = 0) {
  c.moveTo(x + Math.cos(rot) * rx, y + Math.sin(rot) * rx);
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
}

export function fillBlot(c, x, y, rx, ry, rot, colour) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fillStyle = colour;
  c.fill();
}

// Soft washes of lighter and darker ground, at the same scales as the detail.
function mottle(c, box, size, layer, [light, dark]) {
  eachCell(box, size, 0.5, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 10 + layer, n);
    if (rand(0) > 0.6) return;
    const r = size * (0.25 + rand(3) * 0.25);
    const colour = rand(4) > 0.5 ? light : dark;
    for (const k of [1, 0.66]) fillBlot(c, x + rand(1) * size, y + rand(2) * size, r * k, r * k * 0.72, rand(5) * 3, colour);
  });
}

// How strongly a layer of cell size `size` shows at `s` screen pixels per world unit.
export const layerStrength = (size, s) => smooth(26, 60, size * s) * (1 - smooth(700, 1300, size * s));

// Draws a world's ground (see worlds/index.js). `box` is the visible part of the world and `s` the
// screen pixels per world unit. The context is already in world coordinates.
// `strength` under 1 lays it thinly over what is there already, to pass from one world to the next.
export function drawGround(c, ground, box, s, strength = 1) {
  c.globalAlpha = strength;
  c.fillStyle = ground.base;
  c.fillRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
  c.globalAlpha = 1;
  ground.layers.forEach(([size, paint], layer) => {
    const alpha = layerStrength(size, s) * strength;
    if (alpha < 0.02) return;
    c.globalAlpha = alpha;
    mottle(c, box, size * 1.5, layer, ground.mottle);
    paint(c, box, size);
    c.globalAlpha = 1;
  });
}
