// The Forest's drawings: an autumn woodland floor (see index.js for the format).
import {
  INK, TAU, blot, cellRandom, dot, eachCell, eye, fillBlot, hash, inked, leg, line, lumpy, nib, oval,
  pick, prowl, shade, shine, wash,
} from '../paint.js';

// ---------------------------------------------------------------- local brushes

// A thick round-ended stroke with an ink edge: tails, legs, stalks. `path` begins and traces it.
function tube(c, o, path, width, fill) {
  c.lineCap = c.lineJoin = 'round';
  path();
  c.lineWidth = width + o.line * 1.7;
  c.strokeStyle = INK;
  c.stroke();
  path();
  c.lineWidth = width;
  c.strokeStyle = fill;
  c.stroke();
}

const limb = (c, o, width, fill, hx, hy, kx, ky, fx, fy) => tube(c, o, () => {
  c.beginPath();
  c.moveTo(hx, hy);
  c.quadraticCurveTo(kx, ky, fx, fy);
}, width, fill);

// A closed curve from a start point and a run of bezier sextuples.
function path(c, start, curves) {
  c.beginPath();
  c.moveTo(start[0], start[1]);
  for (const k of curves) c.bezierCurveTo(...k);
  c.closePath();
}

// A shape symmetrical about the x axis: `top` runs from the nose (on the axis) to the tail (on the
// axis) along the side of negative y; the other side mirrors it.
function mirrored(c, start, top) {
  c.beginPath();
  c.moveTo(start[0], start[1]);
  for (const k of top) c.bezierCurveTo(...k);
  for (let i = top.length - 1; i >= 0; i--) {
    const [ax, ay, bx, by] = top[i];
    const [x, y] = i ? top[i - 1].slice(4) : start;
    c.bezierCurveTo(bx, -by, ax, -ay, x, -y);
  }
  c.closePath();
}

// Short strokes of fur, all swept towards the tail.
function fur(c, o, x, rx, ry, colour, n, length = 0.14) {
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = hash(o.seed, i + 40) * TAU, d = Math.sqrt(hash(o.seed, i + 80)) * 0.82;
    const px = x + Math.cos(a) * d * rx, py = Math.sin(a) * d * ry;
    c.moveTo(px + length * 0.5, py);
    c.lineTo(px - length * 0.5, py * 1.08);
  }
  c.lineWidth = o.line * 0.55;
  c.strokeStyle = colour;
  c.lineCap = 'round';
  c.stroke();
}

function triangle(c, o, x0, y0, x1, y1, x2, y2, fill, weight = 1) {
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.lineTo(x2, y2);
  c.closePath();
  inked(c, o, fill, weight);
}

const step = (o, offset, size) => Math.sin(o.phase + offset) * size;

// ---------------------------------------------------------------- kinds

const art = {
  forestBeechnut: {
    shape: [0, 1, 0.9],
    colour: '#8c5a32',
    icon: [0.4, 0],
    draw(c, o) {
      // The prickly husk, split into four.
      const turn = hash(o.seed, 1) * 0.7 + 0.4;
      const husk = pick(['#b08a4c', '#9c8448', '#ac7c44'], o.seed);
      for (let i = 0; i < 4; i++) {
        const a = turn + (i / 4) * TAU;
        const at = (d, b) => [Math.cos(a + b) * d, Math.sin(a + b) * d];
        path(c, at(0.15, -1.2), [
          [...at(0.7, -0.85), ...at(0.95, -0.45), ...at(1.18, 0)],
          [...at(0.95, 0.45), ...at(0.7, 0.85), ...at(0.15, 1.2)],
        ]);
        inked(c, o, husk, 0.85);
        for (const [d, b] of [[0.8, -0.5], [0.8, 0.5], [0.98, 0]]) {
          line(c, o.line * 0.8, INK, ...at(d, b), ...at(d + 0.24, b * 1.35));
        }
        line(c, o.line * 0.7, 'rgba(80,50,20,0.45)', ...at(0.3, 0), ...at(0.9, 0));
      }
      // The three-cornered nut.
      c.save();
      c.rotate(turn + 0.7);
      path(c, [0.86, 0], [
        [0.4, 0.16, 0.05, 0.72, -0.34, 0.6],
        [-0.56, 0.42, -0.56, -0.42, -0.34, -0.6],
        [0.05, -0.72, 0.4, -0.16, 0.86, 0],
      ]);
      inked(c, o, pick(['#8e4e28', '#7c4426', '#9c5c2c'], o.seed));
      line(c, o.line * 0.8, '#4e2812', -0.44, 0, 0.1, 0.04, 0.8, 0);
      dot(c, -0.08, -0.24, 0.3, 0.11, 'rgba(255,214,160,0.55)', 0.35);
      c.restore();
    },
  },

  forestWoodlouse: {
    shape: [0, 1.05, 0.72],
    colour: '#6f7580',
    icon: [0.37, 0],
    draw(c, o) {
      const flee = o.mood === 'flee';
      const slate = pick(['#7b828e', '#6c7280', '#847c78'], o.seed);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const x = 0.55 - i * 0.24;
          const s = step(o, i * 2.1 + (side > 0 ? Math.PI : 0), 0.1);
          line(c, o.line * 1.2, INK, x, side * 0.45, x + s, side * 0.9);
        }
        const wave = Math.sin(o.t * (flee ? 12 : 4) + side + o.seed) * 0.08;
        leg(c, o.line, INK, 0.85, side * 0.2, 1.14, side * (0.5 + wave), 1.38, side * (flee ? 0.3 : 0.6 + wave));
        line(c, o.line * 1.4, INK, -0.85, side * 0.14, -1.14, side * 0.24);
      }
      const outline = () => mirrored(c, [1.02, 0], [
        [1.04, -0.42, 0.72, -0.62, 0.3, -0.68],
        [-0.45, -0.76, -1.04, -0.46, -1.04, 0],
      ]);
      outline();
      inked(c, o, slate);
      // Overlapping plates.
      for (let i = 0; i < 6; i++) {
        const x = 0.6 - i * 0.26;
        const w = 0.66 - Math.max(0, i - 3) * 0.12;
        line(c, o.line * 0.9, INK, x - 0.08, -w, x + 0.18, 0, x - 0.08, w);
        line(c, o.line, 'rgba(220,228,236,0.45)', x - 0.15, -w * 0.8, x + 0.09, 0, x - 0.15, w * 0.8);
      }
      shade(c, o, 0, 0, 1, 0.68);
      shine(c, o, 0, 0, 0.95, 0.66);
      for (const side of [-1, 1]) dot(c, 0.82, side * 0.3, 0.09, 0.09, '#171310');
    },
  },

  forestAcorn: {
    shape: [0, 1.12, 0.7],
    colour: '#c29048',
    icon: [0.39, 0],
    draw(c, o) {
      const nut = pick(['#d09a48', '#c08838', '#a8a248', '#b87a38'], o.seed);
      const cup = pick(['#8a6236', '#7a5a34', '#946c3a'], o.seed);
      mirrored(c, [1.16, 0], [
        [1.0, -0.14, 0.98, -0.62, 0.3, -0.66],
        [-0.3, -0.7, -0.6, -0.5, -0.6, 0],
      ]);
      inked(c, o, nut);
      shade(c, o, 0.18, 0, 0.8, 0.62);
      for (const k of [-0.34, 0, 0.34]) line(c, o.line * 0.5, 'rgba(110,70,20,0.45)', -0.2, k * 1.4, 0.45, k * 1.6, 1.0, k * 0.25);
      shine(c, o, 0.2, 0, 0.8, 0.64);
      line(c, o.line * 1.4, INK, 1.1, 0, 1.24, 0);
      // The scaly cup and its stalk.
      tube(c, o, () => {
        c.beginPath();
        c.moveTo(-0.9, 0);
        c.quadraticCurveTo(-1.2, 0, -1.34, 0.24);
      }, 0.13, '#6e4e28');
      mirrored(c, [-0.14, 0], [
        [-0.16, -0.4, 0.02, -0.74, -0.34, -0.74],
        [-0.8, -0.72, -1.04, -0.4, -1.04, 0],
      ]);
      inked(c, o, cup);
      for (let row = 0; row < 3; row++) {
        for (let i = -2; i <= 2; i++) {
          const x = -0.28 - row * 0.25, y = (i + (row % 2) * 0.5) * 0.27;
          if (Math.abs(y) > 0.66 - row * 0.12) continue;
          line(c, o.line * 0.6, 'rgba(50,28,8,0.75)', x, y - 0.12, x - 0.17, y, x, y + 0.12);
        }
      }
      shade(c, o, -0.55, 0, 0.48, 0.7);
      shine(c, o, -0.55, 0, 0.5, 0.7);
    },
  },

  forestCentipede: {
    shape: [-0.15, 1.35, 0.55],
    colour: '#b0522a',
    icon: [0.3, 0.2],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const fill = pick(['#c05a2a', '#b04a28', '#c86c2c'], o.seed);
      const n = 11;
      const at = (i) => {
        const x = 0.72 - i * 0.21;
        return [x, Math.sin(o.phase * 0.7 - i * 0.75) * 0.17 * (i / n + 0.25)];
      };
      for (let i = 0; i < n; i++) {
        const [x, y] = at(i);
        for (const side of [-1, 1]) {
          const s = step(o, i * 1.1 + (side > 0 ? Math.PI : 0), 0.13);
          const reach = i === n - 1 ? -0.34 : -0.1;
          leg(c, o.line * 1.3, INK, x, y + side * 0.15, x + s, y + side * 0.46, x + s + reach, y + side * 0.66);
        }
      }
      for (let i = n - 1; i >= 0; i--) {
        const [x, y] = at(i);
        const w = i > 8 ? 0.21 : 0.27;
        wash(c, o, x, y, 0.17, w, fill, 0, 0.8);
        dot(c, x + o.lx * 0.07, y + o.ly * 0.12, 0.08, 0.06, 'rgba(255,210,140,0.6)');
      }
      for (const side of [-1, 1]) {
        const wave = Math.sin(o.t * (hunt ? 11 : 4) + side * 2 + o.seed) * 0.14;
        c.beginPath();
        c.moveTo(1.05, side * 0.15);
        c.quadraticCurveTo(1.5, side * (0.2 + wave), 1.55, side * (0.72 + wave));
        nib(c, o.line);
        // The poison claws.
        const gape = hunt ? 0.5 + Math.sin(o.t * 13) * 0.07 : 0.3;
        c.beginPath();
        c.moveTo(0.88, side * 0.26);
        c.quadraticCurveTo(1.3, side * gape, 1.36, side * (gape - 0.3));
        c.quadraticCurveTo(1.18, side * (gape - 0.12), 0.98, side * 0.14);
        c.closePath();
        inked(c, o, '#4a2014', 0.8);
      }
      wash(c, o, 0.95, 0, 0.26, 0.3, '#8c2e1c');
      shine(c, o, 0.95, 0, 0.26, 0.3);
      for (const side of [-1, 1]) eye(c, 1.02, side * 0.17, 0.11, prowl(o), '#f2c84c');
    },
  },

  forestPinecone: {
    shape: [0, 1.14, 0.78],
    colour: '#8a5c38',
    icon: [0.39, 0],
    draw(c, o) {
      const brown = pick(['#96643a', '#865634', '#a06c3c'], o.seed);
      const tip = pick(['#c99a68', '#b9906a', '#cfa474'], o.seed);
      line(c, 0.17, INK, -0.9, 0, -1.3, 0.14);
      const outline = () => mirrored(c, [1.14, 0], [
        [0.95, -0.4, 0.45, -0.8, -0.25, -0.8],
        [-0.85, -0.78, -1.02, -0.4, -1.02, 0],
      ]);
      outline();
      inked(c, o, '#5a3820');
      // Rows of woody scales, each overlapping the one towards the point.
      const rows = [[0.82, 1, 0.3], [0.52, 2, 0.52], [0.2, 3, 0.68], [-0.14, 4, 0.74], [-0.48, 3, 0.66], [-0.76, 2, 0.46]];
      for (const [x, n, half] of rows) {
        const w = half / n;
        for (let i = 0; i < n; i++) {
          const y = -half + (2 * i + 1) * w;
          const lift = 1 - (y / 0.9) ** 2 * 0.3;
          const s = Math.min(0.27, w * 1.3);
          c.beginPath();
          c.moveTo(x - 0.22, y - s);
          c.quadraticCurveTo(x + 0.22, y - s, x + 0.3 * lift, y);
          c.quadraticCurveTo(x + 0.22, y + s, x - 0.22, y + s);
          c.closePath();
          inked(c, o, brown, 0.7);
          dot(c, x + 0.15 * lift, y, 0.07, s * 0.42, tip);
        }
      }
      shade(c, o, 0, 0, 1.02, 0.78);
      shine(c, o, 0, 0, 1, 0.76);
      outline();
      c.lineWidth = o.line * 0.5;
      c.strokeStyle = INK;
      c.stroke();
    },
  },

  forestToadstool: {
    shape: [0, 1.05, 1.02],
    colour: '#c73a2c',
    icon: [0.4, 0],
    draw(c, o) {
      const red = pick(['#d23a28', '#c22c2c', '#e05026'], o.seed);
      const turn = hash(o.seed, 1) * TAU;
      // A clump of three: one broad, two young.
      const caps = [[-0.34, -0.14, 0.76], [0.56, -0.36, 0.47], [0.42, 0.56, 0.42]];
      c.save();
      c.rotate(turn);
      for (const [x, y, r] of caps) {
        lumpy(c, x, y, r + 0.09, r + 0.09, 0.07, o.seed + r * 10, 13);
        inked(c, o, '#f3e4c4');
        dot(c, x, y, r, r, red);
        oval(c, x, y, r, r);
        nib(c, o.line * 0.6);
        dot(c, x, y, r * 0.55, r * 0.55, 'rgba(255,160,90,0.24)');
        const n = Math.round(4 + r * 8);
        for (let i = 0; i < n; i++) {
          const a = i * 2.4 + o.seed;
          const d = r * 0.78 * Math.sqrt((i + 0.5) / n);
          const s = r * (0.09 + hash(o.seed, i) * 0.07);
          dot(c, x + Math.cos(a) * d, y + Math.sin(a) * d, s, s * 0.82, '#fbf2da', a);
        }
      }
      c.restore();
      const cos = Math.cos(turn), sin = Math.sin(turn);
      for (const [x, y, r] of caps) {
        const px = x * cos - y * sin, py = x * sin + y * cos;
        shade(c, o, px, py, r, r);
        shine(c, o, px, py, r, r);
      }
    },
  },

  forestShrew: {
    shape: [0.05, 1.15, 0.62],
    colour: '#5c463a',
    icon: [0.29, 0.35],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const coat = pick(['#66493a', '#574238', '#70503a'], o.seed);
      const wave = Math.sin(o.phase * 0.5 + o.seed) * 0.35;
      tube(c, o, () => {
        c.beginPath();
        c.moveTo(-0.85, 0);
        c.bezierCurveTo(-1.35, wave, -1.6, -wave, -2.05, wave * 0.5);
      }, 0.12, '#b98676');
      for (const side of [-1, 1]) {
        const s = step(o, side > 0 ? Math.PI : 0, 0.16);
        wash(c, o, 0.4 + s, side * 0.54, 0.18, 0.09, '#e0a898', side * 0.4);
        wash(c, o, -0.55 - s, side * 0.58, 0.23, 0.11, '#e0a898', side * 0.3);
      }
      // A long, twitching snout: what tells a shrew from a mouse.
      const twitch = Math.sin(o.t * (hunt ? 17 : 7) + o.seed) * 0.07;
      c.beginPath();
      c.moveTo(0.72, -0.34);
      c.quadraticCurveTo(1.1, -0.1, 1.64, twitch - 0.07);
      c.lineTo(1.64, twitch + 0.07);
      c.quadraticCurveTo(1.1, 0.1, 0.72, 0.34);
      c.closePath();
      inked(c, o, '#a87868');
      if (hunt) {
        triangle(c, o, 0.9, 0.2, 1.32, 0.38, 1.12, 0.12, '#fff6e4', 0.6);
        triangle(c, o, 0.9, -0.2, 1.32, -0.38, 1.12, -0.12, '#fff6e4', 0.6);
      }
      dot(c, 1.64, twitch, 0.12, 0.12, '#e8908c');
      mirrored(c, [1.1, 0], [
        [0.92, -0.34, 0.6, -0.5, 0.3, -0.48],
        [-0.3, -0.78, -1.0, -0.56, -1.0, 0],
      ]);
      inked(c, o, coat);
      shade(c, o, -0.15, 0, 0.86, 0.62);
      fur(c, o, -0.15, 0.85, 0.6, 'rgba(220,190,150,0.5)', 16);
      shine(c, o, -0.15, 0, 0.82, 0.6);
      for (const side of [-1, 1]) {
        wash(c, o, 0.34, side * 0.44, 0.17, 0.18, '#8a6052');
        eye(c, 0.74, side * 0.22, hunt ? 0.14 : 0.1, prowl(o), hunt ? '#ffd860' : '#2a1a14');
        for (const k of [0, 1]) line(c, o.line * 0.45, INK, 1.3, side * 0.08, 1.28 - k * 0.2, side * (0.44 + k * 0.1));
      }
    },
  },

  forestPuffball: {
    shape: [0, 1.04, 1],
    colour: '#e8dcbc',
    icon: [0.4, 0],
    draw(c, o) {
      const skin = pick(['#efe5c8', '#e9dcb8', '#f3ead2'], o.seed);
      lumpy(c, 0, 0, 1.04, 1, 0.1, o.seed, 12);
      inked(c, o, skin);
      shade(c, o, 0, 0, 1.04, 1);
      // The leathery skin cracks into patches as it ripens.
      const turn = hash(o.seed, 2) * TAU;
      c.save();
      c.rotate(turn);
      c.beginPath();
      for (const [x0, y0, x1, y1, x2, y2] of [
        [-0.05, -0.05, 0.22, 0.02, 0.3, -0.24], [-0.05, -0.05, -0.1, 0.22, 0.1, 0.36],
        [-0.05, -0.05, -0.32, -0.08, -0.42, 0.12], [0.3, -0.24, 0.52, -0.2, 0.62, -0.38],
        [0.1, 0.36, 0.3, 0.42, 0.34, 0.66], [-0.42, 0.12, -0.6, 0.08, -0.7, 0.26],
      ]) {
        c.moveTo(x0, y0);
        c.lineTo(x1, y1);
        c.lineTo(x2, y2);
      }
      c.lineWidth = o.line * 0.8;
      c.strokeStyle = '#8c7048';
      c.lineCap = 'round';
      c.stroke();
      c.restore();
      for (let i = 0; i < 26; i++) {
        const a = hash(o.seed, i) * TAU, d = Math.sqrt(hash(o.seed, i + 30)) * 0.9;
        dot(c, Math.cos(a) * d, Math.sin(a) * d, 0.035, 0.03, '#b49c6c', a);
      }
      // The stub of root it came away on.
      for (const k of [-0.16, 0.02, 0.18]) line(c, o.line * 0.7, '#8c7048', -0.99, k * 0.5, -1.08, k, -1.14, k * 0.7);
      shine(c, o, 0, 0, 1.02, 1, '#fffdf4');
    },
  },

  forestHedgehog: {
    shape: [0, 1.12, 1.05],
    colour: '#7a6248',
    icon: [0.37, 0],
    draw(c, o) {
      const coat = pick(['#8a6c4c', '#7a5e44', '#94744e'], o.seed);
      const breathe = 1 + Math.sin(o.t * 2 + o.seed) * 0.02;
      // A ring of quills, pale tipped.
      const quills = (n, inner, outer, fill, turn) => {
        c.beginPath();
        for (let i = 0; i < n; i++) {
          const a = turn + (i / n) * TAU;
          const tail = a + Math.sin(a) * 0.22; // swept back
          const reach = outer * breathe * (0.92 + hash(o.seed, i + n) * 0.16);
          c.lineTo(Math.cos(a - Math.PI / n) * inner, Math.sin(a - Math.PI / n) * inner);
          c.lineTo(Math.cos(tail) * reach, Math.sin(tail) * reach);
        }
        c.closePath();
        inked(c, o, fill, 0.75);
      };
      quills(30, 0.9, 1.22, '#5a4430', 0);
      quills(24, 0.66, 0.98, coat, 0.11);
      c.beginPath();
      for (let i = 0; i < 46; i++) {
        const a = hash(o.seed, i) * TAU, d = Math.sqrt(hash(o.seed, i + 60)) * 0.82;
        const x = Math.cos(a) * d - 0.08, y = Math.sin(a) * d;
        const sweep = Math.atan2(y, x - 0.5);
        c.moveTo(x, y);
        c.lineTo(x + Math.cos(sweep) * 0.24, y + Math.sin(sweep) * 0.24);
      }
      c.lineWidth = o.line * 0.8;
      c.strokeStyle = '#f2e2bc';
      c.lineCap = 'round';
      c.stroke();
      shade(c, o, 0, 0, 1, 1);
      // The face, tucked at the front and fast asleep.
      mirrored(c, [1.36, 0], [
        [1.2, -0.1, 1.02, -0.46, 0.68, -0.5],
        [0.4, -0.46, 0.4, -0.2, 0.42, 0],
      ]);
      inked(c, o, '#d8b98c');
      for (const side of [-1, 1]) {
        wash(c, o, 0.6, side * 0.46, 0.13, 0.13, '#a87c5c', 0, 0.8);
        line(c, o.line * 1.2, INK, 0.9, side * 0.14, 1.0, side * 0.24, 0.86, side * 0.34);
      }
      dot(c, 1.34, 0, 0.13, 0.13, '#2a1812');
      dot(c, 1.3 + o.lx * 0.04, o.ly * 0.04, 0.035, 0.035, '#fff');
    },
  },

  forestSquirrel: {
    shape: [0.1, 1.05, 0.68],
    colour: '#c2602a',
    icon: [0.3, 0.3],
    draw(c, o) {
      const flee = o.mood === 'flee';
      const coat = pick(['#c4622a', '#b65424', '#cc7030'], o.seed);
      // Little paws: hands held out in front, long hind feet at the sides.
      for (const side of [-1, 1]) {
        const s = step(o, side > 0 ? Math.PI : 0, flee ? 0.24 : 0.1);
        wash(c, o, 0.58 + s, side * 0.48, 0.24, 0.11, coat, side * 0.35);
        wash(c, o, -0.2 - s, side * 0.62, 0.36, 0.13, coat, side * -0.15);
      }
      mirrored(c, [0.72, 0], [
        [0.66, -0.38, 0.3, -0.34, 0.1, -0.38],
        [-0.3, -0.66, -0.92, -0.54, -0.9, 0],
      ]);
      inked(c, o, coat);
      for (const side of [-1, 1]) {
        oval(c, -0.42, side * 0.34, 0.34, 0.23, side * 0.2);
        nib(c, o.line * 0.8);
      }
      shade(c, o, -0.2, 0, 0.72, 0.52);
      shine(c, o, -0.1, 0, 0.6, 0.5);
      // The plume: a great bushy tail, curled round to one side; it streams out when it bolts.
      const sway = Math.sin(o.t * (flee ? 9 : 2) + o.seed) * (flee ? 0.14 : 0.07);
      const k = flee ? 0.15 : 1;
      const at = (x, y) => [x, y * k + sway * (-x - 0.7)];
      const plume = () => {
        c.beginPath();
        c.moveTo(-0.72, -0.14);
        // Tufted outer edge.
        for (const [cx, cy, x, y] of [
          [-1.0, -0.56, -1.3, -0.42], [-1.6, -0.66, -1.84, -0.36], [-2.18, -0.3, -2.14, 0.1],
          [-2.3, 0.56, -1.92, 0.78], [-1.76, 1.18, -1.28, 1.06], [-0.9, 1.22, -0.7, 0.86],
        ]) c.quadraticCurveTo(...at(cx, cy), ...at(x, y));
        c.quadraticCurveTo(...at(-1.04, 0.82), ...at(-1.28, 0.62));
        c.bezierCurveTo(...at(-1.55, 0.36), ...at(-1.2, 0.02), ...at(-0.72, 0.16));
        c.closePath();
      };
      plume();
      inked(c, o, coat);
      c.beginPath();
      c.moveTo(...at(-0.85, 0));
      c.bezierCurveTo(...at(-1.4, -0.32), ...at(-1.9, -0.1), ...at(-1.8, 0.3));
      c.bezierCurveTo(...at(-1.74, 0.7), ...at(-1.3, 0.9), ...at(-0.94, 0.86));
      c.lineWidth = 0.2;
      c.strokeStyle = '#eda866';
      c.lineCap = 'round';
      c.stroke();
      for (const [x0, y0, x1, y1] of [[-1.2, -0.2, -1.45, -0.3], [-1.6, -0.08, -1.88, -0.04], [-1.6, 0.4, -1.86, 0.52], [-1.3, 0.66, -1.46, 0.9]]) {
        line(c, o.line * 0.7, 'rgba(90,30,6,0.7)', ...at(x0, y0), ...at(x1, y1));
      }
      // Head, with its tufted ears.
      for (const side of [-1, 1]) {
        triangle(c, o, 0.66, side * 0.18, 0.34, side * 0.7, 0.96, side * 0.36, coat);
        for (const d of [-0.08, 0.06]) line(c, o.line * 1.2, INK, 0.36, side * 0.68, 0.12 + d, side * (0.82 - d));
      }
      mirrored(c, [1.38, 0], [
        [1.32, -0.24, 1.08, -0.46, 0.8, -0.44],
        [0.52, -0.42, 0.44, -0.2, 0.44, 0],
      ]);
      inked(c, o, coat);
      shine(c, o, 0.86, 0, 0.42, 0.4);
      dot(c, 1.2, 0, 0.14, 0.18, '#f4d8ae');
      for (const side of [-1, 1]) eye(c, 0.98, side * 0.25, 0.13, undefined, '#241008');
      dot(c, 1.35, 0, 0.07, 0.08, '#4a2014');
    },
  },

  forestOwl: {
    shape: [0, 0.95, 1.5],
    colour: '#9a6c42',
    icon: [0.23, 0.05],
    lift: 2.6,
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const brown = pick(['#a26e40', '#8c6444', '#b07a42'], o.seed);
      const dark = '#6a4428';
      const beat = Math.sin(o.phase * 0.35 + o.t * 2.4 + o.seed);
      const span = 1 + beat * (hunt ? 0.04 : 0.08);
      const sweep = (hunt ? 0.22 : 0) + beat * 0.07;
      for (const side of [-1, 1]) {
        const w = (x, y) => [x - sweep * (y / 1.9) * 1.6, side * y * span];
        c.beginPath();
        c.moveTo(...w(0.5, 0.3));
        c.bezierCurveTo(...w(0.8, 0.9), ...w(0.56, 1.6), ...w(0.3, 2.06));
        // Fingered primaries, then the scalloped trailing edge.
        for (const [tip, notch] of [[[0.04, 2.24], [0.02, 1.9]], [[-0.3, 2.14], [-0.2, 1.74]], [[-0.62, 1.9], [-0.42, 1.54]]]) {
          c.quadraticCurveTo(...w(tip[0] + 0.2, tip[1] + 0.06), ...w(...tip));
          c.quadraticCurveTo(...w(tip[0] + 0.06, tip[1] - 0.2), ...w(...notch));
        }
        for (const [x, y] of [[-0.6, 1.18], [-0.66, 0.82], [-0.64, 0.44]]) c.quadraticCurveTo(...w(x - 0.2, y + 0.2), ...w(x, y));
        c.closePath();
        inked(c, o, brown);
        // Flight feathers barred dark and pale.
        for (let i = 0; i < 6; i++) {
          const y = 0.5 + i * 0.27;
          line(c, 0.085, dark, ...w(0.14 - i * 0.05, y), ...w(-0.54 + Math.max(0, i - 3) * 0.04, y + 0.1));
          dot(c, ...w(0.34 - i * 0.04, y + 0.04), 0.09, 0.075, '#efd9ae');
        }
        line(c, o.line, INK, ...w(0.5, 0.36), ...w(0.36, 1.1), ...w(0.18, 1.86));
      }
      // Tail fan.
      path(c, [-0.55, -0.26], [
        [-0.9, -0.34, -1.3, -0.5, -1.4, -0.42],
        [-1.52, -0.16, -1.52, 0.16, -1.4, 0.42],
        [-1.3, 0.5, -0.9, 0.34, -0.55, 0.26],
      ]);
      inked(c, o, brown);
      for (const x of [-0.9, -1.14, -1.34]) line(c, 0.08, dark, x, -0.28 - (-x - 0.9) * 0.3, x - 0.08, 0, x, 0.28 + (-x - 0.9) * 0.3);
      // Talons come forward to strike.
      if (hunt) {
        for (const side of [-1, 1]) {
          for (const k of [-0.16, 0, 0.16]) line(c, o.line * 1.8, INK, 0.7, side * 0.46, 1.16, side * 0.56 + k, 1.34, side * 0.5 + k * 1.3);
          wash(c, o, 0.76, side * 0.48, 0.2, 0.13, '#e8cc90');
        }
      }
      wash(c, o, -0.08, 0, 0.78, 0.52, brown);
      shade(c, o, -0.08, 0, 0.78, 0.52);
      for (let i = 0; i < 7; i++) {
        const x = -0.6 + (i % 4) * 0.2, y = (i < 4 ? -1 : 1) * (0.14 + (i % 2) * 0.12);
        line(c, o.line, dark, x, y, x + 0.12, y * 0.9);
      }
      // The broad round head and its facial disc.
      wash(c, o, 0.56, 0, 0.56, 0.66, brown);
      shade(c, o, 0.56, 0, 0.56, 0.66);
      for (const side of [-1, 1]) {
        oval(c, 0.74, side * 0.27, 0.34, 0.31);
        inked(c, o, '#ecd4a8', 0.8);
      }
      for (const side of [-1, 1]) eye(c, 0.8, side * 0.27, 0.19, prowl(o), hunt ? '#f2a82c' : '#5a3418');
      triangle(c, o, 0.92, -0.09, 1.22, 0, 0.92, 0.09, '#e8c040', 0.8);
      line(c, o.line * 1.4, dark, 0.3, 0, 0.62, 0, 0.92, 0);
      shine(c, o, 0.4, 0, 0.55, 0.62);
    },
  },

  forestRabbit: {
    shape: [-0.1, 1.15, 0.72],
    colour: '#a58c6c',
    icon: [0.34, 0.05],
    draw(c, o) {
      const flee = o.mood === 'flee';
      const coat = pick(['#ab9070', '#9a8874', '#b4946c'], o.seed);
      const kick = flee ? Math.max(0, Math.sin(o.phase * 0.7)) * 0.3 : 0;
      for (const side of [-1, 1]) {
        wash(c, o, 0.52 + step(o, side, 0.12), side * 0.36, 0.26, 0.13, '#d9c4a0', side * 0.1);
        wash(c, o, -0.66 - kick, side * 0.66, 0.46, 0.14, '#c8ae88', side * 0.06);
      }
      // The white scut.
      lumpy(c, -1.18, 0, 0.27, 0.3, 0.22, o.seed, 9);
      inked(c, o, '#fdf8ec');
      mirrored(c, [0.64, 0], [
        [0.62, -0.3, 0.34, -0.4, 0.14, -0.42],
        [-0.24, -0.86, -1.12, -0.82, -1.14, 0],
      ]);
      inked(c, o, coat);
      shade(c, o, -0.32, 0, 0.8, 0.68);
      for (const side of [-1, 1]) line(c, o.line, INK, -0.38, side * 0.68, -0.34, side * 0.24, -0.96, side * 0.32);
      fur(c, o, -0.3, 0.76, 0.6, 'rgba(90,60,35,0.45)', 18);
      shine(c, o, -0.32, 0, 0.76, 0.66);
      // The long ears, spread in a V over the back and pinned together in flight.
      const twitch = Math.sin(o.t * 2.6 + o.seed) > 0.85 ? 0.14 : 0;
      for (const side of [-1, 1]) {
        c.save();
        c.translate(0.66, side * 0.18);
        c.rotate(-side * ((flee ? 0.12 : 0.44) + (side > 0 ? twitch : 0)));
        path(c, [0, -0.11], [
          [-0.4, -0.28, -1.12, -0.27, -1.26, 0],
          [-1.12, 0.27, -0.4, 0.28, 0, 0.11],
        ]);
        inked(c, o, coat);
        dot(c, -0.68, 0, 0.42, 0.09, '#dc988c');
        dot(c, -1.15, 0, 0.11, 0.1, '#4e3a2c');
        c.restore();
      }
      // Head.
      mirrored(c, [1.36, 0], [
        [1.34, -0.28, 1.08, -0.46, 0.8, -0.44],
        [0.48, -0.42, 0.42, -0.2, 0.42, 0],
      ]);
      inked(c, o, coat);
      shine(c, o, 0.86, 0, 0.44, 0.42);
      for (const side of [-1, 1]) {
        eye(c, 0.96, side * 0.3, 0.13, undefined, '#2a1610');
        for (const k of [0, 1, 2]) line(c, o.line * 0.45, INK, 1.24, side * 0.08, 1.26 - k * 0.04, side * 0.36, 1.18 - k * 0.14, side * (0.62 + k * 0.04));
      }
      dot(c, 1.33, 0, 0.07, 0.11, '#c96c70');
    },
  },

  forestLog: {
    shape: [0, 1.35, 0.62],
    colour: '#75543a',
    icon: [0.32, 0],
    draw(c, o) {
      const bark = pick(['#7c5836', '#6c5040', '#865e38'], o.seed);
      // A broken branch stub.
      tube(c, o, () => {
        c.beginPath();
        c.moveTo(-0.3, -0.35);
        c.quadraticCurveTo(-0.2, -0.82, 0.14, -0.96);
      }, 0.24, bark);
      dot(c, 0.14, -0.96, 0.1, 0.11, '#d8b47c', -0.5);
      const outline = () => {
        c.beginPath();
        c.moveTo(1.14, -0.56);
        c.quadraticCurveTo(0, -0.66, -1.16, -0.52);
        // The splintered end.
        for (const [x, y] of [[-1.42, -0.36], [-1.2, -0.2], [-1.5, 0.02], [-1.22, 0.18], [-1.38, 0.4], [-1.12, 0.54]]) c.lineTo(x, y);
        c.quadraticCurveTo(0, 0.66, 1.14, 0.56);
        c.closePath();
      };
      outline();
      inked(c, o, bark);
      // Furrowed bark.
      for (let i = 0; i < 11; i++) {
        const y = -0.46 + (i % 5) * 0.23 + (hash(o.seed, i) - 0.5) * 0.08;
        const x = -1.05 + hash(o.seed, i + 20) * 1.4;
        line(c, o.line * 0.9, '#3e2616', x, y, x + 0.25, y + 0.06, x + 0.55 + hash(o.seed, i + 40) * 0.2, y);
      }
      // The sawn face, ringed with years.
      wash(c, o, 1.14, 0, 0.27, 0.56, '#dcb478');
      for (const k of [0.72, 0.48, 0.25]) {
        oval(c, 1.14, 0.03, 0.27 * k, 0.56 * k);
        nib(c, o.line * 0.55, '#8c5c30');
      }
      line(c, o.line * 0.7, '#5c3818', 1.14, 0.03, 1.2, -0.2, 1.3, -0.3);
      // Moss along the shaded side and a shelf of bracket fungus.
      for (let i = 0; i < 3; i++) {
        const x = -0.85 + i * 0.6 + hash(o.seed, i + 60) * 0.25, y = -0.2 + hash(o.seed, i + 63) * 0.4;
        lumpy(c, x, y, 0.24, 0.17, 0.45, o.seed + i, 11);
        c.fillStyle = '#76913a';
        c.fill();
        for (let k = 0; k < 5; k++) dot(c, x + (hash(o.seed, k + i * 5) - 0.5) * 0.34, y + (hash(o.seed, k + i * 7) - 0.5) * 0.2, 0.035, 0.035, '#b4c45c');
      }
      for (const [x, r] of [[-0.5, 0.34], [0.02, 0.26], [0.42, 0.19]]) {
        c.beginPath();
        c.ellipse(x, 0.56, r, r * 1.05, 0, 0, Math.PI);
        c.closePath();
        inked(c, o, '#e8a048', 0.8);
        c.beginPath();
        c.ellipse(x, 0.57, r * 0.64, r * 0.66, 0, 0, Math.PI);
        nib(c, o.line * 0.7, '#fbe2a8');
      }
      shade(c, o, -0.1, 0, 1.2, 0.6);
      shine(c, o, -0.2, 0, 1.1, 0.55);
    },
  },

  forestFox: {
    shape: [0, 1.2, 0.62],
    colour: '#d96a22',
    icon: [0.24, 0.45],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const coat = pick(['#dc6c22', '#cc5c20', '#e47c2a'], o.seed);
      const swish = Math.sin(o.t * (hunt ? 5 : 1.6) + o.seed) * (hunt ? 0.22 : 0.3);
      for (const side of [-1, 1]) {
        const s = step(o, side > 0 ? Math.PI : 0, hunt ? 0.26 : 0.14);
        limb(c, o, 0.14, '#3a241c', 0.45, side * 0.28, 0.6 + s * 0.5, side * 0.6, 0.86 + s, side * 0.56);
        limb(c, o, 0.14, '#3a241c', -0.55, side * 0.3, -0.62 - s * 0.5, side * 0.68, -0.34 - s, side * 0.66);
      }
      // The brush: fat in the middle, white at the tip.
      c.save();
      c.translate(-0.85, 0);
      c.rotate(swish * 0.6);
      mirrored(c, [0.1, 0], [
        [-0.1, -0.2, -0.55, -0.5, -1.0, -0.4],
        [-1.35, -0.32, -1.6, -0.1, -1.7, 0],
      ]);
      inked(c, o, coat);
      path(c, [-1.17, -0.37], [
        [-1.4, -0.3, -1.6, -0.1, -1.7, 0],
        [-1.6, 0.1, -1.4, 0.3, -1.17, 0.37],
        [-1.3, 0.2, -1.05, 0.08, -1.26, 0],
        [-1.05, -0.08, -1.3, -0.2, -1.17, -0.37],
      ]);
      inked(c, o, '#fff6e6', 0.8);
      shade(c, o, -0.75, 0, 0.7, 0.4);
      c.restore();
      mirrored(c, [0.72, 0], [
        [0.68, -0.46, 0.32, -0.44, 0, -0.34],
        [-0.45, -0.56, -1.04, -0.44, -1.02, 0],
      ]);
      inked(c, o, coat);
      shade(c, o, -0.15, 0, 0.82, 0.46);
      line(c, 0.09, 'rgba(130,48,10,0.5)', -0.85, 0, 0.45, 0);
      fur(c, o, -0.15, 0.8, 0.42, 'rgba(110,40,8,0.5)', 14);
      shine(c, o, -0.15, 0, 0.8, 0.45);
      // Head: great black-backed ears and a sharp muzzle.
      for (const side of [-1, 1]) {
        const back = hunt ? 0 : 0.1;
        triangle(c, o, 0.6, side * 0.22, 0.54 - back, side * 0.84, 1.08, side * 0.42, coat);
        triangle(c, o, 0.66, side * 0.46, 0.55 - back, side * 0.8, 0.86, side * 0.56, '#2e1c16', 0.5);
      }
      mirrored(c, [1.68, 0], [
        [1.45, -0.12, 1.3, -0.3, 1.06, -0.5],
        [0.6, -0.56, 0.5, -0.24, 0.52, 0],
      ]);
      inked(c, o, coat);
      for (const side of [-1, 1]) {
        path(c, [1.6, side * 0.06], [
          [1.4, side * 0.14, 1.24, side * 0.34, 1.02, side * 0.47],
          [0.98, side * 0.24, 1.2, side * 0.14, 1.6, side * 0.06],
        ]);
        c.fillStyle = '#fff6e6';
        c.fill();
      }
      if (hunt) {
        for (const side of [-1, 1]) triangle(c, o, 1.3, side * 0.2, 1.52, side * 0.34, 1.48, side * 0.12, '#fff', 0.6);
      }
      shine(c, o, 0.95, 0, 0.45, 0.45);
      for (const side of [-1, 1]) eye(c, 1.08, side * 0.21, 0.11, prowl(o), '#f2b42c');
      dot(c, 1.66, 0, 0.11, 0.11, '#241410');
    },
  },

  forestBadger: {
    shape: [0, 1.15, 0.8],
    colour: '#85868a',
    icon: [0.34, 0],
    draw(c, o) {
      const grey = pick(['#8c8d92', '#7e8086', '#949290'], o.seed);
      for (const side of [-1, 1]) {
        const s = step(o, side > 0 ? Math.PI : 0, 0.1);
        for (const [x, y] of [[0.42 + s, 0.68], [-0.66 - s, 0.66]]) {
          wash(c, o, x, side * y, 0.26, 0.19, '#2c2624');
          for (const k of [-0.1, 0, 0.1]) line(c, o.line * 0.8, INK, x + 0.22, side * (y + k), x + 0.36, side * (y + k * 1.3));
        }
      }
      // Stubby pale tail.
      wash(c, o, -1.14, 0, 0.26, 0.19, '#d8d4c8');
      mirrored(c, [0.6, 0], [
        [0.6, -0.56, 0.3, -0.7, -0.1, -0.76],
        [-0.7, -0.84, -1.12, -0.5, -1.12, 0],
      ]);
      inked(c, o, grey);
      shade(c, o, -0.28, 0, 0.84, 0.76);
      fur(c, o, -0.28, 0.82, 0.72, 'rgba(236,236,230,0.75)', 30, 0.2);
      fur(c, { seed: o.seed + 9, line: o.line }, -0.28, 0.8, 0.7, 'rgba(35,30,30,0.55)', 22, 0.18);
      shine(c, o, -0.28, 0, 0.8, 0.72);
      // The unmistakable striped head.
      const head = () => mirrored(c, [1.5, 0], [
        [1.45, -0.2, 1.1, -0.52, 0.72, -0.58],
        [0.36, -0.58, 0.3, -0.3, 0.3, 0],
      ]);
      for (const side of [-1, 1]) {
        wash(c, o, 0.56, side * 0.52, 0.2, 0.18, '#fbf8ee');
        dot(c, 0.55, side * 0.52, 0.11, 0.1, '#1e1816');
      }
      head();
      inked(c, o, '#fbf8ee');
      for (const side of [-1, 1]) {
        path(c, [1.34, side * 0.1], [
          [1.1, side * 0.16, 0.76, side * 0.14, 0.34, side * 0.2],
          [0.3, side * 0.34, 0.4, side * 0.52, 0.66, side * 0.56],
          [0.86, side * 0.5, 1.14, side * 0.4, 1.34, side * 0.1],
        ]);
        c.fillStyle = '#231c1a';
        c.fill();
      }
      head();
      nib(c, o.line);
      shine(c, o, 0.85, 0, 0.5, 0.5);
      for (const side of [-1, 1]) {
        dot(c, 1.0, side * 0.29, 0.085, 0.085, '#0c0808');
        dot(c, 1.02, side * 0.29 - 0.03, 0.028, 0.028, '#fff');
      }
      dot(c, 1.45, 0, 0.13, 0.15, '#1c1210');
    },
  },

  forestBoar: {
    shape: [0.05, 1.2, 0.74],
    colour: '#54433a',
    icon: [0.31, 0.05],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const hide = pick(['#5e4a3c', '#524640', '#6a503a'], o.seed);
      for (const side of [-1, 1]) {
        const s = step(o, side > 0 ? Math.PI : 0, hunt ? 0.22 : 0.12);
        for (const x of [0.4 + s, -0.66 - s]) wash(c, o, x, side * 0.68, 0.22, 0.15, '#2e2420', side * 0.2);
      }
      tube(c, o, () => {
        c.beginPath();
        c.moveTo(-1.05, 0);
        c.quadraticCurveTo(-1.35, Math.sin(o.t * 5 + o.seed) * 0.2, -1.42, 0.14);
      }, 0.09, '#3a2c24');
      // A heavy front, narrow hips.
      mirrored(c, [0.8, 0], [
        [0.8, -0.6, 0.45, -0.82, 0.05, -0.78],
        [-0.55, -0.7, -1.12, -0.5, -1.12, 0],
      ]);
      inked(c, o, hide);
      shade(c, o, -0.16, 0, 0.92, 0.72);
      fur(c, o, -0.15, 0.9, 0.7, 'rgba(210,180,140,0.45)', 26, 0.22);
      shine(c, o, -0.1, 0, 0.9, 0.68);
      // The bristling crest down its back.
      c.beginPath();
      c.moveTo(0.85, 0);
      for (let i = 0; i <= 10; i++) {
        const x = 0.75 - i * 0.17;
        const w = (hunt ? 0.3 : 0.22) * (1 - i * 0.06);
        c.lineTo(x - 0.16, -w);
        c.lineTo(x - 0.12, -w * 0.35);
      }
      for (let i = 10; i >= 0; i--) {
        const x = 0.75 - i * 0.17;
        const w = (hunt ? 0.3 : 0.22) * (1 - i * 0.06);
        c.lineTo(x - 0.12, w * 0.35);
        c.lineTo(x - 0.16, w);
      }
      c.closePath();
      inked(c, o, '#2a1e1a', 0.7);
      // Head: a long wedge ending in the flat snout, with tusks.
      for (const side of [-1, 1]) triangle(c, o, 0.6, side * 0.34, 0.4, side * 0.82, 0.96, side * 0.46, '#3c2c24');
      mirrored(c, [1.56, 0], [
        [1.58, -0.24, 1.5, -0.24, 1.42, -0.26],
        [1.1, -0.36, 0.95, -0.56, 0.66, -0.52],
        [0.44, -0.46, 0.4, -0.2, 0.4, 0],
      ]);
      inked(c, o, hide);
      line(c, o.line * 1.4, '#2a1e1a', 0.5, 0, 1.0, 0, 1.34, 0);
      shine(c, o, 0.9, 0, 0.5, 0.45);
      wash(c, o, 1.56, 0, 0.15, 0.29, '#bc8a80');
      for (const side of [-1, 1]) dot(c, 1.58, side * 0.12, 0.05, 0.075, '#3a1a18');
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(1.2, side * 0.3);
        c.quadraticCurveTo(1.48, side * 0.66, 1.76, side * 0.48);
        c.quadraticCurveTo(1.52, side * 0.48, 1.38, side * 0.24);
        c.closePath();
        inked(c, o, '#fdf4d8', 0.8);
        eye(c, 0.96, side * 0.29, 0.1, prowl(o), hunt ? '#ff9048' : '#e8d8b0');
        if (hunt) line(c, o.line * 1.8, INK, 0.84, side * 0.46, 1.14, side * 0.22);
      }
      // Snorting.
      if (hunt) {
        const puff = (o.t * 1.6 + hash(o.seed, 3)) % 1;
        for (const side of [-1, 1]) dot(c, 1.8 + puff * 0.5, side * (0.14 + puff * 0.3), 0.08 + puff * 0.14, 0.08 + puff * 0.12, `rgba(255,248,236,${(0.7 * (1 - puff)).toFixed(3)})`);
      }
    },
  },

  forestBear: {
    shape: [0, 1.25, 0.92],
    colour: '#80502c',
    icon: [0.33, 0],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const coat = pick(['#86542c', '#754a2c', '#94602e'], o.seed);
      const dark = '#5c361c';
      // Four great paws, with claws.
      for (const side of [-1, 1]) {
        const s = step(o, side > 0 ? Math.PI : 0, hunt ? 0.22 : 0.12);
        for (const [x, y, hx] of [[0.72 + s, hunt ? 0.94 : 0.82, 0.3], [-0.7 - s, 0.82, -0.55]]) {
          limb(c, o, 0.36, coat, hx, side * 0.45, hx, side * y, x, side * y);
          wash(c, o, x + 0.08, side * y, 0.27, 0.23, dark);
          for (const k of [-0.13, 0, 0.13]) line(c, o.line * 1.4, '#e8d8b4', x + 0.3, side * y + k, x + 0.45, side * y + k * 1.2);
        }
      }
      wash(c, o, -1.14, 0, 0.17, 0.17, dark);
      mirrored(c, [0.7, 0], [
        [0.72, -0.6, 0.42, -0.88, -0.02, -0.8],
        [-0.3, -0.72, -0.4, -0.9, -0.78, -0.78],
        [-1.08, -0.66, -1.18, -0.3, -1.18, 0],
      ]);
      inked(c, o, coat);
      shade(c, o, -0.24, 0, 0.94, 0.78);
      // The shoulder hump.
      dot(c, 0.12 + o.lx * 0.08, o.ly * 0.08, 0.4, 0.5, 'rgba(232,170,100,0.3)');
      fur(c, o, -0.25, 0.92, 0.72, 'rgba(50,26,8,0.55)', 30, 0.2);
      shine(c, o, -0.24, 0, 0.9, 0.74);
      // Head.
      for (const side of [-1, 1]) {
        wash(c, o, 0.66, side * 0.48, 0.21, 0.21, coat);
        dot(c, 0.69, side * 0.49, 0.11, 0.11, '#c89468');
      }
      wash(c, o, 0.92, 0, 0.5, 0.52, coat);
      shade(c, o, 0.92, 0, 0.5, 0.52);
      shine(c, o, 0.84, 0, 0.45, 0.48);
      if (hunt) {
        const roar = 0.26 + Math.sin(o.t * 9) * 0.05;
        wash(c, o, 1.45, 0, 0.28, roar, '#8c2c28');
        for (const side of [-1, 1]) {
          for (const x of [1.4, 1.57]) triangle(c, o, x - 0.06, side * roar * 0.85, x + 0.06, side * roar * 0.75, x, side * roar * 0.25, '#fff8e4', 0.5);
        }
      }
      mirrored(c, [hunt ? 1.5 : 1.64, 0], [
        [hunt ? 1.5 : 1.66, -0.16, 1.5, -0.24, 1.3, -0.24],
        [1.1, -0.26, 1.04, -0.14, 1.04, 0],
      ]);
      inked(c, o, '#d0a474');
      dot(c, hunt ? 1.46 : 1.57, 0, 0.11, 0.15, '#241410');
      for (const side of [-1, 1]) {
        eye(c, 1.11, side * 0.29, 0.1, prowl(o), hunt ? '#f0b040' : '#3a1c0c');
        line(c, o.line * 1.4, INK, 1.0, side * (hunt ? 0.44 : 0.4), 1.22, side * (hunt ? 0.19 : 0.3));
      }
    },
  },
};

// ---------------------------------------------------------------- ground

// Adds a leaf to the current path: an oak's lobed outline or a beech's plain oval.
function leafPath(c, x, y, l, turn, lobed) {
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const at = (u, v) => [x + (u * cos - v * sin) * l, y + (u * sin + v * cos) * l];
  c.moveTo(...at(-1, 0));
  if (lobed) {
    for (const side of [-1, 1]) {
      const along = side < 0 ? [-0.7, -0.25, 0.2, 0.65] : [0.65, 0.2, -0.25, -0.7];
      for (const u of along) c.quadraticCurveTo(...at(u, side * 0.82), ...at(u - side * 0.22, side * 0.24));
      c.quadraticCurveTo(...at(-side, side * 0.2), ...at(-side, 0));
    }
  } else {
    c.bezierCurveTo(...at(-0.45, -0.72), ...at(0.45, -0.55), ...at(1, 0));
    c.bezierCurveTo(...at(0.45, 0.55), ...at(-0.45, 0.72), ...at(-1, 0));
  }
}

// Needles, seed husks and crumbs of old leaf.
function needles(c, box, size) {
  for (const [n, colour] of [[0, 'rgba(84,52,30,0.4)'], [1, 'rgba(226,186,122,0.45)']]) {
    c.beginPath();
    eachCell(box, size, 0.3, (ix, iy, x, y) => {
      for (let i = 0; i < 4; i++) {
        const k = n * 4 + i;
        const px = x + cellRandom(ix, iy, 0, k) * size, py = y + cellRandom(ix, iy, 0, k + 10) * size;
        const a = cellRandom(ix, iy, 0, k + 20) * TAU, l = size * (0.08 + cellRandom(ix, iy, 0, k + 30) * 0.14);
        c.moveTo(px, py);
        c.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
      }
    });
    c.strokeStyle = colour;
    c.lineWidth = size * 0.014;
    c.lineCap = 'round';
    c.stroke();
  }
  c.beginPath();
  eachCell(box, size, 0.2, (ix, iy, x, y) => {
    for (let i = 0; i < 2; i++) {
      const rand = (n) => cellRandom(ix, iy, 0, 50 + i * 8 + n);
      const r = size * (0.025 + rand(0) * 0.05);
      blot(c, x + rand(1) * size, y + rand(2) * size, r, r * 0.6, rand(3) * 3);
    }
  });
  c.fillStyle = 'rgba(92,58,34,0.3)';
  c.fill();
}

const LEAVES = ['rgba(186,92,44,0.42)', 'rgba(208,152,60,0.42)', 'rgba(146,70,40,0.4)', 'rgba(176,120,60,0.42)', 'rgba(214,176,88,0.36)'];

// Fallen leaves in russets and golds.
function leaves(c, box, size) {
  eachCell(box, size, 0.5, (ix, iy, x, y) => {
    for (let i = 0; i < 3; i++) {
      const rand = (n) => cellRandom(ix, iy, 1, i * 10 + n);
      if (rand(0) > 0.7) continue;
      const px = x + rand(1) * size, py = y + rand(2) * size;
      const l = size * (0.13 + rand(3) * 0.11), turn = rand(4) * TAU;
      c.beginPath();
      leafPath(c, px, py, l, turn, rand(5) < 0.45);
      c.fillStyle = LEAVES[Math.floor(rand(6) * LEAVES.length)];
      c.fill();
      // Midrib and stalk.
      const cos = Math.cos(turn), sin = Math.sin(turn);
      c.beginPath();
      c.moveTo(px - cos * l * 1.25, py - sin * l * 1.25);
      c.lineTo(px + cos * l * 0.75, py + sin * l * 0.75);
      c.strokeStyle = 'rgba(96,54,26,0.26)';
      c.lineWidth = l * 0.06;
      c.stroke();
    }
  });
}

// Cushions of moss and wandering roots.
function mossAndRoots(c, box, size) {
  eachCell(box, size, 0.6, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 2, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.42) {
      for (const [colour, grow, count] of [['rgba(98,110,48,0.4)', 1, 12], ['rgba(134,142,60,0.42)', 0.62, 9]]) {
        c.beginPath();
        for (let i = 0; i < count; i++) {
          const a = rand(i + 4) * TAU, d = Math.sqrt(rand(i + 16)) * size * 0.19 * grow;
          const r = size * (0.04 + rand(i + 28) * 0.06) * grow;
          blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d, r, r * 0.85, a);
        }
        c.fillStyle = colour;
        c.fill();
      }
      c.beginPath();
      for (let i = 0; i < 14; i++) {
        const a = rand(i + 40) * TAU, d = Math.sqrt(rand(i + 56)) * size * 0.18;
        blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d, size * 0.008, size * 0.008);
      }
      c.fillStyle = 'rgba(204,206,112,0.5)';
      c.fill();
    } else if (rand(3) < 0.6) {
      // A root, forking once.
      const a = rand(5) * TAU, l = size * (0.45 + rand(6) * 0.25);
      const at = (u, v) => [px + (Math.cos(a) * u - Math.sin(a) * v) * l, py + (Math.sin(a) * u + Math.cos(a) * v) * l];
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(90,56,34,0.36)';
      c.beginPath();
      c.moveTo(...at(-0.5, 0));
      c.bezierCurveTo(...at(-0.2, 0.22), ...at(0.15, -0.2), ...at(0.55, 0.06));
      c.lineWidth = size * 0.036;
      c.stroke();
      c.beginPath();
      c.moveTo(...at(-0.05, 0.02));
      c.quadraticCurveTo(...at(0.12, 0.26), ...at(0.4, 0.34));
      c.lineWidth = size * 0.018;
      c.stroke();
    } else {
      // A drift of leaves.
      for (let i = 0; i < 4; i++) {
        const a = rand(i + 60) * TAU, d = rand(i + 64) * size * 0.22;
        c.beginPath();
        leafPath(c, px + Math.cos(a) * d, py + Math.sin(a) * d, size * (0.055 + rand(i + 68) * 0.04), rand(i + 72) * TAU, i % 2 === 0);
        c.fillStyle = LEAVES[Math.floor(rand(i + 76) * LEAVES.length)];
        c.fill();
      }
    }
  });
}

// Stumps with bracket fungi, and the shadows of fern fronds.
function fernsAndStumps(c, box, size) {
  eachCell(box, size, 0.5, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 3, n);
    const px = x + size * (0.2 + rand(1) * 0.6), py = y + size * (0.2 + rand(2) * 0.6);
    if (rand(0) < 0.24) {
      // An old stump.
      const r = size * (0.12 + rand(3) * 0.08);
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + rand(i + 4);
        c.moveTo(px + Math.cos(a - 0.3) * r * 0.9, py + Math.sin(a - 0.3) * r * 0.9);
        c.quadraticCurveTo(px + Math.cos(a) * r * 1.3, py + Math.sin(a) * r * 1.3, px + Math.cos(a + 0.2) * r * 1.9, py + Math.sin(a + 0.2) * r * 1.9);
        c.quadraticCurveTo(px + Math.cos(a) * r, py + Math.sin(a) * r, px + Math.cos(a + 0.4) * r * 0.9, py + Math.sin(a + 0.4) * r * 0.9);
      }
      c.fillStyle = 'rgba(92,60,40,0.42)';
      c.fill();
      fillBlot(c, px, py, r * 1.08, r, rand(10), 'rgba(92,60,40,0.46)');
      fillBlot(c, px, py, r * 0.84, r * 0.78, rand(10), 'rgba(206,164,112,0.55)');
      c.strokeStyle = 'rgba(122,82,48,0.35)';
      c.lineWidth = size * 0.008;
      for (const k of [0.62, 0.4, 0.18]) {
        oval(c, px + r * 0.06, py, r * k, r * k * 0.9, rand(10));
        c.stroke();
      }
      // Shelves of fungus round one side.
      const side = rand(11) * TAU;
      for (let i = -1; i <= 1; i++) {
        const a = side + i * 0.55;
        fillBlot(c, px + Math.cos(a) * r, py + Math.sin(a) * r, r * 0.22, r * 0.34, a, 'rgba(226,158,76,0.5)');
        fillBlot(c, px + Math.cos(a) * r * 0.96, py + Math.sin(a) * r * 0.96, r * 0.12, r * 0.22, a, 'rgba(246,214,150,0.5)');
      }
    } else if (rand(0) < 0.68) {
      // The shade of a fern, frond by frond.
      const fronds = 3 + Math.floor(rand(3) * 3), turn = rand(4) * TAU;
      c.beginPath();
      for (let f = 0; f < fronds; f++) {
        const a = turn + (f / fronds) * TAU + rand(f + 5) * 0.5;
        const l = size * (0.26 + rand(f + 12) * 0.14);
        const bend = 0.34;
        for (let i = 1; i <= 8; i++) {
          const t = i / 9;
          const b = a + bend * t;
          const sx = px + Math.cos(b) * l * t, sy = py + Math.sin(b) * l * t;
          const w = l * 0.2 * (1 - t * 0.8);
          for (const side of [-1, 1]) {
            const d = b + side * 1.15;
            blot(c, sx + Math.cos(d) * w * 0.8, sy + Math.sin(d) * w * 0.8, w, w * 0.3, d);
          }
        }
      }
      c.fillStyle = 'rgba(70,76,32,0.2)';
      c.fill();
    }
  });
}

// From high up: sunlight through gaps in the canopy, the crowns' shade, and a stream in its bed.
function canopy(c, box, size) {
  eachCell(box, size, 0.5, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 4, n);
    const spot = (n) => [x + rand(n) * size, y + rand(n + 1) * size];
    const [lx, ly] = spot(1);
    c.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = rand(i + 20) * TAU, d = rand(i + 30) * size * 0.26;
      const r = size * (0.025 + rand(i + 40) * 0.06);
      blot(c, lx + Math.cos(a) * d, ly + Math.sin(a) * d, r, r * 0.8, a);
    }
    c.fillStyle = 'rgba(255,224,140,0.2)';
    c.fill();
    const [sx, sy] = spot(5);
    c.beginPath();
    for (let i = 0; i < 11; i++) {
      const a = rand(i + 50) * TAU, d = Math.sqrt(rand(i + 62)) * size * 0.24;
      const r = size * (0.05 + rand(i + 74) * 0.08);
      blot(c, sx + Math.cos(a) * d, sy + Math.sin(a) * d, r, r * 0.8, a);
    }
    c.fillStyle = 'rgba(58,44,30,0.13)';
    c.fill();
  });
  // Streams run across the wood, one to every other row of cells.
  const gap = size * 2, step = size / 16;
  const first = Math.floor(box.left / step) * step;
  const points = Math.ceil((box.right - first) / step) + 1;
  for (let row = Math.floor((box.top - size) / gap); row <= Math.floor((box.bottom + size) / gap); row++) {
    const course = (x) => (row + 0.3) * gap + Math.sin((x / size) * 2.1 + row * 2) * size * 0.19 + Math.sin((x / size) * 5.3 + row) * size * 0.06;
    for (const [colour, width] of [['rgba(122,92,64,0.38)', 0.15], ['rgba(196,168,126,0.5)', 0.11], ['rgba(108,132,130,0.55)', 0.062]]) {
      c.beginPath();
      for (let i = 0; i <= points; i++) c.lineTo(first + i * step, course(first + i * step));
      c.strokeStyle = colour;
      c.lineWidth = size * width;
      c.lineJoin = 'round';
      c.stroke();
    }
    // Stones in the bed and glints on the water.
    for (let i = 0; i <= points; i++) {
      const x = first + i * step, ix = Math.round(x / step);
      const rand = (n) => cellRandom(ix, row, 5, n);
      if (rand(0) < 0.5) {
        const r = size * (0.008 + rand(1) * 0.016);
        fillBlot(c, x, course(x) + (rand(2) - 0.5) * size * 0.11, r, r * 0.7, rand(3) * 3, 'rgba(150,140,120,0.7)');
      }
      if (rand(4) < 0.4) fillBlot(c, x, course(x) + (rand(5) - 0.5) * size * 0.03, size * 0.022, size * 0.004, 0, 'rgba(226,238,230,0.55)');
    }
  }
}

// Soft spots of light through the leaves, and now and then a leaf coming down.
function ambience(c, { width, height, time, still }) {
  const t = still ? 0 : time;
  const wrap = (v, span) => ((v % span) + span) % span;
  for (let i = 0; i < 5; i++) {
    const x = hash(i, 1) * width + Math.sin(t * 0.21 + i * 2) * 18;
    const y = hash(i, 2) * height + Math.cos(t * 0.17 + i) * 14;
    const r = 34 + hash(i, 3) * 40;
    for (const k of [1, 0.66]) dot(c, x, y, r * k, r * k * 0.72, 'rgba(255,226,140,0.055)', -0.6);
  }
  for (let i = 0; i < 4; i++) {
    const x = wrap(hash(i, 4) * width + t * (8 + hash(i, 5) * 8) + Math.sin(t * 0.9 + i * 3) * 30, width + 40) - 20;
    const y = wrap(hash(i, 6) * height + t * (16 + hash(i, 7) * 14), height + 40) - 20;
    c.beginPath();
    leafPath(c, x, y, 5 + hash(i, 8) * 2, t * (0.5 + hash(i, 9)) + i, false);
    c.fillStyle = i % 2 ? 'rgba(196,96,40,0.38)' : 'rgba(216,164,56,0.4)';
    c.fill();
  }
}

export default {
  art,
  ground: {
    base: '#a17c5c',
    shadow: 'rgba(52,28,14,0.3)',
    dust: '#cfa877',
    mottle: ['rgba(214,162,96,0.11)', 'rgba(84,54,34,0.08)'],
    layers: [[20480, canopy], [5120, fernsAndStumps], [1280, mossAndRoots], [320, leaves], [80, needles]],
  },
  accent: '#a04c1c',
  ambience,
};
