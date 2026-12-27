// Drawings that belong to no one world: the slime and its globs, plus the way into every world's
// drawings of its kinds.
import { INK, TAU, dot, line, lumpy, nib } from './paint.js';
import { ART } from './worlds/art.js';

// The colours of the player, of the player in a frenzy, and of the other oozes.
export const SLIMES = {
  player: { body: '#ffd60a', low: 'rgba(240,160,0,0.34)', mid: '#ffdc14', high: '#ffe948', vein: 'rgba(212,142,0,0.75)', ink: '#83560a' },
  frenzy: { body: '#ff9d1f', low: 'rgba(226,60,20,0.4)', mid: '#ffb02e', high: '#ffd45c', vein: 'rgba(214,60,10,0.8)', ink: '#8a2a0c' },
  rivalGreedy: { body: '#f58aa6', low: 'rgba(190,50,100,0.32)', mid: '#f796af', high: '#fbb9c9', vein: 'rgba(196,66,110,0.7)', ink: '#7c2446' },
  rivalSkittish: { body: '#8fd8c4', low: 'rgba(30,130,120,0.3)', mid: '#9ce0cd', high: '#c4f0e2', vein: 'rgba(50,146,130,0.65)', ink: '#1f5f57' },
  rivalBully: { body: '#8f9be0', low: 'rgba(50,50,140,0.36)', mid: '#9ba7e6', high: '#c0c9f4', vein: 'rgba(66,74,168,0.7)', ink: '#2f3470' },
};

const rivalArt = (kind) => ({
  shape: [0, 1, 1],
  colour: SLIMES[kind].body,
  icon: [0.36, 0],
  draw: (c, o) => drawSlime(c, { r: 1, t: o.t + o.seed, px: o.px, kind, scowl: kind === 'rivalBully', big: kind === 'rivalSkittish' }),
});
const RIVAL_ART = Object.fromEntries(['rivalGreedy', 'rivalSkittish', 'rivalBully'].map((kind) => [kind, rivalArt(kind)]));

// The drawing of a kind: { shape, colour, icon, lift, draw }.
export const kindArt = (kind) => ART[kind] ?? RIVAL_ART[kind];

// Draws a kind around (0, 0) with radius 1, facing +x. The caller has already scaled and rotated.
export function drawKind(c, kind, o) {
  kindArt(kind).draw(c, o);
}

// Ready-made options for a still drawing: `heading` sets where the light falls from.
export function pose(o, { seed = 1, t = 0, phase = 0, mood = 'idle', px = 30, heading = 0, look = 0 } = {}) {
  const cos = Math.cos(heading), sin = Math.sin(heading);
  o.seed = seed;
  o.px = px;
  o.t = t;
  o.phase = phase;
  o.mood = mood;
  o.line = Math.min(3.2, Math.max(0.9, px * 0.065)) / px;
  o.lx = cos * -0.6 + sin * -0.8;
  o.ly = -sin * -0.6 + cos * -0.8;
  o.look = look - heading;
  return o;
}

// A small drawing of one kind for a list, on its own canvas. A silhouette is one flat tone of ink,
// for things not yet found.
export function icon(kind, size = 34, { silhouette = false } = {}) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(size * ratio);
  canvas.style.width = canvas.style.height = `${size}px`;
  const c = canvas.getContext('2d');
  // Kinds with long tails or trails need more room, and are shifted to stay in the middle.
  const [fit, offset] = kindArt(kind)?.icon ?? [0.4, 0];
  const px = size * fit;
  const heading = -0.55;
  c.scale(ratio, ratio);
  c.translate(size / 2, size / 2);
  c.rotate(heading);
  c.scale(px, px);
  c.translate(offset, 0);
  if (kind === 'glob') drawGlob(c, 1, px, 3, 0);
  else drawKind(c, kind, pose({}, { seed: 3, px, heading }));
  if (silhouette) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = INK;
    c.globalAlpha = 0.6;
    c.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

// ---------------------------------------------------------------- the slime

// The lines of mortar between the tesserae of a slime of radius r, over whatever is clipped.
function grout(c, r, px, colour) {
  if (px < 10) return; // too fine to see
  const gap = r * 0.2;
  c.beginPath();
  for (let i = -8; i <= 8; i++) {
    const v = (i + 0.5) * gap, lean = Math.sin(i * 12.9) * gap * 0.16;
    c.moveTo(v - lean, -r * 1.7);
    c.lineTo(v + lean, r * 1.7);
    c.moveTo(-r * 1.7, v + lean);
    c.lineTo(r * 1.7, v - lean);
  }
  c.globalAlpha = 0.34;
  c.lineWidth = Math.max(r * 0.022, r / px);
  c.strokeStyle = colour;
  c.stroke();
  c.globalAlpha = 1;
}

// Inks the current path as a single course of dark tesserae.
function course(c, r, px, colour) {
  c.lineWidth = Math.max(r * 0.085, (1.6 * r) / px);
  c.strokeStyle = colour;
  c.lineCap = 'butt';
  c.lineJoin = 'round';
  if (px >= 10) c.setLineDash([r * 0.13, r * 0.035]);
  c.stroke();
  c.setLineDash([]);
}

const RIM = 44;
const rimX = new Float64Array(RIM);
const rimY = new Float64Array(RIM);
const angleBetween = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// s = { r, t, px, vx, vy, aimX, aimY, ripple, pucker, stretch, kind, scowl, big, gape, tiled },
// drawn around (0, 0) in world units. `ripple`, `pucker` and `gape` (an open mouth) run from 0 to 1,
// `stretch` from -1 (squashed) to 1 (drawn out), `kind` is a key of SLIMES; `scowl` and `big` are
// for the eyes; `tiled` lays it in tesserae, for a world that is a mosaic.
export function drawSlime(c, { r, t, px, vx = 0, vy = 0, aimX = 1, aimY = 0, ripple = 0, pucker = 0, stretch = 0, kind = 'player', scowl = false, big = false, gape = 0, tiled = false }) {
  const colours = SLIMES[kind];
  const speed = Math.min(1, Math.hypot(vx, vy) / (r * 5));
  const heading = speed > 0.02 ? Math.atan2(vy, vx) : Math.atan2(aimY, aimX);
  const rear = Math.atan2(-aimY, -aimX);
  for (let i = 0; i < RIM; i++) {
    const a = (i / RIM) * TAU;
    let k = 1
      + 0.045 * Math.sin(3 * a + t * 1.7)
      + 0.03 * Math.sin(5 * a - t * 2.3)
      + 0.025 * Math.sin(2 * a + t * 0.9)
      + ripple * 0.13 * Math.sin(7 * a - t * 22);
    // Fingers reaching ahead.
    if (speed > 0.02) {
      for (let f = -1; f <= 1; f++) {
        const d = angleBetween(a, heading + f * 0.62);
        k += speed * (f ? 0.17 : 0.24) * Math.exp(-d * d * 28) * (0.75 + 0.25 * Math.sin(t * 7 + f * 2));
      }
    }
    if (pucker > 0) {
      const d = angleBetween(a, rear);
      k += pucker * (0.22 * Math.exp(-d * d * 40) - 0.14 * Math.exp(-d * d * 4));
    }
    rimX[i] = Math.cos(a) * r * k;
    rimY[i] = Math.sin(a) * r * k;
  }
  const outline = () => {
    c.beginPath();
    c.moveTo((rimX[0] + rimX[1]) / 2, (rimY[0] + rimY[1]) / 2);
    for (let i = 1; i <= RIM; i++) {
      const j = i % RIM, k = (i + 1) % RIM;
      c.quadraticCurveTo(rimX[j], rimY[j], (rimX[j] + rimX[k]) / 2, (rimY[j] + rimY[k]) / 2);
    }
    c.closePath();
  };
  const ink = Math.min(3.6, Math.max(1.6, px * 0.09)) / px * r;

  c.save();
  c.rotate(heading);
  c.scale(1 + speed * 0.12 + stretch * 0.3, 1 - speed * 0.07 - stretch * 0.2);
  c.rotate(-heading);

  outline();
  c.fillStyle = colours.body;
  c.fill();
  c.save();
  c.clip();
  // Shade low and to the right, a pale wash high and to the left.
  dot(c, 0, 0, r * 1.5, r * 1.5, colours.low);
  dot(c, -r * 0.2, -r * 0.24, r * 0.98, r * 0.96, colours.mid);
  dot(c, -r * 0.3, -r * 0.36, r * 0.56, r * 0.5, colours.high);
  if (tiled) grout(c, r, px, colours.ink);
  c.restore();

  // Veins running out from the middle, forking once.
  c.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.7 + Math.sin(t * 0.6 + i) * 0.18;
    const mx = Math.cos(a + 0.3) * r * 0.42, my = Math.sin(a + 0.3) * r * 0.42;
    const ex = Math.cos(a) * r * 0.76, ey = Math.sin(a) * r * 0.76;
    line(c, r * 0.06, colours.vein, 0, 0, mx, my, ex, ey);
    line(c, r * 0.035, colours.vein, mx * 0.95, my * 0.95, Math.cos(a + 0.45) * r * 0.62, Math.sin(a + 0.45) * r * 0.62, Math.cos(a + 0.5) * r * 0.8, Math.sin(a + 0.5) * r * 0.8);
  }
  dot(c, -r * 0.42, -r * 0.5, r * 0.25, r * 0.13, 'rgba(255,253,225,0.95)', -0.7);
  dot(c, -r * 0.62, -r * 0.24, r * 0.07, r * 0.07, 'rgba(255,253,225,0.9)');

  outline();
  if (tiled) course(c, r, px, colours.ink);
  else nib(c, ink, colours.ink);

  // Two small eyes, looking where it is going.
  const ex = aimX * r * 0.3, ey = aimY * r * 0.3;
  const blink = Math.sin(t * 0.9) > 0.995 ? 0.15 : 1;
  if (gape > 0.05) {
    dot(c, aimX * r * 0.62, aimY * r * 0.62, r * 0.2 * gape, r * 0.34 * gape, '#7a2418', Math.atan2(aimY, aimX));
    nib(c, ink * 0.7, colours.ink);
  }
  for (const side of [-1, 1]) {
    const x = ex - aimY * side * r * 0.24, y = ey + aimX * side * r * 0.24;
    if (big) dot(c, x, y, r * 0.23, r * 0.24, '#fff');
    dot(c, x, y, r * 0.155 * (big ? 0.8 : 1), r * 0.165 * blink * (big ? 0.8 : 1), '#2c1a0c');
    dot(c, x + aimX * r * 0.035 - r * 0.045, y + aimY * r * 0.035 - r * 0.055 * blink, r * 0.05, r * 0.05 * blink, '#fff');
    if (scowl) {
      const up = 0.2 * r;
      line(c, r * 0.085, colours.ink, x + aimX * up * 0.55 - aimY * side * r * -0.13, y + aimY * up * 0.55 + aimX * side * r * -0.13, x + aimX * up * 1.15 - aimY * side * r * 0.15, y + aimY * up * 1.15 + aimX * side * r * 0.15);
    }
  }
  c.restore();
}

// A squirted droplet, around (0, 0).
export function drawGlob(c, r, px, seed, t, kind = 'player', tiled = false) {
  const { body, high } = SLIMES[kind];
  lumpy(c, 0, 0, r, r, 0.22 + Math.sin(t * 5 + seed) * 0.06, seed, 8);
  c.fillStyle = body;
  c.fill();
  if (tiled) course(c, r, px, '#9a6a08');
  else nib(c, (Math.min(2.2, Math.max(1, px * 0.12)) / px) * r, '#9a6a08');
  dot(c, -r * 0.3, -r * 0.34, r * 0.28, r * 0.18, high, -0.7);
}
