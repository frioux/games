// The Coast's drawings (see index.js for the format): everything seen from the cliff's gulls,
// straight down.
import {
  INK, TAU, blot, cellRandom, dot, eachCell, eye, fillBlot, hash, inked, line, lumpy, nib, oval, pick,
  prowl, shade, shine, wash,
} from '../paint.js';

const FOAM = 'rgba(248,252,246,0.85)';

// ---------------------------------------------------------------- shared shapes

// A boat's hull: pointed bow at `bow`, squarish stern at `stern`, `half` wide.
function hull(c, stern, bow, half) {
  const len = bow - stern;
  c.beginPath();
  c.moveTo(bow, 0);
  c.bezierCurveTo(bow - len * 0.18, half * 0.75, bow - len * 0.35, half, bow - len * 0.55, half);
  c.lineTo(stern + len * 0.08, half * 0.86);
  c.quadraticCurveTo(stern, half * 0.8, stern, half * 0.5);
  c.lineTo(stern, -half * 0.5);
  c.quadraticCurveTo(stern, -half * 0.8, stern + len * 0.08, -half * 0.86);
  c.lineTo(bow - len * 0.55, -half);
  c.bezierCurveTo(bow - len * 0.35, -half, bow - len * 0.18, -half * 0.75, bow, 0);
}

function box(c, o, x, y, w, h, fill, weight = 0.8) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + w, y);
  c.lineTo(x + w, y + h);
  c.lineTo(x, y + h);
  c.closePath();
  inked(c, o, fill, weight);
}

function poly(c, points) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
}

// Broken water around something: short pale arcs that come and go.
function surf(c, o, rx, ry, n = 9) {
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash(o.seed, i) * 0.5;
    const swell = 1 + Math.sin(o.t * 1.6 + i * 2.1) * 0.04;
    c.beginPath();
    c.ellipse(0, 0, rx * swell, ry * swell, 0, a, a + 0.42);
    c.lineWidth = 0.05 + hash(o.seed, i + 20) * 0.06;
    c.strokeStyle = FOAM;
    c.stroke();
  }
}

// ---------------------------------------------------------------- creatures and craft

const art = {
  coastJelly: {
    shape: [0, 1, 1],
    colour: '#e6d3ee',
    icon: [0.4, 0],
    draw(c, o) {
      const tint = pick(['rgba(236,220,244,0.92)', 'rgba(222,232,250,0.92)', 'rgba(248,218,232,0.92)'], o.seed);
      const pulse = 1 + Math.sin(o.t * 2.4 + o.seed) * 0.05;
      c.beginPath();
      const n = 16;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU, m = a - TAU / n / 2;
        if (i) c.quadraticCurveTo(Math.cos(m) * 1.17 * pulse, Math.sin(m) * 1.17 * pulse, Math.cos(a) * 0.95 * pulse, Math.sin(a) * 0.95 * pulse);
        else c.moveTo(0.95 * pulse, 0);
      }
      inked(c, o, tint, 0.8, '#6a4f7c');
      shade(c, o, 0, 0, 0.95, 0.95);
      // Four horseshoe rings, the mark of a moon jelly.
      const turn = hash(o.seed, 1) * TAU;
      for (let i = 0; i < 4; i++) {
        const a = turn + (i / 4) * TAU;
        c.beginPath();
        c.arc(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.23, a + 2.5 + 1.4, a + 2.5 + TAU);
        c.lineWidth = 0.11;
        c.strokeStyle = '#b05a9a';
        c.stroke();
      }
      dot(c, 0, 0, 0.1, 0.1, '#8c5c96');
      shine(c, o, 0, 0, 1, 1, '#fff');
    },
  },

  coastGull: {
    shape: [0, 0.8, 1.05],
    colour: '#f2f0e8',
    icon: [0.3, 0],
    lift: 3,
    draw(c, o) {
      const flee = o.mood === 'flee';
      const flap = Math.sin(o.t * (flee ? 14 : 2.6) + o.seed) * (flee ? 0.32 : 0.06);
      const grey = pick(['#a9b7c2', '#97a8b8', '#b5c0c6'], o.seed);
      // Tail fan.
      poly(c, [-0.4, -0.2, -1.2, -0.36, -1.28, 0, -1.2, 0.36, -0.4, 0.2]);
      inked(c, o, '#fbf8ee');
      for (const side of [-1, 1]) {
        const tip = -0.5 - flap;
        c.beginPath();
        c.moveTo(0.34, side * 0.2);
        c.quadraticCurveTo(0.66 + flap * 0.3, side * 0.95, tip + 0.16, side * 1.68);
        c.lineTo(tip - 0.22, side * 1.62);
        c.quadraticCurveTo(-0.1, side * 0.95, -0.4, side * 0.2);
        c.closePath();
        inked(c, o, grey);
        poly(c, [tip + 0.3, side * 1.34, tip + 0.16, side * 1.68, tip - 0.22, side * 1.62, tip + 0.0, side * 1.28]);
        c.fillStyle = '#2b2624';
        c.fill();
        dot(c, tip - 0.02, side * 1.52, 0.07, 0.07, '#fff');
      }
      wash(c, o, -0.04, 0, 0.74, 0.37, '#fbf9f0');
      shade(c, o, -0.04, 0, 0.74, 0.37);
      wash(c, o, 0.66, 0, 0.32, 0.29, '#fbf9f0');
      poly(c, [0.9, -0.13, 1.42, -0.04, 1.4, 0.07, 0.9, 0.13]);
      inked(c, o, '#f2b21e', 0.8);
      dot(c, 1.26, 0.05, 0.07, 0.05, '#d8402a');
      for (const side of [-1, 1]) dot(c, 0.78, side * 0.17, 0.07, 0.07, '#231815');
    },
  },

  coastFlamingo: {
    shape: [0.15, 1.15, 1],
    colour: '#f27aa0',
    icon: [0.34, -0.15],
    draw(c, o) {
      const pink = pick(['#f47fa4', '#ee6a92', '#fa93ae'], o.seed);
      const bob = Math.sin(o.t * 1.5 + o.seed) * 0.05;
      // Wings moulded on the flanks.
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(0.3, side * 0.75);
        c.quadraticCurveTo(-0.3, side * 1.4, -1.25, side * 0.85);
        c.quadraticCurveTo(-0.7, side * 0.8, -0.5, side * 0.6);
        c.closePath();
        inked(c, o, '#e85a86');
      }
      // The ring, with the sea showing through the middle.
      c.beginPath();
      c.arc(0, 0, 1, 0, TAU);
      c.moveTo(0.46, 0);
      c.arc(0, 0, 0.46, 0, TAU, true);
      c.fillStyle = pink;
      c.fill('evenodd');
      for (const r of [1, 0.46]) {
        c.beginPath();
        c.arc(0, 0, r, 0, TAU);
        nib(c, o.line);
      }
      shade(c, o, 0, 0, 1, 1);
      for (const a of [2.2, 4.1]) line(c, o.line * 0.7, 'rgba(150,40,80,0.6)', Math.cos(a) * 0.48, Math.sin(a) * 0.48, Math.cos(a) * 0.98, Math.sin(a) * 0.98);
      shine(c, o, 0, 0, 1.15, 1.15, '#ffe4ec');
      // Neck and head, swung out over the water.
      const neck = (w, colour) => {
        c.beginPath();
        c.moveTo(0.72, 0);
        c.bezierCurveTo(1.4, -0.05, 1.0, 0.6 + bob, 1.55, 0.45 + bob);
        c.lineWidth = w;
        c.strokeStyle = colour;
        c.lineCap = 'round';
        c.stroke();
      };
      neck(0.3 + o.line * 1.6, INK);
      neck(0.3, pink);
      wash(c, o, 1.6, 0.44 + bob, 0.3, 0.26, pink);
      poly(c, [1.8, 0.3 + bob, 2.14, 0.46 + bob, 1.82, 0.6 + bob]);
      inked(c, o, '#fff3dc', 0.8);
      poly(c, [2.0, 0.39 + bob, 2.14, 0.46 + bob, 1.99, 0.53 + bob]);
      c.fillStyle = '#231815';
      c.fill();
      dot(c, 1.66, 0.34 + bob, 0.07, 0.07, '#231815');
    },
  },

  coastSeal: {
    shape: [0, 1.2, 0.62],
    colour: '#8d8070',
    icon: [0.33, 0.05],
    draw(c, o) {
      const coat = pick(['#94877a', '#7f766e', '#a8977e'], o.seed);
      const wag = Math.sin(o.phase * 0.5 + o.t + o.seed) * 0.2;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(-0.9, side * 0.08);
        c.quadraticCurveTo(-1.3, side * 0.5 + wag, -1.65, side * 0.42 + wag);
        c.quadraticCurveTo(-1.5, side * 0.1 + wag, -1.6, wag * 0.6);
        c.quadraticCurveTo(-1.2, wag * 0.4, -0.9, 0);
        inked(c, o, '#665b52');
        c.beginPath();
        c.moveTo(0.3, side * 0.42);
        c.quadraticCurveTo(0.2, side * 1.05, -0.42, side * 1.02);
        c.quadraticCurveTo(-0.14, side * 0.6, -0.16, side * 0.42);
        c.closePath();
        inked(c, o, '#665b52');
      }
      c.beginPath();
      c.moveTo(0.8, 0.3);
      c.bezierCurveTo(0.4, 0.72, -0.4, 0.56, -1.1, wag * 0.3 + 0.1);
      c.lineTo(-1.1, wag * 0.3 - 0.1);
      c.bezierCurveTo(-0.4, -0.56, 0.4, -0.72, 0.8, -0.3);
      c.closePath();
      inked(c, o, coat);
      shade(c, o, -0.05, 0, 0.9, 0.55);
      for (let i = 0; i < 9; i++) {
        dot(c, -0.8 + hash(o.seed, i) * 1.3, (hash(o.seed, i + 9) - 0.5) * 0.65, 0.08, 0.06, 'rgba(60,48,40,0.6)', i);
      }
      wash(c, o, 0.82, 0, 0.42, 0.4, coat);
      wash(c, o, 1.14, 0, 0.21, 0.26, '#c6b7a2');
      dot(c, 1.3, 0, 0.09, 0.11, '#231815');
      for (const side of [-1, 1]) {
        for (const k of [0, 1]) line(c, o.line * 0.5, '#fff4e0', 1.18, side * 0.14, 1.34 - k * 0.14, side * (0.5 + k * 0.1));
        dot(c, 0.92, side * 0.22, 0.11, 0.11, '#1d120c');
        dot(c, 0.9, side * 0.2, 0.035, 0.035, '#fff');
      }
      shine(c, o, -0.1, 0, 0.9, 0.55);
    },
  },

  coastDinghy: {
    shape: [0, 1.25, 0.64],
    colour: '#b9713c',
    icon: [0.32, 0],
    draw(c, o) {
      const paint = pick(['#c8503a', '#3f7ba8', '#e8dcc0', '#4f8a62'], o.seed);
      const row = Math.sin(o.t * 1.3 + o.seed) * 0.22;
      for (const side of [-1, 1]) {
        const x = -0.1 + row, y = side * 1.4;
        line(c, 0.09 + o.line * 1.6, INK, 0, side * 0.3, x, y);
        line(c, 0.09, '#d9a860', 0, side * 0.3, x, y);
        wash(c, o, x - 0.02, y + side * 0.12, 0.13, 0.27, '#e8c078', -row * side * 0.4);
      }
      hull(c, -1.2, 1.28, 0.64);
      inked(c, o, paint);
      hull(c, -1.06, 1.06, 0.5);
      inked(c, o, '#c48a50', 0.8);
      for (const y of [-0.24, 0, 0.24]) line(c, o.line * 0.5, 'rgba(90,50,20,0.55)', -1.0, y, 0.78 - Math.abs(y), y);
      shade(c, o, -0.05, 0, 1.15, 0.55);
      for (const x of [-0.74, -0.05, 0.56]) box(c, o, x, -0.45 + (x > 0.4 ? 0.07 : 0), 0.2, 0.9 - (x > 0.4 ? 0.14 : 0), '#e6bd80', 0.7);
      // The rower, in a sou'wester.
      wash(c, o, -0.06, 0, 0.24, 0.34, '#3d5b78');
      wash(c, o, 0.02, 0, 0.25, 0.25, '#f0b828');
      dot(c, 0.02, 0, 0.11, 0.11, '#f8d058');
      shine(c, o, 0, 0, 1.1, 0.6);
    },
  },

  coastShark: {
    shape: [-0.1, 1.35, 0.6],
    colour: '#8796a4',
    icon: [0.29, 0.15],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const skin = pick(['#8b9aa8', '#7f909c', '#97a2aa'], o.seed);
      const wave = Math.sin(o.phase * 0.5 + o.t * 2 + o.seed) * (hunt ? 0.34 : 0.2);
      // Its shadow, running deep below it.
      dot(c, -0.2, 0.3, 1.4, 0.5, 'rgba(8,32,52,0.22)');
      poly(c, [-1.0, wave * 0.5, -1.9, wave - 0.62, -1.56, wave, -1.74, wave + 0.46, -1.0, wave * 0.5]);
      inked(c, o, '#687886');
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(0.36, side * 0.36);
        c.quadraticCurveTo(0.02, side * 0.98, -0.62, side * 1.22);
        c.quadraticCurveTo(-0.3, side * 0.7, -0.24, side * 0.36);
        c.closePath();
        inked(c, o, '#73838f');
      }
      c.beginPath();
      c.moveTo(1.34, 0);
      c.bezierCurveTo(1.15, 0.38, 0.55, 0.52, 0.1, 0.48);
      c.quadraticCurveTo(-0.7, 0.34, -1.2, wave * 0.6 + 0.07);
      c.lineTo(-1.2, wave * 0.6 - 0.07);
      c.quadraticCurveTo(-0.7, -0.34, 0.1, -0.48);
      c.bezierCurveTo(0.55, -0.52, 1.15, -0.38, 1.34, 0);
      inked(c, o, skin);
      shade(c, o, 0.05, 0, 1.15, 0.46);
      for (const side of [-1, 1]) {
        for (const k of [0, 1, 2]) line(c, o.line * 0.7, 'rgba(40,50,62,0.7)', 0.5 - k * 0.14, side * 0.44, 0.44 - k * 0.14, side * 0.24);
      }
      shine(c, o, 0.1, 0, 1.2, 0.46);
      // The dorsal fin, tall and leaning, with the water parting round it.
      for (const side of [-1, 1]) line(c, 0.05, 'rgba(236,246,244,0.6)', 0.46, side * 0.06, 0.02, side * 0.36, -0.7, side * 0.52);
      c.beginPath();
      c.moveTo(0.4, 0);
      c.quadraticCurveTo(-0.06, -0.06, -0.62, 0.34);
      c.quadraticCurveTo(-0.3, 0.02, -0.34, -0.1);
      c.quadraticCurveTo(0.04, -0.16, 0.4, 0);
      inked(c, o, '#45545f');
      if (hunt) {
        const gape = 0.24 + Math.sin(o.t * 10) * 0.06;
        c.beginPath();
        c.moveTo(0.82, -gape);
        c.quadraticCurveTo(1.55, 0, 0.82, gape);
        c.quadraticCurveTo(1.02, 0, 0.82, -gape);
        inked(c, o, '#8c2630');
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const x = 0.92 + i * 0.09, y = side * gape * (0.92 - i * 0.26);
            poly(c, [x - 0.05, y, x + 0.05, y - side * 0.02, x - 0.01, y - side * 0.1]);
            c.fillStyle = '#fff';
            c.fill();
          }
        }
      }
      for (const side of [-1, 1]) eye(c, 0.82, side * 0.34, 0.085, prowl(o), hunt ? '#ffd060' : '#e8ecee');
    },
  },

  coastTrawler: {
    shape: [0, 1.3, 0.62],
    colour: '#a9483a',
    icon: [0.32, 0],
    draw(c, o) {
      const paint = pick(['#b04a38', '#2f6a78', '#3a5f9a', '#c2702c'], o.seed);
      hull(c, -1.28, 1.32, 0.64);
      inked(c, o, paint);
      hull(c, -1.14, 1.08, 0.5);
      inked(c, o, '#c9b48e', 0.8);
      shade(c, o, -0.05, 0, 1.2, 0.55);
      // A heap of net aft, with its floats.
      lumpy(c, -0.74, 0.04, 0.34, 0.38, 0.3, o.seed, 9);
      inked(c, o, '#4f7a62', 0.8);
      for (let i = -2; i <= 2; i++) line(c, o.line * 0.5, '#9cc0a0', -0.96, i * 0.13 - 0.1, -0.52, i * 0.13 + 0.14);
      for (let i = 0; i < 4; i++) dot(c, -0.74 + Math.cos(i * 1.7 + 1) * 0.3, Math.sin(i * 1.7 + 1) * 0.34, 0.08, 0.08, '#f2a030');
      // Fish boxes on the foredeck.
      for (const [x, y] of [[0.5, -0.3], [0.5, 0.04], [0.78, -0.13]]) {
        box(c, o, x, y, 0.22, 0.26, '#6f98b4', 0.6);
        line(c, 0.06, '#e8eef2', x + 0.05, y + 0.08, x + 0.17, y + 0.18);
      }
      box(c, o, -0.36, -0.38, 0.66, 0.76, '#f3eddc');
      box(c, o, -0.24, -0.26, 0.4, 0.52, pick(['#c24a3a', '#3e74a0', '#4a7a50'], o.seed + 1), 0.6);
      dot(c, -0.06, 0, 0.09, 0.09, '#2b2624');
      for (const y of [-0.24, 0, 0.24]) dot(c, 0.25, y, 0.035, 0.09, '#46606e');
      // The derrick, swung out over one side.
      const swing = Math.sin(o.t * 0.8 + o.seed) * 0.06;
      line(c, 0.08 + o.line, INK, 0.38, 0, -0.55, 0.9 + swing);
      line(c, 0.08, '#e8c240', 0.38, 0, -0.55, 0.9 + swing);
      line(c, o.line * 0.6, INK, -0.55, 0.9 + swing, -0.72, 0.32);
      wash(c, o, 0.38, 0, 0.1, 0.1, '#e8c240');
      shine(c, o, 0, 0, 1.2, 0.6);
    },
  },

  coastLifeboat: {
    shape: [0, 1.35, 0.66],
    colour: '#f27420',
    icon: [0.3, 0.1],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      if (hunt) {
        // A searchlight on you, and a bow wave: it has come to deal with this.
        const sweep = (o.look ?? 0) * 0.3 + Math.sin(o.t * 3) * 0.12;
        poly(c, [0.3, 0, 3.0, Math.sin(sweep) * 2.2 - 0.6, 3.0, Math.sin(sweep) * 2.2 + 0.6]);
        c.fillStyle = 'rgba(255,255,236,0.3)';
        c.fill();
        for (const side of [-1, 1]) {
          line(c, 0.17, FOAM, 1.45, side * 0.12, 0.5, side * 0.9, -1.3, side * 1.15);
          line(c, 0.09, FOAM, 0.2, side * 0.85, -0.7, side * 1.3, -1.9, side * 1.45);
        }
        for (let i = 0; i < 6; i++) {
          const k = (i / 6 + o.t * 1.2) % 1;
          dot(c, -1.35 - k * 0.9, (hash(o.seed, i) - 0.5) * (0.4 + k), 0.16 - k * 0.1, 0.13 - k * 0.08, FOAM);
        }
      }
      hull(c, -1.32, 1.4, 0.68);
      inked(c, o, '#26406e');
      hull(c, -1.2, 1.16, 0.52);
      inked(c, o, '#f47a22', 0.8);
      shade(c, o, -0.05, 0, 1.25, 0.6);
      box(c, o, -0.62, -0.38, 0.92, 0.76, '#ff9030');
      box(c, o, -0.5, -0.28, 0.46, 0.56, '#fff4e2', 0.6);
      for (const y of [-0.24, 0, 0.24]) dot(c, 0.17, y, 0.06, 0.09, '#35566e');
      // Lifebuoys.
      for (const [x, y] of [[0.72, 0], [-0.94, -0.24], [-0.94, 0.24]]) {
        c.beginPath();
        c.arc(x, y, 0.14, 0, TAU);
        c.lineWidth = 0.1;
        c.strokeStyle = '#fff8ee';
        c.stroke();
        c.setLineDash([0.11, 0.11]);
        c.strokeStyle = '#d02820';
        c.stroke();
        c.setLineDash([]);
      }
      // A radar arch over the stern, jutting past both sides.
      line(c, 0.11 + o.line * 1.4, INK, -0.66, -0.86, -0.66, 0.86);
      line(c, 0.11, '#f4f0e4', -0.66, -0.86, -0.66, 0.86);
      for (const y of [-0.86, 0.86]) wash(c, o, -0.66, y, 0.13, 0.13, '#f4f0e4', 0, 0.8);
      // The blue lamp.
      const flash = hunt && Math.sin(o.t * 12) > 0;
      if (flash) dot(c, -0.28, 0, 0.36, 0.36, 'rgba(90,180,255,0.45)');
      wash(c, o, -0.28, 0, 0.15, 0.15, flash ? '#8fd4ff' : '#3a78d0');
      shine(c, o, 0, 0, 1.3, 0.66);
    },
  },

  coastYacht: {
    shape: [0, 1.3, 0.75],
    colour: '#f4f0e4',
    icon: [0.3, 0.05],
    draw(c, o) {
      const side = hash(o.seed, 2) < 0.5 ? -1 : 1;
      const stripe = pick(['#d8483a', '#2f6fb0', '#e8a020', '#2a9a70'], o.seed);
      const fill = Math.sin(o.t * 1.4 + o.seed) * 0.06;
      // A trace of wake.
      for (const s of [-1, 1]) line(c, 0.06, 'rgba(245,250,245,0.6)', -1.3, s * 0.25, -1.7, s * 0.34, -2.05, s * 0.55);
      hull(c, -1.26, 1.44, 0.5);
      inked(c, o, '#f7f3e8');
      hull(c, -1.1, 1.14, 0.34);
      inked(c, o, '#d9a866', 0.7);
      shade(c, o, 0, 0, 1.2, 0.46);
      box(c, o, -0.82, -0.2, 0.4, 0.4, '#f7f3e8', 0.7);
      // A great bright mainsail out on its boom, and a white jib ahead of it.
      const sail = (colour) => {
        c.beginPath();
        c.moveTo(0.3, 0);
        c.bezierCurveTo(0.34, side * (0.8 + fill), -0.3, side * (1.35 + fill), -1.12, side * 1.14);
        c.lineTo(0.3, 0);
        inked(c, o, colour);
      };
      sail(stripe);
      line(c, 0.11, '#fffaf0', 0.14, side * 0.5, -0.2, side * 0.72, -0.62, side * 0.86);
      shine(c, o, -0.1, side * 0.55, 0.7, 0.5);
      c.beginPath();
      c.moveTo(1.42, 0);
      c.quadraticCurveTo(1.02, side * (0.72 + fill), 0.34, side * 0.52);
      c.quadraticCurveTo(0.82, side * 0.34, 1.42, 0);
      inked(c, o, '#fffaf0');
      line(c, 0.09, INK, 0.3, 0, -1.12, side * 1.14);
      wash(c, o, 0.3, 0, 0.12, 0.12, '#6a5848');
      shine(c, o, 0, 0, 1.2, 0.5);
    },
  },

  coastOrca: {
    shape: [-0.05, 1.35, 0.6],
    colour: '#242a34',
    icon: [0.28, 0.2],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const black = '#232933';
      const white = '#f8f6ee';
      const wave = Math.sin(o.phase * 0.5 + o.t * 1.8 + o.seed) * (hunt ? 0.26 : 0.16);
      c.beginPath();
      c.moveTo(-1.1, wave * 0.5);
      c.quadraticCurveTo(-1.6, wave - 0.2, -2.0, wave - 0.66);
      c.quadraticCurveTo(-1.88, wave - 0.1, -1.72, wave);
      c.quadraticCurveTo(-1.88, wave + 0.1, -2.0, wave + 0.66);
      c.quadraticCurveTo(-1.6, wave + 0.2, -1.1, wave * 0.5);
      inked(c, o, black);
      for (const side of [-1, 1]) wash(c, o, 0.14, side * 0.72, 0.46, 0.25, black, side * -1.0);
      const body = () => {
        c.beginPath();
        c.moveTo(1.34, 0);
        c.bezierCurveTo(1.3, 0.5, 0.7, 0.66, 0.1, 0.6);
        c.quadraticCurveTo(-0.7, 0.46, -1.3, wave * 0.6 + 0.08);
        c.lineTo(-1.3, wave * 0.6 - 0.08);
        c.quadraticCurveTo(-0.7, -0.46, 0.1, -0.6);
        c.bezierCurveTo(0.7, -0.66, 1.3, -0.5, 1.34, 0);
      };
      body();
      inked(c, o, black);
      dot(c, -0.05 + o.lx * 0.1, o.ly * 0.2, 0.95, 0.2, 'rgba(120,150,180,0.28)');
      for (const side of [-1, 1]) {
        dot(c, 0.72, side * 0.34, 0.27, 0.13, white, side * 0.32); // eye patch
        dot(c, -0.52, side * 0.34, 0.34, 0.085, white, side * -0.2); // flank
      }
      dot(c, -0.56, 0, 0.18, 0.3, '#8b96a2');
      c.beginPath();
      c.moveTo(0.18, 0);
      c.quadraticCurveTo(-0.28, -0.2, -0.86, 0.03);
      c.quadraticCurveTo(-0.3, 0.17, 0.18, 0);
      inked(c, o, '#10141b');
      if (hunt) {
        const gape = 0.28 + Math.sin(o.t * 9) * 0.06;
        c.beginPath();
        c.moveTo(0.92, -gape);
        c.quadraticCurveTo(1.56, 0, 0.92, gape);
        c.quadraticCurveTo(1.1, 0, 0.92, -gape);
        inked(c, o, '#a03038');
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const x = 1.0 + i * 0.09, y = side * gape * (0.86 - i * 0.25);
            poly(c, [x - 0.05, y, x + 0.05, y - side * 0.02, x, y - side * 0.11]);
            c.fillStyle = white;
            c.fill();
          }
        }
      }
      for (const side of [-1, 1]) eye(c, 0.96, side * 0.38, 0.08, prowl(o), white);
      shine(c, o, 0.2, 0, 1.0, 0.55);
    },
  },

  coastWhale: {
    shape: [-0.1, 1.45, 0.66],
    colour: '#58748c',
    icon: [0.26, 0.2],
    draw(c, o) {
      const skin = pick(['#5b7890', '#4e6c86', '#667e92'], o.seed);
      const wave = Math.sin(o.phase * 0.3 + o.t * 0.8 + o.seed) * 0.16;
      c.beginPath();
      c.moveTo(-1.2, wave * 0.5);
      c.quadraticCurveTo(-1.7, wave - 0.1, -2.05, wave - 0.8);
      c.quadraticCurveTo(-2.2, wave - 0.2, -1.9, wave);
      c.quadraticCurveTo(-2.2, wave + 0.2, -2.05, wave + 0.8);
      c.quadraticCurveTo(-1.7, wave + 0.1, -1.2, wave * 0.5);
      inked(c, o, skin);
      // The long pale flippers of a humpback.
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(0.5, side * 0.5);
        c.bezierCurveTo(0.2, side * 1.1, -0.3, side * 1.5, -0.85, side * 1.56);
        c.bezierCurveTo(-0.45, side * 1.2, -0.05, side * 0.9, -0.02, side * 0.52);
        c.closePath();
        inked(c, o, '#dbe4e4');
      }
      c.beginPath();
      c.moveTo(1.42, 0);
      c.bezierCurveTo(1.4, 0.62, 0.7, 0.74, 0.1, 0.68);
      c.quadraticCurveTo(-0.7, 0.5, -1.38, wave * 0.6 + 0.1);
      c.lineTo(-1.38, wave * 0.6 - 0.1);
      c.quadraticCurveTo(-0.7, -0.5, 0.1, -0.68);
      c.bezierCurveTo(0.7, -0.74, 1.4, -0.62, 1.42, 0);
      inked(c, o, skin);
      shade(c, o, 0.1, 0, 1.2, 0.66);
      for (let i = 0; i < 11; i++) dot(c, 0.85 + hash(o.seed, i) * 0.45, (hash(o.seed, i + 11) - 0.5) * 0.66, 0.05, 0.05, '#c8d6da');
      for (const y of [-0.3, 0, 0.3]) line(c, o.line * 0.6, 'rgba(30,50,70,0.55)', -0.9, y * 0.4, -0.35, y, 0.15, y);
      dot(c, -0.72, 0, 0.2, 0.07, '#31465a');
      for (const side of [-1, 1]) {
        dot(c, 0.72, side * 0.56, 0.07, 0.06, '#10181f');
        line(c, o.line, INK, 1.28, side * 0.24, 1.0, side * 0.52, 0.66, side * 0.44);
        line(c, 0.06, '#24384a', 0.56, side * 0.02, 0.42, side * 0.08);
      }
      shine(c, o, 0.1, 0, 1.25, 0.66);
      // It blows now and then.
      const blow = (o.t * 0.18 + hash(o.seed, 3)) % 1;
      if (blow < 0.22) {
        const grow = blow / 0.22;
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU + o.seed;
          const d = 0.08 + grow * 0.34;
          dot(c, 0.46 + Math.cos(a) * d, Math.sin(a) * d, 0.11 - grow * 0.06, 0.11 - grow * 0.06, 'rgba(255,255,255,0.85)');
        }
        dot(c, 0.46, 0, 0.1 + grow * 0.16, 0.1 + grow * 0.16, `rgba(255,255,255,${(0.75 * (1 - grow)).toFixed(2)})`);
      }
    },
  },

  coastLighthouse: {
    shape: [0, 1.05, 1.05],
    colour: '#d8d0c4',
    icon: [0.38, 0],
    lift: 1.6,
    draw(c, o) {
      surf(c, o, 1.24, 1.2, 10);
      lumpy(c, 0, 0, 1.1, 1.05, 0.34, o.seed, 13);
      inked(c, o, '#8a8078');
      shade(c, o, 0, 0, 1.08, 1.02);
      lumpy(c, o.lx * 0.12, o.ly * 0.12, 0.82, 0.8, 0.3, o.seed + 3, 11);
      c.fillStyle = '#a89c8e';
      c.fill();
      for (let i = 0; i < 6; i++) {
        const a = i * 1.1 + o.seed;
        line(c, o.line * 0.7, 'rgba(60,45,35,0.55)', Math.cos(a) * 0.62, Math.sin(a) * 0.62, Math.cos(a + 0.14) * 0.94, Math.sin(a + 0.14) * 0.94);
      }
      // Tower: banded rings, a gallery rail and the lamp.
      const band = pick(['#d2402e', '#c2362c', '#2f5f9a'], o.seed);
      wash(c, o, 0, 0, 0.7, 0.7, '#f8f4ea');
      wash(c, o, 0, 0, 0.57, 0.57, band, 0, 0.7);
      wash(c, o, 0, 0, 0.44, 0.44, '#f8f4ea', 0, 0.7);
      shade(c, o, 0, 0, 0.7, 0.7);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        line(c, o.line * 0.6, INK, Math.cos(a) * 0.3, Math.sin(a) * 0.3, Math.cos(a) * 0.42, Math.sin(a) * 0.42);
      }
      // The beam goes round.
      const a = o.t * 1.2 + o.seed;
      for (const turn of [0, Math.PI]) {
        poly(c, [0, 0, Math.cos(a + turn - 0.16) * 1.9, Math.sin(a + turn - 0.16) * 1.9, Math.cos(a + turn + 0.16) * 1.9, Math.sin(a + turn + 0.16) * 1.9]);
        c.fillStyle = 'rgba(255,255,240,0.34)';
        c.fill();
      }
      wash(c, o, 0, 0, 0.29, 0.29, '#48606a');
      dot(c, 0, 0, 0.16, 0.16, '#fff6c0');
      shine(c, o, 0, 0, 0.7, 0.7);
    },
  },

  coastKraken: {
    shape: [0.05, 1.3, 0.7],
    colour: '#b4452f',
    icon: [0.24, -0.15],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const skin = pick(['#c04a32', '#a83c4c', '#b85a2c'], o.seed);
      const pale = '#eda87c';
      const spread = hunt ? 1.35 : 1;
      c.lineCap = 'round';
      // Two long hunting tentacles with clubs, then eight arms.
      for (const side of [-1, 1]) {
        const sway = Math.sin(o.t * 1.6 + side + o.seed) * 0.18;
        const reach = hunt ? 2.45 : 2.05;
        const y = side * (0.5 + sway) * (hunt ? 1.5 : 1);
        line(c, 0.11 + o.line * 1.8, INK, 0.3, side * 0.2, 1.3, side * (1.3 + sway), reach, y);
        line(c, 0.11, skin, 0.3, side * 0.2, 1.3, side * (1.3 + sway), reach, y);
        wash(c, o, reach, y, 0.28, 0.17, skin, -side * 0.5);
        for (let i = -1; i <= 1; i++) dot(c, reach + i * 0.12, y - i * side * 0.06, 0.04, 0.04, pale);
      }
      for (let i = 0; i < 8; i++) {
        const k = i - 3.5;
        const curl = Math.sin(o.t * (hunt ? 4 : 1.8) + i * 1.7 + o.seed) * 0.22;
        const mx = 0.95 - Math.abs(k) * 0.06, my = k * 0.24 * spread + curl;
        const ex = 1.62 - Math.abs(k) * 0.14, ey = k * 0.36 * spread - curl;
        const arm = () => {
          c.beginPath();
          c.moveTo(0.22, k * 0.09);
          c.quadraticCurveTo(mx, my, ex, ey);
        };
        arm();
        c.lineWidth = 0.17 + o.line * 1.6;
        c.strokeStyle = INK;
        c.stroke();
        arm();
        c.lineWidth = 0.17;
        c.strokeStyle = skin;
        c.stroke();
      }
      // Mantle: a pointed bag with two fins at the far end.
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(-1.6, 0);
        c.quadraticCurveTo(-1.35, side * 1.0, -0.72, side * 0.52);
        c.closePath();
        inked(c, o, skin);
      }
      c.beginPath();
      c.moveTo(-1.72, 0);
      c.bezierCurveTo(-1.1, 0.62, -0.4, 0.66, 0.02, 0.44);
      c.quadraticCurveTo(0.34, 0.54, 0.5, 0);
      c.quadraticCurveTo(0.34, -0.54, 0.02, -0.44);
      c.bezierCurveTo(-0.4, -0.66, -1.1, -0.62, -1.72, 0);
      inked(c, o, skin);
      shade(c, o, -0.55, 0, 0.95, 0.56);
      for (let i = 0; i < 10; i++) dot(c, -1.2 + hash(o.seed, i) * 1.1, (hash(o.seed, i + 10) - 0.5) * 0.6, 0.06, 0.05, 'rgba(100,24,30,0.55)');
      shine(c, o, -0.6, 0, 0.9, 0.55);
      for (const side of [-1, 1]) eye(c, 0.12, side * 0.36, 0.22, prowl(o), hunt ? '#ffd23c' : '#f8ecc8');
    },
  },

  coastShip: {
    shape: [0, 1.6, 0.52],
    colour: '#7a3b34',
    icon: [0.28, 0],
    draw(c, o) {
      const paint = pick(['#2d3e5c', '#8c3428', '#2a5648', '#3c3a40'], o.seed);
      // A long wake astern: it is under way, slowly.
      for (const side of [-1, 1]) line(c, 0.09, 'rgba(245,250,245,0.55)', -1.5, side * 0.3, -2.0, side * 0.42, -2.6, side * (0.66 + Math.sin(o.t + side) * 0.05));
      hull(c, -1.6, 1.68, 0.54);
      inked(c, o, paint);
      hull(c, -1.5, 1.48, 0.45);
      inked(c, o, '#b9b0a0', 0.6);
      // The cargo.
      const boxes = ['#d8503a', '#3a7ab8', '#e8a828', '#4a9868', '#e6e0d0', '#a85890'];
      for (let col = 0; col < 7; col++) {
        for (let row = 0; row < 3; row++) {
          const colour = boxes[Math.floor(hash(o.seed, col * 3 + row) * boxes.length)];
          box(c, o, -0.82 + col * 0.27, -0.39 + row * 0.26, 0.24, 0.24, colour, 0.5);
        }
      }
      // Bridge and funnel aft.
      box(c, o, -1.2, -0.5, 0.25, 1.0, '#f4f0e4');
      line(c, 0.06, '#35566e', -0.98, -0.44, -0.98, 0.44);
      wash(c, o, -1.34, 0, 0.11, 0.16, '#d8503a');
      dot(c, -1.34, 0, 0.05, 0.08, '#231815');
      line(c, o.line, INK, 1.18, 0, 1.45, 0);
      shade(c, o, 0, 0, 1.55, 0.5);
      shine(c, o, 0, 0, 1.55, 0.52);
    },
  },

  coastRig: {
    shape: [0, 1.12, 1.12],
    colour: '#d0a032',
    icon: [0.34, 0],
    lift: 2,
    draw(c, o) {
      // Four great legs in the water.
      for (const x of [-0.82, 0.82]) {
        for (const y of [-0.82, 0.82]) {
          c.beginPath();
          c.arc(x, y, 0.38 + Math.sin(o.t * 2 + x + y * 3) * 0.02, 0, TAU);
          c.lineWidth = 0.09;
          c.strokeStyle = FOAM;
          c.stroke();
          wash(c, o, x, y, 0.29, 0.29, '#c84a30');
        }
      }
      box(c, o, -0.82, -0.82, 1.64, 1.64, '#e0b03c', 1.2);
      box(c, o, -0.68, -0.68, 1.36, 1.36, '#8f969a', 0.6);
      shade(c, o, 0, 0, 0.95, 0.95);
      // Living block with its helipad.
      wash(c, o, -0.34, -0.34, 0.42, 0.42, '#3f7a5c');
      c.beginPath();
      c.arc(-0.34, -0.34, 0.31, 0, TAU);
      c.lineWidth = 0.05;
      c.strokeStyle = '#f8f4e4';
      c.stroke();
      for (const x of [-0.45, -0.23]) line(c, 0.07, '#f8f4e4', x, -0.49, x, -0.19);
      line(c, 0.07, '#f8f4e4', -0.45, -0.34, -0.23, -0.34);
      // Tanks and pipes.
      for (const y of [0.22, 0.52]) wash(c, o, -0.45, y, 0.14, 0.14, '#e8e4d8', 0, 0.7);
      line(c, 0.06, '#c84a30', -0.3, 0.37, 0.1, 0.37);
      box(c, o, 0.34, 0.3, 0.32, 0.3, '#e8e4d8', 0.6);
      // The derrick, a lattice seen from above.
      box(c, o, 0.02, -0.18, 0.56, 0.56, '#d8503a');
      for (const k of [-1, 1]) line(c, 0.05, '#f8e8c8', 0.02, 0.1 - k * 0.28, 0.58, 0.1 + k * 0.28);
      box(c, o, 0.19, -0.01, 0.22, 0.22, '#f8e8c8', 0.6);
      // Crane.
      const slew = Math.sin(o.t * 0.4 + o.seed) * 0.25;
      line(c, 0.09 + o.line, INK, 0.45, -0.5, 1.45, -0.6 + slew);
      line(c, 0.09, '#f0c040', 0.45, -0.5, 1.45, -0.6 + slew);
      wash(c, o, 0.45, -0.5, 0.15, 0.15, '#f0c040');
      // The flare.
      line(c, 0.08 + o.line, INK, -0.6, 0.7, -1.15, 1.2);
      line(c, 0.08, '#8f969a', -0.6, 0.7, -1.15, 1.2);
      const lick = 1 + Math.sin(o.t * 11 + o.seed) * 0.18;
      lumpy(c, -1.28, 1.31, 0.27 * lick, 0.2 * lick, 0.6, o.seed + Math.floor(o.t * 8), 8);
      c.fillStyle = '#f87820';
      c.fill();
      dot(c, -1.24, 1.27, 0.11, 0.09, '#ffe070');
      shine(c, o, 0, 0, 0.95, 0.95);
    },
  },

  coastIsland: {
    shape: [0, 1.12, 1.02],
    colour: '#8aa850',
    icon: [0.36, 0],
    lift: 0.4,
    draw(c, o) {
      lumpy(c, 0, 0, 1.3, 1.2, 0.18, o.seed, 14);
      c.fillStyle = 'rgba(150,224,208,0.55)';
      c.fill();
      surf(c, o, 1.24, 1.15, 13);
      lumpy(c, 0, 0, 1.12, 1.02, 0.2, o.seed + 1, 13);
      inked(c, o, '#ecd49a');
      lumpy(c, -0.08, -0.05, 0.86, 0.76, 0.24, o.seed + 2, 13);
      inked(c, o, '#8cab52', 0.7);
      shade(c, o, -0.08, -0.05, 0.86, 0.76);
      dot(c, -0.08 + o.lx * 0.22, -0.05 + o.ly * 0.22, 0.46, 0.38, 'rgba(206,214,120,0.6)');
      // A path down to the jetty, and the jetty.
      line(c, 0.07, '#d8bc84', 0.1, 0.02, 0.56, 0.3, 0.84, 0.16);
      box(c, o, 0.84, 0.08, 0.62, 0.17, '#b98a58', 0.7);
      for (let i = 1; i < 6; i++) line(c, o.line * 0.5, INK, 0.84 + i * 0.1, 0.09, 0.84 + i * 0.1, 0.24);
      hull(c, 1.14, 1.5, 0.08);
      c.save();
      c.translate(0, 0.38);
      hull(c, 1.08, 1.46, 0.1);
      inked(c, o, '#c8503a', 0.6);
      c.restore();
      // The cottage: two slopes of roof, a chimney.
      box(c, o, -0.24, -0.3, 0.56, 0.22, '#d8603c');
      box(c, o, -0.24, -0.08, 0.56, 0.22, '#a83e2a');
      line(c, o.line, INK, -0.24, -0.08, 0.32, -0.08);
      box(c, o, -0.16, -0.24, 0.1, 0.11, '#f4ecd8', 0.6);
      for (let i = 0; i < 3; i++) {
        const k = (o.t * 0.25 + i / 3) % 1;
        dot(c, -0.11 + k * 0.55, -0.2 - k * 0.3, 0.05 + k * 0.1, 0.05 + k * 0.09, `rgba(250,248,240,${(0.8 * (1 - k)).toFixed(2)})`);
      }
      // Trees.
      for (const [x, y, r] of [[-0.6, -0.22, 0.2], [-0.5, 0.18, 0.23], [-0.22, 0.42, 0.18], [-0.44, -0.5, 0.15], [0.46, -0.42, 0.16], [0.2, 0.46, 0.14]]) {
        lumpy(c, x, y, r, r, 0.26, o.seed + x * 40, 9);
        inked(c, o, '#47753e', 0.7);
        dot(c, x + o.lx * r * 0.3, y + o.ly * r * 0.3, r * 0.45, r * 0.4, '#6c9a4a');
      }
      // Sheep.
      for (const [x, y] of [[0.5, -0.08], [0.34, 0.26], [0.08, -0.56]]) {
        wash(c, o, x, y, 0.07, 0.055, '#fbf8ee', 0, 0.5);
        dot(c, x + 0.07, y, 0.026, 0.026, '#231815');
      }
    },
  },

  coastMine: {
    shape: [0, 1, 1],
    colour: '#3c3830',
    icon: [0.35, 0],
    draw(c, o) {
      const iron = pick(['#46423a', '#3c4440', '#4c3e36'], o.seed);
      surf(c, o, 1.12, 1.12, 6);
      const turn = hash(o.seed, 1) * TAU + Math.sin(o.t * 0.9 + o.seed) * 0.12;
      for (let i = 0; i < 8; i++) {
        const a = turn + (i / 8) * TAU;
        const x = Math.cos(a), y = Math.sin(a);
        line(c, 0.2 + o.line * 1.4, INK, x * 0.5, y * 0.5, x * 1.14, y * 1.14);
        line(c, 0.2, '#6a6458', x * 0.5, y * 0.5, x * 1.14, y * 1.14);
        wash(c, o, x * 1.2, y * 1.2, 0.14, 0.14, '#98907c', 0, 0.8);
      }
      wash(c, o, 0, 0, 0.82, 0.82, iron);
      shade(c, o, 0, 0, 0.82, 0.82);
      dot(c, 0.2, 0.24, 0.26, 0.18, 'rgba(176,96,40,0.75)', 0.6);
      dot(c, -0.34, 0.08, 0.12, 0.16, 'rgba(176,96,40,0.65)');
      for (let i = 0; i < 9; i++) dot(c, Math.cos((i / 9) * TAU + turn) * 0.62, Math.sin((i / 9) * TAU + turn) * 0.62, 0.045, 0.045, '#b4ac98');
      wash(c, o, 0, 0, 0.22, 0.22, '#7c7668');
      shine(c, o, 0, 0, 0.82, 0.82, '#f4f0e0');
    },
  },
};

// ---------------------------------------------------------------- ground
// The open sea, from small to large: ripples and foam, wave trains, kelp and sand showing through,
// currents and fish shoals, then banks, deeps and the shadows of clouds.

// An open arc of wave crest added to the current path.
function crest(c, x, y, half, bend, angle) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  c.moveTo(x - cos * half, y - sin * half);
  c.quadraticCurveTo(x - sin * bend, y + cos * bend, x + cos * half, y + sin * half);
}

const WIND = 1.15; // the way the crests run

function ripples(c, rect, size) {
  c.lineCap = 'round';
  for (const [colour, n, width] of [['rgba(184,226,222,0.3)', 0, 0.016], ['rgba(14,62,88,0.22)', 1, 0.022]]) {
    c.beginPath();
    eachCell(rect, size, 0.2, (ix, iy, x, y) => {
      for (let i = 0; i < 3; i++) {
        const k = n * 12 + i * 4;
        const rand = (m) => cellRandom(ix, iy, 0, k + m);
        crest(c, x + rand(0) * size, y + rand(1) * size, size * (0.06 + rand(2) * 0.1), -size * 0.05, WIND + (rand(3) - 0.5) * 0.4);
      }
    });
    c.lineWidth = size * width;
    c.strokeStyle = colour;
    c.stroke();
  }
  c.beginPath();
  eachCell(rect, size, 0.2, (ix, iy, x, y) => {
    const rand = (m) => cellRandom(ix, iy, 0, 40 + m);
    if (rand(0) > 0.3) return;
    const px = x + rand(1) * size, py = y + rand(2) * size;
    for (let i = 0; i < 6; i++) {
      const r = size * (0.008 + rand(3 + i) * 0.014);
      blot(c, px + (rand(9 + i) - 0.5) * size * 0.1, py + (rand(15 + i) - 0.5) * size * 0.22, r, r * 0.7, WIND);
    }
  });
  c.fillStyle = 'rgba(240,250,244,0.4)';
  c.fill();
}

function waves(c, rect, size) {
  c.lineCap = 'round';
  eachCell(rect, size, 0.45, (ix, iy, x, y) => {
    const rand = (m) => cellRandom(ix, iy, 1, m);
    if (rand(0) > 0.66) return;
    const px = x + rand(1) * size, py = y + rand(2) * size;
    const angle = WIND + (rand(3) - 0.5) * 0.3;
    const across = [-Math.sin(angle), Math.cos(angle)];
    for (const [shift, colour, width] of [[0, 'rgba(14,66,94,0.2)', 0.035], [-0.035, 'rgba(190,230,224,0.3)', 0.018]]) {
      c.beginPath();
      for (let i = -1; i <= 1; i++) {
        const d = i * size * 0.14 + shift * size;
        const half = size * (0.24 - Math.abs(i) * 0.07 + rand(i + 5) * 0.06);
        crest(c, px + across[0] * d, py + across[1] * d, half, -size * 0.09, angle);
      }
      c.lineWidth = size * width;
      c.strokeStyle = colour;
      c.stroke();
    }
    // Where one broke.
    if (rand(9) < 0.25) {
      c.beginPath();
      for (let i = 0; i < 14; i++) {
        const u = (rand(20 + i) - 0.5) * size * 0.3, v = (rand(40 + i) - 0.5) * size * 0.07 - size * 0.05;
        const r = size * (0.006 + rand(60 + i) * 0.014);
        blot(c, px + Math.cos(angle) * u + across[0] * v, py + Math.sin(angle) * u + across[1] * v, r * 1.6, r, angle);
      }
      c.fillStyle = 'rgba(242,250,246,0.42)';
      c.fill();
    }
  });
}

// A soft patch made of overlapping ellipses filled together.
function patch(c, x, y, spread, lobes, rand, from, colour) {
  c.beginPath();
  for (let i = 0; i < lobes; i++) {
    const a = rand(from + i) * TAU, d = Math.sqrt(rand(from + 20 + i)) * spread;
    const r = spread * (0.35 + rand(from + 40 + i) * 0.4);
    blot(c, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, r, r * 0.7, rand(from + 60 + i) * 0.5);
  }
  c.fillStyle = colour;
  c.fill();
}

function shallows(c, rect, size) {
  eachCell(rect, size, 0.45, (ix, iy, x, y) => {
    const rand = (m) => cellRandom(ix, iy, 2, m);
    const px = x + size * (0.2 + rand(1) * 0.6), py = y + size * (0.2 + rand(2) * 0.6);
    if (rand(0) < 0.26) {
      // A sandbar, rippled.
      patch(c, px, py, size * 0.21, 7, rand, 10, 'rgba(120,196,176,0.34)');
      patch(c, px, py, size * 0.12, 5, rand, 100, 'rgba(214,204,148,0.3)');
      c.beginPath();
      for (let i = -2; i <= 2; i++) crest(c, px, py + i * size * 0.045, size * (0.12 - Math.abs(i) * 0.025), size * 0.03, rand(5) * 0.4);
      c.lineWidth = size * 0.01;
      c.strokeStyle = 'rgba(236,224,172,0.3)';
      c.stroke();
    } else if (rand(0) < 0.58) {
      // A kelp bed: ribbons all leaning with the tide.
      patch(c, px, py, size * 0.18, 6, rand, 10, 'rgba(34,80,56,0.2)');
      c.beginPath();
      for (let i = 0; i < 18; i++) {
        const a = rand(200 + i) * TAU, d = Math.sqrt(rand(230 + i)) * size * 0.23;
        const sx = px + Math.cos(a) * d, sy = py + Math.sin(a) * d * 0.7;
        const l = size * (0.06 + rand(260 + i) * 0.07);
        c.moveTo(sx, sy);
        c.quadraticCurveTo(sx + l * 0.45, sy - l * 0.35, sx + l, sy + l * 0.12);
      }
      c.lineWidth = size * 0.016;
      c.strokeStyle = 'rgba(64,92,40,0.36)';
      c.lineCap = 'round';
      c.stroke();
    }
  });
}

function currents(c, rect, size) {
  c.lineCap = 'round';
  eachCell(rect, size, 0.7, (ix, iy, x, y) => {
    const rand = (m) => cellRandom(ix, iy, 3, m);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.6) {
      // A winding ribbon of smoother water, edged with scum and foam.
      const a = 0.35 + (rand(3) - 0.5) * 0.7;
      const dx = Math.cos(a) * size * 0.55, dy = Math.sin(a) * size * 0.55;
      const bend = size * (rand(4) - 0.5) * 0.7;
      for (const [off, width, colour] of [[0, 0.085, 'rgba(150,212,212,0.16)'], [0.07, 0.009, 'rgba(232,246,238,0.4)'], [-0.085, 0.006, 'rgba(232,246,238,0.28)']]) {
        const o = off * size;
        c.beginPath();
        c.moveTo(px - dx, py - dy + o);
        c.bezierCurveTo(px - dx * 0.3, py - dy * 0.3 - bend + o, px + dx * 0.3, py + dy * 0.3 + bend + o, px + dx, py + dy + o);
        c.lineWidth = size * width;
        c.strokeStyle = colour;
        c.stroke();
      }
    }
    if (rand(5) < 0.4) {
      // A shoal of fish, each a little dash, all heading one way.
      const sx = x + rand(6) * size, sy = y + rand(7) * size, head = rand(8) * TAU;
      c.beginPath();
      for (let i = 0; i < 28; i++) {
        const u = (rand(20 + i) - 0.5) * size * 0.34, v = (rand(50 + i) - 0.5) * size * 0.16;
        blot(c, sx + Math.cos(head) * u - Math.sin(head) * v, sy + Math.sin(head) * u + Math.cos(head) * v, size * 0.013, size * 0.004, head);
      }
      c.fillStyle = 'rgba(12,52,78,0.3)';
      c.fill();
    }
  });
}

function banks(c, rect, size) {
  eachCell(rect, size, 0.6, (ix, iy, x, y) => {
    const rand = (m) => cellRandom(ix, iy, 4, m);
    const px = x + size * (0.2 + rand(1) * 0.6), py = y + size * (0.2 + rand(2) * 0.6);
    if (rand(0) < 0.36) {
      patch(c, px, py, size * 0.24, 9, rand, 10, 'rgba(112,190,178,0.2)');
      patch(c, px, py, size * 0.14, 6, rand, 100, 'rgba(150,208,176,0.18)');
    } else if (rand(0) < 0.62) {
      patch(c, px, py, size * 0.27, 8, rand, 10, 'rgba(10,46,86,0.16)');
    }
    // A cloud's shadow, offset from the rest.
    if (rand(3) < 0.5) patch(c, x + rand(4) * size, y + rand(5) * size, size * 0.17, 8, rand, 200, 'rgba(12,40,66,0.11)');
    // A long ocean front.
    if (rand(6) < 0.45) {
      const a = rand(7) * TAU, sx = x + rand(8) * size, sy = y + rand(9) * size;
      c.beginPath();
      crest(c, sx, sy, size * 0.42, size * (0.12 + rand(10) * 0.14), a);
      c.lineWidth = size * 0.014;
      c.strokeStyle = 'rgba(206,236,228,0.3)';
      c.lineCap = 'round';
      c.stroke();
    }
  });
}

// Sun glinting on the water, in screen pixels.
function ambience(c, { width, height, time, still }) {
  const t = still ? 0 : time;
  c.beginPath();
  for (let i = 0; i < 16; i++) {
    const beat = still ? (i % 3) / 2 : Math.max(0, Math.sin(t * (0.9 + hash(i, 1)) + hash(i, 2) * TAU)) ** 6;
    const r = beat * (2 + hash(i, 3) * 3);
    if (r < 0.4) continue;
    const x = (hash(i, 4) * width + t * 5) % width;
    const y = hash(i, 5) * height;
    c.moveTo(x - r * 1.8, y);
    c.quadraticCurveTo(x, y, x, y - r);
    c.quadraticCurveTo(x, y, x + r * 1.8, y);
    c.quadraticCurveTo(x, y, x, y + r);
    c.quadraticCurveTo(x, y, x - r * 1.8, y);
  }
  c.fillStyle = 'rgba(255,255,244,0.75)';
  c.fill();
}

export default {
  art,
  ground: {
    base: '#4a8c99',
    shadow: 'rgba(6,34,54,0.32)',
    dust: '#e4f4ee',
    mottle: ['rgba(128,200,188,0.09)', 'rgba(20,66,104,0.09)'],
    layers: [[2048000, banks], [512000, currents], [128000, shallows], [32000, waves], [8000, ripples]],
  },
  accent: '#1d6680',
  ambience,
};
