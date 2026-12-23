// The Sky's drawings: everything seen from above, with the whole country a long way underneath.
import {
  INK, TAU, blot, cellRandom, clamp, dot, eachCell, eye, fillBlot, hash, inked, line, lumpy, nib, oval,
  pick, prowl, shade, shine, smooth, wash,
} from '../paint.js';

// A closed outline through straight edges.
function poly(c, points) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
}

// The same edges mirrored about the body's axis: give the upper half from nose to tail.
const mirrored = (half) => [...half, ...half.slice().reverse().map(([x, y]) => [x, -y])];

function inkedPoly(c, o, points, fill, weight) {
  poly(c, points);
  inked(c, o, fill, weight);
}

// A cloud: overlapping puffs under one outline, inked first so that only the outer edge shows.
function puffs(c, o, list, fill) {
  c.beginPath();
  for (const [x, y, r] of list) blot(c, x, y, r, r);
  c.lineWidth = o.line * 2;
  c.strokeStyle = INK;
  c.stroke();
  c.fillStyle = fill;
  c.fill();
}

// A forked bolt of violet-white lightning from (x, y) along angle a.
function bolt(c, o, x, y, a, length, width = 0.13) {
  const cos = Math.cos(a), sin = Math.sin(a);
  const at = (d, s) => [x + cos * d * length - sin * s * length, y + sin * d * length + cos * s * length];
  const w = width / length;
  poly(c, [at(0, -w), at(0.45, -w * 0.4 - 0.2), at(0.45, -w * 0.4), at(1, -0.04), at(0.55, w * 0.6 + 0.2), at(0.56, w * 0.5), at(0, w)]);
  c.fillStyle = '#f6efff';
  c.fill();
  nib(c, o.line * 0.8, '#5a3a94');
}

// ---------------------------------------------------------------- birds

// One goose seen from above, about 0.8 long, wings beating.
function goose(c, o, x, y, beat) {
  const span = 0.4 + beat * 0.09;
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(x + 0.11, y + side * 0.06);
    c.quadraticCurveTo(x + 0.14, y + side * span * 0.7, x - 0.1 - beat * 0.04, y + side * span);
    c.quadraticCurveTo(x - 0.1, y + side * span * 0.45, x - 0.13, y + side * 0.05);
    inked(c, o, '#8c765e', 0.9);
  }
  inkedPoly(c, o, [[x - 0.16, y - 0.08], [x - 0.36, y], [x - 0.16, y + 0.08]], '#f2ead8', 0.8);
  wash(c, o, x - 0.03, y, 0.21, 0.11, '#c4b298', 0, 0.8);
  line(c, 0.075 + o.line, INK, x + 0.14, y, x + 0.32, y);
  line(c, 0.075, '#2f2a27', x + 0.14, y, x + 0.32, y);
  dot(c, x + 0.34, y, 0.075, 0.062, '#2f2a27');
  dot(c, x + 0.33, y, 0.03, 0.055, '#f4eedc');
  inkedPoly(c, o, [[x + 0.4, y - 0.035], [x + 0.48, y], [x + 0.4, y + 0.035]], '#e07b2c', 0.5);
}

// ---------------------------------------------------------------- the things

const art = {
  skyBalloon: {
    shape: [0.05, 0.95, 0.8],
    colour: '#d6557c',
    icon: [0.34, 0.3],
    draw(c, o) {
      const fill = pick(['#dc5a7e', '#4ea6a0', '#8a66b8', '#d8603c', '#4f83c4'], o.seed);
      const wave = Math.sin(o.t * 2.4 + o.seed) * 0.22;
      c.beginPath();
      c.moveTo(-0.85, 0);
      c.bezierCurveTo(-1.2, wave, -1.35, -wave, -1.8, wave * 0.6);
      c.lineWidth = o.line;
      c.strokeStyle = INK;
      c.stroke();
      inkedPoly(c, o, [[-0.72, 0], [-0.98, -0.2], [-0.95, 0.2]], fill);
      c.beginPath();
      c.moveTo(1, 0);
      c.bezierCurveTo(1, 0.62, 0.55, 0.84, 0.05, 0.8);
      c.bezierCurveTo(-0.4, 0.74, -0.7, 0.2, -0.8, 0);
      c.bezierCurveTo(-0.7, -0.2, -0.4, -0.74, 0.05, -0.8);
      c.bezierCurveTo(0.55, -0.84, 1, -0.62, 1, 0);
      inked(c, o, fill);
      shade(c, o, 0.1, 0, 0.86, 0.8);
      dot(c, 0.1 + o.lx * 0.36, o.ly * 0.34, 0.27, 0.19, 'rgba(255,255,255,0.6)', Math.atan2(o.lx, -o.ly));
      dot(c, 0.1 + o.lx * 0.6, o.ly * 0.55, 0.07, 0.07, '#fff');
    },
  },
  skyKite: {
    shape: [0.05, 1.05, 0.82],
    colour: '#3f9a8c',
    icon: [0.3, 0.5],
    draw(c, o) {
      const [a, b] = pick([['#e2553f', '#f6ead0'], ['#3f9a8c', '#f2a94a'], ['#7a5ab0', '#f0c8d4'], ['#3d6fb8', '#e2553f']], o.seed);
      const at = (i) => {
        const x = -0.9 - i * 0.32;
        return [x, Math.sin(o.t * 4 + i * 1.3 + o.seed) * 0.08 * i];
      };
      c.beginPath();
      c.moveTo(-0.9, 0);
      for (let i = 1; i <= 4; i++) c.lineTo(...at(i));
      c.lineWidth = o.line;
      c.strokeStyle = INK;
      c.stroke();
      for (let i = 1; i <= 4; i++) {
        const [x, y] = at(i);
        inkedPoly(c, o, [[x, y], [x + 0.08, y - 0.17], [x - 0.08, y - 0.15]], i % 2 ? a : b, 0.6);
        inkedPoly(c, o, [[x, y], [x + 0.08, y + 0.17], [x - 0.08, y + 0.15]], i % 2 ? a : b, 0.6);
      }
      const nose = [1.1, 0], left = [0.3, -0.88], right = [0.3, 0.88], tail = [-0.92, 0];
      for (const [p, q, fill] of [[nose, left, a], [left, tail, b], [tail, right, a], [right, nose, b]]) {
        poly(c, [[0.3, 0], p, q]);
        c.fillStyle = fill;
        c.fill();
      }
      shade(c, o, 0.2, 0, 0.6, 0.6);
      line(c, o.line, INK, -0.92, 0, 1.1, 0);
      line(c, o.line, INK, 0.3, -0.88, 0.45, 0, 0.3, 0.88);
      poly(c, [nose, right, tail, left]);
      nib(c, o.line);
    },
  },
  skyGeese: {
    shape: [0, 1, 0.95],
    colour: '#8d7f70',
    icon: [0.38, 0],
    draw(c, o) {
      const fast = o.mood === 'flee' ? 2.2 : 1;
      // A small skein: one leading, one trailing on each side.
      const big = 1.45;
      const near = { ...o, line: o.line / big };
      for (const [i, x, y] of [[1, -0.46, -0.6], [2, -0.46, 0.6], [0, 0.42, 0]]) {
        c.save();
        c.translate(x + Math.sin(o.t * 1.3 + i + o.seed) * 0.05, y);
        c.scale(big, big);
        goose(c, near, 0, 0, Math.sin(o.t * 6 * fast + o.phase + i * 1.1 + o.seed));
        c.restore();
      }
    },
  },
  skyLantern: {
    shape: [0, 0.95, 0.95],
    colour: '#e8773a',
    icon: [0.41, 0],
    draw(c, o) {
      const paper = pick(['#ee8038', '#e2603a', '#f09a46'], o.seed);
      const flicker = 1 + Math.sin(o.t * 9 + o.seed) * 0.08;
      dot(c, 0, 0, 1.22 * flicker, 1.22 * flicker, 'rgba(255,170,80,0.28)');
      c.beginPath();
      c.moveTo(0.95, 0);
      c.quadraticCurveTo(1.0, 0.95, 0, 0.95);
      c.quadraticCurveTo(-1.0, 0.95, -0.95, 0);
      c.quadraticCurveTo(-1.0, -0.95, 0, -0.95);
      c.quadraticCurveTo(1.0, -0.95, 0.95, 0);
      inked(c, o, paper);
      shade(c, o, 0, 0, 0.95, 0.95);
      for (const [x, y] of [[0.95, 0], [-0.95, 0], [0, 0.95], [0, -0.95], [0.66, 0.66], [-0.66, 0.66], [-0.66, -0.66], [0.66, -0.66]]) {
        line(c, o.line * 0.6, '#8e321c', x * 0.42, y * 0.42, x * 0.9, y * 0.9);
      }
      wash(c, o, 0, 0, 0.46, 0.46, '#8e321c');
      dot(c, 0, 0, 0.34, 0.34, '#ffc06a');
      dot(c, 0, 0, 0.19 * flicker, 0.19 * flicker, '#fff4d6');
      shine(c, o, 0, 0, 1, 1);
    },
  },
  skyHotair: {
    shape: [0, 1, 1],
    colour: '#c8483c',
    icon: [0.38, 0.1],
    draw(c, o) {
      const [a, b] = pick([['#d1473a', '#f4e6c4'], ['#3f74b0', '#f4e6c4'], ['#8a4f9e', '#f0a04a'], ['#2f8a7a', '#ee8f7c']], o.seed);
      // The basket peeps out on one side, with somebody waving in it.
      const sway = Math.sin(o.t * 1.1 + o.seed) * 0.06;
      for (const s of [-1, 1]) line(c, o.line * 0.8, INK, -0.5, s * 0.4, -1.2, sway + s * 0.14);
      inkedPoly(c, o, [[-1.06, sway - 0.2], [-1.38, sway - 0.2], [-1.38, sway + 0.2], [-1.06, sway + 0.2]], '#a9763f');
      dot(c, -1.22, sway, 0.1, 0.1, '#f0c4a0');
      dot(c, 0, 0, 1, 1, a);
      const turn = hash(o.seed, 1) * TAU + o.t * 0.12;
      for (let i = 0; i < 6; i++) {
        const from = turn + (i / 6) * TAU, to = from + TAU / 12;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(Math.cos(from) * 0.75, Math.sin(from) * 0.75, Math.cos(from + 0.09) * 1, Math.sin(from + 0.09) * 1);
        c.arc(0, 0, 1, from + 0.09, to + 0.09);
        c.quadraticCurveTo(Math.cos(to) * 0.75, Math.sin(to) * 0.75, 0, 0);
        c.fillStyle = b;
        c.fill();
      }
      shade(c, o, 0, 0, 1, 1);
      oval(c, 0, 0, 1, 1);
      nib(c, o.line);
      wash(c, o, 0, 0, 0.19, 0.19, '#6b4a3a');
      shine(c, o, 0, 0, 1, 1);
    },
  },
  skyPlane: {
    shape: [0, 1.05, 1.1],
    colour: '#d4503e',
    icon: [0.34, 0],
    draw(c, o) {
      const trim = pick(['#d4503e', '#3f7ab8', '#4e9a62'], o.seed);
      const cream = '#f6eedc';
      inkedPoly(c, o, mirrored([[-0.72, -0.08], [-0.82, -0.46], [-1.06, -0.46], [-1.02, -0.06]]), trim);
      inkedPoly(c, o, mirrored([[0.42, -0.12], [0.36, -1.18], [-0.04, -1.18], [-0.1, -0.12]]), cream);
      for (const s of [-1, 1]) {
        inkedPoly(c, o, [[0.37, s * 0.92], [0.36, s * 1.18], [-0.04, s * 1.18], [-0.05, s * 0.92]], trim, 0.7);
        line(c, o.line * 0.6, INK, 0.04, s * 0.2, 0.02, s * 0.9);
      }
      c.beginPath();
      c.moveTo(0.92, 0);
      c.bezierCurveTo(0.9, 0.3, 0.3, 0.26, -0.3, 0.17);
      c.lineTo(-1.08, 0.04);
      c.lineTo(-1.08, -0.04);
      c.lineTo(-0.3, -0.17);
      c.bezierCurveTo(0.3, -0.26, 0.9, -0.3, 0.92, 0);
      inked(c, o, trim);
      shine(c, o, 0.1, 0, 0.9, 0.2);
      wash(c, o, 0.3, 0, 0.2, 0.14, '#9fd0e4');
      line(c, 0.1, cream, -0.95, 0, -0.1, 0);
      // The propeller, a blur and two blades.
      dot(c, 1.02, 0, 0.09, 0.52, 'rgba(255,255,255,0.45)');
      const blade = Math.sin(o.t * 23 + o.seed) * 0.5;
      line(c, o.line * 1.5, INK, 1.02, -blade, 1.02, blade);
      dot(c, 0.98, 0, 0.1, 0.1, '#4a3a30');
    },
  },
  skyEagle: {
    shape: [0, 0.85, 1.2],
    colour: '#6e4426',
    icon: [0.3, 0],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const brown = pick(['#74482a', '#65402a', '#80502a'], o.seed);
      const beat = Math.sin(o.t * (hunt ? 8 : 3) + o.seed) * (hunt ? 0.16 : 0.07);
      for (const s of [-1, 1]) {
        const span = 1.45 - Math.abs(beat) * 0.6;
        poly(c, [
          [0.42, s * 0.18], [0.5 + beat, s * 0.75], [0.34 + beat, s * span],
          [0.08 + beat, s * (span + 0.05)], [0.1 + beat, s * (span - 0.2)],
          [-0.17 + beat, s * (span - 0.08)], [-0.12 + beat, s * (span - 0.34)],
          [-0.4 + beat, s * (span - 0.28)], [-0.3, s * 0.72], [-0.4, s * 0.2],
        ]);
        inked(c, o, brown);
        line(c, o.line * 0.8, '#3f2614', 0.14, s * 0.3, 0.2 + beat, s * 0.75, -0.02 + beat, s * 1.05);
        line(c, 0.07, '#b98a54', 0.32, s * 0.28, 0.36 + beat, s * 0.7);
      }
      inkedPoly(c, o, mirrored([[-0.45, -0.15], [-1.05, -0.34], [-1.14, -0.12], [-1.1, 0]]), '#f3ecda');
      wash(c, o, -0.05, 0, 0.62, 0.3, brown);
      shade(c, o, -0.05, 0, 0.62, 0.3);
      wash(c, o, 0.63, 0, 0.34, 0.26, '#f6f0e0');
      // A great hooked beak, open when hunting.
      const gape = hunt ? 0.12 : 0;
      c.beginPath();
      c.moveTo(0.9, -0.14);
      c.quadraticCurveTo(1.34, -0.14 - gape, 1.36, 0.06 - gape);
      c.lineTo(1.2, -0.01 - gape);
      c.lineTo(0.92, 0.03);
      inked(c, o, '#ee9420');
      if (hunt) inkedPoly(c, o, [[0.9, 0.05], [1.18, 0.14], [0.9, 0.15]], '#d87a18', 0.7);
      for (const s of [-1, 1]) {
        eye(c, 0.76, s * 0.15, 0.1, prowl(o), '#ffc83c');
        line(c, o.line * 1.5, INK, 0.66, s * 0.29, 0.9, s * 0.13);
      }
    },
  },
  skyCloud: {
    shape: [0, 1.05, 0.88],
    colour: '#f4f6fc',
    icon: [0.39, 0],
    draw(c, o) {
      const list = [[0, 0, 0.64], [0.55, 0.05, 0.45], [-0.58, -0.02, 0.46], [0.22, -0.42, 0.42], [-0.3, -0.38, 0.38], [0.2, 0.42, 0.4], [-0.3, 0.4, 0.4]]
        .map(([x, y, r], i) => [x, y, r * (1 + Math.sin(o.t * 0.9 + i * 2 + o.seed) * 0.04 + (hash(o.seed, i) - 0.5) * 0.16)]);
      puffs(c, o, list, '#f7f8fc');
      for (const [x, y, r] of list) shade(c, o, x, y, r * 0.96, r * 0.96);
      for (const [x, y, r] of list) dot(c, x + o.lx * r * 0.25, y + o.ly * r * 0.25, r * 0.66, r * 0.66, '#fdfdff');
      // Fast asleep.
      for (const s of [-1, 1]) {
        line(c, o.line * 1.2, '#4a5478', 0.26, s * 0.36, 0.14, s * 0.25, 0.26, s * 0.13);
        dot(c, 0.45, s * 0.42, 0.11, 0.09, 'rgba(232,130,140,0.5)');
      }
      oval(c, 0.48, 0, 0.06 + Math.sin(o.t * 1.6 + o.seed) * 0.025, 0.08);
      c.fillStyle = '#6a5078';
      c.fill();
    },
  },
  skyBlimp: {
    shape: [0, 1.2, 0.58],
    colour: '#aab9c6',
    icon: [0.36, 0],
    draw(c, o) {
      const band = pick(['#c8503c', '#3f6ab0', '#3f8a68'], o.seed);
      for (const s of [-1, 1]) {
        inkedPoly(c, o, [[-0.7, s * 0.2], [-1.08, s * 0.78], [-1.32, s * 0.76], [-1.14, s * 0.12]], band);
        wash(c, o, 0.14, s * 0.58, 0.22, 0.09, '#5c6470');
        line(c, o.line, INK, -0.08, s * 0.58 - 0.2, -0.08, s * 0.58 + 0.2 * Math.sin(o.t * 20));
      }
      const hull = () => {
        c.beginPath();
        c.moveTo(1.22, 0);
        c.bezierCurveTo(1.18, 0.75, -0.3, 0.72, -1.25, 0);
        c.bezierCurveTo(-0.3, -0.72, 1.18, -0.75, 1.22, 0);
      };
      hull();
      inked(c, o, '#dfe4e8');
      shade(c, o, 0.1, 0, 1.02, 0.52);
      for (const x of [-0.3, 0.45]) line(c, 0.17, band, x, -0.48, x + 0.16, 0, x, 0.48);
      line(c, o.line * 0.6, 'rgba(60,60,80,0.45)', -1.2, 0, 0.3, 0, 1.2, 0);
      for (const s of [-1, 1]) line(c, o.line * 0.6, 'rgba(60,60,80,0.45)', -1.15, s * 0.03, 0.15, s * 0.6, 1.18, s * 0.06);
      hull();
      nib(c, o.line);
      line(c, 0.1, band, -1.2, 0, -0.7, 0);
      shine(c, o, 0.1, 0, 1.05, 0.55);
    },
  },
  skyJet: {
    shape: [-0.05, 1.2, 0.8],
    colour: '#5f6c78',
    icon: [0.34, 0],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const grey = pick(['#66747f', '#5c6a70', '#6b6e84'], o.seed);
      const flame = (hunt ? 0.75 : 0.28) * (1 + Math.sin(o.t * 30 + o.seed) * 0.18);
      for (const s of [-1, 1]) {
        poly(c, [[-0.95, s * 0.06], [-1.0 - flame, s * 0.15], [-0.95, s * 0.24]]);
        c.fillStyle = '#ff8a4a';
        c.fill();
        poly(c, [[-0.95, s * 0.1], [-0.98 - flame * 0.55, s * 0.15], [-0.95, s * 0.2]]);
        c.fillStyle = '#fff2d8';
        c.fill();
      }
      inkedPoly(c, o, mirrored([
        [1.35, -0.02], [0.7, -0.2], [0.28, -0.24], [-0.45, -0.98], [-0.66, -0.98], [-0.52, -0.3],
        [-0.68, -0.3], [-0.95, -0.6], [-1.08, -0.58], [-0.98, -0.02],
      ]), grey);
      for (const s of [-1, 1]) {
        line(c, o.line * 0.8, '#2e3640', 0.1, s * 0.28, -0.48, s * 0.82);
        dot(c, -0.38, s * 0.55, 0.11, 0.11, '#e8e4d8');
        dot(c, -0.38, s * 0.55, 0.055, 0.055, '#c4382c');
        line(c, o.line * 1.6, INK, -0.5, s * 0.16, -0.92, s * 0.3);
      }
      shade(c, o, -0.2, 0, 0.7, 0.55);
      wash(c, o, 0.34, 0, 0.3, 0.13, '#8fd4e8');
      shine(c, o, 0.34, 0, 0.3, 0.13);
      // The painted grin and eyes on its nose.
      for (const s of [-1, 1]) {
        poly(c, [[1.24, s * 0.02], [0.66, s * 0.19], [0.76, s * 0.04]]);
        c.fillStyle = '#b8261e';
        c.fill();
        poly(c, [[1.12, s * 0.06], [1.02, s * 0.02], [0.99, s * 0.09], [0.9, s * 0.06], [0.87, s * 0.13], [0.78, s * 0.1]]);
        c.lineWidth = o.line * 0.7;
        c.strokeStyle = '#fff';
        c.stroke();
        eye(c, 0.66, s * 0.25, 0.1, prowl(o));
      }
    },
  },
  skyAirliner: {
    shape: [0, 1.3, 1],
    colour: '#e9edf2',
    icon: [0.32, 0],
    draw(c, o) {
      const trim = pick(['#2f62a8', '#c0463c', '#2f8a80', '#7a4a9a'], o.seed);
      const white = '#f7f6f0';
      inkedPoly(c, o, mirrored([[-0.78, -0.1], [-1.14, -0.55], [-1.3, -0.55], [-1.18, -0.07]]), trim);
      for (const s of [-1, 1]) {
        inkedPoly(c, o, [[0.36, s * 0.12], [-0.34, s * 1.2], [-0.56, s * 1.2], [-0.2, s * 0.12]], '#cfd6de');
        line(c, o.line * 1.2, trim, -0.36, s * 1.19, -0.54, s * 1.19);
        for (const [x, y] of [[0.14, 0.42], [-0.08, 0.76]]) {
          wash(c, o, x, s * y, 0.2, 0.09, trim, 0, 0.8);
          dot(c, x + 0.17, s * y, 0.04, 0.07, '#2b2a30');
        }
      }
      c.beginPath();
      c.moveTo(1.32, 0);
      c.bezierCurveTo(1.3, 0.22, 1.0, 0.17, 0.7, 0.17);
      c.lineTo(-0.85, 0.15);
      c.lineTo(-1.32, 0.03);
      c.lineTo(-1.32, -0.03);
      c.lineTo(-0.85, -0.15);
      c.lineTo(0.7, -0.17);
      c.bezierCurveTo(1.0, -0.17, 1.3, -0.22, 1.32, 0);
      inked(c, o, white);
      line(c, 0.07, trim, -1.25, 0, -0.75, 0);
      for (let i = 0; i < 9; i++) {
        for (const s of [-1, 1]) dot(c, 0.84 - i * 0.17, s * 0.095, 0.033, 0.033, '#3c5a80');
      }
      line(c, 0.07, '#35506e', 1.1, -0.11, 1.22, 0, 1.1, 0.11);
      shine(c, o, 0.1, 0, 1.1, 0.17, '#fff');
    },
  },
  skyPeak: {
    shape: [0, 1.04, 1.04],
    colour: '#8c7d78',
    icon: [0.38, 0],
    draw(c, o) {
      const rock = pick(['#94817a', '#857a80', '#9a8470'], o.seed);
      const turn = hash(o.seed, 1) * TAU;
      const spur = (i) => {
        const a = turn + (i / 14) * TAU;
        const r = i % 2 ? 0.74 + hash(o.seed, i) * 0.1 : 1.02 + hash(o.seed, i) * 0.16;
        return [Math.cos(a) * r, Math.sin(a) * r];
      };
      const rim = Array.from({ length: 14 }, (_, i) => spur(i));
      inkedPoly(c, o, rim, rock);
      // Ridges run down from the summit; the flanks facing away from the light are dark.
      for (let i = 0; i < 14; i += 2) {
        const [x, y] = rim[i];
        const next = rim[(i + 1) % 14];
        if (x * o.lx + y * o.ly < 0.35) {
          poly(c, [[0, 0], [x, y], next]);
          c.fillStyle = 'rgba(50,34,56,0.34)';
          c.fill();
        }
        line(c, o.line * 0.8, '#4a3834', 0, 0, x * 0.5 - y * 0.08, y * 0.5 + x * 0.08, x * 0.92, y * 0.92);
      }
      const snow = Array.from({ length: 14 }, (_, i) => {
        const [x, y] = rim[i];
        const k = i % 2 ? 0.3 : 0.55 + hash(o.seed, i + 30) * 0.18;
        return [x * k, y * k];
      });
      inkedPoly(c, o, snow, '#f8f8fc', 0.7);
      shade(c, o, 0, 0, 0.45, 0.45);
      dot(c, 0, 0, 0.07, 0.07, '#8c96b0');
      // A scarf of cloud snagged on one side.
      const a = turn + 2 + Math.sin(o.t * 0.5 + o.seed) * 0.12;
      c.beginPath();
      for (let i = -2; i <= 2; i++) {
        const r = 0.2 - Math.abs(i) * 0.045;
        blot(c, Math.cos(a + i * 0.26) * 0.82, Math.sin(a + i * 0.26) * 0.82, r, r);
      }
      c.fillStyle = 'rgba(255,255,255,0.92)';
      c.fill();
    },
  },
  skyThunderhead: {
    shape: [0, 1.1, 1.05],
    colour: '#56507a',
    icon: [0.35, 0],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const dark = pick(['#5a5482', '#4e5478', '#64507a'], o.seed);
      // Lightning flickers out from under it, far more when it hunts.
      const bolts = hunt ? 3 : 1;
      for (let i = 0; i < bolts; i++) {
        if (Math.sin(o.t * (hunt ? 13 : 4) + i * 2.6 + o.seed) < (hunt ? -0.2 : 0.55)) continue;
        const a = hunt ? (i - 1) * 0.9 : 2.4;
        bolt(c, o, Math.cos(a) * 0.8, Math.sin(a) * 0.8, a, 0.72);
      }
      const list = Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * TAU;
        return [Math.cos(a) * 0.68, Math.sin(a) * 0.65, 0.36 + hash(o.seed, i) * 0.1 + Math.sin(o.t * 2 + i * 2) * 0.025];
      });
      list.push([0, 0, 0.72]);
      puffs(c, o, list, dark);
      for (const [x, y, r] of list) dot(c, x + o.lx * r * 0.3, y + o.ly * r * 0.3, r * 0.6, r * 0.6, 'rgba(178,172,214,0.42)');
      shade(c, o, 0, 0, 1.04, 1);
      // A scowl.
      for (const s of [-1, 1]) {
        eye(c, 0.32, s * 0.32, 0.23, prowl(o), '#f4f0ff');
        line(c, 0.14, '#1c1630', 0.36, s * 0.62, 0.64, s * 0.1);
      }
      if (hunt) {
        poly(c, [[0.66, -0.34], [0.98, -0.16], [0.98, 0.16], [0.66, 0.34], [0.73, 0]]);
        inked(c, o, '#251a38');
        poly(c, [[0.69, -0.2], [0.8, -0.1], [0.72, -0.04], [0.81, 0.04], [0.72, 0.1], [0.69, 0.2]]);
        c.fillStyle = '#f4f0ff';
        c.fill();
      } else line(c, 0.09, '#1c1630', 0.78, -0.24, 0.6, 0, 0.78, 0.24);
    },
  },
  skySaucer: {
    shape: [0, 1.05, 1.05],
    colour: '#9aa8b8',
    icon: [0.39, 0],
    draw(c, o) {
      const hull = pick(['#aab8c6', '#b6aec8', '#a4c0bc'], o.seed);
      wash(c, o, 0, 0, 1.06, 1.06, hull);
      shade(c, o, 0, 0, 1.06, 1.06);
      oval(c, 0, 0, 0.72, 0.72);
      nib(c, o.line * 0.7);
      const flee = o.mood === 'flee';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + o.t * (flee ? 5 : 0.9);
        const lit = (i + Math.floor(o.t * (flee ? 8 : 2))) % 2;
        dot(c, Math.cos(a) * 0.89, Math.sin(a) * 0.89, 0.1, 0.1, lit ? '#ff7a9a' : '#7ae0d0');
      }
      wash(c, o, 0, 0, 0.56, 0.56, '#c4ecf4');
      // The pilot.
      wash(c, o, 0.04, 0, 0.27, 0.34, '#8cc860', 0, 0.8);
      for (const s of [-1, 1]) {
        dot(c, 0.14, s * 0.15, flee ? 0.13 : 0.1, flee ? 0.11 : 0.075, '#141820', s * 0.5);
        dot(c, 0.17, s * 0.13, 0.025, 0.025, '#fff');
        line(c, o.line * 0.8, INK, -0.12, s * 0.2, -0.3, s * 0.34);
        dot(c, -0.3, s * 0.34, 0.05, 0.05, '#8cc860');
      }
      if (flee) dot(c, 0.29, 0, 0.04, 0.06, '#20301a');
      shine(c, o, 0, 0, 0.6, 0.6, 'rgba(255,255,255,0.85)');
    },
  },
  skyRainbow: {
    shape: [0.05, 0.75, 1.15],
    colour: '#e0705a',
    icon: [0.37, 0],
    draw(c, o) {
      const bands = ['#d8483c', '#ec8a3a', '#f2d96a', '#6cae58', '#4a8cc8', '#7a5cae'];
      const shimmer = Math.sin(o.t * 1.5 + o.seed) * 0.015;
      const x = -0.55;
      const arc = (r) => c.arc(x, 0, r, -1.75, 1.75);
      bands.forEach((colour, i) => {
        c.beginPath();
        arc(1.25 - i * 0.12 + shimmer);
        c.lineWidth = 0.13;
        c.strokeStyle = colour;
        c.stroke();
      });
      for (const r of [1.32, 0.59]) {
        c.beginPath();
        arc(r + shimmer);
        nib(c, o.line * 0.8);
      }
      for (const s of [-1, 1]) {
        const cx = x + Math.cos(1.75) * 0.95, cy = s * Math.sin(1.75) * 0.95;
        const list = [[cx, cy, 0.34], [cx + 0.3, cy - s * 0.06, 0.24], [cx - 0.3, cy - s * 0.04, 0.24], [cx, cy + s * 0.16, 0.24]];
        puffs(c, o, list, '#f8f9fd');
        shade(c, o, cx, cy, 0.34, 0.34);
      }
    },
  },
  skyHurricane: {
    shape: [0, 1.08, 1.08],
    colour: '#c9d6ea',
    icon: [0.36, 0],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const spin = o.t * (hunt ? 2.4 : 0.7) + o.seed;
      const tint = pick(['#e4ecf8', '#dde6f6', '#eae6f4'], o.seed);
      // A dark sea of cloud, then three fat curling arms.
      dot(c, 0, 0, 0.92, 0.92, 'rgba(70,86,140,0.8)');
      for (let i = 0; i < 3; i++) {
        const a = spin + (i / 3) * TAU;
        const at = (turn, r) => [Math.cos(a + turn) * r, Math.sin(a + turn) * r];
        c.beginPath();
        c.moveTo(...at(0, 0.3));
        c.bezierCurveTo(...at(0.3, 1.1), ...at(-0.9, 1.45), ...at(-2.3, 1.2));
        c.bezierCurveTo(...at(-1.5, 1.0), ...at(-1.0, 0.75), ...at(-1.7, 0.32));
        inked(c, o, tint);
        line(c, 0.09, '#a4b4d8', ...at(-0.15, 0.7), ...at(-0.8, 1.1), ...at(-1.6, 1.08));
      }
      wash(c, o, 0, 0, 0.56, 0.56, tint);
      shade(c, o, 0, 0, 0.56, 0.56);
      // The eye of the storm is an eye.
      eye(c, 0, 0, hunt ? 0.42 : 0.36, prowl(o), hunt ? '#ffd4cc' : '#f4f6ff');
      if (hunt) line(c, o.line * 2.6, '#2a3050', 0.3, -0.5, 0.5, -0.1, 0.56, 0.4);
    },
  },
  skyComet: {
    shape: [0, 0.9, 0.82],
    colour: '#8fd4e4',
    icon: [0.22, 1.1],
    draw(c, o) {
      const ice = pick(['#8ed6e6', '#a8c8f4', '#9ae0cc'], o.seed);
      const wave = Math.sin(o.t * 6 + o.seed) * 0.12;
      for (const [length, width, colour] of [[3.2, 0.82, ice], [2.4, 0.55, '#d8f4f8'], [1.6, 0.32, '#ffffff']]) {
        c.beginPath();
        c.moveTo(0.1, -width);
        c.quadraticCurveTo(-1.3, -width * 0.8, -length, wave * 1.6);
        c.quadraticCurveTo(-1.3, width * 0.8, 0.1, width);
        c.closePath();
        c.fillStyle = colour;
        c.fill();
        if (colour === ice) nib(c, o.line * 0.8, '#2f5a80');
      }
      dot(c, 0.06, 0, 0.82, 0.82, '#e4fafc');
      lumpy(c, 0.14, 0, 0.66, 0.64, 0.22, o.seed, 9);
      inked(c, o, '#7c90ae');
      shade(c, o, 0.14, 0, 0.64, 0.62);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.9 + o.seed;
        dot(c, -0.18 + Math.cos(a) * 0.26, Math.sin(a) * 0.36, 0.09, 0.08, '#56688a');
      }
      const flee = o.mood === 'flee';
      for (const s of [-1, 1]) eye(c, 0.44, s * 0.2, flee ? 0.18 : 0.14, flee ? Math.PI : undefined);
      dot(c, 0.68, 0, 0.05, flee ? 0.09 : 0.04, '#27304a');
    },
  },
  skyStation: {
    shape: [0, 1, 1.25],
    colour: '#47608f',
    icon: [0.32, 0],
    draw(c, o) {
      // The great truss, with a pair of solar wings at each end.
      line(c, 0.14 + o.line * 1.6, INK, -0.05, -1.25, -0.05, 1.25);
      line(c, 0.14, '#c8c8c4', -0.05, -1.25, -0.05, 1.25);
      const panel = pick(['#40609a', '#39588a', '#4a5c9c'], o.seed);
      for (const y of [-1.0, 1.0]) {
        for (const s of [-1, 1]) {
          const x0 = -0.05 + s * 0.14, x1 = -0.05 + s * 1.05;
          inkedPoly(c, o, [[x0, y - 0.27], [x1, y - 0.27], [x1, y + 0.27], [x0, y + 0.27]], panel);
          for (let i = 1; i < 4; i++) {
            const x = x0 + ((x1 - x0) * i) / 4;
            line(c, o.line * 0.6, '#a8c4e8', x, y - 0.24, x, y + 0.24);
          }
          line(c, o.line * 0.6, '#d8a860', x0, y, x1, y);
        }
      }
      for (const [x, y, rx, ry, fill] of [[0.56, 0, 0.36, 0.22, '#eceae2'], [0, 0, 0.3, 0.28, '#d8d6ce'], [-0.54, 0, 0.36, 0.22, '#eceae2'], [0, -0.44, 0.19, 0.24, '#d4a84e'], [0, 0.44, 0.19, 0.24, '#eceae2']]) {
        wash(c, o, x, y, rx, ry, fill);
        shade(c, o, x, y, rx, ry);
      }
      wash(c, o, 0.92, 0, 0.12, 0.12, '#8a8e96');
      for (const x of [0.46, 0.66, -0.46, -0.66]) dot(c, x, 0, 0.055, 0.055, '#35507a');
      dot(c, 0, 0, 0.1, 0.1, Math.sin(o.t * 4 + o.seed) > 0.3 ? '#ff6a5a' : '#8a3a34');
    },
  },
  skyMoon: {
    shape: [0, 1, 1],
    colour: '#e9e2cc',
    icon: [0.4, 0],
    draw(c, o) {
      dot(c, 0, 0, 1.16, 1.16, 'rgba(255,250,224,0.35)');
      wash(c, o, 0, 0, 1, 1, pick(['#ece5ce', '#e6e2d6', '#eee2c6'], o.seed));
      shade(c, o, 0, 0, 1, 1);
      for (const [x, y, r] of [[-0.45, -0.52, 0.2], [-0.66, 0.2, 0.15], [-0.3, 0.55, 0.22], [-0.12, -0.2, 0.1], [0.4, -0.72, 0.11], [0.32, 0.76, 0.1], [-0.76, -0.2, 0.07]]) {
        wash(c, o, x, y, r, r, '#c9c0ac', 0, 0.6);
        dot(c, x - o.lx * r * 0.22, y - o.ly * r * 0.22, r * 0.64, r * 0.64, '#dcd4be');
      }
      // A long contented face, turned to the right way up for its heading.
      const blink = Math.sin(o.t * 0.7 + o.seed) > 0.985;
      for (const s of [-1, 1]) {
        if (blink) line(c, o.line * 1.3, INK, 0.2, s * 0.44, 0.32, s * 0.33, 0.2, s * 0.22);
        else {
          dot(c, 0.2, s * 0.32, 0.09, 0.1, '#35281e');
          dot(c, 0.23, s * 0.3, 0.03, 0.03, '#fff');
          line(c, o.line, INK, 0.3, s * 0.46, 0.42, s * 0.32, 0.33, s * 0.18);
        }
        dot(c, 0.44, s * 0.55, 0.12, 0.13, 'rgba(232,140,120,0.45)');
      }
      line(c, o.line * 1.6, INK, 0.54, -0.28, 0.84, 0, 0.54, 0.28);
      line(c, o.line, INK, 0.24, -0.02, 0.46, 0.1, 0.52, -0.02);
      shine(c, o, 0, 0, 1, 1);
    },
  },
  skyHail: {
    shape: [0, 1, 1],
    colour: '#6d7896',
    icon: [0.37, 0],
    draw(c, o) {
      const list = Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * TAU;
        return [Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.36 + hash(o.seed, i) * 0.1];
      });
      list.push([0, 0, 0.66]);
      puffs(c, o, list, '#66708e');
      shade(c, o, 0, 0, 0.94, 0.94);
      // Sharp stones of ice, tumbling.
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4 + o.seed;
        const d = 0.3 + 0.5 * Math.sqrt((i + 0.5) / 6);
        const x = Math.cos(a) * d, y = Math.sin(a) * d;
        const turn = o.t * (i % 2 ? 1.8 : -1.4) + i;
        const points = Array.from({ length: 8 }, (_, k) => {
          const r = k % 2 ? 0.09 : 0.21;
          return [x + Math.cos(turn + (k / 8) * TAU) * r, y + Math.sin(turn + (k / 8) * TAU) * r];
        });
        inkedPoly(c, o, points, '#e6f6ff', 0.7);
      }
      const jolt = Math.sin(o.t * 7 + o.seed) > 0 ? 0 : 0.5;
      bolt(c, o, -0.5 + jolt * 0.2, -0.45, 0.75 + jolt * 0.2, 1.25, 0.16);
    },
  },
};

// ---------------------------------------------------------------- ground
// The country far below, then the cloud decks, then the curve of the world and the first stars.

// The farthest country: a patchwork of fields, seen through haze.
function fields(c, box, size) {
  const tones = ['rgba(124,164,84,0.46)', 'rgba(196,178,92,0.42)', 'rgba(150,184,104,0.42)', 'rgba(198,150,108,0.36)', 'rgba(96,148,110,0.38)'];
  const cell = size / 2;
  // Corners wander a little, and are shared, so that the fields fit together.
  const corner = (ix, iy) => [
    (ix + (cellRandom(ix, iy, 0, 1) - 0.5) * 0.5) * cell,
    (iy + (cellRandom(ix, iy, 0, 2) - 0.5) * 0.5) * cell,
  ];
  eachCell(box, cell, 0.3, (ix, iy) => {
    const rand = (n) => cellRandom(ix, iy, 0, n);
    const points = [corner(ix, iy), corner(ix + 1, iy), corner(ix + 1, iy + 1), corner(ix, iy + 1)];
    poly(c, points);
    c.fillStyle = tones[Math.floor(rand(3) * tones.length)];
    c.fill();
    c.lineWidth = cell * 0.025;
    c.strokeStyle = 'rgba(236,240,226,0.4)';
    c.stroke();
    const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = points;
    if (rand(4) < 0.3) {
      // Furrows.
      c.beginPath();
      for (let k = 1; k < 5; k++) {
        const t = k / 5;
        c.moveTo(ax + (dx - ax) * t, ay + (dy - ay) * t);
        c.lineTo(bx + (cx - bx) * t, by + (cy - by) * t);
      }
      c.lineWidth = cell * 0.018;
      c.strokeStyle = 'rgba(100,112,78,0.22)';
      c.stroke();
    } else if (rand(4) < 0.42) {
      // A village.
      for (let k = 0; k < 6; k++) {
        const x = (ix + 0.25 + rand(k + 5) * 0.5) * cell, y = (iy + 0.25 + rand(k + 11) * 0.5) * cell;
        c.fillStyle = k % 3 ? 'rgba(190,104,88,0.45)' : 'rgba(250,246,232,0.65)';
        c.fillRect(x, y, cell * 0.07, cell * 0.05);
      }
    } else if (rand(4) < 0.55) {
      // A copse.
      c.beginPath();
      for (let k = 0; k < 8; k++) {
        const x = (ix + 0.3 + rand(k + 5) * 0.4) * cell, y = (iy + 0.3 + rand(k + 15) * 0.4) * cell;
        blot(c, x, y, cell * 0.07, cell * 0.06);
      }
      c.fillStyle = 'rgba(70,112,82,0.3)';
      c.fill();
    }
  });
}

// A flat heap of cloud with its shadow falling on the country beneath.
function cloudBank(c, x, y, r, rand, white) {
  const puff = (dx, dy, grow) => {
    c.beginPath();
    for (let i = 0; i < 7; i++) {
      const s = r * (0.34 + rand(i + 30) * 0.3) * grow;
      blot(c, x + dx + (i - 3) * r * 0.32, y + dy + (rand(i + 40) - 0.5) * r * 0.5, s, s * 0.82);
    }
  };
  puff(r * 0.55, r * 0.8, 0.95);
  c.fillStyle = 'rgba(62,92,132,0.13)';
  c.fill();
  puff(0, 0, 1);
  c.fillStyle = `rgba(255,255,255,${white})`;
  c.fill();
  puff(-r * 0.08, -r * 0.1, 0.66);
  c.fillStyle = `rgba(255,255,255,${white * 0.6})`;
  c.fill();
}

// Small clouds, with a river winding below them.
function cumulus(c, box, size) {
  eachCell(box, size, 0.6, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 1, n);
    // Rivers run from west to east, meeting at the edges of their cells.
    const bend = (i) => y * 1 + cellRandom(i, iy, 1, 90) * size;
    if (((iy % 3) + 3) % 3 === 0) {
      c.beginPath();
      c.moveTo(x, bend(ix));
      c.bezierCurveTo(x + size * 0.35, bend(ix) + (rand(1) - 0.5) * size * 0.6, x + size * 0.65, bend(ix + 1) + (rand(2) - 0.5) * size * 0.6, x + size, bend(ix + 1));
      c.lineWidth = size * 0.035;
      c.strokeStyle = 'rgba(86,146,188,0.4)';
      c.stroke();
    }
    if (rand(0) < 0.55) cloudBank(c, x + rand(3) * size, y + rand(4) * size, size * (0.1 + rand(5) * 0.09), rand, 0.55);
  });
}

// Coast and sea far below, under broad decks of cloud.
function coast(c, box, size) {
  eachCell(box, size, 0.8, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 2, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.45) {
      // A sea, with a pale sandy edge.
      const r = size * (0.3 + rand(3) * 0.26);
      for (const [grow, colour] of [[1.09, 'rgba(226,218,178,0.3)'], [1, 'rgba(78,138,184,0.3)'], [0.6, 'rgba(62,112,164,0.14)']]) {
        lumpy(c, px, py, r * grow, r * 0.78 * grow, 0.4, ix * 31 + iy * 7, 13);
        c.fillStyle = colour;
        c.fill();
      }
    } else if (rand(0) < 0.8) {
      cloudBank(c, px, py, size * (0.14 + rand(3) * 0.1), rand, 0.42);
    }
    if (rand(6) < 0.35) {
      // A mountain range, a few creased wedges.
      for (let i = 0; i < 4; i++) {
        const mx = x + size * (0.15 + rand(7) * 0.5) + i * size * 0.09, my = y + size * (0.2 + rand(8) * 0.5) + i * size * 0.05;
        const r = size * (0.05 + rand(i + 9) * 0.03);
        poly(c, [[mx - r, my + r * 0.6], [mx, my - r], [mx + r, my + r * 0.6]]);
        c.fillStyle = 'rgba(128,112,128,0.26)';
        c.fill();
        poly(c, [[mx - r * 0.35, my - r * 0.44], [mx, my - r], [mx + r * 0.35, my - r * 0.44]]);
        c.fillStyle = 'rgba(255,255,255,0.6)';
        c.fill();
      }
    }
  });
}

function stars(c, box, size, layer, per, big) {
  c.beginPath();
  eachCell(box, size, 0, (ix, iy, x, y) => {
    for (let i = 0; i < per; i++) {
      const px = x + cellRandom(ix, iy, layer, 60 + i) * size, py = y + cellRandom(ix, iy, layer, 70 + i) * size;
      const r = size * big * (0.5 + cellRandom(ix, iy, layer, 80 + i));
      c.moveTo(px, py - r * 2.2);
      c.quadraticCurveTo(px, py, px + r * 2.2, py);
      c.quadraticCurveTo(px, py, px, py + r * 2.2);
      c.quadraticCurveTo(px, py, px - r * 2.2, py);
      c.quadraticCurveTo(px, py, px, py - r * 2.2);
    }
  });
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.fill();
}

// Whole weather systems turning, and the air above growing a deeper blue.
function weather(c, box, size) {
  c.fillStyle = 'rgba(64,86,168,0.2)';
  c.fillRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
  eachCell(box, size, 0.6, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 3, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.3) {
      // A great slow whorl of weather, broad and soft.
      const r = size * (0.2 + rand(3) * 0.14);
      for (let arm = 0; arm < 2; arm++) {
        const turn = rand(4) * TAU + arm * Math.PI;
        for (let i = 0; i < 9; i++) {
          const a = turn + i * 0.4, k = r * (0.2 + i * 0.13), s = r * (0.34 - i * 0.026);
          fillBlot(c, px + Math.cos(a) * k, py + Math.sin(a) * k, s * 1.4, s * 0.7, a + 1.8, 'rgba(255,255,255,0.11)');
        }
      }
      fillBlot(c, px, py, r * 0.34, r * 0.3, 0, 'rgba(255,255,255,0.16)');
    } else if (rand(0) < 0.85) {
      // Long streaks of high cloud.
      for (let i = 0; i < 3; i++) {
        fillBlot(c, px + i * size * 0.07, py + i * size * 0.06, size * (0.2 + rand(i + 5) * 0.16), size * 0.022, -0.3, 'rgba(255,255,255,0.18)');
      }
    }
  });
  stars(c, box, size, 3, 2, 0.0022);
}

// The curve of the world, a thin bright rim of air, and space beyond.
function curve(c, box, size) {
  c.fillStyle = 'rgba(52,48,128,0.3)';
  c.fillRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
  // The limb of the planet: long gentle curves of glowing air over a soft blue-green edge, far apart.
  const every = size * 6;
  for (let row = Math.floor((box.top - size * 2) / every); row * every <= box.bottom + size * 2; row++) {
    const height = (x) => (row + 0.4) * every - Math.cos(x / (size * 2.4) + row * 2) * size * 0.8;
    for (const [below, width, colour] of [[-0.14, 0.09, 'rgba(150,200,255,0.18)'], [-0.06, 0.06, 'rgba(178,232,255,0.3)'], [0, 0.02, 'rgba(240,252,255,0.6)'], [0.1, 0.18, 'rgba(96,172,176,0.24)']]) {
      c.beginPath();
      for (let x = box.left - size * 0.3; x < box.right + size * 0.6; x += size * 0.3) c.lineTo(x, height(x) + below * size);
      c.lineWidth = size * width;
      c.strokeStyle = colour;
      c.stroke();
    }
  }
  eachCell(box, size, 0.5, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 4, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.3) {
      // A faint milky drift.
      for (let i = 0; i < 5; i++) {
        fillBlot(c, px + i * size * 0.09, py - i * size * 0.05, size * 0.14, size * 0.07, -0.5, 'rgba(214,200,250,0.09)');
      }
    } else if (rand(0) < 0.4) {
      // A far-off ringed planet.
      const r = size * (0.035 + rand(6) * 0.025);
      fillBlot(c, px, py, r, r, 0, 'rgba(236,190,170,0.6)');
      c.beginPath();
      c.ellipse(px, py, r * 1.9, r * 0.5, -0.4, 0, TAU);
      c.lineWidth = r * 0.16;
      c.strokeStyle = 'rgba(250,230,200,0.55)';
      c.stroke();
    }
  });
  stars(c, box, size, 4, 9, 0.004);
}

// Thin streaks of cloud rushing past close by, in screen pixels.
function ambience(c, { width, height, time, still }) {
  const t = still ? 0 : time;
  c.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const long = 30 + hash(i, 1) * 60;
    const x = (hash(i, 2) * width + t * (5 + hash(i, 3) * 8)) % (width + long * 2) - long;
    const y = (hash(i, 4) * height + t * (2 + hash(i, 5) * 3)) % height;
    const alpha = 0.1 + 0.12 * clamp(smooth(0, 1, Math.sin(t * 0.4 + i * 2) * 0.5 + 0.5), 0, 1);
    line(c, 1.5 + hash(i, 6) * 2, `rgba(255,255,255,${alpha.toFixed(3)})`, x, y, x + long / 2, y - 4, x + long, y);
  }
}

export default {
  art,
  ground: {
    base: '#a6c8de',
    shadow: 'rgba(40,58,104,0.24)',
    dust: '#f4f8ff',
    mottle: ['rgba(255,255,255,0.1)', 'rgba(86,126,166,0.08)'],
    layers: [[24576000, curve], [6144000, weather], [1536000, coast], [384000, cumulus], [96000, fields]],
  },
  accent: '#3d5c9c',
  ambience,
};
