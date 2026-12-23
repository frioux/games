// The Town's drawings: a toy town seen from directly above, all roofs, bonnets and paving.
import {
  INK, TAU, blot, cellRandom, dot, eachCell, eye, fillBlot, hash, inked, line, lumpy, nib, oval, pick, prowl,
  shade, shine, wash,
} from '../paint.js';

// ---------------------------------------------------------------- shapes of town things

// A rectangle with rounded corners, centred on (x, y), with half sides hx and hy.
function slab(c, x, y, hx, hy, round = 0) {
  const r = Math.min(round, hx, hy);
  c.beginPath();
  c.moveTo(x - hx + r, y - hy);
  c.arcTo(x + hx, y - hy, x + hx, y + hy, r);
  c.arcTo(x + hx, y + hy, x - hx, y + hy, r);
  c.arcTo(x - hx, y + hy, x - hx, y - hy, r);
  c.arcTo(x - hx, y - hy, x + hx, y - hy, r);
  c.closePath();
}

function block(c, o, x, y, hx, hy, round, fill, weight = 1) {
  slab(c, x, y, hx, hy, round);
  inked(c, o, fill, weight);
}

function patch(c, x, y, hx, hy, round, fill) {
  slab(c, x, y, hx, hy, round);
  c.fillStyle = fill;
  c.fill();
}

function path(c, points) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
}

function shape(c, o, points, fill, weight = 1) {
  path(c, points);
  inked(c, o, fill, weight);
}

function fillShape(c, points, fill) {
  path(c, points);
  c.fillStyle = fill;
  c.fill();
}

// The shade along the two sides of a box that are turned from the light.
function boxShade(c, o, x, y, hx, hy) {
  const sy = o.ly > 0 ? -1 : 1, sx = o.lx > 0 ? -1 : 1;
  c.fillStyle = 'rgba(70,28,34,0.22)';
  c.fillRect(x - hx, sy > 0 ? y + hy * 0.62 : y - hy, hx * 2, hy * 0.38);
  c.fillRect(sx > 0 ? x + hx * 0.8 : x - hx, sy > 0 ? y - hy : y - hy * 0.62, hx * 0.2, hy * 1.62);
}

const GLASS = '#9cc7d6';

// A pane seen at a slant: a trapezium from x0 to x1, with a streak of sky.
function pane(c, o, x0, h0, x1, h1) {
  shape(c, o, [x0, -h0, x1, -h1, x1, h1, x0, h0], GLASS, 0.7);
  line(c, o.line * 0.9, 'rgba(255,255,255,0.8)', x0 + (x1 - x0) * 0.3, -h0 * 0.6, x0 + (x1 - x0) * 0.7, -h0 * 0.15);
}

// Four tyres peeking out from under a vehicle.
function tyres(c, o, front, back, half, long = 0.17, wide = 0.1) {
  for (const x of [front, back]) {
    for (const side of [-1, 1]) block(c, o, x, side * half, long, wide, 0.06, '#3b3238', 0.7);
  }
}

function lamps(c, o, x, half, colour) {
  for (const side of [-1, 1]) wash(c, o, x, side * half, 0.055, 0.1, colour, 0, 0.6);
}

// Eyes in a windscreen: only the machines that are after you have them.
function glare(c, o, x, half, r) {
  const hunt = o.mood === 'hunt';
  for (const side of [-1, 1]) {
    eye(c, x, side * half, r, prowl(o));
    if (hunt) line(c, o.line * 2, INK, x + r * 1.15, side * (half - r * 0.9), x + r * 0.5, side * (half + r));
  }
}

function beacon(c, o, x, y, r, colour, alt) {
  const on = Math.sin(o.t * (o.mood === 'hunt' ? 16 : 5) + o.seed + (alt ? Math.PI : 0)) > 0;
  if (on && o.mood === 'hunt') dot(c, x, y, r * 2.4, r * 2.4, 'rgba(255,240,170,0.45)');
  wash(c, o, x, y, r, r, on ? '#fff3b0' : colour, 0, 0.6);
}

function cog(c, o, x, y, r, turn, fill) {
  c.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = turn + (i / 24) * TAU;
    const k = i % 2 ? r : r * 0.72;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
  inked(c, o, fill, 0.7);
  for (let i = 0; i < 4; i++) {
    const a = turn + (i / 4) * TAU;
    line(c, o.line * 0.7, INK, x, y, x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6);
  }
  dot(c, x, y, r * 0.22, r * 0.22, '#e8e0cc');
}

// ---------------------------------------------------------------- the things

const art = {
  townPacket: {
    shape: [0, 0.95, 0.72],
    colour: '#d4453a',
    icon: [0.44, 0],
    draw(c, o) {
      const [fill, band] = pick([['#d8473a', '#ffd25a'], ['#3f79b8', '#f4f0e0'], ['#5c9a54', '#ffe08a'], ['#8b56a0', '#ffc25a']], o.seed);
      const rustle = Math.sin(o.t * 2.2 + o.seed) * 0.03;
      const pts = [];
      for (let i = 0; i <= 6; i++) pts.push(-0.88 - (i % 2) * 0.13, -0.68 + (i / 6) * 1.36);
      pts.push(-0.4, 0.62 + rustle, 0.15, 0.74, 0.62, 0.6 - rustle);
      for (let i = 0; i <= 6; i++) pts.push(0.86 + (i % 2) * 0.13, 0.66 - (i / 6) * 1.32);
      pts.push(0.4, -0.62, -0.1, -0.74 + rustle, -0.55, -0.6);
      shape(c, o, pts, fill);
      fillShape(c, [-0.28, -0.68, 0.24, -0.66, 0.06, 0.68, -0.46, 0.62], band);
      wash(c, o, -0.1, 0, 0.3, 0.26, '#f8ecc4', -0.3, 0.6);
      dot(c, -0.1, 0, 0.17, 0.13, '#e0a23c', -0.3);
      for (const x of [-0.7, 0.7]) line(c, o.line * 0.8, 'rgba(255,255,255,0.65)', x, -0.5, x * 1.03, 0, x, 0.5);
      line(c, o.line * 1.6, 'rgba(255,255,255,0.75)', 0.28, -0.42, 0.56, -0.28, 0.5, 0.05);
    },
  },
  townPigeon: {
    shape: [-0.05, 1.08, 0.6],
    colour: '#8f94a8',
    icon: [0.37, 0.05],
    draw(c, o) {
      const body = pick(['#9aa0b4', '#8b90a6', '#aaa9b6', '#a29590'], o.seed);
      const flee = o.mood === 'flee';
      const flap = flee ? 0.75 + Math.sin(o.t * 24) * 0.25 : 0;
      const bob = Math.sin(o.phase) * 0.08;
      if (!flee) {
        for (const side of [-1, 1]) {
          const x = 0.1 + Math.sin(o.phase + side) * 0.14;
          line(c, 0.07, '#d8605a', x, side * 0.46, x + 0.24, side * 0.66);
        }
      }
      shape(c, o, [-0.6, -0.2, -1.38, -0.42, -1.46, 0, -1.38, 0.42, -0.6, 0.2], '#666b82');
      line(c, 0.12, '#3c3e55', -1.24, -0.34, -1.3, 0, -1.24, 0.34);
      if (flee) {
        for (const side of [-1, 1]) {
          const tip = side * (0.7 + flap * 0.7);
          shape(c, o, [0.35, side * 0.3, -0.05, tip, -0.45, tip * 0.98, -0.5, tip * 0.75, -0.75, tip * 0.68, -0.55, side * 0.3], '#b9bdcc');
          line(c, 0.11, '#4a4c64', -0.45, tip * 0.95, -0.1, side * 0.5);
        }
      }
      wash(c, o, -0.12, 0, 0.76, 0.54, body);
      shade(c, o, -0.12, 0, 0.76, 0.54);
      if (!flee) {
        for (const side of [-1, 1]) {
          c.beginPath();
          c.moveTo(0.32, side * 0.34);
          c.quadraticCurveTo(-0.1, side * 0.68, -0.98, side * 0.1);
          c.quadraticCurveTo(-0.3, side * 0.06, 0.32, side * 0.34);
          inked(c, o, '#bdc1d0', 0.7);
          line(c, 0.1, '#4a4c64', -0.3, side * 0.45, -0.46, side * 0.15);
          line(c, 0.1, '#4a4c64', -0.55, side * 0.34, -0.68, side * 0.12);
        }
      }
      wash(c, o, 0.5, 0, 0.3, 0.34, '#5e9c8a', 0, 0.6);
      dot(c, 0.46, 0.08, 0.2, 0.2, '#8a6aa8');
      wash(c, o, 0.76 + bob, 0, 0.28, 0.26, '#777c96');
      shape(c, o, [0.98 + bob, -0.09, 1.3 + bob, 0, 0.98 + bob, 0.09], '#4a3c40', 0.6);
      dot(c, 0.99 + bob, 0, 0.07, 0.08, '#f4ece0');
      for (const side of [-1, 1]) {
        dot(c, 0.82 + bob, side * 0.17, 0.08, 0.08, '#e8742a');
        dot(c, 0.83 + bob, side * 0.17, 0.04, 0.04, '#1d120c');
      }
      shine(c, o, -0.15, 0, 0.7, 0.5);
    },
  },
  townCone: {
    shape: [0, 0.92, 0.92],
    colour: '#ee7a22',
    icon: [0.43, 0],
    draw(c, o) {
      c.save();
      c.rotate(hash(o.seed, 1) * 1.6);
      block(c, o, 0, 0, 0.9, 0.9, 0.24, pick(['#4a3f46', '#d8601c', '#544650'], o.seed));
      patch(c, 0, 0, 0.74, 0.74, 0.18, 'rgba(255,255,255,0.12)');
      c.restore();
      wash(c, o, 0, 0, 0.74, 0.74, '#f07a22');
      dot(c, 0, 0, 0.54, 0.54, '#fbf4e6');
      dot(c, 0, 0, 0.34, 0.34, '#f58c30');
      shade(c, o, 0, 0, 0.74, 0.74);
      wash(c, o, 0, 0, 0.17, 0.17, '#5a2a14', 0, 0.7);
      shine(c, o, 0, 0, 0.9, 0.9);
    },
  },
  townBin: {
    shape: [0, 0.95, 0.82],
    colour: '#4c7d55',
    icon: [0.43, 0.05],
    draw(c, o) {
      const lid = pick(['#4f8558', '#47719c', '#6d6a78', '#8a5c48', '#4f8558'], o.seed);
      for (const side of [-1, 1]) block(c, o, -0.66, side * 0.76, 0.22, 0.11, 0.08, '#3b3238');
      block(c, o, 0.04, 0, 0.84, 0.76, 0.2, lid);
      boxShade(c, o, 0.04, 0, 0.82, 0.74);
      block(c, o, 0.1, 0, 0.66, 0.6, 0.16, 'rgba(255,255,255,0.1)', 0.6);
      for (const y of [-0.28, 0, 0.28]) line(c, o.line, 'rgba(40,20,30,0.45)', -0.36, y, 0.6, y);
      block(c, o, -0.98, 0, 0.09, 0.56, 0.08, '#d8d2c4');
      for (const side of [-1, 1]) line(c, 0.1, INK, -0.9, side * 0.42, -0.74, side * 0.42);
      if (hash(o.seed, 2) < 0.4) {
        // Overfull: a banana skin and a paper escaping.
        shape(c, o, [0.7, -0.5, 1.12, -0.62, 1.0, -0.2, 0.82, -0.12], '#f4efe0', 0.7);
        line(c, 0.15, '#e8c038', 0.72, 0.2, 1.06, 0.3, 1.0, 0.62);
        line(c, 0.13, '#e8c038', 0.76, 0.22, 1.14, 0.12, 1.2, -0.04);
      }
      shine(c, o, 0, 0, 0.9, 0.85);
    },
  },
  townDog: {
    shape: [0, 1.15, 0.64],
    colour: '#b07a42',
    icon: [0.3, 0.45],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const [coat, ears] = pick([['#c08a4c', '#7c5030'], ['#ecdcc0', '#8a5a36'], ['#4c4248', '#2e262c'], ['#d9a760', '#a86c34']], o.seed);
      // The lead, with nobody on the end of it.
      const flick = Math.sin(o.phase * 0.5 + o.seed) * 0.3;
      c.beginPath();
      c.moveTo(0.42, 0);
      c.bezierCurveTo(-0.3, 0.95 + flick, -1.3, 0.2 - flick, -1.85, 0.55);
      c.lineCap = 'round';
      c.lineWidth = 0.09 + o.line * 1.4;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = 0.09;
      c.strokeStyle = '#d83a34';
      c.stroke();
      oval(c, -2.04, 0.64, 0.22, 0.15, 0.4);
      c.lineWidth = 0.09;
      c.stroke();
      for (const side of [-1, 1]) {
        const step = Math.sin(o.phase + (side > 0 ? Math.PI : 0)) * 0.22;
        wash(c, o, 0.46 + step, side * 0.48, 0.24, 0.14, coat);
        wash(c, o, -0.62 - step, side * 0.48, 0.24, 0.15, coat);
      }
      const wag = Math.sin(o.t * (hunt ? 18 : 7) + o.seed) * 0.4;
      line(c, 0.2 + o.line * 1.6, INK, -0.78, 0, -1.05, wag * 0.3, -1.22, wag);
      line(c, 0.2, coat, -0.78, 0, -1.05, wag * 0.3, -1.22, wag);
      wash(c, o, -0.2, 0, 0.78, 0.46, coat);
      if (hash(o.seed, 4) < 0.6) dot(c, -0.42, 0.06, 0.32, 0.26, ears, 0.4);
      shade(c, o, -0.2, 0, 0.78, 0.46);
      shine(c, o, -0.2, 0, 0.78, 0.46);
      line(c, 0.14, '#d83a34', 0.4, -0.34, 0.52, 0, 0.4, 0.34);
      dot(c, 0.52, 0, 0.09, 0.09, '#f4c840');
      wash(c, o, 0.76, 0, 0.42, 0.42, coat);
      shine(c, o, 0.76, 0, 0.42, 0.42);
      if (hunt) {
        shape(c, o, [1.2, -0.2, 1.56, -0.32, 1.42, -0.08], '#fff', 0.6);
        shape(c, o, [1.2, 0.2, 1.56, 0.32, 1.42, 0.08], '#fff', 0.6);
      }
      const pant = 0.1 + Math.abs(Math.sin(o.t * 9 + o.seed)) * 0.1;
      wash(c, o, 1.34 + pant, 0, 0.17, 0.11, '#e8808a', 0, 0.6);
      wash(c, o, 1.14, 0, 0.26, 0.23, coat);
      wash(c, o, 1.34, 0, 0.1, 0.12, '#2c1c1c', 0, 0.5);
      for (const side of [-1, 1]) {
        eye(c, 0.92, side * 0.19, 0.11, prowl(o));
        wash(c, o, 0.56, side * 0.46, 0.3, 0.17, ears, side * (0.5 + (hunt ? 0.35 : 0)));
      }
    },
  },
  townBench: {
    shape: [0, 0.6, 1.05],
    colour: '#b4763c',
    icon: [0.43, 0],
    draw(c, o) {
      const wood = pick(['#c4844a', '#a86c3c', '#5c9470', '#c4844a'], o.seed);
      // Iron ends, then the slats of the seat and the back.
      for (const y of [-0.86, 0.86]) block(c, o, 0, y, 0.62, 0.11, 0.08, '#4a4450');
      for (const x of [-0.08, 0.18, 0.44]) {
        block(c, o, x, 0, 0.11, 1.0, 0.05, wood);
        line(c, o.line * 0.7, 'rgba(255,240,200,0.6)', x - 0.03, -0.9, x - 0.03, 0.9);
      }
      block(c, o, -0.44, 0, 0.14, 1.04, 0.07, wood);
      for (const y of [-0.86, 0, 0.86]) {
        line(c, 0.07, '#4a4450', -0.58, y, -0.3, y);
        for (const x of [-0.08, 0.44]) dot(c, x, y * 0.98, 0.035, 0.035, INK);
      }
      if (hash(o.seed, 1) < 0.45) {
        // Somebody left a newspaper.
        const y = hash(o.seed, 2) - 0.5;
        shape(c, o, [-0.14, y - 0.28, 0.46, y - 0.2, 0.4, y + 0.26, -0.2, y + 0.18], '#f4efe2', 0.7);
        for (const k of [-0.08, 0.04, 0.16]) line(c, o.line * 0.8, '#8a8088', 0.02 + k, y - 0.17, -0.04 + k, y + 0.14);
      }
    },
  },
  townCyclist: {
    shape: [0, 1.15, 0.6],
    colour: '#e8c22c',
    icon: [0.39, 0],
    draw(c, o) {
      const top = pick(['#e8c22c', '#e0562c', '#3f9a8c', '#c04a86', '#4a78c0'], o.seed);
      for (const x of [0.82, -0.82]) {
        block(c, o, x, 0, 0.42, 0.11, 0.1, '#3b3238');
        line(c, o.line, '#cfc8ba', x - 0.3, 0, x + 0.3, 0);
      }
      line(c, 0.1, '#c83a30', -0.8, 0, 0.8, 0);
      line(c, 0.12, INK, 0.62, -0.46, 0.62, 0.46);
      // A basket of shopping behind.
      block(c, o, -0.82, 0, 0.22, 0.26, 0.06, '#c49050');
      dot(c, -0.86, -0.08, 0.1, 0.1, '#d8483a');
      dot(c, -0.76, 0.09, 0.1, 0.1, '#6c9c40');
      for (const side of [-1, 1]) {
        const pedal = Math.sin(o.phase + (side > 0 ? Math.PI : 0)) * 0.24;
        line(c, 0.22 + o.line * 1.6, INK, -0.3, side * 0.2, 0.04 + pedal, side * 0.34);
        line(c, 0.22, '#4a5272', -0.3, side * 0.2, 0.04 + pedal, side * 0.34);
        line(c, 0.17 + o.line * 1.6, INK, 0.12, side * 0.4, 0.62, side * 0.44);
        line(c, 0.17, top, 0.12, side * 0.4, 0.62, side * 0.44);
        dot(c, 0.64, side * 0.45, 0.09, 0.09, '#e8b48c');
      }
      wash(c, o, -0.02, 0, 0.36, 0.56, top);
      shade(c, o, -0.02, 0, 0.36, 0.56);
      shine(c, o, -0.02, 0, 0.36, 0.56);
      wash(c, o, 0.26, 0, 0.38, 0.3, '#f2ede0');
      for (const y of [-0.13, 0, 0.13]) line(c, 0.055, '#8a7c74', 0.03, y * 0.8, 0.26, y * 1.25, 0.5, y * 0.8);
      shine(c, o, 0.26, 0, 0.38, 0.3);
      if (o.mood === 'flee') {
        for (const y of [-0.7, 0, 0.7]) line(c, o.line * 1.4, INK, -1.35, y * 0.7, -1.75, y * 0.7);
      }
    },
  },
  townStall: {
    shape: [0, 0.95, 0.88],
    colour: '#d8503c',
    icon: [0.38, 0],
    draw(c, o) {
      const stripe = pick(['#d8503c', '#3f7fb0', '#4c9460', '#c8548c', '#e08a28'], o.seed);
      // Crates of produce in front, under the edge of the awning.
      const goods = ['#e2483a', '#f09a28', '#8cb83c', '#f2cc3c', '#9a58a0'];
      for (let i = 0; i < 3; i++) {
        const y = (i - 1) * 0.52;
        block(c, o, 0.86, y, 0.24, 0.23, 0.05, '#c49558', 0.7);
        const colour = goods[Math.floor(hash(o.seed, i) * goods.length)];
        for (const [dx, dy] of [[-0.09, -0.09], [0.1, -0.07], [-0.07, 0.1], [0.1, 0.1]]) wash(c, o, 0.89 + dx, y + dy, 0.09, 0.09, colour, 0, 0.45);
      }
      for (const x of [-0.82, 0.66]) for (const y of [-0.86, 0.86]) wash(c, o, x, y, 0.08, 0.08, '#8a6a48');
      // The awning: one striped canopy, scalloped where it hangs over front and back.
      const trace = () => {
        c.beginPath();
        c.moveTo(-0.76, -0.9);
        c.lineTo(0.56, -0.9);
        for (let i = 0; i < 6; i++) c.quadraticCurveTo(0.82, -0.75 + i * 0.3, 0.56, -0.6 + i * 0.3);
        c.lineTo(-0.76, 0.9);
        for (let i = 0; i < 6; i++) c.quadraticCurveTo(-1.02, 0.75 - i * 0.3, -0.76, 0.6 - i * 0.3);
        c.closePath();
      };
      trace();
      c.fillStyle = '#f8eed6';
      c.fill();
      for (let i = 0; i < 6; i += 2) patch(c, -0.1, -0.75 + i * 0.3, 0.67, 0.15, 0, stripe);
      for (let i = 0; i < 6; i += 2) {
        for (const [x, bulge] of [[0.56, 0.82], [-0.76, -1.02]]) {
          c.beginPath();
          c.moveTo(x, -0.9 + i * 0.3);
          c.quadraticCurveTo(bulge, -0.75 + i * 0.3, x, -0.6 + i * 0.3);
          c.fillStyle = stripe;
          c.fill();
        }
      }
      patch(c, o.lx > 0 ? -0.43 : 0.23, 0, 0.33, 0.9, 0, 'rgba(70,28,34,0.18)');
      line(c, o.line * 1.2, INK, -0.1, -0.9, -0.1, 0.9);
      trace();
      nib(c, o.line);
    },
  },
  townSweeper: {
    shape: [0, 1.15, 0.72],
    colour: '#f0b423',
    icon: [0.37, -0.05],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const body = pick(['#f2b626', '#e8a41e', '#f6c42c'], o.seed);
      const spin = o.t * (hunt ? 11 : 3) + o.seed;
      for (const side of [-1, 1]) {
        line(c, 0.11, '#4a3c40', 0.55, side * 0.3, 0.96, side * 0.66);
        cog(c, o, 1.0, side * 0.68, 0.46, spin * side, '#b4603c');
      }
      tyres(c, o, 0.36, -0.7, 0.6);
      block(c, o, -0.4, 0, 0.66, 0.62, 0.2, body);
      boxShade(c, o, -0.4, 0, 0.64, 0.6);
      wash(c, o, -0.52, 0, 0.36, 0.36, '#d8d0bc');
      shade(c, o, -0.52, 0, 0.36, 0.36);
      for (const y of [-0.16, 0, 0.16]) line(c, o.line, INK, -0.68, y, -0.36, y);
      for (const x of [-0.98, -0.82]) line(c, 0.09, '#4a3c40', x, 0.34, x + 0.14, 0.58);
      block(c, o, 0.48, 0, 0.34, 0.54, 0.2, body);
      pane(c, o, 0.5, 0.42, 0.8, 0.36);
      glare(c, o, 0.64, 0.19, 0.14);
      beacon(c, o, 0.2, 0, 0.13, '#f07a1c');
      shine(c, o, -0.4, 0, 0.7, 0.66);
    },
  },
  townCar: {
    shape: [0, 1.16, 0.66],
    colour: '#c84438',
    icon: [0.39, 0],
    draw(c, o) {
      const paint = pick(['#cf4636', '#3f78b4', '#5a9a62', '#e8b030', '#e8e2d4', '#7c5a94', '#48a0a4'], o.seed);
      const hatch = hash(o.seed, 2) < 0.4;
      tyres(c, o, 0.68, -0.68, 0.57, 0.2);
      for (const side of [-1, 1]) wash(c, o, 0.34, side * 0.68, 0.1, 0.11, paint);
      block(c, o, 0, 0, 1.14, 0.61, 0.34, paint);
      boxShade(c, o, 0, 0, 1.02, 0.58);
      pane(c, o, 0.14, 0.48, 0.5, 0.42);
      pane(c, o, hatch ? -0.94 : -0.66, 0.4, hatch ? -0.66 : -0.4, 0.48);
      block(c, o, hatch ? -0.25 : -0.13, 0, hatch ? 0.42 : 0.29, 0.48, 0.14, paint, 0.7);
      patch(c, hatch ? -0.25 : -0.13, o.ly > 0 ? 0.2 : -0.2, hatch ? 0.34 : 0.21, 0.18, 0.08, 'rgba(255,255,255,0.3)');
      if (hash(o.seed, 3) < 0.25) {
        block(c, o, -0.16, 0, 0.3, 0.24, 0.1, '#a87a48', 0.7);
        line(c, o.line, INK, -0.16, -0.24, -0.16, 0.24);
      }
      for (const side of [-1, 1]) line(c, o.line * 0.8, INK, 0.62, side * 0.34, 1.0, side * 0.3);
      lamps(c, o, 1.06, 0.38, '#fff1a8');
      lamps(c, o, -1.08, 0.38, o.mood === 'flee' && Math.sin(o.t * 12) > 0 ? '#ffb030' : '#d8342c');
      shine(c, o, 0.2, 0, 1.0, 0.56);
    },
  },
  townIcecream: {
    shape: [0, 1.2, 0.72],
    colour: '#f0a8b8',
    icon: [0.37, 0],
    draw(c, o) {
      const pink = pick(['#f2a6b8', '#9ad0c4', '#f4c478', '#b4bce8'], o.seed);
      tyres(c, o, 0.7, -0.72, 0.64, 0.2);
      block(c, o, 0, 0, 1.18, 0.68, 0.24, '#fbf2de');
      boxShade(c, o, 0, 0, 1.1, 0.65);
      patch(c, -0.3, 0, 0.82, 0.5, 0.12, pink);
      pane(c, o, 0.66, 0.58, 0.96, 0.5);
      lamps(c, o, 1.12, 0.46, '#fff1a8');
      // The serving hatch's awning, hanging out on one side.
      for (let i = 0; i < 6; i++) block(c, o, -0.82 + i * 0.2, 0.78, 0.1, 0.16, 0.06, i % 2 ? '#fff8ea' : '#dc5468', 0.5);
      // A giant cornet on the roof.
      shape(c, o, [-0.98, -0.04, -0.24, -0.34, -0.24, 0.26], '#d89c4c');
      line(c, o.line * 0.7, '#8a5a24', -0.66, -0.17, -0.34, 0.2);
      line(c, o.line * 0.7, '#8a5a24', -0.66, 0.09, -0.36, -0.26);
      lumpy(c, -0.06, -0.04, 0.34, 0.37, 0.14, o.seed, 9);
      inked(c, o, '#fff6dc');
      lumpy(c, 0.24, -0.04, 0.24, 0.26, 0.14, o.seed + 1, 8);
      inked(c, o, pink);
      line(c, 0.12, '#6c4028', 0.14, 0.02, 0.5, 0.2);
      for (let i = 0; i < 6; i++) dot(c, -0.2 + hash(o.seed, i) * 0.5, -0.28 + hash(o.seed, i + 6) * 0.45, 0.035, 0.035, i % 2 ? '#d84a60' : '#4a9ab0');
      shine(c, o, -0.06, -0.04, 0.34, 0.37, '#fff');
      shine(c, o, 0, 0, 1.0, 0.62);
    },
  },
  townTree: {
    shape: [0, 1.02, 1.02],
    colour: '#6c9a45',
    icon: [0.42, 0],
    draw(c, o) {
      const [dark, mid, light] = pick([
        ['#5c8a3c', '#74a448', '#9cc25c'],
        ['#4f8250', '#66985c', '#8cb870'],
        ['#7c9038', '#9caa40', '#c4c658'],
        ['#b4682c', '#d48a30', '#eab04c'],
        ['#5c8a3c', '#74a448', '#9cc25c'],
      ], o.seed);
      lumpy(c, 0, 0, 1.04, 1.04, 0.2, o.seed, 15);
      inked(c, o, dark);
      const sway = Math.sin(o.t * 1.3 + o.seed) * 0.02;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + hash(o.seed, i);
        lumpy(c, Math.cos(a) * 0.52 + sway, Math.sin(a) * 0.52, 0.43, 0.43, 0.24, o.seed + i, 9);
        c.fillStyle = mid;
        c.fill();
        nib(c, o.line * 0.5, 'rgba(50,50,20,0.65)');
      }
      lumpy(c, o.lx * 0.14 + sway, o.ly * 0.14, 0.45, 0.45, 0.24, o.seed + 9, 10);
      c.fillStyle = mid;
      c.fill();
      for (let i = 0; i < 18; i++) {
        const a = i * 2.4 + o.seed, d = 0.82 * Math.sqrt((i + 0.5) / 18);
        dot(c, Math.cos(a) * d + o.lx * 0.12 + sway, Math.sin(a) * d + o.ly * 0.12, 0.11, 0.065, light, a);
      }
      shade(c, o, 0, 0, 1.02, 1.02);
    },
  },
  townGritter: {
    shape: [0, 1.2, 0.7],
    colour: '#e8671c',
    icon: [0.35, 0.12],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const orange = pick(['#ea681c', '#dc5a1a', '#f27a20'], o.seed);
      // Salt flung out behind.
      const n = hunt ? 22 : 10;
      for (let i = 0; i < n; i++) {
        const f = (hash(o.seed, i) + o.t * (hunt ? 1.6 : 0.7)) % 1;
        const a = Math.PI + (hash(o.seed, i + 40) - 0.5) * 1.9;
        const x = -1.12 + Math.cos(a) * f * 0.85, y = Math.sin(a) * f * 0.85;
        const s = 0.075 * (1 - f * 0.5);
        block(c, o, x, y, s, s, 0, '#fffaf0', 0.45);
      }
      tyres(c, o, 0.76, -0.62, 0.64, 0.22, 0.12);
      wash(c, o, -1.14, 0, 0.13, 0.22, '#5a5058');
      // The hopper, heaped with rock salt.
      shape(c, o, [-1.04, -0.5, -0.86, -0.66, 0.36, -0.66, 0.36, 0.66, -0.86, 0.66, -1.04, 0.5], orange);
      block(c, o, -0.34, 0, 0.6, 0.48, 0.1, '#8c4418', 0.8);
      lumpy(c, -0.34, 0, 0.52, 0.4, 0.2, o.seed, 13);
      inked(c, o, '#eed8c0', 0.7);
      for (let i = 0; i < 12; i++) dot(c, -0.34 + (hash(o.seed, i + 3) - 0.5) * 0.84, (hash(o.seed, i + 17) - 0.5) * 0.6, 0.05, 0.05, i % 2 ? '#fffdf6' : '#c89478', i);
      block(c, o, 0.68, 0, 0.3, 0.6, 0.18, orange);
      pane(c, o, 0.7, 0.5, 0.96, 0.44);
      glare(c, o, 0.82, 0.22, 0.14);
      for (const side of [-1, 1]) beacon(c, o, 0.48, side * 0.42, 0.1, '#f8b020', side > 0);
      // The plough blade.
      shape(c, o, [1.1, -0.82, 1.28, -0.78, 1.38, 0, 1.28, 0.78, 1.1, 0.82, 1.18, 0], '#c8ccd4');
      line(c, o.line, INK, 0.98, 0, 1.18, 0);
      shine(c, o, -0.2, 0, 1.0, 0.64);
    },
  },
  townBus: {
    shape: [0, 1.25, 0.56],
    colour: '#c23228',
    icon: [0.37, 0],
    draw(c, o) {
      const paint = pick(['#c63428', '#c63428', '#3e8a5c', '#3a68a8'], o.seed);
      tyres(c, o, 0.72, -0.74, 0.5, 0.22);
      for (const side of [-1, 1]) {
        line(c, o.line, INK, 1.06, side * 0.5, 1.26, side * 0.62);
        wash(c, o, 1.28, side * 0.63, 0.07, 0.09, '#3b3238');
      }
      block(c, o, 0, 0, 1.22, 0.54, 0.2, paint);
      // Upper deck windows, seen at a slant along both sides.
      for (let i = 0; i < 7; i++) {
        for (const side of [-1, 1]) patch(c, -0.9 + i * 0.3, side * 0.45, 0.11, 0.055, 0.02, GLASS);
      }
      block(c, o, -0.06, 0, 1.04, 0.35, 0.14, '#f2e8d0', 0.8);
      boxShade(c, o, -0.06, 0, 1.0, 0.33);
      for (const x of [-0.6, 0.3]) block(c, o, x, 0, 0.18, 0.18, 0.05, '#d4cab4', 0.6);
      block(c, o, -0.14, 0, 0.16, 0.22, 0.04, paint, 0.6);
      pane(c, o, 1.02, 0.46, 1.17, 0.42);
      lamps(c, o, -1.18, 0.38, '#ffb838');
      shine(c, o, 0, 0, 1.1, 0.5);
    },
  },
  townEngine: {
    shape: [0, 1.25, 0.68],
    colour: '#d8261c',
    icon: [0.34, -0.1],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const red = pick(['#da2a1e', '#c81e1c', '#e23820'], o.seed);
      tyres(c, o, 0.74, -0.76, 0.6, 0.22, 0.12);
      tyres(c, o, -0.3, -0.3, 0.6, 0.22, 0.12);
      block(c, o, -0.24, 0, 0.94, 0.62, 0.1, red);
      boxShade(c, o, -0.24, 0, 0.92, 0.6);
      block(c, o, 0.92, 0, 0.3, 0.62, 0.2, red);
      pane(c, o, 0.96, 0.52, 1.18, 0.46);
      glare(c, o, 1.07, 0.23, 0.15);
      for (const side of [-1, 1]) beacon(c, o, 0.72, side * 0.4, 0.11, '#3a84e0', side > 0);
      // Hose reels, then the ladder over everything.
      for (const x of [-0.82, -0.36]) {
        wash(c, o, x, 0.44, 0.15, 0.15, '#f0d8a0', 0, 0.6);
        dot(c, x, 0.44, 0.06, 0.06, '#8a5a24');
      }
      for (const y of [-0.3, 0.14]) {
        line(c, 0.11 + o.line * 1.4, INK, -1.3, y, 0.56, y);
        line(c, 0.11, '#dfe2e6', -1.3, y, 0.56, y);
      }
      for (let i = 0; i < 9; i++) line(c, 0.075, '#dfe2e6', -1.22 + i * 0.21, -0.3, -1.22 + i * 0.21, 0.14);
      // The hose, out at the front.
      line(c, 0.14 + o.line * 1.4, INK, 0.4, 0.5, 1.2, 0.95, 1.38, 0.4);
      line(c, 0.14, '#e8c060', 0.4, 0.5, 1.2, 0.95, 1.38, 0.4);
      block(c, o, 1.44, 0.34, 0.14, 0.09, 0.03, '#b8bcc4', 0.7);
      const n = hunt ? 16 : 3;
      for (let i = 0; i < n; i++) {
        const f = (hash(o.seed, i) + o.t * 1.8) % 1;
        const y = 0.34 + (hash(o.seed, i + 30) - 0.5) * f * 1.1;
        dot(c, 1.6 + f * (hunt ? 1.0 : 0.3), y, 0.06 + f * 0.07, 0.04 + f * 0.05, i % 3 ? '#8fd0ee' : '#e4f8ff');
      }
      shine(c, o, -0.2, 0, 1.0, 0.6);
    },
  },
  townBandstand: {
    shape: [0, 1.02, 1.02],
    colour: '#4e9484',
    icon: [0.43, 0],
    draw(c, o) {
      const roof = pick(['#4f9886', '#b4584c', '#5878a8'], o.seed);
      const turn = hash(o.seed, 1) * TAU;
      const corner = (i, r) => [Math.cos(turn + (i / 8) * TAU) * r, Math.sin(turn + (i / 8) * TAU) * r];
      const ring = (r) => Array.from({ length: 8 }, (_, i) => corner(i, r)).flat();
      shape(c, o, ring(1.08), '#d8c4a0');
      for (let i = 0; i < 8; i++) {
        const [x, y] = corner(i, 0.98);
        wash(c, o, x, y, 0.07, 0.07, '#f8f0dc', 0, 0.7);
      }
      shape(c, o, ring(0.88), roof);
      for (let i = 0; i < 8; i++) {
        const [ax, ay] = corner(i, 0.88), [bx, by] = corner(i + 1, 0.88);
        const lit = (ax + bx) * o.lx + (ay + by) * o.ly;
        fillShape(c, [0, 0, ax, ay, bx, by], lit > 0 ? `rgba(255,248,220,${0.12 + lit * 0.18})` : `rgba(60,20,40,${0.06 - lit * 0.16})`);
        line(c, o.line * 1.1, INK, 0, 0, ax, ay);
      }
      shape(c, o, ring(0.3), '#f4e8c8', 0.8);
      wash(c, o, 0, 0, 0.14, 0.14, '#e8b83c');
      shine(c, o, 0, 0, 0.2, 0.2, '#fff');
    },
  },
  townHouse: {
    shape: [0, 0.97, 0.86],
    colour: '#b9624a',
    icon: [0.42, 0],
    draw(c, o) {
      const [lit, dim] = pick([['#cc6e4c', '#a85038'], ['#7c8498', '#5c647a'], ['#a87858', '#865c42'], ['#d0884c', '#ac6a38'], ['#b45a5c', '#924044']], o.seed);
      // A back extension, on some.
      if (hash(o.seed, 2) < 0.55) {
        const side = hash(o.seed, 3) < 0.5 ? -1 : 1;
        block(c, o, -0.82, side * 0.36, 0.34, 0.34, 0.02, '#8c8690');
        patch(c, -0.9, side * 0.36, 0.13, 0.16, 0.02, GLASS);
      }
      // Two pitches, meeting at a ridge along the length.
      block(c, o, 0.06, 0, 0.9, 0.86, 0.03, lit);
      const far = o.ly > 0 ? -1 : 1;
      patch(c, 0.06, far * 0.43, 0.89, 0.43, 0, dim);
      for (let i = 1; i < 4; i++) {
        for (const side of [-1, 1]) line(c, o.line * 0.6, 'rgba(60,24,20,0.4)', -0.82, side * i * 0.21, 0.94, side * i * 0.21);
      }
      slab(c, 0.06, 0, 0.9, 0.86, 0.03);
      nib(c, o.line);
      line(c, 0.09 + o.line * 1.4, INK, -0.84, 0, 0.96, 0);
      line(c, 0.09, '#e0cdb0', -0.84, 0, 0.96, 0);
      if (hash(o.seed, 4) < 0.6) {
        block(c, o, 0.14, -far * 0.46, 0.2, 0.2, 0.03, '#f4ead4', 0.8);
        patch(c, 0.14, -far * 0.46, 0.13, 0.13, 0, GLASS);
      }
      const chimneys = hash(o.seed, 5) < 0.5 ? [-0.6] : [-0.6, 0.72];
      for (const x of chimneys) {
        patch(c, x - o.lx * 0.2, -o.ly * 0.2, 0.17, 0.14, 0, 'rgba(60,20,30,0.3)');
        block(c, o, x, 0, 0.17, 0.14, 0.02, '#c4785c');
        for (const dx of [-0.07, 0.07]) wash(c, o, x + dx, 0, 0.05, 0.05, '#4a3430', 0, 0.6);
      }
      // Smoke from the first.
      for (let i = 0; i < 3; i++) {
        const f = (o.t * 0.25 + i / 3 + hash(o.seed, 6)) % 1;
        dot(c, -0.6 + f * 0.6, -f * 0.45, 0.08 + f * 0.14, 0.08 + f * 0.12, `rgba(255,250,240,${0.6 * (1 - f)})`);
      }
    },
  },
  townCrane: {
    shape: [0, 1.05, 0.8],
    colour: '#eab51c',
    icon: [0.31, -0.3],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const yellow = pick(['#f0ba1e', '#e8a818', '#f4c62a'], o.seed);
      for (const side of [-1, 1]) {
        block(c, o, -0.1, side * 0.66, 0.92, 0.22, 0.2, '#4a3f46');
        const roll = (o.phase * 0.08) % 0.22;
        for (let i = 0; i < 8; i++) line(c, o.line, '#a89ca0', -0.9 + i * 0.22 + roll, side * 0.5, -0.9 + i * 0.22 + roll, side * 0.82);
      }
      wash(c, o, -0.24, 0, 0.6, 0.6, yellow);
      shade(c, o, -0.24, 0, 0.6, 0.6);
      block(c, o, -0.82, 0, 0.22, 0.46, 0.06, '#6c6470');
      for (const y of [-0.3, 0, 0.3]) fillShape(c, [-1.02, y - 0.08, -0.94, y - 0.08, -0.62, y + 0.12, -0.7, y + 0.12], '#f4c62a');
      block(c, o, 0.02, -0.33, 0.3, 0.22, 0.07, yellow);
      block(c, o, 0.13, -0.33, 0.15, 0.16, 0.04, GLASS, 0.7);
      eye(c, 0.14, -0.41, 0.085, prowl(o));
      eye(c, 0.14, -0.24, 0.085, prowl(o));
      // The lattice jib, and the ball swinging from its end.
      const swing = Math.sin(o.t * (hunt ? 7 : 1.6) + o.seed) * (hunt ? 0.5 : 0.18);
      const bx = 1.5, by = swing;
      line(c, o.line * 1.4, INK, 1.52, 0.05, bx + 0.06, by * 0.5, bx, by);
      fillShape(c, [-0.2, -0.04, 1.56, -0.02, 1.56, 0.12, -0.2, 0.3], yellow);
      for (const [y0, y1] of [[-0.05, -0.02], [0.31, 0.12]]) line(c, o.line * 1.5, INK, -0.2, y0, 1.56, y1);
      for (let i = 0; i < 7; i++) {
        const x = -0.12 + i * 0.24;
        line(c, o.line, INK, x, i % 2 ? 0.28 - i * 0.022 : -0.03, x + 0.24, i % 2 ? -0.03 : 0.26 - i * 0.022);
      }
      wash(c, o, bx, by, 0.3, 0.3, '#574e5c');
      shade(c, o, bx, by, 0.3, 0.3);
      shine(c, o, bx, by, 0.3, 0.3);
      beacon(c, o, -0.5, 0, 0.11, '#f07a1c');
    },
  },
  townHall: {
    shape: [0, 0.96, 0.96],
    colour: '#d8b878',
    icon: [0.38, 0],
    draw(c, o) {
      const stone = '#ecd6a4', slate = '#6c7c94', slateDim = '#54627a';
      const far = o.ly > 0 ? -1 : 1;
      // The main range with two wings reaching forward, under slate roofs inside a stone parapet.
      shape(c, o, [-0.98, -0.98, 0.92, -0.98, 0.92, -0.46, 0.24, -0.46, 0.24, 0.46, 0.92, 0.46, 0.92, 0.98, -0.98, 0.98], stone);
      patch(c, -0.4, 0, 0.45, 0.86, 0.02, slate);
      for (const side of [-1, 1]) {
        patch(c, 0.2, side * 0.72, 0.62, 0.17, 0.02, side === far ? slateDim : slate);
        line(c, o.line * 1.2, '#e8dcc0', -0.4, side * 0.72, 0.82, side * 0.72);
        for (const x of [0.16, 0.6]) {
          block(c, o, x, side * 0.72, 0.08, 0.09, 0.02, '#c4785c', 0.6);
        }
      }
      patch(c, o.lx > 0 ? -0.63 : -0.17, 0, 0.22, 0.86, 0, slateDim);
      line(c, o.line * 1.2, '#e8dcc0', -0.4, -0.72, -0.4, 0.72);
      for (let i = -3; i <= 3; i++) if (i) patch(c, -0.93, i * 0.24, 0.035, 0.07, 0.01, GLASS);
      // The portico: columns and steps at the front of the courtyard.
      for (let i = 0; i < 3; i++) block(c, o, 0.5 + i * 0.16, 0, 0.09, 0.42 - i * 0.02, 0.01, '#f4e6c4', 0.6);
      for (let i = -2; i <= 2; i++) wash(c, o, 0.38, i * 0.17, 0.065, 0.065, '#fff6dc', 0, 0.7);
      // The clock tower.
      patch(c, -0.2 - o.lx * 0.22, -o.ly * 0.22, 0.46, 0.46, 0.06, 'rgba(50,20,40,0.32)');
      block(c, o, -0.2, 0, 0.45, 0.45, 0.04, stone);
      for (const dx of [-0.37, 0.37]) for (const dy of [-0.37, 0.37]) wash(c, o, -0.2 + dx, dy, 0.1, 0.1, '#5c9c8c', 0, 0.8);
      wash(c, o, -0.2, 0, 0.36, 0.36, '#e8b83c');
      wash(c, o, -0.2, 0, 0.29, 0.29, '#fdf8e8', 0, 0.7);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        line(c, 0.028, INK, -0.2 + Math.cos(a) * 0.21, Math.sin(a) * 0.21, -0.2 + Math.cos(a) * 0.26, Math.sin(a) * 0.26);
      }
      const minute = o.t * 0.5 + o.seed, hour = minute / 12 + o.seed;
      line(c, 0.05, INK, -0.2, 0, -0.2 + Math.cos(minute) * 0.23, Math.sin(minute) * 0.23);
      line(c, 0.07, INK, -0.2, 0, -0.2 + Math.cos(hour) * 0.15, Math.sin(hour) * 0.15);
      dot(c, -0.2, 0, 0.05, 0.05, '#c83a30');
      // A flag on the roof.
      const flap = Math.sin(o.t * 4 + o.seed) * 0.07;
      line(c, o.line * 1.2, INK, -0.82, -0.7, -0.6, -0.7);
      shape(c, o, [-0.82, -0.72, -1.14, -0.82 + flap, -1.08, -0.62 + flap, -1.16, -0.46 + flap, -0.82, -0.52], '#d8362c', 0.7);
    },
  },
  townSalt: {
    shape: [0, 0.98, 0.96],
    colour: '#e8d4c0',
    icon: [0.4, 0],
    draw(c, o) {
      lumpy(c, 0, 0, 1.02, 0.98, 0.16, o.seed, 13);
      inked(c, o, pick(['#d8a888', '#cc9c84', '#e0b490'], o.seed));
      lumpy(c, o.lx * 0.08, o.ly * 0.08, 0.76, 0.74, 0.22, o.seed + 1, 11);
      c.fillStyle = '#eed6c2';
      c.fill();
      lumpy(c, o.lx * 0.18, o.ly * 0.18, 0.45, 0.42, 0.26, o.seed + 2, 9);
      c.fillStyle = '#fbf0e6';
      c.fill();
      shade(c, o, 0, 0, 1, 0.96);
      // Sharp crystals.
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + o.seed, d = 0.78 * Math.sqrt((i + 0.5) / 9);
        const x = Math.cos(a) * d, y = Math.sin(a) * d, s = 0.1 + hash(o.seed, i) * 0.07, k = hash(o.seed, i + 20) * 3;
        const cs = Math.cos(k) * s, sn = Math.sin(k) * s;
        shape(c, o, [x + cs, y + sn, x - sn * 0.8, y + cs * 0.8, x - cs, y - sn, x + sn * 0.8, y - cs * 0.8], '#fffdfa', 0.55);
      }
      // The shovel left standing in it.
      line(c, 0.13 + o.line * 1.4, INK, 0.1, 0.1, 1.0, 0.78);
      line(c, 0.13, '#a8763c', 0.1, 0.1, 1.0, 0.78);
      line(c, 0.11, INK, 0.9, 0.92, 1.12, 0.64);
      shape(c, o, [0.24, 0.02, 0.02, 0.24, -0.34, -0.04, -0.04, -0.34], '#7c8090');
    },
  },
};

// ---------------------------------------------------------------- ground
// Paving under the feet, then drains and painted lines, then carriageways, then whole streets and
// parks, then the lie of the town. Flat and pale throughout.

const TARMAC = 'rgba(146,136,156,0.5)';
const KERB = 'rgba(250,240,220,0.75)';
const PAINT = 'rgba(255,252,238,0.78)';
const YELLOW = 'rgba(232,176,48,0.6)';

function rect(c, x, y, w, h, colour) {
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
}

// Flagstones, with a court of cobbles or bricks here and there.
function paving(c, box, size) {
  const half = size / 2;
  eachCell(box, size, 0.1, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 0, n);
    const kind = rand(0);
    if (kind < 0.14) {
      // Cobbles in staggered rows.
      rect(c, x, y, size, size, 'rgba(172,128,120,0.12)');
      for (const [tone, colour] of [[0, 'rgba(206,166,148,0.38)'], [1, 'rgba(186,152,148,0.3)']]) {
        c.beginPath();
        for (let row = 0; row < 6; row++) {
          for (let col = 0; col < 6; col++) {
            if ((row + col * 2) % 2 !== tone) continue;
            blot(c, x + ((col + (row % 2) * 0.5 + 0.25) * size) / 6, y + ((row + 0.5) * size) / 6, size * 0.066, size * 0.05);
          }
        }
        c.fillStyle = colour;
        c.fill();
      }
      return;
    }
    if (kind < 0.24) {
      // Herringbone brick.
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          const flat = (i + j) % 2;
          for (let k = 0; k < 2; k++) {
            const s = size / 4;
            rect(c, x + i * s + (flat ? 0 : (k * s) / 2) + s * 0.03, y + j * s + (flat ? (k * s) / 2 : 0) + s * 0.03,
              flat ? s * 0.94 : s * 0.44, flat ? s * 0.44 : s * 0.94, k ? 'rgba(198,128,96,0.3)' : 'rgba(208,150,108,0.3)');
          }
        }
      }
      return;
    }
    for (let i = 0; i < 4; i++) {
      const tone = rand(i + 2);
      if (tone < 0.6) rect(c, x + (i % 2) * half, y + (i >> 1) * half, half, half, tone < 0.3 ? 'rgba(255,244,218,0.32)' : 'rgba(180,142,112,0.13)');
    }
    // Joints.
    const j = size * 0.012;
    for (const at of [0, half]) {
      rect(c, x, y + at, size, j, 'rgba(150,112,88,0.3)');
      rect(c, x + at, y, j, size, 'rgba(150,112,88,0.3)');
    }
    if (kind > 0.93) {
      c.beginPath();
      for (let i = 0; i < 14; i++) blot(c, x + rand(i + 10) * size, y + rand(i + 30) * size, size * 0.014, size * 0.011, i);
      c.fillStyle = 'rgba(120,96,100,0.32)';
      c.fill();
    }
  });
}

// Drain covers, manholes, gutters with their yellow lines, fallen leaves and chewing gum.
function fittings(c, box, size) {
  eachCell(box, size, 0.4, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 1, n);
    const px = x + size * (0.2 + rand(1) * 0.6), py = y + size * (0.2 + rand(2) * 0.6);
    const what = rand(0);
    if (what < 0.2) {
      // A round manhole.
      const r = size * 0.09;
      fillBlot(c, px, py, r * 1.14, r * 1.14, 0, 'rgba(252,240,216,0.6)');
      fillBlot(c, px, py, r, r, 0, 'rgba(128,112,128,0.45)');
      c.beginPath();
      c.arc(px, py, r * 0.62, 0, TAU);
      for (let i = -2; i <= 2; i++) {
        c.moveTo(px - r * 0.45, py + i * r * 0.2);
        c.lineTo(px + r * 0.45, py + i * r * 0.2);
      }
      c.strokeStyle = 'rgba(92,76,96,0.4)';
      c.lineWidth = r * 0.08;
      c.stroke();
    } else if (what < 0.38) {
      // A drain grating.
      const w = size * 0.13, h = size * 0.09;
      rect(c, px - w / 2, py - h / 2, w, h, 'rgba(124,108,124,0.45)');
      for (let i = 0; i < 5; i++) rect(c, px - w * 0.4 + i * w * 0.19, py - h * 0.36, w * 0.07, h * 0.72, 'rgba(70,52,70,0.4)');
    } else if (what < 0.56) {
      // Double yellow lines along a gutter.
      const flat = rand(3) > 0.5;
      const l = size * (0.5 + rand(4) * 0.3);
      for (const [off, w, colour] of [[-0.03, 0.02, YELLOW], [0.01, 0.02, YELLOW], [0.06, 0.035, KERB]]) {
        if (flat) rect(c, px - l / 2, py + off * size, l, w * size, colour);
        else rect(c, px + off * size, py - l / 2, w * size, l, colour);
      }
    }
    if (rand(5) < 0.45) {
      c.beginPath();
      const lx = x + rand(6) * size, ly = y + rand(7) * size;
      for (let i = 0; i < 9; i++) blot(c, lx + (rand(i + 8) - 0.5) * size * 0.3, ly + (rand(i + 18) - 0.5) * size * 0.3, size * 0.022, size * 0.012, rand(i + 28) * 3);
      c.fillStyle = rand(40) > 0.5 ? 'rgba(204,134,56,0.45)' : 'rgba(136,150,70,0.45)';
      c.fill();
    }
  });
}

// Lanes with centre dashes and zebra crossings, running unbroken on every other line, and planted
// squares between them.
function carriageway(c, box, size) {
  const w = size * 0.2;
  eachCell(box, size, 0.3, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 2, n);
    if (rand(0) < 0.14) {
      // A little green with a bed of flowers.
      const px = x + size * 0.5, py = y + size * 0.5, r = size * (0.18 + rand(1) * 0.1);
      fillBlot(c, px, py, r * 1.08, r * 0.9, rand(2) * 3, KERB);
      fillBlot(c, px, py, r, r * 0.83, rand(2) * 3, 'rgba(164,192,108,0.7)');
      fillBlot(c, px, py, r * 0.3, r * 0.24, 0, 'rgba(176,128,92,0.5)');
      c.beginPath();
      for (let i = 0; i < 12; i++) blot(c, px + (rand(i + 5) - 0.5) * r * 0.45, py + (rand(i + 17) - 0.5) * r * 0.36, r * 0.035, r * 0.035);
      c.fillStyle = rand(3) > 0.5 ? 'rgba(232,108,120,0.7)' : 'rgba(250,206,72,0.8)';
      c.fill();
    }
    for (const flat of [true, false]) {
      if ((flat ? iy : ix) % 2) continue;
      const bar = (along, across, l, t, colour) => (flat
        ? rect(c, x + along, y - w / 2 + across, l, t, colour)
        : rect(c, x - w / 2 + across, y + along, t, l, colour));
      bar(0, 0, size, w, TARMAC);
      // Kerbs stop short of the corners, so that junctions stay open.
      bar(w * 0.6, -w * 0.1, size - w * 1.2, w * 0.1, KERB);
      bar(w * 0.6, w, size - w * 1.2, w * 0.1, KERB);
      for (let i = 1; i < 5; i++) bar(i * (size / 6), w * 0.485, size / 12, w * 0.03, PAINT);
      if (rand(flat ? 30 : 31) < 0.4) {
        const z = size * (0.25 + rand(flat ? 32 : 33) * 0.45);
        for (let i = 0; i < 5; i++) bar(z, w * (0.04 + i * 0.2), size * 0.08, w * 0.11, PAINT);
      }
    }
  });
}

// The street grid: roads between blocks, a roundabout at some junctions, and parks and car parks.
function streets(c, box, size) {
  const w = size * 0.11;
  eachCell(box, size, 0.3, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 3, n);
    const inset = w / 2 + size * 0.04;
    const inner = size - inset * 2;
    const what = rand(0);
    if (what < 0.22) {
      // A park, with a winding path and a duck pond.
      rect(c, x + inset, y + inset, inner, inner, 'rgba(166,194,110,0.65)');
      c.beginPath();
      c.moveTo(x + inset, y + size * 0.3);
      c.bezierCurveTo(x + size * 0.45, y + size * 0.2, x + size * 0.5, y + size * 0.85, x + size - inset, y + size * 0.7);
      c.strokeStyle = 'rgba(244,228,192,0.85)';
      c.lineWidth = size * 0.035;
      c.stroke();
      fillBlot(c, x + size * 0.67, y + size * 0.34, size * 0.15, size * 0.11, rand(1), 'rgba(130,188,208,0.7)');
      c.beginPath();
      for (let i = 0; i < 16; i++) blot(c, x + inset + rand(i + 2) * inner, y + inset + rand(i + 20) * inner, size * 0.028, size * 0.028);
      c.fillStyle = 'rgba(122,162,84,0.4)';
      c.fill();
    } else if (what < 0.34) {
      // A car park's bays.
      rect(c, x + inset, y + inset, inner, inner, 'rgba(146,136,156,0.3)');
      for (let row = 0; row < 3; row++) {
        const by = y + inset + inner * (0.08 + row * 0.33);
        for (let i = 0; i <= 9; i++) rect(c, x + inset + inner * (0.05 + i * 0.1), by, size * 0.008, inner * 0.18, PAINT);
      }
    } else if (what < 0.62) {
      // Terraces: pale footprints of roofs.
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j < 5; j++) {
          const colour = ['rgba(206,128,96,0.34)', 'rgba(138,146,166,0.32)', 'rgba(216,162,100,0.34)'][Math.floor(rand(i * 5 + j + 2) * 3)];
          rect(c, x + inset + inner * (0.03 + j * 0.195), y + inset + inner * (0.08 + i * 0.56), inner * 0.17, inner * 0.28, colour);
        }
      }
    }
    // The roads along this block's top and left.
    rect(c, x - w / 2, y - w / 2, size + w, w, TARMAC);
    rect(c, x - w / 2, y + w / 2, w, size - w, TARMAC);
    for (let i = 1; i < 8; i++) {
      rect(c, x + (i / 8) * size, y - w * 0.04, size / 16, w * 0.08, PAINT);
      rect(c, x - w * 0.04, y + (i / 8) * size, w * 0.08, size / 16, PAINT);
    }
    for (let i = 0; i < 5; i++) {
      rect(c, x + w * 0.66, y - w / 2 + w * (0.06 + i * 0.19), w * 0.42, w * 0.1, PAINT);
      rect(c, x - w / 2 + w * (0.06 + i * 0.19), y + w * 0.66, w * 0.1, w * 0.42, PAINT);
    }
    if (rand(30) < 0.28) {
      // A roundabout.
      fillBlot(c, x, y, w * 1.25, w * 1.25, 0, 'rgba(176,166,184,0.9)');
      fillBlot(c, x, y, w * 0.66, w * 0.66, 0, KERB);
      fillBlot(c, x, y, w * 0.54, w * 0.54, 0, 'rgba(160,190,104,0.95)');
      fillBlot(c, x, y, w * 0.2, w * 0.2, 0, rand(31) > 0.5 ? 'rgba(232,108,120,0.8)' : 'rgba(250,206,72,0.85)');
    }
  });
}

// The lie of the town: a river, the railway, the market squares and the commons.
function districts(c, box, size) {
  eachCell(box, size, 0.6, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 4, n);
    const px = x + size * (0.3 + rand(1) * 0.4), py = y + size * (0.3 + rand(2) * 0.4);
    const what = rand(0);
    if (what < 0.3) {
      lumpyGround(c, px, py, size * (0.22 + rand(3) * 0.1), rand, 'rgba(162,190,108,0.45)');
      c.beginPath();
      for (let i = 0; i < 20; i++) blot(c, px + (rand(i + 20) - 0.5) * size * 0.3, py + (rand(i + 40) - 0.5) * size * 0.3, size * 0.012, size * 0.012);
      c.fillStyle = 'rgba(112,152,80,0.4)';
      c.fill();
    } else if (what < 0.45) {
      // A square, set in rings.
      for (const [r, colour] of [[0.24, 'rgba(206,160,136,0.3)'], [0.17, 'rgba(250,234,204,0.45)'], [0.1, 'rgba(206,160,136,0.3)'], [0.035, 'rgba(130,188,208,0.7)']]) {
        fillBlot(c, px, py, size * r, size * r, 0, colour);
      }
    }
    // The river runs across every third row of cells; the railway up every fourth column.
    if (((iy % 3) + 3) % 3 === 0) {
      for (const [width, colour] of [[0.2, 'rgba(244,230,196,0.7)'], [0.16, 'rgba(134,188,208,0.65)'], [0.05, 'rgba(186,222,232,0.5)']]) {
        c.beginPath();
        c.moveTo(x - size * 0.01, y + size * 0.5);
        c.bezierCurveTo(x + size * 0.33, y + size * 0.72, x + size * 0.66, y + size * 0.28, x + size * 1.01, y + size * 0.5);
        c.strokeStyle = colour;
        c.lineWidth = size * width;
        c.stroke();
      }
    }
    if (((ix % 4) + 4) % 4 === 1) {
      const rx = x + size * 0.82;
      rect(c, rx - size * 0.028, y, size * 0.056, size, 'rgba(168,136,120,0.45)');
      for (let i = 0; i < 24; i++) rect(c, rx - size * 0.022, y + (i / 24) * size, size * 0.044, size * 0.008, 'rgba(116,82,62,0.4)');
      for (const off of [-0.012, 0.009]) rect(c, rx + size * off, y, size * 0.004, size, 'rgba(90,80,100,0.5)');
    }
  });
}

function lumpyGround(c, x, y, r, rand, colour) {
  c.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const k = r * (0.75 + rand(i + 4) * 0.5);
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
  c.fillStyle = colour;
  c.fill();
}

// Scraps of paper and the odd leaf blown across the street, in screen pixels.
function ambience(c, { width, height, time, still }) {
  const t = still ? 0 : time;
  for (const [n, colour] of [[0, 'rgba(255,252,240,0.55)'], [1, 'rgba(214,132,60,0.4)']]) {
    c.fillStyle = colour;
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const k = i + n * 6;
      const x = (((hash(k, 1) * width + t * (14 + hash(k, 2) * 18)) % width) + width) % width;
      const y = (((hash(k, 3) * height + t * (4 + hash(k, 4) * 5) + Math.sin(t * 1.3 + k) * 16) % height) + height) % height;
      blot(c, x, y, 2.6, 0.8 + Math.abs(Math.sin(t * 3 + k)) * 1.6, t * 1.7 + k);
    }
    c.fill();
  }
}

export default {
  art,
  ground: {
    base: '#e6cfae',
    shadow: 'rgba(96,56,76,0.27)',
    dust: '#f6e8cc',
    mottle: ['rgba(255,240,206,0.15)', 'rgba(188,132,118,0.09)'],
    layers: [[409600, districts], [102400, streets], [25600, carriageway], [6400, fittings], [1600, paving]],
  },
  accent: '#b4483a',
  ambience,
};
