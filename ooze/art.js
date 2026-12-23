// Every drawing in Ooze, in the manner of a hand-tinted natural history plate: a flat wash, one soft
// shade, one highlight and a sepia ink line that swells on one side.
//
// A kind is drawn around (0, 0) with radius 1, facing +x. The caller has already scaled and rotated.
//   drawKind(ctx, kind, o)   o = { seed, t, phase, mood, line, lx, ly, look, dx, dy }
//     line    ink width in drawing units           lx, ly  unit vector towards the light
//     phase   gait cycle in radians                look    direction of the player (hunters on the prowl)
//     dx, dy  one screen pixel-ish step, unused by most

const TAU = Math.PI * 2;
export const INK = '#3a2718';
const SHADE = 'rgba(70,28,34,0.24)';
const SHINE = 'rgba(255,250,228,0.55)';

// A repeatable number in [0, 1) for a thing and a slot.
export const hash = (seed, n = 0) => {
  const s = Math.sin(seed * 127.1 + n * 311.7 + 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const pick = (list, seed) => list[Math.floor(hash(seed, 9) * list.length)];

// Where each kind's body lies, for its shadow and rim: [centre x, half length, half width].
export const SHAPE = {
  spore: [0, 1, 1], crumb: [0, 1, 0.9], aphid: [-0.05, 1, 0.72], seed: [0, 1.08, 0.66], ant: [0, 1.12, 0.62],
  berry: [0, 1, 1], ladybird: [0, 1.02, 0.9], beetle: [0.02, 1.08, 0.78], mushroom: [0, 1, 1], snail: [-0.05, 1.15, 0.8],
  strawberry: [0, 1.05, 0.9], mouse: [0, 1.08, 0.72], frog: [-0.05, 1.05, 0.9], apple: [0, 1, 0.97], robin: [-0.05, 1.12, 0.76],
  pumpkin: [0, 1.04, 1.04], cat: [0, 1.12, 0.7], glob: [0, 1, 1],
};

// The flat colour of each kind, used when it is only a few pixels wide.
export const COLOUR = {
  spore: '#efe9d2', crumb: '#d89c48', aphid: '#a7c96a', seed: '#57463a', ant: '#7c3a28', berry: '#4f62a8',
  ladybird: '#d23c2a', beetle: '#20503f', mushroom: '#c4503a', snail: '#b98455', strawberry: '#d63a32', mouse: '#97877a',
  frog: '#649a3c', apple: '#bb3d30', robin: '#80603f', pumpkin: '#df7b24', cat: '#d9893a', glob: '#ffd614',
};

// ---------------------------------------------------------------- primitives

function oval(c, x, y, rx, ry, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU);
}

function dot(c, x, y, rx, ry, fill, rot = 0) {
  oval(c, x, y, rx, ry, rot);
  c.fillStyle = fill;
  c.fill();
}

// Stroke the current path with a slanted nib, so that the line is heavier in places.
export function nib(c, width, colour = INK) {
  c.save();
  c.lineWidth = width * 0.78;
  c.strokeStyle = colour;
  c.lineJoin = 'round';
  c.rotate(-0.8);
  c.scale(1, 1.65);
  c.stroke();
  c.restore();
}

function inked(c, o, fill, weight = 1, ink) {
  c.fillStyle = fill;
  c.fill();
  nib(c, o.line * weight, ink);
}

function wash(c, o, x, y, rx, ry, fill, rot = 0, weight = 1) {
  oval(c, x, y, rx, ry, rot);
  inked(c, o, fill, weight);
}

// The soft shade: a crescent on the side away from the light.
function shade(c, o, x, y, rx, ry, rot = 0) {
  const away = Math.atan2(-o.ly, -o.lx) - rot;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const ex = Math.cos(away) * rx * 0.3, ey = Math.sin(away) * ry * 0.3;
  c.beginPath();
  c.ellipse(x, y, rx * 0.93, ry * 0.93, rot, away - 1.5, away + 1.5);
  const a = away - 1.5, qx = Math.cos(a) * rx * 0.93, qy = Math.sin(a) * ry * 0.93;
  c.quadraticCurveTo(x + ex * cos - ey * sin, y + ex * sin + ey * cos, x + qx * cos - qy * sin, y + qx * sin + qy * cos);
  c.fillStyle = SHADE;
  c.fill();
}

function shine(c, o, x, y, rx, ry, fill = SHINE) {
  dot(c, x + o.lx * rx * 0.52, y + o.ly * ry * 0.52, rx * 0.26, ry * 0.15, fill, Math.atan2(o.lx, -o.ly));
}

// A wash of a slightly irregular round shape.
function lumpy(c, x, y, rx, ry, wobble, seed, n = 11) {
  const point = (i) => {
    const a = (i / n) * TAU;
    const k = 1 + (hash(seed, i % n) - 0.5) * wobble;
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

function line(c, width, colour, x0, y0, x1, y1, x2, y2) {
  c.beginPath();
  c.moveTo(x0, y0);
  if (x2 === undefined) c.lineTo(x1, y1);
  else c.quadraticCurveTo(x1, y1, x2, y2);
  c.lineWidth = width;
  c.strokeStyle = colour;
  c.lineCap = 'round';
  c.stroke();
}

// A jointed leg: hip, knee, foot.
function leg(c, width, colour, hx, hy, kx, ky, fx, fy) {
  c.beginPath();
  c.moveTo(hx, hy);
  c.lineTo(kx, ky);
  c.lineTo(fx, fy);
  c.lineWidth = width;
  c.strokeStyle = colour;
  c.lineCap = c.lineJoin = 'round';
  c.stroke();
}

// Six legs walking in two tripods.
function sixLegs(c, o, width, colour, spread, reach) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const step = Math.sin(o.phase + i * Math.PI + (side > 0 ? Math.PI : 0)) * 0.16;
      const x = 0.34 - i * 0.34;
      const fan = (1 - i) * reach;
      leg(c, width, colour, x, side * 0.15, x + fan * 0.55 + step * 0.5, side * spread * 0.82, x + fan + step, side * spread * (i === 1 ? 1.08 : 0.98));
    }
  }
}

function eye(c, x, y, r, look, white = '#fff8e4') {
  dot(c, x, y, r, r, white);
  nib(c, r * 0.3);
  const lx = look === undefined ? 0.25 : Math.cos(look) * 0.38;
  const ly = look === undefined ? 0 : Math.sin(look) * 0.38;
  dot(c, x + lx * r, y + ly * r, r * 0.58, r * 0.58, '#1d120c');
  dot(c, x + lx * r - r * 0.2, y + ly * r - r * 0.2, r * 0.17, r * 0.17, '#fff');
}

const prowl = (o) => (o.mood === 'hunt' ? o.look : undefined);

// ---------------------------------------------------------------- kinds

const KIND_ART = {
  spore(c, o) {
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

  crumb(c, o) {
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

  aphid(c, o) {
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

  seed(c, o) {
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

  ant(c, o) {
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

  berry(c, o) {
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

  ladybird(c, o) {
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

  beetle(c, o) {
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

  mushroom(c, o) {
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

  snail(c, o) {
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

  strawberry(c, o) {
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

  mouse(c, o) {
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

  frog(c, o) {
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

  apple(c, o) {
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

  robin(c, o) {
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

  pumpkin(c, o) {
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

  cat(c, o) {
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
};

export function drawKind(c, kind, o) {
  KIND_ART[kind](c, o);
}

// Ready-made options for a still drawing: `heading` sets where the light falls from.
export function pose(o, { seed = 1, t = 0, phase = 0, mood = 'idle', px = 30, heading = 0, look = 0 } = {}) {
  const cos = Math.cos(heading), sin = Math.sin(heading);
  o.seed = seed;
  o.t = t;
  o.phase = phase;
  o.mood = mood;
  o.line = Math.min(3.2, Math.max(0.9, px * 0.065)) / px;
  o.lx = cos * -0.6 + sin * -0.8;
  o.ly = -sin * -0.6 + cos * -0.8;
  o.look = look - heading;
  return o;
}

// A small drawing of one kind for a list, on its own canvas.
export function icon(kind, size = 34) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(size * ratio);
  canvas.style.width = canvas.style.height = `${size}px`;
  const c = canvas.getContext('2d');
  // Kinds with long tails or trails need more room, and are shifted to stay in the middle.
  const [fit, offset] = { snail: [0.27, 0.5], mouse: [0.28, 0.5], cat: [0.3, 0.3], robin: [0.34, 0.05], ant: [0.34, 0], aphid: [0.37, 0], beetle: [0.35, -0.1], frog: [0.37, 0], ladybird: [0.38, -0.05], spore: [0.36, 0], strawberry: [0.4, 0], glob: [0.4, 0] }[kind] ?? [0.41, 0];
  const px = size * fit;
  const heading = -0.55;
  c.scale(ratio, ratio);
  c.translate(size / 2, size / 2);
  c.rotate(heading);
  c.scale(px, px);
  c.translate(offset, 0);
  drawKind(c, kind, pose({}, { seed: 3, px, heading }));
  return canvas;
}

// ---------------------------------------------------------------- the slime

const RIM = 44;
const rimX = new Float64Array(RIM);
const rimY = new Float64Array(RIM);
const angleBetween = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// s = { r, t, px, vx, vy, aimX, aimY, ripple, pucker, grey }, drawn around (0, 0) in world units.
// `ripple` and `pucker` run from 0 to 1.
export function drawSlime(c, { r, t, px, vx = 0, vy = 0, aimX = 1, aimY = 0, ripple = 0, pucker = 0 }) {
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
  c.scale(1 + speed * 0.12, 1 - speed * 0.07);
  c.rotate(-heading);

  outline();
  c.fillStyle = '#ffd60a';
  c.fill();
  c.save();
  c.clip();
  // Shade low and to the right, a pale wash high and to the left.
  dot(c, 0, 0, r * 1.5, r * 1.5, 'rgba(240,160,0,0.34)');
  dot(c, -r * 0.2, -r * 0.24, r * 0.98, r * 0.96, '#ffdc14');
  dot(c, -r * 0.3, -r * 0.36, r * 0.56, r * 0.5, '#ffe948');
  c.restore();

  // Veins running out from the middle, forking once.
  c.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.7 + Math.sin(t * 0.6 + i) * 0.18;
    const mx = Math.cos(a + 0.3) * r * 0.42, my = Math.sin(a + 0.3) * r * 0.42;
    const ex = Math.cos(a) * r * 0.76, ey = Math.sin(a) * r * 0.76;
    line(c, r * 0.06, 'rgba(212,142,0,0.75)', 0, 0, mx, my, ex, ey);
    line(c, r * 0.035, 'rgba(212,142,0,0.7)', mx * 0.95, my * 0.95, Math.cos(a + 0.45) * r * 0.62, Math.sin(a + 0.45) * r * 0.62, Math.cos(a + 0.5) * r * 0.8, Math.sin(a + 0.5) * r * 0.8);
  }
  dot(c, -r * 0.42, -r * 0.5, r * 0.25, r * 0.13, 'rgba(255,253,225,0.95)', -0.7);
  dot(c, -r * 0.62, -r * 0.24, r * 0.07, r * 0.07, 'rgba(255,253,225,0.9)');

  outline();
  nib(c, ink, '#83560a');

  // Two small eyes, looking where it is going.
  const ex = aimX * r * 0.3, ey = aimY * r * 0.3;
  const blink = Math.sin(t * 0.9) > 0.995 ? 0.15 : 1;
  for (const side of [-1, 1]) {
    const x = ex - aimY * side * r * 0.24, y = ey + aimX * side * r * 0.24;
    dot(c, x, y, r * 0.155, r * 0.165 * blink, '#2c1a0c');
    dot(c, x + aimX * r * 0.035 - r * 0.045, y + aimY * r * 0.035 - r * 0.055 * blink, r * 0.05, r * 0.05 * blink, '#fff');
  }
  c.restore();
}

// A squirted droplet, around (0, 0).
export function drawGlob(c, r, px, seed, t) {
  lumpy(c, 0, 0, r, r, 0.22 + Math.sin(t * 5 + seed) * 0.06, seed, 8);
  c.fillStyle = '#ffd60a';
  c.fill();
  nib(c, (Math.min(2.2, Math.max(1, px * 0.12)) / px) * r, '#9a6a08');
  dot(c, -r * 0.3, -r * 0.34, r * 0.28, r * 0.18, '#fff6a8', -0.7);
}
