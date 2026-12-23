// Emberdeep: canvas helpers, palettes and shapes shared by the painters. A tile is 100 units wide.

export const INK = '#170c24';
export const TAU = Math.PI * 2;

// ---------------------------------------------------------------- path and paint helpers

export function path(build) {
  const p = new Path2D();
  build(p);
  return p;
}
export const oval = (cx, cy, rx, ry = rx, rot = 0) => path((p) => p.ellipse(cx, cy, rx, ry, rot, 0, TAU));
export const box = (x, y, w, h, r = 0) =>
  path((p) => {
    p.moveTo(x + r, y);
    p.arcTo(x + w, y, x + w, y + h, r);
    p.arcTo(x + w, y + h, x, y + h, r);
    p.arcTo(x, y + h, x, y, r);
    p.arcTo(x, y, x + w, y, r);
    p.closePath();
  });
export const poly = (...n) =>
  path((p) => {
    p.moveTo(n[0], n[1]);
    for (let i = 2; i < n.length; i += 2) p.lineTo(n[i], n[i + 1]);
    p.closePath();
  });
export const svg = (d) => new Path2D(d);

export function fill(c, p, style) {
  c.fillStyle = style;
  c.fill(p);
}
export function line(c, p, style, width) {
  c.strokeStyle = style;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.stroke(p);
}
export function linear(c, x0, y0, x1, y1, ...colors) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
  return g;
}
export function radial(c, cx, cy, r, ...colors) {
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
  colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
  return g;
}
/** A rounded form lit from the upper left, with a soft inner edge. */
export function form(c, p, [light, base, dark], cx, cy, r, stroke = 2.4) {
  const g = c.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.05, cx, cy, r * 1.25);
  g.addColorStop(0, light);
  g.addColorStop(0.5, base);
  g.addColorStop(1, dark);
  fill(c, p, g);
  if (stroke) line(c, p, INK, stroke);
}
export function gloss(c, cx, cy, rx, ry, alpha = 0.55, rot = -0.5) {
  fill(c, oval(cx, cy, rx, ry, rot), `rgba(255,255,255,${alpha})`);
}
export function eye(c, cx, cy, rx, ry = rx * 1.25) {
  fill(c, oval(cx, cy, rx, ry), INK);
  fill(c, oval(cx + rx * 0.3, cy - ry * 0.38, rx * 0.42), '#fff');
  fill(c, oval(cx - rx * 0.35, cy + ry * 0.4, rx * 0.18), 'rgba(255,255,255,0.8)');
}
export function glowDot(c, cx, cy, r, color) {
  fill(c, oval(cx, cy, r), radial(c, cx, cy, r, color, color + '00'));
}
export function star(cx, cy, outer, inner, points = 4, rot = -Math.PI / 2) {
  const n = [];
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i * Math.PI) / points;
    const r = i % 2 ? inner : outer;
    n.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  return poly(...n);
}
/** Animation frame number; safe for the slightly negative t of a first rAF callback. */
export const cycle = (v, n) => ((Math.floor(v) % n) + n) % n;
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------- palettes: [light, base, dark]

export const BRASS = ['#ffe9a3', '#e2a83a', '#8a5418'];
export const WOOD = ['#d9925a', '#9a5537', '#552a2b'];
export const ROCK = ['#8a5a60', '#4f2f3d', '#251320'];
export const BONE = ['#fffdf0', '#e9dfc4', '#9d8a86'];
export const HORN = ['#fffbe2', '#efd49a', '#a9744e'];
export const GOBLIN = ['#e8f58a', '#9fc443', '#4f7230'];
export const LEATHER = ['#c58a58', '#8a5234', '#4c2829'];
export const HOOD = ['#ff8f6b', '#e0475a', '#8a1d4c'];
export const RED = ['#ffb4c0', '#ff3d66', '#a10c3c'];

// ---------------------------------------------------------------- shapes used in more than one place

export function lantern(c, x, y) {
  line(c, svg(`M${x - 6} ${y - 11}Q${x} ${y - 23} ${x + 6} ${y - 11}`), INK, 6);
  line(c, svg(`M${x - 6} ${y - 11}Q${x} ${y - 23} ${x + 6} ${y - 11}`), '#e2a83a', 2.8);
  form(c, box(x - 11, y - 7, 22, 22, 7), ['#ffffff', '#ffe27a', '#ff9b22'], x + 3, y + 7, 14);
  fill(c, svg(`M${x} ${y - 3}C${x + 7} ${y + 4} ${x + 5} ${y + 11} ${x} ${y + 11}C${x - 5} ${y + 11} ${x - 7} ${y + 4} ${x} ${y - 3}Z`), '#fffbe0');
  form(c, box(x - 13, y - 13, 26, 8, 3), BRASS, x, y - 9, 14, 2);
  form(c, box(x - 12, y + 13, 24, 7, 3), BRASS, x, y + 16, 13, 2);
}

export function chestBands(c, y, h) {
  for (const x of [22, 70]) form(c, box(x, y, 9, h, 2), BRASS, x + 4, y + h / 2, h, 2);
}

export function chestBase(c) {
  form(c, box(14, 56, 72, 33, 7), WOOD, 50, 66, 46);
  line(c, svg('M17 72H83'), 'rgba(60,20,25,0.55)', 2.5);
  chestBands(c, 56, 33);
  form(c, box(13, 54, 74, 8, 3), BRASS, 50, 57, 40, 2);
}

export function chestLid(c) {
  form(c, svg('M14 56V45C14 27 30 24 50 24C70 24 86 27 86 45V56Q86 58 84 58H16Q14 58 14 56Z'), WOOD, 50, 40, 44);
  line(c, svg('M17 41Q50 33 83 41'), 'rgba(60,20,25,0.55)', 2.5);
  for (const x of [22, 70]) form(c, svg(`M${x} 57V${x < 50 ? 29 : 27}q4 -2 9 0V57Z`), BRASS, x + 4, 40, 24, 2);
  form(c, box(13, 52, 74, 7, 3), BRASS, 50, 54, 40, 2);
}

export function paintChest(c, state) {
  if (state === 'open') {
    form(c, svg('M16 44L19 22C22 8 78 8 81 22L84 44Z'), ['#7c4334', '#59302f', '#321b27'], 50, 28, 40);
    line(c, svg('M19 23C22 10 78 10 81 23'), '#e2a83a', 5);
    fill(c, box(16, 42, 68, 18, 6), '#2a1020');
    fill(c, oval(50, 52, 33, 13), radial(c, 50, 52, 34, '#fffbd0', '#ffc02e', 'rgba(255,150,30,0)'));
    for (const [x, y, r] of [[31, 55, 7], [44, 52, 8], [58, 54, 8], [70, 56, 6]])
      form(c, oval(x, y, r, r * 0.7), BRASS, x, y, r, 1.6);
    chestBase(c);
    fill(c, star(68, 30, 9, 2.4), '#fff8c8');
    fill(c, star(33, 38, 6, 1.6), '#fff8c8');
  } else {
    chestBase(c);
    chestLid(c);
  }
  form(c, box(42, 50, 16, 19, 5), BRASS, 50, 58, 12);
  fill(c, oval(50, 58, 3.2), INK);
  fill(c, poly(48.5, 59, 51.5, 59, 53, 65, 47, 65), INK);
}

export function lava(c, d, width = 3.2) {
  const p = svg(d);
  line(c, p, 'rgba(255,90,20,0.45)', width * 2.6);
  line(c, p, '#ff7a1f', width);
  line(c, p, '#ffe27a', width * 0.4);
}

export function heartPath(cx, cy, k) {
  return svg(
    `M${cx} ${cy + 30 * k}C${cx - 16 * k} ${cy + 20 * k} ${cx - 36 * k} ${cy + 4 * k} ${cx - 36 * k} ${cy - 12 * k}` +
      `C${cx - 36 * k} ${cy - 34 * k} ${cx - 10 * k} ${cy - 37 * k} ${cx} ${cy - 17 * k}` +
      `C${cx + 10 * k} ${cy - 37 * k} ${cx + 36 * k} ${cy - 34 * k} ${cx + 36 * k} ${cy - 12 * k}` +
      `C${cx + 36 * k} ${cy + 4 * k} ${cx + 16 * k} ${cy + 20 * k} ${cx} ${cy + 30 * k}Z`,
  );
}

export function paintUnknown(c) {
  form(c, box(14, 14, 72, 72, 12), ['#ff9af0', '#ff2ad4', '#8a0a70'], 50, 50, 50, 3);
  line(c, svg('M38 40C38 26 62 26 62 40C62 50 50 49 50 60'), '#fff', 8);
  fill(c, oval(50, 74, 5), '#fff');
}
