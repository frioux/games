// The Farm's drawings, ground and drifting chaff.
import {
  INK, TAU, blot, cellRandom, dot, eachCell, eye, fillBlot, hash, inked, line, lumpy, nib, oval, pick,
  prowl, shade, shine, wash,
} from '../paint.js';

// A closed shape mirrored about the x axis: from (x0, 0) along bezier segments [c1x, c1y, c2x, c2y,
// x, y] down one side, and back along their reflections. The last segment ends on the axis.
function mirrored(c, x0, segments, sy = 1) {
  c.beginPath();
  c.moveTo(x0, 0);
  for (const [ax, ay, bx, by, x, y] of segments) c.bezierCurveTo(ax, ay * sy, bx, by * sy, x, y * sy);
  for (let i = segments.length - 1; i >= 0; i--) {
    const [ax, ay, bx, by] = segments[i];
    const [x, y] = i ? segments[i - 1].slice(4) : [x0, 0];
    c.bezierCurveTo(bx, -by * sy, ax, -ay * sy, x, -y * sy);
  }
  c.closePath();
}

// A thick inked stroke (tail, neck, handle) along whatever path `trace` begins.
function tube(c, o, width, colour, trace, cap = 'round') {
  for (const [w, stroke] of [[width + o.line * 1.7, INK], [width, colour]]) {
    c.beginPath();
    trace();
    c.lineCap = cap;
    c.lineJoin = 'round';
    c.lineWidth = w;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

function poly(c, points) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
}

const step = (o, side, size = 0.14) => Math.sin(o.phase + (side > 0 ? Math.PI : 0)) * size;

// A bird's three-toed foot.
function foot(c, o, x, y, side, colour = '#d98a2b') {
  for (const k of [-0.16, 0, 0.16]) {
    line(c, 0.09 + o.line, INK, x, side * y, x + 0.24, side * (y + 0.04) + k);
    line(c, 0.09, colour, x, side * y, x + 0.24, side * (y + 0.04) + k);
  }
}

// Scratches of straw lying at angles around (x, y).
function straws(c, o, n, x, y, spread, length, colour = '#d5b45e') {
  for (let i = 0; i < n; i++) {
    const a = hash(o.seed, i + 40) * TAU;
    const d = Math.sqrt(hash(o.seed, i + 60)) * spread;
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.8;
    const t = hash(o.seed, i + 80) * TAU;
    line(c, 0.07, colour, px, py, px + Math.cos(t) * length, py + Math.sin(t) * length);
  }
}

const art = {
  farmWheat: {
    shape: [0, 1.15, 0.5],
    colour: '#c99d5c',
    icon: [0.36, 0],
    draw(c, o) {
      const fill = pick(['#d2a55e', '#c49452', '#dbb670'], o.seed);
      const sway = Math.sin(o.t * 1.6 + o.seed) * 0.05;
      line(c, 0.12 + o.line, INK, -1.35, -0.1, -0.8, 0.08, -0.4, 0);
      line(c, 0.12, '#b89a50', -1.35, -0.1, -0.8, 0.08, -0.4, 0);
      for (let i = 0; i < 4; i++) {
        const x = 0.5 - i * 0.2;
        for (const side of [-1, 1]) line(c, o.line * 0.7, '#7d5a28', x, side * 0.25, x + 0.45, side * 0.48, x + 0.85, side * (0.6 + sway));
      }
      line(c, o.line * 0.7, '#7d5a28', 0.8, 0, 1.55, sway);
      for (let i = 3; i >= 0; i--) {
        const x = -0.5 + i * 0.34;
        for (const side of [-1, 1]) wash(c, o, x, side * 0.22, 0.3, 0.17, fill, side * 0.5, 0.8);
      }
      wash(c, o, 0.82, 0, 0.3, 0.16, fill, 0, 0.8);
      line(c, o.line * 0.7, 'rgba(90,60,20,0.6)', -0.6, 0, 0.6, 0);
      shine(c, o, 0.1, 0, 0.8, 0.45);
    },
  },

  farmEgg: {
    shape: [0, 1.02, 0.8],
    colour: '#ecd7b4',
    icon: [0.39, 0],
    draw(c, o) {
      const fill = pick(['#efe0c2', '#d9a878', '#f4ead6', '#c99468', '#dde0cc'], o.seed);
      straws(c, o, 9, 0, 0, 1.05, 0.55);
      mirrored(c, 1, [[1, 0.45, 0.55, 0.76, -0.1, 0.78], [-0.72, 0.8, -1.04, 0.45, -1.02, 0]]);
      inked(c, o, fill);
      shade(c, o, -0.04, 0, 1, 0.77);
      for (let i = 0; i < 7; i++) {
        dot(c, (hash(o.seed, i) - 0.5) * 1.3, (hash(o.seed, i + 12) - 0.5) * 0.9, 0.04, 0.035, 'rgba(130,80,40,0.5)');
      }
      shine(c, o, 0, 0, 0.95, 0.9, '#fffdf4');
      // A stray straw across it.
      if (hash(o.seed, 3) < 0.5) line(c, 0.07, '#c9a24c', -0.9, 0.55, -0.4, 0.75, 0.25, 0.95);
    },
  },

  farmChick: {
    shape: [0, 1, 0.78],
    colour: '#efe1a4',
    icon: [0.36, -0.05],
    draw(c, o) {
      const fill = pick(['#f3e6a8', '#eed9a0', '#f6eec4'], o.seed);
      const flee = o.mood === 'flee';
      const flap = flee ? 0.5 + Math.sin(o.t * 30) * 0.3 : 0;
      for (const side of [-1, 1]) foot(c, o, step(o, side, 0.3) - 0.05, 0.62, side);
      for (const side of [-1, 1]) {
        lumpy(c, -0.15, side * (0.68 + flap * 0.35), 0.5, 0.24 + flap * 0.2, 0.2, o.seed + side, 9);
        inked(c, o, '#dfc472');
      }
      lumpy(c, -0.25, 0, 0.82, 0.74, 0.16, o.seed, 15);
      inked(c, o, fill);
      shade(c, o, -0.25, 0, 0.82, 0.74);
      if (hash(o.seed, 2) < 0.6) {
        for (const side of [-1, 1]) line(c, 0.1, 'rgba(150,105,40,0.7)', -0.85, side * 0.2, -0.4, side * 0.3, 0.15, side * 0.2);
      }
      lumpy(c, 0.55, 0, 0.5, 0.5, 0.08, o.seed + 5, 11);
      inked(c, o, fill);
      shine(c, o, 0.55, 0, 0.5, 0.5);
      for (const side of [-1, 1]) eye(c, 0.72, side * 0.26, flee ? 0.17 : 0.12, undefined, flee ? '#fff' : '#1d120c');
      poly(c, [[0.95, -0.17], [1.38, 0], [0.95, 0.17]]);
      inked(c, o, '#e58a24', 0.8);
    },
  },

  farmTurnip: {
    shape: [0, 1.1, 0.95],
    colour: '#c48ab0',
    icon: [0.31, 0.35],
    draw(c, o) {
      const top = pick(['#8d4f86', '#9a5a7e', '#7c4c8c'], o.seed);
      tube(c, o, 0.08, '#e8d9b4', () => { c.moveTo(0.8, 0); c.quadraticCurveTo(1.3, -0.05, 1.55, 0.3); });
      lumpy(c, 0.05, 0, 0.95, 0.93, 0.05, o.seed, 13);
      inked(c, o, '#f1e7cc');
      // The purple shoulder, where it stood out of the soil.
      mirrored(c, 0.2, [[0.05, 0.5, 0.2, 0.9, -0.1, 0.9], [-0.55, 0.88, -0.88, 0.5, -0.89, 0]]);
      c.fillStyle = top;
      c.fill();
      for (let i = 0; i < 4; i++) {
        const x = 0.3 + i * 0.16, y = (hash(o.seed, i) - 0.5) * 1.1;
        line(c, o.line * 0.6, 'rgba(130,95,60,0.5)', x, y - 0.14, x + 0.07, y, x, y + 0.14);
      }
      shade(c, o, 0.05, 0, 0.95, 0.93);
      lumpy(c, 0.05, 0, 0.95, 0.93, 0.05, o.seed, 13);
      nib(c, o.line);
      shine(c, o, 0.05, 0, 0.95, 0.93);
      for (let i = -1; i <= 1; i++) {
        const a = Math.PI + i * 0.62 + (hash(o.seed, i + 5) - 0.5) * 0.3;
        c.save();
        c.translate(-0.55, i * 0.12);
        c.rotate(a + Math.sin(o.t * 1.5 + i + o.seed) * 0.04);
        lumpy(c, 0.72, 0, 0.55, 0.25, 0.3, o.seed + i, 11);
        inked(c, o, i ? '#5f8c38' : '#73a043');
        line(c, o.line * 0.8, '#cfdc9a', 0, 0, 1.05, 0);
        c.restore();
      }
    },
  },

  farmHen: {
    shape: [-0.1, 1.05, 0.76],
    colour: '#a8582c',
    icon: [0.34, -0.02],
    draw(c, o) {
      const [fill, wing] = pick([['#ae5a2c', '#8c421f'], ['#ece6d8', '#cfc6b4'], ['#6d6660', '#4d4742'], ['#c8813a', '#a2602a']], o.seed);
      const hunt = o.mood === 'hunt';
      const peck = hunt ? Math.max(0, Math.sin(o.t * 11 + o.seed)) * 0.32 : Math.max(0, Math.sin(o.t * 2.3 + o.seed * 3) - 0.7) * 0.6;
      for (const side of [-1, 1]) foot(c, o, step(o, side, 0.28), 0.62, side);
      // Fanned tail feathers.
      for (const k of [-2, 2, -1, 1, 0]) {
        const a = Math.PI + k * 0.27;
        wash(c, o, -0.65 + Math.cos(a) * 0.45, Math.sin(a) * 0.52, 0.45, 0.17, wing, a);
      }
      mirrored(c, 0.55, [[0.55, 0.5, 0.2, 0.74, -0.25, 0.72], [-0.7, 0.68, -0.95, 0.35, -0.95, 0]]);
      inked(c, o, fill);
      shade(c, o, -0.2, 0, 0.76, 0.72);
      for (const side of [-1, 1]) {
        const lift = hunt ? 0.14 + Math.sin(o.t * 14) * 0.08 : 0;
        c.save();
        c.translate(0.15, side * 0.45);
        c.rotate(-side * lift);
        c.beginPath();
        c.moveTo(0.1, 0);
        c.bezierCurveTo(-0.15, side * 0.34, -0.7, side * 0.28, -1.0, -side * 0.08);
        c.bezierCurveTo(-0.6, -side * 0.18, -0.2, -side * 0.18, 0.1, 0);
        inked(c, o, wing);
        for (const k of [0, 1]) line(c, o.line * 0.6, INK, -0.3 - k * 0.22, side * 0.16, -0.55 - k * 0.22, 0);
        c.restore();
      }
      shine(c, o, -0.25, 0, 0.66, 0.6);
      wash(c, o, 0.56 + peck * 0.5, 0, 0.38, 0.33, fill);
      const x = 0.72 + peck;
      for (const side of [-1, 1]) wash(c, o, x + 0.14, side * 0.17, 0.11, 0.09, '#cf2f26', 0, 0.7);
      poly(c, [[x + 0.22, -0.13], [x + 0.62, 0], [x + 0.22, 0.13]]);
      inked(c, o, '#eeaa30', 0.8);
      wash(c, o, x, 0, 0.29, 0.27, fill);
      for (const side of [-1, 1]) eye(c, x + 0.1, side * 0.18, 0.09, prowl(o), '#f4c040');
      // The comb: a row of red bumps over the crown.
      for (const [dx, r] of [[-0.2, 0.09], [-0.06, 0.12], [0.1, 0.1]]) wash(c, o, x + dx, 0, r, r * 0.85, '#d8342a', 0, 0.7);
    },
  },

  farmBucket: {
    shape: [0, 1, 1],
    colour: '#92a3aa',
    icon: [0.39, 0],
    draw(c, o) {
      const metal = pick(['#9fb0b6', '#8ca0aa', '#a8b4b2', '#b9685a', '#6f94a8'], o.seed);
      const holds = Math.floor(hash(o.seed, 3) * 3);
      wash(c, o, 0, 0, 1, 1, metal);
      shade(c, o, 0, 0, 1, 1);
      wash(c, o, 0, 0, 0.8, 0.8, ['#6c9cb4', '#d3b25c', '#4e545a'][holds]);
      if (holds === 0) {
        oval(c, 0.15, 0.1, 0.35 + Math.sin(o.t * 2 + o.seed) * 0.03, 0.3);
        c.lineWidth = 0.05;
        c.strokeStyle = 'rgba(220,240,245,0.65)';
        c.stroke();
        dot(c, -0.3, -0.3, 0.22, 0.12, 'rgba(235,248,250,0.8)', -0.7);
      } else if (holds === 1) {
        for (let i = 0; i < 16; i++) {
          const a = i * 2.4, d = 0.64 * Math.sqrt((i + 0.5) / 16);
          dot(c, Math.cos(a) * d, Math.sin(a) * d, 0.12, 0.07, i % 2 ? '#e8cf80' : '#a8853a', a + o.seed);
        }
      } else {
        dot(c, o.lx * -0.12, o.ly * -0.12, 0.56, 0.56, '#394048');
        dot(c, -o.lx * 0.4, -o.ly * 0.4, 0.2, 0.1, 'rgba(210,225,230,0.5)', 1);
      }
      shine(c, o, 0, 0, 1.6, 1.6, '#f2fbfc');
      // The handle, fallen to one side, with its wooden grip.
      tube(c, o, 0.09, '#6d747a', () => { c.moveTo(0, -0.97); c.bezierCurveTo(1.45, -0.95, 1.45, 0.95, 0, 0.97); });
      tube(c, o, 0.2, '#a9713c', () => { c.moveTo(1.08, -0.22); c.lineTo(1.08, 0.22); });
      for (const side of [-1, 1]) wash(c, o, 0, side * 0.96, 0.13, 0.13, '#70797e');
    },
  },

  farmGoose: {
    shape: [-0.05, 1.2, 0.72],
    colour: '#e6e2d8',
    icon: [0.29, -0.12],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const fill = pick(['#f1ede2', '#e9e6de', '#d8d0c0'], o.seed);
      const back = pick(['#b9b4a8', '#a9a397', '#998c76'], o.seed);
      for (const side of [-1, 1]) foot(c, o, step(o, side, 0.3) - 0.1, 0.6, side, '#e8801e');
      poly(c, [[-0.7, -0.3], [-1.45, -0.18], [-1.25, 0], [-1.45, 0.18], [-0.7, 0.3]]);
      inked(c, o, fill);
      mirrored(c, 0.62, [[0.6, 0.55, 0.15, 0.72, -0.3, 0.68], [-0.75, 0.62, -1.05, 0.25, -1.08, 0]]);
      inked(c, o, fill);
      shade(c, o, -0.2, 0, 0.85, 0.68);
      // Wings: folded along the back, or thrown wide in a rage.
      const beat = Math.sin(o.t * 13 + o.seed) * 0.14;
      for (const side of [-1, 1]) {
        c.beginPath();
        if (hunt) {
          const tip = side * (1.85 + beat);
          c.moveTo(0.35, side * 0.4);
          c.quadraticCurveTo(0.65, side * 1.3, 0.1, tip);
          c.lineTo(-0.18, side * 1.35);
          c.lineTo(-0.45, side * 1.6);
          c.lineTo(-0.56, side * 1.1);
          c.lineTo(-0.85, side * 1.2);
          c.quadraticCurveTo(-0.7, side * 0.6, -0.5, side * 0.35);
        } else {
          c.moveTo(0.35, side * 0.42);
          c.bezierCurveTo(0.1, side * 0.82, -0.6, side * 0.7, -1.12, side * 0.08);
          c.bezierCurveTo(-0.7, side * 0.16, -0.15, side * 0.12, 0.35, side * 0.42);
        }
        c.closePath();
        inked(c, o, back);
        for (const k of [0, 1, 2]) {
          if (hunt) line(c, o.line * 0.7, INK, 0.1 - k * 0.26, side * 0.65, 0.05 - k * 0.34, side * (1.3 - k * 0.12));
          else line(c, o.line * 0.7, '#f7f3e8', -0.05 - k * 0.24, side * (0.56 - k * 0.06), -0.35 - k * 0.24, side * (0.3 - k * 0.07));
        }
      }
      shine(c, o, -0.25, 0, 0.6, 0.45);
      // The neck: coiled back at rest, stretched out to bite.
      const hx = hunt ? 1.55 + Math.sin(o.t * 9) * 0.08 : 1.08;
      const hy = hunt ? Math.sin(o.t * 5 + o.seed) * 0.16 : Math.sin(o.t * 1.3 + o.seed) * 0.12;
      tube(c, o, 0.27, fill, () => { c.moveTo(0.4, 0); c.bezierCurveTo(0.75, -hy * 2, 0.85, hy * 2, hx, hy); });
      if (hunt) {
        // Gaping bill and tongue.
        for (const side of [-1, 1]) {
          poly(c, [[hx + 0.14, hy + side * 0.17], [hx + 0.68, hy + side * 0.27], [hx + 0.2, hy]]);
          inked(c, o, '#f08a1c', 0.8);
        }
        line(c, 0.1, '#d8506a', hx + 0.2, hy, hx + 0.56, hy + Math.sin(o.t * 20) * 0.08);
      } else {
        poly(c, [[hx + 0.14, hy - 0.17], [hx + 0.55, hy - 0.05], [hx + 0.55, hy + 0.05], [hx + 0.14, hy + 0.17]]);
        inked(c, o, '#f08a1c', 0.8);
      }
      wash(c, o, hx, hy, 0.27, 0.23, fill);
      shine(c, o, hx, hy, 0.27, 0.23);
      for (const side of [-1, 1]) {
        eye(c, hx + 0.05, hy + side * 0.15, 0.085, prowl(o), hunt ? '#ff9a2a' : '#fff8e4');
        if (hunt) line(c, o.line * 1.5, INK, hx - 0.1, hy + side * 0.27, hx + 0.19, hy + side * 0.11);
      }
    },
  },

  farmCabbage: {
    shape: [0, 1.02, 1.02],
    colour: '#83ab72',
    icon: [0.39, 0],
    draw(c, o) {
      const [outer, mid, heart] = pick([['#6f9a64', '#95bb78', '#c9dc9c'], ['#62907a', '#85ae8e', '#bcd4ae'], ['#77586e', '#98708a', '#c4a0ae']], o.seed);
      const turn = hash(o.seed, 1) * TAU;
      for (let i = 0; i < 5; i++) {
        const a = turn + (i / 5) * TAU;
        lumpy(c, Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0.62, 0.62, 0.2, o.seed + i, 12);
        inked(c, o, outer);
        for (const k of [-0.4, 0, 0.4]) {
          line(c, o.line * 0.8, 'rgba(230,242,205,0.75)', Math.cos(a) * 0.35, Math.sin(a) * 0.35, Math.cos(a + k * 0.3) * 0.75, Math.sin(a + k * 0.3) * 0.75, Math.cos(a + k) * 0.95, Math.sin(a + k) * 0.95);
        }
      }
      shade(c, o, 0, 0, 1.02, 1.02);
      lumpy(c, 0, 0, 0.64, 0.64, 0.1, o.seed, 13);
      inked(c, o, mid);
      // The heart: leaves folded one over another, each with a pale rib.
      for (let i = 0; i < 3; i++) {
        const a = turn + (i / 3) * TAU;
        const p = (da, d) => [Math.cos(a + da) * d, Math.sin(a + da) * d];
        line(c, o.line, INK, ...p(0, 0.62), ...p(1.0, 0.34), ...p(2.1, 0.08));
        line(c, o.line * 0.9, heart, ...p(1.3, 0.54), ...p(1.2, 0.3), ...p(2.1, 0.12));
      }
      dot(c, 0, 0, 0.1, 0.1, heart);
      shine(c, o, 0, 0, 0.75, 0.75);
    },
  },

  farmPiglet: {
    shape: [-0.02, 1.08, 0.72],
    colour: '#e9a39a',
    icon: [0.35, 0],
    draw(c, o) {
      const pink = pick(['#eda89e', '#e59a92', '#f2b8a4'], o.seed);
      const flee = o.mood === 'flee';
      for (const side of [-1, 1]) {
        wash(c, o, 0.34 + step(o, side, 0.24), side * 0.66, 0.2, 0.15, '#d9827e');
        wash(c, o, -0.66 - step(o, side, 0.24), side * 0.64, 0.2, 0.15, '#d9827e');
      }
      tube(c, o, 0.08, pink, () => {
        const w = Math.sin(o.t * (flee ? 14 : 3) + o.seed) * 0.08;
        c.moveTo(-0.95, 0);
        c.bezierCurveTo(-1.35, -0.1 + w, -1.45, 0.35, -1.22, 0.3 + w);
        c.bezierCurveTo(-1.05, 0.22, -1.2, 0, -1.45, 0.08 + w);
      });
      mirrored(c, 0.6, [[0.6, 0.55, 0.3, 0.6, 0, 0.58], [-0.4, 0.78, -1.02, 0.6, -1.02, 0]]);
      inked(c, o, pink);
      shade(c, o, -0.2, 0, 0.82, 0.66);
      if (hash(o.seed, 4) < 0.5) {
        for (let i = 0; i < 3; i++) {
          lumpy(c, -0.6 + i * 0.35, (hash(o.seed, i) - 0.5) * 0.7, 0.2, 0.15, 0.4, o.seed + i, 8);
          c.fillStyle = '#8c6a66';
          c.fill();
        }
      }
      shine(c, o, -0.25, 0, 0.75, 0.6);
      wash(c, o, 0.62, 0, 0.42, 0.43, pink);
      shine(c, o, 0.62, 0, 0.42, 0.43);
      wash(c, o, 1.02, 0, 0.17, 0.25, '#d9807e');
      for (const side of [-1, 1]) {
        dot(c, 1.07, side * 0.1, 0.04, 0.055, '#6a2c30');
        eye(c, 0.8, side * 0.25, flee ? 0.11 : 0.08, undefined, flee ? '#fff' : '#1d120c');
        const flop = flee ? -0.2 : Math.sin(o.phase * 0.5) * 0.06;
        c.beginPath();
        c.moveTo(0.34, side * 0.26);
        c.quadraticCurveTo(0.35 + flop, side * 0.85, 0.9 + flop, side * 0.68);
        c.quadraticCurveTo(0.72, side * 0.4, 0.62, side * 0.24);
        c.closePath();
        inked(c, o, '#dd8a84');
      }
    },
  },

  // Lying on its side, with milk escaping.
  farmChurn: {
    shape: [0, 1.15, 0.62],
    colour: '#aab4b4',
    icon: [0.3, -0.22],
    draw(c, o) {
      const metal = pick(['#b4bfc0', '#a4b0b6', '#bcc0b4'], o.seed);
      lumpy(c, 1.45, 0.12, 0.45, 0.55, 0.45, o.seed, 11);
      inked(c, o, '#f8f5ea', 0.7);
      for (let i = 0; i < 3; i++) dot(c, 1.6 + hash(o.seed, i) * 0.45, (hash(o.seed, i + 3) - 0.5) * 1.3, 0.07, 0.07, '#f8f5ea');
      const body = () => poly(c, [[-1.12, -0.6], [0.4, -0.6], [0.72, -0.34], [1.05, -0.33], [1.05, 0.33], [0.72, 0.34], [0.4, 0.6], [-1.12, 0.6]]);
      body();
      inked(c, o, metal);
      line(c, 0.24, 'rgba(70,80,95,0.28)', -1.05, -o.ly > 0 ? 0.42 : -0.42, 0.42, -o.ly > 0 ? 0.42 : -0.42);
      line(c, 0.1, 'rgba(250,255,255,0.8)', -0.95, o.ly > 0 ? 0.24 : -0.24, 0.3, o.ly > 0 ? 0.24 : -0.24);
      for (const x of [-0.85, 0.24]) {
        line(c, 0.13, '#76828a', x, -0.58, x, 0.58);
        line(c, o.line * 0.7, INK, x - 0.07, -0.58, x - 0.07, 0.58);
      }
      for (const side of [-1, 1]) tube(c, o, 0.1, '#8c979c', () => { c.moveTo(-0.05, side * 0.6); c.quadraticCurveTo(0.2, side * 1.02, 0.46, side * 0.56); });
      wash(c, o, 1.08, 0, 0.16, 0.42, '#98a4a8');
      wash(c, o, 1.1, 0, 0.08, 0.27, '#f8f5ea');
    },
  },

  farmDog: {
    shape: [0, 1.18, 0.66],
    colour: '#34302e',
    icon: [0.29, 0.12],
    draw(c, o) {
      const coat = pick(['#35302e', '#2c2a2e', '#6e4228'], o.seed);
      const white = '#f4eee0';
      const hunt = o.mood === 'hunt';
      const wag = Math.sin(o.t * (hunt ? 10 : 4) + o.seed) * 0.35;
      tube(c, o, 0.3, coat, () => { c.moveTo(-0.85, 0); c.quadraticCurveTo(-1.35, wag * 0.2, -1.65, wag); });
      line(c, 0.24, white, -1.53, wag * 0.77, -1.68, wag * 1.04);
      for (const side of [-1, 1]) {
        const s = step(o, side, hunt ? 0.34 : 0.18);
        wash(c, o, 0.55 + s, side * 0.55, 0.3, 0.15, white, side * 0.15);
        wash(c, o, -0.62 - s, side * 0.55, 0.33, 0.19, coat, side * -0.3);
        dot(c, -0.4 - s, side * 0.58, 0.11, 0.1, white);
      }
      mirrored(c, 0.6, [[0.6, 0.55, 0.3, 0.55, 0.05, 0.5], [-0.4, 0.4, -0.5, 0.62, -0.75, 0.5], [-1, 0.42, -1.05, 0.25, -1.04, 0]]);
      inked(c, o, coat);
      shade(c, o, -0.2, 0, 0.82, 0.55);
      // The white ruff.
      lumpy(c, 0.36, 0, 0.3, 0.53, 0.3, o.seed, 13);
      inked(c, o, white, 0.8);
      shine(c, o, -0.35, 0, 0.6, 0.45, 'rgba(255,250,228,0.3)');
      wash(c, o, 0.78, 0, 0.4, 0.42, coat);
      for (const side of [-1, 1]) {
        poly(c, [[0.62, side * 0.26], [0.48, side * 0.74], [0.9, side * 0.4]]);
        inked(c, o, coat);
      }
      if (hunt) {
        wash(c, o, 1.38 + Math.sin(o.t * 12) * 0.05, 0.08, 0.24, 0.13, '#e2687a', 0.2);
      }
      mirrored(c, 1.34, [[1.34, 0.2, 1.05, 0.2, 0.86, 0.22], [0.7, 0.2, 0.55, 0.1, 0.54, 0]]);
      inked(c, o, white);
      dot(c, 1.3, 0, 0.1, 0.12, '#231815');
      for (const side of [-1, 1]) eye(c, 0.9, side * 0.27, 0.11, prowl(o), '#e8b84a');
      shine(c, o, 0.74, 0, 0.38, 0.4, 'rgba(255,250,228,0.35)');
    },
  },

  farmSheep: {
    shape: [-0.08, 1.08, 0.86],
    colour: '#e8e0cc',
    icon: [0.35, -0.02],
    draw(c, o) {
      const wool = pick(['#eee7d4', '#e6dcc4', '#f4f0e4', '#d9cdb4'], o.seed);
      const face = pick(['#3c3230', '#4a3a34', '#2e2a2c'], o.seed);
      const flee = o.mood === 'flee';
      for (const side of [-1, 1]) {
        wash(c, o, 0.42 + step(o, side, 0.24), side * 0.8, 0.2, 0.13, face);
        wash(c, o, -0.68 - step(o, side, 0.24), side * 0.76, 0.2, 0.13, face);
      }
      // A cloud of curls: bumps round the edge, then the back over them.
      for (let i = 0; i < 13; i++) {
        const a = (i / 13) * TAU;
        wash(c, o, -0.18 + Math.cos(a) * 0.72, Math.sin(a) * 0.62, 0.27 + hash(o.seed, i) * 0.06, 0.27 + hash(o.seed, i) * 0.06, wool);
      }
      dot(c, -0.18, 0, 0.82, 0.7, wool);
      shade(c, o, -0.18, 0, 0.98, 0.86);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + o.seed, d = 0.58 * Math.sqrt((i + 0.5) / 9);
        const x = -0.2 + Math.cos(a) * d, y = Math.sin(a) * d * 0.85;
        c.beginPath();
        c.arc(x, y, 0.13, a, a + 3.6);
        c.lineWidth = o.line * 0.8;
        c.strokeStyle = 'rgba(120,96,70,0.65)';
        c.stroke();
      }
      shine(c, o, -0.2, 0, 0.8, 0.68, '#fffdf2');
      for (const side of [-1, 1]) wash(c, o, 0.66, side * 0.42, 0.14, 0.26, face, side * (flee ? 0.5 : -0.85));
      mirrored(c, 1.24, [[1.24, 0.22, 0.98, 0.34, 0.78, 0.34], [0.55, 0.34, 0.5, 0.2, 0.5, 0]]);
      inked(c, o, face);
      for (const side of [-1, 1]) eye(c, 0.93, side * 0.2, flee ? 0.14 : 0.1, undefined, '#f4ecd4');
      lumpy(c, 0.63, 0, 0.22, 0.27, 0.35, o.seed + 2, 9);
      inked(c, o, wool, 0.8);
      for (const side of [-1, 1]) dot(c, 1.16, side * 0.08, 0.035, 0.035, '#b99a90');
    },
  },

  farmBale: {
    shape: [0, 1.1, 0.74],
    colour: '#d2ac50',
    icon: [0.38, 0],
    draw(c, o) {
      const straw = pick(['#d8b458', '#cca64a', '#dfc06a', '#bfa552'], o.seed);
      for (let i = 0; i < 16; i++) {
        const x = -1.05 + hash(o.seed, i) * 2.1, side = i % 2 ? 1 : -1;
        line(c, 0.05, '#a9852f', x, side * 0.66, x + (hash(o.seed, i + 20) - 0.5) * 0.4, side * (0.82 + hash(o.seed, i + 40) * 0.14));
      }
      mirrored(c, 1.1, [[1.12, 0.5, 1.08, 0.72, 0.9, 0.74], [0.3, 0.7, -0.3, 0.78, -0.9, 0.73], [-1.1, 0.72, -1.14, 0.5, -1.1, 0]]);
      inked(c, o, straw);
      shade(c, o, 0, 0, 1.2, 0.8);
      for (let i = 0; i < 34; i++) {
        const x = -0.95 + hash(o.seed, i + 3) * 1.7, y = -0.62 + hash(o.seed, i + 70) * 1.24;
        const tilt = (hash(o.seed, i + 100) - 0.5) * 0.12;
        line(c, 0.04, i % 3 ? '#a5802c' : '#f4dc94', x, y, x + 0.26, y + tilt);
      }
      for (const x of [-0.45, 0.45]) {
        line(c, 0.13, '#8a5a2a', x, -0.73, x + 0.05, 0, x, 0.73);
        line(c, 0.04, '#e0b878', x + 0.03, -0.66, x + 0.07, 0, x + 0.03, 0.66);
      }
      shine(c, o, 0, 0, 1.1, 0.8);
    },
  },

  // Seen from above: straw hat, a coat on a crossbar, and hands of straw.
  farmScarecrow: {
    shape: [0, 0.8, 1.15],
    colour: '#96553c',
    icon: [0.33, 0],
    draw(c, o) {
      const coat = pick(['#a4503c', '#556e8c', '#6e7244', '#8c5a78'], o.seed);
      const flutter = Math.sin(o.t * 2.4 + o.seed) * 0.05;
      const tuft = (x, y, a) => {
        for (let i = -3; i <= 3; i++) {
          const t = a + i * 0.23 + flutter;
          const l = 0.34 + hash(o.seed, i + 9) * 0.16;
          line(c, 0.11, '#8a6a24', x, y, x + Math.cos(t) * l, y + Math.sin(t) * l);
          line(c, 0.065, '#ecc95e', x, y, x + Math.cos(t) * l, y + Math.sin(t) * l);
        }
      };
      // Legs of the post behind, and the crossbar.
      tube(c, o, 0.16, '#8c6238', () => { c.moveTo(0, 0); c.lineTo(-0.98, 0.04); });
      tuft(-0.62, 0.04, Math.PI);
      tube(c, o, 0.13, '#8c6238', () => { c.moveTo(0, -1.2); c.lineTo(0, 1.2); });
      for (const side of [-1, 1]) tuft(0, side * 1.02, side * Math.PI / 2);
      // Coat, with sleeves along the bar.
      poly(c, [[0.22, -0.98], [0.28, -0.42], [0.42, -0.3], [0.42, 0.3], [0.28, 0.42], [0.22, 0.98], [-0.2, 0.98], [-0.26, 0.5], [-0.75, 0.56 + flutter], [-0.62, 0.2], [-0.78, 0], [-0.62, -0.2], [-0.75, -0.56 + flutter], [-0.26, -0.5], [-0.2, -0.98]]);
      inked(c, o, coat);
      for (const y of [-0.76, -0.34, 0.34, 0.76]) line(c, 0.05, 'rgba(250,230,180,0.45)', -0.22, y, 0.25, y);
      line(c, 0.05, 'rgba(250,230,180,0.45)', -0.4, -0.45, -0.4, 0.45);
      poly(c, [[-0.55, 0.14], [-0.3, 0.14], [-0.3, 0.4], [-0.55, 0.4]]);
      inked(c, o, '#c9a24c', 0.7);
      shade(c, o, -0.1, 0, 0.6, 0.9);
      // A sacking face, stitched.
      wash(c, o, 0.55, 0, 0.36, 0.38, '#d8c29a');
      shade(c, o, 0.55, 0, 0.36, 0.38);
      for (const side of [-1, 1]) {
        dot(c, 0.72, side * 0.15, 0.085, 0.085, '#2a1c14');
        dot(c, 0.7, side * 0.15 - 0.025, 0.025, 0.025, '#fff');
      }
      line(c, o.line, INK, 0.81, -0.15, 0.92, 0, 0.81, 0.15);
      // Hat, pushed back: a wide brim, a crown, a band.
      wash(c, o, -0.02, 0, 0.58, 0.58, '#dcb758');
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        line(c, 0.04, '#a9832f', -0.02 + Math.cos(a) * 0.39, Math.sin(a) * 0.39, -0.02 + Math.cos(a) * 0.53, Math.sin(a) * 0.53);
      }
      shade(c, o, -0.02, 0, 0.58, 0.58);
      wash(c, o, -0.02, 0, 0.3, 0.3, '#c99c40');
      line(c, 0.11, '#8a3a34', -0.16, -0.25, 0.04, 0, -0.16, 0.25);
      shine(c, o, -0.02, 0, 0.3, 0.3);
    },
  },

  farmCow: {
    shape: [0.02, 1.15, 0.72],
    colour: '#d8d2c6',
    icon: [0.33, -0.03],
    draw(c, o) {
      const brown = hash(o.seed, 7) < 0.3;
      const hide = '#f3eee2';
      const patch = brown ? '#9a5c34' : '#322c2c';
      const swish = Math.sin(o.t * 1.4 + o.seed) * 0.5;
      tube(c, o, 0.08, hide, () => { c.moveTo(-1, 0); c.bezierCurveTo(-1.35, swish * 0.1, -1.3, swish * 0.7, -1.55, swish * 0.8); });
      lumpy(c, -1.57, swish * 0.82, 0.17, 0.11, 0.4, o.seed, 8);
      inked(c, o, patch, 0.8);
      for (const side of [-1, 1]) {
        wash(c, o, 0.48 + step(o, side), side * 0.62, 0.22, 0.14, '#54443c');
        wash(c, o, -0.7 - step(o, side), side * 0.62, 0.22, 0.14, '#54443c');
      }
      const body = () => mirrored(c, 0.68, [[0.66, 0.5, 0.45, 0.66, 0.15, 0.62], [-0.25, 0.56, -0.45, 0.8, -0.78, 0.66], [-1.08, 0.56, -1.08, 0.3, -1.06, 0]]);
      body();
      inked(c, o, hide);
      c.save();
      body();
      c.clip();
      for (let i = 0; i < 5; i++) {
        lumpy(c, -0.9 + i * 0.36 + (hash(o.seed, i) - 0.5) * 0.2, (i % 2 ? 1 : -1) * (0.15 + hash(o.seed, i + 5) * 0.4), 0.2 + hash(o.seed, i + 10) * 0.18, 0.2 + hash(o.seed, i + 15) * 0.16, 0.55, o.seed + i, 9);
        c.fillStyle = patch;
        c.fill();
      }
      c.restore();
      shade(c, o, -0.2, 0, 0.88, 0.66);
      for (const side of [-1, 1]) line(c, o.line * 0.8, 'rgba(80,60,50,0.55)', -0.78, side * 0.5, -0.62, side * 0.22, -0.9, side * 0.12);
      line(c, o.line * 0.8, 'rgba(80,60,50,0.55)', -0.8, 0, 0.4, 0);
      body();
      nib(c, o.line);
      shine(c, o, -0.2, 0, 0.85, 0.62);
      for (const side of [-1, 1]) {
        wash(c, o, 0.73, side * 0.45, 0.14, 0.26, patch, side * -1.0);
        tube(c, o, 0.09, '#e8d8ac', () => { c.moveTo(0.74, side * 0.22); c.quadraticCurveTo(0.74, side * 0.46, 0.96, side * 0.46); });
      }
      mirrored(c, 1.3, [[1.3, 0.24, 1.1, 0.26, 0.95, 0.33], [0.72, 0.42, 0.55, 0.25, 0.55, 0]]);
      inked(c, o, hide);
      for (const side of [-1, 1]) {
        lumpy(c, 0.85, side * 0.23, 0.2, 0.15, 0.3, o.seed + side, 8);
        c.fillStyle = patch;
        c.fill();
        eye(c, 0.93, side * 0.24, 0.09);
      }
      mirrored(c, 1.45, [[1.45, 0.3, 1.3, 0.34, 1.2, 0.3], [1.08, 0.24, 1.08, 0.1, 1.08, 0]]);
      inked(c, o, '#e8a8a0');
      for (const side of [-1, 1]) dot(c, 1.33, side * 0.13, 0.05, 0.07, '#7a3c3c');
    },
  },

  farmBull: {
    shape: [0, 1.15, 0.82],
    colour: '#7a3624',
    icon: [0.31, -0.03],
    draw(c, o) {
      const hide = pick(['#7e3824', '#63302a', '#8a4422', '#42322e'], o.seed);
      const hunt = o.mood === 'hunt';
      const swish = Math.sin(o.t * (hunt ? 7 : 1.5) + o.seed) * 0.55;
      tube(c, o, 0.09, hide, () => { c.moveTo(-0.95, 0); c.bezierCurveTo(-1.35, 0, -1.3, swish * 0.7, -1.58, swish * 0.75); });
      lumpy(c, -1.6, swish * 0.77, 0.19, 0.13, 0.5, o.seed, 8);
      inked(c, o, '#2a1a16', 0.8);
      for (const side of [-1, 1]) {
        const s = step(o, side, hunt ? 0.28 : 0.14);
        wash(c, o, 0.45 + s, side * 0.8, 0.26, 0.18, '#3a231c');
        wash(c, o, -0.68 - s, side * 0.6, 0.24, 0.16, '#3a231c');
      }
      // Huge in the shoulder, narrow in the hip.
      mirrored(c, 0.7, [[0.72, 0.62, 0.45, 0.94, 0.08, 0.82], [-0.2, 0.7, -0.3, 0.44, -0.55, 0.55], [-0.95, 0.66, -1.05, 0.3, -1.05, 0]]);
      inked(c, o, hide);
      shade(c, o, -0.1, 0, 0.98, 0.78);
      dot(c, 0.2 + o.lx * 0.1, o.ly * 0.1, 0.4, 0.55, 'rgba(255,170,110,0.2)');
      line(c, o.line, 'rgba(30,10,5,0.55)', -0.9, 0, 0.3, 0);
      for (const side of [-1, 1]) line(c, o.line, 'rgba(30,10,5,0.5)', 0.45, side * 0.3, 0.2, side * 0.62, -0.1, side * 0.56);
      shine(c, o, -0.1, 0, 0.9, 0.7);
      for (const side of [-1, 1]) {
        tube(c, o, 0.15, '#f0dfae', () => { c.moveTo(0.86, side * 0.24); c.bezierCurveTo(0.8, side * 0.82, 1.1, side * 0.96, 1.48, side * 0.66); });
        line(c, 0.07, '#6e5530', 1.32, side * 0.78, 1.48, side * 0.66);
        wash(c, o, 0.66, side * 0.5, 0.13, 0.22, hide, side * -1.1);
      }
      mirrored(c, 1.4, [[1.4, 0.28, 1.2, 0.26, 1.05, 0.34], [0.8, 0.5, 0.58, 0.3, 0.58, 0]]);
      inked(c, o, hide);
      lumpy(c, 0.76, 0, 0.18, 0.26, 0.5, o.seed, 10);
      inked(c, o, '#2e1a14', 0.6);
      wash(c, o, 1.3, 0, 0.16, 0.26, '#c78a78');
      for (const side of [-1, 1]) {
        dot(c, 1.37, side * 0.12, 0.045, 0.07, '#3a1410');
        eye(c, 1.02, side * 0.28, 0.1, prowl(o), hunt ? '#ff7a30' : '#f0d890');
        line(c, o.line * 2, INK, 0.86, side * 0.38, 1.18, side * (hunt ? 0.15 : 0.27));
      }
      oval(c, 1.5, 0, 0.11, 0.15);
      c.lineWidth = 0.06;
      c.strokeStyle = '#f2c94c';
      c.stroke();
      if (hunt) {
        for (const side of [-1, 1]) {
          const f = (o.t * 2 + (side > 0 ? 0.3 : 0)) % 1;
          lumpy(c, 1.55 + f * 0.6, side * (0.22 + f * 0.4), 0.1 + f * 0.15, 0.08 + f * 0.12, 0.4, o.seed, 8);
          c.fillStyle = `rgba(250,246,232,${0.85 * (1 - f)})`;
          c.fill();
        }
      }
    },
  },

  farmTractor: {
    shape: [-0.05, 1.3, 0.98],
    colour: '#c2362a',
    icon: [0.3, 0.08],
    draw(c, o) {
      const paint = pick(['#c8382a', '#3f7a42', '#3a6a9a', '#d0622a'], o.seed);
      const hunt = o.mood === 'hunt';
      const roll = (o.phase * 0.06) % 0.26;
      const shake = hunt ? Math.sin(o.t * 40) * 0.015 : Math.sin(o.t * 22) * 0.006;
      // The plough it drags.
      tube(c, o, 0.11, '#4a4440', () => { c.moveTo(-0.6, 0); c.lineTo(-1.36, 0); c.moveTo(-1.36, -0.92); c.lineTo(-1.36, 0.92); });
      for (const y of [-0.8, -0.4, 0, 0.4, 0.8]) {
        c.beginPath();
        c.moveTo(-1.28, y - 0.13);
        c.quadraticCurveTo(-1.68, y - 0.1, -1.76, y + 0.2);
        c.quadraticCurveTo(-1.52, y + 0.06, -1.28, y + 0.12);
        c.closePath();
        inked(c, o, '#aab2b4', 0.8);
      }
      const wheel = (x, y, rx, ry) => {
        const tyre = () => poly(c, [[x - rx + 0.1, y - ry], [x + rx - 0.1, y - ry], [x + rx, y - ry + 0.1], [x + rx, y + ry - 0.1], [x + rx - 0.1, y + ry], [x - rx + 0.1, y + ry], [x - rx, y + ry - 0.1], [x - rx, y - ry + 0.1]]);
        tyre();
        inked(c, o, '#37302c');
        for (let tx = x - rx + 0.05 + roll; tx < x + rx - 0.12; tx += 0.26) {
          line(c, 0.07, '#72665c', tx, y - ry + 0.04, tx + 0.1, y, tx, y + ry - 0.04);
        }
      };
      for (const side of [-1, 1]) {
        wheel(-0.5, side * 0.72, 0.52, 0.27);
        wheel(0.86, side * 0.6, 0.29, 0.17);
      }
      c.save();
      c.translate(0, shake);
      tube(c, o, 0.1, '#4a4440', () => { c.moveTo(0.86, -0.5); c.lineTo(0.86, 0.5); });
      // Bonnet and grille.
      poly(c, [[-0.1, -0.4], [1.18, -0.3], [1.3, -0.2], [1.3, 0.2], [1.18, 0.3], [-0.1, 0.4]]);
      inked(c, o, paint);
      shade(c, o, 0.55, 0, 0.8, 0.4);
      line(c, o.line, INK, 0.05, 0, 1.14, 0);
      for (const y of [-0.16, -0.06, 0.06, 0.16]) line(c, o.line * 0.8, INK, 1.16, y, 1.28, y);
      shine(c, o, 0.6, 0, 0.75, 0.38);
      for (const side of [-1, 1]) {
        // Headlamps, which glare when it has seen you.
        wash(c, o, 1.18, side * 0.34, 0.1, 0.11, hunt ? '#ffef9a' : '#f4ecd0');
        if (hunt) {
          poly(c, [[1.28, side * 0.28], [2.0, side * 0.2], [1.95, side * 0.68], [1.28, side * 0.42]]);
          c.fillStyle = 'rgba(255,244,170,0.35)';
          c.fill();
          line(c, o.line * 1.6, INK, 1.04, side * 0.4, 1.3, side * 0.24);
        }
        // Mudguards over the big wheels.
        poly(c, [[-0.98, side * 0.44], [-0.08, side * 0.44], [0.04, side * 0.72], [-0.2, side * 0.78], [-0.86, side * 0.78]]);
        inked(c, o, paint);
      }
      // Cab roof.
      poly(c, [[-0.82, -0.44], [0.02, -0.44], [0.12, -0.34], [0.12, 0.34], [0.02, 0.44], [-0.82, 0.44], [-0.9, 0.34], [-0.9, -0.34]]);
      inked(c, o, '#efe4c2');
      poly(c, [[-0.02, -0.34], [0.08, -0.27], [0.08, 0.27], [-0.02, 0.34]]);
      inked(c, o, '#8cc0cc', 0.6);
      shade(c, o, -0.4, 0, 0.55, 0.45);
      shine(c, o, -0.4, 0, 0.5, 0.42);
      wash(c, o, -0.55, 0, 0.11, 0.11, '#ee9a20');
      wash(c, o, 0.36, 0.22, 0.1, 0.1, '#55483e');
      dot(c, 0.36, 0.22, 0.05, 0.05, '#1d120c');
      c.restore();
      for (let i = 0; i < 3; i++) {
        const f = (o.t * (hunt ? 1.6 : 0.6) + i / 3) % 1;
        lumpy(c, 0.36 - f * 0.9, 0.22 + f * 0.5, 0.07 + f * 0.2, 0.06 + f * 0.17, 0.4, o.seed + i, 9);
        c.fillStyle = hunt ? `rgba(60,48,40,${0.55 * (1 - f)})` : `rgba(150,140,128,${0.45 * (1 - f)})`;
        c.fill();
      }
    },
  },

  farmNettles: {
    shape: [0, 1, 1],
    colour: '#3f6e34',
    icon: [0.39, 0],
    draw(c, o) {
      const turn = hash(o.seed, 1) * TAU;
      const leaf = (a, base, length, fill) => {
        c.save();
        c.rotate(a);
        c.translate(base, 0);
        // Saw-toothed, pointed leaves.
        c.beginPath();
        c.moveTo(0, 0);
        for (let i = 1; i <= 4; i++) {
          const x = (i / 5) * length, w = Math.sin((i / 5) * Math.PI) * length * 0.34 + length * 0.07;
          c.lineTo(x - length * 0.06, w * 0.78);
          c.lineTo(x + length * 0.07, w);
        }
        c.lineTo(length, 0);
        for (let i = 4; i >= 1; i--) {
          const x = (i / 5) * length, w = Math.sin((i / 5) * Math.PI) * length * 0.34 + length * 0.07;
          c.lineTo(x + length * 0.07, -w);
          c.lineTo(x - length * 0.06, -w * 0.78);
        }
        c.closePath();
        inked(c, o, fill, 0.8);
        line(c, o.line * 0.7, '#b8d08a', 0.04, 0, length * 0.8, 0);
        c.restore();
      };
      for (let i = 0; i < 6; i++) leaf(turn + (i / 6) * TAU, 0.14, 1.02 + hash(o.seed, i) * 0.16, i % 2 ? '#3d6a30' : '#4a7c38');
      for (let i = 0; i < 4; i++) leaf(turn + 0.5 + (i / 4) * TAU + Math.sin(o.t + i + o.seed) * 0.04, 0.04, 0.68, '#66983f');
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + o.seed, d = 0.12 + 0.35 * hash(o.seed, i + 8);
        dot(c, Math.cos(a) * d, Math.sin(a) * d, 0.055, 0.055, '#ece8cc');
      }
      // Stinging hairs.
      for (let i = 0; i < 18; i++) {
        const a = turn + (i / 18) * TAU;
        const r = 0.86 + hash(o.seed, i + 30) * 0.18;
        line(c, o.line * 0.5, 'rgba(245,250,225,0.9)', Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * (r + 0.18), Math.sin(a) * (r + 0.18));
      }
    },
  },
};

// ---------------------------------------------------------------- ground
// Yard straw, then mud and prints, cobbles and tyre tracks, furrows and pasture, and hedged fields.

// Loose straw and spilt chaff.
function chaff(c, box, size) {
  for (const [n, colour, width] of [[0, 'rgba(238,212,128,0.75)', 0.022], [1, 'rgba(150,116,54,0.42)', 0.016], [2, 'rgba(250,232,164,0.6)', 0.012]]) {
    c.beginPath();
    eachCell(box, size, 0.3, (ix, iy, x, y) => {
      for (let i = 0; i < 2; i++) {
        const k = n * 8 + i;
        const px = x + cellRandom(ix, iy, 0, k) * size, py = y + cellRandom(ix, iy, 0, k + 2) * size;
        const a = cellRandom(ix, iy, 0, k + 4) * TAU, l = size * (0.1 + cellRandom(ix, iy, 0, k + 6) * 0.2);
        c.moveTo(px, py);
        c.quadraticCurveTo(px + Math.cos(a + 0.2) * l * 0.5, py + Math.sin(a + 0.2) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l);
      }
    });
    c.strokeStyle = colour;
    c.lineWidth = size * width;
    c.lineCap = 'round';
    c.stroke();
  }
}

// Churned mud, hoof prints and puddles.
function mud(c, box, size) {
  eachCell(box, size, 0.4, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 1, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.3) {
      const rot = rand(3) * 3;
      fillBlot(c, px, py, size * 0.3, size * 0.2, rot, 'rgba(134,96,54,0.24)');
      fillBlot(c, px + size * 0.04, py, size * 0.2, size * 0.13, rot, 'rgba(120,86,50,0.22)');
      if (rand(4) < 0.6) {
        fillBlot(c, px, py, size * 0.14, size * 0.085, rot, 'rgba(126,152,152,0.45)');
        fillBlot(c, px - size * 0.03, py - size * 0.025, size * 0.06, size * 0.022, rot, 'rgba(232,240,224,0.6)');
      }
    } else if (rand(0) < 0.62) {
      // A wandering line of cloven prints.
      const a = rand(5) * TAU;
      c.beginPath();
      for (let i = 0; i < 5; i++) {
        const d = (i - 2) * size * 0.16, side = i % 2 ? 1 : -1;
        const hx = px + Math.cos(a) * d - Math.sin(a) * side * size * 0.045;
        const hy = py + Math.sin(a) * d + Math.cos(a) * side * size * 0.045;
        for (const half of [-1, 1]) {
          blot(c, hx - Math.sin(a) * half * size * 0.019, hy + Math.cos(a) * half * size * 0.019, size * 0.036, size * 0.015, a - half * 0.2);
        }
      }
      c.fillStyle = 'rgba(112,78,42,0.34)';
      c.fill();
    } else if (rand(0) < 0.8) {
      // Weeds at the edge of the muck.
      c.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = rand(i + 6) * TAU, d = rand(i + 16) * size * 0.1;
        blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d, size * 0.06, size * 0.022, a);
      }
      c.fillStyle = 'rgba(112,134,56,0.4)';
      c.fill();
    }
  });
}

// Patches of cobbles, and the double track of a tractor.
function yard(c, box, size) {
  eachCell(box, size, 0.5, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 2, n);
    const px = x + size * (0.3 + rand(1) * 0.4), py = y + size * (0.3 + rand(2) * 0.4);
    if (rand(0) < 0.35) {
      for (const [tone, colour] of [[0, 'rgba(176,166,140,0.55)'], [1, 'rgba(206,194,160,0.55)']]) {
        c.beginPath();
        for (let row = -3; row <= 3; row++) {
          for (let col = -3; col <= 3; col++) {
            const k = (row + 3) * 7 + col + 3;
            if ((row * row + col * col > 8 + rand(k + 10) * 5) || (rand(k + 70) > 0.5) !== !!tone) continue;
            blot(c, px + (col + (row & 1) * 0.5) * size * 0.085, py + row * size * 0.072, size * 0.037, size * 0.03, rand(k + 130) - 0.5);
          }
        }
        c.fillStyle = colour;
        c.fill();
      }
    } else if (rand(0) < 0.65) {
      // Tyre tracks: two bands of chevrons on a curve.
      const a = rand(3) * TAU, bend = (rand(4) - 0.5) * 0.7;
      c.save();
      c.translate(px, py);
      c.rotate(a);
      c.beginPath();
      for (const lane of [-0.11, 0.11]) {
        for (let i = -9; i <= 9; i++) {
          const t = i / 14;
          const tx = t * size, ty = lane * size + bend * t * t * size;
          c.moveTo(tx, ty - size * 0.04);
          c.lineTo(tx + size * 0.028, ty);
          c.lineTo(tx, ty + size * 0.04);
        }
      }
      c.strokeStyle = 'rgba(116,82,44,0.2)';
      c.lineWidth = size * 0.02;
      c.lineCap = 'round';
      c.stroke();
      c.restore();
    }
  });
}

// Ploughed strips and grazing, side by side.
function fields(c, box, size) {
  eachCell(box, size, 0.3, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 3, n);
    const kind = rand(0);
    if (kind > 0.8) return;
    const px = x + size * (0.35 + rand(1) * 0.3), py = y + size * (0.35 + rand(2) * 0.3);
    const w = size * (0.32 + rand(3) * 0.14), h = size * (0.25 + rand(4) * 0.12);
    c.save();
    c.translate(px, py);
    c.rotate((rand(5) - 0.5) * 0.7);
    if (kind < 0.45) {
      c.fillStyle = 'rgba(150,108,60,0.18)';
      c.fillRect(-w, -h, w * 2, h * 2);
      c.beginPath();
      for (let i = 0; i < 9; i++) {
        const yy = -h + ((i + 0.5) / 9) * h * 2;
        c.moveTo(-w * 0.96, yy);
        c.quadraticCurveTo(0, yy + h * 0.06, w * 0.96, yy);
      }
      c.strokeStyle = 'rgba(112,76,40,0.24)';
      c.lineWidth = h * 0.085;
      c.lineCap = 'round';
      c.stroke();
    } else {
      // Pasture, with darker tufts and daisies.
      for (let i = 0; i < 4; i++) fillBlot(c, (rand(i + 6) - 0.5) * w, (rand(i + 10) - 0.5) * h, w * 0.6, h * 0.65, rand(i + 14), 'rgba(122,146,62,0.2)');
      for (const [colour, r, from] of [['rgba(96,122,46,0.3)', 0.024, 20], ['rgba(248,244,214,0.7)', 0.009, 60]]) {
        c.beginPath();
        for (let i = 0; i < 16; i++) blot(c, (rand(from + i) - 0.5) * w * 1.6, (rand(from + 17 + i) - 0.5) * h * 1.6, size * r, size * r * 0.8);
        c.fillStyle = colour;
        c.fill();
      }
    }
    c.restore();
  });
}

// The whole farm: whole fields of crop, hedgerows with trees in them, and a lane.
function countryside(c, box, size) {
  const colours = ['rgba(128,148,60,0.2)', 'rgba(222,190,80,0.24)', 'rgba(150,104,62,0.18)', 'rgba(168,176,84,0.2)'];
  eachCell(box, size, 0.2, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 4, n);
    c.fillStyle = colours[Math.floor(rand(0) * colours.length)];
    c.fillRect(x + size * 0.02, y + size * 0.02, size * 0.96, size * 0.96);
    // Drill rows across the field.
    const across = rand(1) > 0.5;
    c.beginPath();
    for (let i = 1; i < 12; i++) {
      const d = (i / 12) * size;
      c.moveTo(x + (across ? d : size * 0.05), y + (across ? size * 0.05 : d));
      c.lineTo(x + (across ? d : size * 0.95), y + (across ? size * 0.95 : d));
    }
    c.strokeStyle = 'rgba(120,100,40,0.14)';
    c.lineWidth = size * 0.018;
    c.stroke();
    // Hedges along the top and left.
    c.beginPath();
    for (let i = 0; i < 18; i++) {
      for (const [hx, hy, k] of [[x + (i / 18) * size, y, i], [x, y + (i / 18) * size, i + 18]]) {
        if (rand(k + 2) < 0.12) continue; // a gap for the gate
        const r = size * (0.018 + rand(k + 40) * 0.02);
        blot(c, hx + (rand(k + 80) - 0.5) * size * 0.02, hy + (rand(k + 120) - 0.5) * size * 0.02, r, r * 0.9);
      }
    }
    c.fillStyle = 'rgba(86,112,46,0.45)';
    c.fill();
    if (rand(160) < 0.25) {
      // A lane winding through.
      c.beginPath();
      c.moveTo(x, y + rand(161) * size);
      c.bezierCurveTo(x + size * 0.3, y + rand(162) * size, x + size * 0.7, y + rand(163) * size, x + size, y + rand(164) * size);
      c.strokeStyle = 'rgba(232,214,166,0.6)';
      c.lineWidth = size * 0.035;
      c.stroke();
    }
  });
}

// Bits of chaff and the odd feather on the breeze, in screen pixels.
function ambience(c, { width, height, time, still }) {
  const t = still ? 0 : time;
  const wrap = (v, m) => ((v % m) + m) % m;
  c.beginPath();
  for (let i = 0; i < 12; i++) {
    const x = wrap(hash(i, 1) * width + t * (14 + hash(i, 2) * 16), width);
    const y = wrap(hash(i, 3) * height + t * (4 + hash(i, 4) * 6) + Math.sin(t + i) * 10, height);
    blot(c, x, y, 3.2, 0.8, t * (hash(i, 5) - 0.5) * 3 + i);
  }
  c.fillStyle = 'rgba(255,238,170,0.7)';
  c.fill();
  c.beginPath();
  for (let i = 0; i < 3; i++) {
    const x = wrap(hash(i, 6) * width + t * 9 + Math.sin(t * 0.8 + i * 2) * 30, width);
    const y = wrap(hash(i, 7) * height + t * 11, height);
    blot(c, x, y, 6, 2, Math.sin(t * 1.3 + i) * 0.8);
  }
  c.fillStyle = 'rgba(255,252,242,0.7)';
  c.fill();
}

export default {
  art,
  ground: {
    base: '#c3ae63',
    shadow: 'rgba(72,54,16,0.27)',
    dust: '#dcc486',
    mottle: ['rgba(240,218,130,0.16)', 'rgba(124,120,48,0.11)'],
    layers: [[61440, countryside], [15360, fields], [3840, yard], [960, mud], [240, chaff]],
  },
  accent: '#8a6a14',
  ambience,
};
