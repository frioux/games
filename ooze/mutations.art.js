// The little pictures of the mutations: in each, the slime is doing the thing. A draw function
// paints around (0, 0) inside radius 1, so that it can sit in a round badge; `t` is in seconds, for
// a little idle motion. Safe to import without a DOM.
import { INK, TAU, dot, line, lumpy, nib, oval, shine } from './paint.js';

const GOLD = '#ffd60a';
const RIM = '#83560a';
const WIDTH = 0.065;
// Where the light falls from, and the ink width, as the shared brush box wants them.
const LIGHT = { lx: -0.6, ly: -0.8, line: WIDTH };

// ---------------------------------------------------------------- the brushes

// Fills the current path and inks it.
function fillInk(c, fill, ink = INK, width = WIDTH) {
  c.fillStyle = fill;
  c.fill();
  nib(c, width, ink);
}

// A smooth closed outline, wobbling gently: `shape(a)` gives how far out it reaches at angle `a`.
function blobPath(c, x, y, rx, ry, t, shape) {
  const n = 28;
  const point = (i) => {
    const a = (i / n) * TAU;
    const k = 1 + 0.045 * Math.sin(3 * a + 0.8 + t * 1.7) + 0.03 * Math.sin(5 * a - t * 2.3) + (shape ? shape(a) : 0);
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

// The hero: a yellow blob of radius `r`, its eyes turned towards the angle `look`.
function slime(c, x, y, r, t, {
  look = 0, ry = r, shape, fill = GOLD, shadow = 'rgba(232,146,0,0.5)', light = '#ffe85a', rim = RIM, eyes = true,
} = {}) {
  blobPath(c, x, y, r, ry, t, shape);
  c.fillStyle = fill;
  c.fill();
  c.save();
  c.clip();
  dot(c, x, y, r * 1.6, ry * 1.6, shadow);
  dot(c, x - r * 0.22, y - ry * 0.26, r * 0.95, ry * 0.93, fill);
  dot(c, x - r * 0.34, y - ry * 0.4, r * 0.5, ry * 0.44, light);
  c.restore();
  blobPath(c, x, y, r, ry, t, shape);
  nib(c, WIDTH, rim);
  dot(c, x - r * 0.45, y - ry * 0.52, r * 0.22, ry * 0.12, 'rgba(255,253,225,0.95)', -0.7);
  if (!eyes) return;
  const ax = Math.cos(look), ay = Math.sin(look);
  const size = Math.max(0.055, r * 0.16);
  for (const side of [-1, 1]) {
    const ex = x + ax * r * 0.3 - ay * side * r * 0.25;
    const ey = y + ay * ry * 0.3 + ax * side * r * 0.25;
    dot(c, ex, ey, size, size * 1.08, '#2c1a0c');
    dot(c, ex - size * 0.3, ey - size * 0.36, size * 0.32, size * 0.32, '#fff');
  }
}

// A drop of slime, tail trailing away from the angle `heading`.
function droplet(c, x, y, r, heading = 0, tail = 1, fill = GOLD) {
  c.save();
  c.translate(x, y);
  c.rotate(heading);
  c.beginPath();
  c.arc(0, 0, r, -1.9, 1.9);
  c.quadraticCurveTo(-r * 1.1, r * 0.35, -r * (1 + tail), 0);
  c.quadraticCurveTo(-r * 1.1, -r * 0.35, Math.cos(-1.9) * r, Math.sin(-1.9) * r);
  c.closePath();
  c.rotate(-heading);
  fillInk(c, fill, RIM, WIDTH * 0.85);
  dot(c, -r * 0.3, -r * 0.34, r * 0.24, r * 0.18, 'rgba(255,253,225,0.95)');
  c.restore();
}

// A tapering ribbon along a cubic curve, inked round.
function tendril(c, from, a, b, to, w0, w1, fill, ink) {
  const n = 18;
  const left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, v = 1 - u;
    const at = (k) => v * v * v * from[k] + 3 * v * v * u * a[k] + 3 * v * u * u * b[k] + u * u * u * to[k];
    const slope = (k) => v * v * (a[k] - from[k]) + 2 * v * u * (b[k] - a[k]) + u * u * (to[k] - b[k]);
    const dx = slope(0), dy = slope(1), d = Math.hypot(dx, dy) || 1;
    const w = (w0 + (w1 - w0) * u) / 2;
    left.push([at(0) - (dy / d) * w, at(1) + (dx / d) * w]);
    right.push([at(0) + (dy / d) * w, at(1) - (dx / d) * w]);
  }
  c.beginPath();
  for (const p of left) c.lineTo(p[0], p[1]);
  for (const p of right.reverse()) c.lineTo(p[0], p[1]);
  c.closePath();
  fillInk(c, fill, ink, WIDTH * 0.7);
}

function arc(c, x, y, r, a0, a1, width, colour, dash) {
  c.beginPath();
  c.arc(x, y, r, a0, a1);
  c.setLineDash(dash ?? []);
  c.lineWidth = width;
  c.lineCap = 'round';
  c.strokeStyle = colour;
  c.stroke();
  c.setLineDash([]);
}

// A four-pointed glint.
function sparkle(c, x, y, r, fill = '#fff3a8', ink = '#9a6a08') {
  c.beginPath();
  c.moveTo(x, y - r);
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const last = [dy, -dx];
    c.quadraticCurveTo(x + (dx + last[0]) * r * 0.16, y + (dy + last[1]) * r * 0.16, x + dx * r, y + dy * r);
  }
  c.closePath();
  fillInk(c, fill, ink, WIDTH * 0.55);
}

// An arrow head at (x, y) pointing along `a`.
function head(c, x, y, a, r, fill, ink = INK) {
  c.beginPath();
  c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  c.lineTo(x + Math.cos(a + 2.35) * r, y + Math.sin(a + 2.35) * r);
  c.lineTo(x + Math.cos(a - 2.35) * r, y + Math.sin(a - 2.35) * r);
  c.closePath();
  fillInk(c, fill, ink, WIDTH * 0.6);
}

function berry(c, x, y, r, fill) {
  line(c, WIDTH, '#4d6b22', x, y - r * 0.8, x + r * 0.05, y - r * 1.2, x + r * 0.35, y - r * 1.35);
  oval(c, x - r * 0.3, y - r * 1.12, r * 0.42, r * 0.2, 0.45);
  fillInk(c, '#7ea83c', INK, WIDTH * 0.6);
  oval(c, x, y, r, r);
  fillInk(c, fill, INK, WIDTH);
  c.save();
  oval(c, x, y, r * 0.94, r * 0.94);
  c.clip();
  dot(c, x + r * 0.55, y + r * 0.6, r, r, 'rgba(90,20,30,0.24)');
  c.restore();
  shine(c, LIGHT, x, y, r, r, '#fff6dc');
}

function crumb(c, x, y, r, turn) {
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + turn;
    const k = r * (i % 2 ? 0.8 : 1.15);
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
  fillInk(c, '#c97a34', INK, WIDTH * 0.75);
  dot(c, x - r * 0.25, y - r * 0.25, r * 0.3, r * 0.25, '#f4cd7e');
}

// ---------------------------------------------------------------- the mutations

const art = {
  feelers(c, t) {
    const sway = (k) => Math.sin(t * 2.2 + k) * 0.05;
    const reach = [
      [[-0.18, -0.12], [-0.7, -0.06], [-0.2, -0.72], [-0.62 + sway(1), -0.62]],
      [[0.14, -0.18], [0.04, -0.66], [0.72, -0.36], [0.58, -0.7 + sway(2)]],
      [[0.14, 0.18], [0.72, 0.08], [0.24, 0.74], [0.66 + sway(3), 0.6]],
      [[-0.16, 0.16], [-0.14, 0.72], [-0.74, 0.3], [-0.66, 0.66 + sway(4)]],
    ];
    for (const [from, a, b, to] of reach) tendril(c, from, a, b, to, 0.2, 0.09, GOLD, RIM);
    crumb(c, -0.75 + sway(1), -0.56, 0.16, 0.3);
    crumb(c, 0.6, -0.78 + sway(2), 0.15, 1.4);
    crumb(c, 0.76 + sway(3), 0.54, 0.16, 2.2);
    crumb(c, -0.64, 0.72 + sway(4), 0.14, 0.9);
    slime(c, 0, 0, 0.4, t, { look: -0.6 });
  },

  nozzle(c, t) {
    for (const [y, x0, x1] of [[-0.46, -0.5, -0.02], [0.46, -0.56, 0.06], [-0.62, 0.02, 0.42]]) {
      line(c, 0.07, '#4f8fb0', x0, y, x1, y);
    }
    // A stream of drops, shot out behind.
    for (let i = 0; i < 3; i++) {
      const u = (t * 1.6 + i / 3) % 1;
      const x = -0.28 - i * 0.29 - (t ? u * 0.05 : 0);
      droplet(c, x, 0.02, 0.125 - i * 0.022, Math.PI, 0.25);
    }
    slime(c, 0.4, 0, 0.45, t, {
      ry: 0.4,
      look: 0,
      shape: (a) => 0.42 * Math.exp(-((Math.abs(a - Math.PI)) ** 2) * 14),
    });
  },

  hide(c, t) {
    slime(c, 0, 0.14, 0.72, t, { ry: 0.6, look: Math.PI / 2, eyes: false });
    // A leathery shell of overlapping plates, down over the brow.
    const dome = () => {
      c.beginPath();
      c.moveTo(-0.86, 0.22);
      c.bezierCurveTo(-0.92, -0.42, -0.5, -0.86, 0, -0.86);
      c.bezierCurveTo(0.5, -0.86, 0.92, -0.42, 0.86, 0.22);
      for (let i = 0; i < 4; i++) {
        const x = 0.86 - i * 0.43;
        c.quadraticCurveTo(x - 0.215, i === 0 || i === 3 ? 0.3 : 0.14, x - 0.43, 0.22 - (i < 3 ? 0.14 : 0));
      }
      c.closePath();
    };
    dome();
    fillInk(c, '#9a6234');
    c.save();
    dome();
    c.clip();
    dot(c, 0.5, 0.2, 0.75, 0.8, 'rgba(60,25,10,0.3)');
    for (const [y, xs] of [[-0.1, [-0.66, -0.22, 0.22, 0.66]], [-0.42, [-0.44, 0, 0.44]], [-0.72, [-0.22, 0.22]]]) {
      for (const x of xs) {
        c.beginPath();
        c.moveTo(x - 0.24, y - 0.16);
        c.quadraticCurveTo(x - 0.22, y + 0.2, x, y + 0.2);
        c.quadraticCurveTo(x + 0.22, y + 0.2, x + 0.24, y - 0.16);
        c.lineWidth = 0.055;
        c.strokeStyle = '#4a2a14';
        c.stroke();
        dot(c, x - 0.07, y + 0.03, 0.08, 0.045, 'rgba(255,226,170,0.6)', -0.5);
      }
    }
    c.restore();
    dome();
    nib(c, WIDTH);
    for (const side of [-1, 1]) {
      dot(c, side * 0.2, 0.42, 0.11, 0.12, '#2c1a0c');
      dot(c, side * 0.2 - 0.035, 0.38, 0.036, 0.036, '#fff');
    }
  },

  spring(c, t) {
    const bob = Math.sin(t * 5) * 0.03;
    // The coil.
    const turns = [0.76, 0.56, 0.36];
    line(c, 0.16, INK, -0.66, 0.78, 0.1, 0.78);
    c.lineJoin = 'round';
    for (const [width, colour] of [[0.17, INK], [0.08, '#8fb8c8']]) {
      c.beginPath();
      c.moveTo(-0.56, 0.76);
      turns.forEach((y, i) => {
        c.lineTo(0.02, y - 0.04 + bob * i / 2);
        c.lineTo(-0.56, y - 0.16 + bob * i / 2);
      });
      c.lineTo(-0.27, 0.12 + bob);
      c.lineWidth = width;
      c.strokeStyle = colour;
      c.lineCap = 'round';
      c.stroke();
    }
    slime(c, -0.28, -0.12 + bob, 0.42, t, { ry: 0.32, look: -0.55 });
    // Where it means to go.
    for (const [x, y, r] of [[-0.08, -0.6, 0.06], [0.14, -0.73, 0.07], [0.4, -0.72, 0.08], [0.62, -0.57, 0.09]]) {
      dot(c, x, y, r, r, '#c4481c');
    }
    head(c, 0.74, -0.27, 1.25, 0.24, '#e8602c');
  },

  ferment(c, t) {
    const bubble = (x, y, r, fill = '#d8f0b0') => {
      oval(c, x, y, r, r);
      fillInk(c, fill, '#3f6a22', WIDTH * 0.65);
      dot(c, x - r * 0.33, y - r * 0.35, r * 0.25, r * 0.2, '#fff');
    };
    slime(c, 0, 0.3, 0.6, t, { ry: 0.54, look: Math.PI / 2 });
    for (const [x, y, r, k] of [[-0.3, 0.16, 0.11, 1], [0.33, 0.26, 0.085, 2], [0.14, 0.02, 0.06, 3], [-0.34, 0.52, 0.06, 4], [0.28, 0.6, 0.075, 5]]) {
      bubble(x, y + Math.sin(t * 2 + k) * 0.03, r);
    }
    // Froth heaped on top, and bubbles getting away.
    for (const [x, y, r] of [[-0.3, -0.24, 0.17], [0.28, -0.25, 0.18], [0, -0.33, 0.22], [-0.11, -0.2, 0.13], [0.14, -0.18, 0.12]]) {
      bubble(x, y, r, '#b4d65c');
    }
    bubble(-0.24, -0.64 - Math.sin(t * 2) * 0.04, 0.12);
    bubble(0.22, -0.72 + Math.sin(t * 2) * 0.04, 0.15);
    bubble(0.54, -0.5, 0.075);
    bubble(-0.54, -0.42, 0.06);
  },

  barbs(c, t) {
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU - Math.PI / 2 + Math.sin(t * 1.5) * 0.04;
      const tip = i % 2 ? 0.9 : 0.98;
      c.beginPath();
      c.moveTo(Math.cos(a - 0.36) * 0.46, Math.sin(a - 0.36) * 0.46);
      c.quadraticCurveTo(Math.cos(a - 0.09) * 0.66, Math.sin(a - 0.09) * 0.66, Math.cos(a) * tip, Math.sin(a) * tip);
      c.quadraticCurveTo(Math.cos(a + 0.09) * 0.66, Math.sin(a + 0.09) * 0.66, Math.cos(a + 0.36) * 0.46, Math.sin(a + 0.36) * 0.46);
      c.closePath();
      fillInk(c, '#fff4d8', INK, WIDTH * 0.75);
      line(c, 0.045, '#b4503a', Math.cos(a) * 0.78, Math.sin(a) * 0.78, Math.cos(a) * (tip - 0.05), Math.sin(a) * (tip - 0.05));
    }
    slime(c, 0, 0, 0.53, t, { look: Math.PI / 2 });
    // A scowl to go with them.
    line(c, 0.065, INK, -0.25, -0.01, -0.06, 0.07);
    line(c, 0.065, INK, 0.25, -0.01, 0.06, 0.07);
  },

  sticky(c, t) {
    const puddle = () => blobPath(c, 0, 0.5, 0.86, 0.32, t * 0.4, (a) => 0.08 * Math.sin(4 * a + 1));
    puddle();
    fillInk(c, '#f4c41c', RIM);
    dot(c, -0.4, 0.44, 0.22, 0.07, '#ffef8a');
    // A beetle that trod in it.
    const kick = Math.sin(t * 9) * 0.04;
    for (const [x, y] of [[0.12, 0.48], [0.36, 0.56], [0.68, 0.5]]) {
      line(c, 0.065, INK, 0.38, 0.14, x, 0.2 + kick, x, y);
    }
    oval(c, 0.36, -0.04 + kick, 0.34, 0.27, -0.45);
    fillInk(c, '#3f6e80');
    line(c, 0.045, INK, 0.12, 0.1 + kick, 0.36, -0.08 + kick, 0.62, -0.18 + kick);
    dot(c, 0.27, -0.16 + kick, 0.11, 0.055, '#a8d4dc', -0.45);
    oval(c, 0.68, -0.27 + kick, 0.15, 0.14);
    fillInk(c, '#2e4652');
    for (const dx of [-0.02, 0.14]) line(c, 0.05, INK, 0.7 + dx * 0.4, -0.38 + kick, 0.68 + dx, -0.56, 0.74 + dx, -0.62 + kick);
    dot(c, 0.72, -0.29 + kick, 0.045, 0.045, '#fff');
    // Strings of goo holding on.
    for (const [x, y] of [[0.14, 0.48], [0.67, 0.5]]) {
      tendril(c, [x, y + 0.1], [x, y - 0.02], [x, y - 0.06], [x + 0.03, y - 0.22], 0.2, 0.05, GOLD, RIM);
    }
    slime(c, -0.42, 0.2, 0.36, t, { look: -0.3 });
  },

  hotblood(c, t) {
    const flame = (grow, fill, ink) => {
      const tongues = [[-0.78, -0.34], [-0.4, -0.82], [0.04, -0.99], [0.46, -0.76], [0.78, -0.3]];
      c.beginPath();
      c.moveTo(-0.66, 0.34);
      let px = -0.66, py = 0.34;
      tongues.forEach(([x, y], i) => {
        const tx = x * grow + Math.sin(t * 7 + i * 2) * 0.04, ty = (y - 0.14) * grow + 0.14;
        c.quadraticCurveTo(px * 1.12, (py + ty) / 2, tx, ty);
        const vx = ((x + (tongues[i + 1]?.[0] ?? 0.9)) / 2) * 0.62 * grow;
        const vy = i === 4 ? 0.34 : ((y + tongues[i + 1][1]) / 2) * 0.45 * grow;
        c.quadraticCurveTo(tx + 0.02, ty + 0.24, vx, vy);
        px = vx;
        py = vy;
      });
      c.bezierCurveTo(0.6, 1.02, -0.6, 1.02, -0.66, 0.34);
      c.closePath();
      fillInk(c, fill, ink);
    };
    flame(1, '#e4461c', '#7a1c0c');
    flame(0.76, '#ff8a1c', '#b03a0c');
    slime(c, 0, 0.3, 0.52, t, {
      look: Math.PI / 2, fill: '#ff7a2a', shadow: 'rgba(200,30,10,0.55)', light: '#ffb14a', rim: '#7a1c0c',
    });
    line(c, 0.07, '#4a0e06', -0.28, 0.24, -0.08, 0.34);
    line(c, 0.07, '#4a0e06', 0.28, 0.24, 0.08, 0.34);
  },

  scent(c, t) {
    slime(c, 0, 0.42, 0.5, t, { ry: 0.44, look: Math.PI / 2 });
    // A tuft of moss pulled down like a hat.
    const tuft = () => {
      c.beginPath();
      c.moveTo(-0.76, 0.24);
      for (const [x, y, ex, ey] of [
        [-0.86, -0.14, -0.52, -0.1], [-0.54, -0.5, -0.18, -0.32], [0.02, -0.66, 0.24, -0.32],
        [0.6, -0.48, 0.54, -0.1], [0.9, -0.08, 0.74, 0.24], [0.56, 0.4, 0.38, 0.18],
        [0.2, 0.42, 0.02, 0.2], [-0.2, 0.42, -0.38, 0.18], [-0.6, 0.42, -0.76, 0.24],
      ]) c.quadraticCurveTo(x, y, ex, ey);
      c.closePath();
    };
    tuft();
    fillInk(c, '#6f9a38', '#2f4616');
    for (const [x, y] of [[-0.48, 0.04], [-0.1, -0.2], [0.34, 0.02], [0.02, 0.12]]) {
      dot(c, x, y, 0.13, 0.08, '#98c052');
      line(c, 0.04, '#3d5a1e', x - 0.08, y + 0.1, x, y + 0.02, x + 0.08, y + 0.1);
    }
    // Sprigs and drifting scent.
    line(c, 0.05, '#2f4616', -0.06, -0.36, -0.1, -0.54, -0.2, -0.64);
    dot(c, -0.22, -0.66, 0.075, 0.055, '#c4dc6c', 0.6);
    for (const [x, k] of [[-0.55, 0], [0.18, 2], [0.56, 4]]) {
      const s = Math.sin(t * 1.8 + k) * 0.05;
      const y = k === 2 ? -0.44 : -0.24;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x - 0.2 + s, y - 0.16, x + 0.2 + s, y - 0.3, x + s, y - (k === 2 ? 0.5 : 0.46));
      c.lineWidth = 0.085;
      c.lineCap = 'round';
      c.strokeStyle = '#6fa86a';
      c.stroke();
    }
  },

  slipstream(c, t) {
    const drift = t ? (t * 1.4) % 0.32 : 0;
    c.setLineDash([0.55, 0.14, 0.14, 0.14]);
    c.lineDashOffset = drift * 3;
    for (const [width, colour] of [[0.17, '#2f6e9c'], [0.09, '#a8dcf4']]) {
      for (const [y0, x0, ym, x1, y1] of [
        [-0.34, -0.72, -0.82, 0.58, -0.54],
        [0.34, -0.72, 0.82, 0.58, 0.54],
        [-0.08, -0.94, -0.16, -0.28, -0.08],
        [0.2, -0.82, 0.16, -0.3, 0.14],
      ]) {
        c.beginPath();
        c.moveTo(x1, y1);
        c.quadraticCurveTo((x0 + x1) / 2, ym, x0, y0);
        c.lineWidth = width;
        c.lineCap = 'round';
        c.strokeStyle = colour;
        c.stroke();
      }
    }
    c.setLineDash([]);
    c.lineDashOffset = 0;
    slime(c, 0.3, 0, 0.46, t, {
      ry: 0.37,
      shape: (a) => 0.45 * Math.exp(-((a - Math.PI) ** 2) * 5),
    });
  },

  // A mouthful as big as itself, showing through the second stomach.
  maw(c, t) {
    slime(c, 0, 0.02, 0.88, t, { eyes: false });
    oval(c, 0, 0.24, 0.6, 0.52);
    fillInk(c, 'rgba(226,120,90,0.75)', '#8a3a1c', WIDTH * 0.8);
    berry(c, 0, 0.26 + Math.sin(t * 2) * 0.02, 0.38, '#c4304a');
    for (const side of [-1, 1]) {
      dot(c, side * 0.24, -0.46, 0.12, 0.13, '#2c1a0c');
      dot(c, side * 0.24 - 0.04, -0.51, 0.04, 0.04, '#fff');
    }
  },

  decoy(c, t) {
    // The pale twin, only an outline.
    blobPath(c, 0.34, -0.26, 0.54, 0.52, t + 2);
    c.fillStyle = '#fff0a8';
    c.fill();
    c.setLineDash([0.14, 0.12]);
    c.lineWidth = 0.075;
    c.lineCap = 'round';
    c.strokeStyle = '#8a6a28';
    c.stroke();
    c.setLineDash([]);
    for (const x of [0.4, 0.62]) dot(c, x, -0.42, 0.07, 0.08, '#a08a58');
    slime(c, -0.3, 0.32, 0.53, t, { look: Math.PI + 0.5 });
  },

  drops(c, t) {
    const turn = t * 1.4 - 0.5;
    c.save();
    c.rotate(-0.42);
    const orbit = (a0, a1) => {
      c.beginPath();
      c.ellipse(0, 0, 0.8, 0.46, 0, a0, a1);
      c.setLineDash([0.12, 0.11]);
      c.lineWidth = 0.065;
      c.lineCap = 'round';
      c.strokeStyle = '#8a5a14';
      c.stroke();
      c.setLineDash([]);
    };
    orbit(Math.PI, TAU);
    c.restore();
    slime(c, 0, 0, 0.42, t, { look: 0.3 });
    c.save();
    c.rotate(-0.42);
    orbit(0, Math.PI);
    for (const a of [turn * (t ? 1 : 0) + 0.12, turn * (t ? 1 : 0) + 0.12 + Math.PI]) {
      const x = Math.cos(a) * 0.8, y = Math.sin(a) * 0.46;
      oval(c, x, y, 0.19, 0.19);
      fillInk(c, GOLD, RIM);
      dot(c, x - 0.06, y - 0.07, 0.055, 0.045, '#fffde1');
      for (const side of [-1, 1]) dot(c, x + side * 0.065, y + 0.03, 0.032, 0.038, '#2c1a0c');
    }
    c.restore();
  },

  bloom(c, t) {
    const pulse = 1 + Math.sin(t * 3) * 0.04;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2;
      const far = (i % 2 ? 0.7 : 0.83) * pulse;
      line(c, 0.055, '#6e3a7a', Math.cos(a) * 0.46, Math.sin(a) * 0.46, Math.cos(a) * far, Math.sin(a) * far);
      const r = i % 2 ? 0.1 : 0.15;
      lumpy(c, Math.cos(a) * far, Math.sin(a) * far, r, r, 0.3, i + 3, 7);
      fillInk(c, i % 2 ? '#f2e2bc' : '#a668b4', '#4e2458', WIDTH * 0.7);
      dot(c, Math.cos(a) * far - r * 0.3, Math.sin(a) * far - r * 0.3, r * 0.28, r * 0.22, '#fff6e4');
      const b = a + TAU / 20;
      dot(c, Math.cos(b) * 0.66 * pulse, Math.sin(b) * 0.66 * pulse, 0.045, 0.045, '#8a4a96');
    }
    slime(c, 0, 0, 0.43, t, { look: Math.PI / 2 });
  },

  homing(c, t) {
    const loop = (flip) => {
      c.save();
      c.scale(flip, flip);
      // Out from the slime and round again, back the way it came.
      c.beginPath();
      c.moveTo(-0.22, -0.34);
      c.bezierCurveTo(-0.2, -0.98, 0.94, -0.92, 0.79, -0.12);
      c.bezierCurveTo(0.75, 0.08, 0.64, 0.16, 0.56, 0.18);
      c.setLineDash([0.04, 0.16]);
      c.lineDashOffset = -t * 0.3;
      c.lineWidth = 0.085;
      c.lineCap = 'round';
      c.strokeStyle = '#a4501c';
      c.stroke();
      c.setLineDash([]);
      c.lineDashOffset = 0;
      head(c, 0.48, 0.2, Math.PI - 0.35, 0.17, '#e8602c');
      droplet(c, 0.7, -0.42, 0.19, 1.95, 0.8);
      c.restore();
    };
    loop(1);
    loop(-1);
    slime(c, 0, 0, 0.42, t, { look: -0.5 });
  },

  nose(c, t) {
    const glint = 1 + Math.sin(t * 4) * 0.12;
    slime(c, -0.38, 0.22, 0.48, t, {
      look: -0.3,
      // A snout, stretched towards the prize.
      shape: (a) => 0.5 * Math.exp(-((a + 0.22) ** 2) * 20),
    });
    dot(c, 0.27, 0.07, 0.048, 0.06, RIM, -0.2);
    berry(c, 0.52, -0.2, 0.33, '#f6b414');
    sparkle(c, 0.16, -0.68, 0.22 * glint);
    sparkle(c, 0.76, 0.4, 0.19 / glint);
    sparkle(c, -0.3, -0.5, 0.11 * glint);
    for (const a of [-1.25, -0.55, 0.15]) {
      line(c, 0.065, '#c8820c', 0.52 + Math.cos(a) * 0.4, -0.2 + Math.sin(a) * 0.4, 0.52 + Math.cos(a) * 0.49, -0.2 + Math.sin(a) * 0.49);
    }
    // Sniffs.
    for (const r of [0.13, 0.23]) arc(c, 0.4, 0.18, r, 0.5, 1.6, 0.05, INK);
  },
};

// The pictures that reach furthest are drawn a little smaller, so that all stay inside the circle.
const FIT = { feelers: 0.83, spring: 0.88, sticky: 0.85, homing: 0.86, nose: 0.9 };

export const MUTATION_ART = Object.fromEntries(Object.entries(art).map(([id, draw]) => [id, (c, t = 0) => {
  const fit = FIT[id] ?? 0.95;
  c.save();
  c.scale(fit, fit);
  draw(c, t);
  c.restore();
}]));

// A still picture of a mutation on its own canvas, `size` css pixels square.
export function mutationIcon(id, size = 56) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(size * ratio);
  canvas.style.width = canvas.style.height = `${size}px`;
  const c = canvas.getContext('2d');
  c.scale(ratio, ratio);
  c.translate(size / 2, size / 2);
  c.scale(size / 2, size / 2);
  MUTATION_ART[id]?.(c, 0);
  return canvas;
}
