// Windfall's canvas renderer: sky and cloud layers, floating islands, everything on them, and the camera.
//
// The engine state is drawn as it stands; events only feed effects. The world is drawn in tile units
// under one transform. The island is painted once per map onto an offscreen canvas, and patched where
// the ground changes, so that a frame stays cheap on a phone.
import { drawHero, drawIcon, drawTail, moteShape } from './art.js';
import { ell, poly, setTint, star, stroke, INK } from './brush.js';
import { drawCreature, CREATURE_COLOR } from './creatures.js';
import { TIRES } from './arms.js';
import { calm, createFx } from './fx.js';
import { BOSSES, CREATURES, FAMILIES, ISLES, RARITIES, REWARDS } from './content.js';
import { sharpness } from '../frames.js';

const TAU = Math.PI * 2;
const FONT = "ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, sans-serif";
const TILES_NARROW = 11;
const TILES_WIDE = 18;
const PAD = { side: 1, top: 1, bottom: 3 };
const BODY = 0.18; // how far a standing body's centre is drawn above its position
const HERO_LIFT = 0.68;
const TAIL_POINTS = 11;

const SKY = [
  { // Dawn Reach
    sky: ['#5aa9f5', '#a9d4ff', '#ffd0d8', '#ffdf9e'], cloud: ['#ffffff', '#ffe3ea', '#f6b9cf'],
    grass: '#8fd44f', grassLight: '#b4ea6a', grassDark: '#6cb53c', lip: '#4e8f33',
    cliff: ['#7a4550', '#a4634f', '#c98a5c'], flower: ['#ff7fb0', '#ffffff', '#ffd23f'], rock: ['#f2dcc0', '#c79f86', '#96705f'],
  },
  { // Storm Belt
    sky: ['#274a63', '#3d7285', '#6aa4a8', '#a9cfc0'], cloud: ['#c9dde0', '#86aab8', '#5b8094'],
    grass: '#5fc09a', grassLight: '#86dab4', grassDark: '#3f9c80', lip: '#2c6f63',
    cliff: ['#2f3d57', '#465776', '#66799a'], flower: ['#fff36b', '#d8fbff', '#8fd8ff'], rock: ['#d5e2ec', '#8ea4bd', '#5d708e'],
  },
  { // Night Crown
    sky: ['#140c33', '#291a5c', '#4a2f80', '#8a4f8f'], cloud: ['#7f68b8', '#56428f', '#3c2c70'],
    grass: '#6d74c9', grassLight: '#8e98e4', grassDark: '#5359a8', lip: '#343a80',
    cliff: ['#211444', '#38266a', '#54398a'], flower: ['#7ffcff', '#ff9df0', '#fff8b0'], rock: ['#c9c2f0', '#8b7fc0', '#5a4d8c'],
  },
];

const RARITY_COLOR = { common: '#ffffff', rare: '#8fd4ff', legendary: '#ffd23f' };
const REWARD_COLOR = { charm: '#c58bff', pick: '#ff8fd2', hone: '#7cc8ff', arms: '#ffb03a', feast: '#8fe06a' };
const ISLE_COLOR = { boss: '#ff5f8a', lair: '#ff5f8a', vault: '#ffd23f', shrine: '#a58bff', peddler: '#35d6c0' };
const TWIST_COLOR = { swift: '#38e8ff', splitting: '#7dff5a', shielded: '#4f9dff', bursting: '#ff8a1f', raging: '#ff3b3b', charged: '#ffe93d', dragging: '#d27bff' };
// Each kind of blast: its colour, and what it throws about.
const BLASTS = {
  gourd: { color: '#ff9d2e', bits: '#ffb347', puffs: '#fff3d6', shake: 1.5 },
  meteor: { color: '#ff5a1f', bits: '#ffd23f', puffs: '#8a5a5a', shake: 3 },
  bloom: { color: '#ff6fb0', bits: '#7fd04a', shake: 0.8 },
  thorns: { color: '#6fce45', bits: '#3f8a2e', shake: 1 },
  powder: { color: '#ffb02e', bits: '#5a4a6a', puffs: '#d8cfe0', shake: 1.5 },
  fire: { color: '#ff6a1f', bits: '#ffd23f', shake: 0.5 },
  frost: { color: '#8fe0ff', bits: '#e8faff', shake: 1 },
  static: { color: '#7fe9ff', bits: '#fff35c', shake: 3 },
  divebomb: { color: '#bff3ff', bits: '#ffffff', puffs: '#ffffff', shake: 5 },
  decoy: { color: '#9fc8ff', bits: '#ffffff', shake: 2 },
  strike: { color: '#ffe93d', bits: '#fff8b0', shake: 2 },
  blast: { color: '#ff3b2e', bits: '#ffd23f', puffs: '#6b4a5a', shake: 3 },
  burst: { color: '#ffd27a', bits: '#fff0c0', puffs: '#fff6dc', shake: 2.5 },
  erupt: { color: '#c07c3e', bits: '#7a4526', puffs: '#d9b48a', shake: 3 },
  slam: { color: '#ff8a5a', bits: '#c9a27a', puffs: '#e8d8c4', shake: 5 },
};
// The ground a blow will strike, and the part of it already claimed. Saturated enough to stay red on grass.
const BED = 'rgba(245,20,70,0.4)';
const FILL = 'rgba(225,0,30,0.62)';
const SHOT_KINDS = ['pebble', 'meteor', 'gullwing', 'crescent', 'splinter', 'shard', 'bee', 'quill', 'thistle', 'seed', 'wisp', 'feather', 'spark', 'eclipse'];
const BLINK = 0.05; // how long a struck boss shows white
const BLINK_GAP = 0.35;
const SHOT_SIZE = 1.6; // tiles covered by a shot sprite
const BLADE = [0.05, -0.15, 0.52, -0.12, 0.3, 0.16, 0, 0.18];
// By flow tier: points of wake behind the hero, and how solid it is.
const WAKE = [[0, 0], [7, 0.45], [11, 0.6], [15, 0.75], [19, 0.9]];
const WAKE_POINTS = 19;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const mix = (a, b, k) => a + (b - a) * k;
const noise = (x, y, k = 0) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

function sheet(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

// ---------------------------------------------------------------- the island

// Closed outlines of the land, following tile edges with the land on the right.
function traceCoast(map) {
  const { w, h, tiles } = map;
  const land = (x, y) => x >= 0 && y >= 0 && x < w && y < h && tiles[y * w + x] !== 'void';
  const from = new Map();
  const edge = (x, y, dx, dy) => {
    const key = y * (w + 1) + x;
    if (!from.has(key)) from.set(key, []);
    from.get(key).push({ x, y, dx, dy });
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!land(x, y)) continue;
      if (!land(x, y - 1)) edge(x, y, 1, 0);
      if (!land(x + 1, y)) edge(x + 1, y, 0, 1);
      if (!land(x, y + 1)) edge(x + 1, y + 1, -1, 0);
      if (!land(x - 1, y)) edge(x, y + 1, 0, -1);
    }
  }
  const loops = [];
  for (const list of from.values()) {
    while (list.length) {
      let e = list.pop();
      const loop = [];
      while (e) {
        loop.push({ x: e.x, y: e.y });
        const next = from.get((e.y + e.dy) * (w + 1) + e.x + e.dx);
        if (!next?.length) break;
        // Where two tiles touch at a corner, turning right keeps their outlines apart.
        let pick = next.findIndex((n) => n.dx === -e.dy && n.dy === e.dx);
        if (pick < 0) pick = 0;
        e = next.splice(pick, 1)[0];
      }
      loops.push(loop);
    }
  }
  return loops;
}

// Turn stair-stepped tile edges into a soft, slightly ragged coastline.
function soften(loop) {
  const n = loop.length;
  let pts = loop.map((p, i) => {
    const a = loop[(i + n - 1) % n];
    const b = loop[(i + 1) % n];
    const x = (a.x + p.x * 2 + b.x) / 4;
    const y = (a.y + p.y * 2 + b.y) / 4;
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const out = noise(p.x, p.y) * 0.22 - 0.04;
    return { x: x + ((b.y - a.y) / d) * out, y: y - ((b.x - a.x) / d) * out };
  });
  for (let pass = 0; pass < 2; pass++) {
    const next = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      next.push({ x: mix(a.x, b.x, 0.25), y: mix(a.y, b.y, 0.25) }, { x: mix(a.x, b.x, 0.75), y: mix(a.y, b.y, 0.75) });
    }
    pts = next;
  }
  return pts;
}

// Paints the island, or only `area` of it ({x0,y0,x1,y1} in tiles) when the ground has changed there.
// Everything is placed by tile position alone, so a patch meets its surroundings without a seam.
function paintIsland(canvas, map, skyIndex, T, area) {
  const pal = SKY[skyIndex];
  const c = canvas.getContext('2d');
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (area) {
    const x = Math.floor((area.x0 + PAD.side) * T);
    const y = Math.floor((area.y0 + PAD.top) * T);
    const w = Math.ceil((area.x1 + PAD.side) * T) - x;
    const h = Math.ceil((area.y1 + PAD.top) * T) - y;
    c.clearRect(x, y, w, h);
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
  }
  c.setTransform(T, 0, 0, T, PAD.side * T, PAD.top * T);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const at = (x, y) => (x < 0 || y < 0 || x >= map.w || y >= map.h ? 'void' : map.tiles[y * map.w + x]);
  // Tiles that can reach into the area: cliffs hang a long way down, rocks stand a little up.
  const x0 = area ? Math.max(0, area.x0 - 2) : 0;
  const x1 = area ? Math.min(map.w, area.x1 + 2) : map.w;
  const y0 = area ? Math.max(0, area.y0 - 5) : 0;
  const y1 = area ? Math.min(map.h, area.y1 + 2) : map.h;
  const each = (fn) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) fn(x, y);
  };

  const coast = new Path2D();
  for (const loop of traceCoast(map)) {
    soften(loop).forEach((p, i) => (i ? coast.lineTo(p.x, p.y) : coast.moveTo(p.x, p.y)));
    coast.closePath();
  }

  // Hanging rock below every southern shore.
  const shore = [];
  each((x, y) => {
    if (at(x, y) !== 'void' && at(x, y + 1) === 'void') shore.push([x, y]);
  });
  for (const [x, y] of shore) {
    const long = 0.95 + noise(x, y, 1) * 1.15;
    const mid = x + 0.3 + noise(x, y, 2) * 0.4;
    poly(c, [x - 0.12, y + 1, x + 1.12, y + 1, mid + 0.16, y + 1 + long * 0.8, mid, y + 1 + long, mid - 0.2, y + 1 + long * 0.7], pal.cliff[0]);
    poly(c, [x - 0.05, y + 1, mid, y + 1, mid - 0.04, y + 1 + long * 0.78], pal.cliff[1]);
  }
  // The cliff face: the coastline pushed down, darkest at the bottom.
  const bands = [[1, pal.cliff[0]], [0.88, pal.cliff[0]], [0.76, pal.cliff[1]], [0.64, pal.cliff[1]], [0.52, pal.cliff[1]], [0.4, pal.cliff[2]], [0.3, pal.cliff[2]], [0.2, pal.cliff[2]]];
  for (const [depth, color] of bands) {
    c.save();
    c.translate(0, depth);
    c.fillStyle = color;
    c.fill(coast);
    c.restore();
  }
  for (const [x, y] of shore) {
    for (let i = 0; i < 2; i++) {
      const sx = x + 0.2 + i * 0.5 + noise(x, y, 3 + i) * 0.2;
      const sy = y + 1.2 + noise(x, y, 5 + i) * 0.35;
      c.strokeStyle = pal.cliff[0];
      c.lineWidth = 0.07;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(sx + noise(x, y, 7 + i) * 0.16 - 0.08, sy + 0.45);
      c.stroke();
    }
  }

  // The meadow on top.
  c.fillStyle = pal.grass;
  c.fill(coast);
  c.save();
  c.clip(coast);
  each((x, y) => {
    if (at(x, y) === 'void') return;
    const n = noise(x, y, 11);
    if (n < 0.22) ell(c, x + noise(x, y, 12), y + noise(x, y, 13), 0.8 + n * 2, 0.4 + n, n < 0.11 ? pal.grassLight + '70' : pal.grassDark + '38');
  });
  c.lineWidth = 0.62;
  c.strokeStyle = pal.grassLight;
  c.stroke(coast);
  c.lineWidth = 0.2;
  c.strokeStyle = pal.lip;
  c.stroke(coast);
  each((x, y) => {
    if (at(x, y) !== 'ground') return;
    const n = noise(x, y, 21);
    const px = x + 0.2 + noise(x, y, 22) * 0.6;
    const py = y + 0.25 + noise(x, y, 23) * 0.6;
    if (n < 0.2) {
      c.strokeStyle = pal.grassDark;
      c.lineWidth = 0.055;
      c.beginPath();
      for (const [dx, dy] of [[-0.13, -0.14], [0, -0.21], [0.13, -0.14]]) {
        c.moveTo(px + dx * 0.4, py);
        c.lineTo(px + dx, py + dy);
      }
      c.stroke();
    } else if (n < 0.27) {
      const color = pal.flower[Math.floor(noise(x, y, 24) * 3)];
      for (let i = 0; i < 4; i++) ell(c, px + Math.cos(i * 1.57) * 0.07, py + Math.sin(i * 1.57) * 0.07, 0.055, 0.055, color);
      ell(c, px, py, 0.04, 0.04, '#ff9d1f');
    } else if (n < 0.31) {
      ell(c, px, py, 0.1, 0.07, pal.rock[1]);
      ell(c, px - 0.02, py - 0.025, 0.06, 0.035, pal.rock[0]);
    }
  });
  c.restore();
  // Grass drips over the lip of each southern cliff.
  for (const [x, y] of shore) {
    for (let i = 0; i < 2; i++) {
      const px = x + 0.25 + i * 0.5 + noise(x, y, 31 + i) * 0.15;
      ell(c, px, y + 0.98, 0.14, 0.1 + noise(x, y, 33 + i) * 0.22, pal.lip);
    }
  }
  c.lineWidth = 0.055;
  c.strokeStyle = INK + 'aa';
  c.stroke(coast);

  // Obstacles, north to south so nearer ones overlap farther ones.
  each((x, y) => {
    const tile = at(x, y);
    if (tile === 'thorn') paintThorn(c, x, y);
    else if (tile === 'rock') paintRock(c, x, y, pal);
    else if (tile === 'vent') paintVent(c, x, y, pal);
  });
  c.restore();
}

function paintThorn(c, x, y) {
  ell(c, x + 0.5, y + 0.55, 0.56, 0.48, '#5a2f4a');
  c.lineWidth = 0.1;
  c.strokeStyle = '#8c3566';
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.ellipse(x + 0.35 + i * 0.15, y + 0.5 + (i % 2) * 0.12, 0.3, 0.2, i * 1.1, 0, TAU);
    c.stroke();
  }
  for (const [dx, dy] of [[0.18, 0.4], [0.5, 0.18], [0.82, 0.38], [0.3, 0.78], [0.72, 0.74], [0.5, 0.52]]) {
    poly(c, [x + dx - 0.11, y + dy + 0.1, x + dx, y + dy - 0.24, x + dx + 0.11, y + dy + 0.1], '#fff0d0', 0.04);
    poly(c, [x + dx - 0.045, y + dy - 0.1, x + dx, y + dy - 0.24, x + dx + 0.045, y + dy - 0.1], '#ff2f55');
  }
}

function paintRock(c, x, y, pal) {
  const n = noise(x, y, 41);
  ell(c, x + 0.5, y + 0.86, 0.64, 0.28, 'rgba(40,20,60,0.3)');
  poly(c, [x, y + 0.3, x + 0.06, y + 0.95, x + 0.5, y + 1.03, x + 0.95, y + 0.94, x + 1, y + 0.3], pal.rock[2], 0.06);
  poly(c, [x, y + 0.3, x + 0.06, y + 0.95, x + 0.45, y + 1.02, x + 0.4, y + 0.4], pal.rock[1]);
  const lift = 0.3 + n * 0.14;
  poly(c, [x - 0.02, y + 0.22, x + 0.2, y - lift + 0.12, x + 0.62, y - lift, x + 0.96, y - lift + 0.25, x + 1.02, y + 0.35, x + 0.7, y + 0.58, x + 0.22, y + 0.55], pal.rock[0], 0.06);
  poly(c, [x + 0.3, y - lift + 0.28, x + 0.62, y - lift + 0.12, x + 0.74, y + 0.18], 'rgba(255,255,255,0.45)');
  if (n > 0.55) ell(c, x + 0.3, y + 0.3, 0.17, 0.09, pal.grass);
}

function paintVent(c, x, y, pal) {
  ell(c, x + 0.5, y + 0.52, 0.56, 0.46, pal.rock[1], 0.06);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    ell(c, x + 0.5 + Math.cos(a) * 0.45, y + 0.52 + Math.sin(a) * 0.36, 0.13, 0.11, pal.rock[0], 0.04);
  }
  ell(c, x + 0.5, y + 0.52, 0.3, 0.23, '#2b4a78', 0.04);
}

// ---------------------------------------------------------------- sprites

function cloudSprite(colors, seed) {
  const canvas = sheet(384, 192);
  const c = canvas.getContext('2d');
  const lumps = [];
  for (let i = 0; i < 9; i++) {
    const k = i / 8;
    const r = 26 + Math.sin(k * Math.PI) * 34 + noise(seed, i) * 14;
    lumps.push([50 + k * 284, 122 - r * 0.35 + noise(seed, i, 1) * 16, r]);
  }
  for (const [color, dx, dy, s] of [[colors[2], 0, 14, 1], [colors[1], 0, 4, 0.97], [colors[0], -6, -6, 0.8]]) {
    c.fillStyle = color;
    c.beginPath();
    for (const [x, y, r] of lumps) {
      c.moveTo(x + dx + r * s, y + dy);
      c.arc(x + dx, y + dy, r * s, 0, TAU);
    }
    c.fill();
  }
  return canvas;
}

// Friendly shots are cool white, gold and blue; hostile ones are rimmed in hot red so they never blur together.
function shotSprite(kind, px) {
  const canvas = sheet(SHOT_SIZE * px, SHOT_SIZE * px);
  const c = canvas.getContext('2d');
  c.setTransform(px, 0, 0, px, canvas.width / 2, canvas.height / 2);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const danger = () => {
    ell(c, 0, 0, 0.34, 0.34, 'rgba(255,45,60,0.35)');
    ell(c, 0, 0, 0.26, 0.26, '#ff2d45', 0.055);
  };
  if (kind === 'pebble') {
    poly(c, [-0.7, 0, 0, -0.15, 0, 0.15], 'rgba(255,255,255,0.75)');
    ell(c, 0, 0, 0.2, 0.18, '#f4f7ff', 0.075);
    ell(c, -0.05, -0.05, 0.07, 0.05, '#ffffff');
    ell(c, 0.06, 0.05, 0.06, 0.05, '#a8b6d8');
  } else if (kind === 'meteor') {
    poly(c, [-0.75, 0, -0.05, -0.24, -0.05, 0.24], 'rgba(255,138,30,0.8)');
    poly(c, [-0.5, 0, 0, -0.13, 0, 0.13], '#ffe45c');
    ell(c, 0.05, 0, 0.23, 0.22, '#a8462a', 0.065);
    ell(c, 0.12, -0.05, 0.09, 0.08, '#ffd23f');
  } else if (kind === 'crescent') {
    c.beginPath();
    c.arc(-0.2, 0, 0.62, -1.25, 1.25);
    c.arc(-0.55, 0, 0.7, 0.85, -0.85, true);
    c.closePath();
    c.fillStyle = 'rgba(214,255,238,0.92)';
    c.fill();
    c.lineWidth = 0.06;
    c.strokeStyle = '#1f9a86';
    c.stroke();
  } else if (kind === 'splinter') {
    poly(c, [0.46, 0, 0, -0.13, -0.46, 0, 0, 0.13], '#ffe45c', 0.065, '#8a5a10');
    poly(c, [0.3, 0, 0, -0.05, -0.2, 0], '#ffffff');
  } else if (kind === 'shard') {
    poly(c, [0.44, 0, -0.05, -0.17, -0.38, 0, -0.05, 0.17], '#bff0ff', 0.065, '#1f6fb0');
    poly(c, [0.3, 0, -0.05, -0.08, -0.15, 0], '#ffffff');
  } else if (kind === 'bee') {
    ell(c, -0.06, -0.2, 0.15, 0.11, 'rgba(255,255,255,0.9)', 0.04, INK, -0.5);
    ell(c, -0.06, 0.2, 0.15, 0.11, 'rgba(255,255,255,0.9)', 0.04, INK, 0.5);
    ell(c, 0, 0, 0.27, 0.17, '#ffcf2e', 0.065);
    c.fillStyle = INK;
    for (const x of [-0.14, 0.02]) c.fillRect(x, -0.15, 0.07, 0.3);
    ell(c, 0.2, 0, 0.1, 0.11, INK);
  } else if (kind === 'quill') {
    poly(c, [0.5, 0, 0.05, -0.13, -0.34, -0.1, -0.24, 0, -0.4, 0.1, 0.05, 0.13], '#ffffff', 0.06, '#2f7fe8');
    c.fillStyle = '#2f7fe8';
    c.fillRect(-0.45, -0.018, 0.8, 0.036);
  } else if (kind === 'thistle') {
    star(c, 0, 0, 0.32, 0.16, 9, 0, '#c77bff', 0.055, '#47207a');
    ell(c, 0, 0, 0.1, 0.1, '#f3dcff');
  } else if (kind === 'gullwing') {
    c.beginPath();
    c.moveTo(-0.55, -0.34);
    c.quadraticCurveTo(0.3, -0.55, 0.48, -0.02);
    c.quadraticCurveTo(0.55, 0.45, 0.18, 0.56);
    c.quadraticCurveTo(0.25, 0, -0.05, -0.1);
    c.quadraticCurveTo(-0.25, -0.18, -0.55, -0.34);
    c.fillStyle = '#ffffff';
    c.fill();
    c.lineWidth = 0.08;
    c.strokeStyle = INK;
    c.stroke();
    c.beginPath();
    c.moveTo(-0.3, -0.3);
    c.quadraticCurveTo(0.26, -0.3, 0.3, 0.36);
    c.lineWidth = 0.1;
    c.strokeStyle = '#2f7fe8';
    c.stroke();
  } else if (kind === 'seed') {
    danger();
    ell(c, 0.02, 0, 0.17, 0.12, '#ffe45c');
    ell(c, 0.07, -0.03, 0.06, 0.045, '#ffffff');
  } else if (kind === 'wisp') {
    danger();
    ell(c, 0, 0, 0.17, 0.17, '#c9a4ff');
    ell(c, 0, 0, 0.09, 0.09, '#ffffff');
  } else if (kind === 'spark') {
    ell(c, 0, 0, 0.45, 0.45, 'rgba(255,45,60,0.3)');
    star(c, 0, 0, 0.44, 0.22, 7, 0, '#ff2d45', 0.05);
    star(c, 0, 0, 0.3, 0.13, 6, 0.4, '#ffe93d');
    ell(c, 0, 0, 0.1, 0.1, '#ffffff');
  } else if (kind === 'feather') {
    ell(c, 0, 0, 0.5, 0.21, 'rgba(255,45,60,0.35)');
    poly(c, [0.46, 0, 0.1, -0.16, -0.3, -0.11, -0.24, 0, -0.42, 0.1, 0.1, 0.16], '#ff6a1f', 0.065, '#8c1024');
    c.fillStyle = '#ffe0a0';
    c.fillRect(-0.45, -0.022, 0.82, 0.044);
  } else {
    ell(c, 0, 0, 0.35, 0.35, 'rgba(255,60,130,0.4)');
    ell(c, 0, 0, 0.27, 0.27, '#ff2d6e', 0.05);
    ell(c, 0, 0, 0.17, 0.17, '#1c0f33');
    ell(c, -0.05, -0.05, 0.045, 0.045, '#ffffff');
  }
  return canvas;
}

const DIRECTED = new Set(['pebble', 'meteor', 'crescent', 'splinter', 'shard', 'bee', 'quill', 'seed', 'feather']);

// A sprite covering `span` tiles, drawn once around its middle.
function stamp(px, span, draw) {
  const canvas = sheet(span * px, span * px);
  const c = canvas.getContext('2d');
  c.setTransform(px, 0, 0, px, canvas.width / 2, canvas.height / 2);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  draw(c);
  return { img: canvas, span };
}

function radial(size, stops) {
  const canvas = sheet(size, size);
  const c = canvas.getContext('2d');
  const half = size / 2;
  const g = c.createRadialGradient(half, half, 0, half, half, half);
  for (const [at, color] of stops) g.addColorStop(at, color);
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  return canvas;
}

// Things that appear many at a time, or cost many paths, are painted once.
function makeArt(px) {
  const bloom = (petal, heart) => (c) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      ell(c, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.2, 0.11, '#5cb83a', 0.045, INK, a);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      poly(c, [Math.cos(a - 0.45) * 0.12, Math.sin(a - 0.45) * 0.12, Math.cos(a) * 0.36, Math.sin(a) * 0.36, Math.cos(a + 0.45) * 0.12, Math.sin(a + 0.45) * 0.12], petal, 0.045);
    }
    ell(c, 0, 0, 0.14, 0.14, heart, 0.045);
    ell(c, -0.04, -0.04, 0.045, 0.045, '#ffffff');
  };
  const head = (body, spike, core) => (c) => {
    star(c, 0, 0, 0.98, 0.6, 8, 0, spike, 0.08);
    ell(c, 0, 0, 0.66, 0.66, body, 0.08);
    ell(c, -0.2, -0.22, 0.24, 0.16, '#ffffff', 0, INK, -0.6);
    star(c, 0.06, 0.08, 0.32, 0.13, 5, -1.57, core, 0.05);
  };
  return {
    bloom: stamp(px, 0.9, bloom('#ff5fa8', '#ffd23f')),
    bud: stamp(px, 0.9, (c) => {
      for (const s of [-1, 1]) ell(c, s * 0.19, 0.12, 0.2, 0.1, '#5cb83a', 0.045, INK, s * -0.5);
      poly(c, [0, -0.3, 0.17, 0, 0, 0.18, -0.17, 0], '#c9508a', 0.05);
    }),
    fire: stamp(px, 2.2, (c) => {
      ell(c, 0, 0, 1.05, 0.72, 'rgba(90,30,20,0.3)');
      ell(c, 0, 0, 0.92, 0.62, 'rgba(255,80,10,0.55)');
      ell(c, -0.1, 0.02, 0.58, 0.36, 'rgba(255,190,30,0.6)');
    }),
    flame: stamp(px, 0.7, (c) => {
      c.beginPath();
      c.moveTo(0, -0.32);
      c.quadraticCurveTo(0.26, 0, 0.13, 0.17);
      c.quadraticCurveTo(0, 0.28, -0.13, 0.17);
      c.quadraticCurveTo(-0.26, 0, 0, -0.32);
      c.fillStyle = '#ff7a1f';
      c.fill();
      ell(c, 0, 0.1, 0.08, 0.12, '#ffe45c');
    }),
    star: stamp(px, 2.2, head('#ffd23f', '#f0f4ff', '#ff5a8a')),
    comet: stamp(px, 2.2, head('#ff8a2a', '#ffdf6a', '#ffffff')),
    sun: stamp(px, 2, (c) => {
      star(c, 0, 0, 0.95, 0.66, 12, 0, '#ff9d1f', 0.06);
      ell(c, 0, 0, 0.6, 0.6, '#ffd23f', 0.06);
      ell(c, -0.14, -0.16, 0.24, 0.18, '#fff6c4');
    }),
    sweat: stamp(px, 0.6, (c) => {
      c.beginPath();
      c.moveTo(0, -0.22);
      c.quadraticCurveTo(0.19, 0.04, 0.13, 0.13);
      c.quadraticCurveTo(0, 0.26, -0.13, 0.13);
      c.quadraticCurveTo(-0.19, 0.04, 0, -0.22);
      c.fillStyle = '#9fe4ff';
      c.fill();
      c.lineWidth = 0.05;
      c.strokeStyle = INK;
      c.stroke();
      ell(c, -0.05, 0.07, 0.035, 0.055, '#ffffff');
    }),
    ice: stamp(px, 2.6, (c) => {
      poly(c, [-0.95, -0.55, -0.35, -1.12, 0.6, -1, 1.02, -0.3, 0.9, 0.85, 0.2, 1.05, -0.8, 0.9, -1.05, 0.2], 'rgba(150,225,255,0.34)', 0.09, '#2f8fd0');
      poly(c, [-0.75, -0.45, -0.32, -0.88, 0.1, -0.84, -0.6, 0.2], 'rgba(255,255,255,0.7)');
      stroke(c, [0.45, 0.75, 0.75, 0.45], '#ffffff', 0.09);
    }),
    stun: stamp(px, 0.44, (c) => star(c, 0, 0, 0.2, 0.09, 5, -1.57, '#ffe93d', 0.045)),
    twist: Object.fromEntries(Object.keys(TWIST_COLOR).map((id) => [id, stamp(px, 0.54, (c) => {
      ell(c, 0, 0, 0.23, 0.23, TWIST_COLOR[id], 0.055);
      if (id === 'swift') for (const x of [-0.08, 0.06]) stroke(c, [x - 0.04, -0.1, x + 0.06, 0, x - 0.04, 0.1], INK, 0.05);
      else if (id === 'splitting') for (const [x, y] of [[0, -0.09], [-0.09, 0.07], [0.09, 0.07]]) ell(c, x, y, 0.055, 0.055, INK);
      else if (id === 'shielded') poly(c, [-0.11, -0.11, 0.11, -0.11, 0.1, 0.04, 0, 0.14, -0.1, 0.04], INK);
      else if (id === 'bursting') star(c, 0, 0, 0.17, 0.07, 7, 0, INK);
      else if (id === 'raging') {
        stroke(c, [-0.12, -0.08, -0.02, -0.02], INK, 0.055);
        stroke(c, [0.12, -0.08, 0.02, -0.02], INK, 0.055);
        stroke(c, [-0.09, 0.1, 0, 0.05, 0.09, 0.1], INK, 0.055);
      } else if (id === 'charged') poly(c, [0.05, -0.17, -0.11, 0.03, -0.01, 0.03, -0.05, 0.17, 0.11, -0.04, 0.01, -0.04], INK);
      else {
        for (const r of [0.14, 0.07]) {
          c.beginPath();
          c.arc(0, 0, r, 0.6, 5.2);
          c.lineWidth = 0.045;
          c.strokeStyle = INK;
          c.stroke();
        }
      }
    })])),
    cracks: [0, 1, 2, 3].map((n) => stamp(px, 1.1, (c) => {
      // The tile has darkened and split across, with a couple of branches off the split.
      c.fillStyle = 'rgba(120,70,40,0.3)';
      c.beginPath();
      c.roundRect(-0.48, -0.48, 0.96, 0.96, 0.22);
      c.fill();
      if (n % 2) c.rotate(Math.PI / 2);
      const p = [-0.52];
      p.push(noise(n, 1) * 0.3 - 0.15);
      for (let i = 1; i < 4; i++) p.push(-0.52 + i * 0.26, (noise(n, i, 2) - 0.5) * 0.45);
      p.push(0.52, noise(n, 5) * 0.3 - 0.15);
      stroke(c, p, '#5a2c22', 0.07);
      for (const [i, way] of [[2, -1], [4, 1]]) stroke(c, [p[i], p[i + 1], p[i] + 0.1, p[i + 1] + way * 0.2, p[i] + 0.05, p[i + 1] + way * 0.36], '#5a2c22', 0.045);
    })),
    rage: radial(96, [[0, 'rgba(255,30,20,0.95)'], [0.55, 'rgba(255,30,20,0.6)'], [1, 'rgba(255,40,30,0)']]),
    // Clear in the middle, night at the rim: stretched over the hero when the light is small.
    dark: radial(384, [[0, 'rgba(12,6,34,0)'], [0.56, 'rgba(12,6,34,0)'], [0.76, 'rgba(12,6,34,0.55)'], [1, 'rgba(12,6,34,0.9)']]),
  };
}

// ---------------------------------------------------------------- the view

export function createView(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false }); // the sky covers all of it, so there is nothing to blend
  const fx = createFx();

  let width = 0;
  let height = 0;
  let dpr = 1;
  let unit = 36; // CSS px per tile
  let S = 72; // device px per tile
  let viewW = 11;
  let viewH = 20;

  let map = null;
  let skyIndex = 0;
  let island = null;
  let islandT = 0;
  let skyImage = null;
  let vignette = null;
  let near = null; // the island about the screen, at the screen's own size: { img, x, y }, its corner in device px
  let clouds = null;
  let scaled = null; // the clouds at the two sizes they are drawn, for each layer
  let sprites = null;
  let moteImg = null;
  let heartImg = null;
  let shadowImg = null;
  let glowImg = null;
  let zImg = null;
  const icons = new Map();

  let clock = 0;
  const cam = { x: 0, y: 0, lookX: 0, lookY: 0, snap: true };
  let left = 0; // tile coordinates of the screen's top-left corner
  let top = 0;
  let offX = 0; // device px translation of the world
  let offY = 0;
  let stick = null;
  let hurt = 0;
  let glare = 0; // a brief white wash over the whole screen
  let flashLight = 0;
  let nextStorm = 3;
  let storm = null;
  let turn = 0; // seconds left of the wind that ends an ambush
  let dirty = null; // the part of the island image the ground has outgrown
  let patched = 0;
  const meta = new Map(); // enemy id -> {born, x, y}
  const fallers = []; // foes and lumps of ground on their way down
  const tail = new Float32Array(TAIL_POINTS * 2);
  const tailDraw = new Float32Array(TAIL_POINTS * 2);
  let tailReady = false;
  const wake = new Float32Array(WAKE_POINTS * 2);
  let wakeWait = 0;
  let wakeReady = false;
  const ghosts = Array.from({ length: 6 }, () => ({ x: 0, y: 0, age: 1 }));
  let ghostNext = 0;
  let ghostWait = 0;
  const order = [];
  const heroArgs = { t: 0, fx: 0, fy: 1, moving: false, flying: false, spread: 0, wings: 0 };
  let art = null;

  // ---------------------------------------------------------------- setup

  let insetTop = 0;
  let insetBottom = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width || canvas.clientWidth || 390;
    height = rect.height || canvas.clientHeight || 700;
    dpr = sharpness(width, height);
    // The HUD sits inside the safe area (notch, home bar), so the edge arrows must clear it too.
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)';
    document.body.append(probe);
    const pad = getComputedStyle(probe);
    insetTop = parseFloat(pad.paddingTop) || 0;
    insetBottom = parseFloat(pad.paddingBottom) || 0;
    probe.remove();
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    unit = width / clamp(width / (height / 16), TILES_NARROW, TILES_WIDE);
    S = unit * dpr;
    viewW = width / unit;
    viewH = height / unit;
    icons.clear();
    skyImage = null;
    scaled = null;
    near = null;
    vignette = null;
    const px = Math.round(S);
    sprites = {};
    for (const kind of SHOT_KINDS) sprites[kind] = shotSprite(kind, px);
    art = makeArt(px);
    moteImg = sheet(px * 0.8, px * 0.8);
    let c = moteImg.getContext('2d');
    c.setTransform(moteImg.width / 2, 0, 0, moteImg.width / 2, moteImg.width / 2, moteImg.width / 2);
    c.lineJoin = 'round';
    ell(c, 0, 0, 0.95, 0.95, 'rgba(255,238,140,0.4)');
    moteShape(c, 0, 0, 0.8, 0.14);
    heartImg = sheet(px * 0.8, px * 0.8);
    drawIcon(heartImg, 'ui', 'heart');
    shadowImg = sheet(64, 64);
    c = shadowImg.getContext('2d');
    let g = c.createRadialGradient(32, 32, 8, 32, 32, 32);
    g.addColorStop(0, 'rgba(35,15,60,0.5)');
    g.addColorStop(0.7, 'rgba(35,15,60,0.32)');
    g.addColorStop(1, 'rgba(35,15,60,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    glowImg = sheet(128, 128);
    c = glowImg.getContext('2d');
    g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.45, 'rgba(255,240,170,0.4)');
    g.addColorStop(1, 'rgba(255,240,170,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    zImg = sheet(px * 0.5, px * 0.5);
    c = zImg.getContext('2d');
    c.setTransform(zImg.width, 0, 0, zImg.width, 0, 0);
    c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0.24, 0.24);
    c.lineTo(0.76, 0.24);
    c.lineTo(0.24, 0.76);
    c.lineTo(0.76, 0.76);
    for (const [color, w] of [[INK, 0.3], ['#ffffff', 0.13]]) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.stroke();
    }
    if (map && islandT !== tilePixels()) bake();
  }

  // Large enough to look crisp, small enough for a phone's canvas memory.
  const tilePixels = () => Math.min(64, Math.round(S));

  function bake() {
    islandT = tilePixels();
    island = sheet((map.w + PAD.side * 2) * islandT, (map.h + PAD.top + PAD.bottom) * islandT);
    paintIsland(island, map, skyIndex, islandT);
    dirty = null;
    near = null;
  }

  function soil(tiles) {
    for (const { x, y } of tiles) {
      dirty ??= { x0: x, y0: y, x1: x + 1, y1: y + 1 };
      dirty.x0 = Math.min(dirty.x0, x);
      dirty.y0 = Math.min(dirty.y0, y);
      dirty.x1 = Math.max(dirty.x1, x + 1);
      dirty.y1 = Math.max(dirty.y1, y + 1);
    }
  }

  // Ground that changed is repainted in one patch, a few times a second at most.
  function patch() {
    if (!dirty || clock - patched < 0.1) return;
    patched = clock;
    const area = { x0: dirty.x0 - 1, y0: dirty.y0 - 1, x1: dirty.x1 + 1, y1: dirty.y1 + 4 };
    paintIsland(island, map, skyIndex, islandT, area);
    if (near) enlarge(area);
    dirty = null;
  }

  function reset(state) {
    map = null;
    island = null;
    hurt = 0;
    glare = 0;
    fx.clear();
    meta.clear();
    adopt(state);
  }

  // A new map object means a new island: repaint, forget the old effects and jump the camera there.
  function adopt(state) {
    const sky = state.progress.sky;
    if (sky !== skyIndex || !clouds) {
      skyIndex = sky;
      skyImage = null;
      scaled = null;
      clouds = [0, 1, 2, 3].map((i) => cloudSprite(SKY[sky].cloud, i + sky * 7));
    }
    if (state.map === map) return;
    map = state.map;
    island = null;
    dirty = null;
    fx.clear();
    meta.clear();
    fallers.length = 0;
    turn = 0;
    cam.snap = true;
    cam.lookX = cam.lookY = 0;
    tailReady = false;
    wakeReady = false;
    for (const g of ghosts) g.age = 1;
    if (map && S) bake();
  }

  const tileAt = (x, y) => {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    return !map || tx < 0 || ty < 0 || tx >= map.w || ty >= map.h ? 'void' : map.tiles[ty * map.w + tx];
  };

  function icon(kind, id) {
    const key = `${kind}:${id}`;
    let img = icons.get(key);
    if (!img) {
      img = sheet(S, S);
      drawIcon(img, kind, id);
      icons.set(key, img);
    }
    return img;
  }

  // ---------------------------------------------------------------- events

  function fall(kind, x, y, size, vx = 0, vy = 0, delay = 0) {
    if (fallers.length >= 48) fallers.shift();
    fallers.push({ kind, x, y, size, vx, vy, age: -delay, spin: (Math.random() - 0.5) * 9, seed: Math.random() * 9 });
  }

  // Where a bolt that strikes a boss stops: at its hide, not across its face.
  function shortOf(from, to, state) {
    const boss = state.enemies.find((e) => e.boss && Math.hypot(e.x - to.x, e.y - to.y) < 0.6);
    const d = Math.hypot(to.x - from.x, to.y - from.y);
    if (!boss || d < boss.r) return to;
    const k = 1 - (boss.r * 0.8) / d;
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
  }

  function explode(e) {
    const b = BLASTS[e.kind] ?? BLASTS.gourd;
    const r = e.r;
    if (e.kind === 'bloom' || e.kind === 'thorns') {
      // These go off many times a second, right on top of whatever the player must watch.
      fx.ring(e.x, e.y, b.color, r, 0.22, 0.09);
      fx.bits(e.x, e.y, b.bits, 4, 4 + r * 2);
    } else {
      fx.ring(e.x, e.y, '#ffffff', r, 0.3, 0.24);
      fx.ring(e.x, e.y, b.color, r * 1.1, 0.42, 0.2);
      fx.flash(e.x, e.y, b.color, r * 0.7, 0.16);
      fx.bits(e.x, e.y, b.bits, Math.min(18, Math.round(4 + r * 3)), 4 + r * 2);
    }
    if (b.puffs) fx.puffs(e.x, e.y, b.puffs, Math.min(10, Math.round(3 + r * 2)), 2 + r, 0.28);
    switch (e.kind) {
      case 'strike':
        fx.bolt([{ x: e.x + 1.2, y: e.y - 11 }, { x: e.x, y: e.y }], '#ffe93d', 0.24, 0.25);
        break;
      case 'meteor':
        fx.burst(e.x, e.y, '#ffd23f', r * 1.3, 0.35);
        fx.sparks(e.x, e.y, '#ff8a2a', 8, 9);
        break;
      case 'bloom':
      case 'thorns':
        // Thorns stab outward.
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + e.x;
          fx.streak(e.x, e.y, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, e.kind === 'bloom' ? '#ffb3d9' : '#c8ff9a');
        }
        break;
      case 'frost':
        fx.burst(e.x, e.y, '#e8faff', r, 0.45);
        fx.mote(e.x, e.y, '#ffffff', 10);
        break;
      case 'fire':
      case 'powder':
        fx.mote(e.x, e.y, '#ffd23f', 6);
        break;
      case 'static':
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + Math.random();
          fx.bolt([{ x: e.x, y: e.y }, { x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r }], '#7fe9ff', 0.1, 0.2);
        }
        break;
      case 'decoy':
      case 'divebomb':
        fx.ring(e.x, e.y, b.color, r * 0.7, 0.5, 0.35);
        break;
      case 'erupt':
      case 'slam':
        fx.ring(e.x, e.y + 0.2, '#7a4a3a', r * 0.9, 0.5, 0.3);
        break;
    }
    fx.shake(b.shake);
  }

  function die(e, state) {
    const color = CREATURE_COLOR[e.kind] ?? '#ffffff';
    meta.delete(e.id);
    // Those over the edge are already falling, or about to be.
    if (e.source === 'fell') return;
    if (e.source === 'turn' || e.source === 'fled') {
      const a = Math.atan2(e.y - state.hero.y, e.x - state.hero.x);
      fall(e.kind, e.x, e.y - 0.3, (BOSSES[e.kind] ?? CREATURES[e.kind]).r, Math.cos(a) * 7, Math.sin(a) * 7);
      fx.puffs(e.x, e.y - 0.3, '#ffffff', 4, 3, 0.24);
    } else if (e.boss) {
      fx.shake(11);
      fx.burst(e.x, e.y - 0.6, '#fff6c4', 6, 0.8);
      fx.bits(e.x, e.y - 0.6, color, 40, 10, 0.22);
      fx.bits(e.x, e.y - 0.6, '#fff0a8', 24, 7, 0.16);
      fx.mote(e.x, e.y - 0.6, '#ffffff', 20);
      for (let i = 0; i < 3; i++) fx.ring(e.x, e.y - 0.6, i ? color : '#ffffff', 3 + i * 1.6, 0.5 + i * 0.2, 0.4);
    } else {
      if (e.elite) fx.shake(5);
      fx.bits(e.x, e.y - BODY, color, e.elite ? 16 : 6, e.elite ? 7 : 5);
      fx.puffs(e.x, e.y - BODY, '#ffffff', 3, 2, 0.22);
      fx.ring(e.x, e.y - BODY, '#ffffff', e.elite ? 1.8 : 0.9, 0.25, 0.14);
    }
  }

  function handle(events, state) {
    adopt(state);
    const h = state.hero;
    const chest = () => h.y - BODY - h.height * HERO_LIFT;
    // Sparks are the first thing to be rationed in a great flurry of blows.
    let sprayed = 0;
    for (const e of events) {
      switch (e.type) {
        case 'spawn':
          meta.set(e.id, { born: clock, x: e.x, y: e.y });
          fx.puffs(e.x, e.y, '#e9dcff', 6, 2.5);
          break;
        case 'shoot':
          if (e.weapon === 'blades') {
            if (sprayed++ < 6) fx.slash(e.x, e.y - BODY, Math.random() * TAU);
          } else if (e.weapon === 'comet') {
            fx.sparks(e.x, e.y - BODY, e.evolved ? '#ffb02e' : '#fff0a8', e.hard ? 10 : 3, e.hard ? 10 : 5);
            if (e.hard) {
              fx.ring(e.x, e.y - BODY, '#ffffff', 1, 0.22, 0.2);
              fx.shake(2.5);
            }
          } else if (e.weapon === 'nettle') fx.puffs(h.x, h.y + 0.2, '#b4e87a', 2, 1, 0.1);
          else if (e.weapon === 'sling' || e.weapon === 'gullwing' || e.weapon === 'lance') {
            fx.puffs(e.x + e.dx * 0.55, e.y + e.dy * 0.55 - BODY, e.weapon === 'lance' ? '#bff3ff' : '#ffffff', 2, 1, 0.11);
          }
          break;
        case 'slash':
          fx.sweep(e.x, e.y - BODY, e.angle, e.arc, e.r);
          break;
        case 'caught':
          fx.mote(e.x, e.y - BODY, '#ffffff', 2);
          break;
        case 'lightning':
          fx.bolt(e.points.map((p) => ({ x: p.x, y: p.y - BODY * 2 })).map((p, i, all) => (i && i === all.length - 1 ? shortOf(all[i - 1], p, state) : p)));
          for (let i = 1; i < e.points.length && i < 8; i++) fx.flash(e.points[i].x, e.points[i].y - BODY, '#fff8b0', 0.4);
          break;
        case 'hit': {
          const quiet = e.source === 'burn' || e.source === 'trail' || e.source === 'beam' || e.source === 'fire' || e.source === 'halo';
          if (!quiet && sprayed++ < 10) fx.sparks(e.x, e.y - BODY, e.crit ? '#ffd12e' : '#ffffff', e.crit ? 8 : 3, e.crit ? 9 : 6);
          // A boss blinks white now and then: a steady stream of hits must not wipe its face away.
          const m = meta.get(e.id);
          if (m && !quiet && clock - (m.blink ?? -1) >= BLINK_GAP) m.blink = clock;
          // Numbers about a boss go over its head.
          const boss = state.enemies.find((o) => o.id === e.id && o.boss);
          if (e.amount > 0) fx.damage(e.id, e.x, e.y - (boss ? boss.r * 1.5 + 0.4 : 0.5), e.amount, e.crit, e.source);
          break;
        }
        case 'enemyDie':
          die(e, state);
          break;
        case 'plummet':
          fall(e.kind, e.x, e.y - 0.2, (BOSSES[e.kind] ?? CREATURES[e.kind]).r);
          fx.puffs(e.x, e.y, '#ffffff', 4, 2.5, 0.2);
          break;
        case 'shove':
          fx.puffs(e.x, e.y, '#ffffff', 3, 2, 0.16);
          fx.sparks(e.x, e.y - BODY, '#d5f6ff', 4, 7);
          break;
        case 'crash':
          fx.shake(4);
          fx.stars(e.x, e.y - 0.6, 6);
          fx.puffs(e.x, e.y, '#e8d8c4', 9, 3.5, 0.3);
          fx.ring(e.x, e.y, '#fff3d6', 1.3, 0.3, 0.2);
          break;
        case 'freeze':
          fx.mote(e.x, e.y - BODY, '#e8faff', 6);
          fx.ring(e.x, e.y - BODY, '#8fe0ff', 1, 0.3, 0.18);
          break;
        case 'explode':
          explode(e);
          break;
        case 'line':
          fx.line(e.x, e.y, e.x2, e.y2, e.width, e.attack === 'arc' ? '#8ff4ff' : e.attack === 'rain' ? '#cfe8ff' : e.attack === 'quake' ? '#d9a05a' : '#ffd23f');
          if (e.attack === 'arc') fx.bolt([{ x: e.x, y: e.y - BODY }, { x: e.x2, y: e.y2 - BODY }], '#8ff4ff', 0.18, 0.25);
          if (e.attack === 'quake') fx.shake(5);
          break;
        case 'ray':
          fx.flash(e.x, e.y - BODY, '#fff0a8', 1.1, 0.25);
          fx.shake(3);
          break;
        case 'fizzle':
          fx.puffs(e.x, e.y - BODY, '#ffffff', 3, 1.5, 0.12);
          break;
        case 'reflect':
          fx.sparks(e.x, e.y - BODY, '#bff3ff', 7, 7);
          break;
        case 'graze':
          fx.sparks(e.x, e.y - BODY, '#ffffff', 3, 4);
          break;
        case 'drumbeat':
          fx.ring(e.x, e.y, '#ff5a7a', e.r * 0.5, 0.45, 0.22);
          fx.ring(e.x, e.y, '#ffd23f', e.r, 0.8, 0.14);
          break;
        case 'spin':
          fx.ring(e.x, e.y - 0.6, '#ff8fb0', 3, 0.5, 0.25);
          break;
        case 'heroHurt':
          hurt = 1;
          fx.shake(7);
          fx.bits(h.x, chest(), '#ff4266', 12, 6);
          fx.text(h.x, h.y - 0.8, `-${e.amount}`, '#ff4266', 26, true);
          break;
        case 'heroBlock':
          fx.shake(4);
          fx.sparks(e.x, e.y - BODY, '#bff3ff', 20, 9);
          fx.ring(e.x, e.y - BODY, '#7fe9ff', 1.8, 0.4, 0.3);
          break;
        case 'perfect':
          glare = calm() ? 0 : 0.28;
          fx.ring(e.x, chest(), '#ffffff', 2.4, 0.35, 0.16);
          fx.ring(e.x, chest(), '#9ff6ff', 1.7, 0.5, 0.09);
          fx.mote(e.x, chest(), '#ffffff', 6);
          break;
        case 'surge':
          glare = calm() ? 0 : 0.3;
          fx.shake(6);
          fx.burst(e.x, e.y - BODY, e.evolved ? '#ffb02e' : '#fff0a8', e.evolved ? 6 : 4.5, 0.55);
          fx.ring(e.x, e.y - BODY, '#ffffff', 4.5, 0.5, 0.4);
          fx.ring(e.x, e.y - BODY, '#ffd23f', 3.2, 0.65, 0.3);
          break;
        case 'surgeReady':
          fx.ring(h.x, chest(), '#ffd23f', 1.6, 0.6, 0.3);
          fx.mote(h.x, chest(), '#ffd23f', 10);
          break;
        case 'reap':
          fx.streak(e.from.x, e.from.y - BODY, e.to.x, e.to.y - BODY, '#d6ffe8');
          fx.sweep(e.x, e.y - BODY, Math.atan2(e.y - e.from.y, e.x - e.from.x), 2.4, 1.3);
          break;
        case 'evolve':
          glare = calm() ? 0 : 0.35;
          fx.burst(h.x, chest(), '#fff6c4', 5, 1);
          fx.ring(h.x, chest(), '#ff6ab0', 3.4, 0.8, 0.35);
          fx.mote(h.x, chest(), '#fff0a8', 24);
          break;
        case 'family':
          fx.ring(h.x, chest(), FAMILIES[e.family].color, 2.6, 0.7, 0.3);
          fx.mote(h.x, chest(), FAMILIES[e.family].color, 14);
          break;
        case 'bargain':
          fx.burst(h.x, chest(), '#b060ff', 3.5, 0.7);
          break;
        case 'flow':
          if (e.up) fx.ring(h.x, h.y + 0.15, e.tier >= 4 ? '#ffd23f' : '#bff3ff', 0.8 + e.tier * 0.25, 0.45, 0.14);
          break;
        case 'heal':
          fx.mote(h.x, h.y - 0.4, '#9dff8a', 8);
          fx.text(h.x, h.y - 0.9, `+${e.amount}`, '#9dff8a', 20, true);
          break;
        case 'dash':
          fx.puffs(e.x, e.y + 0.1, '#ffffff', 7, 2.5, 0.2);
          break;
        case 'liftoff':
          fx.ring(e.x, e.y + 0.1, '#ffffff', 1.4, 0.4, 0.22);
          fx.puffs(e.x, e.y + 0.1, '#ffffff', 10, 3.5, 0.24);
          fx.mote(e.x, e.y - 0.5, '#bff3ff', 7);
          break;
        case 'land':
          fx.ring(e.x, e.y + 0.15, '#fff3d6', 1, 0.3, 0.16);
          fx.puffs(e.x, e.y + 0.2, '#fff3d6', 9, 3, 0.2);
          break;
        case 'sweptBack':
          fx.puffs(e.from.x, e.from.y, '#ffffff', 12, 3, 0.28);
          fx.ring(e.to.x, e.to.y, '#bff3ff', 1.6, 0.5, 0.2);
          fx.puffs(e.to.x, e.to.y, '#ffffff', 8, 2.5);
          tailReady = false;
          wakeReady = false;
          break;
        case 'pickup':
          fx.mote(e.x, e.y - 0.2, e.kind === 'heart' ? '#ff8fa8' : '#fff0a8', e.kind === 'chest' ? 18 : 3);
          if (e.kind === 'chest') fx.ring(e.x, e.y, '#ffd23f', 2, 0.45, 0.25);
          break;
        case 'wake':
          fx.ring(e.x, e.y - BODY, '#ffd23f', 2.6, 0.5, 0.22);
          fx.ring(e.x, e.y - BODY, '#ff5a3d', 1.6, 0.35, 0.18);
          break;
        case 'revive':
          hurt = 0;
          fx.shake(9);
          fx.flash(h.x, chest(), '#ffd23f', 3.2, 0.5);
          for (let i = 0; i < 3; i++) fx.ring(h.x, chest(), ['#ffffff', '#ffd23f', '#ff6a1f'][i], 2 + i * 1.4, 0.55 + i * 0.2, 0.4);
          fx.bits(h.x, chest(), '#ff8a2a', 30, 9, 0.18);
          fx.bits(h.x, chest(), '#ffe93d', 20, 7, 0.14);
          fx.mote(h.x, h.y - 0.4, '#fff0a8', 24);
          break;
        case 'pick':
          fx.ring(h.x, chest(), '#fff0a8', 1.8, 0.5, 0.25);
          fx.mote(h.x, chest(), '#ffffff', 14);
          break;
        case 'bossTires': {
          const boss = state.enemies.find((m) => m.id === e.id);
          if (boss) fx.puffs(boss.x, boss.y - boss.r, '#cfefff', 10, 2.5, 0.26);
          break;
        }
        case 'bossPhase': {
          const boss = state.enemies.find((m) => m.id === e.id);
          if (!boss) break;
          fx.shake(11);
          fx.ring(boss.x, boss.y - 0.6, '#ff3d6e', 6, 0.8, 0.5);
          fx.ring(boss.x, boss.y - 0.6, '#ffffff', 4, 0.5, 0.3);
          fx.flash(boss.x, boss.y - 0.6, '#ff8fa8', 2.6, 0.4);
          fx.bits(boss.x, boss.y - 0.6, CREATURE_COLOR[e.kind], 26, 9, 0.18);
          break;
        }
        case 'crack':
          fx.puffs(e.x, e.y, '#d9b48a', 3, 1.2, 0.16);
          break;
        case 'terrain':
          soil(e.tiles);
          for (const t of e.tiles) {
            const x = t.x + 0.5;
            const y = t.y + 0.5;
            if (e.kind === 'crumble') {
              // Each lump lets go a moment after the last, so a row peels away.
              fall(null, x, y, 0.5, 0, 0, Math.random() * 0.15);
              if (Math.random() < 0.3) fx.puffs(x, y, '#d9c3b0', 2, 1.5, 0.22);
            } else {
              fx.puffs(x, y, '#e8d8c4', 7, 3, 0.26);
              fx.bits(x, y, '#b09080', 8, 5);
              fx.shake(3);
            }
          }
          break;
        case 'turn':
          turn = 1.4;
          fx.ring(e.x, e.y, '#ffffff', 9, 0.9, 0.4);
          break;
        case 'gust':
          fx.puffs(h.x - e.dx * 4, h.y - e.dy * 4, '#ffffff', 6, 2, 0.24);
          break;
        case 'eclipse':
          fx.ring(h.x, chest(), '#8a5ad6', 7, 1.1, 0.3);
          break;
        case 'trap':
          fx.ring(h.x, h.y, '#ff5a3d', 3, 0.6, 0.2);
          break;
        case 'cleared':
          for (let i = 0; i < 24; i++) {
            fx.mote(h.x + (Math.random() - 0.5) * 8, h.y + (Math.random() - 0.5) * 10, ['#fff0a8', '#ffffff', '#ff9bd0'][i % 3], 1);
          }
          break;
        case 'gateOpen':
          fx.ring(e.x, e.y, REWARD_COLOR[e.reward] ?? ISLE_COLOR[e.isle] ?? '#ffffff', 1.8, 0.6, 0.25);
          fx.mote(e.x, e.y, '#ffffff', 12);
          break;
        case 'dead':
          fx.shake(9);
          fx.bits(h.x, h.y - BODY, '#2f63e0', 14, 6);
          fx.bits(h.x, h.y - BODY, '#ffcf2e', 14, 7);
          break;
      }
    }
  }

  // ---------------------------------------------------------------- camera

  function follow(state, dt) {
    const h = state.hero;
    const k = 1 - Math.exp(-dt * 3);
    cam.lookX += (clamp(h.vx / 5, -1, 1) * 1.1 - cam.lookX) * k;
    cam.lookY += (clamp(h.vy / 5, -1, 1) * 1.5 - cam.lookY) * k;
    // Keep the island in frame; the extra room lets the HUD sit over sky rather than land.
    const bound = (v, size, view, slack) => (size + slack * 2 <= view ? size / 2 : clamp(v, view / 2 - slack, size - view / 2 + slack));
    const tx = bound(h.x + cam.lookX, map.w, viewW, 1.5);
    const ty = bound(h.y - 0.3 + cam.lookY, map.h, viewH, 3.5);
    if (cam.snap) {
      cam.x = tx;
      cam.y = ty;
      cam.snap = false;
    } else {
      const f = 1 - Math.exp(-dt * 9);
      cam.x += (tx - cam.x) * f;
      cam.y += (ty - cam.y) * f;
    }
  }

  const toX = (x) => (x - left) * unit;
  const toY = (y) => (y - top) * unit;
  const visible = (x, y, pad) => x > left - pad && x < left + viewW + pad && y > top - pad && y < top + viewH + pad;

  // ---------------------------------------------------------------- sky

  function bakeSky() {
    const pal = SKY[skyIndex];
    skyImage = sheet(canvas.width, canvas.height);
    const c = skyImage.getContext('2d');
    const W = skyImage.width;
    const H = skyImage.height;
    const g = c.createLinearGradient(0, 0, 0, H);
    pal.sky.forEach((color, i) => g.addColorStop(i / (pal.sky.length - 1), color));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    const disc = (x, y, r, color) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
    };
    if (skyIndex === 0) {
      for (const [r, a] of [[S * 3.4, 0.14], [S * 2.3, 0.2], [S * 1.5, 0.3]]) disc(W * 0.78, H * 0.2, r, `rgba(255,246,200,${a})`);
      disc(W * 0.78, H * 0.2, S, '#fff6c4');
    } else if (skyIndex === 2) {
      for (let i = 0; i < 110; i++) disc(noise(i, 1) * W, noise(i, 2) * H, (0.5 + noise(i, 3) * 1.3) * dpr, `rgba(255,250,230,${0.35 + noise(i, 4) * 0.6})`);
      for (const [r, a] of [[S * 2.6, 0.08], [S * 1.8, 0.14], [S * 1.3, 0.3]]) disc(W * 0.74, H * 0.17, r, `rgba(255,150,120,${a})`);
      disc(W * 0.74, H * 0.17, S * 1.08, '#ffd58a');
      disc(W * 0.74 - S * 0.07, H * 0.17 + S * 0.04, S, '#150b30');
    }
  }

  function drawSky(c, dt) {
    if (!skyImage) bakeSky();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(skyImage, 0, 0);
    if (skyIndex === 1) {
      nextStorm -= dt;
      if (nextStorm <= 0 && !calm()) {
        nextStorm = 2.5 + Math.random() * 5;
        flashLight = 1;
        const x = Math.random() * canvas.width;
        storm = [x, 0];
        for (let i = 1; i <= 7; i++) storm.push(storm[i * 2 - 2] + (Math.random() - 0.5) * S * 2, (canvas.height * 0.55 * i) / 7);
      }
      if (flashLight > 0) {
        flashLight = Math.max(0, flashLight - dt * 3);
        c.fillStyle = `rgba(220,248,255,${flashLight * 0.28})`;
        c.fillRect(0, 0, canvas.width, canvas.height);
        c.strokeStyle = `rgba(235,252,255,${flashLight * 0.8})`;
        c.lineWidth = 2.5 * dpr;
        c.beginPath();
        c.moveTo(storm[0], storm[1]);
        for (let i = 2; i < storm.length; i += 2) c.lineTo(storm[i], storm[i + 1]);
        c.stroke();
      }
    }
    // Two layers of cloud drifting far below the islands; the nearer one moves faster with the camera.
    scaled ??= [3.6, 6.5].map((wide) => clouds.map((cloud) => {
      const img = sheet(S * wide, (S * wide) / 2);
      img.getContext('2d').drawImage(cloud, 0, 0, img.width, img.height);
      return img;
    }));
    // Whole pixels are quicker to copy; where they are big enough to see, the clouds would creep along in steps.
    const snap = dpr >= 1.5 ? Math.round : (v) => v;
    for (let layer = 0; layer < 2; layer++) {
      const par = layer ? 0.45 : 0.18;
      const { width: w, height: h } = scaled[layer][0];
      const count = layer ? 7 : 10;
      const spanX = canvas.width + w;
      const spanY = canvas.height + h * 2;
      c.globalAlpha = layer ? 0.85 : 0.5;
      for (let i = 0; i < count; i++) {
        const bx = noise(i, layer, 51) * spanX + clock * S * (layer ? 0.22 : 0.09) - cam.x * S * par;
        const by = ((i + noise(i, layer, 52) * 0.7) / count) * spanY - cam.y * S * par;
        const x = ((bx % spanX) + spanX) % spanX - w;
        const y = ((by % spanY) + spanY) % spanY - h;
        c.drawImage(scaled[layer][(i + layer) % clouds.length], snap(x), snap(y));
      }
    }
    c.globalAlpha = 1;
  }

  // Copies the part of the painted island inside a box of tiles.
  function copyIsland(c, box) {
    const T = islandT;
    const x0 = Math.max(0, Math.floor((box.x0 + PAD.side) * T));
    const y0 = Math.max(0, Math.floor((box.y0 + PAD.top) * T));
    const x1 = Math.min(island.width, Math.ceil((box.x1 + PAD.side) * T) + 1);
    const y1 = Math.min(island.height, Math.ceil((box.y1 + PAD.top) * T) + 1);
    if (x1 <= x0 || y1 <= y0) return;
    c.drawImage(island, x0, y0, x1 - x0, y1 - y0, x0 / T - PAD.side, y0 / T - PAD.top, (x1 - x0) / T, (y1 - y0) / T);
  }

  // Fills `near` from the painted island, or only an area of it, in tiles.
  function enlarge(area) {
    const { img, x, y } = near;
    const c = img.getContext('2d');
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (area) {
      const ax = Math.floor(area.x0 * S - x) - 2;
      const ay = Math.floor(area.y0 * S - y) - 2;
      c.beginPath();
      c.rect(ax, ay, Math.ceil(area.x1 * S - x) + 2 - ax, Math.ceil(area.y1 * S - y) + 2 - ay);
      c.clip();
    }
    c.clearRect(0, 0, img.width, img.height);
    c.setTransform(S, 0, 0, S, -x, -y);
    copyIsland(c, { x0: x / S, y0: y / S, x1: (x + img.width) / S, y1: (y + img.height) / S });
    c.restore();
  }

  function drawIsland(c) {
    if (islandT === S) return copyIsland(c, { x0: left, y0: top, x1: left + viewW, y1: top + viewH });
    // On a dense screen the island is painted smaller than it shows. Stretching it over the whole screen is slow, so
    // that is done for a little more than the screen at a time, and slid about until the camera leaves it.
    const spare = Math.ceil(S * 1.5);
    const w = canvas.width + spare * 2;
    const h = canvas.height + spare * 2;
    if (!near || Math.abs(near.x + offX + spare) > spare || Math.abs(near.y + offY + spare) > spare) {
      near = { img: near?.img ?? sheet(w, h), x: -offX - spare, y: -offY - spare };
      enlarge();
    }
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(near.img, near.x + offX, near.y + offY);
    c.restore();
  }

  // ---------------------------------------------------------------- ground furniture

  const shadow = (c, x, y, rx, alpha = 1) => {
    c.globalAlpha = alpha;
    c.drawImage(shadowImg, x - rx, y - rx * 0.5, rx * 2, rx);
    c.globalAlpha = 1;
  };

  const glow = (c, x, y, r, alpha) => {
    c.globalAlpha = alpha;
    c.drawImage(glowImg, x - r, y - r, r * 2, r * 2);
    c.globalAlpha = 1;
  };

  // A cached sprite centred on (x,y), at `scale` times its painted size.
  const put = (c, s, x, y, scale = 1) => {
    const d = s.span * scale;
    c.drawImage(s.img, x - d / 2, y - d / 2, d, d);
  };

  function circle(c, x, y, r) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
  }

  function drawVents(c, vents) {
    for (const v of vents) {
      if (!visible(v.x, v.y, 3)) continue;
      if (v.ready >= 1) {
        glow(c, v.x, v.y, 0.8, 0.7);
        // Curls of rising air.
        for (let i = 0; i < 5; i++) {
          const k = (clock * 0.9 + i / 5) % 1;
          const y = v.y - k * 1.9;
          const r = 0.22 + k * 0.3;
          c.globalAlpha = (1 - k) * 0.95;
          c.strokeStyle = '#ffffff';
          c.lineWidth = 0.09 * (1 - k) + 0.02;
          c.beginPath();
          c.ellipse(v.x + Math.sin(k * 7 + i) * 0.12, y, r, r * 0.38, 0, k * 9 + i, k * 9 + i + 4);
          c.stroke();
        }
        c.globalAlpha = 1;
      } else {
        c.fillStyle = 'rgba(30,20,60,0.45)';
        circle(c, v.x, v.y, 0.5);
        c.fill();
        c.strokeStyle = '#bff3ff';
        c.lineWidth = 0.11;
        c.beginPath();
        c.arc(v.x, v.y, 0.34, -Math.PI / 2, -Math.PI / 2 + v.ready * TAU);
        c.stroke();
      }
    }
  }

  // Ground about to give way shudders under its cracks.
  function drawCracks(c, tiles) {
    for (const i of tiles) {
      const x = (i % map.w) + 0.5;
      const y = Math.floor(i / map.w) + 0.5;
      if (!visible(x, y, 1)) continue;
      const shake = calm() ? 0 : Math.sin(clock * 47 + i * 1.7) * 0.03;
      put(c, art.cracks[i % 4], x + shake, y);
      if (Math.sin(clock * 5 + i) > 0.55) {
        c.fillStyle = 'rgba(255,240,215,0.22)';
        c.fillRect(x - 0.45 + shake, y - 0.45, 0.9, 0.9);
      }
    }
  }

  // Foes going over the edge and lumps of ground, shrinking into the clouds.
  function drawFallers(c, dt, lumps) {
    const pal = SKY[skyIndex];
    for (let i = fallers.length - 1; i >= 0; i--) {
      const f = fallers[i];
      if ((f.kind === null) !== lumps) continue;
      f.age += dt;
      const life = lumps ? 0.9 : 0.8;
      if (f.age >= life) {
        fallers.splice(i, 1);
        if (!lumps) fx.puffs(f.x, f.y, '#ffffff', 5, 1.6, 0.2);
        continue;
      }
      const t = Math.max(0, f.age);
      f.x += f.vx * (f.age > 0 ? dt : 0);
      f.y += (f.vy + t * (lumps ? 10 : 6)) * (f.age > 0 ? dt : 0);
      const k = t / life;
      const size = 1 - k * 0.75;
      c.save();
      c.globalAlpha = 1 - k * k;
      c.translate(f.x, f.y);
      c.rotate((lumps ? f.spin * 0.25 : f.spin) * t);
      c.scale(size, size);
      if (lumps) {
        poly(c, [-0.5, -0.4, 0.5, -0.45, 0.42, 0.15, 0.1, 0.8, -0.15, 0.45, -0.45, 0.25], pal.cliff[1], 0.06);
        poly(c, [-0.52, -0.5, 0.52, -0.52, 0.48, -0.2, 0.05, -0.08, -0.5, -0.18], pal.grass, 0.06);
      } else drawCreature(c, f.kind, f.size, clock * 3 + f.seed, 0, 1, 'stunned', 1, 0.065);
      c.restore();
    }
  }

  // The hero's burning ground.
  function drawFields(c, fields) {
    for (const f of fields) {
      if (!visible(f.x, f.y, 2)) continue;
      const fade = Math.min(1, f.life * 2.5);
      c.globalAlpha = fade;
      put(c, art.fire, f.x, f.y, f.r);
      for (let i = 0; i < 3; i++) {
        const a = i * 2.3 + f.x * 5 + f.y * 3;
        const k = (clock * 1.8 + i / 3 + f.x) % 1;
        c.globalAlpha = fade * (1 - k);
        put(c, art.flame, f.x + Math.cos(a) * f.r * 0.55, f.y + Math.sin(a) * f.r * 0.35 - k * 0.45, 0.55 + f.r * 0.3);
      }
    }
    c.globalAlpha = 1;
  }

  function drawMines(c, mines) {
    for (const m of mines) {
      if (!visible(m.x, m.y, 1)) continue;
      const size = m.seeded ? 0.7 : 1;
      shadow(c, m.x, m.y + 0.14, 0.34 * size, 0.6);
      // Seedlings are still in the air for a moment, and too young to show their petals.
      if (m.armed < 1) put(c, art.bud, m.x, m.y, size * (0.55 + 0.45 * Math.max(0, m.armed)));
      else put(c, art.bloom, m.x, m.y + Math.sin(clock * 5 + m.id) * 0.03, size * (1 + Math.sin(clock * 6 + m.id) * 0.06));
    }
  }

  function drawDecoys(c, decoys, h) {
    for (const d of decoys) {
      if (!visible(d.x, d.y, 2)) continue;
      shadow(c, d.x, d.y + 0.22, 0.45, 0.4);
      c.save();
      c.translate(d.x, d.y - BODY);
      c.globalAlpha = 0.35 + d.life * 0.25 + Math.sin(clock * 20) * 0.08;
      c.scale(1.15, 1.15);
      setTint('slow');
      heroArgs.t = clock;
      heroArgs.fx = h.facing.x;
      heroArgs.fy = 1;
      heroArgs.moving = heroArgs.flying = false;
      heroArgs.spread = heroArgs.wings = 0;
      drawHero(c, heroArgs);
      setTint(null);
      c.restore();
      // A shrinking ring counts down to the blast.
      c.strokeStyle = '#9fc8ff';
      c.lineWidth = 0.07;
      circle(c, d.x, d.y, 0.3 + d.life * 0.8);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  function label(c, x, y, text, color = '#ffffff', size = 0.34) {
    c.save();
    c.translate(x, y);
    // Fonts below 1px are unreliable, so set type large and scale it down.
    c.scale(size / 40, size / 40);
    c.font = `900 40px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 9;
    c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.strokeText(text, 0, 0);
    c.fillStyle = color;
    c.fillText(text, 0, 0);
    c.restore();
  }

  // Everything a gate promises, standing above it: the sort of island, the prize, and how dangerous.
  function gateColor(g) {
    return REWARD_COLOR[g.reward] ?? ISLE_COLOR[g.isle] ?? '#ffffff';
  }

  function prizeIcon(g) {
    if (!g.reward) return null;
    return g.reward === 'charm' && g.family ? icon('family', g.family) : icon('reward', g.reward);
  }

  function drawGates(c, gates) {
    for (const g of gates) {
      if (!visible(g.x, g.y, 3)) continue;
      const color = gateColor(g);
      const o = 1 - (1 - g.open) ** 3;
      glow(c, g.x, g.y - 0.2, 1.7 * o, 0.7 + Math.sin(clock * 4) * 0.15);
      ell(c, g.x, g.y + 0.1, 0.8 * o, 0.5 * o, color, 0.07);
      ell(c, g.x, g.y + 0.1, 0.56 * o, 0.34 * o, '#2e1b5e');
      c.strokeStyle = color;
      c.lineWidth = 0.07;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.ellipse(g.x, g.y + 0.1, (0.46 - i * 0.12) * o, (0.28 - i * 0.075) * o, 0, clock * 3 + i * 2, clock * 3 + i * 2 + 4);
        c.stroke();
      }
      // Two standing wind-stones.
      for (const s of [-1, 1]) {
        poly(c, [g.x + s * 0.95, g.y + 0.2, g.x + s * 0.68, g.y + 0.2, g.x + s * 0.7, g.y - 0.75 * o, g.x + s * 0.86, g.y - o, g.x + s * 0.98, g.y - 0.7 * o], '#f2e6d8', 0.06);
        ell(c, g.x + s * 0.83, g.y - 0.5 * o, 0.07, 0.1, color, 0.03);
      }
      for (let i = 0; i < 4; i++) {
        const k = (clock * 0.7 + i / 4) % 1;
        c.globalAlpha = (1 - k) * o;
        ell(c, g.x + Math.sin(i * 2.4 + clock) * 0.45, g.y - k * 0.9, 0.05, 0.05, '#ffffff');
      }
      c.globalAlpha = 1;
    }
  }

  function drawSigns(c, gates) {
    for (const g of gates) {
      if (!visible(g.x, g.y, 4) || g.open < 0.3) continue;
      const bob = Math.sin(clock * 3 + g.x) * 0.06;
      const isle = icon('isle', g.isle);
      const prize = prizeIcon(g);
      const y = g.y - 2.2 + bob;
      // A dark plaque keeps the icons readable against any sky or meadow.
      const w = prize ? 2.3 : 1.35;
      c.fillStyle = 'rgba(46,27,71,0.82)';
      c.beginPath();
      c.roundRect(g.x - w / 2, y - 0.6, w, g.danger ? 1.53 : 1.2, 0.3);
      c.fill();
      c.lineWidth = 0.06;
      c.strokeStyle = gateColor(g);
      c.stroke();
      if (prize) {
        c.drawImage(isle, g.x - 1.08, y - 0.52, 1.04, 1.04);
        c.drawImage(prize, g.x + 0.04, y - 0.52, 1.04, 1.04);
      } else c.drawImage(isle, g.x - 0.55, y - 0.55, 1.1, 1.1);
      for (let i = 0; i < g.danger; i++) {
        const x = g.x + (i - (g.danger - 1) / 2) * 0.34;
        poly(c, [x, y + 0.56, x + 0.14, y + 0.73, x, y + 0.9, x - 0.14, y + 0.73], '#ff4266', 0.05);
      }
      const name = g.boss ? BOSSES[g.boss].name : ISLES[g.isle].name;
      label(c, g.x, g.y + 0.84, name, '#ffffff', 0.4);
      const sub = g.reward === 'charm' && g.family ? `${FAMILIES[g.family].name} charm` : g.reward ? REWARDS[g.reward].name : null;
      if (sub) label(c, g.x, g.y + 1.24, sub, gateColor(g), 0.34);
    }
  }

  // The shrine's altar: old stone, moss, and something awake in the cleft until the bargains run out.
  function drawAltar(c, s) {
    shadow(c, s.x, s.y + 0.45, 1.3);
    if (!s.sold) glow(c, s.x, s.y - 0.35, 1.5 + Math.sin(clock * 2.3) * 0.15, 0.55);
    poly(c, [s.x - 0.95, s.y + 0.5, s.x + 0.95, s.y + 0.5, s.x + 0.72, s.y + 0.14, s.x - 0.72, s.y + 0.14], '#6f6890', 0.07);
    poly(c, [s.x - 0.55, s.y + 0.16, s.x + 0.55, s.y + 0.16, s.x + 0.46, s.y - 0.42, s.x - 0.46, s.y - 0.42], '#8d86ac', 0.07);
    poly(c, [s.x - 0.82, s.y - 0.4, s.x + 0.82, s.y - 0.4, s.x + 0.9, s.y - 0.72, s.x - 0.9, s.y - 0.72], '#b0a8cc', 0.07);
    for (const [dx, dy, rx] of [[-0.62, -0.7, 0.24], [0.5, -0.72, 0.17], [-0.7, 0.42, 0.22], [0.66, 0.46, 0.3]]) ell(c, s.x + dx, s.y + dy, rx, 0.1, '#5f9a48', 0.04);
    const eye = s.sold ? '#3a3358' : '#c46aff';
    poly(c, [s.x, s.y - 0.34, s.x + 0.2, s.y - 0.13, s.x, s.y + 0.08, s.x - 0.2, s.y - 0.13], eye, 0.05);
    if (s.sold) return;
    ell(c, s.x, s.y - 0.13, 0.05, 0.14, '#ffffff');
    for (let i = 0; i < 4; i++) {
      const k = (clock * 0.45 + i / 4) % 1;
      c.globalAlpha = Math.sin(k * Math.PI);
      star(c, s.x + Math.sin(i * 2.1 + clock) * 0.55, s.y - 0.75 - k * 1.1, 0.12, 0.04, 4, 0, '#e2b4ff');
    }
    c.globalAlpha = 1;
  }

  function drawStalls(c, state) {
    for (const s of state.stalls) {
      if (!visible(s.x, s.y, 3)) continue;
      if (s.item === 'altar') {
        drawAltar(c, s);
        label(c, s.x, s.y + 0.95, s.sold ? 'Silent' : s.name, s.sold ? '#b8b0d0' : '#e2b4ff', 0.36);
        continue;
      }
      shadow(c, s.x, s.y + 0.35, 0.85);
      for (const side of [-1, 1]) poly(c, [s.x + side * 0.6 - 0.05, s.y + 0.3, s.x + side * 0.6 - 0.05, s.y - 0.75, s.x + side * 0.6 + 0.05, s.y - 0.75, s.x + side * 0.6 + 0.05, s.y + 0.3], '#8a4a2b', 0.04);
      poly(c, [s.x - 0.72, s.y - 0.05, s.x + 0.72, s.y - 0.05, s.x + 0.66, s.y + 0.38, s.x - 0.66, s.y + 0.38], '#c9803f', 0.06);
      for (let i = 0; i < 5; i++) {
        const x = s.x - 0.8 + i * 0.32;
        const color = s.sold ? (i % 2 ? '#c9c2d4' : '#9a92aa') : i % 2 ? '#ffffff' : s.item === 'restock' ? '#35d6c0' : '#ff4f81';
        poly(c, [x, s.y - 0.95, x + 0.32, s.y - 0.95, x + 0.32, s.y - 0.66, x, s.y - 0.66], color);
        ell(c, x + 0.16, s.y - 0.66, 0.16, 0.12, color);
      }
      poly(c, [s.x - 0.82, s.y - 0.95, s.x, s.y - 1.25, s.x + 0.82, s.y - 0.95], '#ffcf2e', 0.05);
      if (s.sold) {
        label(c, s.x, s.y + 0.16, 'Sold', '#ffffff', 0.34);
        continue;
      }
      if (s.item === 'charm') {
        if (s.rarity !== 'common') glow(c, s.x, s.y - 0.27, s.rarity === 'legendary' ? 0.9 + Math.sin(clock * 3) * 0.08 : 0.7, 0.9);
        label(c, s.x, s.y - 1.47, RARITIES[s.rarity].name, RARITY_COLOR[s.rarity], 0.32);
      }
      const img = s.item === 'charm' ? icon('charm', s.id) : icon('shop', s.item);
      c.drawImage(img, s.x - 0.4, s.y - 0.66 + Math.sin(clock * 2.5 + s.x) * 0.05, 0.8, 0.8);
      const poor = state.hero.motes < s.price;
      ell(c, s.x, s.y + 0.68, 0.5, 0.23, INK);
      c.drawImage(moteImg, s.x - 0.47, s.y + 0.46, 0.44, 0.44);
      label(c, s.x + 0.16, s.y + 0.69, `${s.price}`, poor ? '#ff8f9c' : '#fff0a8', 0.34);
    }
  }

  function drawTrails(c, trails) {
    c.strokeStyle = '#ffffff';
    for (const t of trails) {
      if (!visible(t.x, t.y, 1)) continue;
      c.globalAlpha = t.life * 0.35;
      c.fillStyle = '#d5f6ff';
      circle(c, t.x, t.y, t.r * (1.15 - t.life * 0.3));
      c.fill();
      c.globalAlpha = t.life * 0.9;
      c.lineWidth = 0.07;
      const a = clock * 6 + t.x * 3 + t.y * 2;
      c.beginPath();
      c.arc(t.x, t.y, t.r * 0.65, a, a + 3.2);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  // Everything an enemy is about to do. What will strike an area (hurts) fills it with red as the blow
  // nears; what is only an aim is a pale dashed outline, to be read and stepped out of.
  const late = (p) => (p > 0.75 && Math.sin(clock * 40) > 0 ? '#fff36b' : '#e01028');

  // A closed outline drawn white then red, which shows on any ground.
  function rim(c, edge, thin) {
    c.strokeStyle = '#ffffff';
    c.lineWidth = thin ? 0.08 : 0.14;
    c.stroke();
    c.strokeStyle = edge;
    c.lineWidth = thin ? 0.045 : 0.075;
    c.stroke();
  }

  function aimStroke(c) {
    c.setLineDash([0.28, 0.2]);
    c.lineDashOffset = -clock * 1.6;
    c.strokeStyle = 'rgba(120,10,40,0.75)';
    c.lineWidth = 0.13;
    c.stroke();
    c.strokeStyle = '#ffd0c8';
    c.lineWidth = 0.055;
    c.stroke();
    c.setLineDash([]);
  }

  // A jagged path along the x axis, for lightning arcs and splitting ground.
  function jagged(c, len, amp, step, shift) {
    c.beginPath();
    c.moveTo(0, 0);
    for (let x = step, i = 1; x < len; x += step, i++) c.lineTo(x, (noise(i, shift) - 0.5) * amp);
    c.lineTo(len, 0);
  }

  function strikeCircle(c, t) {
    const p = t.progress;
    const { x, y, r, attack } = t;
    c.fillStyle = BED;
    circle(c, x, y, r);
    c.fill();
    c.fillStyle = FILL;
    circle(c, x, y, r * p);
    c.fill();
    circle(c, x, y, r);
    rim(c, late(p), r < 1);
    const s = Math.min(0.6, r * 0.4);
    if (attack === 'strike' || attack === 'bolt') {
      c.globalAlpha = 0.55 + p * 0.45;
      poly(c, [x + s * 0.3, y - s, x - s * 0.5, y + s * 0.15, x - s * 0.05, y + s * 0.15, x - s * 0.3, y + s, x + s * 0.55, y - s * 0.2, x + s * 0.1, y - s * 0.2, x + s * 0.45, y - s], '#ffe93d', 0.05);
      if (attack === 'bolt' && !calm()) {
        // The charge gathering overhead.
        c.strokeStyle = '#fff8b0';
        c.lineWidth = 0.04 + p * 0.04;
        c.beginPath();
        let at = x + (noise(Math.floor(clock * 14), 1) - 0.5);
        c.moveTo(at, y - 5);
        for (let i = 1; i <= 5; i++) {
          at = x + (noise(Math.floor(clock * 14), i + 1) - 0.5) * (1 - i / 5);
          c.lineTo(at, y - 5 + i * (1 - p) * 0.3 + i * 0.6);
        }
        c.globalAlpha = p * p * 0.8;
        c.stroke();
      }
      c.globalAlpha = 1;
    } else if (attack === 'collapse') {
      c.globalAlpha = 0.5 + p * 0.5;
      star(c, x, y, s, s * 0.35, 4, clock * 3, '#ffd0dc', 0.05);
      c.globalAlpha = 1;
    } else if (attack === 'blast') {
      // The bomb falling into the circle.
      const h = y - (1 - p) * 4;
      ell(c, x, h, 0.22, 0.22, '#3d2b52', 0.06);
      star(c, x + 0.15, h - 0.25, 0.14, 0.06, 5, clock * 14, '#ffd23f');
    } else if (attack === 'jump') {
      // The shadow of whatever is coming down.
      c.fillStyle = `rgba(30,8,45,${0.3 + p * 0.35})`;
      c.beginPath();
      c.ellipse(x, y, r * (0.25 + p * 0.55), r * (0.2 + p * 0.42), 0, 0, TAU);
      c.fill();
    } else if (attack === 'erupt') {
      c.save();
      c.translate(x, y);
      for (let i = 0; i < 6; i++) {
        c.save();
        c.rotate(i * 1.05 + noise(i, 3) * 0.5);
        jagged(c, r * (0.35 + p * 0.65), 0.3, 0.3, i);
        c.strokeStyle = '#4a1a16';
        c.lineWidth = 0.1;
        c.stroke();
        c.restore();
      }
      c.restore();
    } else if (attack === 'rockfall') {
      shadow(c, x, y + 0.1, r * (0.3 + p * 0.6), 0.9);
      const h = y - (1 - p * p) * 6;
      const k = Math.min(0.75, r * 0.45);
      poly(c, [x - k, h - k * 0.2, x - k * 0.45, h - k, x + k * 0.55, h - k * 0.85, x + k, h - k * 0.05, x + k * 0.5, h + k * 0.7, x - k * 0.55, h + k * 0.6], '#b7a294', 0.07);
      poly(c, [x - k * 0.45, h - k, x + k * 0.55, h - k * 0.85, x, h - k * 0.2], '#e4d5c8');
    } else if (attack === 'bite' || attack === 'claw') {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 0.07;
      c.beginPath();
      for (let i = -1; i <= 1; i++) {
        c.moveTo(x + i * r * 0.3 + r * 0.2, y - r * 0.35);
        c.lineTo(x + i * r * 0.3 - r * 0.2, y - r * 0.35 + r * 0.7 * p);
      }
      c.stroke();
    } else if (attack === 'slam' || attack === 'burst') {
      c.strokeStyle = 'rgba(255,255,255,0.7)';
      c.lineWidth = 0.07;
      circle(c, x, y, r * (1 - ((clock * 1.5) % 1) * 0.55));
      c.stroke();
    }
  }

  // Along the x axis from 0 to len, `w` wide.
  function strikeLine(c, t, len, w) {
    const p = t.progress;
    if (t.attack === 'dart') {
      // A dart's path is a thread: a faint lane and a hard bright wire down it.
      c.fillStyle = 'rgba(255,35,75,0.22)';
      c.fillRect(0, -w / 2, len, w);
      c.lineCap = 'butt';
      c.strokeStyle = late(p);
      c.lineWidth = 0.06 + p * 0.14;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(len, 0);
      c.stroke();
      c.lineCap = 'round';
      c.strokeStyle = '#ffffff';
      c.lineWidth = 0.06;
      c.beginPath();
      for (let x = (clock * 7) % 1.6; x < len; x += 1.6) {
        c.moveTo(x - 0.22, -0.18);
        c.lineTo(x, 0);
        c.lineTo(x - 0.22, 0.18);
      }
      c.stroke();
      return;
    }
    c.fillStyle = BED;
    c.fillRect(0, -w / 2, len, w);
    c.fillStyle = FILL;
    c.fillRect(0, (-w / 2) * p, len, w * p);
    c.beginPath();
    c.rect(0, -w / 2, len, w);
    rim(c, late(p), false);
    if (t.attack === 'rain') {
      c.strokeStyle = 'rgba(235,248,255,0.9)';
      c.lineWidth = 0.05;
      c.beginPath();
      const from = Math.max(0, Math.floor(-viewH - t.x));
      for (let i = from; i * 0.7 < len; i++) {
        const x = i * 0.7 + noise(i, 1) * 0.4;
        const y = ((noise(i, 2) + clock * 2.2) % 1) * (w - 0.3) - w / 2;
        c.moveTo(x, y);
        c.lineTo(x + 0.2, y + 0.28);
      }
      c.stroke();
    } else if (t.attack === 'quake') {
      jagged(c, len, w * 0.7, 0.55, 5);
      c.strokeStyle = '#4a1a16';
      c.lineWidth = 0.08 + p * 0.14;
      c.stroke();
    } else if (t.attack === 'arc') {
      // Crackling: the path jumps many times a second.
      const beat = calm() ? 3 : Math.floor(clock * 18);
      for (let n = 0; n < 2; n++) {
        jagged(c, len, w * (n ? 1.1 : 0.7), 0.4, beat + n * 31);
        c.strokeStyle = '#2b3a9c';
        c.lineWidth = 0.14;
        c.stroke();
        c.strokeStyle = n ? '#8ff4ff' : '#ffffff';
        c.lineWidth = 0.05 + p * 0.06;
        c.stroke();
      }
      for (const x of [0, len]) star(c, x, 0, 0.35 + p * 0.2, 0.12, 6, clock * 9, '#8ff4ff', 0.05);
    }
  }

  function aimLine(c, t, len, w) {
    const p = t.progress;
    const rush = t.attack !== 'spit' && t.attack !== 'gaze' && t.attack !== 'feather';
    // Pink rather than red, which turns to tan on grass.
    c.fillStyle = 'rgba(255,40,130,0.24)';
    c.fillRect(0, -w / 2, len, w);
    // How soon, without yet claiming the ground.
    c.fillStyle = 'rgba(255,40,100,0.3)';
    c.fillRect(0, -w / 2, len * p, w);
    c.beginPath();
    if (w < 0.7) {
      c.moveTo(0, 0);
      c.lineTo(len, 0);
    } else {
      c.moveTo(0, -w / 2);
      c.lineTo(len, -w / 2);
      c.moveTo(0, w / 2);
      c.lineTo(len, w / 2);
    }
    aimStroke(c);
    const arm = rush ? Math.min(0.45, w * 0.3) : 0.2;
    const step = rush ? Math.max(1.1, w * 0.8) : 1.3;
    c.beginPath();
    for (let x = (clock * 4) % step; x < len - arm; x += step) {
      c.moveTo(x, -arm);
      c.lineTo(x + arm, 0);
      c.lineTo(x, arm);
    }
    c.strokeStyle = late(p) === '#e01028' ? 'rgba(255,255,255,0.7)' : '#fff36b';
    c.lineWidth = 0.09;
    c.stroke();
  }

  function drawRingAim(c, t) {
    const p = t.progress;
    c.fillStyle = 'rgba(255,60,80,0.14)';
    circle(c, t.x, t.y, t.r);
    c.arc(t.x, t.y, t.inner, 0, TAU, true);
    c.fill();
    circle(c, t.x, t.y, t.r);
    aimStroke(c);
    circle(c, t.x, t.y, t.inner + (t.r - t.inner) * p);
    aimStroke(c);
    // Arrowheads: shots are about to fly outward.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const r = t.r + 0.1 + p * 0.25;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      poly(c, [t.x + cos * (r + 0.3), t.y + sin * (r + 0.3), t.x + cos * r - sin * 0.17, t.y + sin * r + cos * 0.17, t.x + cos * r + sin * 0.17, t.y + sin * r - cos * 0.17], '#ff8a7a', 0.045);
    }
  }

  // The outline of every blow about to land, once more over the smoke of the hero's own attacks.
  function drawRims(c, list) {
    for (const t of list) {
      if (!t.hurts || t.progress < 0.25) continue;
      if (t.shape === 'circle') {
        if (!visible(t.x, t.y, t.r + 1)) continue;
        circle(c, t.x, t.y, t.r);
      } else {
        const a = Math.atan2(t.y2 - t.y, t.x2 - t.x);
        const ox = (-Math.sin(a) * t.width) / 2;
        const oy = (Math.cos(a) * t.width) / 2;
        c.beginPath();
        c.moveTo(t.x + ox, t.y + oy);
        c.lineTo(t.x2 + ox, t.y2 + oy);
        c.moveTo(t.x - ox, t.y - oy);
        c.lineTo(t.x2 - ox, t.y2 - oy);
      }
      rim(c, late(t.progress), true);
    }
  }

  function drawTelegraphs(c, list) {
    for (const t of list) {
      c.lineCap = 'round';
      if (t.shape === 'circle') {
        if (!visible(t.x, t.y, t.r + 1)) continue;
        if (t.hurts) strikeCircle(c, t);
        else {
          circle(c, t.x, t.y, t.r);
          aimStroke(c);
        }
      } else if (t.shape === 'line') {
        const dx = t.x2 - t.x;
        const dy = t.y2 - t.y;
        const len = Math.hypot(dx, dy) || 1;
        c.save();
        c.translate(t.x, t.y);
        c.rotate(Math.atan2(dy, dx));
        if (t.hurts) strikeLine(c, t, len, t.width);
        else aimLine(c, t, len, t.width);
        c.restore();
      } else if (visible(t.x, t.y, t.r + 1)) drawRingAim(c, t);
    }
  }

  // A violet whirlwind, deliberately unlike an attack warning: something is about to arrive here.
  function drawSpawns(c, spawns) {
    for (const s of spawns) {
      if (!visible(s.x, s.y, 3)) continue;
      const big = Boolean(BOSSES[s.kind]);
      const r = big ? 2.2 : s.elite ? 0.95 : 0.62;
      const p = s.progress;
      c.fillStyle = `rgba(74,40,140,${0.18 + p * 0.25})`;
      c.beginPath();
      c.ellipse(s.x, s.y, r * (0.5 + p * 0.5), r * (0.5 + p * 0.5) * 0.7, 0, 0, TAU);
      c.fill();
      for (let i = 0; i < 3; i++) {
        const a = clock * 9 + (i * TAU) / 3;
        const rr = r * (1.25 - p * 0.55);
        c.strokeStyle = i ? '#ffffff' : s.elite ? '#ffd23f' : '#b98cff';
        c.lineWidth = 0.1;
        c.beginPath();
        c.ellipse(s.x, s.y - i * p * 0.3, rr * (1 - i * 0.18), rr * 0.6 * (1 - i * 0.18), 0, a, a + 2.4);
        c.stroke();
      }
    }
  }

  function drawPickups(c, pickups) {
    for (const p of pickups) {
      if (!visible(p.x, p.y, 1)) continue;
      const bob = Math.sin(clock * 4 + p.id) * 0.07;
      if (p.kind === 'mote') {
        const s = (p.value >= 3 ? 0.82 : 0.55) * (1 + Math.sin(clock * 6 + p.id * 2) * 0.08);
        shadow(c, p.x, p.y + 0.22, s * 0.3, 0.7);
        c.drawImage(moteImg, p.x - s / 2, p.y - s / 2 + bob - 0.06, s, s);
      } else if (p.kind === 'heart') {
        shadow(c, p.x, p.y + 0.3, 0.3);
        glow(c, p.x, p.y - 0.05, 0.55, 0.6);
        c.drawImage(heartImg, p.x - 0.36, p.y - 0.4 + bob, 0.72, 0.72);
      } else {
        const lucky = p.value > 1;
        shadow(c, p.x, p.y + 0.3, 0.65);
        glow(c, p.x, p.y - 0.1, lucky ? 1.8 : 1.1, 0.65 + Math.sin(clock * 3) * 0.2);
        const y = p.y + bob * 0.4;
        if (lucky) {
          c.globalAlpha = 0.55;
          star(c, p.x, y - 0.05, 1.15, 0.3, 8, clock * 0.6, '#ffe45c');
          c.globalAlpha = 1;
        }
        poly(c, [p.x - 0.42, y - 0.08, p.x + 0.42, y - 0.08, p.x + 0.38, y + 0.34, p.x - 0.38, y + 0.34], lucky ? '#ffc21f' : '#c9803f', 0.06);
        poly(c, [p.x - 0.46, y - 0.08, p.x - 0.36, y - 0.4, p.x, y - 0.48, p.x + 0.36, y - 0.4, p.x + 0.46, y - 0.08], lucky ? '#ffe45c' : '#e59a3c', 0.06);
        for (const side of [-0.25, 0.25]) poly(c, [p.x + side - 0.06, y - 0.42, p.x + side + 0.06, y - 0.42, p.x + side + 0.06, y + 0.34, p.x + side - 0.06, y + 0.34], lucky ? '#ffffff' : '#ffd23f', 0.03);
        ell(c, p.x, y - 0.04, 0.11, 0.13, lucky ? '#ff4d8d' : '#ffd23f', 0.05);
        if (lucky) {
          for (let i = 0; i < 3; i++) {
            const k = (clock * 0.8 + i / 3) % 1;
            star(c, p.x + Math.sin(i * 2.4 + p.id) * 0.62, y + 0.1 - k * 1.1, 0.19 * Math.sin(k * Math.PI), 0.05 * Math.sin(k * Math.PI), 4, 0, '#fffbe0');
          }
        }
        star(c, p.x + 0.5, y - 0.5, 0.16, 0.045, 4, clock * 2, '#ffffff');
      }
    }
  }

  // ---------------------------------------------------------------- creatures

  const liftOf = (e) => (e.flying ? (e.boss ? 0.7 : 0.62) : e.r * 0.3);

  // Dug in: only the earth it heaves up shows.
  function drawBuried(c, e) {
    const t = clock * 2 + e.id;
    c.save();
    c.translate(e.x, e.y);
    drawCreature(c, 'mole', e.r * 0.95, t, e.facing.x, e.facing.y, e.mode === 'windup' ? 'windup' : 'dig', 1, 0.065);
    c.restore();
    for (let i = 0; i < 3; i++) {
      const k = (t * 1.3 + i / 3) % 1;
      ell(c, e.x - e.facing.x * (0.4 + k * 0.6) + Math.sin(i * 9) * 0.2, e.y - e.facing.y * (0.4 + k * 0.6) + 0.15, 0.1 * (1 - k) + 0.02, 0.07 * (1 - k) + 0.02, '#a46a3c');
    }
  }

  // Melted into the dark: a smudge and two eyes.
  function drawHidden(c, e) {
    const y = e.y - liftOf(e) - e.r * 0.25;
    c.globalAlpha = 0.14 + Math.sin(clock * 3 + e.id) * 0.05;
    ell(c, e.x, e.y - liftOf(e), e.r * 0.8, e.r, '#2a1050');
    c.globalAlpha = Math.sin(clock * 1.3 + e.id) > 0.93 ? 0.25 : 0.9;
    for (const s of [-1, 1]) ell(c, e.x + s * e.r * 0.3 + e.facing.x * 0.1, y, 0.075, 0.055, '#f4d8ff', 0.035, '#8b55d6');
    c.globalAlpha = 1;
  }

  function drawEnemy(c, e, dt) {
    if (!visible(e.x, e.y, e.boss ? 5 : 2)) return;
    let m = meta.get(e.id);
    if (!m) meta.set(e.id, (m = { born: -1, x: e.x, y: e.y }));
    if (e.asleep) m.asleep = true;
    else if (m.asleep) {
      m.asleep = false;
      m.woke = clock;
    }
    // A blink leaves a puff behind and another where it arrives.
    if (Math.hypot(e.x - m.x, e.y - m.y) > 1.5 && dt > 0) {
      fx.puffs(m.x, m.y - 0.6, '#cbb8ff', 8, 3, 0.24);
      fx.ring(e.x, e.y - 0.6, '#cbb8ff', 1.2, 0.3, 0.2);
    }
    m.x = e.x;
    m.y = e.y;
    if (e.buried) return drawBuried(c, e);
    if (e.hidden) return drawHidden(c, e);

    const age = (clock - m.born) / 0.22;
    const pop = age < 1 ? 0.3 + 0.7 * age + Math.sin(age * Math.PI) * 0.25 : 1;
    const stuck = e.frozen > 0;
    const bob = e.flying && !stuck ? Math.sin(clock * (e.asleep ? 1.4 : 3) + e.id) * 0.08 : 0;
    const jump = e.hop > 0 ? Math.sin(Math.min(1, e.hop) * Math.PI) : 0;
    const x = e.x;
    const y = e.y - liftOf(e) + bob - jump * 3.2;

    if (e.flying) {
      // Fliers cast on land; over open sky the drop is too far to see much.
      shadow(c, e.x, e.y + e.r * 0.45, e.r * (e.boss ? 1.3 : 0.9) * (1 - jump * 0.4), tileAt(e.x, e.y) === 'void' ? 0.25 : 0.85);
    } else {
      shadow(c, e.x, e.y + e.r * 0.55, e.r * 1.35 * (1 - jump * 0.45), 1 - jump * 0.3);
    }
    if (e.angry > 0 && !e.asleep) {
      const r = e.r * (2 + Math.sin(clock * 12) * 0.15);
      c.drawImage(art.rage, x - r, y - r, r * 2, r * 2);
    }
    if (e.elite) {
      c.strokeStyle = '#ffd23f';
      c.lineWidth = 0.09;
      c.setLineDash([0.28, 0.16]);
      c.lineDashOffset = -clock;
      c.beginPath();
      c.ellipse(e.x, e.y + e.r * 0.4, e.r * 1.35, e.r * 0.85, 0, 0, TAU);
      c.stroke();
      c.setLineDash([]);
    }
    for (const twist of e.twists) auraBehind(c, e, twist, x, y);

    // Winding up: a quiver and a swell warn before the telegraph fills.
    const wind = e.mode === 'windup' && !stuck;
    const jitter = wind && !e.boss ? Math.sin(clock * 55) * 0.04 : 0;
    const size = e.r * pop * (wind ? 1 + Math.sin(clock * 18) * 0.05 : 1) * (1 + jump * 0.15);
    const white = e.boss ? clock - m.blink < BLINK : e.flash > 0;
    setTint(white ? 'flash' : stuck ? 'slow' : e.burning > 0 && Math.sin(clock * 14) > -0.3 ? 'burn' : e.slowed > 0 ? 'slow' : e.asleep ? 'sleep' : null);
    c.save();
    c.translate(x + jitter, y);
    if (e.asleep) {
      const breath = Math.sin(clock * 2 + e.id) * 0.05;
      c.scale(1 - breath, 1 + breath);
    }
    // Sleepers barely stir and the frozen not at all: their animation clock runs slow or stops.
    drawCreature(c, e.kind, size, stuck ? e.id : clock * (e.asleep ? 0.12 : 1) + e.id * 0.37, e.facing.x, e.facing.y, e.stun > 0 ? 'stunned' : e.mode, e.phase, e.boss ? 0.09 : 0.065);
    c.restore();
    setTint(null);

    if (e.burning > 0) {
      for (let i = 0; i < 3; i++) {
        const k = (clock * 2.2 + i / 3 + e.id * 0.1) % 1;
        put(c, art.flame, x + Math.sin(i * 2.6 + e.id) * e.r * 0.7, y + e.r * 0.3 - k * e.r * 1.6, 0.8 * (1 - k) + 0.2);
      }
    }
    if (stuck) put(c, art.ice, x, y, e.r * 1.1);
    else if (e.slowed > 0) {
      for (let i = 0; i < 3; i++) {
        const a = i * 2.2 + e.id + clock;
        star(c, x + Math.cos(a) * e.r * 0.9, y + Math.sin(a) * e.r * 0.55, 0.13, 0.04, 6, clock, '#ffffff', 0.025, '#3fa8e0');
      }
    }
    if (e.stun > 0 || e.mode === 'stunned') {
      for (let i = 0; i < 3; i++) {
        const a = clock * 5 + (i * TAU) / 3;
        put(c, art.stun, x + Math.cos(a) * e.r * 0.75, y - e.r * 1.05 + Math.sin(a) * e.r * 0.28);
      }
    }
    if (e.mode === 'spin') {
      c.strokeStyle = 'rgba(255,255,255,0.8)';
      c.lineWidth = 0.1;
      for (let i = 0; i < 3; i++) {
        const a = clock * 9 + (i * TAU) / 3;
        c.beginPath();
        c.arc(x, y, e.r * 1.4, a, a + 1.2);
        c.stroke();
      }
    }
    for (const twist of e.twists) auraFront(c, e, twist, x, y);
    if (e.elite) {
      // A little crown marks every elite.
      const cy = y - e.r * 1.35 - 0.62;
      poly(c, [x - 0.24, cy + 0.14, x - 0.3, cy - 0.14, x - 0.1, cy, x, cy - 0.22, x + 0.1, cy, x + 0.3, cy - 0.14, x + 0.24, cy + 0.14], '#ffd23f', 0.05);
    }
    if (e.boss && e.age > TIRES) drawSweat(c, e, x, y);
    if (e.guard > 0) drawGuard(c, e, x, y);
    if (e.asleep) drawDoze(c, e, x, y);
    else if (clock - m.woke < 0.8) {
      const k = (clock - m.woke) / 0.8;
      label(c, x, y - e.r - (e.elite ? 1.05 : 0.4), '!', '#ffd23f', 0.75 + Math.max(0, 0.25 - k) * 2);
    }
    const by = y - e.r * 1.35 - 0.2;
    if (!e.boss && (e.hp < e.maxHp || e.shield > 0)) {
      const w = Math.max(0.7, e.r * 1.7);
      c.fillStyle = INK;
      c.fillRect(x - w / 2 - 0.045, by - 0.045, w + 0.09, 0.21);
      c.fillStyle = e.elite ? '#ffb020' : '#ff4266';
      c.fillRect(x - w / 2, by, w * clamp(e.hp / e.maxHp, 0, 1), 0.12);
      if (e.shield > 0) {
        c.fillStyle = '#6fd0ff';
        c.fillRect(x - w / 2, by, w * clamp(e.shield / (e.maxHp * 0.4), 0, 1), 0.06);
      }
    }
    // A badge for each twist, beside one another over the head.
    for (let i = 0; i < e.twists.length; i++) {
      put(c, art.twist[e.twists[i]], x + (i - (e.twists.length - 1) / 2) * 0.48, e.boss ? y - e.r * 1.6 : by - 0.2);
    }
  }

  // A keeper that has fought too long: drops of sweat fly off its brow.
  function drawSweat(c, e, x, y) {
    for (let i = 0; i < 4; i++) {
      const k = (clock * 1.3 + i / 4) % 1;
      const side = i % 2 ? 1 : -1;
      c.globalAlpha = 1 - k * k;
      put(c, art.sweat, x + side * e.r * (0.75 + k * 0.55), y - e.r * (0.85 - i * 0.07) - Math.sin(k * Math.PI) * 0.35 + k * k * 0.9, 0.8 + e.r * 0.25);
    }
    c.globalAlpha = 1;
  }

  // A boss that cannot be hurt for a moment stands inside a turning wall of plates.
  function drawGuard(c, e, x, y) {
    const r = e.r * 1.6;
    c.fillStyle = 'rgba(255,255,255,0.16)';
    circle(c, x, y, r);
    c.fill();
    c.lineWidth = 0.09;
    c.strokeStyle = '#ffffff';
    c.stroke();
    c.lineCap = 'butt';
    c.lineWidth = 0.22;
    c.strokeStyle = 'rgba(159,232,255,0.85)';
    for (let i = 0; i < 6; i++) {
      const a = clock * 2.5 + (i * TAU) / 6;
      c.beginPath();
      c.arc(x, y, r * 1.1, a, a + 0.6);
      c.stroke();
    }
    c.lineCap = 'round';
  }

  // Little z's drifting up from a sleeper.
  function drawDoze(c, e, x, y) {
    for (let i = 0; i < 2; i++) {
      const k = (clock * 0.45 + i / 2 + e.id * 0.17) % 1;
      const s = 0.22 + k * 0.22;
      c.globalAlpha = Math.sin(k * Math.PI);
      c.drawImage(zImg, x + e.r * 0.4 + k * 0.35, y - e.r - k * 0.7, s, s);
    }
    c.globalAlpha = 1;
  }

  function auraBehind(c, e, twist, x, y) {
    const color = TWIST_COLOR[twist];
    c.globalAlpha = (0.26 + Math.sin(clock * 5) * 0.07) / e.twists.length;
    c.fillStyle = color;
    circle(c, x, y, e.r * 1.35);
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = color;
    if (twist === 'swift') {
      c.lineWidth = 0.09;
      for (let i = -1; i <= 1; i++) {
        const k = (clock * 3 + i * 0.3 + 1) % 1;
        const bx = x - e.facing.x * e.r * (1.1 + k) - e.facing.y * i * e.r * 0.7;
        const by = y - e.facing.y * e.r * (1.1 + k) + e.facing.x * i * e.r * 0.7;
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(bx - e.facing.x * 0.55, by - e.facing.y * 0.55);
        c.stroke();
      }
    } else if (twist === 'bursting') {
      star(c, x, y, e.r * (1.6 + Math.sin(clock * 9) * 0.12), e.r * 1.1, 11, clock * 0.8, color, 0.05);
    } else if (twist === 'dragging') {
      // Rings drawing inward, out to where the pull begins.
      c.lineWidth = 0.06;
      for (let i = 0; i < 3; i++) {
        const k = (clock * 0.8 + i / 3) % 1;
        c.globalAlpha = k * 0.6;
        circle(c, e.x, e.y, e.r + (1 - k) * 2.6);
        c.stroke();
      }
      c.globalAlpha = 1;
    } else if (twist === 'raging') {
      // The hurt one burns redder.
      const r = e.r * 2.1;
      c.globalAlpha = 0.25 + 0.75 * (1 - e.hp / e.maxHp);
      c.drawImage(art.rage, x - r, y - r, r * 2, r * 2);
      c.globalAlpha = 1;
    }
  }

  function auraFront(c, e, twist, x, y) {
    if (twist === 'splitting') {
      for (let i = 0; i < 3; i++) {
        const a = clock * 2.4 + (i * TAU) / 3;
        ell(c, x + Math.cos(a) * e.r * 1.35, y + Math.sin(a) * e.r * 0.8, 0.17, 0.17, TWIST_COLOR.splitting, 0.05);
      }
    } else if (twist === 'shielded' && e.shield > 0) {
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + clock * 0.6;
        c.lineTo(x + Math.cos(a) * e.r * 1.45, y + Math.sin(a) * e.r * 1.45);
      }
      c.closePath();
      c.fillStyle = 'rgba(90,170,255,0.22)';
      c.fill();
      c.lineWidth = 0.14;
      c.strokeStyle = '#ffffff';
      c.stroke();
      c.lineWidth = 0.07;
      c.strokeStyle = TWIST_COLOR.shielded;
      c.stroke();
    } else if (twist === 'charged') {
      c.strokeStyle = TWIST_COLOR.charged;
      c.lineWidth = 0.07;
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + Math.floor(clock * 10) * 1.3;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        c.beginPath();
        c.moveTo(x + cos * e.r, y + sin * e.r);
        c.lineTo(x + cos * e.r * 1.3 - sin * 0.14, y + sin * e.r * 1.3 + cos * 0.14);
        c.lineTo(x + cos * e.r * 1.65, y + sin * e.r * 1.65);
        c.stroke();
      }
    }
  }

  // ---------------------------------------------------------------- the hero

  function updateTail(h, x, y, dt) {
    const nx = x - h.facing.x * 0.05;
    const ny = y - 0.02;
    if (!tailReady || Math.hypot(nx - tail[0], ny - tail[1]) > 2) {
      for (let i = 0; i < TAIL_POINTS; i++) {
        tail[i * 2] = nx - h.facing.x * i * 0.06;
        tail[i * 2 + 1] = ny + i * 0.05;
      }
      tailReady = true;
    }
    tail[0] = nx;
    tail[1] = ny;
    // The tail streams in a breeze even at rest, and is dragged behind when moving.
    const breeze = dt * (h.flying ? 0.9 : 0.5);
    for (let i = 1; i < TAIL_POINTS; i++) {
      tail[i * 2] += breeze * (h.moving ? -h.facing.x : -0.8);
      tail[i * 2 + 1] += breeze * (h.moving ? -h.facing.y : 0.55);
      const dx = tail[i * 2] - tail[i * 2 - 2];
      const dy = tail[i * 2 + 1] - tail[i * 2 - 1];
      const d = Math.hypot(dx, dy) || 1;
      const gap = h.flying ? 0.16 : 0.12;
      if (d > gap) {
        tail[i * 2] = tail[i * 2 - 2] + (dx / d) * gap;
        tail[i * 2 + 1] = tail[i * 2 - 1] + (dy / d) * gap;
      }
    }
    for (let i = 0; i < TAIL_POINTS; i++) {
      const wave = Math.sin(clock * 11 - i * 0.9) * 0.012 * i;
      tailDraw[i * 2] = tail[i * 2] + wave * 0.5;
      tailDraw[i * 2 + 1] = tail[i * 2 + 1] + wave;
    }
  }

  // Wind drawn out behind the hero, longer and brighter the higher the flow.
  function drawWake(c, h, x, y, dt) {
    if (!wakeReady || Math.hypot(x - wake[0], y - wake[1]) > 2.5) {
      for (let i = 0; i < WAKE_POINTS; i++) {
        wake[i * 2] = x;
        wake[i * 2 + 1] = y;
      }
      wakeReady = true;
    }
    wakeWait -= dt;
    if (wakeWait <= 0 && dt > 0) {
      wakeWait = 0.022;
      wake.copyWithin(2, 0, WAKE_POINTS * 2 - 2);
      wake[0] = x;
      wake[1] = y;
    }
    const tier = h.flowTier;
    if (!tier) return;
    const [points, alpha] = WAKE[tier];
    for (let side = -1; side <= 1; side++) {
      if (tier < 3 && !side) continue;
      let px = x + side * -h.facing.y * 0.34;
      let py = y + side * h.facing.x * 0.34;
      c.strokeStyle = tier === 4 ? (side ? '#ffe45c' : '#ffffff') : side ? '#c4f4ff' : '#ffffff';
      for (let i = 1; i < points; i++) {
        const k = i / points;
        const wave = Math.sin(clock * 16 - i * 0.8 + side * 2) * 0.07 * k;
        const nx = wake[i * 2] + side * -h.facing.y * 0.34 * (1 - k * 0.5) + wave;
        const ny = wake[i * 2 + 1] + side * h.facing.x * 0.34 * (1 - k * 0.5) + wave;
        c.globalAlpha = alpha * (1 - k);
        c.lineWidth = (side ? 0.19 : 0.34) * (1 - k) + 0.02;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(nx, ny);
        c.stroke();
        px = nx;
        py = ny;
      }
    }
    // At the top of the flow a ring of wind turns about the feet.
    if (tier === 4) {
      c.lineWidth = 0.07;
      for (let i = 0; i < 3; i++) {
        const a = clock * 8 + (i * TAU) / 3;
        c.globalAlpha = 0.75;
        c.strokeStyle = i ? '#ffffff' : '#ffd23f';
        c.beginPath();
        c.ellipse(h.x, h.y + 0.14, 0.72, 0.4, 0, a, a + 1.3);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  // Under the hero: what is on them that is not them.
  function drawBlessings(c, state, x, y) {
    const h = state.hero;
    if (h.focus > 0) {
      // A perfect dodge's fury.
      const fade = Math.min(1, h.focus);
      c.globalAlpha = fade * 0.9;
      c.strokeStyle = '#7ff4ff';
      c.lineWidth = 0.07;
      for (let i = 0; i < 6; i++) {
        const k = (clock * 2.2 + i / 6) % 1;
        const side = ((i * 0.618) % 1) * 1.2 - 0.6;
        c.beginPath();
        c.moveTo(x + side, y + 0.4 - k * 0.9);
        c.lineTo(x + side, y + 0.15 - k * 0.9);
        c.stroke();
      }
      c.beginPath();
      c.ellipse(x, y + 0.36, 0.62, 0.34, 0, 0, TAU);
      c.stroke();
      c.globalAlpha = 1;
    }
    if (h.encore > 0) {
      c.globalAlpha = Math.min(1, h.encore);
      for (let i = 0; i < 3; i++) {
        const a = clock * 3 + (i * TAU) / 3;
        const nx = x + Math.cos(a) * 0.85;
        const ny = y + Math.sin(a) * 0.42 - 0.1;
        ell(c, nx, ny, 0.1, 0.075, '#d9a8ff', 0.04);
        c.strokeStyle = INK;
        c.lineWidth = 0.05;
        c.beginPath();
        c.moveTo(nx + 0.085, ny);
        c.lineTo(nx + 0.085, ny - 0.3);
        c.lineTo(nx + 0.2, ny - 0.22);
        c.stroke();
      }
      c.globalAlpha = 1;
    }
    if (state.surging) {
      c.strokeStyle = state.surging.evolved ? '#ffb02e' : '#ffe98a';
      for (let i = 0; i < 2; i++) {
        const a = clock * (i ? -7 : 9);
        c.lineWidth = 0.11;
        for (let k = 0; k < 3; k++) {
          c.beginPath();
          c.ellipse(x, y + 0.2, 0.75 + i * 0.3, 0.46 + i * 0.18, 0, a + (k * TAU) / 3, a + (k * TAU) / 3 + 1.1);
          c.stroke();
        }
      }
    }
  }

  function drawCourier(c, state, dt) {
    const h = state.hero;
    const k = h.height;
    const lift = k * HERO_LIFT;
    const x = h.x;
    const y = h.y - BODY - lift;
    const over = tileAt(h.x, h.y);

    drawWake(c, h, x, y, dt);
    if (over !== 'void') shadow(c, h.x, h.y + 0.22, 0.52 * (1 - k * 0.4), 1 - k * 0.3);
    else shadow(c, h.x, h.y + 1.1, 0.4, 0.3 * k + 0.1);
    if (k > 0.05) {
      // The ring marks where the hero really is, since shots are judged there.
      c.globalAlpha = k * 0.85;
      c.strokeStyle = '#ffffff';
      c.lineWidth = 0.055;
      c.setLineDash([0.2, 0.14]);
      c.beginPath();
      c.ellipse(h.x, h.y + 0.08, 0.42, 0.3, 0, 0, TAU);
      c.stroke();
      c.setLineDash([]);
      c.globalAlpha = 1;
    }
    drawBlessings(c, state, x, y);

    ghostWait -= dt;
    if (h.dashing && ghostWait <= 0 && dt > 0) {
      const g = ghosts[ghostNext];
      ghostNext = (ghostNext + 1) % ghosts.length;
      g.x = x;
      g.y = y;
      g.age = 0;
      ghostWait = 0.03;
    }
    for (const g of ghosts) {
      if (g.age >= 0.25) continue;
      g.age += dt;
      c.globalAlpha = Math.max(0, 1 - g.age / 0.25) * 0.55;
      c.fillStyle = '#d5f6ff';
      c.beginPath();
      c.ellipse(g.x, g.y + 0.1, 0.27, 0.3, 0, 0, TAU);
      c.arc(g.x, g.y - 0.28, 0.3, 0, TAU);
      c.fill();
      c.globalAlpha = 1;
    }

    // Wind streaks while aloft, dashing or deep in the flow.
    if (((k > 0.4 || h.flowTier > 1) && h.moving) || h.dashing) {
      const d = h.dashing ? h.dashDir : h.facing;
      const n = Math.max(6, h.flowTier * 3);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 0.05;
      for (let i = 0; i < n; i++) {
        const p = (clock * 3 + i / n) % 1;
        const side = (((i * 0.618) % 1) - 0.5) * 1.8;
        const sx = x - d.x * (0.3 + p * (1.3 + h.flowTier * 0.3)) - d.y * side;
        const sy = y - d.y * (0.3 + p * (1.3 + h.flowTier * 0.3)) + d.x * side;
        c.globalAlpha = Math.sin(p * Math.PI) * 0.75;
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx - d.x * 0.5, sy - d.y * 0.5);
        c.stroke();
      }
      c.globalAlpha = 1;
    }

    updateTail(h, x, y, dt);
    const blink = h.invuln > 0 && !h.dashing && h.flash <= 0 && !state.surging && Math.sin(clock * 30) > 0;
    if (blink) c.globalAlpha = 0.55;
    setTint(h.flash > 0 && Math.sin(clock * 45) > -0.3 ? 'flash' : null);
    drawTail(c, tailDraw, 0.12);
    heroArgs.t = clock;
    heroArgs.fx = h.facing.x;
    heroArgs.fy = h.facing.y;
    heroArgs.moving = h.moving;
    heroArgs.flying = h.flying;
    heroArgs.spread = k;
    heroArgs.wings = h.charms.wings ?? (k > 0 ? 1 : 0);
    c.save();
    c.translate(x, y);
    // A dark pool and a pale halo keep the courier findable in a crowd and against a bright blast.
    c.globalAlpha = 0.5;
    c.drawImage(shadowImg, -0.62, -0.72, 1.24, 1.34);
    glow(c, 0, 0, 0.8, blink ? 0.3 : 0.45);
    c.globalAlpha = blink ? 0.55 : 1;
    const grow = 1.18 + k * 0.2;
    c.scale(grow, grow);
    drawHero(c, heroArgs);
    c.restore();
    setTint(null);
    c.globalAlpha = 1;

    if (h.aegis) {
      c.fillStyle = 'rgba(127,233,255,0.2)';
      circle(c, x, y - 0.05, 0.78 + Math.sin(clock * 3) * 0.03);
      c.fill();
      c.lineWidth = 0.09;
      c.strokeStyle = '#2b9fd8';
      c.stroke();
      c.lineWidth = 0.035;
      c.strokeStyle = '#ffffff';
      c.stroke();
      c.lineWidth = 0.08;
      c.beginPath();
      c.arc(x, y - 0.05, 0.6, 3.6, 4.6);
      c.stroke();
    }
  }

  // Meters sit on top of everything so a crowd cannot hide them.
  function drawGauges(c, h) {
    const y = h.y - BODY - h.height * HERO_LIFT;
    const n = h.dashMax;
    for (let i = 0; i < n; i++) {
      const px = h.x + (i - (n - 1) / 2) * 0.27;
      const py = h.y + 0.55;
      c.fillStyle = INK;
      circle(c, px, py, 0.11);
      c.fill();
      const full = i < h.dashCharges;
      c.fillStyle = full ? '#7fefff' : '#ffffff';
      if (full) {
        circle(c, px, py, 0.075);
        c.fill();
      } else if (i === h.dashCharges) {
        c.beginPath();
        c.moveTo(px, py);
        c.arc(px, py, 0.075, -Math.PI / 2, -Math.PI / 2 + h.dashRecharge * TAU);
        c.fill();
      }
    }
    if (h.flying && !h.unlimited) {
      const low = h.air < 0.25;
      const r = low ? 0.86 + Math.sin(clock * 22) * 0.05 : 0.82;
      const a0 = 1.15;
      const a1 = -1.15;
      c.lineCap = 'round';
      c.strokeStyle = INK;
      c.lineWidth = low ? 0.27 : 0.21;
      c.beginPath();
      c.arc(h.x, y, r, a0, a1, true);
      c.stroke();
      c.strokeStyle = low ? (Math.sin(clock * 22) > 0 ? '#ff2d45' : '#ffd23f') : '#7fefff';
      c.lineWidth = low ? 0.17 : 0.11;
      c.beginPath();
      c.arc(h.x, y, r, a0, a0 - (a0 - a1) * h.air, true);
      c.stroke();
      if (low) label(c, h.x, y - 1.05, '!', '#ff4266', 0.6);
    }
  }

  // ---------------------------------------------------------------- the hero's attacks

  function drawFriends(c, friends) {
    for (const f of friends) {
      if (!visible(f.x, f.y, 2)) continue;
      const bob = Math.sin(clock * 6 + (f.kind === 'pup' ? 2 : 0)) * 0.07;
      const x = f.x;
      const y = f.y - 0.35 + bob;
      const look = f.vx < -0.3 ? -1 : 1;
      shadow(c, f.x, f.y + 0.2, 0.3, 0.6);
      if (f.kind === 'sprite') {
        // A thistle head with wings and a purple tuft.
        const beat = Math.sin(clock * 30) * 0.35;
        for (const s of [-1, 1]) ell(c, x + s * 0.27, y - 0.02, 0.17, 0.09, 'rgba(235,250,255,0.9)', 0.035, INK, s * (-0.5 + beat));
        star(c, x, y - 0.2, 0.24, 0.1, 9, clock, '#c77bff', 0.04);
        ell(c, x, y + 0.03, 0.19, 0.2, '#7fd04a', 0.05);
        for (const s of [-1, 1]) ell(c, x + s * 0.075 + look * 0.03, y, 0.035, 0.05, INK);
      } else {
        // A pup made of cloud.
        for (const [dx, dy, r] of [[-0.24 * look, 0.04, 0.2], [0, 0, 0.26], [-0.4 * look, -0.08, 0.11]]) ell(c, x + dx, y + dy, r, r * 0.9, '#ffffff', 0.05);
        ell(c, x + 0.24 * look, y - 0.1, 0.22, 0.2, '#ffffff', 0.05);
        for (const s of [-1, 1]) ell(c, x + 0.24 * look + s * 0.18, y - 0.19, 0.08, 0.14, '#a8d8ff', 0.045, INK, s * -0.6);
        for (const s of [-1, 1]) ell(c, x + 0.27 * look + s * 0.07, y - 0.12, 0.028, 0.04, INK);
        ell(c, x + 0.3 * look, y - 0.04, 0.045, 0.035, INK);
        for (const s of [-1, 1]) ell(c, x + s * 0.13 - 0.06 * look, y + 0.24, 0.07, 0.06, '#ffffff', 0.04);
      }
    }
  }

  function drawHalo(c, halo) {
    for (const b of halo) {
      if (b.kind === 'sun') {
        glow(c, b.x, b.y - BODY, b.r * 1.5, 0.6);
        put(c, art.sun, b.x, b.y - BODY, b.r * (1 + Math.sin(clock * 6) * 0.05));
      } else c.drawImage(moteImg, b.x - 0.36, b.y - BODY - 0.36, 0.72, 0.72);
    }
  }

  // Comet Flail: a chain of links from the hero to a heavy star.
  function drawComets(c, stars, h) {
    const hy = h.y - BODY - h.height * HERO_LIFT;
    for (const b of stars) {
      const y = b.y - BODY;
      const d = Math.hypot(b.x - h.x, y - hy);
      const n = Math.max(2, Math.round(d / 0.24));
      const angle = Math.atan2(y - hy, b.x - h.x);
      for (let i = 1; i < n; i++) {
        const k = i / n;
        ell(c, h.x + (b.x - h.x) * k, hy + (y - hy) * k, 0.14, i % 2 ? 0.08 : 0.04, '#e4e9f8', 0.04, INK, angle);
      }
      const v = Math.hypot(b.vx, b.vy);
      if (v > 4) {
        // The trail, longer the faster it flies.
        const len = Math.min(2.6, v * 0.1);
        const ux = b.vx / v;
        const uy = b.vy / v;
        c.globalAlpha = b.fast ? 0.75 : 0.4;
        poly(c, [b.x - ux * len, y - uy * len, b.x - uy * b.r * 0.8, y + ux * b.r * 0.8, b.x + uy * b.r * 0.8, y - ux * b.r * 0.8], b.burning ? '#ff8a2a' : '#ffffff');
        if (b.burning) poly(c, [b.x - ux * len * 0.7, y - uy * len * 0.7, b.x - uy * b.r * 0.45, y + ux * b.r * 0.45, b.x + uy * b.r * 0.45, y - ux * b.r * 0.45], '#ffe45c');
        c.globalAlpha = 1;
      }
      if (b.fast || b.burning) glow(c, b.x, y, b.r * 2, 0.55);
      shadow(c, b.x, b.y + 0.3, b.r, 0.6);
      c.save();
      c.translate(b.x, y);
      c.rotate(clock * (b.fast ? 14 : 4));
      put(c, b.burning ? art.comet : art.star, 0, 0, b.r * 1.08);
      c.restore();
    }
  }

  // The hero's own beams: thin and gold when the lens is cold, broad and white when it burns.
  function drawBeams(c, beams) {
    for (const b of beams) {
      const huge = b.kind === 'surge';
      const life = huge ? clamp(b.life, 0, 1) : 1;
      const w = huge ? b.width * (0.45 + 0.55 * life) : b.width * (1 + Math.sin(clock * 40) * 0.06);
      const y = BODY;
      const line = (width, color, alpha) => {
        c.globalAlpha = alpha;
        c.strokeStyle = color;
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(b.x, b.y - y);
        c.lineTo(b.x2, b.y2 - y);
        c.stroke();
      };
      // A surge is many beams on top of one another, so each is kept thin of body.
      line(w * (huge ? 1.15 : 1.9), '#ffb81f', (huge ? 0.3 : 0.28) * life);
      line(w * (huge ? 0.7 : 1), b.heat > 0.6 ? '#ffe98a' : '#ffd23f', (huge ? 0.65 : 0.9) * life);
      line(w * (huge ? 0.3 : 0.2 + b.heat * 0.45), '#ffffff', (huge ? 0.9 : 0.4 + b.heat * 0.6) * life);
      c.globalAlpha = 1;
      if (!huge) glow(c, b.x2, b.y2 - y, 0.35 + b.heat * 0.45, 0.8);
    }
  }

  // Stares that burn: the brightest, hardest thing on the island, so they are never missed.
  function drawRays(c, rays) {
    for (const r of rays) {
      const x2 = r.x + Math.cos(r.a) * r.len;
      const y2 = r.y + Math.sin(r.a) * r.len;
      const beat = 1 + Math.sin(clock * 30) * 0.08;
      for (const [width, color] of [[r.width * 2.6, 'rgba(255,30,70,0.3)'], [r.width * 1.25, '#ff1f48'], [r.width * 0.75, '#ff9d2e'], [r.width * 0.32, '#ffffff']]) {
        c.strokeStyle = color;
        c.lineWidth = width * beat;
        c.beginPath();
        c.moveTo(r.x, r.y - BODY);
        c.lineTo(x2, y2 - BODY);
        c.stroke();
      }
      star(c, r.x, r.y - BODY, r.width * 1.3 * beat, r.width * 0.5, 8, clock * 6, '#ffffff', 0.06, '#ff1f48');
      // Embers running outward along it.
      for (let i = 0; i < 6; i++) {
        const k = (clock * 1.6 + i / 6) % 1;
        const side = Math.sin(i * 9 + clock * 8) * r.width * 0.8;
        ell(c, r.x + Math.cos(r.a) * r.len * k - Math.sin(r.a) * side, r.y - BODY + Math.sin(r.a) * r.len * k + Math.cos(r.a) * side, 0.08, 0.08, '#ffe45c');
      }
    }
  }

  function drawShot(c, b) {
    const y = b.y - BODY;
    if (b.kind === 'lance') {
      const w = b.r;
      c.save();
      c.translate(b.x, y);
      c.rotate(Math.atan2(b.vy, b.vx));
      // A long streak behind a swept-back spearhead as wide as the bolt hits.
      poly(c, [-2.4, 0, 0.1, -w * 0.45, 0.1, w * 0.45], 'rgba(127,239,255,0.6)');
      poly(c, [1.15, 0, -0.15, -w, 0.1, -w * 0.28, -0.7, 0, 0.1, w * 0.28, -0.15, w], '#7fefff', 0.08);
      poly(c, [0.85, 0, 0.05, -w * 0.4, -0.35, 0, 0.05, w * 0.4], '#ffffff');
      c.restore();
      return;
    }
    const spin = b.kind === 'gullwing' ? clock * 18 + b.id : b.kind === 'spark' || b.kind === 'thistle' ? clock * 7 : DIRECTED.has(b.kind) ? Math.atan2(b.vy, b.vx) : 0;
    const grow = b.kind === 'gullwing' ? b.r / 0.45 : b.hostile ? b.r / 0.22 : b.kind === 'crescent' ? b.r / 0.4 : 1;
    const s = SHOT_SIZE * grow * (b.kind === 'spark' ? 0.8 : 1);
    if (b.hostile) shadow(c, b.x, b.y + 0.2, 0.2, 0.6);
    if (b.hunt) glow(c, b.x, y, 0.85, 0.85);
    c.save();
    c.translate(b.x, y);
    if (b.kind === 'gullwing') {
      c.globalAlpha = 0.35;
      c.rotate(spin - 0.9);
      c.drawImage(sprites.gullwing, -s / 2, -s / 2, s, s);
      c.rotate(0.9);
      c.globalAlpha = 1;
    } else c.rotate(spin);
    c.drawImage(sprites[b.kind], -s / 2, -s / 2, s, s);
    c.restore();
  }

  function drawShots(c, shots, hostile) {
    for (const b of shots) if (b.hostile === hostile && visible(b.x, b.y, 2)) drawShot(c, b);
  }

  // Where each lobbed thing will come down. Friendly blue, never mistaken for an enemy blast.
  function drawLandings(c, gourds) {
    for (const g of gourds) {
      if (!visible(g.tx, g.ty, g.radius + 1)) continue;
      // Blue, closing in as it falls: the hero's own, and never to be taken for a warning.
      c.fillStyle = 'rgba(30,110,255,0.2)';
      circle(c, g.tx, g.ty, g.radius);
      c.fill();
      c.strokeStyle = 'rgba(16,50,130,0.75)';
      c.lineWidth = 0.13;
      c.stroke();
      c.setLineDash([0.25, 0.2]);
      c.lineDashOffset = -clock;
      c.strokeStyle = '#bff0ff';
      c.lineWidth = 0.075;
      c.stroke();
      c.setLineDash([]);
      circle(c, g.tx, g.ty, g.radius * (1 - g.progress));
      c.stroke();
      if (!g.pull) continue;
      // Everything is being drawn in.
      c.lineWidth = 0.09;
      c.strokeStyle = '#d7b8ff';
      for (let i = 0; i < 5; i++) {
        const a = -clock * 4 + (i * TAU) / 5;
        c.beginPath();
        for (let k = 0; k <= 8; k++) {
          const r = g.radius * (1 - k / 9);
          c.lineTo(g.tx + Math.cos(a + k * 0.22) * r, g.ty + Math.sin(a + k * 0.22) * r);
        }
        c.stroke();
      }
    }
  }

  function drawGourds(c, gourds) {
    for (const g of gourds) {
      const p = g.progress;
      if (g.kind === 'meteor') {
        // A burning rock coming in from high up, trailing fire back the way it came.
        const size = clamp(g.radius * 0.2, 0.36, 1.1);
        const high = (1 - p) * 2;
        const x = g.x;
        const y = g.y - high - BODY;
        const dx = g.sx - g.tx;
        const dy = g.sy - g.ty - 2;
        const d = Math.hypot(dx, dy) || 1;
        const ux = dx / d;
        const uy = dy / d;
        shadow(c, g.tx, g.ty, size * (0.4 + p * 1.2), 0.5 + p * 0.4);
        for (const [len, wide, color] of [[5.5, 1.15, 'rgba(255,90,30,0.55)'], [3.8, 0.85, '#ff8a2a'], [2.2, 0.55, '#ffe45c']]) {
          poly(c, [x + ux * size * len, y + uy * size * len, x - uy * size * wide, y + ux * size * wide, x + uy * size * wide, y - ux * size * wide], color);
        }
        c.save();
        c.translate(x, y);
        c.rotate(p * 7);
        poly(c, [-size, -size * 0.25, -size * 0.45, -size, size * 0.55, -size * 0.85, size, 0, size * 0.55, size * 0.8, -size * 0.5, size * 0.75], '#8a3a2a', 0.07);
        ell(c, -size * 0.2, -size * 0.2, size * 0.3, size * 0.24, '#ffb02e');
        ell(c, size * 0.35, size * 0.25, size * 0.2, size * 0.16, '#ffd23f');
        c.restore();
        continue;
      }
      const huge = g.radius > 4;
      const lift = 4 * p * (1 - p) * (g.small ? 1 : 2.1) + (huge ? (1 - p) * 2 : 0);
      const r = g.small ? 0.19 : huge ? 1.25 : 0.3 + Math.max(0, g.radius - 1.6) * 0.12;
      shadow(c, g.x, g.y, r * 1.6, 0.8);
      c.save();
      c.translate(g.x, g.y - lift - BODY);
      c.rotate(huge ? Math.sin(clock * 6) * 0.12 : p * 9);
      if (huge) glow(c, 0, 0, r * 1.9, 0.8);
      ell(c, 0, r * 0.3, r, r * 0.9, '#ff8a2a', 0.06);
      ell(c, 0, -r * 0.5, r * 0.62, r * 0.55, '#ff8a2a', 0.06);
      ell(c, 0, -r * 0.12, r * 0.5, r * 0.22, '#ff8a2a');
      ell(c, -r * 0.35, r * 0.1, r * 0.2, r * 0.32, '#ffc46b');
      star(c, r * 0.3, -r * 1.2, r * 0.5, r * 0.18, 5, clock * 20, '#ffe93d');
      c.restore();
    }
  }

  function drawBlades(c, state) {
    const { blades, hero: h } = state;
    const hy = h.y - BODY;
    for (const b of blades) {
      const orbit = Math.hypot(b.x - h.x, b.y - h.y);
      const a = Math.atan2(b.y - h.y, b.x - h.x);
      const size = b.r / 0.45;
      // A sweeping trail behind each blade.
      c.strokeStyle = 'rgba(255,255,255,0.55)';
      c.lineWidth = 0.2 * size;
      c.beginPath();
      c.arc(h.x, hy, orbit, a - 0.7, a - 0.15);
      c.stroke();
      c.save();
      c.translate(b.x, b.y - BODY);
      c.rotate(clock * 15);
      c.scale(size, size);
      for (let i = 0; i < 3; i++) {
        c.rotate(TAU / 3);
        poly(c, BLADE, '#eef4ff', 0.065);
      }
      ell(c, 0, 0, 0.13, 0.13, '#ff3d8b', 0.05);
      c.restore();
    }
  }

  // ---------------------------------------------------------------- weather and the dark

  // Night beyond the hero's own light, then whatever must still be seen through it drawn again on top.
  function drawDark(c, state) {
    const h = state.hero;
    const x = h.x;
    const y = h.y - BODY;
    const r = state.light * 1.22;
    const px = Math.round(x * S + offX);
    const py = Math.round(y * S + offY);
    const pr = Math.round(r * S);
    const W = canvas.width;
    const H = canvas.height;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(art.dark, px - pr, py - pr, pr * 2, pr * 2);
    c.fillStyle = 'rgba(12,6,34,0.9)';
    if (py - pr > 0) c.fillRect(0, 0, W, py - pr);
    if (py + pr < H) c.fillRect(0, py + pr, W, H - py - pr);
    if (px - pr > 0) c.fillRect(0, py - pr, px - pr, pr * 2);
    if (px + pr < W) c.fillRect(px + pr, py - pr, W - px - pr, pr * 2);
    c.restore();

    const x0 = left - 1;
    const x1 = left + viewW + 1;
    const y0 = top - 1;
    const y1 = top + viewH + 1;
    c.save();
    c.beginPath();
    c.rect(x0, y0, x1 - x0, y1 - y0);
    c.arc(x, y, state.light * 0.9, 0, TAU, true);
    c.clip();
    for (const p of state.pickups) {
      if (!visible(p.x, p.y, 1)) continue;
      c.globalAlpha = 0.45 + Math.sin(clock * 4 + p.id) * 0.3;
      star(c, p.x, p.y - 0.1, 0.2, 0.05, 4, 0, p.kind === 'heart' ? '#ff8fa8' : '#fff0a8');
      c.globalAlpha = 1;
    }
    drawGates(c, state.gates);
    drawSigns(c, state.gates);
    drawSpawns(c, state.spawns);
    drawTelegraphs(c, state.telegraphs);
    for (const e of state.enemies) {
      if (!e.boss || e.hidden || !visible(e.x, e.y, 4)) continue;
      const by = e.y - liftOf(e);
      c.strokeStyle = '#ff5f8a';
      c.lineWidth = 0.09;
      c.beginPath();
      c.ellipse(e.x, by, e.r * 1.2, e.r * 1.2, 0, 0, TAU);
      c.stroke();
      for (const s of [-1, 1]) ell(c, e.x + s * e.r * 0.35 + e.facing.x * e.r * 0.2, by - e.r * 0.25, 0.14, 0.1, '#ffe45c', 0.05, '#ff1f48');
    }
    c.restore();
  }

  // Wind, rain and the eclipse, in screen space so they are cheap and the same at any zoom.
  function drawWeather(c, state, dt) {
    const w = state.weather;
    if (turn > 0) {
      turn -= dt;
      const a = Math.min(1, turn * 1.5);
      streaks(c, 1, -0.25, 36, 1500, 90, a * 0.85);
      leaves(c, 1, -0.25, 24, 900, a);
    }
    if (!w) return;
    if (w.kind === 'gust' && w.phase !== 'calm') {
      const on = w.phase === 'on';
      streaks(c, w.dx, w.dy, on ? 34 : 9, on ? 1100 : 420, on ? 70 : 30, on ? 0.6 : 0.4);
      leaves(c, w.dx, w.dy, on ? 22 : 9, on ? 700 : 260, 0.95);
      if (!on) windArrows(c, w);
    } else if (w.kind === 'storm') {
      c.fillStyle = 'rgba(12,26,56,0.2)';
      c.fillRect(0, 0, width, height);
      streaks(c, 0.22, 0.975, 44, 900, 26, 0.42, '#d5ecff');
    } else if (w.kind === 'eclipse' && w.phase !== 'calm') {
      const on = w.phase === 'on';
      c.fillStyle = `rgba(52,8,70,${on ? 0.2 : 0.08})`;
      c.fillRect(0, 0, width, height);
      // The black sun itself, high on the screen.
      const x = width / 2;
      const y = 150 + insetTop;
      glow(c, x, y, 62, on ? 0.7 : 0.4);
      c.fillStyle = '#10062a';
      circle(c, x, y, on ? 24 : 18 + Math.sin(clock * 9) * 2);
      c.fill();
      c.strokeStyle = '#ffb46a';
      c.lineWidth = 3;
      c.stroke();
    }
  }

  function streaks(c, dx, dy, n, speed, len, alpha, color = '#ffffff') {
    const spanX = width + len * 2;
    const spanY = height + len * 2;
    c.strokeStyle = color;
    c.lineWidth = 1.6;
    c.globalAlpha = alpha;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const v = speed * (0.75 + noise(i, 3) * 0.5);
      const x = ((((noise(i, 1) * spanX + clock * dx * v) % spanX) + spanX) % spanX) - len;
      const y = ((((noise(i, 2) * spanY + clock * dy * v) % spanY) + spanY) % spanY) - len;
      c.moveTo(x, y);
      c.lineTo(x - dx * len, y - dy * len);
    }
    c.stroke();
    c.globalAlpha = 1;
  }

  function leaves(c, dx, dy, n, speed, alpha) {
    const spanX = width + 40;
    const spanY = height + 40;
    c.globalAlpha = alpha;
    for (let i = 0; i < n; i++) {
      const v = speed * (0.7 + noise(i, 7) * 0.6);
      const flutter = Math.sin(clock * 9 + i) * 14;
      const x = ((((noise(i, 5) * spanX + clock * dx * v - dy * flutter) % spanX) + spanX) % spanX) - 20;
      const y = ((((noise(i, 6) * spanY + clock * dy * v + dx * flutter) % spanY) + spanY) % spanY) - 20;
      c.fillStyle = i % 3 ? '#b4e05a' : '#ffb347';
      c.beginPath();
      c.ellipse(x, y, 6, 2.8, clock * 7 + i, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  // Three great chevrons upwind of the hero, pointing where the gust will push.
  function windArrows(c, w) {
    const h = toX(map ? cam.x : 0);
    const v = toY(cam.y);
    c.save();
    c.translate(h, v - height * 0.2);
    c.rotate(Math.atan2(w.dy, w.dx));
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      c.globalAlpha = 0.35 + 0.6 * Math.max(0, Math.sin(clock * 9 - i * 1.4));
      const x = (i - 1) * 26;
      c.beginPath();
      c.moveTo(x - 9, -17);
      c.lineTo(x + 9, 0);
      c.lineTo(x - 9, 17);
      c.strokeStyle = INK;
      c.lineWidth = 9;
      c.stroke();
      c.strokeStyle = '#ffffff';
      c.lineWidth = 5;
      c.stroke();
    }
    c.restore();
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- overlays, in CSS px

  // reach: how far past the edge a thing still shows, so big bosses get no arrow while in sight.
  // `taken` collects where arrows went, so that later ones step aside.
  function arrow(c, x, y, color, pic, reach = 0.2, taken = []) {
    const sx = toX(x);
    const sy = toY(y);
    const out = reach * unit;
    if (sx > -out && sx < width + out && sy > -out && sy < height + out) return;
    const margin = 33;
    let px = clamp(sx, margin, width - margin);
    // Extra room top and bottom keeps arrows clear of the HUD and buttons.
    const py = clamp(sy, 124 + insetTop, height - 88 - insetBottom);
    for (const t of taken) if (Math.hypot(px - t.x, py - t.y) < 48) px = t.x > width / 2 ? t.x - 48 : t.x + 48;
    const a = Math.atan2(sy - py, sx - px);
    c.save();
    c.translate(px, py);
    const beat = Math.sin(clock * 6) * 2;
    c.save();
    c.rotate(a);
    c.translate(beat, 0);
    c.beginPath();
    c.moveTo(30, 0);
    c.lineTo(17, -12);
    c.lineTo(17, 12);
    c.closePath();
    c.fillStyle = color;
    c.lineWidth = 3;
    c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.stroke();
    c.fill();
    c.restore();
    if (pic) c.drawImage(pic, -15, -15, 30, 30);
    c.restore();
    taken.push({ x: px, y: py });
  }

  function drawArrows(c, state) {
    const taken = [];
    if (state.status === 'cleared' || map.type === 'crumble') {
      for (const g of state.gates) {
        arrow(c, g.x, g.y, gateColor(g), g.boss ? icon('isle', 'boss') : (prizeIcon(g) ?? icon('isle', g.isle)), 0.2, taken);
      }
      if (state.status === 'cleared') return;
    }
    const h = state.hero;
    let nearest = null;
    let best = Infinity;
    let busy = false;
    for (const e of state.enemies) {
      if (e.boss) {
        arrow(c, e.x, e.y - 0.6, '#ff3d6e', icon('creature', e.kind), e.r, taken);
        busy = true;
      } else if (state.progress.left <= 3 && !e.hidden) arrow(c, e.x, e.y, '#ff5a3d');
      busy ||= !e.asleep && visible(e.x, e.y, 0.2);
      const d = Math.hypot(e.x - h.x, e.y - h.y);
      if (d < best) {
        best = d;
        nearest = e;
      }
    }
    // With no fight in sight, point the way to the next one, faintly.
    if (!busy && nearest && state.status === 'play' && state.progress.left > 3 && map.type !== 'crumble') {
      c.globalAlpha = 0.65;
      arrow(c, nearest.x, nearest.y, '#ffffff');
      c.globalAlpha = 1;
    }
  }

  function drawStick(c) {
    const { ox, oy, x, y } = stick;
    const d = Math.hypot(x - ox, y - oy);
    const k = d > 44 ? 44 / d : 1;
    c.lineWidth = 2.5;
    c.fillStyle = 'rgba(46,27,71,0.18)';
    circle(c, ox, oy, 52);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.8)';
    circle(c, ox + (x - ox) * k, oy + (y - oy) * k, 23);
    c.fill();
    c.strokeStyle = 'rgba(46,27,71,0.6)';
    c.stroke();
  }

  function drawVignette(c) {
    if (!vignette) {
      vignette = sheet(width / 2, height / 2);
      const v = vignette.getContext('2d');
      const g = v.createRadialGradient(vignette.width / 2, vignette.height / 2, vignette.width * 0.48, vignette.width / 2, vignette.height / 2, Math.hypot(vignette.width, vignette.height) / 2);
      g.addColorStop(0, 'rgba(255,30,60,0)');
      g.addColorStop(1, 'rgba(255,30,60,0.65)');
      v.fillStyle = g;
      v.fillRect(0, 0, vignette.width, vignette.height);
    }
    c.globalAlpha = hurt;
    c.drawImage(vignette, 0, 0, width, height);
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- frame

  const byDepth = (a, b) => a.y - b.y;

  function draw(state, dt) {
    if (!width) resize();
    dt = Math.min(dt, 0.05);
    clock += dt;
    adopt(state);
    fx.update(dt);
    hurt = Math.max(0, hurt - dt * 2.6);
    glare = Math.max(0, glare - dt * 1.8);
    if (map && !island) bake();

    if (map) {
      patch();
      follow(state, dt);
    } else {
      // Before the first island there is only the sky, drifting.
      cam.x = clock * 0.6;
      cam.y = 0;
    }
    const jolt = fx.shakeAmount();
    left = cam.x - viewW / 2 + (jolt ? ((Math.random() - 0.5) * jolt * 2) / unit : 0);
    top = cam.y - viewH / 2 + (jolt ? ((Math.random() - 0.5) * jolt * 2) / unit : 0);
    offX = Math.round(-left * S);
    offY = Math.round(-top * S);

    drawSky(ctx, dt);
    if (!map) return;

    const c = ctx;
    const h = state.hero;
    const dead = state.status === 'dead';
    c.setTransform(S, 0, 0, S, offX, offY);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // Lumps of ground fall behind what is left of the island.
    drawFallers(c, dt, true);
    drawIsland(c);
    drawCracks(c, state.crumbling);
    drawVents(c, state.vents);
    drawFields(c, state.fields);
    drawTrails(c, state.trails);
    drawGates(c, state.gates);
    drawStalls(c, state);
    drawLandings(c, state.gourds);
    drawMines(c, state.mines);
    // The hero's beams pass under those they burn, so no face is lost behind one.
    drawBeams(c, state.beams);
    drawTelegraphs(c, state.telegraphs);
    drawSpawns(c, state.spawns);
    drawPickups(c, state.pickups);
    drawDecoys(c, state.decoys, h);
    drawFallers(c, dt, false);

    order.length = 0;
    for (const e of state.enemies) if (!e.flying) order.push(e);
    order.sort(byDepth);
    for (const e of order) drawEnemy(c, e, dt);
    for (const e of state.enemies) if (e.flying) drawEnemy(c, e, dt);
    drawSigns(c, state.gates);

    // The hero's own side first and the hero over it, so that nothing of theirs can hide them.
    drawComets(c, state.stars, h);
    drawBlades(c, state);
    drawShots(c, state.shots, false);
    drawGourds(c, state.gourds);
    drawHalo(c, state.halo);
    drawFriends(c, state.friends);
    fx.draw(c);
    drawRims(c, state.telegraphs);
    if (!dead) drawCourier(c, state, dt);
    if (state.light > 0) drawDark(c, state);
    // What can hurt goes over everything, dark included.
    drawRays(c, state.rays);
    drawShots(c, state.shots, true);
    if (!dead) drawGauges(c, h);

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawWeather(c, state, dt);
    fx.drawText(c, toX, toY, toX(h.x), toY(h.y - BODY - h.height * HERO_LIFT));
    drawArrows(c, state);
    if (glare > 0) {
      c.fillStyle = `rgba(255,255,255,${glare})`;
      c.fillRect(0, 0, width, height);
    }
    if (hurt > 0) drawVignette(c);
    if (stick) drawStick(c);
  }

  resize();

  return {
    resize,
    reset,
    handle,
    draw,
    setStick(next) {
      stick = next;
    },
  };
}
