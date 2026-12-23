// Windfall's canvas renderer: sky and cloud layers, floating islands, everything on them, and the camera.
//
// The engine state is drawn as it stands; events only feed effects. The world is drawn in tile units
// under one transform. The static island is painted once per map onto an offscreen canvas so that a
// frame stays cheap on a phone.
import { drawCreature, drawHero, drawIcon, drawTail, ell, moteShape, poly, setTint, star, CREATURE_COLOR, INK } from './art.js';
import { createFx } from './fx.js';
import { RARITIES, REWARDS } from './content.js';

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
const REWARD_COLOR = { charm: '#c58bff', pick: '#ff8fd2', hone: '#7cc8ff', feast: '#8fe06a', peddler: '#35d6c0', elite: '#ffb45c', boss: '#ff5f8a' };
const TWIST_COLOR = { swift: '#38e8ff', splitting: '#7dff5a', shielded: '#4f9dff', bursting: '#ff8a1f' };
const EXPLODE_COLOR = { gourd: '#ff9d2e', blast: '#ff5a36', strike: '#ffe93d', divebomb: '#bff3ff', static: '#7fe9ff' };
const SHOT_SIZE = 1.6; // tiles covered by a shot sprite
const BLADE = [0.05, -0.15, 0.52, -0.12, 0.3, 0.16, 0, 0.18];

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

function paintIsland(map, skyIndex, T) {
  const pal = SKY[skyIndex];
  const canvas = sheet((map.w + PAD.side * 2) * T, (map.h + PAD.top + PAD.bottom) * T);
  const c = canvas.getContext('2d');
  c.setTransform(T, 0, 0, T, PAD.side * T, PAD.top * T);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const at = (x, y) => (x < 0 || y < 0 || x >= map.w || y >= map.h ? 'void' : map.tiles[y * map.w + x]);

  const coast = new Path2D();
  for (const loop of traceCoast(map)) {
    soften(loop).forEach((p, i) => (i ? coast.lineTo(p.x, p.y) : coast.moveTo(p.x, p.y)));
    coast.closePath();
  }

  // Hanging rock below every southern shore.
  const shore = [];
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (at(x, y) !== 'void' && at(x, y + 1) === 'void') shore.push([x, y]);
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
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (at(x, y) === 'void') continue;
      const n = noise(x, y, 11);
      if (n < 0.22) ell(c, x + noise(x, y, 12), y + noise(x, y, 13), 0.8 + n * 2, 0.4 + n, n < 0.11 ? pal.grassLight + '70' : pal.grassDark + '38');
    }
  }
  c.lineWidth = 0.62;
  c.strokeStyle = pal.grassLight;
  c.stroke(coast);
  c.lineWidth = 0.2;
  c.strokeStyle = pal.lip;
  c.stroke(coast);
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (at(x, y) !== 'ground') continue;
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
    }
  }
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
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const tile = at(x, y);
      if (tile === 'thorn') paintThorn(c, x, y);
      else if (tile === 'rock') paintRock(c, x, y, pal);
      else if (tile === 'vent') paintVent(c, x, y, pal);
    }
  }
  return canvas;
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

// Friendly shots are cool white and blue; hostile ones are rimmed in hot red so they never blur together.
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

const DIRECTED = new Set(['pebble', 'seed', 'feather']);

// ---------------------------------------------------------------- the view

export function createView(canvas) {
  const ctx = canvas.getContext('2d');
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
  let clouds = null;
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
  let flashLight = 0;
  let nextStorm = 3;
  let storm = null;
  const meta = new Map(); // enemy id -> {born, x, y}
  const tail = new Float32Array(TAIL_POINTS * 2);
  const tailDraw = new Float32Array(TAIL_POINTS * 2);
  let tailReady = false;
  const ghosts = Array.from({ length: 6 }, () => ({ x: 0, y: 0, age: 1 }));
  let ghostNext = 0;
  let ghostWait = 0;
  const order = [];
  const heroArgs = { t: 0, fx: 0, fy: 1, moving: false, flying: false, spread: 0, wings: 0 };

  // ---------------------------------------------------------------- setup

  let insetTop = 0;
  let insetBottom = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width || canvas.clientWidth || 390;
    height = rect.height || canvas.clientHeight || 700;
    dpr = Math.min(2, window.devicePixelRatio || 1);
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
    vignette = null;
    const px = Math.round(S);
    sprites = {};
    for (const kind of ['pebble', 'gullwing', 'seed', 'wisp', 'feather', 'spark', 'eclipse']) sprites[kind] = shotSprite(kind, px);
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
    island = paintIsland(map, skyIndex, islandT);
  }

  function reset(state) {
    map = null;
    island = null;
    hurt = 0;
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
      clouds = [0, 1, 2, 3].map((i) => cloudSprite(SKY[sky].cloud, i + sky * 7));
    }
    if (state.map === map) return;
    map = state.map;
    island = null;
    fx.clear();
    meta.clear();
    cam.snap = true;
    cam.lookX = cam.lookY = 0;
    tailReady = false;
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

  function handle(events, state) {
    adopt(state);
    const h = state.hero;
    for (const e of events) {
      switch (e.type) {
        case 'spawn':
          meta.set(e.id, { born: clock, x: e.x, y: e.y });
          fx.puffs(e.x, e.y, '#e9dcff', 6, 2.5);
          break;
        case 'shoot':
          if (e.weapon === 'blades') fx.slash(e.x, e.y, Math.random() * TAU);
          else if (e.weapon !== 'storm') fx.puffs(e.x + e.dx * 0.55, e.y + e.dy * 0.55 - BODY, e.weapon === 'lance' ? '#bff3ff' : '#ffffff', 2, 1, 0.11);
          break;
        case 'lightning':
          fx.bolt(e.points.map((p) => ({ x: p.x, y: p.y - BODY * 2 })));
          for (let i = 1; i < e.points.length; i++) fx.flash(e.points[i].x, e.points[i].y - BODY, '#fff8b0', 0.45);
          break;
        case 'hit': {
          const small = e.source === 'burn' || e.source === 'trail';
          if (!small) fx.sparks(e.x, e.y - BODY, e.crit ? '#ffe93d' : '#ffffff', e.crit ? 9 : 4, e.crit ? 9 : 6);
          fx.text(e.x, e.y - 0.5, e.crit ? `${e.amount}!` : `${e.amount}`, e.source === 'burn' ? '#ff9d3d' : e.crit ? '#ffe93d' : '#ffffff', e.crit ? 23 : small ? 12 : 15);
          break;
        }
        case 'enemyDie': {
          const color = CREATURE_COLOR[e.kind] ?? '#ffffff';
          meta.delete(e.id);
          if (e.boss) {
            fx.shake(9);
            fx.bits(e.x, e.y - 0.6, color, 40, 10, 0.22);
            fx.bits(e.x, e.y - 0.6, '#fff0a8', 24, 7, 0.16);
            fx.mote(e.x, e.y - 0.6, '#ffffff', 20);
            for (let i = 0; i < 3; i++) fx.ring(e.x, e.y - 0.6, i ? color : '#ffffff', 3 + i * 1.6, 0.5 + i * 0.2, 0.4);
            fx.flash(e.x, e.y - 0.6, '#ffffff', 3, 0.35);
          } else {
            if (e.elite) fx.shake(5);
            fx.bits(e.x, e.y - BODY, color, e.elite ? 18 : 8, e.elite ? 7 : 5);
            fx.puffs(e.x, e.y - BODY, '#ffffff', 4, 2, 0.22);
            fx.ring(e.x, e.y - BODY, '#ffffff', e.elite ? 1.8 : 0.9, 0.25, 0.14);
          }
          break;
        }
        case 'explode': {
          const color = EXPLODE_COLOR[e.kind] ?? '#ffffff';
          fx.ring(e.x, e.y, '#ffffff', e.r, 0.3, 0.3);
          fx.ring(e.x, e.y, color, e.r * 1.12, 0.42, 0.22);
          fx.flash(e.x, e.y, color, e.r * 0.8);
          fx.bits(e.x, e.y, color, Math.round(5 + e.r * 4), 4 + e.r * 2);
          if (e.kind === 'strike') fx.bolt([{ x: e.x + 1.2, y: e.y - 11 }, { x: e.x, y: e.y }], '#ffe93d', 0.24, 0.25);
          if (e.kind === 'gourd') fx.puffs(e.x, e.y, '#fff3d6', 5, 3, 0.3);
          fx.shake(e.kind === 'gourd' ? (e.r > 1.2 ? 2 : 1) : 3);
          break;
        }
        case 'fizzle':
          fx.puffs(e.x, e.y - BODY, '#ffffff', 3, 1.5, 0.12);
          break;
        case 'heroHurt':
          hurt = 1;
          fx.shake(7);
          fx.bits(h.x, h.y - BODY - h.height * HERO_LIFT, '#ff4266', 12, 6);
          fx.text(h.x, h.y - 0.8, `-${e.amount}`, '#ff4266', 24);
          break;
        case 'heroBlock':
          fx.shake(4);
          fx.sparks(e.x, e.y - BODY, '#bff3ff', 20, 9);
          fx.ring(e.x, e.y - BODY, '#7fe9ff', 1.8, 0.4, 0.3);
          break;
        case 'heal':
          fx.mote(h.x, h.y - 0.4, '#9dff8a', 8);
          fx.text(h.x, h.y - 0.9, `+${e.amount}`, '#9dff8a', 20);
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
          fx.flash(h.x, h.y - BODY, '#ffd23f', 3.2, 0.5);
          for (let i = 0; i < 3; i++) fx.ring(h.x, h.y - BODY, ['#ffffff', '#ffd23f', '#ff6a1f'][i], 2 + i * 1.4, 0.55 + i * 0.2, 0.4);
          fx.bits(h.x, h.y - BODY, '#ff8a2a', 30, 9, 0.18);
          fx.bits(h.x, h.y - BODY, '#ffe93d', 20, 7, 0.14);
          fx.mote(h.x, h.y - 0.4, '#fff0a8', 24);
          break;
        case 'pick':
          fx.ring(h.x, h.y - BODY, '#fff0a8', 1.8, 0.5, 0.25);
          fx.mote(h.x, h.y - BODY, '#ffffff', 14);
          break;
        case 'bossPhase': {
          const boss = state.enemies.find((m) => m.id === e.id);
          if (!boss) break;
          fx.shake(8);
          fx.ring(boss.x, boss.y - 0.6, '#ff3d6e', 5, 0.7, 0.45);
          fx.flash(boss.x, boss.y - 0.6, '#ff8fa8', 2.6, 0.4);
          fx.bits(boss.x, boss.y - 0.6, CREATURE_COLOR[e.kind], 26, 9, 0.18);
          break;
        }
        case 'cleared':
          for (let i = 0; i < 24; i++) {
            fx.mote(h.x + (Math.random() - 0.5) * 8, h.y + (Math.random() - 0.5) * 10, ['#fff0a8', '#ffffff', '#ff9bd0'][i % 3], 1);
          }
          break;
        case 'gateOpen':
          fx.ring(e.x, e.y, REWARD_COLOR[e.reward], 1.8, 0.6, 0.25);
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
      if (nextStorm <= 0) {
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
    for (let layer = 0; layer < 2; layer++) {
      const par = layer ? 0.45 : 0.18;
      const w = S * (layer ? 6.5 : 3.6);
      const h = w / 2;
      const count = layer ? 7 : 10;
      const spanX = canvas.width + w;
      const spanY = canvas.height + h * 2;
      c.globalAlpha = layer ? 0.85 : 0.5;
      for (let i = 0; i < count; i++) {
        const bx = noise(i, layer, 51) * spanX + clock * S * (layer ? 0.22 : 0.09) - cam.x * S * par;
        const by = ((i + noise(i, layer, 52) * 0.7) / count) * spanY - cam.y * S * par;
        const x = ((bx % spanX) + spanX) % spanX - w;
        const y = ((by % spanY) + spanY) % spanY - h;
        c.drawImage(clouds[(i + layer) % clouds.length], x, y, w, h);
      }
    }
    c.globalAlpha = 1;
  }

  function drawIsland(c) {
    const T = islandT;
    // Copy only the part of the cached island that is on screen.
    const x0 = Math.max(0, Math.floor((left + PAD.side) * T));
    const y0 = Math.max(0, Math.floor((top + PAD.top) * T));
    const x1 = Math.min(island.width, Math.ceil((left + viewW + PAD.side) * T) + 1);
    const y1 = Math.min(island.height, Math.ceil((top + viewH + PAD.top) * T) + 1);
    if (x1 <= x0 || y1 <= y0) return;
    c.drawImage(island, x0, y0, x1 - x0, y1 - y0, x0 / T - PAD.side, y0 / T - PAD.top, (x1 - x0) / T, (y1 - y0) / T);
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

  function drawGates(c, gates) {
    for (const g of gates) {
      if (!visible(g.x, g.y, 3)) continue;
      const color = REWARD_COLOR[g.reward];
      const o = 1 - (1 - g.open) ** 3;
      glow(c, g.x, g.y - 0.2, 1.7 * o, 0.8 + Math.sin(clock * 4) * 0.15);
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
        ell(c, g.x + Math.sin(i * 2.4 + clock) * 0.45, g.y - k * 1.3, 0.05, 0.05, '#ffffff');
      }
      c.globalAlpha = 1;
      const bob = Math.sin(clock * 3 + g.x) * 0.08;
      const size = 1.05 * o;
      c.drawImage(icon('reward', g.reward), g.x - size / 2, g.y - 1.75 + bob, size, size);
      label(c, g.x, g.y + 0.86, REWARDS[g.reward].name, '#ffffff', 0.4 * o + 0.01);
    }
  }

  function drawStalls(c, state) {
    for (const s of state.stalls) {
      if (!visible(s.x, s.y, 3)) continue;
      shadow(c, s.x, s.y + 0.35, 0.85);
      for (const side of [-1, 1]) poly(c, [s.x + side * 0.6 - 0.05, s.y + 0.3, s.x + side * 0.6 - 0.05, s.y - 0.75, s.x + side * 0.6 + 0.05, s.y - 0.75, s.x + side * 0.6 + 0.05, s.y + 0.3], '#8a4a2b', 0.04);
      poly(c, [s.x - 0.72, s.y - 0.05, s.x + 0.72, s.y - 0.05, s.x + 0.66, s.y + 0.38, s.x - 0.66, s.y + 0.38], '#c9803f', 0.06);
      for (let i = 0; i < 5; i++) {
        const x = s.x - 0.8 + i * 0.32;
        const color = s.sold ? (i % 2 ? '#c9c2d4' : '#9a92aa') : i % 2 ? '#ffffff' : '#ff4f81';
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

  // Everything an enemy is about to do, in one hot red-orange language: the fill grows as the blow nears.
  function drawTelegraphs(c, list) {
    for (const t of list) {
      const p = t.progress;
      const late = p > 0.75 && Math.sin(clock * 40) > 0;
      const edge = late ? '#fff36b' : '#e01028';
      c.lineCap = 'round';
      if (t.shape === 'circle') {
        if (!visible(t.x, t.y, t.r + 1)) continue;
        c.fillStyle = 'rgba(255,35,75,0.36)';
        circle(c, t.x, t.y, t.r);
        c.fill();
        c.fillStyle = 'rgba(255,80,0,0.5)';
        circle(c, t.x, t.y, t.r * p);
        c.fill();
        c.strokeStyle = '#ffffff';
        c.lineWidth = 0.15;
        circle(c, t.x, t.y, t.r);
        c.stroke();
        c.strokeStyle = edge;
        c.lineWidth = 0.08;
        c.stroke();
        if (t.attack === 'strike' || t.attack === 'collapse') {
          const s = Math.min(0.6, t.r * 0.4);
          c.globalAlpha = 0.5 + p * 0.5;
          if (t.attack === 'strike') poly(c, [t.x + s * 0.3, t.y - s, t.x - s * 0.5, t.y + s * 0.15, t.x - s * 0.05, t.y + s * 0.15, t.x - s * 0.3, t.y + s, t.x + s * 0.55, t.y - s * 0.2, t.x + s * 0.1, t.y - s * 0.2, t.x + s * 0.45, t.y - s], '#ffe93d', 0.05);
          else star(c, t.x, t.y, s, s * 0.35, 4, clock * 3, '#ffd0dc', 0.05);
          c.globalAlpha = 1;
        } else if (t.attack === 'blast') {
          // The bomb falling into the circle.
          const y = t.y - (1 - p) * 4;
          ell(c, t.x, y, 0.22, 0.22, '#3d2b52', 0.06);
          star(c, t.x + 0.15, y - 0.25, 0.14, 0.06, 5, clock * 14, '#ffd23f');
        }
      } else if (t.shape === 'line') {
        const dx = t.x2 - t.x;
        const dy = t.y2 - t.y;
        const len = Math.hypot(dx, dy) || 1;
        c.save();
        c.translate(t.x, t.y);
        c.rotate(Math.atan2(dy, dx));
        const w = t.width;
        const thin = w < 0.7;
        c.fillStyle = 'rgba(255,35,75,0.36)';
        c.fillRect(0, -w / 2, len, w);
        c.fillStyle = thin ? 'rgba(255,60,30,0.55)' : 'rgba(255,80,0,0.48)';
        c.fillRect(0, -w / 2, len * p, w);
        c.lineWidth = thin ? 0.05 : 0.13;
        c.strokeStyle = '#ffffff';
        c.strokeRect(0, -w / 2, len, w);
        c.lineWidth = thin ? 0.035 : 0.07;
        c.strokeStyle = edge;
        c.strokeRect(0, -w / 2, len, w);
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
        } else if (!thin) {
          // Chevrons show which way the rush goes.
          c.strokeStyle = 'rgba(255,255,255,0.85)';
          c.lineWidth = 0.11;
          const step = Math.max(1.1, w * 0.8);
          const arm = Math.min(0.45, w * 0.28);
          for (let x = (clock * 4) % step; x < len - arm; x += step) {
            c.beginPath();
            c.moveTo(x, -arm);
            c.lineTo(x + arm, 0);
            c.lineTo(x, arm);
            c.stroke();
          }
        }
        c.restore();
      } else {
        if (!visible(t.x, t.y, t.r + 1)) continue;
        const inner = t.inner + (t.r - t.inner) * p;
        c.fillStyle = 'rgba(255,35,75,0.34)';
        circle(c, t.x, t.y, t.r);
        c.arc(t.x, t.y, t.inner, 0, TAU, true);
        c.fill();
        c.fillStyle = 'rgba(255,80,0,0.5)';
        circle(c, t.x, t.y, inner);
        c.arc(t.x, t.y, t.inner, 0, TAU, true);
        c.fill();
        c.setLineDash([0.3, 0.22]);
        c.strokeStyle = edge;
        c.lineWidth = 0.09;
        circle(c, t.x, t.y, t.r);
        c.stroke();
        c.setLineDash([]);
        // Arrowheads: shots are about to fly outward.
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          const r = t.r + 0.1 + p * 0.25;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          poly(c, [t.x + cos * (r + 0.3), t.y + sin * (r + 0.3), t.x + cos * r - sin * 0.17, t.y + sin * r + cos * 0.17, t.x + cos * r + sin * 0.17, t.y + sin * r - cos * 0.17], '#ff3b2e', 0.045);
        }
      }
    }
  }

  // A violet whirlwind, deliberately unlike an attack warning: something is about to arrive here.
  function drawSpawns(c, spawns) {
    for (const s of spawns) {
      if (!visible(s.x, s.y, 3)) continue;
      const big = s.kind === 'roc' || s.kind === 'thunderhead' || s.kind === 'crown';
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

    const age = (clock - m.born) / 0.22;
    const pop = age < 1 ? 0.3 + 0.7 * age + Math.sin(age * Math.PI) * 0.25 : 1;
    const bob = e.flying ? Math.sin(clock * (e.asleep ? 1.4 : 3) + e.id) * 0.08 : 0;
    const lift = e.boss ? 0.7 : e.flying ? 0.62 : e.r * 0.3;
    const x = e.x;
    const y = e.y - lift + bob;

    if (e.flying) {
      // Fliers cast on land; over open sky the drop is too far to see much.
      shadow(c, e.x, e.y + e.r * 0.45, e.r * (e.boss ? 1.3 : 0.9), tileAt(e.x, e.y) === 'void' ? 0.25 : 0.85);
    } else {
      shadow(c, e.x, e.y + e.r * 0.55, e.r * 1.35);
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
      auraBehind(c, e, x, y);
    }

    // Winding up: a quiver and a swell warn before the telegraph fills.
    const wind = e.mode === 'windup';
    const jitter = wind && !e.boss ? Math.sin(clock * 55) * 0.04 : 0;
    const size = e.r * pop * (wind ? 1 + Math.sin(clock * 18) * 0.05 : 1);
    setTint(e.flash > 0 ? 'flash' : e.burning > 0 && Math.sin(clock * 14) > -0.3 ? 'burn' : e.slowed > 0 ? 'slow' : e.asleep ? 'sleep' : null);
    c.save();
    c.translate(x + jitter, y);
    if (e.asleep) {
      const breath = Math.sin(clock * 2 + e.id) * 0.05;
      c.scale(1 - breath, 1 + breath);
    }
    // Sleepers barely stir: their animation clock runs slow.
    drawCreature(c, e.kind, size, clock * (e.asleep ? 0.12 : 1) + e.id * 0.37, e.facing.x, e.facing.y, e.mode, e.phase, e.boss ? 0.09 : 0.065);
    c.restore();
    setTint(null);

    if (e.burning > 0) {
      for (let i = 0; i < 3; i++) {
        const k = (clock * 2.2 + i / 3 + e.id * 0.1) % 1;
        const fx0 = x + Math.sin(i * 2.6 + e.id) * e.r * 0.7;
        const fy0 = y + e.r * 0.3 - k * e.r * 1.6;
        const s = 0.16 * (1 - k) + 0.04;
        poly(c, [fx0 - s, fy0, fx0, fy0 - s * 2.4, fx0 + s, fy0, fx0, fy0 + s * 0.7], k < 0.5 ? '#ffd23f' : '#ff6a1f');
      }
    }
    if (e.slowed > 0) {
      for (let i = 0; i < 3; i++) {
        const a = i * 2.2 + e.id + clock;
        star(c, x + Math.cos(a) * e.r * 0.9, y + Math.sin(a) * e.r * 0.55, 0.13, 0.04, 6, clock, '#ffffff', 0.025, '#3fa8e0');
      }
    }
    if (e.elite) auraFront(c, e, x, y);
    if (e.asleep) drawDoze(c, e, x, y);
    else if (clock - m.woke < 0.8) {
      const k = (clock - m.woke) / 0.8;
      label(c, x, y - e.r - (e.elite ? 0.95 : 0.4), '!', '#ffd23f', 0.75 + Math.max(0, 0.25 - k) * 2);
    }
    if (!e.boss && (e.hp < e.maxHp || (e.twist === 'shielded' && e.shield > 0))) {
      const w = Math.max(0.7, e.r * 1.7);
      const by = y - e.r * 1.35 - 0.2;
      c.fillStyle = INK;
      c.fillRect(x - w / 2 - 0.045, by - 0.045, w + 0.09, 0.21);
      c.fillStyle = e.elite ? '#ffb020' : '#ff4266';
      c.fillRect(x - w / 2, by, w * clamp(e.hp / e.maxHp, 0, 1), 0.12);
      if (e.shield > 0) {
        c.fillStyle = '#6fd0ff';
        c.fillRect(x - w / 2, by, w * clamp(e.shield / (e.maxHp * 0.4), 0, 1), 0.06);
      }
    }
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

  function auraBehind(c, e, x, y) {
    if (!e.twist) return;
    const color = TWIST_COLOR[e.twist];
    c.globalAlpha = 0.3 + Math.sin(clock * 5) * 0.08;
    c.fillStyle = color;
    circle(c, x, y, e.r * 1.35);
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = color;
    if (e.twist === 'swift') {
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
    } else if (e.twist === 'bursting') {
      star(c, x, y, e.r * (1.6 + Math.sin(clock * 9) * 0.12), e.r * 1.1, 11, clock * 0.8, color, 0.05);
    }
  }

  function auraFront(c, e, x, y) {
    if (e.twist === 'splitting') {
      for (let i = 0; i < 3; i++) {
        const a = clock * 2.4 + (i * TAU) / 3;
        ell(c, x + Math.cos(a) * e.r * 1.35, y + Math.sin(a) * e.r * 0.8, 0.17, 0.17, TWIST_COLOR.splitting, 0.05);
      }
    } else if (e.twist === 'shielded' && e.shield > 0) {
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
    }
    // A little crown marks every elite.
    const cy = y - e.r * 1.35 - 0.52;
    poly(c, [x - 0.24, cy + 0.14, x - 0.3, cy - 0.14, x - 0.1, cy, x, cy - 0.22, x + 0.1, cy, x + 0.3, cy - 0.14, x + 0.24, cy + 0.14], '#ffd23f', 0.05);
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

  function drawCourier(c, state, dt) {
    const h = state.hero;
    const k = h.height;
    const lift = k * HERO_LIFT;
    const x = h.x;
    const y = h.y - BODY - lift;
    const over = tileAt(h.x, h.y);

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

    // Wind streaks while aloft or dashing.
    if ((k > 0.4 && h.moving) || h.dashing) {
      const d = h.dashing ? h.dashDir : h.facing;
      c.strokeStyle = '#ffffff';
      c.lineWidth = 0.05;
      for (let i = 0; i < 6; i++) {
        const p = (clock * 3 + i / 6) % 1;
        const side = ((i % 3) - 1) * 0.55 + (i > 2 ? 0.2 : -0.1);
        const sx = x - d.x * (0.2 + p * 1.6) - d.y * side;
        const sy = y - d.y * (0.2 + p * 1.6) + d.x * side;
        c.globalAlpha = Math.sin(p * Math.PI) * 0.8;
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx - d.x * 0.5, sy - d.y * 0.5);
        c.stroke();
      }
      c.globalAlpha = 1;
    }

    updateTail(h, x, y, dt);
    const blink = h.invuln > 0 && !h.dashing && h.flash <= 0 && Math.sin(clock * 30) > 0;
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
    // A pale halo keeps the courier findable in a crowd.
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
      const low = h.airLeft < 0.9 || h.air < 0.25;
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

  function drawShots(c, shots) {
    for (const b of shots) {
      if (!visible(b.x, b.y, 2)) continue;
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
        continue;
      }
      const spin = b.kind === 'gullwing' ? clock * 18 + b.id : b.kind === 'spark' ? clock * 7 : DIRECTED.has(b.kind) ? Math.atan2(b.vy, b.vx) : 0;
      const s = SHOT_SIZE * (b.kind === 'gullwing' ? b.r / 0.45 : b.hostile ? b.r / 0.22 : 1) * (b.kind === 'spark' ? 0.8 : 1);
      if (b.hostile) shadow(c, b.x, b.y + 0.2, 0.2, 0.6);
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
  }

  function drawGourds(c, gourds) {
    for (const g of gourds) {
      const p = g.progress;
      // The landing mark is friendly blue so it is never mistaken for an enemy blast.
      c.fillStyle = 'rgba(120,230,255,0.16)';
      circle(c, g.tx, g.ty, g.radius);
      c.fill();
      c.setLineDash([0.25, 0.2]);
      c.lineDashOffset = -clock;
      c.strokeStyle = '#ffffff';
      c.lineWidth = 0.07;
      c.stroke();
      c.setLineDash([]);
      const lift = 4 * p * (1 - p) * (g.small ? 1 : 2.1);
      const r = g.small ? 0.19 : 0.3;
      shadow(c, g.x, g.y, r * 1.6, 0.8);
      c.save();
      c.translate(g.x, g.y - lift - BODY);
      c.rotate(p * 9);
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
    if (!blades.length) return;
    const orbit = Math.hypot(blades[0].x - h.x, blades[0].y - h.y);
    c.strokeStyle = 'rgba(255,255,255,0.3)';
    c.lineWidth = 0.07;
    circle(c, h.x, h.y - BODY, orbit);
    c.stroke();
    for (const b of blades) {
      const a = Math.atan2(b.y - h.y, b.x - h.x);
      // A sweeping trail behind each blade.
      c.strokeStyle = 'rgba(255,255,255,0.75)';
      c.lineWidth = 0.22;
      c.beginPath();
      c.arc(h.x, h.y - BODY, orbit, a - 0.7, a - 0.15);
      c.stroke();
      c.save();
      c.translate(b.x, b.y - BODY);
      c.rotate(clock * 15);
      for (let i = 0; i < 3; i++) {
        c.rotate(TAU / 3);
        poly(c, BLADE, '#eef4ff', 0.065);
      }
      ell(c, 0, 0, 0.13, 0.13, '#ff3d8b', 0.05);
      c.restore();
    }
  }

  // ---------------------------------------------------------------- overlays, in CSS px

  // reach: how far past the edge a thing still shows, so big bosses get no arrow while in sight.
  // Returns where it was drawn so a second arrow can step aside.
  function arrow(c, x, y, color, pic, reach = 0.2, taken = null) {
    const sx = toX(x);
    const sy = toY(y);
    const out = reach * unit;
    if (sx > -out && sx < width + out && sy > -out && sy < height + out) return taken;
    const margin = 33;
    let px = clamp(sx, margin, width - margin);
    // Extra room top and bottom keeps arrows clear of the HUD and buttons.
    const py = clamp(sy, 124 + insetTop, height - 88 - insetBottom);
    if (taken && Math.hypot(px - taken.x, py - taken.y) < 48) px = taken.x > width / 2 ? taken.x - 48 : taken.x + 48;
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
    return { x: px, y: py };
  }

  function drawArrows(c, state) {
    if (state.status === 'cleared') {
      let taken = null;
      for (const g of state.gates) taken = arrow(c, g.x, g.y, REWARD_COLOR[g.reward], icon('reward', g.reward), 0.2, taken);
      return;
    }
    const h = state.hero;
    let nearest = null;
    let best = Infinity;
    let busy = false;
    for (const e of state.enemies) {
      if (e.boss) {
        arrow(c, e.x, e.y - 0.6, '#ff3d6e', icon('reward', 'boss'), e.r);
        busy = true;
      } else if (state.progress.left <= 3) arrow(c, e.x, e.y, '#ff5a3d');
      busy ||= !e.asleep && visible(e.x, e.y, 0.2);
      const d = Math.hypot(e.x - h.x, e.y - h.y);
      if (d < best) {
        best = d;
        nearest = e;
      }
    }
    // With no fight in sight, point the way to the next one, faintly.
    if (!busy && nearest && state.status === 'play' && state.progress.left > 3) {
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
    if (map && !island) bake();

    if (map) follow(state, dt);
    else {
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
    c.setTransform(S, 0, 0, S, offX, offY);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    drawIsland(c);
    drawVents(c, state.vents);
    drawTrails(c, state.trails);
    drawGates(c, state.gates);
    drawStalls(c, state);
    drawTelegraphs(c, state.telegraphs);
    drawSpawns(c, state.spawns);
    drawPickups(c, state.pickups);

    const h = state.hero;
    const dead = state.status === 'dead';
    order.length = 0;
    for (const e of state.enemies) if (!e.flying) order.push(e);
    order.sort(byDepth);
    for (const e of order) drawEnemy(c, e, dt);
    for (const e of state.enemies) if (e.flying) drawEnemy(c, e, dt);
    // The courier is drawn over every creature: losing sight of yourself in a crowd is no fun.
    if (!dead) drawCourier(c, state, dt);

    drawBlades(c, state);
    drawGourds(c, state.gourds);
    drawShots(c, state.shots);
    fx.draw(c);
    if (!dead) drawGauges(c, h);

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    fx.drawText(c, toX, toY);
    drawArrows(c, state);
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
