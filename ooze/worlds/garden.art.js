// The Garden's drawings, and the worked example of a pack's art (see index.js for the format).
import {
  INK, TAU, blot, cellRandom, dot, eachCell, eye, fillBlot, hash, inked, leg, line, lumpy, nib, pick,
  prowl, shade, shine, sixLegs, wash,
} from '../paint.js';

const art = {
  spore: {
    shape: [0, 1, 1],
    colour: '#efe9d2',
    icon: [0.36, 0],
    draw(c, o) {
      c.beginPath();
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * TAU + hash(o.seed, i) * 0.3;
        const reach = 1.05 + hash(o.seed, i + 20) * 0.28 + Math.sin(o.t * 2 + i + o.seed) * 0.05;
        c.moveTo(Math.cos(a) * 0.55, Math.sin(a) * 0.55);
        c.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
      }
      c.lineWidth = o.line * 0.55;
      c.strokeStyle = 'rgba(255,252,232,0.95)';
      c.stroke();
      wash(c, o, 0, 0, 0.7, 0.7, pick(['#f2edd8', '#e8ecd2', '#f4e8da'], o.seed), 0, 0.7);
      shade(c, o, 0, 0, 0.7, 0.7);
      for (let i = 0; i < 4; i++) dot(c, (hash(o.seed, i) - 0.5) * 0.7, (hash(o.seed, i + 4) - 0.5) * 0.7, 0.08, 0.08, '#b9ad86');
      shine(c, o, 0, 0, 0.8, 0.8, '#fff');
    },
  },
  crumb: {
    shape: [0, 1, 0.9],
    colour: '#d89c48',
    icon: [0.41, 0],
    draw(c, o) {
      const fill = pick(['#dea24a', '#d3934a', '#e6b25a'], o.seed);
      c.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + hash(o.seed, i + 30) * 0.4;
        const r = 0.72 + hash(o.seed, i) * 0.45;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.92);
      }
      c.closePath();
      inked(c, o, fill);
      shade(c, o, 0, 0, 0.82, 0.76);
      dot(c, o.lx * 0.28, o.ly * 0.28, 0.42, 0.34, '#f4cd7e', hash(o.seed, 3) * 3);
      for (let i = 0; i < 5; i++) {
        dot(c, (hash(o.seed, i + 8) - 0.5) * 1.1, (hash(o.seed, i + 14) - 0.5) * 1, 0.09, 0.07, '#a4642a');
      }
    },
  },
  aphid: {
    shape: [-0.05, 1, 0.72],
    colour: '#a7c96a',
    icon: [0.37, 0],
    draw(c, o) {
      const fill = pick(['#a9cd6a', '#98c26b', '#bcd274'], o.seed);
      sixLegs(c, o, o.line, INK, 0.95, 0.42);
      const wave = Math.sin(o.t * 5 + o.seed) * 0.1;
      for (const side of [-1, 1]) {
        line(c, o.line * 0.7, INK, 0.62, side * 0.16, 1.15, side * 0.62, 0.62, side * (0.95 + wave));
        line(c, o.line * 1.3, INK, -0.55, side * 0.3, -1.02, side * 0.5);
      }
      c.beginPath();
      c.moveTo(0.55, 0);
      c.bezierCurveTo(0.5, 0.45, 0.05, 0.72, -0.4, 0.68);
      c.bezierCurveTo(-0.95, 0.6, -0.95, -0.6, -0.4, -0.68);
      c.bezierCurveTo(0.05, -0.72, 0.5, -0.45, 0.55, 0);
      inked(c, o, fill);
      shade(c, o, -0.22, 0, 0.68, 0.64);
      for (let i = 0; i < 3; i++) line(c, o.line * 0.6, 'rgba(70,100,30,0.55)', -0.12 - i * 0.22, -0.4, -0.22 - i * 0.22, 0, -0.12 - i * 0.22, 0.4);
      shine(c, o, -0.25, 0, 0.62, 0.56);
      wash(c, o, 0.66, 0, 0.26, 0.3, fill);
      for (const side of [-1, 1]) dot(c, 0.72, side * 0.22, 0.1, 0.1, '#402015');
    },
  },
  seed: {
    shape: [0, 1.08, 0.66],
    colour: '#57463a',
    icon: [0.41, 0],
    draw(c, o) {
      const outline = () => {
        c.beginPath();
        c.moveTo(1.12, 0);
        c.bezierCurveTo(0.6, 0.45, 0.1, 0.72, -0.45, 0.66);
        c.bezierCurveTo(-1.2, 0.55, -1.2, -0.55, -0.45, -0.66);
        c.bezierCurveTo(0.1, -0.72, 0.6, -0.45, 1.12, 0);
      };
      outline();
      inked(c, o, pick(['#55443a', '#48403c', '#66503c'], o.seed));
      for (const k of [-0.62, -0.26, 0.26, 0.62]) {
        line(c, 0.1 + hash(o.seed, k * 10) * 0.05, '#e8dcc0', -0.82, k * 0.6, -0.1, k * 1.02, 0.82, k * 0.18);
      }
      shade(c, o, -0.1, 0, 0.92, 0.6);
      shine(c, o, -0.1, 0, 0.9, 0.62);
      outline();
      nib(c, o.line);
    },
  },
  ant: {
    shape: [0, 1.12, 0.62],
    colour: '#7c3a28',
    icon: [0.34, 0],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const fill = pick(['#8a3f28', '#743424', '#96482a'], o.seed);
      sixLegs(c, o, o.line * 1.4, INK, 0.92, 0.5);
      const wave = Math.sin(o.phase * 0.5 + o.seed) * 0.1;
      for (const side of [-1, 1]) {
        leg(c, o.line * 1.1, INK, 0.72, side * 0.12, 1.0, side * (0.52 + wave), 1.36, side * (0.44 + wave));
        const gape = hunt ? 0.36 + Math.sin(o.t * 14) * 0.08 : 0.08;
        line(c, o.line * 1.7, INK, 0.88, side * 0.18, 1.28, side * (0.16 + gape), 1.24, side * (gape * 0.45 - 0.03));
      }
      wash(c, o, -0.62, 0, 0.5, 0.4, fill);
      shade(c, o, -0.62, 0, 0.5, 0.4);
      shine(c, o, -0.62, 0, 0.5, 0.4);
      line(c, o.line * 0.6, 'rgba(40,10,5,0.5)', -0.68, -0.34, -0.82, 0, -0.68, 0.34);
      wash(c, o, 0.02, 0, 0.3, 0.21, fill);
      wash(c, o, -0.24, 0, 0.09, 0.09, fill);
      wash(c, o, 0.62, 0, 0.35, 0.37, fill);
      shine(c, o, 0.62, 0, 0.35, 0.37);
      for (const side of [-1, 1]) eye(c, 0.72, side * 0.2, 0.12, prowl(o));
    },
  },
  berry: {
    shape: [0, 1, 1],
    colour: '#4f62a8',
    icon: [0.41, 0],
    draw(c, o) {
      const fill = pick(['#5064a8', '#465596', '#5d6cb4'], o.seed);
      lumpy(c, 0, 0, 1, 0.98, 0.06, o.seed);
      inked(c, o, fill);
      shade(c, o, 0, 0, 1, 0.98);
      dot(c, o.lx * 0.38, o.ly * 0.38, 0.5, 0.42, 'rgba(190,205,240,0.45)');
      const x = (hash(o.seed, 1) - 0.5) * 0.4, y = (hash(o.seed, 2) - 0.5) * 0.4;
      const turn = hash(o.seed, 3) * TAU;
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = turn + (i / 10) * TAU;
        const r = i % 2 ? 0.17 : 0.4;
        c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      c.closePath();
      inked(c, o, '#8f94c0', 0.8, '#232648');
      dot(c, x, y, 0.13, 0.13, '#242544');
      shine(c, o, 0, 0, 1, 1);
    },
  },
  ladybird: {
    shape: [0, 1.02, 0.9],
    colour: '#d23c2a',
    icon: [0.38, -0.05],
    draw(c, o) {
      const red = pick(['#d8402a', '#cc3328', '#e0562a'], o.seed);
      sixLegs(c, o, o.line * 1.6, INK, 1.02, 0.4);
      for (const side of [-1, 1]) line(c, o.line, INK, 0.92, side * 0.12, 1.14, side * 0.2, 1.22, side * 0.4);
      wash(c, o, 0.72, 0, 0.34, 0.42, '#2a1f1c');
      for (const side of [-1, 1]) dot(c, 0.84, side * 0.24, 0.11, 0.13, '#f6efdc');
      // Wing cases part a little when startled.
      const open = o.mood === 'flee' ? 0.12 + Math.sin(o.t * 30) * 0.05 : 0;
      if (open) for (const side of [-1, 1]) dot(c, -0.55, side * 0.42, 0.62, 0.24, 'rgba(230,240,240,0.7)', side * -0.5);
      for (const side of [-1, 1]) {
        c.save();
        c.translate(0.6, 0);
        c.rotate(-side * open);
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(0.14, side * 0.55, -0.2, side * 0.9, -0.68, side * 0.9);
        c.bezierCurveTo(-1.2, side * 0.88, -1.6, side * 0.45, -1.56, 0);
        c.closePath();
        inked(c, o, red);
        const n = 2 + Math.floor(hash(o.seed, 5) * 2);
        for (let i = 0; i < n; i++) {
          dot(c, -0.3 - i * (0.95 / n), side * (i % 2 ? 0.3 : 0.56), 0.16, 0.16, '#231815');
        }
        c.restore();
      }
      dot(c, 0.42, 0, 0.14, 0.18, '#231815');
      shade(c, o, -0.15, 0, 0.9, 0.86);
      shine(c, o, -0.15, 0, 0.9, 0.86);
    },
  },
  beetle: {
    shape: [0.02, 1.08, 0.78],
    colour: '#20503f',
    icon: [0.35, -0.1],
    draw(c, o) {
      const fill = pick(['#1f5240', '#1c4548', '#2a4a30'], o.seed);
      sixLegs(c, o, o.line * 2.4, '#1c211c', 0.98, 0.6);
      const gape = o.mood === 'hunt' ? 0.3 + Math.sin(o.t * 12) * 0.08 : 0.1;
      for (const side of [-1, 1]) {
        line(c, o.line * 1.8, INK, 0.78, side * 0.16, 1.14, side * (0.2 + gape), 1.08, side * gape * 0.3);
        leg(c, o.line, INK, 0.72, side * 0.22, 0.92, side * 0.52, 1.14, side * 0.64);
        dot(c, 1.14, side * 0.64, 0.07, 0.07, INK);
      }
      wash(c, o, -0.34, 0, 0.74, 0.66, fill);
      shade(c, o, -0.34, 0, 0.74, 0.66);
      line(c, o.line, '#0b1a14', -1.06, 0, 0.3, 0);
      for (const side of [-1, 1]) {
        line(c, 0.09, 'rgba(96,210,176,0.75)', -0.92, side * 0.3, -0.45, side * 0.52, 0.14, side * 0.4);
        line(c, 0.05, 'rgba(176,130,220,0.65)', -0.84, side * 0.16, -0.46, side * 0.3, 0.06, side * 0.22);
      }
      shine(c, o, -0.34, 0, 0.8, 0.72);
      wash(c, o, 0.42, 0, 0.3, 0.47, fill);
      shine(c, o, 0.42, 0, 0.3, 0.47);
      wash(c, o, 0.73, 0, 0.19, 0.27, '#26332b');
      for (const side of [-1, 1]) eye(c, 0.78, side * 0.22, 0.1, prowl(o), '#e8d46a');
      c.beginPath();
      c.moveTo(0.76, -0.11);
      c.quadraticCurveTo(1.2, -0.14, 1.34, 0);
      c.quadraticCurveTo(1.2, 0.02, 1.16, 0.06);
      c.quadraticCurveTo(1.0, 0.08, 0.76, 0.11);
      c.closePath();
      inked(c, o, '#4b5c46');
    },
  },
  mushroom: {
    shape: [0, 1, 1],
    colour: '#c4503a',
    icon: [0.41, 0],
    draw(c, o) {
      const red = hash(o.seed, 1) < 0.6;
      const cap = red ? pick(['#c94a34', '#b83c30', '#d25c30'], o.seed) : pick(['#c99a62', '#b9885a', '#d4ac74'], o.seed);
      wash(c, o, -0.66, 0.02, 0.5, 0.34, '#efe2c4', -0.1);
      lumpy(c, 0.06, 0, 0.98, 0.98, 0.09, o.seed);
      inked(c, o, cap);
      shade(c, o, 0.06, 0, 0.98, 0.98);
      dot(c, 0.06 + o.lx * 0.2, o.ly * 0.2, 0.52, 0.52, red ? 'rgba(255,150,90,0.25)' : 'rgba(255,230,180,0.35)');
      const n = 5 + Math.floor(hash(o.seed, 2) * 4);
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + o.seed;
        const d = 0.2 + 0.62 * Math.sqrt((i + 0.5) / n);
        const s = 0.09 + hash(o.seed, i + 3) * 0.09;
        lumpy(c, 0.06 + Math.cos(a) * d * 0.9, Math.sin(a) * d * 0.9, s, s * 0.85, 0.35, o.seed + i, 7);
        c.fillStyle = red ? '#f7edd2' : '#ecd9b0';
        c.fill();
      }
      shine(c, o, 0.06, 0, 1, 1);
    },
  },
  snail: {
    shape: [-0.05, 1.15, 0.8],
    colour: '#b98455',
    icon: [0.27, 0.5],
    draw(c, o) {
      line(c, 0.5, 'rgba(236,244,246,0.4)', -2.7, 0.18, -1.9, -0.05, -0.9, 0.05);
      line(c, 0.14, 'rgba(255,255,255,0.45)', -2.3, 0.02, -1.7, -0.08, -1.0, 0);
      const stretch = 1 + Math.sin(o.phase) * 0.05;
      const skin = pick(['#c6b48c', '#b9a884', '#cdb594'], o.seed);
      for (const side of [-1, 1]) {
        const sway = Math.sin(o.t * 1.7 + side + o.seed) * 0.08;
        const x = 1.36 * stretch, y = side * (0.44 + sway);
        line(c, 0.11 + o.line, INK, 0.82 * stretch, side * 0.12, 1.1, side * 0.24, x, y);
        line(c, 0.11, skin, 0.82 * stretch, side * 0.12, 1.1, side * 0.24, x, y);
        eye(c, x, y, 0.13);
      }
      c.beginPath();
      c.moveTo(1.08 * stretch, 0);
      c.bezierCurveTo(1.08 * stretch, 0.5, 0.5, 0.45, -0.3, 0.4);
      c.quadraticCurveTo(-1.0, 0.32, -1.3 * stretch, 0);
      c.quadraticCurveTo(-1.0, -0.32, -0.3, -0.4);
      c.bezierCurveTo(0.5, -0.45, 1.08 * stretch, -0.5, 1.08 * stretch, 0);
      inked(c, o, skin);
      const shell = pick(['#b97a48', '#a8684a', '#c49250', '#9a7458'], o.seed);
      wash(c, o, -0.16, -0.03, 0.82, 0.8, shell);
      shade(c, o, -0.16, -0.03, 0.82, 0.8);
      c.beginPath();
      for (let i = 0; i <= 54; i++) {
        const a = i * 0.245 + 0.4;
        const r = 0.82 * Math.exp(-i * 0.052);
        c.lineTo(-0.16 + Math.cos(a) * r - (0.82 - r) * 0.06, -0.03 + Math.sin(a) * r);
      }
      nib(c, o.line);
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + 0.8;
        line(c, o.line * 0.5, 'rgba(70,35,15,0.45)', -0.16 + Math.cos(a) * 0.55, -0.03 + Math.sin(a) * 0.55, -0.16 + Math.cos(a + 0.14) * 0.76, -0.03 + Math.sin(a + 0.14) * 0.76);
      }
      shine(c, o, -0.16, -0.03, 0.82, 0.8);
    },
  },
  strawberry: {
    shape: [0, 1.05, 0.9],
    colour: '#d63a32',
    icon: [0.4, 0],
    draw(c, o) {
      const red = pick(['#d93a30', '#cc2f36', '#e24a30'], o.seed);
      c.beginPath();
      c.moveTo(1.14, 0);
      c.bezierCurveTo(0.9, 0.55, 0.1, 1.02, -0.45, 0.9);
      c.bezierCurveTo(-1.05, 0.78, -0.95, 0.2, -0.78, 0);
      c.bezierCurveTo(-0.95, -0.2, -1.05, -0.78, -0.45, -0.9);
      c.bezierCurveTo(0.1, -1.02, 0.9, -0.55, 1.14, 0);
      inked(c, o, red);
      shade(c, o, 0.02, 0, 0.92, 0.84);
      for (let row = 0; row < 5; row++) {
        const x = -0.42 + row * 0.3;
        const half = 0.7 - row * 0.13;
        for (let i = 0; i < 4 - (row >> 1); i++) {
          const y = -half + (i + (row % 2) * 0.5) * ((half * 2) / (3.5 - (row >> 1)));
          if (Math.abs(y) > half + 0.05) continue;
          dot(c, x, y, 0.075, 0.05, '#7e1a22');
          dot(c, x + 0.015, y, 0.045, 0.032, '#ffd96a');
        }
      }
      shine(c, o, 0.1, 0, 0.95, 0.85);
      c.beginPath();
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + hash(o.seed, 2) * 0.5;
        const r = i % 2 ? 0.17 : 0.48 + hash(o.seed, i) * 0.22;
        c.lineTo(-0.68 + Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      inked(c, o, '#5c9440');
      line(c, 0.14, '#3f6a2c', -0.68, 0, -1.0, 0.04, -1.16, -0.16);
    },
  },
  mouse: {
    shape: [0, 1.08, 0.72],
    colour: '#97877a',
    icon: [0.28, 0.5],
    draw(c, o) {
      const fur = pick(['#988676', '#8a7a70', '#a48d74'], o.seed);
      const wave = Math.sin(o.phase * 0.45 + o.seed) * 0.45;
      const tail = () => {
        c.beginPath();
        c.moveTo(-0.8, 0);
        c.bezierCurveTo(-1.5, wave * 0.8, -1.7, -wave, -2.35, wave * 0.7 + 0.2);
        c.lineCap = 'round';
      };
      tail();
      c.lineWidth = 0.14 + o.line;
      c.strokeStyle = INK;
      c.stroke();
      tail();
      c.lineWidth = 0.14;
      c.strokeStyle = '#d9a293';
      c.stroke();
      for (const side of [-1, 1]) {
        const step = Math.sin(o.phase + (side > 0 ? Math.PI : 0)) * 0.14;
        wash(c, o, 0.42 + step, side * 0.54, 0.2, 0.1, '#e3ac9b', side * 0.4);
        wash(c, o, -0.52 - step, side * 0.62, 0.27, 0.12, '#e3ac9b', side * 0.2);
      }
      const body = () => {
        c.beginPath();
        c.moveTo(1.22, 0);
        c.bezierCurveTo(0.9, 0.3, 0.55, 0.42, 0.2, 0.55);
        c.bezierCurveTo(-0.45, 0.85, -1.05, 0.55, -1.02, 0);
        c.bezierCurveTo(-1.05, -0.55, -0.45, -0.85, 0.2, -0.55);
        c.bezierCurveTo(0.55, -0.42, 0.9, -0.3, 1.22, 0);
      };
      body();
      inked(c, o, fur);
      shade(c, o, -0.2, 0, 0.8, 0.64);
      for (let i = 0; i < 8; i++) {
        const x = -0.75 + hash(o.seed, i) * 1.1, y = (hash(o.seed, i + 9) - 0.5) * 0.75;
        line(c, o.line * 0.5, 'rgba(60,45,35,0.45)', x, y, x - 0.15, y * 1.06);
      }
      shine(c, o, -0.2, 0, 0.8, 0.66);
      for (const side of [-1, 1]) {
        wash(c, o, 0.38, side * 0.5, 0.29, 0.31, fur);
        dot(c, 0.42, side * 0.5, 0.17, 0.19, '#e3a99c');
        eye(c, 0.8, side * 0.2, 0.1, undefined, '#1d120c');
        for (const k of [0, 1, 2]) line(c, o.line * 0.45, INK, 1.04, side * 0.07, 1.12 - k * 0.1, side * 0.34, 1.05 - k * 0.26, side * (0.52 + k * 0.03));
      }
      dot(c, 1.2, 0, 0.1, 0.09, '#c9717a');
    },
  },
  frog: {
    shape: [-0.05, 1.05, 0.9],
    colour: '#649a3c',
    icon: [0.37, 0],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const skin = pick(['#69a03c', '#5c9040', '#7ea23a'], o.seed);
      const pale = '#c7d486';
      const pulse = 1 + Math.sin(o.t * (hunt ? 8 : 3) + o.seed) * 0.035;
      const kick = o.mood === 'idle' ? 0 : Math.max(0, Math.sin(o.phase * 0.6)) * 0.28;
      const toes = (x, y, a) => {
        for (const k of [-0.55, 0, 0.55]) {
          const tx = x + Math.cos(a + k) * 0.27, ty = y + Math.sin(a + k) * 0.27;
          line(c, 0.07, skin, x, y, tx, ty);
          dot(c, tx, ty, 0.065, 0.065, pale);
        }
      };
      for (const side of [-1, 1]) {
        // Hind leg folded in a Z, front leg bent forward.
        leg(c, 0.3 + o.line * 1.6, INK, -0.4, side * 0.4, 0.04 - kick, side * 0.98, -0.82 - kick, side * 0.9);
        leg(c, 0.3, skin, -0.4, side * 0.4, 0.04 - kick, side * 0.98, -0.82 - kick, side * 0.9);
        toes(-0.82 - kick, side * 0.9, Math.PI - side * 0.55);
        leg(c, 0.17 + o.line * 1.6, INK, 0.3, side * 0.45, 0.34, side * 0.8, 0.72, side * 0.82);
        leg(c, 0.17, skin, 0.3, side * 0.45, 0.34, side * 0.8, 0.72, side * 0.82);
        toes(0.72, side * 0.82, side * 0.15);
      }
      c.beginPath();
      c.moveTo(1.04, 0);
      c.bezierCurveTo(1.0, 0.45 * pulse, 0.55, 0.62 * pulse, 0.05, 0.62 * pulse);
      c.bezierCurveTo(-0.55, 0.66 * pulse, -1.02, 0.35, -0.98, 0);
      c.bezierCurveTo(-1.02, -0.35, -0.55, -0.66 * pulse, 0.05, -0.62 * pulse);
      c.bezierCurveTo(0.55, -0.62 * pulse, 1.0, -0.45 * pulse, 1.04, 0);
      inked(c, o, skin);
      shade(c, o, 0, 0, 0.98, 0.6);
      for (const side of [-1, 1]) line(c, 0.07, pale, -0.8, side * 0.16, -0.1, side * 0.42, 0.5, side * 0.34);
      for (let i = 0; i < 8; i++) {
        dot(c, -0.75 + hash(o.seed, i) * 1.15, (hash(o.seed, i + 7) - 0.5) * 0.75, 0.1, 0.075, '#3f6b2a', i);
      }
      shine(c, o, -0.1, 0, 1, 0.62);
      line(c, o.line, INK, 0.83, -0.33, 1.08, 0, 0.83, 0.33);
      for (const side of [-1, 1]) {
        wash(c, o, 0.56, side * 0.46, 0.29 * pulse, 0.27 * pulse, skin);
        eye(c, 0.6, side * 0.48, 0.19, prowl(o), '#f0c038');
      }
      if (hunt && Math.sin(o.t * 5 + o.seed) > 0.75) {
        line(c, 0.12, '#d76a78', 1.0, 0, 1.3, 0.08, 1.55, -0.04);
        dot(c, 1.55, -0.04, 0.11, 0.11, '#d76a78');
      }
    },
  },
  apple: {
    shape: [0, 1, 0.97],
    colour: '#bb3d30',
    icon: [0.41, 0],
    draw(c, o) {
      const red = pick(['#bd3b2e', '#c74a30', '#a83236'], o.seed);
      // Seen from above, with the two shoulders either side of the stalk.
      c.beginPath();
      c.moveTo(0.04, -0.86);
      c.bezierCurveTo(0.62, -1.18, 1.1, -0.6, 1.02, 0.08);
      c.bezierCurveTo(0.96, 0.72, 0.5, 1.08, 0.02, 0.92);
      c.bezierCurveTo(-0.52, 1.1, -1.04, 0.68, -1.02, -0.02);
      c.bezierCurveTo(-1.08, -0.72, -0.56, -1.16, 0.04, -0.86);
      inked(c, o, red);
      const a = 1.9 + hash(o.seed, 1) * 2;
      dot(c, Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0.5, 0.42, '#b3a640', a);
      dot(c, Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.3, 0.26, '#ccc552', a);
      for (let i = 0; i < 16; i++) {
        const b = hash(o.seed, i) * TAU, d = 0.3 + hash(o.seed, i + 20) * 0.6;
        dot(c, Math.cos(b) * d, Math.sin(b) * d, 0.028, 0.028, '#f1d79a');
      }
      shade(c, o, 0, 0, 1, 0.96);
      dot(c, 0, 0, 0.3, 0.26, 'rgba(90,20,20,0.35)');
      c.beginPath();
      c.moveTo(-0.02, -0.02);
      c.quadraticCurveTo(-0.56, -0.02, -0.6, 0.5);
      c.quadraticCurveTo(-0.08, 0.48, -0.02, -0.02);
      inked(c, o, '#6b9a3e');
      line(c, o.line * 0.6, '#35521f', -0.08, 0.04, -0.34, 0.2, -0.5, 0.4);
      line(c, 0.13 + o.line, INK, 0, 0, 0.14, -0.2, 0.42, -0.28);
      line(c, 0.13, '#7a5432', 0, 0, 0.14, -0.2, 0.42, -0.28);
      shine(c, o, 0, 0, 1.05, 1.05);
      dot(c, o.lx * 0.72, o.ly * 0.72, 0.08, 0.08, '#fff6e6');
    },
  },
  robin: {
    shape: [-0.05, 1.12, 0.76],
    colour: '#80603f',
    icon: [0.34, 0.05],
    draw(c, o) {
      const brown = pick(['#82603e', '#74583c', '#8c6844'], o.seed);
      const hunt = o.mood === 'hunt';
      const flick = Math.sin(o.t * 9 + o.seed) > 0.8 || hunt ? Math.abs(Math.sin(o.t * 16)) * 0.2 : 0;
      for (const side of [-1, 1]) {
        const step = Math.sin(o.phase + (side > 0 ? Math.PI : 0)) * 0.18;
        for (const toe of [-0.14, 0, 0.14]) line(c, o.line, INK, 0.1 + step, side * 0.55, 0.42 + step, side * 0.68 + toe);
      }
      c.beginPath();
      c.moveTo(-0.55, -0.22);
      c.lineTo(-1.55, -0.38);
      c.lineTo(-1.42, 0);
      c.lineTo(-1.55, 0.38);
      c.lineTo(-0.55, 0.22);
      c.closePath();
      inked(c, o, '#584232');
      line(c, o.line * 0.6, INK, -0.7, 0, -1.4, 0);
      wash(c, o, -0.06, 0, 0.86, 0.7, brown);
      // The red breast shows at the front and along the flanks.
      c.beginPath();
      c.moveTo(-0.14, -0.69);
      c.bezierCurveTo(1.12, -0.84, 1.12, 0.84, -0.14, 0.69);
      c.bezierCurveTo(0.4, 0.38, 0.4, -0.38, -0.14, -0.69);
      inked(c, o, '#e8641f', 0.8);
      shade(c, o, -0.06, 0, 0.86, 0.7);
      for (const side of [-1, 1]) {
        c.save();
        c.translate(0.14, side * 0.36);
        c.rotate(-side * flick);
        c.beginPath();
        c.moveTo(0.04, 0);
        c.bezierCurveTo(-0.3, side * 0.34, -0.9, side * 0.2, -1.34, -side * 0.2);
        c.bezierCurveTo(-0.9, -side * 0.22, -0.3, -side * 0.28, 0.04, 0);
        inked(c, o, '#6b4d34');
        for (const k of [0, 1, 2]) line(c, o.line * 0.6, '#c8a878', -0.35 - k * 0.2, side * (0.09 - k * 0.04), -1.1 - k * 0.04, -side * (0.08 + k * 0.05));
        c.restore();
      }
      wash(c, o, 0.66, 0, 0.42, 0.39, brown);
      shine(c, o, 0.66, 0, 0.42, 0.39);
      shine(c, o, -0.15, 0, 0.8, 0.6);
      const gape = hunt ? 0.12 : 0;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(1.0, side * 0.14);
        c.lineTo(1.45, side * gape);
        c.lineTo(1.0, 0);
        c.closePath();
        inked(c, o, side < 0 ? '#eeb02c' : '#d8961c', 0.8);
        eye(c, 0.82, side * 0.23, 0.11, prowl(o), '#f4e2c0');
      }
    },
  },
  pumpkin: {
    shape: [0, 1.04, 1.04],
    colour: '#df7b24',
    icon: [0.41, 0],
    draw(c, o) {
      const orange = pick(['#e27d24', '#d96a20', '#e8922c'], o.seed);
      const turn = hash(o.seed, 1) * TAU;
      // A round body scalloped by its ribs.
      const ribs = 10;
      c.beginPath();
      c.moveTo(Math.cos(turn) * 0.92, Math.sin(turn) * 0.92);
      for (let i = 0; i < ribs; i++) {
        const mid = turn + ((i + 0.5) / ribs) * TAU, end = turn + ((i + 1) / ribs) * TAU;
        c.quadraticCurveTo(Math.cos(mid) * 1.17, Math.sin(mid) * 1.17, Math.cos(end) * 0.92, Math.sin(end) * 0.92);
      }
      c.closePath();
      inked(c, o, orange);
      shade(c, o, 0, 0, 1.04, 1.04);
      for (let i = 0; i < ribs; i++) {
        const a = turn + (i / ribs) * TAU, mid = a + TAU / ribs / 2;
        line(c, o.line * 0.9, '#9c4a12', Math.cos(a) * 0.2, Math.sin(a) * 0.2, Math.cos(a + 0.12) * 0.62, Math.sin(a + 0.12) * 0.62, Math.cos(a) * 0.9, Math.sin(a) * 0.9);
        dot(c, Math.cos(mid) * 0.62, Math.sin(mid) * 0.62, 0.3, 0.09, 'rgba(255,200,96,0.5)', mid);
      }
      dot(c, 0, 0, 0.28, 0.28, 'rgba(120,55,10,0.45)');
      shine(c, o, 0, 0, 1.05, 1.05);
      // A thick dry stalk, curled over.
      const curl = () => {
        c.beginPath();
        c.moveTo(-0.02, 0.04);
        c.bezierCurveTo(0.02, -0.28, 0.24, -0.38, 0.46, -0.24);
        c.lineCap = 'butt';
      };
      curl();
      c.lineWidth = 0.22 + o.line * 1.6;
      c.strokeStyle = INK;
      c.stroke();
      curl();
      c.lineWidth = 0.22;
      c.strokeStyle = '#8c8a42';
      c.stroke();
      // A tendril.
      c.beginPath();
      c.moveTo(-0.1, 0.08);
      c.bezierCurveTo(-0.6, 0.1, -0.3, 0.6, -0.55, 0.55);
      c.bezierCurveTo(-0.78, 0.48, -0.55, 0.3, -0.48, 0.46);
      c.lineWidth = 0.02 + o.line;
      c.strokeStyle = '#4d6a24';
      c.stroke();
    },
  },
  cat: {
    shape: [0, 1.12, 0.7],
    colour: '#d9893a',
    icon: [0.3, 0.3],
    draw(c, o) {
      const ginger = pick(['#dd8c38', '#d27c30', '#e49a46'], o.seed);
      const stripe = '#a4521e';
      const hunt = o.mood === 'hunt';
      const swish = Math.sin(o.t * (hunt ? 6 : 1.8) + o.seed) * (hunt ? 0.5 : 0.35);
      const tail = () => {
        c.beginPath();
        c.moveTo(-0.8, 0);
        c.bezierCurveTo(-1.45, -swish * 0.3, -1.5, swish * 1.3, -1.95, swish + 0.1);
        c.lineCap = 'round';
      };
      tail();
      c.lineWidth = 0.26 + o.line * 1.6;
      c.strokeStyle = INK;
      c.stroke();
      tail();
      c.lineWidth = 0.26;
      c.strokeStyle = ginger;
      c.stroke();
      tail();
      c.setLineDash([0.12, 0.2]);
      c.lineCap = 'butt';
      c.strokeStyle = stripe;
      c.stroke();
      c.setLineDash([]);
      for (const side of [-1, 1]) {
        const step = Math.sin(o.phase + (side > 0 ? Math.PI : 0)) * 0.14;
        wash(c, o, 0.72 + step, side * 0.42, 0.25, 0.14, '#f6e4c4', side * 0.12);
        wash(c, o, -0.62 - step, side * 0.46, 0.32, 0.2, ginger, side * -0.25);
      }
      const body = () => {
        c.beginPath();
        c.moveTo(0.66, 0);
        c.bezierCurveTo(0.66, 0.6, 0.25, 0.54, -0.1, 0.48);
        c.bezierCurveTo(-0.45, 0.72, -1.05, 0.62, -1.02, 0);
        c.bezierCurveTo(-1.05, -0.62, -0.45, -0.72, -0.1, -0.48);
        c.bezierCurveTo(0.25, -0.54, 0.66, -0.6, 0.66, 0);
      };
      body();
      inked(c, o, ginger);
      for (let i = 0; i < 4; i++) {
        const x = 0.22 - i * 0.31;
        const w = i === 1 ? 0.42 : 0.5;
        for (const side of [-1, 1]) line(c, 0.1, stripe, x - 0.08, side * w, x + 0.05, side * w * 0.55, x + 0.02, side * 0.13);
      }
      line(c, 0.09, stripe, -0.95, 0, 0.3, 0);
      shade(c, o, -0.18, 0, 0.86, 0.58);
      shine(c, o, -0.18, 0, 0.86, 0.6);
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(0.56, side * 0.44);
        c.lineTo(0.68, side * 0.82);
        c.quadraticCurveTo(0.95, side * 0.66, 0.98, side * 0.32);
        c.closePath();
        inked(c, o, ginger);
        c.beginPath();
        c.moveTo(0.68, side * 0.49);
        c.lineTo(0.73, side * 0.7);
        c.lineTo(0.87, side * 0.44);
        c.fillStyle = '#e59c8c';
        c.fill();
      }
      wash(c, o, 0.86, 0, 0.44, 0.5, ginger);
      for (const k of [-0.17, 0, 0.17]) line(c, 0.07, stripe, 0.5, k * 1.2, 0.74, k * 0.8);
      shine(c, o, 0.86, 0, 0.44, 0.5);
      dot(c, 1.17, 0, 0.17, 0.27, '#f8ead0');
      for (const side of [-1, 1]) {
        eye(c, 1.02, side * 0.23, 0.13, prowl(o), '#a9c94a');
        for (const k of [0, 1, 2]) line(c, o.line * 0.5, '#fff6e0', 1.2, side * 0.12, 1.24 - k * 0.04, side * 0.45, 1.16 - k * 0.14, side * (0.74 + k * 0.03));
      }
      dot(c, 1.3, 0, 0.065, 0.085, '#b9545c');
    },
  },
  thistle: {
    shape: [0, 1, 1],
    colour: '#8f5aa0',
    icon: [0.4, 0],
    draw(c, o) {
      const head = pick(['#9a52a8', '#8a48a0', '#a85c9c'], o.seed);
      const spikes = (n, inner, outer, turn) => {
        c.beginPath();
        for (let i = 0; i < n * 2; i++) {
          const a = turn + (i / (n * 2)) * TAU;
          const r = i % 2 ? inner : outer * (0.9 + hash(o.seed, i) * 0.18);
          c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        c.closePath();
      };
      spikes(11, 0.6, 1.14, hash(o.seed, 1) * TAU);
      inked(c, o, '#6f8a4a');
      spikes(9, 0.55, 0.88, hash(o.seed, 2) * TAU);
      inked(c, o, '#8aa25c', 0.7);
      lumpy(c, 0, 0, 0.6, 0.6, 0.2, o.seed, 13);
      inked(c, o, head);
      shade(c, o, 0, 0, 0.6, 0.6);
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4 + o.seed;
        const d = 0.5 * Math.sqrt((i + 0.5) / 16);
        line(c, 0.06, '#e3b4e8', Math.cos(a) * d * 0.6, Math.sin(a) * d * 0.6, Math.cos(a) * (d + 0.14), Math.sin(a) * (d + 0.14));
      }
      shine(c, o, 0, 0, 0.6, 0.6);
    },
  },
};

// ---------------------------------------------------------------- ground

function grit(c, box, size) {
  for (const [n, colour] of [[0, 'rgba(105,75,42,0.42)'], [1, 'rgba(240,222,184,0.6)'], [2, 'rgba(140,108,66,0.3)']]) {
    c.beginPath();
    eachCell(box, size, 0, (ix, iy, x, y) => {
      for (let i = 0; i < 3; i++) {
        const k = n * 3 + i;
        const big = n === 2 ? 0.075 : 0.022;
        const r = size * (big * 0.5 + big * cellRandom(ix, iy, 0, k + 20));
        blot(c, x + cellRandom(ix, iy, 0, k) * size, y + cellRandom(ix, iy, 0, k + 10) * size, r, r * 0.75, k);
      }
    });
    c.fillStyle = colour;
    c.fill();
  }
}

function pebbles(c, box, size) {
  eachCell(box, size, 0.3, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 1, n);
    for (let i = 0; i < 2; i++) {
      if (rand(i) > 0.55) continue;
      const px = x + rand(i + 2) * size, py = y + rand(i + 4) * size;
      const r = size * (0.04 + rand(i + 6) * 0.09);
      const rot = rand(i + 8) * 3;
      fillBlot(c, px + r * 0.14, py + r * 0.2, r, r * 0.72, rot, 'rgba(100,72,44,0.2)');
      fillBlot(c, px, py, r, r * 0.72, rot, rand(i + 10) > 0.5 ? '#bcae93' : '#ab9678');
      fillBlot(c, px - r * 0.22, py - r * 0.24, r * 0.46, r * 0.26, rot, 'rgba(232,220,192,0.55)');
    }
    // A splinter of bark.
    if (rand(12) < 0.25) {
      fillBlot(c, x + rand(13) * size, y + rand(14) * size, size * 0.13, size * 0.028, rand(15) * TAU, 'rgba(122,82,48,0.45)');
    }
  });
}

function moss(c, box, size) {
  eachCell(box, size, 0.4, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 2, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.4) {
      const tone = rand(3) > 0.5 ? '128,138,66' : '112,130,72';
      for (const [spread, alpha, grow] of [[0.2, 0.3, 1], [0.15, 0.34, 0.55]]) {
        c.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = rand(i + 4) * TAU, d = Math.sqrt(rand(i + 14)) * size * spread;
          const r = size * (0.035 + rand(i + 24) * 0.055) * grow;
          blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d, r, r);
        }
        c.fillStyle = `rgba(${tone},${alpha})`;
        c.fill();
      }
      c.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = rand(i + 40) * TAU, d = Math.sqrt(rand(i + 52)) * size * 0.2;
        blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d, size * 0.009, size * 0.009);
      }
      c.fillStyle = 'rgba(196,196,108,0.55)';
      c.fill();
    } else if (rand(3) < 0.5) {
      // A dry twig.
      const a = rand(5) * TAU, l = size * 0.3;
      c.beginPath();
      c.moveTo(px, py);
      c.quadraticCurveTo(px + Math.cos(a + 0.3) * l * 0.6, py + Math.sin(a + 0.3) * l * 0.6, px + Math.cos(a) * l, py + Math.sin(a) * l);
      c.moveTo(px + Math.cos(a + 0.2) * l * 0.5, py + Math.sin(a + 0.2) * l * 0.5);
      c.lineTo(px + Math.cos(a + 0.9) * l * 0.75, py + Math.sin(a + 0.9) * l * 0.75);
      c.strokeStyle = 'rgba(112,82,54,0.4)';
      c.lineWidth = size * 0.016;
      c.lineCap = 'round';
      c.stroke();
    }
  });
}

function litter(c, box, size) {
  eachCell(box, size, 0.45, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 3, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.45) {
      // A fallen leaf, long faded.
      const l = size * (0.18 + rand(3) * 0.14);
      c.save();
      c.translate(px, py);
      c.rotate(rand(4) * TAU);
      c.beginPath();
      c.moveTo(-l, 0);
      c.bezierCurveTo(-l * 0.5, -l * 0.7, l * 0.4, -l * 0.55, l, 0);
      c.bezierCurveTo(l * 0.4, l * 0.55, -l * 0.5, l * 0.7, -l, 0);
      c.fillStyle = ['rgba(176,120,62,0.34)', 'rgba(186,148,70,0.36)', 'rgba(132,138,76,0.33)'][Math.floor(rand(5) * 3)];
      c.fill();
      c.beginPath();
      c.moveTo(-l * 1.2, 0);
      c.lineTo(l * 0.9, 0);
      for (let i = -1; i <= 1; i++) {
        for (const side of [-1, 1]) {
          c.moveTo(i * l * 0.34, 0);
          c.lineTo(i * l * 0.34 + l * 0.24, side * l * 0.3);
        }
      }
      c.strokeStyle = 'rgba(112,78,40,0.3)';
      c.lineWidth = l * 0.035;
      c.stroke();
      c.restore();
    } else if (rand(0) < 0.8) {
      // A tuft of grass seen from above.
      for (const [colour, turn, reach] of [['rgba(106,122,54,0.5)', 0, 1], ['rgba(148,158,80,0.55)', 0.4, 0.66]]) {
        c.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + rand(i + 6) * 0.7 + turn;
          const l = size * (0.09 + rand(i + 16) * 0.1) * reach;
          const w = size * 0.012;
          c.moveTo(px - Math.sin(a) * w, py + Math.cos(a) * w);
          c.quadraticCurveTo(px + Math.cos(a) * l * 0.6, py + Math.sin(a) * l * 0.6, px + Math.cos(a + 0.35) * l, py + Math.sin(a + 0.35) * l);
          c.quadraticCurveTo(px + Math.cos(a) * l * 0.4, py + Math.sin(a) * l * 0.4, px + Math.sin(a) * w, py - Math.cos(a) * w);
        }
        c.fillStyle = colour;
        c.fill();
      }
    }
  });
}

function paving(c, box, size) {
  eachCell(box, size, 0.3, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 4, n);
    const px = x + size * (0.3 + rand(1) * 0.4), py = y + size * (0.3 + rand(2) * 0.4);
    if (rand(0) < 0.42) {
      // A flagstone sunk into the soil.
      const trace = (grow) => {
        c.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + rand(3) * 2;
          const r = size * (0.24 + rand(i + 4) * 0.13) * grow;
          c.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r);
        }
        c.closePath();
      };
      c.lineJoin = 'round';
      trace(1.04);
      c.fillStyle = 'rgba(112,92,60,0.25)';
      c.fill();
      trace(0.97);
      c.fillStyle = rand(12) > 0.5 ? 'rgba(208,196,166,0.62)' : 'rgba(188,182,160,0.58)';
      c.fill();
      c.beginPath();
      for (let i = 0; i < 26; i++) {
        const a = rand(i + 20) * TAU, d = Math.sqrt(rand(i + 50)) * size * 0.2;
        const r = size * (0.004 + rand(i + 80) * 0.01);
        blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d, r, r);
      }
      c.fillStyle = 'rgba(122,110,84,0.3)';
      c.fill();
    } else if (rand(0) < 0.62) {
      // The end of a bed: a short run of old bricks.
      c.save();
      c.translate(px, py);
      c.rotate((rand(3) > 0.5 ? 0 : Math.PI / 2) + (rand(4) - 0.5) * 0.3);
      for (let i = -3; i < 3; i++) {
        c.fillStyle = rand(i + 9) > 0.5 ? 'rgba(178,104,72,0.38)' : 'rgba(160,96,70,0.34)';
        c.fillRect(i * size * 0.13, -size * 0.045 + (rand(i + 20) - 0.5) * size * 0.012, size * 0.12, size * 0.09);
      }
      c.restore();
    }
    // Shade thrown by leaves overhead.
    if (rand(16) < 0.5) {
      const sx = x + rand(17) * size, sy = y + rand(18) * size;
      c.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = rand(i + 100) * TAU, d = rand(i + 110) * size * 0.3;
        blot(c, sx + Math.cos(a) * d, sy + Math.sin(a) * d, size * (0.07 + rand(i + 120) * 0.08), size * 0.04, a);
      }
      c.fillStyle = 'rgba(80,92,48,0.13)';
      c.fill();
    }
  });
}

// Drifting pollen, in screen pixels. `still` asks for no movement.
function ambience(c, { width, height, time, still }) {
  c.fillStyle = 'rgba(255,240,160,0.5)';
  c.beginPath();
  for (let i = 0; i < 14; i++) {
    const t = still ? 0 : time;
    const x = (((hash(i, 1) * width + t * (6 + hash(i, 2) * 10) + Math.sin(t * 0.7 + i) * 14) % width) + width) % width;
    const y = (((hash(i, 3) * height - t * (3 + hash(i, 4) * 6)) % height) + height) % height;
    blot(c, x, y, 1.4 + hash(i, 5), 1.4 + hash(i, 5));
  }
  c.fill();
}

export default {
  art,
  ground: {
    base: '#bd9e72',
    shadow: 'rgba(78,50,22,0.27)',
    dust: '#d9c196',
    mottle: ['rgba(230,208,162,0.14)', 'rgba(132,100,58,0.11)'],
    layers: [[6144, paving], [1536, litter], [384, moss], [96, pebbles], [24, grit]],
  },
  accent: '#54702f',
  ambience,
};
