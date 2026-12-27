// The Unswept Floor's drawings (see index.js for the format). Not a natural history plate, for once,
// but a floor mosaic: every scrap is laid in small stones, with mortar between them and a course of
// dark stones for its outline, on a ground of pale tesserae.
import { TAU, cellRandom, dot, eachCell, eye, fillCells, hash, lumpy, oval, pick, prowl } from '../paint.js';

const DARK = '#3b2c24'; // the outlining stones
const MORTAR = 'rgba(52,36,24,0.34)';

// The mortar between the stones of whatever is clipped: a grid, a little out of true.
function mortar(c, o, turn = 0, gap = 0.21) {
  if (o.px < 11) return; // too fine to see
  const n = Math.ceil(1.7 / gap);
  c.save();
  c.rotate(turn);
  c.beginPath();
  for (let i = -n; i <= n; i++) {
    const v = (i + 0.5) * gap + (hash(o.seed, i + 40) - 0.5) * gap * 0.3;
    const lean = (hash(o.seed, i + 80) - 0.5) * gap * 0.5;
    c.moveTo(v - lean, -1.8);
    c.lineTo(v + lean, 1.8);
    c.moveTo(-1.8, v + lean);
    c.lineTo(1.8, v - lean);
  }
  c.lineWidth = Math.max(0.02, o.line * 0.45);
  c.strokeStyle = MORTAR;
  c.stroke();
  c.restore();
}

// Strokes the current path as one course of stones, end to end.
function course(c, o, width, colour) {
  c.lineWidth = width;
  c.strokeStyle = colour;
  c.lineCap = 'butt';
  c.lineJoin = 'round';
  if (o.px >= 11) c.setLineDash([0.12, 0.032]);
  c.stroke();
  c.setLineDash([]);
}

// A shape laid in stones. `trace` begins its path; `inside` paints the tones within it, under the
// mortar; `turn` sets the stones askew.
function laid(c, o, trace, fill, inside, turn = 0, gap = 0.21) {
  trace();
  c.fillStyle = fill;
  c.fill();
  c.save();
  trace();
  c.clip();
  inside?.();
  mortar(c, o, turn, gap);
  c.restore();
  trace();
  course(c, o, Math.max(0.085, o.line * 1.5), DARK);
}

// The two tones a mosaic models a round thing with: darker stones away from the light, a few pale
// ones towards it.
function tones(c, o, x, y, rx, ry, dark, light) {
  dot(c, x - o.lx * rx * 0.6, y - o.ly * ry * 0.6, rx * 0.66, ry * 0.66, dark);
  if (light) dot(c, x + o.lx * rx * 0.42, y + o.ly * ry * 0.42, rx * 0.3, ry * 0.24, light, Math.atan2(o.lx, -o.ly));
}

// A stalk, bone or spine: a line of stones with a dark edge.
function strand(c, o, width, colour, trace) {
  trace();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.lineWidth = width + Math.max(0.07, o.line * 1.6);
  c.strokeStyle = DARK;
  c.stroke();
  trace();
  course(c, o, width, colour);
}

const path = (c, points, closed = true) => () => {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  if (closed) c.closePath();
};
const curved = (c, x0, y0, x1, y1, x2, y2) => () => {
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(x1, y1, x2, y2);
};
const askew = (o) => (hash(o.seed, 5) - 0.5) * 1.4;

const art = {
  mosaicStone: {
    shape: [0, 1, 0.8],
    colour: '#b08a5a',
    icon: [0.39, 0],
    draw(c, o) {
      const fill = pick(['#b48c5a', '#a67c4c', '#c09a68'], o.seed);
      laid(c, o, () => oval(c, 0, 0, 1, 0.8), fill, () => {
        tones(c, o, 0, 0, 1, 0.8, '#7c5a36', '#ecd9b0');
        dot(c, 0, 0, 0.8, 0.07, '#e2c896');
      }, askew(o), 0.3);
    },
  },
  mosaicOlive: {
    shape: [0, 1.1, 0.56],
    colour: '#6e5238',
    icon: [0.37, 0],
    draw(c, o) {
      const fill = pick(['#70543a', '#63492f', '#7d5f40'], o.seed);
      const trace = () => {
        c.beginPath();
        c.moveTo(1.12, 0);
        c.quadraticCurveTo(0.2, 0.86, -1.12, 0);
        c.quadraticCurveTo(0.2, -0.86, 1.12, 0);
      };
      laid(c, o, trace, fill, () => {
        tones(c, o, 0, 0, 1.1, 0.5, '#46301e', '#c8a878');
        for (const y of [-0.16, 0.18]) dot(c, 0, y, 0.7, 0.05, '#a88660');
      }, 0, 0.28);
    },
  },
  mosaicHazel: {
    shape: [0, 1, 0.95],
    colour: '#a9713c',
    icon: [0.39, 0],
    draw(c, o) {
      const fill = pick(['#aa723c', '#9a6634', '#b88048'], o.seed);
      // Half a shell, cracked open: the hollow shows dark, with a jagged lip.
      laid(c, o, () => lumpy(c, 0, 0, 1, 0.95, 0.06, o.seed, 12), fill, () => {
        tones(c, o, 0, 0, 1, 0.95, '#74471f', '#e8c890');
        c.beginPath();
        c.moveTo(0.15, -1.1);
        for (let i = 0; i <= 6; i++) c.lineTo(0.1 + (i % 2 ? 0.2 : -0.08) + hash(o.seed, i) * 0.12, -1.1 + i * 0.37);
        c.lineTo(1.3, 1.1);
        c.lineTo(1.3, -1.1);
        c.closePath();
        c.fillStyle = '#3e2412';
        c.fill();
        dot(c, 0.62, 0.05, 0.22, 0.5, '#5e3a1e');
        dot(c, -0.86, 0, 0.14, 0.34, '#d8c098');
      }, askew(o), 0.26);
    },
  },
  mosaicCherry: {
    shape: [0.05, 1.05, 0.9],
    colour: '#a8322c',
    icon: [0.34, 0.2],
    draw(c, o) {
      const fill = pick(['#aa322c', '#98282a', '#b8402e'], o.seed);
      const bend = (hash(o.seed, 2) - 0.5) * 0.9;
      strand(c, o, 0.1, '#7a8246', curved(c, -0.6, 0, -1.2, bend * 0.5, -1.75, bend));
      laid(c, o, () => oval(c, 0.12, 0, 0.9, 0.88), fill, () => {
        tones(c, o, 0.12, 0, 0.9, 0.88, '#6a1c22', '#f0b4a0');
        dot(c, -0.56, 0, 0.14, 0.2, '#5a1820');
      }, askew(o), 0.25);
    },
  },
  mosaicSnail: {
    shape: [0, 1, 0.92],
    colour: '#c2a070',
    icon: [0.39, 0],
    draw(c, o) {
      const fill = pick(['#c8a878', '#bb9866', '#d2b488'], o.seed);
      const flip = hash(o.seed, 1) < 0.5 ? -1 : 1;
      c.save();
      c.scale(1, flip);
      const trace = () => {
        c.beginPath();
        c.moveTo(1.02, 0.2);
        c.bezierCurveTo(1.0, 0.86, 0.3, 0.98, -0.2, 0.92);
        c.bezierCurveTo(-0.84, 0.84, -1.04, 0.3, -0.98, -0.12);
        c.bezierCurveTo(-0.9, -0.74, -0.3, -0.98, 0.2, -0.9);
        c.bezierCurveTo(0.8, -0.8, 1.04, -0.36, 1.02, 0.2);
      };
      laid(c, o, trace, fill, () => {
        tones(c, o, 0, 0, 1, 0.92, '#8a6a44', '#f2e2c0');
        // The dark mouth of the shell.
        dot(c, 0.74, 0.5, 0.3, 0.2, '#4a3424', -0.7);
      }, 0, 0.24);
      // The whorl, as a course of brown stones winding in.
      c.beginPath();
      for (let i = 0; i <= 22; i++) {
        const a = 0.9 - i * 0.42, d = 0.84 * (1 - i / 24);
        c.lineTo(-0.1 + Math.cos(a) * d, -0.04 + Math.sin(a) * d * 0.94);
      }
      course(c, o, Math.max(0.1, o.line * 1.3), '#5e3e24');
      c.restore();
    },
  },
  mosaicWalnut: {
    shape: [0, 1.05, 0.88],
    colour: '#b88a50',
    icon: [0.38, 0],
    draw(c, o) {
      const fill = pick(['#ba8c52', '#ab7c44', '#c69a60'], o.seed);
      // Half a shell lying open: a pale rim, two dark hollows and the wall between them.
      laid(c, o, () => lumpy(c, 0, 0, 1.05, 0.88, 0.07, o.seed, 14), fill, () => {
        tones(c, o, 0, 0, 1.05, 0.88, '#80592c', null);
        for (const side of [-1, 1]) {
          dot(c, 0.02, side * 0.38, 0.72, 0.27, '#4a2e18');
          dot(c, -0.1 - o.lx * 0.08, side * 0.38 - o.ly * 0.06, 0.4, 0.13, '#6c4626');
        }
        dot(c, 0.9, 0, 0.12, 0.2, '#e8d2a4');
      }, askew(o) * 0.4, 0.22);
    },
  },
  mosaicMussel: {
    shape: [0, 1.1, 0.72],
    colour: '#46506a',
    icon: [0.37, 0],
    draw(c, o) {
      const inside = hash(o.seed, 1) < 0.4; // some lie open side up, pearly
      const fill = inside ? '#c9c6c8' : pick(['#434c66', '#3a4258', '#505a78'], o.seed);
      const trace = () => {
        c.beginPath();
        c.moveTo(1.15, 0.1);
        c.bezierCurveTo(0.9, 0.7, 0.0, 0.84, -0.7, 0.58);
        c.bezierCurveTo(-1.1, 0.42, -1.16, 0.0, -0.96, -0.24);
        c.bezierCurveTo(-0.5, -0.74, 0.7, -0.6, 1.15, 0.1);
      };
      laid(c, o, trace, fill, () => {
        if (inside) {
          tones(c, o, 0, 0, 1.1, 0.7, '#8c8698', '#ffffff');
          dot(c, -0.3, 0.1, 0.5, 0.3, '#a59cc0', 0.2);
          dot(c, 0.5, 0, 0.2, 0.12, '#6a6a86');
        } else {
          tones(c, o, 0, 0, 1.1, 0.7, '#23283a', '#9aa6d0');
          // Growth lines, each a course of paler stones.
          for (const k of [0.82, 0.58, 0.34]) {
            c.beginPath();
            c.ellipse(1.1, 0.08, 2.1 * k, 0.78 * k, 0, Math.PI * 0.62, Math.PI * 1.36);
            c.lineWidth = 0.06;
            c.strokeStyle = 'rgba(150,156,204,0.6)';
            c.stroke();
          }
        }
      }, 0.15, 0.22);
    },
  },
  mosaicFig: {
    shape: [0.05, 1.08, 0.86],
    colour: '#6b4a5e',
    icon: [0.36, 0.1],
    draw(c, o) {
      const fill = pick(['#6c4a5e', '#5c4258', '#7a5260'], o.seed);
      strand(c, o, 0.13, '#7b7a44', curved(c, -0.86, 0, -1.08, 0.02, -1.3, (hash(o.seed, 2) - 0.5) * 0.4));
      const trace = () => {
        c.beginPath();
        c.moveTo(-1.0, 0);
        c.bezierCurveTo(-0.7, -0.3, -0.3, -0.86, 0.36, -0.86);
        c.bezierCurveTo(0.9, -0.86, 1.16, -0.4, 1.16, 0);
        c.bezierCurveTo(1.16, 0.4, 0.9, 0.86, 0.36, 0.86);
        c.bezierCurveTo(-0.3, 0.86, -0.7, 0.3, -1.0, 0);
      };
      laid(c, o, trace, fill, () => {
        tones(c, o, 0.3, 0, 0.9, 0.84, '#3c2a40', '#c8a8c0');
        // Green still, towards the stalk.
        dot(c, -0.74, 0, 0.36, 0.4, '#84884c');
        dot(c, 1.06, 0, 0.1, 0.12, '#2c1c2c');
      }, 0, 0.22);
    },
  },
  mosaicMouse: {
    shape: [-0.05, 1.05, 0.66],
    colour: '#8a7a6c',
    icon: [0.27, 0.35],
    draw(c, o) {
      const hunt = o.mood === 'hunt';
      const fur = pick(['#8c7c6e', '#7e7064', '#988674'], o.seed);
      // The tail, whipping as it runs.
      const swing = Math.sin(o.phase) * 0.3 + Math.sin(o.t * 1.3 + o.seed) * 0.08;
      strand(c, o, 0.09, '#c9a79a', () => {
        c.beginPath();
        c.moveTo(-0.9, 0);
        c.bezierCurveTo(-1.4, swing, -1.7, -swing * 1.2, -2.25, swing * 0.8);
      });
      // Four feet, two at a time.
      for (const side of [-1, 1]) {
        for (const [i, x] of [0.42, -0.5].entries()) {
          const step = Math.sin(o.phase + (i + (side > 0 ? 1 : 0)) * Math.PI) * 0.16;
          dot(c, x + step, side * 0.6, 0.2, 0.11, '#d0aa9c');
          oval(c, x + step, side * 0.6, 0.2, 0.11);
          c.lineWidth = Math.max(0.04, o.line);
          c.strokeStyle = DARK;
          c.stroke();
        }
      }
      const body = () => {
        c.beginPath();
        c.moveTo(1.12, 0);
        c.bezierCurveTo(0.9, 0.32, 0.5, 0.46, 0.1, 0.6);
        c.bezierCurveTo(-0.6, 0.78, -1.06, 0.4, -1.06, 0);
        c.bezierCurveTo(-1.06, -0.4, -0.6, -0.78, 0.1, -0.6);
        c.bezierCurveTo(0.5, -0.46, 0.9, -0.32, 1.12, 0);
      };
      laid(c, o, body, fur, () => {
        tones(c, o, -0.2, 0, 0.9, 0.64, '#584a40', '#d6c8b4');
        dot(c, -0.3, 0, 0.6, 0.12, '#685a4e');
      }, 0, 0.2);
      // Ears, laid back when it comes for you.
      for (const side of [-1, 1]) {
        const x = hunt ? 0.3 : 0.4, y = side * (hunt ? 0.46 : 0.5);
        laid(c, o, () => oval(c, x, y, 0.25, 0.21, side * 0.5), '#b89a8c', () => dot(c, x, y, 0.13, 0.1, '#e0b8ac'), 0, 0.2);
        eye(c, 0.74, side * 0.21, hunt ? 0.1 : 0.085, prowl(o), hunt ? '#ffc070' : '#f4e8d0');
      }
      dot(c, 1.1, 0, 0.09, 0.09, '#d08c84');
      // Whiskers.
      c.beginPath();
      for (const side of [-1, 1]) {
        for (const reach of [0.34, 0.5]) {
          c.moveTo(1.0, side * 0.07);
          c.lineTo(1.12 - reach * 0.2, side * (0.2 + reach * 0.7 + Math.sin(o.t * (hunt ? 14 : 3) + reach * 9) * 0.03));
        }
      }
      c.lineWidth = Math.max(0.025, o.line * 0.5);
      c.strokeStyle = DARK;
      c.stroke();
    },
  },
  mosaicWishbone: {
    shape: [-0.05, 1.05, 0.85],
    colour: '#d9c8a0',
    icon: [0.36, 0],
    draw(c, o) {
      const bone = pick(['#e2d4b0', '#d6c69e', '#eadfc0'], o.seed);
      const spread = 0.62 + hash(o.seed, 1) * 0.18;
      for (const side of [-1, 1]) {
        strand(c, o, 0.16, bone, () => {
          c.beginPath();
          c.moveTo(0.62, 0);
          c.bezierCurveTo(0.3, side * 0.5, -0.4, side * spread, -1.0, side * (spread + 0.08));
        });
        dot(c, -1.0, side * (spread + 0.08), 0.14, 0.14, bone);
        oval(c, -1.0, side * (spread + 0.08), 0.14, 0.14);
        c.lineWidth = Math.max(0.05, o.line);
        c.strokeStyle = DARK;
        c.stroke();
      }
      // The flat head where the two arms join.
      laid(c, o, path(c, [[1.06, -0.1], [1.06, 0.1], [0.62, 0.2], [0.44, 0], [0.62, -0.2]]), bone, () => {
        dot(c, 0.8 - o.lx * 0.1, -o.ly * 0.1, 0.3, 0.14, '#b09c74');
      }, 0, 0.2);
    },
  },
  mosaicClaw: {
    shape: [0, 1.1, 0.72],
    colour: '#c0502c',
    icon: [0.36, 0],
    draw(c, o) {
      const shell = pick(['#c2522c', '#b24628', '#cf6234'], o.seed);
      // The joint it was torn off at.
      laid(c, o, path(c, [[-0.56, -0.26], [-1.12, -0.2], [-1.16, 0.16], [-0.56, 0.28]]), shell, () => {
        dot(c, -0.9, 0.1, 0.3, 0.12, '#8a2c1c');
      }, 0, 0.2);
      // The small finger, then the palm and the great one.
      const thumb = () => {
        c.beginPath();
        c.moveTo(0.02, 0.3);
        c.bezierCurveTo(0.4, 0.76, 0.86, 0.7, 1.16, 0.34);
        c.bezierCurveTo(0.86, 0.36, 0.56, 0.3, 0.3, 0.12);
        c.closePath();
      };
      laid(c, o, thumb, shell, () => dot(c, 0.6, 0.56, 0.4, 0.1, '#8a2c1c', -0.2), 0, 0.2);
      const palm = () => {
        c.beginPath();
        c.moveTo(-0.62, -0.2);
        c.bezierCurveTo(-0.4, -0.76, 0.5, -0.86, 1.22, -0.22);
        c.bezierCurveTo(0.82, -0.2, 0.52, -0.04, 0.3, 0.14);
        c.bezierCurveTo(0.1, 0.46, -0.44, 0.52, -0.62, 0.22);
        c.closePath();
      };
      laid(c, o, palm, shell, () => {
        tones(c, o, 0, -0.2, 0.9, 0.56, '#84281a', '#f4b890');
        // The pale teeth along the bite.
        for (let i = 0; i < 4; i++) dot(c, 0.46 + i * 0.17, -0.1 - i * 0.03, 0.05, 0.05, '#f2dcc0');
        dot(c, 1.12, -0.24, 0.12, 0.07, '#4a1c14');
      }, -0.25, 0.2);
    },
  },
  mosaicFoot: {
    shape: [0, 1.1, 0.8],
    colour: '#c9a24a',
    icon: [0.35, 0],
    draw(c, o) {
      const skin = pick(['#caa24a', '#bc9440', '#d6b05a'], o.seed);
      const toes = [[1.12, -0.72, 0.6, -0.2], [1.3, 0.02, 0.7, 0], [1.1, 0.74, 0.6, 0.22], [-0.42, 0.7, -0.2, 0.36]];
      // Claws first, so that the toes lie over them.
      for (const [x, y, kx, ky] of toes) {
        const d = Math.hypot(x - kx, y - ky);
        const ux = (x - kx) / d, uy = (y - ky) / d;
        c.beginPath();
        c.moveTo(x - uy * 0.07, y + ux * 0.07);
        c.lineTo(x + ux * 0.26, y + uy * 0.26);
        c.lineTo(x + uy * 0.07, y - ux * 0.07);
        c.closePath();
        c.fillStyle = DARK;
        c.fill();
      }
      for (const [x, y, kx, ky] of toes) strand(c, o, 0.17, skin, curved(c, 0.06, 0, kx, ky, x, y));
      // The shank, cut off short.
      strand(c, o, 0.26, skin, () => {
        c.beginPath();
        c.moveTo(0.14, 0);
        c.lineTo(-1.08, -0.06);
      });
      dot(c, -1.1, -0.06, 0.1, 0.16, '#efe4c8');
      dot(c, 0.1, 0, 0.26, 0.24, skin);
      dot(c, 0.1 - o.lx * 0.06, -o.ly * 0.06, 0.16, 0.14, '#96702c');
    },
  },
  mosaicLeaf: {
    shape: [0, 1.1, 0.74],
    colour: '#7d9a4c',
    icon: [0.37, 0],
    draw(c, o) {
      const green = pick(['#7e9a4c', '#6f8c44', '#8ea858'], o.seed);
      // A torn outer leaf, frilled at the edge.
      const trace = () => {
        const n = 22;
        c.beginPath();
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU;
          const frill = 1 + (i % 2 ? 0.07 : -0.05) + (hash(o.seed, i % n) - 0.5) * 0.1;
          const taper = 0.74 - 0.2 * Math.cos(a); // narrower at the tip than at the stem
          const x = Math.cos(a) * 1.1 * frill, y = Math.sin(a) * taper * frill;
          if (i) c.lineTo(x, y);
          else c.moveTo(x, y);
        }
        c.closePath();
      };
      laid(c, o, trace, green, () => {
        tones(c, o, 0, 0, 1.1, 0.76, '#4c6a30', '#d4e09a');
        c.beginPath();
        for (const side of [-1, 1]) {
          for (let i = 0; i < 4; i++) {
            c.moveTo(-0.7 + i * 0.4, 0);
            c.lineTo(-0.36 + i * 0.4, side * (0.56 - i * 0.07));
          }
        }
        c.lineWidth = 0.06;
        c.strokeStyle = '#b8cc7c';
        c.stroke();
        // The pale rib.
        c.beginPath();
        c.moveTo(-1.2, -0.1);
        c.lineTo(0.9, -0.03);
        c.lineTo(0.9, 0.03);
        c.lineTo(-1.2, 0.1);
        c.fillStyle = '#e4e8c0';
        c.fill();
      }, 0, 0.19);
    },
  },
  mosaicFish: {
    shape: [0, 1.15, 0.52],
    colour: '#b9ad94',
    icon: [0.35, 0],
    draw(c, o) {
      const bone = pick(['#e0d6bc', '#d4c8aa', '#e8e0cc'], o.seed);
      // Ribs, longest behind the head.
      for (let i = 0; i < 6; i++) {
        const x = 0.34 - i * 0.2, reach = 0.5 - i * 0.055;
        for (const side of [-1, 1]) strand(c, o, 0.06, bone, curved(c, x, 0, x - 0.04, side * reach * 0.6, x - 0.2, side * reach));
      }
      strand(c, o, 0.1, bone, () => {
        c.beginPath();
        c.moveTo(0.5, 0);
        c.lineTo(-0.92, 0);
      });
      // The tail fin and the head, both still on.
      laid(c, o, path(c, [[-0.86, 0], [-1.28, -0.44], [-1.14, 0], [-1.28, 0.44]]), '#a89a80', null, 0, 0.2);
      const head = () => {
        c.beginPath();
        c.moveTo(1.2, 0.04);
        c.bezierCurveTo(0.96, 0.4, 0.62, 0.46, 0.42, 0.42);
        c.quadraticCurveTo(0.54, 0, 0.42, -0.42);
        c.bezierCurveTo(0.62, -0.46, 0.96, -0.36, 1.2, 0.04);
      };
      laid(c, o, head, '#9aa0a2', () => {
        tones(c, o, 0.8, 0, 0.44, 0.42, '#646c72', '#e6ecec');
        dot(c, 0.56, 0, 0.07, 0.3, '#565c62');
      }, 0, 0.18);
      dot(c, 0.86, -0.14, 0.1, 0.1, '#f2ead0');
      dot(c, 0.87, -0.14, 0.055, 0.055, DARK);
      c.beginPath();
      c.moveTo(1.16, 0.08);
      c.lineTo(0.94, 0.2);
      c.lineWidth = Math.max(0.035, o.line * 0.8);
      c.strokeStyle = DARK;
      c.lineCap = 'round';
      c.stroke();
    },
  },
  mosaicUrchin: {
    shape: [0, 1, 1],
    colour: '#4a3040',
    icon: [0.36, 0],
    draw(c, o) {
      const shell = pick(['#4c3242', '#402c40', '#583648'], o.seed);
      // Spines all round, every other one short.
      const n = 26;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + hash(o.seed, i) * 0.12;
        const reach = (i % 2 ? 0.92 : 1.12) + hash(o.seed, i + 30) * 0.1;
        c.moveTo(Math.cos(a) * 0.5, Math.sin(a) * 0.5);
        c.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
      }
      c.lineCap = 'butt';
      c.lineWidth = Math.max(0.07, o.line * 1.4);
      c.strokeStyle = DARK;
      if (o.px >= 11) c.setLineDash([0.14, 0.03]);
      c.stroke();
      c.setLineDash([]);
      laid(c, o, () => oval(c, 0, 0, 0.66, 0.66), shell, () => {
        tones(c, o, 0, 0, 0.66, 0.66, '#261824', '#b88aa0');
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + hash(o.seed, 3);
          dot(c, Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.06, 0.06, '#9a7088');
        }
      }, askew(o), 0.2);
    },
  },
};

// ---------------------------------------------------------------- ground
// Pale tesserae at every scale, a stone here and there off-white, grey or warm; then the bands of a
// border, and at the largest the panels of the room.

const TINTS = [[1, 0.2, 'rgba(255,255,252,0.55)'], [2, 0.16, 'rgba(176,160,132,0.3)'], [3, 0.05, 'rgba(196,150,116,0.3)']];
const SEAM = 'rgba(122,104,80,0.3)';

function tesserae(c, box, g, layer) {
  for (const [n, share, colour] of TINTS) {
    fillCells(c, box, g, colour, (ix, iy, x, y) => {
      if (cellRandom(ix, iy, layer, n) > share) return;
      const k = cellRandom(ix, iy, layer, n + 4);
      c.rect(x + g * (0.05 + k * 0.07), y + g * (0.1 - k * 0.05), g * 0.86, g * (0.84 + k * 0.06));
    });
  }
  c.beginPath();
  for (let x = Math.floor(box.left / g) * g; x <= box.right; x += g) {
    c.moveTo(x, box.top);
    c.lineTo(x, box.bottom);
  }
  for (let y = Math.floor(box.top / g) * g; y <= box.bottom; y += g) {
    c.moveTo(box.left, y);
    c.lineTo(box.right, y);
  }
  c.lineWidth = g * 0.09;
  c.strokeStyle = SEAM;
  c.lineCap = 'butt';
  c.stroke();
}

// The panels of the floor, faintly warm and cool by turns.
function panels(c, box, size) {
  const g = size / 12;
  eachCell(box, size, 0, (ix, iy, x, y) => {
    c.fillStyle = (ix + iy) & 1 ? 'rgba(206,176,128,0.12)' : 'rgba(150,160,170,0.1)';
    c.fillRect(x + g, y + g, size - 2 * g, size - 2 * g);
  });
  tesserae(c, box, g, 0);
}

// A border: two plain courses with a key pattern between them one way, and a plain band the other.
function borders(c, box, size) {
  const g = size / 12;
  tesserae(c, box, g, 1);
  eachCell(box, size, 0, (ix, iy, x, y) => {
    c.fillStyle = 'rgba(92,84,96,0.3)';
    c.fillRect(x, y + g, size, g);
    c.fillRect(x, y + 5 * g, size, g);
    for (let i = 0; i < 6; i++) {
      const kx = x + i * 2 * g;
      c.fillRect(kx, y + 2.5 * g, g, g * 0.5);
      c.fillRect(kx, y + 3 * g, g * 0.5, g * 1.5);
      c.fillRect(kx + 1.5 * g, y + 2.5 * g, g * 0.5, g * 1.5);
      c.fillRect(kx + g, y + 4 * g, g, g * 0.5);
    }
    c.fillStyle = 'rgba(170,98,72,0.26)';
    c.fillRect(x + g, y, g, size);
  });
}

function scattered(c, box, size) {
  tesserae(c, box, size / 12, 2);
}

function stones(c, box, size) {
  tesserae(c, box, size / 12, 3);
}

function chips(c, box, size) {
  tesserae(c, box, size / 12, 4);
}

// Lamplight: the corners of the room fall away a little.
function ambience(c, { width, height }) {
  c.fillStyle = 'rgba(64,40,22,0.05)';
  const d = Math.min(width, height) * 0.16;
  for (let i = 1; i <= 3; i++) {
    const w = (d * i) / 3;
    c.fillRect(0, 0, width, w * 0.5);
    c.fillRect(0, height - w * 0.5, width, w * 0.5);
    c.fillRect(0, 0, w * 0.35, height);
    c.fillRect(width - w * 0.35, 0, w * 0.35, height);
  }
}

export default {
  art,
  ground: {
    base: '#e7dfcc',
    shadow: 'rgba(58,48,44,0.36)',
    dust: '#d6ccb6',
    mottle: ['rgba(255,252,240,0.2)', 'rgba(150,130,100,0.09)'],
    layers: [[6144, panels], [1536, borders], [384, scattered], [96, stones], [24, chips]],
  },
  accent: '#8a4a32',
  ambience,
  tiled: true,
};
