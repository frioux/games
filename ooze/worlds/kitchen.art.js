// The Kitchen's drawings (see index.js for the format). Moonlit tiles underfoot, and whatever got
// left out.
import {
  INK, TAU, blot, cellRandom, dot, eachCell, eye, fillBlot, hash, inked, leg, line, lumpy, nib, oval,
  pick, prowl, shade, shine, sixLegs, wash,
} from '../paint.js';

// A stroke with an ink edge: tails, stalks, handles and legs that need to look solid.
function cord(c, o, width, colour, path) {
  c.lineCap = c.lineJoin = 'round';
  path();
  c.lineWidth = width + o.line * 1.7;
  c.strokeStyle = INK;
  c.stroke();
  path();
  c.lineWidth = width;
  c.strokeStyle = colour;
  c.stroke();
}

const curve = (c, x0, y0, x1, y1, x2, y2, x3, y3) => () => {
  c.beginPath();
  c.moveTo(x0, y0);
  c.bezierCurveTo(x1, y1, x2, y2, x3, y3);
};

// A rectangle with rounded corners, as a path.
function slab(c, x0, y0, x1, y1, r) {
  c.beginPath();
  c.moveTo(x0 + r, y0);
  c.lineTo(x1 - r, y0);
  c.quadraticCurveTo(x1, y0, x1, y0 + r);
  c.lineTo(x1, y1 - r);
  c.quadraticCurveTo(x1, y1, x1 - r, y1);
  c.lineTo(x0 + r, y1);
  c.quadraticCurveTo(x0, y1, x0, y1 - r);
  c.lineTo(x0, y0 + r);
  c.quadraticCurveTo(x0, y0, x0 + r, y0);
  c.closePath();
}

const art = {
  kitchenSugar: {
    shape: [0, 0.95, 0.95],
    colour: '#fbfaf2',
    icon: [0.38, 0],
    draw(c, o) {
      // A cube of crystal, lying a little askew.
      c.save();
      c.rotate((hash(o.seed, 1) - 0.5) * 1.2);
      const k = 0.78 + hash(o.seed, 2) * 0.1;
      c.beginPath();
      for (const [x, y] of [[1, -0.55], [0.62, -1], [-0.7, -0.92], [-1, -0.5], [-0.92, 0.72], [-0.5, 1], [0.78, 0.9], [1, 0.45]]) c.lineTo(x * k, y * k);
      c.closePath();
      inked(c, o, pick(['#eef0ea', '#f4efe2', '#e6eef2'], o.seed), 0.9);
      shade(c, o, 0, 0, k, k);
      c.beginPath();
      for (const [x, y] of [[0.6, -0.56], [-0.52, -0.6], [-0.62, 0.5], [0.52, 0.56]]) c.lineTo(x * k, y * k);
      c.closePath();
      c.fillStyle = '#ffffff';
      c.fill();
      line(c, o.line * 0.5, 'rgba(90,110,130,0.5)', -0.52 * k, -0.6 * k, -0.9 * k, -0.86 * k);
      line(c, o.line * 0.5, 'rgba(90,110,130,0.5)', 0.52 * k, 0.56 * k, 0.86 * k, 0.84 * k);
      c.restore();
      const glint = Math.max(0, Math.sin(o.t * 2.2 + o.seed * 1.7));
      if (glint > 0.6) {
        const g = (glint - 0.6) * 1.2;
        line(c, o.line * 0.8, '#fff', o.lx * 0.5 - g, o.ly * 0.5, o.lx * 0.5 + g, o.ly * 0.5);
        line(c, o.line * 0.8, '#fff', o.lx * 0.5, o.ly * 0.5 - g, o.lx * 0.5, o.ly * 0.5 + g);
      }
    },
  },
  kitchenRice: {
    shape: [0, 1.15, 0.52],
    colour: '#f3ead0',
    icon: [0.39, 0],
    draw(c, o) {
      const fill = pick(['#f5edd6', '#efe2bc', '#f8f2e2', '#d9b98a'], o.seed);
      const trace = () => {
        c.beginPath();
        c.moveTo(1.18, 0.06);
        c.bezierCurveTo(1.05, 0.56, -0.5, 0.7, -0.98, 0.34);
        c.quadraticCurveTo(-0.9, 0.16, -0.72, 0.08);
        c.quadraticCurveTo(-1.02, -0.02, -1.1, -0.2);
        c.bezierCurveTo(-0.6, -0.68, 0.95, -0.5, 1.18, 0.06);
      };
      trace();
      inked(c, o, fill);
      shade(c, o, 0.04, 0, 1.02, 0.5);
      line(c, o.line * 0.7, 'rgba(150,120,70,0.45)', -0.6, 0.06, 0.2, -0.04, 0.86, 0.04);
      shine(c, o, 0.04, 0, 1.1, 0.55, '#fff');
    },
  },
  kitchenFly: {
    shape: [0, 1.05, 0.8],
    colour: '#a06a38',
    icon: [0.36, 0],
    draw(c, o) {
      const tan = pick(['#c08a48', '#b87c3c', '#c99a58'], o.seed);
      const startled = o.mood === 'flee';
      sixLegs(c, o, o.line * 1.1, INK, 0.82, 0.45);
      // Wings lie back at rest and blur when it takes fright.
      const buzz = startled ? Math.sin(o.t * 40) * 0.25 : Math.sin(o.t * 2 + o.seed) * 0.03;
      for (const side of [-1, 1]) {
        c.save();
        c.translate(0.12, side * 0.22);
        c.rotate(-side * ((startled ? 0.95 : 0.3) + buzz));
        oval(c, -0.7, 0, 0.82, 0.3);
        c.fillStyle = 'rgba(225,240,255,0.66)';
        c.fill();
        nib(c, o.line * 0.6, 'rgba(58,39,24,0.75)');
        line(c, o.line * 0.45, 'rgba(58,39,24,0.45)', -0.05, 0, -0.7, -side * 0.06, -1.36, side * 0.02);
        c.restore();
      }
      wash(c, o, -0.45, 0, 0.5, 0.33, tan);
      for (const x of [-0.62, -0.42]) line(c, o.line * 1.1, '#5c3818', x, -0.27, x - 0.08, 0, x, 0.27);
      shine(c, o, -0.45, 0, 0.5, 0.33);
      wash(c, o, 0.14, 0, 0.36, 0.34, tan);
      shade(c, o, 0.14, 0, 0.36, 0.34);
      wash(c, o, 0.6, 0, 0.25, 0.3, tan);
      for (const side of [-1, 1]) {
        wash(c, o, 0.66, side * 0.27, 0.23, 0.2, '#c8321e', side * 0.4, 0.8);
        dot(c, 0.7, side * 0.3 - 0.06, 0.06, 0.05, '#ffd9c8');
      }
    },
  },
  kitchenPea: {
    shape: [0, 1, 0.98],
    colour: '#74b83a',
    icon: [0.4, 0],
    draw(c, o) {
      const green = pick(['#7cbc3c', '#6eae34', '#8cc444'], o.seed);
      lumpy(c, 0, 0, 1, 0.98, 0.04, o.seed);
      inked(c, o, green);
      shade(c, o, 0, 0, 1, 0.98);
      dot(c, o.lx * 0.3, o.ly * 0.3, 0.55, 0.5, 'rgba(216,240,130,0.45)');
      // The little hook where it hung in the pod, and a seam.
      const a = hash(o.seed, 3) * TAU;
      const x = Math.cos(a), y = Math.sin(a);
      line(c, o.line * 0.8, '#3f6e1e', x * 0.9, y * 0.9, x * 0.45 - y * 0.35, y * 0.45 + x * 0.35, -x * 0.1 - y * 0.28, -y * 0.1 + x * 0.28);
      dot(c, x * 0.66, y * 0.66, 0.2, 0.11, '#d8e89a', a + 1.57);
      shine(c, o, 0, 0, 1, 1, '#f4ffd8');
    },
  },
  kitchenBean: {
    shape: [0, 1.08, 0.78],
    colour: '#6a3a1e',
    icon: [0.39, 0],
    draw(c, o) {
      const brown = pick(['#6e3c1e', '#5c3018', '#7c4824'], o.seed);
      wash(c, o, 0, 0, 1.08, 0.78, brown);
      shade(c, o, 0, 0, 1.08, 0.78);
      shine(c, o, 0, 0, 1.08, 0.78, 'rgba(255,214,160,0.65)');
      // The crease that makes it a coffee bean.
      const seam = curve(c, -0.94, 0.04, -0.35, -0.46, 0.3, 0.46, 0.94, -0.04);
      seam();
      c.lineCap = 'round';
      c.lineWidth = 0.17;
      c.strokeStyle = '#2a1408';
      c.stroke();
      c.save();
      c.translate(0, 0.11);
      seam();
      c.lineWidth = 0.055;
      c.strokeStyle = '#c08c58';
      c.stroke();
      c.restore();
    },
  },
  kitchenRoach: {
    shape: [-0.05, 1.05, 0.62],
    colour: '#8a3a18',
    icon: [0.29, -0.05],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const fill = pick(['#96421a', '#843414', '#a45020'], o.seed);
      sixLegs(c, o, o.line * 1.9, '#4a2410', 0.95, 0.75);
      // Long feelers, sweeping.
      for (const side of [-1, 1]) {
        const sweep = Math.sin(o.t * (hunt ? 9 : 2.4) + o.seed + side) * 0.18;
        line(c, o.line * 0.85, INK, 0.92, side * 0.14, 1.75, side * (0.25 + sweep), 1.35 - (hunt ? -0.45 : 0.5), side * (1.12 + sweep));
        line(c, o.line * 1.2, INK, -0.98, side * 0.18, -1.3, side * 0.36);
        const gape = hunt ? 0.22 + Math.sin(o.t * 15) * 0.07 : 0.04;
        line(c, o.line * 1.8, INK, 0.94, side * 0.12, 1.2, side * (0.1 + gape), 1.16, side * gape * 0.4);
      }
      wash(c, o, 0.84, 0, 0.23, 0.27, '#3c1c0c');
      for (const side of [-1, 1]) eye(c, 0.92, side * 0.19, 0.09, prowl(o), hunt ? '#ffb040' : '#e8c890');
      // Wings folded over the back, one over the other.
      wash(c, o, -0.28, 0, 0.82, 0.54, fill);
      shade(c, o, -0.28, 0, 0.82, 0.54);
      line(c, o.line * 0.8, '#4a1c08', 0.3, -0.06, -0.3, 0.16, -1.05, -0.08);
      for (const side of [-1, 1]) line(c, o.line * 0.5, 'rgba(255,190,120,0.55)', 0.14, side * 0.28, -0.3, side * 0.42, -0.82, side * 0.24);
      shine(c, o, -0.3, 0, 0.82, 0.56);
      wash(c, o, 0.5, 0, 0.34, 0.48, '#c47a34');
      dot(c, 0.46, 0, 0.21, 0.31, '#5a2810');
      shine(c, o, 0.5, 0, 0.34, 0.48);
    },
  },
  kitchenGrape: {
    shape: [0, 1.08, 0.86],
    colour: '#74407e',
    icon: [0.38, 0.05],
    draw(c, o) {
      const white = hash(o.seed, 1) < 0.35;
      const skin = white ? pick(['#b6c850', '#a8bc48'], o.seed) : pick(['#7a3e82', '#66346e', '#88406c'], o.seed);
      cord(c, o, 0.14, '#8a7a3a', curve(c, -0.85, 0, -1.1, 0, -1.2, -0.05, -1.32, -0.22));
      wash(c, o, 0.04, 0, 1.06, 0.86, skin);
      shade(c, o, 0.04, 0, 1.06, 0.86);
      // The dusty bloom on the skin.
      dot(c, 0.04 + o.lx * 0.3, o.ly * 0.24, 0.62, 0.46, white ? 'rgba(235,245,190,0.4)' : 'rgba(186,180,236,0.36)');
      dot(c, -0.88, 0, 0.1, 0.17, white ? '#7a8028' : '#3c1c42');
      shine(c, o, 0.04, 0, 1.06, 0.86, '#fff');
      dot(c, o.lx * 0.66, o.ly * 0.55, 0.07, 0.07, '#fff');
    },
  },
  kitchenSpider: {
    shape: [0, 0.95, 0.72],
    colour: '#5a4232',
    icon: [0.29, 0],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const fur = pick(['#6a4c36', '#57402e', '#785638'], o.seed);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const step = Math.sin(o.phase + i * Math.PI + (side > 0 ? Math.PI : 0)) * 0.13;
          // Hip, knee and foot; the front pair rears up when it comes for you.
          let [kx, ky, fx, fy] = [[0.95, 0.8, 1.5, 0.78], [0.55, 1.2, 0.85, 1.45], [-0.3, 1.2, -0.62, 1.48], [-0.82, 0.82, -1.45, 0.98]][i];
          if (hunt && i === 0) [kx, ky, fx, fy] = [1.15, 0.7, 1.62, 0.34 + Math.sin(o.t * 10 + side) * 0.14];
          const hx = 0.42 - i * 0.14;
          cord(c, o, 0.075, fur, () => {
            c.beginPath();
            c.moveTo(hx, side * 0.16);
            c.lineTo(kx + step * 0.5, side * ky);
            c.lineTo(fx + step, side * fy);
          });
          dot(c, kx + step * 0.5, side * ky, 0.065, 0.065, '#c49a68');
        }
        cord(c, o, 0.08, fur, curve(c, 0.64, side * 0.14, 0.88, side * 0.3, 1.02, side * 0.24, 1.06, side * 0.1));
      }
      lumpy(c, -0.46, 0, 0.62, 0.52, 0.08, o.seed, 13);
      inked(c, o, fur);
      shade(c, o, -0.46, 0, 0.62, 0.52);
      for (let i = 0; i < 3; i++) {
        const x = -0.24 - i * 0.24;
        line(c, o.line * 1.3, '#dcb57e', x - 0.14, -0.22 + i * 0.04, x + 0.06, 0, x - 0.14, 0.22 - i * 0.04);
      }
      shine(c, o, -0.46, 0, 0.62, 0.52);
      wash(c, o, 0.34, 0, 0.4, 0.34, fur);
      shade(c, o, 0.34, 0, 0.4, 0.34);
      line(c, o.line * 1.2, '#dcb57e', 0.06, 0, 0.5, 0);
      for (const side of [-1, 1]) {
        eye(c, 0.66, side * 0.12, 0.105, prowl(o), hunt ? '#ff9a3a' : '#f4e6c8');
        dot(c, 0.54, side * 0.27, 0.05, 0.05, INK);
      }
    },
  },
  kitchenBiscuit: {
    shape: [0, 1, 1],
    colour: '#d69a4c',
    icon: [0.4, 0],
    draw(c, o) {
      const sort = Math.floor(hash(o.seed, 4) * 3);
      c.save();
      c.rotate(hash(o.seed, 1) * TAU);
      if (sort === 1) {
        // A custard cream: a squarish sandwich with a pressed frame.
        slab(c, -0.98, -0.78, 0.98, 0.78, 0.18);
        inked(c, o, '#e0ae58');
        slab(c, -0.76, -0.56, 0.76, 0.56, 0.14);
        nib(c, o.line * 0.8, '#94601f');
        oval(c, 0, 0, 0.34, 0.27);
        nib(c, o.line * 0.8, '#94601f');
        for (const x of [-0.54, 0.54]) for (const y of [-0.34, 0.34]) dot(c, x, y, 0.075, 0.075, '#94601f');
        for (const [x, y] of [[-0.12, 0], [0.12, 0]]) dot(c, x, y, 0.06, 0.06, '#94601f');
      } else {
        const n = 18;
        c.beginPath();
        c.moveTo(1, 0);
        for (let i = 0; i < n; i++) {
          const mid = ((i + 0.5) / n) * TAU, end = ((i + 1) / n) * TAU;
          c.quadraticCurveTo(Math.cos(mid) * 1.14, Math.sin(mid) * 1.14, Math.cos(end), Math.sin(end));
        }
        c.closePath();
        inked(c, o, sort === 0 ? '#d89a48' : '#e6b660');
        dot(c, 0, 0, 0.78, 0.78, sort === 0 ? '#e2aa58' : '#eec474');
        if (sort === 0) {
          // Chocolate chips.
          for (let i = 0; i < 8; i++) {
            const a = i * 2.4 + o.seed, d = 0.74 * Math.sqrt((i + 0.4) / 8);
            lumpy(c, Math.cos(a) * d, Math.sin(a) * d, 0.16, 0.13, 0.4, o.seed + i, 6);
            inked(c, o, '#4e2a16', 0.5);
          }
        } else {
          // A jam ring.
          wash(c, o, 0, 0, 0.4, 0.4, '#c32c34');
          dot(c, -0.1, -0.12, 0.15, 0.09, '#f08c88', -0.6);
          for (let i = 0; i < 10; i++) dot(c, Math.cos((i / 10) * TAU) * 0.68, Math.sin((i / 10) * TAU) * 0.68, 0.055, 0.055, '#96601f');
        }
      }
      c.restore();
      shade(c, o, 0, 0, 0.9, sort === 1 ? 0.74 : 0.95);
      shine(c, o, 0, 0, 0.95, 0.85);
    },
  },
  kitchenEgg: {
    shape: [0, 1.12, 0.88],
    colour: '#d49a68',
    icon: [0.38, 0],
    draw(c, o) {
      const shell = pick(['#d8a070', '#c88a58', '#f2e8d4', '#e0b488'], o.seed);
      c.beginPath();
      c.moveTo(1.14, 0);
      c.bezierCurveTo(1.14, 0.62, 0.45, 0.88, -0.22, 0.88);
      c.bezierCurveTo(-0.84, 0.88, -1.12, 0.48, -1.12, 0);
      c.bezierCurveTo(-1.12, -0.48, -0.84, -0.88, -0.22, -0.88);
      c.bezierCurveTo(0.45, -0.88, 1.14, -0.62, 1.14, 0);
      inked(c, o, shell);
      shade(c, o, -0.04, 0, 1.08, 0.86);
      dot(c, o.lx * 0.34, o.ly * 0.3, 0.6, 0.46, 'rgba(255,248,232,0.35)');
      for (let i = 0; i < 12; i++) {
        const a = hash(o.seed, i) * TAU, d = Math.sqrt(hash(o.seed, i + 30)) * 0.76;
        const r = 0.02 + hash(o.seed, i + 60) * 0.028;
        dot(c, Math.cos(a) * d, Math.sin(a) * d * 0.9, r, r, 'rgba(120,62,30,0.55)');
      }
      shine(c, o, 0, 0, 1.1, 0.9, '#fffaf0');
    },
  },
  kitchenMouse: {
    shape: [0, 1.05, 0.74],
    colour: '#8b90a0',
    icon: [0.27, 0.45],
    draw(c, o) {
      const fur = pick(['#9297a8', '#80869a', '#a2a2ac'], o.seed);
      const wave = Math.sin(o.phase * 0.45 + o.seed) * 0.35;
      cord(c, o, 0.11, '#e3a4a8', curve(c, -0.85, 0, -1.7, -0.7 + wave, -1.5, 0.9 + wave, -2.3, 0.45 + wave));
      for (const side of [-1, 1]) {
        const step = Math.sin(o.phase + (side > 0 ? Math.PI : 0)) * 0.14;
        wash(c, o, -0.55 - step, side * 0.62, 0.25, 0.12, '#eab0b0', side * 0.25);
      }
      // A round pear of a body, much rounder than a garden mouse.
      c.beginPath();
      c.moveTo(0.75, 0);
      c.bezierCurveTo(0.7, 0.45, 0.25, 0.5, -0.15, 0.68);
      c.bezierCurveTo(-0.75, 0.92, -1.1, 0.45, -1.06, 0);
      c.bezierCurveTo(-1.1, -0.45, -0.75, -0.92, -0.15, -0.68);
      c.bezierCurveTo(0.25, -0.5, 0.7, -0.45, 0.75, 0);
      inked(c, o, fur);
      shade(c, o, -0.22, 0, 0.82, 0.72);
      shine(c, o, -0.22, 0, 0.82, 0.72);
      // Huge ears.
      for (const side of [-1, 1]) {
        wash(c, o, 0.34, side * 0.6, 0.42, 0.42, fur);
        dot(c, 0.38, side * 0.6, 0.29, 0.29, '#efb2b6');
      }
      c.beginPath();
      c.moveTo(0.34, -0.34);
      c.quadraticCurveTo(0.9, -0.4, 1.42, 0);
      c.quadraticCurveTo(0.9, 0.4, 0.34, 0.34);
      c.quadraticCurveTo(0.12, 0, 0.34, -0.34);
      inked(c, o, fur);
      for (const side of [-1, 1]) {
        eye(c, 0.86, side * 0.19, o.mood === 'flee' ? 0.15 : 0.11, undefined, o.mood === 'flee' ? '#fff' : '#20140e');
        for (const k of [0, 1, 2]) line(c, o.line * 0.45, INK, 1.18, side * 0.08, 1.3 - k * 0.12, side * 0.4, 1.24 - k * 0.3, side * (0.6 + k * 0.02));
      }
      dot(c, 1.4, 0, 0.11, 0.1, '#d8626e');
    },
  },
  kitchenRat: {
    shape: [0, 1.15, 0.7],
    colour: '#54423a',
    icon: [0.24, 0.55],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const fur = pick(['#5c463a', '#4c3c36', '#66503c'], o.seed);
      const wave = Math.sin(o.phase * 0.4 + o.seed) * (hunt ? 0.55 : 0.35);
      const tail = curve(c, -0.95, 0, -1.7, wave, -1.9, -wave - 0.1, -2.6, wave * 0.6 - 0.25);
      cord(c, o, 0.2, '#c08c80', tail);
      tail();
      c.setLineDash([0.02, 0.13]);
      c.lineCap = 'butt';
      c.lineWidth = 0.19;
      c.strokeStyle = 'rgba(80,40,35,0.55)';
      c.stroke();
      c.setLineDash([]);
      for (const side of [-1, 1]) {
        const step = Math.sin(o.phase + (side > 0 ? Math.PI : 0)) * 0.16;
        for (const [x, y] of [[0.48 + step, 0.6], [-0.55 - step, 0.72]]) {
          wash(c, o, x, side * y, 0.23, 0.12, '#cf968a', side * 0.3);
          for (const k of [-0.09, 0, 0.09]) line(c, o.line * 0.7, INK, x + 0.14, side * y + k, x + 0.34, side * y + k * 1.7);
        }
      }
      // Hunched and shaggy: the outline bristles along the back.
      c.beginPath();
      c.moveTo(0.7, 0.34);
      for (let i = 0; i <= 8; i++) {
        const a = 0.55 + (i / 8) * (TAU - 1.1);
        const r = i % 2 ? 1 : 1.09;
        c.lineTo(-0.22 + Math.cos(a) * 0.92 * r, Math.sin(a) * 0.68 * r);
      }
      c.lineTo(0.7, -0.34);
      c.closePath();
      inked(c, o, fur);
      shade(c, o, -0.22, 0, 0.9, 0.68);
      line(c, 0.13, 'rgba(30,18,12,0.4)', -1, 0, -0.2, 0, 0.45, 0);
      shine(c, o, -0.22, 0, 0.9, 0.68);
      c.beginPath();
      c.moveTo(0.46, -0.4);
      c.quadraticCurveTo(0.95, -0.42, 1.52, -0.08);
      c.quadraticCurveTo(1.62, 0, 1.52, 0.08);
      c.quadraticCurveTo(0.95, 0.42, 0.46, 0.4);
      c.quadraticCurveTo(0.2, 0, 0.46, -0.4);
      inked(c, o, fur);
      for (const side of [-1, 1]) {
        wash(c, o, 0.46, side * 0.43, 0.2, 0.22, fur);
        dot(c, 0.49, side * 0.43, 0.11, 0.13, '#d09088');
        eye(c, 0.98, side * 0.19, 0.11, prowl(o), hunt ? '#ff5030' : '#e8b060');
        if (hunt) line(c, o.line * 1.2, INK, 0.8, side * 0.32, 1.14, side * 0.12);
        for (const k of [0, 1]) line(c, o.line * 0.5, '#f4ead8', 1.3, side * 0.12, 1.3 - k * 0.2, side * 0.5, 1.1 - k * 0.32, side * 0.68);
      }
      if (hunt || Math.sin(o.t * 1.4 + o.seed) > 0.85) {
        for (const side of [-1, 1]) {
          slab(c, 1.54, side * 0.05 - 0.045, 1.76, side * 0.05 + 0.045, 0.03);
          inked(c, o, '#f2c24a', 0.6);
        }
      }
      dot(c, 1.54, 0, 0.09, 0.11, '#b85a5e');
    },
  },
  kitchenLoaf: {
    shape: [0, 1.15, 0.8],
    colour: '#b9732c',
    icon: [0.38, 0],
    draw(c, o) {
      const crust = pick(['#c07a2e', '#ac6426', '#cc8a38'], o.seed);
      c.beginPath();
      c.moveTo(-0.9, -0.74);
      c.bezierCurveTo(-0.2, -0.92, 0.5, -0.86, 0.9, -0.7);
      c.bezierCurveTo(1.34, -0.44, 1.34, 0.44, 0.9, 0.7);
      c.bezierCurveTo(0.5, 0.86, -0.2, 0.92, -0.9, 0.74);
      c.bezierCurveTo(-1.22, 0.55, -1.22, -0.55, -0.9, -0.74);
      inked(c, o, crust);
      shade(c, o, 0, 0, 1.12, 0.82);
      dot(c, o.lx * 0.2, o.ly * 0.22, 0.86, 0.46, 'rgba(255,190,90,0.34)');
      // Slashes that opened in the oven.
      for (const x of [-0.52, 0.06, 0.64]) {
        c.beginPath();
        c.moveTo(x - 0.24, 0.5);
        c.quadraticCurveTo(x - 0.16, -0.14, x + 0.24, -0.5);
        c.quadraticCurveTo(x + 0.1, 0.12, x - 0.24, 0.5);
        inked(c, o, '#f2d8a0', 0.7, '#7a4416');
      }
      for (let i = 0; i < 14; i++) dot(c, (hash(o.seed, i) - 0.5) * 1.9, (hash(o.seed, i + 20) - 0.5) * 1.3, 0.025, 0.018, 'rgba(255,246,220,0.8)', i);
      shine(c, o, 0, 0, 1.15, 0.85);
    },
  },
  kitchenKettle: {
    shape: [0.1, 1.2, 0.95],
    colour: '#c8453a',
    icon: [0.33, -0.12],
    draw(c, o) {
      const enamel = pick(['#cc4638', '#3f7f96', '#e4b442'], o.seed);
      // Spout.
      c.beginPath();
      c.moveTo(0.6, -0.34);
      c.quadraticCurveTo(1.1, -0.2, 1.52, -0.14);
      c.lineTo(1.52, 0.14);
      c.quadraticCurveTo(1.1, 0.2, 0.6, 0.34);
      c.closePath();
      inked(c, o, enamel);
      dot(c, 1.51, 0, 0.07, 0.13, '#3a2a24');
      wash(c, o, -0.1, 0, 0.95, 0.95, enamel);
      shade(c, o, -0.1, 0, 0.95, 0.95);
      oval(c, -0.1, 0, 0.6, 0.6);
      nib(c, o.line * 0.8);
      shine(c, o, -0.1, 0, 1, 1, '#fff6ee');
      // The lid's knob, and the handle arching over to one side of it.
      wash(c, o, -0.1, -0.08, 0.17, 0.17, '#2e2a2c');
      dot(c, -0.1 + o.lx * 0.07, -0.08 + o.ly * 0.07, 0.04, 0.04, '#fff');
      const handle = curve(c, 0.54, 0.34, 0.34, 0.82, -0.56, 0.82, -0.78, 0.34);
      cord(c, o, 0.12, '#c9c6bc', handle);
      cord(c, o, 0.2, '#2e2a2c', curve(c, 0.24, 0.62, 0.02, 0.72, -0.28, 0.72, -0.48, 0.62));
      for (const x of [0.54, -0.78]) wash(c, o, x, 0.34, 0.11, 0.11, '#c9c6bc');
      // Wisps from the spout.
      for (let i = 0; i < 3; i++) {
        const u = (o.t * 0.5 + i / 3 + hash(o.seed, i)) % 1;
        const r = 0.08 + u * 0.16;
        dot(c, 1.6 + u * 0.45, Math.sin(u * 7 + i) * 0.14, r, r, `rgba(255,255,255,${0.6 * (1 - u)})`);
      }
    },
  },
  kitchenHoover: {
    shape: [0, 1.02, 1.02],
    colour: '#41454f',
    icon: [0.36, 0],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const turn = o.phase * 0.8 + o.t * (hunt ? 9 : 2);
      // Side brushes, sweeping things in.
      for (const side of [-1, 1]) {
        const x = 0.74, y = side * 0.74;
        c.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = side * -turn + (i / 3) * TAU;
          for (const k of [-0.14, 0, 0.14]) {
            c.moveTo(x, y);
            c.quadraticCurveTo(x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, x + Math.cos(a + k + side * -0.4) * 0.58, y + Math.sin(a + k + side * -0.4) * 0.58);
          }
        }
        c.lineCap = 'round';
        c.lineWidth = 0.035 + o.line * 0.5;
        c.strokeStyle = '#2a2320';
        c.stroke();
      }
      wash(c, o, 0, 0, 1.02, 1.02, pick(['#4a4e5a', '#3c404a', '#565660'], o.seed));
      // The bumper round its front.
      c.beginPath();
      c.arc(0, 0, 0.9, -1.45, 1.45);
      c.lineCap = 'round';
      c.lineWidth = 0.14;
      c.strokeStyle = '#a8aeba';
      c.stroke();
      shade(c, o, 0, 0, 1.02, 1.02);
      wash(c, o, 0, 0, 0.74, 0.74, '#6a707e');
      shine(c, o, 0, 0, 0.8, 0.8);
      wash(c, o, -0.3, 0, 0.27, 0.27, '#363a44');
      line(c, o.line, '#9aa0ac', -0.3, 0, -0.3 + Math.cos(turn * 0.6) * 0.22, Math.sin(turn * 0.6) * 0.22);
      // Two lamps that might as well be eyes.
      const lamp = hunt ? '#ff3a22' : '#7ce4f0';
      for (const side of [-1, 1]) {
        c.save();
        c.translate(0.5, side * 0.25);
        c.rotate(hunt ? side * 0.45 : 0);
        dot(c, 0, 0, 0.17, 0.2, '#1c1a20');
        dot(c, hunt ? 0.02 : 0, 0, 0.11, hunt ? 0.11 : 0.14, lamp);
        dot(c, -0.03, -0.04, 0.035, 0.035, '#fff');
        c.restore();
      }
      line(c, 0.08, hunt ? '#ff3a22' : '#62d884', -0.62, -0.12, -0.66, 0, -0.62, 0.12);
    },
  },
  kitchenTerrier: {
    shape: [0, 1.06, 1.06],
    colour: '#b98a54',
    icon: [0.37, 0],
    draw(c, o) {
      const breath = 1 + Math.sin(o.t * 1.5 + o.seed) * 0.03;
      const coat = pick(['#f2e8d6', '#efe2c8', '#f6f0e4'], o.seed);
      const tan = pick(['#b06c2c', '#8c5426', '#c07c34'], o.seed);
      // A wicker basket with a cushion in it.
      wash(c, o, 0, 0, 1.12, 1.12, '#b4803e');
      shade(c, o, 0, 0, 1.12, 1.12);
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * TAU;
        const cos = Math.cos(a), sin = Math.sin(a), lean = 0.14;
        line(c, o.line * 0.9, '#6e4418', cos * 0.92, sin * 0.92, Math.cos(a + lean) * 1.09, Math.sin(a + lean) * 1.09);
        dot(c, Math.cos(a + 0.13) * 1, Math.sin(a + 0.13) * 1, 0.07, 0.045, '#dcae66', a + 1.57);
      }
      wash(c, o, 0, 0, 0.9, 0.9, '#a8403c');
      c.beginPath();
      for (const k of [-0.45, 0, 0.45]) {
        c.moveTo(k, -0.75);
        c.lineTo(k, 0.75);
        c.moveTo(-0.75, k);
        c.lineTo(0.75, k);
      }
      c.lineWidth = 0.05;
      c.strokeStyle = 'rgba(255,224,190,0.28)';
      c.stroke();
      // Curled up: back and haunch, then tail, then the head laid on a paw.
      c.save();
      c.scale(breath, breath);
      lumpy(c, -0.1, -0.06, 0.74, 0.7, 0.07, o.seed, 17);
      inked(c, o, coat);
      shade(c, o, -0.1, -0.06, 0.74, 0.7);
      lumpy(c, -0.38, -0.2, 0.34, 0.36, 0.14, o.seed + 1, 11);
      c.fillStyle = tan;
      c.fill();
      lumpy(c, -0.42, 0.28, 0.32, 0.27, 0.08, o.seed + 2, 11);
      inked(c, o, coat);
      c.restore();
      cord(c, o, 0.17, tan, curve(c, -0.66, 0.32, -0.56, 0.76, -0.12, 0.82, 0.14, 0.62));
      for (const y of [-0.36, 0.56]) {
        wash(c, o, 0.5, y, 0.24, 0.13, coat, y < 0 ? -0.2 : 0.2);
        for (const k of [-0.05, 0.05]) line(c, o.line * 0.6, INK, 0.62, y + k, 0.73, y + k);
      }
      // Head, resting and turned a little.
      c.save();
      c.translate(0.26, 0.14);
      c.rotate(0.3);
      c.scale(1.28, 1.28);
      wash(c, o, 0, 0, 0.35, 0.37, coat);
      for (const side of [-1, 1]) dot(c, -0.04, side * 0.2, 0.2, 0.16, tan);
      slab(c, 0.16, -0.21, 0.6, 0.21, 0.17);
      inked(c, o, coat);
      dot(c, 0.56, 0, 0.11, 0.12, '#241712');
      dot(c, 0.54, -0.04, 0.035, 0.025, '#fff');
      for (const side of [-1, 1]) {
        line(c, o.line * 1.1, INK, 0.14, side * 0.2, 0.26, side * 0.13, 0.22, side * 0.07);
        // Folded ears, one of which twitches as it dreams.
        const flick = side > 0 && Math.sin(o.t * 0.9 + o.seed) > 0.9 ? Math.sin(o.t * 22) * 0.07 : 0;
        c.beginPath();
        c.moveTo(-0.24, side * 0.22);
        c.quadraticCurveTo(-0.2, side * (0.66 + flick), 0.2 + flick, side * 0.46);
        c.quadraticCurveTo(0.04, side * 0.3, 0.06, side * 0.24);
        c.closePath();
        inked(c, o, tan);
      }
      shine(c, o, 0, 0, 0.35, 0.37);
      c.restore();
      // Zs drift up from the sleeper.
      for (let i = 0; i < 3; i++) {
        const u = (o.t * 0.28 + i / 3) % 1;
        const x = 0.55 + u * 0.55, y = -0.35 - u * 0.65, s = 0.06 + u * 0.1;
        c.beginPath();
        c.moveTo(x - s, y - s);
        c.lineTo(x + s, y - s);
        c.lineTo(x - s, y + s);
        c.lineTo(x + s, y + s);
        c.lineJoin = c.lineCap = 'round';
        c.globalAlpha *= 1 - u * u;
        c.lineWidth = 0.05 + o.line * 1.4;
        c.strokeStyle = INK;
        c.stroke();
        c.lineWidth = 0.05;
        c.strokeStyle = '#fff';
        c.stroke();
        c.globalAlpha /= 1 - u * u;
      }
    },
  },
  kitchenSalt: {
    shape: [0, 1, 1],
    colour: '#e9eef2',
    icon: [0.39, 0],
    draw(c, o) {
      // A heap of spilt salt with the cellar lying in it.
      lumpy(c, 0, 0, 1.02, 0.98, 0.3, o.seed, 13);
      inked(c, o, '#dfe6ec', 0.8);
      lumpy(c, -0.04, -0.02, 0.7, 0.66, 0.24, o.seed + 3, 11);
      c.fillStyle = '#f6f8fa';
      c.fill();
      const grain = (x, y, s, a) => {
        const cos = Math.cos(a) * s, sin = Math.sin(a) * s;
        c.beginPath();
        c.moveTo(x + cos, y + sin);
        c.lineTo(x - sin, y + cos);
        c.lineTo(x - cos, y - sin);
        c.lineTo(x + sin, y - cos);
        c.closePath();
        inked(c, o, '#ffffff', 0.55);
      };
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4 + o.seed, d = 0.3 + hash(o.seed, i) * 0.85;
        grain(Math.cos(a) * d, Math.sin(a) * d, 0.09 + hash(o.seed, i + 20) * 0.08, i);
      }
      c.save();
      c.rotate(hash(o.seed, 7) * TAU);
      slab(c, -0.55, -0.3, 0.34, 0.3, 0.14);
      inked(c, o, '#9fc4d4');
      line(c, 0.09, 'rgba(255,255,255,0.85)', -0.4, -0.15, 0.2, -0.15);
      line(c, o.line * 0.6, 'rgba(40,70,90,0.6)', -0.45, 0.1, 0.28, 0.1);
      slab(c, 0.3, -0.33, 0.66, 0.33, 0.14);
      inked(c, o, '#8d929c');
      for (const [x, y] of [[0.46, -0.13], [0.46, 0.13], [0.55, 0]]) dot(c, x, y, 0.045, 0.045, '#33302f');
      for (let i = 0; i < 5; i++) grain(0.72 + hash(o.seed, i + 40) * 0.34, (hash(o.seed, i + 50) - 0.5) * 0.6, 0.075, i);
      c.restore();
    },
  },
};

// ---------------------------------------------------------------- ground
// A tiled floor by moonlight. Everything is flat, cool and faint.

// Flour dust and grit.
function dust(c, box, size) {
  for (const [n, colour] of [[0, 'rgba(62,82,104,0.3)'], [1, 'rgba(240,246,244,0.62)'], [2, 'rgba(150,116,80,0.26)']]) {
    c.beginPath();
    eachCell(box, size, 0, (ix, iy, x, y) => {
      for (let i = 0; i < 3; i++) {
        const k = n * 3 + i;
        const r = size * (0.012 + 0.02 * cellRandom(ix, iy, 0, k + 20));
        blot(c, x + cellRandom(ix, iy, 0, k) * size, y + cellRandom(ix, iy, 0, k + 10) * size, r, r * 0.7, k);
      }
    });
    c.fillStyle = colour;
    c.fill();
  }
}

// Glaze flecks, hairline cracks and the odd dried splash.
function marks(c, box, size) {
  eachCell(box, size, 0.3, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 1, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.2) {
      // A splash of tea with its droplets.
      const r = size * (0.1 + rand(3) * 0.08);
      c.beginPath();
      blot(c, px, py, r, r * 0.82, rand(4) * 3);
      for (let i = 0; i < 5; i++) {
        const a = rand(i + 5) * TAU, d = r * (1.2 + rand(i + 12) * 0.8);
        blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d, r * 0.14, r * 0.12);
      }
      c.fillStyle = 'rgba(146,104,70,0.22)';
      c.fill();
    } else if (rand(0) < 0.5) {
      let a = rand(3) * TAU, qx = px, qy = py;
      c.beginPath();
      c.moveTo(qx, qy);
      for (let i = 0; i < 4; i++) {
        a += (rand(i + 6) - 0.5) * 1.3;
        qx += Math.cos(a) * size * 0.09;
        qy += Math.sin(a) * size * 0.09;
        c.lineTo(qx, qy);
      }
      c.strokeStyle = 'rgba(70,88,112,0.3)';
      c.lineWidth = size * 0.008;
      c.stroke();
    }
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const r = size * (0.008 + rand(i + 20) * 0.016);
      blot(c, x + rand(i + 30) * size, y + rand(i + 40) * size, r, r * 0.6, i);
    }
    c.fillStyle = 'rgba(232,240,240,0.5)';
    c.fill();
  });
}

// The tiles themselves, with grout between.
function tiles(c, box, size) {
  const gap = size * 0.026;
  eachCell(box, size, 0, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 2, n);
    const dark = (ix + iy) & 1;
    c.fillStyle = dark ? 'rgba(84,112,136,0.17)' : 'rgba(236,240,230,0.14)';
    c.fillRect(x + gap, y + gap, size - gap * 2, size - gap * 2);
    // Grout along the top and left, with a lit edge beside it.
    c.fillStyle = 'rgba(66,80,100,0.34)';
    c.fillRect(x, y, size, gap);
    c.fillRect(x, y + gap, gap, size - gap);
    c.fillStyle = 'rgba(244,250,248,0.4)';
    c.fillRect(x + gap, y + gap, size - gap, gap * 0.5);
    c.fillRect(x + gap, y + gap * 1.5, gap * 0.5, size - gap * 1.5);
    // The sheen of the glaze.
    if (rand(0) < 0.5) {
      const px = x + size * (0.25 + rand(1) * 0.3), py = y + size * (0.2 + rand(2) * 0.3);
      c.beginPath();
      c.moveTo(px, py + size * 0.24);
      c.lineTo(px + size * 0.24, py);
      c.lineTo(px + size * 0.34, py);
      c.lineTo(px, py + size * 0.34);
      c.closePath();
      c.fillStyle = 'rgba(246,252,252,0.2)';
      c.fill();
    }
    if (rand(3) < 0.14) {
      // A chipped corner.
      c.beginPath();
      c.moveTo(x + gap, y + gap);
      c.lineTo(x + size * (0.08 + rand(4) * 0.1), y + gap);
      c.lineTo(x + gap, y + size * (0.08 + rand(5) * 0.1));
      c.closePath();
      c.fillStyle = 'rgba(160,124,100,0.35)';
      c.fill();
    }
  });
}

// Rugs, mats and puddles, a few tiles across.
function rugs(c, box, size) {
  eachCell(box, size, 0.4, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 3, n);
    const px = x + size * (0.3 + rand(1) * 0.4), py = y + size * (0.3 + rand(2) * 0.4);
    if (rand(0) < 0.16) {
      // A striped mat with a fringe.
      const w = size * (0.56 + rand(3) * 0.2), h = w * 0.6;
      c.save();
      c.translate(px, py);
      c.rotate((rand(4) - 0.5) * 0.7 + (rand(5) > 0.5 ? Math.PI / 2 : 0));
      c.fillStyle = rand(6) > 0.5 ? 'rgba(164,82,92,0.25)' : 'rgba(82,118,104,0.25)';
      c.fillRect(-w / 2, -h / 2, w, h);
      c.fillStyle = 'rgba(232,220,190,0.34)';
      for (const k of [-0.36, -0.24, 0.2, 0.32]) c.fillRect(w * k, -h / 2, w * 0.04, h);
      c.beginPath();
      for (let i = 0; i <= 16; i++) {
        const fy = -h / 2 + (i / 16) * h;
        for (const side of [-1, 1]) {
          c.moveTo((side * w) / 2, fy);
          c.lineTo(side * (w / 2 + size * 0.035), fy);
        }
      }
      c.strokeStyle = 'rgba(236,228,206,0.55)';
      c.lineWidth = size * 0.008;
      c.stroke();
      c.restore();
    } else if (rand(0) < 0.4) {
      // A puddle left by the sink.
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = rand(i + 7) * TAU, d = rand(i + 14) * size * 0.14;
        const r = size * (0.06 + rand(i + 21) * 0.09);
        blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d, r, r * 0.8);
      }
      c.fillStyle = 'rgba(80,124,156,0.16)';
      c.fill();
      fillBlot(c, px - size * 0.05, py - size * 0.06, size * 0.06, size * 0.018, -0.6, 'rgba(244,252,255,0.5)');
    }
  });
}

// Moonlight through the window, and the long shadows of the furniture.
function moonlight(c, box, size) {
  eachCell(box, size, 0.5, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 4, n);
    const px = x + size * (0.25 + rand(1) * 0.5), py = y + size * (0.25 + rand(2) * 0.5);
    c.save();
    c.translate(px, py);
    if (rand(0) < 0.45) {
      // Four panes of light, skewed across the floor.
      c.rotate(-0.45 + (rand(3) - 0.5) * 0.4);
      const w = size * 0.17, h = size * 0.23, bar = size * 0.025, skew = size * 0.07;
      c.beginPath();
      for (const i of [-1, 0]) {
        for (const j of [-1, 0]) {
          const x0 = i * (w + bar) + j * skew, y0 = j * (h + bar);
          c.moveTo(x0, y0);
          c.lineTo(x0 + w, y0);
          c.lineTo(x0 + w + skew, y0 + h);
          c.lineTo(x0 + skew, y0 + h);
          c.closePath();
        }
      }
      c.fillStyle = 'rgba(250,250,222,0.3)';
      c.fill();
    } else if (rand(0) < 0.75) {
      // A table and its chair, as shadow only.
      c.rotate(rand(3) * TAU);
      c.fillStyle = 'rgba(40,56,92,0.11)';
      c.fillRect(-size * 0.24, -size * 0.17, size * 0.48, size * 0.34);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) fillBlot(c, sx * size * 0.26, sy * size * 0.19, size * 0.035, size * 0.035, 0, 'rgba(40,56,92,0.16)');
      c.fillRect(-size * 0.1, size * 0.2, size * 0.2, size * 0.16);
    } else {
      // The fridge door ajar: a warm wedge.
      c.rotate(rand(3) * TAU);
      for (const [spread, reach, alpha] of [[0.2, 0.5, 0.14], [0.12, 0.34, 0.14]]) {
        c.beginPath();
        c.moveTo(-size * 0.2, -size * 0.04);
        c.lineTo(size * reach - size * 0.2, -size * spread);
        c.lineTo(size * reach - size * 0.2, size * spread);
        c.lineTo(-size * 0.2, size * 0.04);
        c.closePath();
        c.fillStyle = `rgba(255,222,140,${alpha})`;
        c.fill();
      }
    }
    c.restore();
  });
}

// Motes turning in the moonlight, in screen pixels.
function ambience(c, { width, height, time, still }) {
  const t = still ? 0 : time;
  c.fillStyle = 'rgba(245,250,255,0.5)';
  c.beginPath();
  for (let i = 0; i < 12; i++) {
    const x = (((hash(i, 1) * width + t * (2 + hash(i, 2) * 4) + Math.sin(t * 0.5 + i) * 18) % width) + width) % width;
    const y = (((hash(i, 3) * height + t * (2 + hash(i, 4) * 4) + Math.cos(t * 0.4 + i * 2) * 10) % height) + height) % height;
    const r = 0.8 + hash(i, 5) * 1.1;
    blot(c, x, y, r, r);
  }
  c.fill();
}

export default {
  art,
  ground: {
    base: '#9fb2b9',
    shadow: 'rgba(24,36,66,0.3)',
    dust: '#dbe5e6',
    mottle: ['rgba(214,228,226,0.09)', 'rgba(64,90,122,0.065)'],
    layers: [[4096, moonlight], [1024, rugs], [256, tiles], [64, marks], [16, dust]],
  },
  accent: '#3d607c',
  ambience,
};
