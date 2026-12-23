// The Pond's drawings: everything that floats, paddles and lurks, and the water under it.
import {
  INK, TAU, blot, cellRandom, dot, eachCell, eye, fillBlot, hash, inked, leg, line, lumpy, nib, oval,
  pick, prowl, shade, shine, sixLegs, wash,
} from '../paint.js';

// A limb or tail with an ink edge: the same path stroked dark and then in its own colour.
function tube(c, o, width, colour, trace) {
  c.lineCap = 'round';
  c.lineJoin = 'round';
  trace();
  c.lineWidth = width + o.line * 1.7;
  c.strokeStyle = INK;
  c.stroke();
  trace();
  c.lineWidth = width;
  c.strokeStyle = colour;
  c.stroke();
}

// A closed shape mirrored about the spine, from the nose (front, 0) to (back, 0). Each curve of
// `half` is [x1, y1, x2, y2, x, y] on the positive side.
function mirrored(c, front, half) {
  c.beginPath();
  c.moveTo(front, 0);
  for (const [a, b, d, e, x, y] of half) c.bezierCurveTo(a, b, d, e, x, y);
  for (let i = half.length - 1; i >= 0; i--) {
    const [a, b, d, e] = half[i];
    const [x, y] = i ? half[i - 1].slice(4) : [front, 0];
    c.bezierCurveTo(d, -e, a, -b, x, -y);
  }
  c.closePath();
}

const art = {
  pondDuckweed: {
    shape: [0, 1, 0.95],
    colour: '#a8cf52',
    icon: [0.4, 0],
    draw(c, o) {
      const green = pick(['#a9d04f', '#97c64a', '#bcd65c'], o.seed);
      const n = 3 + (hash(o.seed, 2) > 0.6 ? 1 : 0);
      const turn = hash(o.seed, 1) * TAU;
      const sway = Math.sin(o.t * 1.3 + o.seed) * 0.05;
      // A hair of root trailing below.
      line(c, o.line * 0.7, 'rgba(236,240,214,0.8)', 0, 0, -0.7, 0.5 + sway * 3, -1.25, 0.2);
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * TAU + sway;
        const x = Math.cos(a) * 0.45, y = Math.sin(a) * 0.45;
        wash(c, o, x, y, 0.6, 0.47, green, a);
        line(c, o.line * 0.6, '#5f8a2a', x * 0.25, y * 0.25, x * 1.7, y * 1.7);
        dot(c, x + o.lx * 0.2, y + o.ly * 0.2, 0.16, 0.1, 'rgba(240,252,190,0.75)', a);
      }
    },
  },
  pondFlea: {
    shape: [-0.1, 0.95, 0.68],
    colour: '#e2a36c',
    icon: [0.34, 0.1],
    draw(c, o) {
      const fill = pick(['#e8ab72', '#dc9a78', '#e6b866'], o.seed);
      const row = Math.sin(o.t * (o.mood === 'flee' ? 22 : 7) + o.seed) * (o.mood === 'flee' ? 0.45 : 0.28);
      // The two great branched feelers it rows with.
      for (const side of [-1, 1]) {
        const ex = 0.62 + row * 0.6, ey = side * 0.95;
        line(c, o.line * 1.5, INK, 0.45, side * 0.25, ex, ey);
        for (const [dx, dy] of [[0.55, 0.18], [0.28, 0.5], [-0.2, 0.45]]) {
          line(c, o.line * 0.8, INK, ex, ey, ex + dx, ey + side * dy);
        }
      }
      line(c, o.line * 1.2, INK, -0.85, 0, -1.45, 0.06);
      mirrored(c, 0.8, [[0.75, 0.4, 0.3, 0.72, -0.2, 0.68], [-0.7, 0.64, -0.95, 0.3, -0.95, 0]]);
      inked(c, o, fill);
      shade(c, o, -0.1, 0, 0.85, 0.66);
      // Gut and a clutch of eggs showing through the shell.
      line(c, 0.14, 'rgba(96,110,40,0.65)', 0.45, 0, -0.2, -0.28, -0.72, 0.05);
      for (let i = 0; i < 3; i++) dot(c, -0.4 + i * 0.17, 0.25 - (i % 2) * 0.12, 0.13, 0.13, '#8c5a3c');
      shine(c, o, -0.1, 0, 0.85, 0.66);
      dot(c, 0.55, 0, 0.23, 0.23, '#22140c');
      dot(c, 0.5, -0.08, 0.07, 0.07, '#fff');
    },
  },
  pondRaft: {
    shape: [0, 1.08, 0.66],
    colour: '#7d5c40',
    icon: [0.4, 0],
    draw(c, o) {
      const egg = pick(['#8a6440', '#6f5444', '#96703c'], o.seed);
      // A pale meniscus where the raft dents the water.
      oval(c, 0, 0, 1.2, 0.84);
      c.fillStyle = 'rgba(214,244,232,0.4)';
      c.fill();
      // Rows of little skittle-shaped eggs glued side by side, pointed at both ends of the raft.
      for (let i = 0; i < 6; i++) {
        const x = -0.82 + i * 0.33 + Math.sin(o.t * 1.5 + i + o.seed) * 0.015;
        const half = 0.66 - Math.abs(i - 2.5) * 0.14;
        for (const side of [-1, 1]) {
          wash(c, o, x + (side > 0 ? 0.07 : -0.03), side * half * 0.48, 0.19, half * 0.52, egg, 0, 0.8);
          dot(c, x + (side > 0 ? 0.07 : -0.03), side * half * 0.8, 0.09, 0.09, '#e8d6a8');
        }
      }
      shade(c, o, 0, 0, 1.08, 0.66);
      shine(c, o, 0, 0, 1.05, 0.66);
    },
  },
  pondSkater: {
    shape: [0, 1.05, 0.55],
    colour: '#4a3a34',
    icon: [0.27, 0],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const stroke = Math.sin(o.phase * 0.7) * 0.22;
      const feet = [];
      for (const side of [-1, 1]) {
        const mid = [0.62 + stroke, side * 1.34];
        const hind = [-1.42 - stroke * 0.4, side * 1.05];
        leg(c, o.line * 1.5, INK, 0.12, side * 0.14, 0.02 + stroke * 0.5, side * 0.9, ...mid);
        leg(c, o.line * 1.3, INK, -0.2, side * 0.14, -0.66, side * 0.74, ...hind);
        const grab = hunt ? Math.sin(o.t * 14) * 0.12 : 0;
        leg(c, o.line * 1.6, INK, 0.62, side * 0.1, 0.98, side * (0.44 + grab), 1.34, side * (0.14 + grab));
        feet.push(mid, hind);
      }
      // Dimples where the feet press the water film.
      for (const [x, y] of feet) {
        oval(c, x, y, 0.2, 0.14);
        c.fillStyle = 'rgba(20,60,66,0.3)';
        c.fill();
        c.lineWidth = o.line * 0.8;
        c.strokeStyle = 'rgba(222,248,240,0.85)';
        c.stroke();
      }
      mirrored(c, 0.9, [[0.8, 0.22, 0.35, 0.28, -0.1, 0.25], [-0.5, 0.22, -0.8, 0.12, -0.92, 0]]);
      inked(c, o, pick(['#57433a', '#463a3c', '#64493a'], o.seed));
      line(c, 0.09, '#c4a884', -0.66, 0, 0.45, 0);
      for (const side of [-1, 1]) eye(c, 0.7, side * 0.2, 0.15, prowl(o), '#e4c46a');
    },
  },
  pondSpawn: {
    shape: [0, 1, 1],
    colour: '#bcd8d2',
    icon: [0.4, 0],
    draw(c, o) {
      const eggs = [[0, 0]];
      for (let i = 0; i < 6; i++) eggs.push([Math.cos((i / 6) * TAU + o.seed) * 0.66, Math.sin((i / 6) * TAU + o.seed) * 0.66]);
      // One skin of jelly round the lot, then each egg in it.
      lumpy(c, 0, 0, 1.04, 1.04, 0.08, o.seed, 12);
      inked(c, o, 'rgba(198,230,218,0.72)');
      for (let i = 0; i < eggs.length; i++) {
        const x = eggs[i][0], y = eggs[i][1];
        const wob = Math.sin(o.t * 2 + i * 1.7 + o.seed) * 0.02;
        oval(c, x + wob, y, 0.34, 0.34);
        c.fillStyle = 'rgba(232,248,238,0.7)';
        c.fill();
        c.lineWidth = o.line * 0.55;
        c.strokeStyle = 'rgba(58,80,72,0.75)';
        c.stroke();
        dot(c, x + wob * 2 - o.lx * 0.04, y - o.ly * 0.04, 0.15, 0.14, '#1f1a1c', hash(o.seed, i) * 3);
        dot(c, x + o.lx * 0.18, y + o.ly * 0.18, 0.08, 0.06, '#fff');
      }
      shine(c, o, 0, 0, 1.05, 1.05);
    },
  },
  pondTadpole: {
    shape: [0.15, 0.95, 0.68],
    colour: '#4a3d2c',
    icon: [0.27, 0.6],
    draw(c, o) {
      const fill = pick(['#4f4030', '#3e3a30', '#5a4632'], o.seed);
      const wag = Math.sin(o.phase * 0.9 + o.t * (o.mood === 'flee' ? 16 : 3) + o.seed) * (o.mood === 'flee' ? 0.55 : 0.32);
      // A broad see-through fin with the muscle of the tail down it.
      c.beginPath();
      c.moveTo(-0.25, -0.4);
      c.bezierCurveTo(-1.1, -0.62 + wag * 0.4, -1.7, -0.2 - wag, -2.35, wag * 0.9);
      c.bezierCurveTo(-1.7, 0.3 - wag, -1.1, 0.62 + wag * 0.4, -0.25, 0.4);
      c.closePath();
      inked(c, o, 'rgba(196,170,116,0.85)', 0.8);
      line(c, 0.2, fill, -0.3, 0, -1.3, wag * 0.9, -2.0, wag * 0.15);
      mirrored(c, 1.05, [[1.05, 0.5, 0.7, 0.72, 0.2, 0.68], [-0.25, 0.64, -0.55, 0.35, -0.62, 0]]);
      inked(c, o, fill);
      shade(c, o, 0.22, 0, 0.82, 0.66);
      for (let i = 0; i < 9; i++) dot(c, -0.3 + hash(o.seed, i) * 0.95, (hash(o.seed, i + 9) - 0.5) * 0.8, 0.05, 0.05, '#d0b26c');
      shine(c, o, 0.2, 0, 0.8, 0.66);
      for (const side of [-1, 1]) eye(c, 0.62, side * 0.4, 0.2, undefined, '#e8d9a8');
    },
  },
  pondSnail: {
    shape: [-0.1, 1.15, 0.72],
    colour: '#8c6a40',
    icon: [0.34, 0.1],
    draw(c, o) {
      const skin = pick(['#8f9a7a', '#97937a', '#849478'], o.seed);
      const stretch = 1 + Math.sin(o.phase) * 0.05;
      // Flat triangular feelers, as a pond snail has.
      for (const side of [-1, 1]) {
        const sway = Math.sin(o.t * 1.6 + side + o.seed) * 0.08;
        c.beginPath();
        c.moveTo(0.82 * stretch, side * 0.34);
        c.lineTo(1.42 * stretch, side * (0.68 + sway));
        c.lineTo(1.06 * stretch, side * 0.08);
        c.closePath();
        inked(c, o, skin);
      }
      mirrored(c, 1.14 * stretch, [[1.14 * stretch, 0.46, 0.7, 0.56, 0.2, 0.5], [-0.2, 0.44, -0.5, 0.3, -0.6, 0]]);
      inked(c, o, skin);
      dot(c, 0.82, -0.17, 0.075, 0.075, INK);
      dot(c, 0.82, 0.17, 0.075, 0.075, INK);
      // A long pointed shell, whorl on whorl to a sharp tip.
      const shell = pick(['#9a6f3e', '#7e6038', '#ac7c46', '#6f5c42'], o.seed);
      const whorls = [[-1.3, 0.2, 0.16], [-1.0, 0.33, 0.24], [-0.66, 0.5, 0.34], [-0.16, 0.7, 0.56]];
      c.beginPath();
      c.moveTo(-1.68, 0.02);
      c.lineTo(-1.2, -0.18);
      c.lineTo(-1.2, 0.2);
      c.closePath();
      inked(c, o, shell);
      for (const [x, ry, rx] of whorls) wash(c, o, x, 0, rx, ry, shell, 0.12);
      shade(c, o, -0.16, 0, 0.56, 0.7, 0.12);
      for (const k of [-0.3, 0, 0.3]) line(c, o.line * 0.6, 'rgba(60,34,12,0.55)', -0.38, k * 1.1 - 0.12, -0.05, k * 1.6, 0.28, k * 1.3);
      shine(c, o, -0.16, 0, 0.56, 0.7);
      shine(c, o, -0.66, 0, 0.34, 0.5);
    },
  },
  pondNymph: {
    shape: [-0.05, 1.12, 0.66],
    colour: '#7a7036',
    icon: [0.31, -0.1],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const fill = pick(['#817538', '#6f6a30', '#8c6c36'], o.seed);
      sixLegs(c, o, o.line * 2, INK, 1.08, 0.66);
      // The mask: a hinged jaw folded under the face, shot out to seize.
      const out = hunt ? 0.45 + Math.max(0, Math.sin(o.t * 7)) * 0.45 : 0;
      if (out) {
        tube(c, o, 0.13, '#b09a52', () => {
          c.beginPath();
          c.moveTo(0.8, 0);
          c.lineTo(1.05 + out, 0);
        });
        for (const side of [-1, 1]) line(c, o.line * 2, INK, 1.05 + out, side * 0.04, 1.4 + out, side * 0.34, 1.52 + out, side * 0.06);
      }
      // Three spikes at the tail.
      for (const k of [-1, 0, 1]) line(c, o.line * 1.8, INK, -1.0, k * 0.14, -1.45 + Math.abs(k) * 0.08, k * 0.3);
      mirrored(c, 0.2, [[0.2, 0.34, 0.05, 0.52, -0.3, 0.56], [-0.75, 0.56, -1.05, 0.28, -1.14, 0]]);
      inked(c, o, fill);
      shade(c, o, -0.45, 0, 0.7, 0.56);
      for (let i = 0; i < 4; i++) {
        const x = -0.18 - i * 0.22, w = 0.5 - i * 0.07;
        line(c, o.line * 0.8, '#3c3414', x, -w, x - 0.16, 0, x, w);
        dot(c, x - 0.1, 0, 0.055, 0.055, '#e2cc74');
      }
      shine(c, o, -0.45, 0, 0.7, 0.54);
      // Wing buds lying back over the body.
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(0.34, side * 0.06);
        c.quadraticCurveTo(0.2, side * 0.62, -0.5, side * 0.36);
        c.quadraticCurveTo(-0.1, side * 0.14, 0.34, side * 0.06);
        inked(c, o, '#a08a46', 0.8);
      }
      wash(c, o, 0.36, 0, 0.3, 0.36, fill);
      wash(c, o, 0.72, 0, 0.3, 0.55, fill);
      shine(c, o, 0.72, 0, 0.3, 0.5);
      for (const side of [-1, 1]) eye(c, 0.8, side * 0.43, 0.21, prowl(o), '#cbd060');
    },
  },
  pondBloom: {
    shape: [0, 1.05, 1.05],
    colour: '#f1cfd6',
    icon: [0.39, 0],
    draw(c, o) {
      const [outer, inner] = pick([['#f7e6e4', '#fffaf0'], ['#e68aa8', '#f6bccb'], ['#f0c0d2', '#fdeaee']], o.seed);
      const turn = hash(o.seed, 1) * TAU + Math.sin(o.t * 0.6 + o.seed) * 0.04;
      const ring = (n, reach, width, fill, offset, weight) => {
        for (let i = 0; i < n; i++) {
          const a = turn + offset + (i / n) * TAU;
          const cos = Math.cos(a), sin = Math.sin(a);
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(cos * reach * 0.6 - sin * width, sin * reach * 0.6 + cos * width, cos * reach, sin * reach);
          c.quadraticCurveTo(cos * reach * 0.6 + sin * width, sin * reach * 0.6 - cos * width, 0, 0);
          inked(c, o, fill, weight);
        }
      };
      ring(4, 1.22, 0.42, '#6d8c42', 0.3, 0.8);
      ring(9, 1.1, 0.38, outer, 0, 0.8);
      shade(c, o, 0, 0, 0.86, 0.86);
      ring(7, 0.74, 0.3, inner, 0.35, 0.7);
      dot(c, 0, 0, 0.3, 0.3, '#e8a81e');
      nib(c, o.line * 0.7);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + o.seed, d = 0.21 * Math.sqrt((i + 0.5) / 9);
        dot(c, Math.cos(a) * d, Math.sin(a) * d, 0.055, 0.055, '#fbe27a');
      }
      shine(c, o, 0, 0, 1, 1);
    },
  },
  pondMinnow: {
    shape: [0, 1.15, 0.45],
    colour: '#a9b49a',
    icon: [0.32, 0.1],
    draw(c, o) {
      const back = pick(['#8e9a64', '#77907a', '#9a9468'], o.seed);
      const flee = o.mood === 'flee';
      const wag = Math.sin(o.phase * 0.8 + o.t * 2 + o.seed) * (flee ? 0.34 : 0.2);
      const flare = flee ? 0.14 : 0;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(0.34, side * 0.3);
        c.quadraticCurveTo(0.12, side * (0.84 + flare), -0.34, side * (0.66 + flare));
        c.quadraticCurveTo(-0.02, side * 0.4, 0.06, side * 0.34);
        inked(c, o, 'rgba(232,176,92,0.92)', 0.7);
      }
      c.beginPath();
      c.moveTo(-0.85, 0);
      c.quadraticCurveTo(-1.15, wag * 0.4 - 0.12, -1.6, wag - 0.45);
      c.quadraticCurveTo(-1.34, wag, -1.6, wag + 0.45);
      c.quadraticCurveTo(-1.15, wag * 0.4 + 0.12, -0.85, 0);
      inked(c, o, '#d9a45c', 0.8);
      mirrored(c, 1.22, [[1.05, 0.34, 0.5, 0.48, 0.05, 0.44], [-0.4, 0.38, -0.75, 0.14, -1.05, 0]]);
      inked(c, o, '#d8dccb');
      // Seen from above: a dark speckled back with a pale belly showing at the flanks.
      mirrored(c, 1.04, [[0.9, 0.2, 0.4, 0.28, 0, 0.26], [-0.4, 0.22, -0.7, 0.08, -0.98, 0]]);
      c.fillStyle = back;
      c.fill();
      shade(c, o, 0.05, 0, 1, 0.42);
      line(c, 0.07, '#3e4a30', -0.9, 0, -0.3, 0.02, 0.45, 0);
      for (let i = 0; i < 7; i++) dot(c, -0.65 + i * 0.2, (i % 2 ? 0.14 : -0.14) * (1 - i * 0.03), 0.05, 0.05, '#46523a');
      shine(c, o, 0.05, 0, 1, 0.45);
      for (const side of [-1, 1]) eye(c, 0.82, side * 0.24, 0.15, undefined, '#f2e2a8');
    },
  },
  pondNewt: {
    shape: [0, 1.15, 0.6],
    colour: '#5b5232',
    icon: [0.26, 0.4],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const fill = pick(['#5e5630', '#4f5236', '#66502e'], o.seed);
      const wave = Math.sin(o.phase * 0.55 + o.seed);
      // Four splayed legs with little fingers.
      for (const side of [-1, 1]) {
        for (const [x, bend, phase] of [[0.36, 0.34, 0], [-0.52, -0.3, Math.PI]]) {
          const step = Math.sin(o.phase * 0.55 + phase + (side > 0 ? Math.PI : 0)) * 0.2;
          const fx = x + bend + step, fy = side * 0.9;
          tube(c, o, 0.14, fill, () => {
            c.beginPath();
            c.moveTo(x, side * 0.2);
            c.lineTo(x + step * 0.4, side * 0.66);
            c.lineTo(fx, fy);
          });
          for (const k of [-0.7, 0, 0.7]) {
            line(c, o.line * 1.3, '#e88a2a', fx, fy, fx + Math.cos(side * 0.9 + k) * 0.22, fy + Math.sin(side * 0.9 + k) * 0.22);
          }
        }
      }
      // A long flat tail, crested in orange.
      const tail = () => {
        c.beginPath();
        c.moveTo(-0.55, -0.26);
        c.bezierCurveTo(-1.3, -0.3 + wave * 0.35, -1.7, -wave * 0.5, -2.4, wave * 0.45);
        c.bezierCurveTo(-1.7, 0.22 - wave * 0.4, -1.3, 0.3 + wave * 0.3, -0.55, 0.26);
        c.closePath();
      };
      tail();
      inked(c, o, '#e87f26');
      line(c, 0.22, fill, -0.6, 0, -1.4, wave * 0.28, -2.05, wave * 0.1);
      mirrored(c, 0.55, [[0.45, 0.4, 0.1, 0.34, -0.25, 0.38], [-0.55, 0.42, -0.75, 0.24, -0.82, 0]]);
      inked(c, o, fill);
      shade(c, o, -0.15, 0, 0.65, 0.4);
      // The jagged crest down the back.
      c.beginPath();
      c.moveTo(0.45, 0);
      for (let i = 0; i < 12; i++) c.lineTo(0.35 - i * 0.14, (i % 2 ? 1 : -1) * 0.1);
      c.lineWidth = o.line * 1.2;
      c.strokeStyle = '#f2a832';
      c.stroke();
      for (let i = 0; i < 8; i++) {
        dot(c, 0.3 - i * 0.13, (i % 2 ? 1 : -1) * (0.2 + hash(o.seed, i) * 0.1), 0.07, 0.07, '#231c10');
      }
      // A broad rounded head.
      mirrored(c, 1.2, [[1.2, 0.32, 0.95, 0.46, 0.7, 0.42], [0.55, 0.4, 0.45, 0.25, 0.4, 0]]);
      inked(c, o, fill);
      shine(c, o, 0.75, 0, 0.4, 0.4);
      shine(c, o, -0.15, 0, 0.6, 0.36);
      if (hunt) line(c, o.line * 1.4, INK, 1.0, -0.2, 1.3, 0, 1.0, 0.2);
      for (const side of [-1, 1]) eye(c, 0.82, side * 0.32, 0.16, prowl(o), '#f2b22c');
    },
  },
  pondPad: {
    shape: [0, 1.02, 1.02],
    colour: '#5f9a48',
    icon: [0.41, 0],
    draw(c, o) {
      const green = pick(['#65a04a', '#579447', '#74a648', '#4f8c55'], o.seed);
      const turn = hash(o.seed, 1) * TAU;
      const notch = () => {
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, 1.04, turn + 0.26, turn + TAU - 0.26);
        c.closePath();
      };
      notch();
      inked(c, o, green);
      shade(c, o, 0, 0, 1.04, 1.04);
      for (let i = 1; i < 11; i++) {
        const a = turn + (i / 11) * TAU;
        line(c, o.line * 0.8, 'rgba(206,232,148,0.8)', 0, 0, Math.cos(a + 0.12) * 0.5, Math.sin(a + 0.12) * 0.5, Math.cos(a) * 0.9, Math.sin(a) * 0.9);
      }
      // Browned edges and a nibble or two.
      for (let i = 0; i < 4; i++) {
        const a = turn + 0.6 + hash(o.seed, i + 3) * 5;
        dot(c, Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0.1, 0.07, 'rgba(160,110,44,0.75)', a);
      }
      shine(c, o, 0, 0, 1, 1);
      // A bead of water sitting on the leaf.
      const a = turn + 1.6 + hash(o.seed, 2) * 3;
      const x = Math.cos(a) * 0.55, y = Math.sin(a) * 0.55;
      dot(c, x - o.lx * 0.05, y - o.ly * 0.05, 0.18, 0.17, 'rgba(30,70,30,0.4)');
      dot(c, x, y, 0.16, 0.15, 'rgba(214,244,236,0.92)');
      dot(c, x + o.lx * 0.06, y + o.ly * 0.06, 0.055, 0.055, '#fff');
    },
  },
  pondFrog: {
    shape: [0, 1.05, 0.85],
    colour: '#77803a',
    icon: [0.31, 0.15],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const skin = pick(['#7d8438', '#6c7a34', '#8a7c38'], o.seed);
      const pale = '#d8d28c';
      // Swimming: the long hind legs open and close together.
      const kick = 0.5 + Math.sin(o.phase * 0.6 + o.seed) * 0.5;
      const web = (x, y, a, size) => {
        c.beginPath();
        c.moveTo(x, y);
        for (let k = -2; k <= 2; k++) {
          const r = size * (k % 2 ? 0.55 : 1);
          c.lineTo(x + Math.cos(a + k * 0.34) * r, y + Math.sin(a + k * 0.34) * r);
        }
        c.closePath();
        inked(c, o, '#b9ac54', 0.8);
      };
      for (const side of [-1, 1]) {
        const kx = -0.55 - kick * 0.55, ky = side * (1.12 - kick * 0.34);
        const fx = -1.15 - kick * 0.72, fy = side * (0.56 - kick * 0.16);
        web(fx, fy, Math.PI - side * 0.2, 0.52);
        tube(c, o, 0.3, skin, () => {
          c.beginPath();
          c.moveTo(-0.55, side * 0.42);
          c.lineTo(kx, ky);
          c.lineTo(fx, fy);
        });
        line(c, 0.08, '#48501e', -0.7, side * 0.62, kx + 0.08, ky - side * 0.08);
        web(0.66, side * 0.98, side * 0.5, 0.3);
        tube(c, o, 0.2, skin, () => {
          c.beginPath();
          c.moveTo(0.28, side * 0.55);
          c.lineTo(0.28, side * 0.92);
          c.lineTo(0.66, side * 0.98);
        });
      }
      mirrored(c, 1.08, [[1.08, 0.5, 0.75, 0.78, 0.25, 0.74], [-0.5, 0.76, -0.98, 0.42, -0.95, 0]]);
      inked(c, o, skin);
      shade(c, o, 0.05, 0, 1, 0.72);
      for (let i = 0; i < 9; i++) {
        dot(c, -0.72 + hash(o.seed, i) * 1.0, (hash(o.seed, i + 7) - 0.5) * 0.9, 0.11, 0.09, 'rgba(50,58,18,0.75)', i);
      }
      shine(c, o, 0, 0, 1, 0.74);
      // Mouth, and the round eardrums that mark a bullfrog.
      c.beginPath();
      c.moveTo(0.72, -0.62);
      c.quadraticCurveTo(1.22, -0.3, 1.04, 0);
      c.quadraticCurveTo(1.22, 0.3, 0.72, 0.62);
      c.lineWidth = 0.09;
      c.strokeStyle = pale;
      c.stroke();
      for (const side of [-1, 1]) {
        wash(c, o, 0.2, side * 0.48, 0.17, 0.17, '#a98c44', 0, 0.8);
        wash(c, o, 0.66, side * 0.48, 0.3, 0.28, skin);
        eye(c, 0.72, side * 0.5, 0.2, prowl(o), '#eab830');
      }
      if (hunt) {
        const flick = Math.max(0, Math.sin(o.t * 5 + o.seed));
        tube(c, o, 0.14, '#e07884', () => {
          c.beginPath();
          c.moveTo(1.06, 0);
          c.quadraticCurveTo(1.3, 0.18 * flick, 1.2 + flick * 0.6, 0);
        });
        dot(c, 1.2 + flick * 0.6, 0, 0.15, 0.15, '#e07884');
      }
    },
  },
  pondDuckling: {
    shape: [-0.05, 1.08, 0.74],
    colour: '#8a6436',
    icon: [0.37, -0.02],
    draw(c, o) {
      const down = pick(['#86602f', '#73552e', '#946c38'], o.seed);
      const buff = '#eccd7e';
      const flee = o.mood === 'flee';
      const paddle = Math.sin(o.phase * 0.8 + o.seed);
      for (const side of [-1, 1]) {
        const x = -0.72 + paddle * side * 0.22;
        c.beginPath();
        c.moveTo(x + 0.25, side * 0.45);
        c.lineTo(x - 0.34, side * 0.98);
        c.lineTo(x - 0.34, side * 0.54);
        c.closePath();
        inked(c, o, '#d8862c', 0.8);
      }
      // Fluffy all round.
      lumpy(c, -0.24, 0, 0.86, 0.68, 0.2, o.seed, 17);
      inked(c, o, down);
      lumpy(c, -0.98, 0, 0.26, 0.24, 0.35, o.seed + 1, 9);
      inked(c, o, down, 0.8);
      shade(c, o, -0.24, 0, 0.86, 0.66);
      for (const side of [-1, 1]) {
        dot(c, -0.62, side * 0.36, 0.2, 0.14, buff, side * 0.4);
        // Stubby wings, held out in a fright.
        const flap = flee ? 0.7 + Math.sin(o.t * 24) * 0.35 : 0;
        c.save();
        c.translate(0.08, side * 0.5);
        c.rotate(side * flap);
        oval(c, -0.28, side * 0.04, 0.36, 0.17, side * -0.12);
        inked(c, o, '#a57a40', 0.8);
        c.restore();
      }
      shine(c, o, -0.24, 0, 0.82, 0.66);
      lumpy(c, 0.66, 0, 0.47, 0.45, 0.1, o.seed + 2, 13);
      inked(c, o, buff);
      // The dark cap and eye stripe of a mallard duckling.
      mirrored(c, 1.02, [[0.9, 0.12, 0.7, 0.22, 0.5, 0.22], [0.3, 0.2, 0.24, 0.1, 0.24, 0]]);
      c.fillStyle = down;
      c.fill();
      shine(c, o, 0.66, 0, 0.46, 0.44);
      for (const side of [-1, 1]) {
        line(c, 0.09, down, 0.98, side * 0.2, 0.72, side * 0.36, 0.34, side * 0.34);
        eye(c, 0.84, side * 0.3, 0.11, undefined, '#1d120c');
      }
      const gape = flee ? 0.1 : 0;
      for (const side of gape ? [-1, 1] : [1]) {
        c.beginPath();
        c.moveTo(1.04, -0.17);
        c.quadraticCurveTo(1.5, -0.14 + (gape ? side * 0.14 : 0), 1.46, gape ? side * 0.16 : 0);
        c.quadraticCurveTo(1.5, gape ? side * 0.16 : 0.14, 1.04, 0.17);
        c.closePath();
        inked(c, o, side < 0 ? '#c8742a' : '#e2913a', 0.8);
      }
    },
  },
  pondBoat: {
    shape: [0, 1.15, 0.66],
    colour: '#c4483a',
    icon: [0.36, 0],
    draw(c, o) {
      const hull = pick(['#c8463a', '#3c6ea8', '#c25a2e'], o.seed);
      const rock = Math.sin(o.t * 1.4 + o.seed) * 0.05;
      // A wake ring of ripple under the keel.
      oval(c, -0.05, 0, 1.34, 0.86);
      c.lineWidth = o.line * 0.8;
      c.strokeStyle = 'rgba(224,246,238,0.5)';
      c.stroke();
      c.beginPath();
      c.moveTo(1.3, 0);
      c.bezierCurveTo(0.8, 0.62, 0.1, 0.72, -0.98, 0.56);
      c.lineTo(-1.02, -0.56);
      c.bezierCurveTo(0.1, -0.72, 0.8, -0.62, 1.3, 0);
      inked(c, o, hull);
      // The wooden deck.
      c.beginPath();
      c.moveTo(1.0, 0);
      c.bezierCurveTo(0.66, 0.42, 0.1, 0.5, -0.8, 0.4);
      c.lineTo(-0.82, -0.4);
      c.bezierCurveTo(0.1, -0.5, 0.66, -0.42, 1.0, 0);
      inked(c, o, '#d8a45c', 0.8);
      for (const y of [-0.2, 0, 0.2]) line(c, o.line * 0.6, 'rgba(110,66,26,0.7)', -0.78, y, 0.62, y);
      shade(c, o, 0, 0, 1.05, 0.6);
      // A little cabin window aft, and the sail bellied over one side.
      wash(c, o, -0.56, 0, 0.17, 0.17, '#f0e2b4');
      dot(c, -0.56, 0, 0.08, 0.08, '#4c6c80');
      c.beginPath();
      c.moveTo(0.3, -0.92);
      c.quadraticCurveTo(0.86 + rock * 3, 0, 0.3, 0.92);
      c.quadraticCurveTo(0.46 + rock * 2, 0, 0.3, -0.92);
      inked(c, o, '#fbf3da');
      line(c, o.line * 0.7, '#c8463a', 0.45 + rock, -0.42, 0.64 + rock * 2.5, 0, 0.45 + rock, 0.42);
      line(c, o.line * 1.6, INK, 0.3, -0.96, 0.3, 0.96);
      wash(c, o, 0.3, 0, 0.11, 0.11, '#8a5c32');
      // Its pennant.
      c.beginPath();
      c.moveTo(0.26, 0);
      c.lineTo(-0.3, -0.16 + rock);
      c.lineTo(-0.16, 0 + rock);
      c.lineTo(-0.3, 0.16 + rock);
      c.closePath();
      inked(c, o, '#f2a22e', 0.7);
      shine(c, o, 0, 0, 1.1, 0.64);
    },
  },
  pondKoi: {
    shape: [0, 1.2, 0.55],
    colour: '#ee9a5c',
    icon: [0.3, 0.2],
    draw(c, o) {
      const [body, patch, patch2] = pick([['#f7efdc', '#e4622a', '#e4622a'], ['#f2a232', '#d8481e', '#fbeacb'], ['#f7efdc', '#cf3a26', '#2c2a30'], ['#f4ead4', '#2c2a30', '#e4722a']], o.seed);
      const flee = o.mood === 'flee';
      const wag = Math.sin(o.phase * 0.7 + o.t * 1.5 + o.seed) * (flee ? 0.4 : 0.24);
      const fin = (path) => {
        path();
        inked(c, o, 'rgba(250,226,190,0.85)', 0.8);
      };
      for (const side of [-1, 1]) {
        const beat = Math.sin(o.t * 2.5 + o.seed) * 0.1;
        fin(() => {
          c.beginPath();
          c.moveTo(0.46, side * 0.36);
          c.bezierCurveTo(0.44, side * 1.02, -0.1, side * (1.18 + beat), -0.46, side * (0.92 + beat));
          c.quadraticCurveTo(-0.04, side * 0.66, 0.02, side * 0.4);
        });
        for (const k of [0.25, 0.55]) line(c, o.line * 0.5, 'rgba(150,90,40,0.6)', 0.34, side * 0.42, -0.2 - k * 0.3, side * (1.0 - k * 0.3));
      }
      fin(() => {
        c.beginPath();
        c.moveTo(-0.9, 0);
        c.bezierCurveTo(-1.2, -0.1, -1.4, wag - 0.7, -1.95, wag - 0.56);
        c.quadraticCurveTo(-1.55, wag, -1.95, wag + 0.56);
        c.bezierCurveTo(-1.4, wag + 0.7, -1.2, 0.1, -0.9, 0);
      });
      for (const k of [-0.34, 0, 0.34]) line(c, o.line * 0.5, 'rgba(150,90,40,0.6)', -0.95, 0, -1.7, wag + k);
      const shape = () => mirrored(c, 1.22, [[1.2, 0.4, 0.8, 0.56, 0.25, 0.54], [-0.3, 0.52, -0.7, 0.2, -1.05, 0]]);
      shape();
      c.fillStyle = body;
      c.fill();
      c.save();
      c.clip();
      lumpy(c, 0.82, -0.16, 0.3, 0.3, 0.4, o.seed, 9);
      c.fillStyle = patch;
      c.fill();
      lumpy(c, 0.02, 0.2, 0.42, 0.34, 0.5, o.seed + 1, 9);
      c.fill();
      lumpy(c, -0.62, -0.14, 0.32, 0.3, 0.5, o.seed + 2, 8);
      c.fillStyle = patch2;
      c.fill();
      c.restore();
      shape();
      nib(c, o.line);
      shade(c, o, 0.05, 0, 1.1, 0.52);
      // Scales, and the long back fin.
      for (let i = 0; i < 4; i++) {
        for (const y of [-0.28, 0.28]) {
          const x = 0.3 - i * 0.26;
          line(c, o.line * 0.5, 'rgba(90,50,20,0.4)', x, y - 0.1, x - 0.14, y, x, y + 0.1);
        }
      }
      line(c, 0.09, 'rgba(120,70,30,0.6)', 0.35, 0, -0.2, 0.05, -0.75, 0);
      shine(c, o, 0.1, 0, 1.1, 0.54);
      for (const side of [-1, 1]) {
        eye(c, 0.82, side * 0.36, 0.12, undefined, '#f0d898');
        line(c, o.line * 1.1, INK, 1.14, side * 0.16, 1.42, side * 0.22, 1.42, side * 0.46);
      }
    },
  },
  pondDuck: {
    shape: [-0.1, 1.12, 0.72],
    colour: '#a9a398',
    icon: [0.34, -0.1],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const grey = pick(['#c3bcac', '#b5b2a8', '#c9bda6'], o.seed);
      const paddle = Math.sin(o.phase * 0.7 + o.seed);
      for (const side of [-1, 1]) {
        const x = -0.82 + paddle * side * 0.2;
        c.beginPath();
        c.moveTo(x + 0.3, side * 0.4);
        c.lineTo(x - 0.4, side * 1.0);
        c.quadraticCurveTo(x - 0.26, side * 0.74, x - 0.46, side * 0.54);
        c.closePath();
        inked(c, o, '#e8862a', 0.8);
      }
      mirrored(c, 0.6, [[0.6, 0.55, 0.25, 0.76, -0.2, 0.74], [-0.8, 0.72, -1.05, 0.32, -1.45, 0]]);
      inked(c, o, grey);
      mirrored(c, 0.62, [[0.6, 0.42, 0.35, 0.56, 0.14, 0.56], [0.2, 0.3, 0.2, 0.15, 0.2, 0]]);
      c.fillStyle = '#7c4230';
      c.fill();
      // A black rump with its curled feather.
      mirrored(c, -0.78, [[-0.8, 0.3, -0.9, 0.36, -1.0, 0.34], [-1.2, 0.26, -1.3, 0.1, -1.45, 0]]);
      inked(c, o, '#26242a', 0.8);
      line(c, o.line * 1.6, '#26242a', -1.4, 0, -1.72, -0.04, -1.56, -0.24);
      shade(c, o, -0.2, 0, 0.9, 0.72);
      // Folded wings with the blue flash.
      const raise = hunt ? 0.3 + Math.sin(o.t * 12) * 0.12 : 0;
      for (const side of [-1, 1]) {
        c.save();
        c.translate(0.2, side * 0.44);
        c.rotate(side * raise);
        c.beginPath();
        c.moveTo(0.1, -side * 0.04);
        c.bezierCurveTo(-0.2, side * 0.38, -0.85, side * 0.24, -1.28, -side * 0.34);
        c.bezierCurveTo(-0.8, -side * 0.2, -0.3, -side * 0.28, 0.1, -side * 0.04);
        inked(c, o, '#8a7a66');
        line(c, 0.11, '#f8f4e8', -0.46, side * 0.13, -0.82, -side * 0.06);
        line(c, 0.09, '#3f6fc4', -0.52, side * 0.04, -0.86, -side * 0.13);
        c.restore();
      }
      shine(c, o, -0.2, 0, 0.85, 0.7);
      // Neck, white collar and the green head.
      wash(c, o, 0.66, 0, 0.3, 0.29, '#2c6c48');
      line(c, 0.11, '#f8f4e8', 0.55, -0.27, 0.68, 0, 0.55, 0.27);
      wash(c, o, 0.98, 0, 0.42, 0.37, pick(['#2e7a4c', '#24705c', '#3a7c40'], o.seed));
      dot(c, 0.94 + o.lx * 0.14, o.ly * 0.14, 0.2, 0.14, 'rgba(126,226,190,0.6)');
      shine(c, o, 0.98, 0, 0.42, 0.37);
      const gape = hunt ? 0.2 + Math.sin(o.t * 10) * 0.08 : 0;
      for (const side of gape ? [-1, 1] : [0]) {
        c.save();
        c.translate(1.32, 0);
        c.rotate(side * gape);
        c.beginPath();
        c.moveTo(0, -0.2);
        c.bezierCurveTo(0.3, -0.14, 0.62, -0.26, 0.64, side < 0 ? -0.02 : 0);
        c.bezierCurveTo(0.62, side < 0 ? 0 : 0.26, 0.3, side < 0 ? 0 : 0.14, 0, side < 0 ? 0 : 0.2);
        c.closePath();
        inked(c, o, side > 0 ? '#d89820' : '#efb82c');
        c.restore();
      }
      if (!gape) dot(c, 1.91, 0, 0.055, 0.07, INK);
      for (const side of [-1, 1]) eye(c, 1.1, side * 0.24, 0.1, prowl(o), '#f4e2b0');
    },
  },
  pondHeron: {
    shape: [-0.1, 1.15, 0.7],
    colour: '#8496a8',
    icon: [0.25, -0.22],
    lift: 2.4,
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const slate = pick(['#8c9eae', '#8894a8', '#94a4ac'], o.seed);
      const dark = '#333a48';
      const step = Math.sin(o.phase * 0.5 + o.seed);
      // Long legs trailing behind.
      for (const side of [-1, 1]) {
        const x = -1.95 + step * side * 0.14;
        line(c, 0.07 + o.line, '#9a7c30', -0.8, side * 0.14, x, side * 0.26);
        for (const k of [-0.6, 0, 0.6]) line(c, o.line * 1.2, '#9a7c30', x, side * 0.26, x - Math.cos(k) * 0.26, side * 0.26 + Math.sin(k) * 0.24);
      }
      // Wings: folded along the body, spreading wide as it comes for you.
      const open = hunt ? 0.85 + Math.sin(o.t * 6) * 0.15 : 0;
      for (const side of [-1, 1]) {
        c.save();
        c.translate(0.2, side * 0.4);
        c.rotate(side * open * 1.15);
        c.beginPath();
        c.moveTo(0.14, -side * 0.12);
        c.bezierCurveTo(0.1, side * 0.5, -0.7, side * 0.5, -1.6, -side * 0.12);
        for (let i = 0; i < 3; i++) c.lineTo(-1.2 + i * 0.36, -side * (0.2 + (i % 2 ? 0.12 : 0)));
        c.closePath();
        inked(c, o, slate);
        line(c, 0.13, dark, -0.55, side * 0.16, -1.0, side * 0.12, -1.45, -side * 0.1);
        line(c, o.line * 0.7, dark, -0.2, side * 0.02, -0.7, -side * 0.02, -1.05, -side * 0.14);
        c.restore();
      }
      mirrored(c, 0.55, [[0.55, 0.45, 0.2, 0.55, -0.2, 0.52], [-0.7, 0.48, -0.95, 0.2, -1.3, 0]]);
      inked(c, o, slate);
      shade(c, o, -0.25, 0, 0.8, 0.52);
      for (const k of [-0.16, 0.02, 0.2]) line(c, o.line * 0.8, dark, 0.25, k, -0.4, k * 1.5, -1.0, k * 0.5);
      shine(c, o, -0.2, 0, 0.8, 0.5);
      // The S of the neck, swung out to the side and straightening to strike.
      const bend = hunt ? 0.12 : 0.55 + Math.sin(o.t * 0.8 + o.seed) * 0.06;
      const reach = hunt ? 0.2 + Math.max(0, Math.sin(o.t * 4)) * 0.18 : 0;
      tube(c, o, 0.27, '#e8e6de', () => {
        c.beginPath();
        c.moveTo(0.3, 0);
        c.bezierCurveTo(0.8, bend * 1.5, 0.75, -bend * 0.9, 1.25 + reach, 0);
      });
      line(c, o.line * 0.8, dark, 0.45, bend * 0.34, 0.74, bend * 0.36, 0.98, 0);
      c.save();
      c.translate(reach, 0);
      // Dagger bill.
      const gape = hunt ? 0.09 : 0;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(1.44, side * 0.14);
        c.lineTo(2.32, side * gape);
        c.lineTo(1.44, 0);
        c.closePath();
        inked(c, o, side < 0 ? '#f0b830' : '#d8941c', 0.8);
      }
      wash(c, o, 1.36, 0, 0.3, 0.23, '#f4f2ea');
      for (const side of [-1, 1]) {
        line(c, 0.1, '#1e2028', 1.56, side * 0.15, 1.24, side * 0.22, 0.86, side * 0.34);
        eye(c, 1.47, side * 0.15, 0.085, prowl(o), '#f6d030');
      }
      c.restore();
    },
  },
  pondHook: {
    shape: [0, 1, 1],
    colour: '#d8462e',
    icon: [0.36, 0],
    draw(c, o) {
      const bob = Math.sin(o.t * 2.2 + o.seed) * 0.05;
      const float = pick(['#dc3e2a', '#e4662a', '#d22e48'], o.seed);
      // Rings spreading from the float.
      const spread = (o.t * 0.5 + hash(o.seed, 1)) % 1;
      oval(c, -0.25, 0, 0.7 + spread * 0.55, 0.7 + spread * 0.55);
      c.lineWidth = o.line * 0.7;
      c.strokeStyle = `rgba(226,248,240,${(0.6 * (1 - spread)).toFixed(2)})`;
      c.stroke();
      // The line, off across the water and round to the hook.
      line(c, o.line * 0.7, 'rgba(250,250,240,0.9)', -1.9, -0.9, -1.0, -0.5, -0.3, 0);
      line(c, o.line * 0.7, 'rgba(250,250,240,0.9)', -0.3, 0, 0.3, 0.55, 0.72, 0.1);
      // A big barbed steel hook.
      const hook = () => {
        c.beginPath();
        c.moveTo(0.72, 0.1);
        c.lineTo(0.72, -0.52);
        c.bezierCurveTo(0.74, -1.0, 1.36, -0.92, 1.24, -0.38);
        c.lineTo(1.2, -0.24);
      };
      tube(c, o, 0.15, '#c8d0d4', hook);
      line(c, 0.09 + o.line, INK, 1.2, -0.3, 1.02, -0.52);
      oval(c, 0.72, 0.2, 0.11, 0.11);
      c.lineWidth = 0.08;
      c.strokeStyle = INK;
      c.stroke();
      // A worm, so that it looks like a good idea.
      tube(c, o, 0.17, '#d98a80', () => {
        c.beginPath();
        c.moveTo(1.34, -0.14);
        c.bezierCurveTo(0.9, -0.5, 1.45, -0.8, 1.0, -0.95 + bob);
      });
      // The float: red over white.
      wash(c, o, -0.3, 0, 0.66 + bob, 0.66 + bob, '#f8f0da');
      c.beginPath();
      c.arc(-0.3, 0, 0.66 + bob, Math.PI / 2, Math.PI * 1.5);
      c.closePath();
      inked(c, o, float);
      shade(c, o, -0.3, 0, 0.68, 0.68);
      wash(c, o, -0.3, 0, 0.17, 0.17, '#2c2a30');
      shine(c, o, -0.3, 0, 0.68, 0.68);
    },
  },
};

// ---------------------------------------------------------------- ground
// Looking down into the water: the sky lying on it, weed and silt below, light playing over the bed.

// Sky and depth: broad pale reflections of cloud, and dark holes where the pond goes down.
function sky(c, box, size) {
  eachCell(box, size, 0.5, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 4, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.4) {
      for (const grow of [1, 0.7, 0.45]) {
        fillBlot(c, px, py, size * 0.34 * grow, size * 0.26 * grow, rand(3) * 3, 'rgba(12,52,68,0.13)');
      }
    } else if (rand(0) < 0.72) {
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const r = size * (0.08 + rand(i + 4) * 0.09);
        blot(c, px + (i - 2.5) * size * 0.075, py + (rand(i + 10) - 0.5) * size * 0.14, r, r * 0.6);
      }
      c.fillStyle = 'rgba(196,228,236,0.14)';
      c.fill();
    }
    // A long bough of the far bank mirrored on the surface.
    if (rand(16) < 0.3) {
      const a = rand(17) * TAU;
      const sx = x + rand(18) * size, sy = y + rand(19) * size;
      c.beginPath();
      c.moveTo(sx, sy);
      c.quadraticCurveTo(sx + Math.cos(a + 0.35) * size * 0.3, sy + Math.sin(a + 0.35) * size * 0.3, sx + Math.cos(a) * size * 0.55, sy + Math.sin(a) * size * 0.55);
      c.lineWidth = size * 0.022;
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(20,56,44,0.16)';
      c.stroke();
      c.beginPath();
      for (let i = 1; i < 9; i++) {
        const t = i / 9, side = i % 2 ? 1 : -1;
        blot(c, sx + Math.cos(a) * size * 0.55 * t - Math.sin(a) * side * size * 0.05, sy + Math.sin(a) * size * 0.55 * t + Math.cos(a) * side * size * 0.05, size * 0.05, size * 0.022, a + side * 0.7);
      }
      c.fillStyle = 'rgba(24,66,44,0.15)';
      c.fill();
    }
  });
}

// Silt banks with their stones, and beds of feathery weed rising from below.
function beds(c, box, size) {
  eachCell(box, size, 0.45, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 3, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.3) {
      for (const [grow, colour] of [[1, 'rgba(168,160,104,0.17)'], [0.66, 'rgba(188,172,112,0.17)']]) {
        lumpy(c, px, py, size * 0.34 * grow, size * 0.26 * grow, 0.4, ix * 7 + iy, 10);
        c.fillStyle = colour;
        c.fill();
      }
      c.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = rand(i + 20) * TAU, d = Math.sqrt(rand(i + 34)) * size * 0.27;
        const r = size * (0.012 + rand(i + 48) * 0.022);
        blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d * 0.75, r, r * 0.7, a);
      }
      c.fillStyle = 'rgba(196,188,150,0.28)';
      c.fill();
    } else if (rand(0) < 0.72) {
      // Hornwort: stems fanning out, ticked with needles.
      c.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = rand(3) * TAU + i * 1.2 + rand(i + 4);
        const l = size * (0.2 + rand(i + 10) * 0.18);
        const mx = px + Math.cos(a + 0.4) * l * 0.55, my = py + Math.sin(a + 0.4) * l * 0.55;
        const ex = px + Math.cos(a) * l, ey = py + Math.sin(a) * l;
        c.moveTo(px, py);
        c.quadraticCurveTo(mx, my, ex, ey);
        for (let k = 1; k <= 6; k++) {
          const t = k / 6.5, u = 1 - t;
          const bx = u * u * px + 2 * u * t * mx + t * t * ex, by = u * u * py + 2 * u * t * my + t * t * ey;
          for (const side of [-1, 1]) {
            c.moveTo(bx, by);
            c.lineTo(bx + Math.cos(a + side * 0.9) * size * 0.05, by + Math.sin(a + side * 0.9) * size * 0.05);
          }
        }
      }
      c.lineWidth = size * 0.011;
      c.lineCap = 'round';
      c.strokeStyle = rand(30) > 0.5 ? 'rgba(20,78,52,0.3)' : 'rgba(74,112,40,0.3)';
      c.stroke();
    }
  });
}

// Drowned leaves on the bottom, and the rings left by something surfacing.
function leaves(c, box, size) {
  eachCell(box, size, 0.45, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 2, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.3) {
      const l = size * (0.13 + rand(3) * 0.12);
      c.save();
      c.translate(px, py);
      c.rotate(rand(4) * TAU);
      c.beginPath();
      c.moveTo(-l, 0);
      c.bezierCurveTo(-l * 0.5, -l * 0.72, l * 0.4, -l * 0.55, l, 0);
      c.bezierCurveTo(l * 0.4, l * 0.55, -l * 0.5, l * 0.72, -l, 0);
      c.fillStyle = ['rgba(148,112,52,0.3)', 'rgba(116,88,52,0.32)', 'rgba(96,120,58,0.3)'][Math.floor(rand(5) * 3)];
      c.fill();
      c.beginPath();
      c.moveTo(-l * 1.2, 0);
      c.quadraticCurveTo(0, l * 0.1, l * 0.9, 0);
      c.lineWidth = l * 0.05;
      c.strokeStyle = 'rgba(32,52,38,0.28)';
      c.stroke();
      c.restore();
    } else if (rand(0) < 0.56) {
      for (let i = 0; i < 3; i++) {
        const r = size * (0.11 + i * 0.09 + rand(6) * 0.05);
        const a = rand(7) * TAU + i * 0.7;
        c.beginPath();
        c.arc(px, py, r, a, a + 4.6 - i * 0.6);
        c.lineWidth = size * (0.012 - i * 0.002);
        c.strokeStyle = `rgba(206,240,230,${0.34 - i * 0.08})`;
        c.stroke();
      }
    }
  });
}

// The net of light that ripples throw on the shallows, with pebbles showing through.
function caustics(c, box, size) {
  // Corners shared between neighbouring cells, so that the lines join into a net.
  const corner = (ix, iy) => [
    (ix + 0.15 + cellRandom(ix, iy, 1, 0) * 0.7) * size,
    (iy + 0.15 + cellRandom(ix, iy, 1, 1) * 0.7) * size,
  ];
  c.beginPath();
  eachCell(box, size, 1, (ix, iy) => {
    const [x, y] = corner(ix, iy);
    for (const [dx, dy, n] of [[1, 0, 2], [0, 1, 4]]) {
      if (cellRandom(ix, iy, 1, n + 6) < 0.3) continue;
      const [ex, ey] = corner(ix + dx, iy + dy);
      // Bowed one way and then back, so that the net ripples rather than cracks.
      const bend = (cellRandom(ix, iy, 1, n) - 0.5) * 1.1;
      const sway = (cellRandom(ix, iy, 1, n + 1) - 0.5) * 1.1;
      c.moveTo(x, y);
      c.bezierCurveTo(
        x + (ex - x) / 3 - (ey - y) * bend, y + (ey - y) / 3 + (ex - x) * bend,
        x + ((ex - x) * 2) / 3 + (ey - y) * sway, y + ((ey - y) * 2) / 3 - (ex - x) * sway,
        ex, ey,
      );
    }
  });
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(196,244,214,0.06)';
  c.lineWidth = size * 0.075;
  c.stroke();
  c.strokeStyle = 'rgba(226,252,222,0.085)';
  c.lineWidth = size * 0.022;
  c.stroke();
  eachCell(box, size, 0.3, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 6, n);
    if (rand(0) > 0.3) return;
    const px = x + rand(1) * size, py = y + rand(2) * size;
    const r = size * (0.05 + rand(3) * 0.08), rot = rand(4) * 3;
    fillBlot(c, px, py, r, r * 0.72, rot, rand(5) > 0.5 ? 'rgba(150,158,126,0.34)' : 'rgba(128,120,92,0.34)');
    fillBlot(c, px - r * 0.22, py - r * 0.22, r * 0.46, r * 0.28, rot, 'rgba(214,224,190,0.28)');
  });
}

// Pollen, bubbles and seeds caught on the film.
function specks(c, box, size) {
  for (const [n, colour, big] of [[0, 'rgba(236,228,150,0.55)', 0.025], [1, 'rgba(14,56,60,0.3)', 0.04]]) {
    c.beginPath();
    eachCell(box, size, 0, (ix, iy, x, y) => {
      for (let i = 0; i < 3; i++) {
        const k = n * 3 + i;
        const r = size * (big * 0.4 + big * 0.7 * cellRandom(ix, iy, 0, k + 20));
        blot(c, x + cellRandom(ix, iy, 0, k) * size, y + cellRandom(ix, iy, 0, k + 10) * size, r, r * 0.8, k);
      }
    });
    c.fillStyle = colour;
    c.fill();
  }
  c.beginPath();
  eachCell(box, size, 0.1, (ix, iy, x, y) => {
    if (cellRandom(ix, iy, 0, 40) > 0.3) return;
    const px = x + cellRandom(ix, iy, 0, 41) * size, py = y + cellRandom(ix, iy, 0, 42) * size;
    const r = size * (0.035 + cellRandom(ix, iy, 0, 43) * 0.045);
    c.moveTo(px + r, py);
    c.arc(px, py, r, 0, TAU);
  });
  c.lineWidth = size * 0.012;
  c.strokeStyle = 'rgba(220,248,240,0.5)';
  c.stroke();
}

// Glints winking on the surface and a little pollen on the breeze, in screen pixels.
function ambience(c, { width, height, time, still }) {
  const t = still ? 0 : time;
  c.fillStyle = 'rgba(240,255,250,0.4)';
  c.beginPath();
  for (let i = 0; i < 9; i++) {
    const wink = Math.max(0, Math.sin(t * (0.7 + hash(i, 6)) + i * 2.1));
    const x = (((hash(i, 1) * width + t * 4) % width) + width) % width;
    const y = hash(i, 3) * height;
    blot(c, x, y, 1 + wink * 6, 0.4 + wink * 0.8);
  }
  c.fill();
  c.fillStyle = 'rgba(244,234,160,0.5)';
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const x = (((hash(i, 11) * width + t * (5 + hash(i, 12) * 8) + Math.sin(t * 0.6 + i) * 12) % width) + width) % width;
    const y = (((hash(i, 13) * height + t * (2 + hash(i, 14) * 4)) % height) + height) % height;
    blot(c, x, y, 1.2 + hash(i, 15), 1.2 + hash(i, 15));
  }
  c.fill();
}

export default {
  art,
  ground: {
    base: '#3f7f7c',
    shadow: 'rgba(6,34,42,0.32)',
    dust: '#cdeee6',
    mottle: ['rgba(122,190,166,0.11)', 'rgba(16,62,76,0.12)'],
    layers: [[8192, sky], [2048, beds], [512, leaves], [128, caustics], [32, specks]],
  },
  accent: '#2f6f72',
  ambience,
};
