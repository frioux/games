// Emberdeep's art: everything is drawn procedurally with canvas 2D.
//
// const art = createArt();
//
// Coordinates are CSS px. (x, y) is a tile's top-left corner and `size` its width; the context
// may carry any scale (devicePixelRatio), which is read to size the cached sprites. Keep sizes
// and positions of tiles on whole pixels to avoid hairline seams. `t` is in seconds.
//
// art.tile(ctx, kind, x, y, size, { biome, variant, walls, state, t })
//   kind:    floor | wall | door | locked | stairs | spikes | pit | cracked | torch
//   biome:   crypt | cavern | ember
//   variant: any integer; floors use 16 looks (13 to 15 carry decorations), walls 4
//   walls:   { n, e, s, w }, true where that neighbour is a wall (treat off-map as wall).
//            Walls without a wall below show a lit front face; floors with a wall above or
//            to the left get its shadow.
//   state:   door: 'closed' (default) | 'open';  spikes: 'down' (default) | 'warn' | 'up'
//
// art.entity(ctx, kind, x, y, size, { t, facing, pose, flash, frozen, alpha, seed, aura })
//   heroes:  hero (or keeper) | wick | ash | magpie | hollow;  poses 'idle' 'attack' 'hurt'
//   foes:    slime | slimelet | bat | skeleton | bones | archer | ram | wisp | spark | mimic |
//            shield | mole | beetle | imp | hexer | bonecaller | brute
//   rulers:  queen | gaoler | moth | king (drawn larger than a tile, as is the brute)
//   facing:  'right' (default) | 'left'
//   pose:    every foe and ruler has 'idle', and 'attack' where its blow is telegraphed, except:
//            archer 'idle' 'aiming';  ram 'idle' 'charging' 'stunned';  wisp 'idle';
//            spark 'idle' 'lit';  mimic 'disguised' 'idle' 'attack';  mole also 'dug';
//            brute and the rulers also 'stunned'.
//            'stunned' circles stars over any kind; a pose a kind lacks draws as idle.
//   flash:   white silhouette.  frozen: stops moving and ices over.
//   seed:    any number, so that two mobs of a kind do not bob in step.
//   aura:    '#rrggbb', a pulsing ring of that colour under the feet (for elites).
//   Sprites overdraw the tile (rulers by much), so draw rows from top to bottom.
//
// art.item(ctx, kind, x, y, size, { t, state, seed })
//   kind:    gem | heart | key | hoard | ember | doom | potion | bomb | knife | blink | frost, which float, and
//            chest | cursed | shrine | barrel | brazier | decoy, which stand on the floor
//   state:   chest and cursed: 'closed' (default) | 'open';  shrine: 'lit' (default) | 'spent'
//
// art.overlay(ctx, kind, x, y, size, frame)      fire (frames 0-5) | oil (looks 0-3) | ward (0-3) | burning (0-5)
//
// art.threat(ctx, x, y, size, t)                 telegraphed-attack warning over a tile
// art.glow(ctx, cx, cy, radius, t, color, power) flickering additive light
// art.icon(kind, sizePx)                         new <canvas> of an item, hero, foe or boon
//   Also every boon, skill, exit gate and affix id in content.js.
//
// Unknown kinds draw a magenta placeholder.

export const BIOMES = {
  crypt: {
    name: 'The Crypt',
    page: '#0d0c1d', pageTop: '#211d42', accent: '#ffb347',
    gap: '#282b45', floor: '#3f4364', floorLight: '#4b5075', floorDark: '#303350',
    top: '#2a2b4a', topLight: '#3b3d63', edge: '#9aa2d4',
    face: '#777fac', faceLight: '#969ecb', faceDark: '#464b73', mortar: '#2a2c48',
  },
  cavern: {
    name: 'The Glowcap Cavern',
    page: '#06151a', pageTop: '#0f3136', accent: '#5cf2c2',
    gap: '#15302f', floor: '#274a48', floorLight: '#325b55', floorDark: '#1c3a39',
    top: '#132d31', topLight: '#1f4245', edge: '#67c7a6',
    face: '#43807a', faceLight: '#5fa596', faceDark: '#23504f', mortar: '#112b2e',
  },
  ember: {
    name: 'The Ember Depths',
    page: '#140809', pageTop: '#361318', accent: '#ff7a2f',
    gap: '#221418', floor: '#3c2b33', floorLight: '#4b3740', floorDark: '#2d2027',
    top: '#241519', topLight: '#382228', edge: '#c9765c',
    face: '#6d4a50', faceLight: '#8d6265', faceDark: '#432b33', mortar: '#1d1014',
  },
};

import { BOONS } from './icons.js';
import { MOBS } from './foes.js';
import { ITEM_PAINT, OVERLAYS } from './things.js';
import {
  INK, TAU, oval, box, poly, svg, fill, line, linear, radial, form, star, cycle, rng, BRASS, WOOD, lava, paintUnknown,
} from './paint.js';

// ---------------------------------------------------------------- tiles

function speckle(c, rand, n, color, x0, y0, w, h, r = 1.8) {
  for (let i = 0; i < n; i++) fill(c, oval(x0 + rand() * w, y0 + rand() * h, 0.6 + rand() * r), color);
}

const LAYOUTS = [
  [[0, 0, 100, 100]],
  [[0, 0, 100, 52], [0, 52, 100, 48]],
  [[0, 0, 48, 100], [48, 0, 52, 100]],
  [[0, 0, 60, 56], [60, 0, 40, 56], [0, 56, 100, 44]],
  [[0, 0, 100, 44], [0, 44, 42, 56], [42, 44, 58, 56]],
];

function slab(c, B, rand, [x, y, w, h]) {
  const j = () => (rand() - 0.5) * 6;
  const l = x + 2.5;
  const t = y + 2.5;
  const r = x + w - 2.5;
  const b = y + h - 2.5;
  const k = 7;
  const p = poly(l + k + j(), t, r - k + j(), t + j() / 3, r, t + k, r + j() / 3, b - k, r - k, b, l + k + j(), b + j() / 3, l, b - k, l + j() / 3, t + k);
  fill(c, p, linear(c, x, y, x + w * 0.4, y + h, B.floorLight, B.floor));
  c.save();
  c.clip(p);
  c.translate(0, 3);
  line(c, p, 'rgba(255,255,255,0.09)', 4);
  c.translate(0, -5);
  line(c, p, 'rgba(0,0,0,0.2)', 4);
  c.restore();
}

/** Where a floor variant's animated glow sits; matches the decoration painted on it. */
const FLOOR_GLOW = { cavern: { 14: [30, 64], 15: [68, 36] }, ember: { 13: [50, 50], 14: [46, 52], 15: [55, 48] } };

function mushroom(c, x, y, k, cap) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  fill(c, oval(0, 9, 10, 3.5), 'rgba(0,0,0,0.3)');
  form(c, box(-3.5, -4, 7, 14, 3), ['#fff', '#cdeadf', '#7ea89e'], 0, 3, 8, 1.6);
  form(c, svg('M-13 -2C-13 -18 13 -18 13 -2Q0 3 -13 -2Z'), cap, 0, -7, 14, 1.8);
  fill(c, oval(-5, -8, 2.4), '#fff');
  fill(c, oval(5, -5, 1.6), '#fff');
  c.restore();
}

const CRACKS = {
  13: 'M8 30L30 42L44 38L52 54L70 60L94 56',
  14: 'M30 4L38 28L32 44L48 54L44 72L58 96M48 54L68 48',
  15: 'M4 70L26 62L42 68L58 50L54 34L70 24L74 4M58 50L82 62',
};

function paintFloor(c, biome, variant) {
  const B = BIOMES[biome];
  const rand = rng(variant * 31 + biome.length);
  fill(c, box(0, 0, 100, 100), B.gap);
  if (biome === 'cavern') {
    fill(c, box(1, 1, 98, 98, 14), B.floor);
    // rounded river-worn stones
    for (let i = 0; i < 4; i++) {
      const x = 14 + (i % 2) * 50 + rand() * 22;
      const y = 14 + Math.floor(i / 2) * 50 + rand() * 22;
      const r = 10 + rand() * 11;
      fill(c, oval(x, y + 2.5, r, r * 0.72), 'rgba(0,10,12,0.22)');
      fill(c, oval(x, y, r, r * 0.72), linear(c, x, y - r, x, y + r, B.floorLight, B.floor));
    }
    speckle(c, rand, 9, B.floorDark, 5, 5, 90, 90);
    speckle(c, rand, 4, 'rgba(160,255,215,0.18)', 5, 5, 90, 90, 1);
  } else {
    for (const s of LAYOUTS[variant % LAYOUTS.length]) slab(c, B, rand, s);
    speckle(c, rand, 7, B.floorDark, 8, 8, 84, 84);
    speckle(c, rand, 4, 'rgba(255,255,255,0.09)', 8, 8, 84, 84, 1);
  }
  if (biome === 'crypt') {
    if (variant === 13) line(c, svg('M24 14L38 34L34 46L48 62M38 34L52 36'), 'rgba(20,20,45,0.55)', 2.4);
    if (variant === 14) {
      // an old bone
      line(c, svg('M28 68L48 58'), '#a9a7bd', 6);
      for (const [x, y] of [[26, 66], [29, 72], [47, 55], [51, 60]]) fill(c, oval(x, y, 4), '#a9a7bd');
    }
    if (variant === 15) for (const [x, y, r] of [[70, 74, 6], [80, 66, 4], [60, 80, 3.5]]) form(c, oval(x, y, r, r * 0.75), ['#8188b0', '#5b6189', '#363a59'], x, y, r, 1.4);
  }
  if (biome === 'cavern' && variant >= 13) {
    for (let i = 0; i < 16; i++) {
      const x = (variant === 13 ? 68 : 26) + (rand() - 0.5) * 36;
      const y = (variant === 13 ? 70 : 74) + (rand() - 0.5) * 22;
      fill(c, oval(x, y, 3 + rand() * 4), ['#2f8a5a', '#48ab66', '#6ccc72'][i % 3]);
    }
    const [gx, gy] = FLOOR_GLOW.cavern[variant] ?? [0, 0];
    if (variant === 14) {
      mushroom(c, gx, gy, 0.95, ['#e8fffa', '#3fe8cf', '#14808a']);
      mushroom(c, gx + 17, gy + 9, 0.6, ['#e8fffa', '#3fe8cf', '#14808a']);
    }
    if (variant === 15) {
      mushroom(c, gx, gy, 0.85, ['#ffe0ff', '#c87cff', '#6a2fa8']);
      mushroom(c, gx - 15, gy + 7, 0.5, ['#ffe0ff', '#c87cff', '#6a2fa8']);
    }
  }
  if (biome === 'ember' && CRACKS[variant]) {
    const p = svg(CRACKS[variant]);
    line(c, p, 'rgba(255,80,20,0.18)', 11);
    line(c, p, '#160a0c', 5.5);
    line(c, p, '#e8561a', 2.8);
    line(c, p, '#ffc255', 1);
  }
}

function floorShadows(c, walls) {
  if (walls.n) fill(c, box(0, 0, 100, 34), linear(c, 0, 0, 0, 34, 'rgba(5,2,15,0.55)', 'rgba(5,2,15,0)'));
  if (walls.w) fill(c, box(0, 0, 24, 100), linear(c, 0, 0, 24, 0, 'rgba(5,2,15,0.4)', 'rgba(5,2,15,0)'));
  if (walls.e) fill(c, box(86, 0, 14, 100), linear(c, 100, 0, 86, 0, 'rgba(5,2,15,0.25)', 'rgba(5,2,15,0)'));
}

const FACE_Y = 46;

function wallFace(c, B, biome, rand) {
  const y = FACE_Y;
  const h = 100 - y;
  fill(c, box(0, y, 100, h), B.mortar);
  if (biome === 'crypt') {
    const offset = rand() < 0.5;
    for (let row = 0; row < 2; row++) {
      const top = y + 3 + row * 25;
      const joints = (row === 0) === offset ? [-2, 50, 102] : [-28, 26, 76, 128];
      for (let i = 0; i + 1 < joints.length; i++) {
        const x0 = joints[i] + 1.6;
        const w = joints[i + 1] - joints[i] - 3.2;
        const brick = box(x0, top, w, 22, 5);
        fill(c, brick, linear(c, 0, top, 0, top + 22, row ? B.face : B.faceLight, row ? B.faceDark : B.face));
        fill(c, box(x0 + 3, top + 1.5, w - 6, 2.6, 1.3), 'rgba(255,255,255,0.22)');
      }
    }
    speckle(c, rand, 8, 'rgba(25,25,55,0.35)', 4, y + 6, 92, h - 10);
  } else if (biome === 'cavern') {
    const rock = (x, yy, rx, ry) => {
      const p = oval(x, yy, rx, ry, (rand() - 0.5) * 0.5);
      fill(c, p, radial(c, x - rx * 0.3, yy - ry * 0.55, rx * 1.5, B.faceLight, B.face, B.faceDark));
      line(c, p, B.mortar, 3);
    };
    c.save();
    c.clip(box(0, y, 100, h));
    const shift = rand() * 14;
    for (let x = -4 + shift; x < 112; x += 31) rock(x, y + 14 + rand() * 6, 19, 17);
    for (let x = -18 + shift; x < 112; x += 34) rock(x, y + 43 + rand() * 6, 21, 18);
    c.restore();
    speckle(c, rand, 7, 'rgba(170,255,220,0.2)', 4, y + 10, 92, h - 16, 1.4);
  } else {
    // angular basalt with molten rock showing through the seams
    fill(c, box(0, y, 100, h), linear(c, 0, y, 0, 100, B.mortar, '#8a2a12', '#ff8a24'));
    const chunk = (x0, x1, top, bottom) => {
      const j = () => rand() * 6 - 3;
      const mid = (x0 + x1) / 2 + j();
      const p = poly(x0 + 1.5, top + 5 + j(), mid, top + 1, x1 - 1.5, top + 4 + j(), x1 - 2.5 + j() / 2, bottom - 3, mid + j(), bottom, x0 + 2.5, bottom - 2 + j() / 2);
      fill(c, p, linear(c, x0, top, x1, bottom, B.faceLight, B.face, B.faceDark));
      line(c, svg(`M${x0 + 4} ${top + 6}L${mid} ${top + 3}L${x1 - 6} ${top + 5}`), 'rgba(255,200,170,0.28)', 2.4);
    };
    const split = 36 + rand() * 28;
    chunk(-8, split, y + 1, 78);
    chunk(split, 108, y + 2, 72 + rand() * 6);
    const a = 18 + rand() * 14;
    chunk(-12, a, 80, 103);
    chunk(a, a + 44, 76 + rand() * 4, 104);
    chunk(a + 44, 112, 77, 103);
  }
  // light falls off towards the floor
  fill(c, box(0, y, 100, h), linear(c, 0, y, 0, 100, 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(8,3,20,0.42)'));
}

function wallTop(c, B, biome, rand, walls, height) {
  fill(c, box(0, 0, 100, height), B.top);
  for (let i = 0; i < 3; i++) {
    const x = 6 + rand() * 56;
    const y = 6 + rand() * Math.max(4, height - 36);
    const w = 24 + rand() * 24;
    const hh = 16 + rand() * 14;
    fill(c, box(x, y + 3, w, hh, 8), 'rgba(0,0,0,0.28)');
    fill(c, box(x, y, w, hh, 8), B.topLight + '66');
  }
  speckle(c, rand, 6, B.topLight, 4, 4, 92, height - 8, 1.6);
  if (biome === 'cavern' && walls.s === false) {
    for (let x = 4; x < 100; x += 11 + rand() * 9) {
      if (rand() < 0.55) fill(c, oval(x, height - 3, 7, 4 + rand() * 3), '#3f9a63');
    }
  }
  // bevel on each open side
  const bevel = (x, y, w, h) => fill(c, box(x, y, w, h), B.topLight);
  const rim = (x, y, w, h) => fill(c, box(x, y, w, h), B.edge + 'a0');
  if (!walls.n) {
    bevel(0, 0, 100, 11);
    rim(0, 0, 100, 3);
  }
  if (!walls.w) {
    bevel(0, 0, 9, height);
    rim(0, 0, 3, height);
  }
  if (!walls.e) {
    bevel(91, 0, 9, height);
    rim(97, 0, 3, height);
  }
}

function paintWall(c, biome, variant, walls) {
  const B = BIOMES[biome];
  const rand = rng(variant * 71 + 5);
  if (walls.s) {
    wallTop(c, B, biome, rand, walls, 100);
    return;
  }
  wallTop(c, B, biome, rand, walls, FACE_Y);
  wallFace(c, B, biome, rand);
  if (biome === 'cavern') {
    for (let x = 8; x < 96; x += 24 + rand() * 20) {
      line(c, svg(`M${x} ${FACE_Y + 2}v${6 + rand() * 16}`), '#3f9a63', 4.5);
    }
  }
  if (biome === 'ember' && variant % 2) lava(c, variant === 1 ? 'M20 96L26 82L22 72L30 62' : 'M76 98L68 84L74 74', 2);
  // lip of the capstone
  fill(c, box(0, FACE_Y + 1, 100, 6), 'rgba(0,0,0,0.3)');
  fill(c, box(0, FACE_Y - 5, 100, 7), B.topLight);
  fill(c, box(0, FACE_Y - 1.5, 100, 3.6), B.edge);
  if (!walls.w) fill(c, box(0, FACE_Y, 3, 100 - FACE_Y), 'rgba(255,255,255,0.18)');
  if (!walls.e) fill(c, box(96, FACE_Y, 4, 100 - FACE_Y), 'rgba(0,0,0,0.35)');
}

function paintCracked(c, biome, variant, walls) {
  const B = BIOMES[biome];
  paintWall(c, biome, variant, walls);
  fill(c, box(3, 6, 94, 94, 20), 'rgba(5,2,14,0.5)');
  const block = svg('M7 32Q9 8 34 7L68 5Q93 8 94 32L96 82Q93 97 76 96L22 97Q5 95 5 80Z');
  fill(c, block, linear(c, 0, 8, 0, 96, B.faceLight, B.face, B.faceDark));
  c.save();
  c.clip(block);
  fill(c, svg('M0 0H100V38Q74 50 50 45Q24 50 0 40Z'), B.faceLight);
  c.restore();
  line(c, block, INK, 3.4);
  line(c, svg('M14 27Q18 13 36 13L62 11'), 'rgba(255,255,255,0.5)', 3.4);
  const cracks = svg('M55 6L48 22L58 34L47 50L56 64L44 80L49 96M47 50L30 46L22 56L7 55M56 64L72 66L80 78L95 77M58 34L72 27L77 17');
  c.save();
  c.translate(2.4, 2.4);
  line(c, cracks, biome === 'ember' ? '#ff9a3c' : 'rgba(255,248,225,0.75)', 2.8);
  c.restore();
  line(c, cracks, '#160a1f', 4);
  fill(c, poly(41, 46, 50, 41, 58, 52, 49, 58), '#160a1f');
  for (const [x, y, r] of [[16, 93, 8], [30, 96, 5], [82, 94, 7]]) form(c, oval(x, y, r, r * 0.75), [B.faceLight, B.face, B.faceDark], x, y, r, 2.2);
}

function paintTorchMount(c, biome, variant, walls) {
  paintWall(c, biome, variant, walls);
  fill(c, oval(50, 58, 30, 36), radial(c, 50, 52, 36, 'rgba(255,170,60,0.5)', 'rgba(255,140,40,0)'));
  form(c, poly(43, 60, 57, 60, 54, 87, 46, 87), WOOD, 50, 70, 16);
  form(c, box(39, 56, 22, 9, 4), ['#c9cfe6', '#6f7598', '#333857'], 50, 60, 12);
  form(c, box(43, 75, 14, 6, 3), ['#c9cfe6', '#6f7598', '#333857'], 50, 78, 8, 2);
}

function paintFlame(c, frame) {
  const s = [0, 4, 1, -5, -2, 3][frame];
  const h = [0, 4, -2, 2, 5, -1][frame];
  const outer = svg(`M${50 + s} ${12 + h}C${56 + s} 28 ${70} 34 ${68} 46C${66} 56 ${58} 60 ${50} 60C${42} 60 ${33} 56 ${32} 46C${31} 36 ${38 + s} 34 ${40 + s} ${24 + h}Q${44 + s} 34 ${47} 33C${44} 26 ${48 + s} 20 ${50 + s} ${12 + h}Z`);
  fill(c, outer, linear(c, 0, 12, 0, 60, '#ff5a1f', '#ff8a1f', '#ffc22e'));
  line(c, outer, '#b83216', 2.2);
  fill(c, svg(`M${50 + s * 0.5} ${28 + h}C${56} 40 ${62} 44 ${60} 50C${58} 58 ${42} 58 ${40} 50C${39} 42 ${48} 40 ${50 + s * 0.5} ${28 + h}Z`), '#ffd83d');
  fill(c, oval(50, 50, 6, 8), '#fffbe0');
}

function paintDoor(c, biome, state, locked) {
  const B = BIOMES[biome];
  paintFloor(c, biome, 0);
  const open = state === 'open';
  // stone frame
  const frame = svg('M2 100V30C2 -6 98 -6 98 30V100H84V34C84 10 16 10 16 34V100Z');
  if (open) {
    fill(c, svg('M14 100V34C14 8 86 8 86 34V100Z'), linear(c, 0, 14, 0, 100, '#05020a', '#0d0716', 'rgba(20,12,35,0.5)'));
    for (const s of [-1, 1]) {
      c.save();
      c.translate(50, 0);
      c.scale(s, 1);
      form(c, poly(22, 30, 36, 20, 36, 100, 22, 88), WOOD, 28, 55, 40);
      line(c, svg('M22 44L36 37M22 72L36 80'), '#596080', 4);
      c.restore();
    }
  } else {
    const leaf = svg('M14 98V34C14 8 86 8 86 34V98Z');
    form(c, leaf, WOOD, 50, 44, 60, 3);
    line(c, svg('M32 20V97M50 15V97M68 20V97'), 'rgba(55,18,25,0.7)', 2.6);
    line(c, svg('M35 22V96M53 17V96M71 22V96'), 'rgba(255,200,150,0.25)', 1.6);
    const iron = locked ? BRASS : ['#aab0cc', '#656b8e', '#333857'];
    for (const y of [36, 72]) {
      form(c, box(14, y, 72, 9, 2), iron, 50, y + 4, 40, 2);
      for (const x of [21, 33, 67, 79]) fill(c, oval(x, y + 4.5, 2), locked ? '#8a5418' : '#dfe3f5');
    }
    if (locked) {
      line(c, svg('M38 56V47C38 31 62 31 62 47V56'), INK, 11);
      line(c, svg('M38 56V47C38 31 62 31 62 47V56'), '#e8ecff', 6);
      form(c, box(29, 49, 42, 36, 9), BRASS, 50, 66, 28, 3.4);
      fill(c, oval(50, 63, 6), INK);
      fill(c, poly(47.5, 64, 52.5, 64, 55, 76, 45, 76), INK);
      fill(c, star(63, 55, 7, 1.8), '#fff');
    } else {
      line(c, oval(68, 61, 6), INK, 6);
      line(c, oval(68, 61, 6), '#c9cfe6', 2.8);
    }
  }
  form(c, frame, [B.faceLight, B.face, B.faceDark], 50, 30, 70, 3);
  line(c, svg('M9 30C9 0 91 0 91 30'), B.edge, 2.6);
  line(c, svg('M2 52h14M84 52h14M2 76h14M84 76h14M28 7l5 12M72 7l-5 12M50 3v13'), B.mortar, 2.4);
}

function paintStairs(c, biome) {
  const B = BIOMES[biome];
  paintFloor(c, biome, 0);
  form(c, box(4, 3, 92, 94, 16), [B.faceLight, B.face, B.faceDark], 40, 30, 80, 3);
  const well = box(13, 12, 74, 76, 9);
  fill(c, well, '#190a22');
  c.save();
  c.clip(well);
  fill(c, box(13, 12, 74, 76), radial(c, 88, 78, 82, '#fff6c0', '#ffb12a', 'rgba(150,60,30,0.35)', 'rgba(25,10,34,0)'));
  const treads = ['#e9e4ff', '#f6dcc8', '#ffe1a0', '#fff0ae'];
  const risers = ['#77709c', '#8c6674', '#a86a3c', '#c88728'];
  for (let i = 0; i < 4; i++) {
    const x = 13 + i * 17;
    const y = 24 + i * 15;
    fill(c, box(x, y + 9, 17, 90 - y), risers[i]);
    fill(c, poly(x, y, x + 17, y, x + 17, y + 10, x, y + 10), treads[i]);
    line(c, svg(`M${x} ${y + 10}h17`), 'rgba(40,14,30,0.55)', 2.4);
    line(c, svg(`M${x} ${y}h17v15`), INK, 3);
  }
  fill(c, box(13, 12, 74, 20), linear(c, 0, 12, 0, 32, 'rgba(8,2,14,0.6)', 'rgba(8,2,14,0)'));
  c.restore();
  line(c, well, INK, 3.4);
  line(c, box(8.5, 7.5, 83, 85, 13), '#ffcf4d', 3.4);
}

function paintSpikes(c, biome, state) {
  paintFloor(c, biome, 0);
  fill(c, box(9, 9, 82, 82, 12), 'rgba(10,4,20,0.38)');
  line(c, box(9, 9, 82, 82, 12), state === 'down' ? 'rgba(200,205,235,0.35)' : '#ff5a3a', 3);
  const height = { down: 5, warn: 16, up: 33 }[state] ?? 5;
  for (const y of [38, 61, 84]) {
    for (const x of [27, 50, 73]) {
      fill(c, oval(x, y, 9, 4.6), '#0d0616');
      line(c, oval(x, y, 9, 4.6), 'rgba(255,255,255,0.2)', 1.4);
      const half = state === 'down' ? 4.5 : 8;
      const spike = poly(x - half, y, x, y - height, x + half, y);
      fill(c, spike, linear(c, x - half, 0, x + half, 0, '#ffffff', '#c3cbe6', '#565d82'));
      line(c, spike, INK, state === 'down' ? 1.4 : 2.2);
      if (state === 'up') fill(c, poly(x - 1.6, y - height + 6, x, y - height, x + 1.6, y - height + 6), '#fff');
    }
  }
}

function paintPit(c, biome, variant) {
  const B = BIOMES[biome];
  paintFloor(c, biome, 0);
  const rand = rng(variant * 13 + 9);
  const points = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    // a squarish ring, so that the hole fills its tile
    const stretch = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)), 0.82);
    const r = (36 + rand() * 7) * stretch;
    points.push(50 + Math.cos(a) * r, 50 + Math.sin(a) * r);
  }
  const hole = poly(...points);
  line(c, hole, 'rgba(8,3,16,0.45)', 11);
  fill(c, hole, '#05020b');
  c.save();
  c.clip(hole);
  // broken rock just below the far lip, swallowed by the dark
  const lip = [0, 0, 100, 0, 100, 34];
  for (let x = 90; x > 0; x -= 11) lip.push(x, 22 + rand() * 16);
  lip.push(0, 34);
  fill(c, poly(...lip), linear(c, 0, 6, 0, 40, B.face, B.faceDark, '#05020b'));
  if (biome === 'ember') fill(c, oval(50, 74, 40, 28), radial(c, 50, 74, 38, 'rgba(255,110,20,0.75)', 'rgba(255,60,10,0)'));
  if (biome === 'cavern') fill(c, oval(50, 72, 36, 24), radial(c, 50, 72, 34, 'rgba(60,230,190,0.32)', 'rgba(60,230,190,0)'));
  c.restore();
  line(c, hole, INK, 3.4);
  c.save();
  c.clip(box(0, 64, 100, 36));
  c.translate(0, 1.6);
  line(c, hole, B.edge + 'b0', 3);
  c.restore();
  for (const [x, y, r] of [[14, 87, 5.5], [87, 16, 4.5], [83, 88, 3.5]]) form(c, oval(x, y, r, r * 0.75), [B.faceLight, B.face, B.faceDark], x, y, r, 2);
}

// ---------------------------------------------------------------- the renderer-facing object


const makeCanvas = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
};

/** Kinds drawn larger than their tile, about the middle of their feet. */
const BIG = { king: 1.45, queen: 1.45, gaoler: 1.45, moth: 1.45, brute: 1.18 };
const HEROES = new Set(['hero', 'keeper', 'wick', 'ash', 'magpie', 'hollow']);
/** Shadow half-width in tile units, where it is not the usual 36. */
const REACH = { king: 62, queen: 70, gaoler: 56, moth: 46, brute: 50, bat: 24, wisp: 24, imp: 26, bones: 26, slimelet: 24, mole: 40, shield: 42 };
/** Where the dizzy stars circle: [x, y] on the unscaled tile, facing right. */
const HEADS = {
  ram: [58, 20], king: [56, -2], queen: [54, 30], gaoler: [58, 3], moth: [52, 14], brute: [66, 12], slimelet: [55, 46], bones: [52, 24],
  mole: [56, 18], beetle: [66, 30], slime: [50, 24],
};
/** A steady light carried by the foe: [colour, x, y, radius, strength]. */
const FOE_LIGHT = {
  imp: ['#ff7a1f', 56, 58, 62, 0.34],
  hexer: ['#5cff9a', 78, 20, 48, 0.32],
  bonecaller: ['#3dff80', 52, 30, 52, 0.22],
  beetle: ['#ffab24', 46, 70, 46, 0.18],
  queen: ['#c8ff3a', 50, 56, 118, 0.22],
  gaoler: ['#ff9a3a', 56, 34, 116, 0.34],
  moth: ['#ffab20', 52, 30, 120, 0.24],
};

export function createArt() {
  const cache = new Map();

  function cached(key, build) {
    let hit = cache.get(key);
    if (!hit) {
      // sizes change on resize and rotation; start again rather than grow for ever
      if (cache.size > 1200) cache.clear();
      cache.set(key, (hit = build()));
    }
    return hit;
  }

  /** Device pixels across one tile under the context's current scale. */
  function pixels(ctx, size) {
    const m = ctx.getTransform();
    return Math.max(8, Math.round(size * Math.hypot(m.a, m.b)));
  }

  /** A canvas covering [ox, oy, w, h] in units where a tile is 100. */
  function render(px, ox, oy, w, h, paint) {
    const u = px / 100;
    const canvas = makeCanvas(Math.ceil(w * u), Math.ceil(h * u));
    const c = canvas.getContext('2d');
    c.setTransform(u, 0, 0, u, -ox * u, -oy * u);
    paint(c);
    return canvas;
  }

  function copy(source, color) {
    const canvas = makeCanvas(source.width, source.height);
    const c = canvas.getContext('2d');
    c.drawImage(source, 0, 0);
    if (color) {
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = color;
      c.fillRect(0, 0, canvas.width, canvas.height);
    }
    return canvas;
  }

  /** Warm rim light from the upper left, cool bounce from the lower right, dark outline. */
  function finish(source, u) {
    const rim = (dx, dy, color, alpha) => {
      const edge = copy(source);
      const e = edge.getContext('2d');
      e.globalCompositeOperation = 'destination-out';
      e.drawImage(source, dx * u, dy * u);
      e.globalCompositeOperation = 'source-in';
      e.fillStyle = color;
      e.fillRect(0, 0, edge.width, edge.height);
      return { edge, alpha };
    };
    const rims = [rim(2.6, 3.6, '#ffe2a8', 0.6), rim(-3, -2.4, '#8f8cff', 0.45)];
    const lit = copy(source);
    const l = lit.getContext('2d');
    l.globalCompositeOperation = 'source-atop';
    for (const { edge, alpha } of rims) {
      l.globalAlpha = alpha;
      l.drawImage(edge, 0, 0);
    }
    const out = makeCanvas(source.width, source.height);
    const c = out.getContext('2d');
    const ink = copy(source, INK);
    const d = 2.6 * u;
    for (let i = 0; i < 12; i++) c.drawImage(ink, Math.cos((i / 12) * TAU) * d, Math.sin((i / 12) * TAU) * d);
    c.drawImage(lit, 0, 0);
    return out;
  }

  function place(ctx, canvas, x, y, size, px, ox, oy) {
    const k = size / px;
    ctx.drawImage(canvas, x + (ox * size) / 100, y + (oy * size) / 100, canvas.width * k, canvas.height * k);
  }

  // soft radial discs, shared by glows and shadows
  const disc = (color, mid) =>
    cached(`disc|${color}|${mid}`, () => {
      const canvas = makeCanvas(128, 128);
      const c = canvas.getContext('2d');
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, color);
      g.addColorStop(0.45, color + mid);
      g.addColorStop(1, color + '00');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
      return canvas;
    });

  function light(ctx, cx, cy, radius, color, alpha) {
    const before = ctx.globalAlpha;
    const mode = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = before * Math.max(0, Math.min(1, alpha));
    ctx.drawImage(disc(color, '66'), cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.globalAlpha = before;
    ctx.globalCompositeOperation = mode;
  }

  function shadow(ctx, cx, cy, rx, alpha) {
    const before = ctx.globalAlpha;
    ctx.globalAlpha = before * alpha;
    ctx.drawImage(disc('#05020c', 'dd'), cx - rx * 1.25, cy - rx * 0.45, rx * 2.5, rx * 0.9);
    ctx.globalAlpha = before;
  }

  /** A pulsing ring and glow on the floor, marking an elite. */
  function elite(ctx, cx, cy, reach, color, t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    const rx = reach * (1.16 + pulse * 0.1);
    ctx.save();
    ctx.translate(cx, cy - reach * 0.04);
    ctx.scale(1, 0.4);
    const before = ctx.globalAlpha;
    ctx.globalAlpha = before * (0.6 + pulse * 0.3);
    ctx.drawImage(disc(color, 'bb'), -rx * 1.4, -rx * 1.4, rx * 2.8, rx * 2.8);
    ctx.globalAlpha = before * (0.75 + pulse * 0.25);
    ctx.strokeStyle = color;
    ctx.lineWidth = reach * 0.17;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  const flicker = (t) => 0.9 + 0.06 * Math.sin(t * 11.3) + 0.04 * Math.sin(t * 23.7 + 1.3);

  function glow(ctx, cx, cy, radius, t = 0, color = '#ff9d3c', power = 1) {
    const f = flicker(t);
    light(ctx, cx, cy, radius * (0.97 + f * 0.04), color, 0.26 * f * power);
    light(ctx, cx, cy, radius * 0.45, '#ffd27a', 0.16 * f * power);
  }

  function tile(ctx, kind, x, y, size, opts = {}) {
    const { biome: asked = 'crypt', variant = 0, walls = {}, t = 0 } = opts;
    const biome = BIOMES[asked] ? asked : 'crypt';
    const px = pixels(ctx, size);
    const v = Math.abs(Math.trunc(variant));
    const w = { n: !!walls.n, e: !!walls.e, s: !!walls.s, w: !!walls.w };
    const bits = `${+w.n}${+w.e}${+w.s}${+w.w}`;
    const state = opts.state ?? (kind === 'door' ? 'closed' : kind === 'spikes' ? 'down' : '');

    let key;
    let paint;
    switch (kind) {
      case 'floor':
        key = `${v % 16}|${+w.n}${+w.e}${+w.w}`;
        paint = (c) => {
          paintFloor(c, biome, v % 16);
          floorShadows(c, w);
        };
        break;
      case 'wall':
      case 'cracked':
      case 'torch': {
        key = `${v % 4}|${bits}`;
        const fn = { wall: paintWall, cracked: paintCracked, torch: paintTorchMount }[kind];
        paint = (c) => fn(c, biome, v % 4, w);
        break;
      }
      case 'door':
      case 'locked':
        key = state;
        paint = (c) => paintDoor(c, biome, kind === 'locked' ? 'closed' : state, kind === 'locked');
        break;
      case 'stairs':
        key = '';
        paint = (c) => paintStairs(c, biome);
        break;
      case 'spikes':
        key = state;
        paint = (c) => paintSpikes(c, biome, state);
        break;
      case 'pit':
        key = `${v % 4}`;
        paint = (c) => paintPit(c, biome, v % 4);
        break;
      default:
        key = '';
        paint = paintUnknown;
    }
    const sprite = cached(`t|${kind}|${biome}|${key}|${px}`, () => render(px, 0, 0, 100, 100, paint));
    ctx.drawImage(sprite, x, y, size, size);

    // animated parts
    const u = size / 100;
    const phase = (x * 0.071 + y * 0.113) % TAU;
    if (kind === 'torch') {
      const frame = cycle(t * 10 + phase * 3, 6);
      const flame = cached(`flame|${frame}|${px}`, () => render(px, 0, 0, 100, 100, (c) => paintFlame(c, frame)));
      light(ctx, x + 50 * u, y + 42 * u, 55 * u, '#ff8a2a', 0.5 * flicker(t + phase));
      ctx.drawImage(flame, x - 8 * u, y - 12 * u, size * 1.16, size * 1.16);
      const rise = cycle((t * 0.7 + phase) * 1000, 1000) / 1000;
      ctx.fillStyle = `rgba(255,200,90,${1 - rise})`;
      ctx.fillRect(x + (50 + Math.sin(rise * 9 + phase) * 13) * u, y + (28 - rise * 40) * u, 2.6 * u, 2.6 * u);
    } else if (kind === 'stairs') {
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
      light(ctx, x + 68 * u, y + 66 * u, (58 + pulse * 10) * u, '#ffb52e', 0.3 + pulse * 0.2);
      for (let i = 0; i < 4; i++) {
        const rise = cycle((t * 0.45 + i / 4) * 1000, 1000) / 1000;
        const mx = x + (26 + ((i * 37) % 50) + Math.sin(t * 2 + i * 2) * 4) * u;
        const my = y + (64 - rise * 66) * u;
        const r = (1 - rise) * 4.5 * u + u;
        ctx.fillStyle = `rgba(255,244,180,${Math.sin(rise * Math.PI)})`;
        ctx.beginPath();
        ctx.moveTo(mx, my - r);
        ctx.lineTo(mx + r * 0.6, my);
        ctx.lineTo(mx, my + r);
        ctx.lineTo(mx - r * 0.6, my);
        ctx.fill();
      }
    } else if (kind === 'spikes' && state === 'warn') {
      light(ctx, x + 50 * u, y + 55 * u, 55 * u, '#ff3322', 0.25 + 0.25 * Math.sin(t * 9));
    } else if (kind === 'floor') {
      const spot = FLOOR_GLOW[biome]?.[v % 16];
      if (spot) {
        const color = biome === 'ember' ? '#ff6a1f' : v % 16 === 14 ? '#35f0d0' : '#b46aff';
        const strength = biome === 'ember' ? 0.16 : 0.28;
        light(ctx, x + spot[0] * u, y + (spot[1] - 6) * u, 42 * u, color, strength + 0.09 * Math.sin(t * 1.7 + phase));
      }
    }
  }

  function mobSprite(px, kind, pose, frame, left) {
    return cached(`m|${kind}|${pose}|${frame}|${+left}|${px}`, () => {
      const paint = MOBS[kind] ?? paintUnknown;
      const big = BIG[kind];
      const [ox, oy, w, h] = big ? [-60, -75, 220, 180] : [-30, -20, 160, 130];
      const raw = render(px, ox, oy, w, h, (c) => {
        if (left) {
          c.translate(100, 0);
          c.scale(-1, 1);
        }
        if (big) {
          c.translate(50, 94);
          c.scale(big, big);
          c.translate(-50, -94);
        }
        paint(c, pose, frame);
      });
      // the wisp is see-through, so an outline would show inside it
      return { image: kind === 'wisp' ? raw : finish(raw, px / 100), ox, oy };
    });
  }

  function frozenSprite(px, base, key) {
    return cached(`ice|${key}|${px}`, () => {
      const image = copy(base.image);
      const c = image.getContext('2d');
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(110,200,255,0.55)';
      c.fillRect(0, 0, image.width, image.height);
      const u = px / 100;
      c.setTransform(u, 0, 0, u, -base.ox * u, -base.oy * u);
      line(c, svg('M10 60L45 20M22 74L40 54M60 82L88 50'), 'rgba(255,255,255,0.6)', 5);
      return { image, ox: base.ox, oy: base.oy };
    });
  }

  function iceBlock(px) {
    return cached(`iceblock|${px}`, () => ({
      ox: -10,
      oy: 40,
      image: render(px, -10, 40, 120, 70, (c) => {
        for (const [x, w, h] of [[14, 12, 34], [28, 9, 20], [76, 10, 24], [89, 12, 38], [56, 9, 15]]) {
          const shard = poly(x - w, 95, x - w * 0.5, 95 - h * 0.75, x, 95 - h, x + w * 0.6, 95 - h * 0.6, x + w, 95);
          fill(c, shard, linear(c, x - w, 95 - h, x + w, 95, 'rgba(240,253,255,0.95)', 'rgba(120,205,255,0.75)', 'rgba(70,130,220,0.75)'));
          line(c, shard, 'rgba(235,252,255,0.95)', 2);
        }
      }),
    }));
  }

  function entity(ctx, kind, x, y, size, opts = {}) {
    const { facing = 'right', flash = false, frozen = false, alpha = 1, seed = 0, aura = null } = opts;
    const pose = opts.pose ?? 'idle';
    const left = facing === 'left' || facing === -1;
    const t = frozen ? 0 : (opts.t ?? 0) + seed * 1.37;
    const u = size / 100;
    const px = pixels(ctx, size);
    const before = ctx.globalAlpha;
    ctx.globalAlpha = before * alpha;

    const disguised = kind === 'mimic' && pose === 'disguised';
    let frame = 0;
    let dx = 0;
    let lift = 0; // how far off the ground
    let sx = 1;
    let sy = 1;
    const breathe = (speed, amount) => {
      const s = Math.sin(t * speed) * amount;
      sx = 1 - s * 0.7;
      sy = 1 + s;
    };
    switch (kind) {
      case 'slime':
        breathe(4.2, 0.075);
        break;
      case 'bat':
        frame = cycle(t * 11, 4);
        lift = 9 + Math.sin(t * 5) * 4;
        break;
      case 'wisp':
        frame = cycle(t * 8, 4);
        lift = 4 + Math.sin(t * 2.6) * 6;
        break;
      case 'spark':
        frame = cycle(t * 14, 2);
        if (pose === 'lit') breathe(17, 0.09);
        else lift = Math.abs(Math.sin(t * 6)) * 3;
        break;
      case 'ram':
        if (pose === 'charging') dx = Math.sin(t * 38) * 1.4;
        else breathe(2.6, 0.025);
        break;
      case 'mimic':
        if (disguised) breathe(1.6, Math.max(0, Math.sin(t * 0.8) - 0.85) * 0.2);
        else {
          lift = Math.abs(Math.sin(t * 7)) * 5;
          breathe(14, 0.035);
        }
        break;
      case 'king':
        if (pose === 'stunned') breathe(5, 0.035);
        else breathe(2, 0.025);
        break;
      case 'shield':
        breathe(2.6, 0.022);
        break;
      case 'mole':
        if (pose === 'dug') dx = Math.sin(t * 31) * 1.1 * Math.max(0, Math.sin(t * 2.3));
        else breathe(3.6, 0.035);
        break;
      case 'beetle':
        breathe(5.2, 0.022);
        break;
      case 'imp':
        frame = cycle(t * 10, 4);
        lift = pose === 'attack' ? 0 : Math.abs(Math.sin(t * 4.5)) * 5;
        breathe(9, 0.03);
        break;
      case 'bonecaller':
        breathe(1.8, 0.028);
        break;
      case 'bones':
        dx = Math.sin(t * 23) * 0.8 * Math.max(0, Math.sin(t * 1.9));
        breathe(3, 0.04);
        break;
      case 'brute':
        breathe(1.9, 0.032);
        break;
      case 'slimelet':
        breathe(7, 0.1);
        break;
      case 'queen':
        breathe(2.4, 0.055);
        break;
      case 'gaoler':
        breathe(1.7, 0.028);
        break;
      case 'moth':
        if (pose === 'stunned') breathe(5, 0.03);
        else {
          frame = cycle(t * 7, 4);
          lift = 9 - Math.sin((t * 7 * TAU) / 4) * 4;
        }
        break;
      case 'archer':
        if (pose !== 'aiming') breathe(3, 0.03);
        break;
      default:
        breathe(3.2, 0.032);
    }

    const cx = x + (50 + dx) * u;
    const feet = y + 92 * u;
    const reach = REACH[kind] ?? 36;
    const big = BIG[kind] ?? 1;
    const hero = HEROES.has(kind);
    const lamp = kind === 'hollow' ? '#5fc0ff' : '#ffb23c';
    /** Tile units, mirrored with the sprite, to canvas px. */
    const at = (ux, uy) => [x + (left ? 100 - ux : ux) * u, y + uy * u];
    /** The same for a point on the painting, which big kinds scale up about their feet. */
    const onBody = (ux, uy) => at(50 + (ux - 50) * big, 94 + (uy - 94) * big - lift);
    shadow(ctx, cx, feet, reach * u * (1 - lift / 60), 0.75);
    if (aura) elite(ctx, cx, feet, reach * u, aura, t);

    if (kind === 'wisp') light(ctx, cx, y + (55 - lift) * u, 72 * u, '#4fc8ff', 0.5 + 0.1 * Math.sin(t * 9));
    if (kind === 'king') light(ctx, cx, y + 45 * u, 130 * u, '#ff5a14', 0.3 + 0.08 * Math.sin(t * 3));
    if (hero) light(ctx, cx + (left ? -32 : 32) * u, y + 62 * u, 62 * u, lamp, 0.34 * flicker(t));
    const carried = pose !== 'dug' && Object.hasOwn(FOE_LIGHT, kind) ? FOE_LIGHT[kind] : null;
    if (carried) {
      const [color, ux, uy, radius, strength] = carried;
      const [lx, ly] = onBody(ux, uy);
      light(ctx, lx, ly, radius * u, color, (strength + 0.07 * Math.sin(t * 3.4)) * (pose === 'attack' ? 1.6 : pose === 'stunned' ? 0.5 : 1));
    }

    let sprite = mobSprite(px, kind, pose, frame, left);
    const key = `${kind}|${pose}|${frame}|${+left}`;
    if (frozen) sprite = frozenSprite(px, sprite, key);
    if (flash) {
      sprite = cached(`flash|${key}|${px}`, () => {
        const image = copy(sprite.image, '#fff');
        // twice, so that see-through sprites flash solid too
        image.getContext('2d').drawImage(image, 0, 0);
        return { image, ox: sprite.ox, oy: sprite.oy };
      });
    }

    ctx.save();
    ctx.translate(cx, feet - lift * u);
    ctx.scale(sx, sy);
    if (kind === 'wisp') ctx.globalAlpha *= 0.94;
    place(ctx, sprite.image, -50 * u, -92 * u, size, px, sprite.ox, sprite.oy);
    ctx.restore();

    if (frozen) {
      const ice = iceBlock(px);
      place(ctx, ice.image, x + 50 * u * (1 - big), y + 92 * u * (1 - big), size * big, px, ice.ox, ice.oy);
    }

    if (hero) {
      light(ctx, cx + (left ? -32 : 32) * u, y + (pose === 'attack' ? 48 : 70) * u, 27 * u, kind === 'hollow' ? '#7fd4ff' : '#ffc24a', 0.5 * flicker(t));
    } else if (kind === 'spark' && pose === 'lit') {
      light(ctx, cx, y + 58 * u, 70 * u, '#ff3b1f', 0.3 + 0.3 * Math.sin(t * 17));
    } else if (kind === 'archer' && pose === 'aiming') {
      light(ctx, x + (left ? 2 : 98) * u, y + 64 * u, 20 * u, '#ff5040', 0.55 + 0.4 * Math.sin(t * 10));
    } else if (kind === 'imp' && pose === 'attack') {
      light(ctx, ...onBody(52, 17), 40 * u, '#ffab2e', 0.5 + 0.2 * Math.sin(t * 13));
    } else if (kind === 'king') {
      for (let i = 0; i < 5; i++) {
        const rise = cycle((t * 0.5 + i * 0.21) * 1000, 1000) / 1000;
        ctx.fillStyle = `rgba(255,${150 + i * 20},60,${1 - rise})`;
        ctx.fillRect(x + (-10 + i * 29 + Math.sin(t * 2 + i) * 8) * u, y + (70 - rise * 110) * u, 4 * u, 4 * u);
      }
    }
    if (pose === 'stunned') {
      const [hx, hy] = onBody(...(HEADS[kind] ?? [54, 16]));
      const orbit = 28 * Math.sqrt(big);
      for (let i = 0; i < 3; i++) {
        const a = t * 4 + (i * TAU) / 3;
        const dizzy = cached(`dizzy|${px}`, () => render(px, -12, -12, 24, 24, (c) => {
          const s = star(0, 0, 10, 4.5, 5);
          line(c, s, INK, 3.5);
          fill(c, s, '#ffe35c');
        }));
        place(ctx, dizzy, hx + Math.cos(a) * orbit * u, hy + Math.sin(a) * 8 * u, size, px, -12, -12);
      }
    }
    ctx.globalAlpha = before;
  }

  function itemSprite(px, kind, state) {
    return cached(`i|${kind}|${state}|${px}`, () => {
      const paint = ITEM_PAINT[kind] ?? paintUnknown;
      return finish(render(px, -10, -10, 120, 120, (c) => paint(c, state)), px / 100);
    });
  }

  const FURNITURE = ['chest', 'shrine', 'cursed', 'barrel', 'brazier', 'decoy'];
  const SPARKLY = { hoard: '#ffd23f', gem: '#40e8ff', heart: '#ff4f7a', key: '#ffd23f', blink: '#b46aff', frost: '#7fdcff', potion: '#ff5ac8' };

  function item(ctx, kind, x, y, size, opts = {}) {
    const { state = '', seed = 0 } = opts;
    const t = (opts.t ?? 0) + seed * 1.37;
    const u = size / 100;
    const px = pixels(ctx, size);
    // furniture sits on the floor at full size; pickups are smaller and float
    const fixed = FURNITURE.includes(kind);
    const lift = fixed ? 0 : 5 + Math.sin(t * 2.6) * 4;
    const scale = fixed ? 0.96 : 0.76;
    shadow(ctx, x + 50 * u, y + (fixed ? 89 : 86) * u, (fixed ? 42 : 24 - lift) * u, 0.7);
    const color = SPARKLY[kind];
    if (color) light(ctx, x + 50 * u, y + (54 - lift) * u, 46 * u, color, 0.22 + 0.06 * Math.sin(t * 3));
    if (kind === 'shrine' && state !== 'spent') light(ctx, x + 50 * u, y + 26 * u, 66 * u, '#ffc23f', 0.4 * flicker(t));
    if (kind === 'chest' && state === 'open') light(ctx, x + 50 * u, y + 46 * u, 55 * u, '#ffc23f', 0.35);

    const inner = size * scale;
    const pivot = fixed ? 89 : 52;
    place(ctx, itemSprite(px, kind, state), x + 50 * u - 50 * u * scale, y + (pivot - lift) * u - pivot * u * scale, inner, px, -10, -10);

    const twinkle = cycle(t * 550, 1000) / 1000;
    if (color && twinkle < 0.35) {
      const r = Math.sin((twinkle / 0.35) * Math.PI) * 11 * u;
      const sx = x + 68 * u;
      const sy = y + (34 - lift) * u;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const d = i % 2 ? r * 0.22 : r;
        ctx.lineTo(sx + Math.cos(a) * d, sy + Math.sin(a) * d);
      }
      ctx.fill();
    }
  }

  function threat(ctx, x, y, size, t = 0) {
    const px = pixels(ctx, size);
    const base = cached(`threat|${px}`, () =>
      render(px, 0, 0, 100, 100, (c) => {
        fill(c, box(4, 4, 92, 92, 16), radial(c, 50, 50, 62, 'rgba(255,60,40,0.22)', 'rgba(255,45,40,0.4)', 'rgba(255,90,20,0.68)'));
        c.save();
        c.clip(box(4, 4, 92, 92, 16));
        for (let d = -80; d < 120; d += 32) line(c, svg(`M${d} 100L${d + 100} 0`), 'rgba(255,170,60,0.17)', 10);
        c.restore();
      }),
    );
    const frame = cached(`threatframe|${px}`, () =>
      render(px, 0, 0, 100, 100, (c) => {
        const corners = svg('M7 30V19Q7 7 19 7H30M70 7H81Q93 7 93 19V30M93 70V81Q93 93 81 93H70M30 93H19Q7 93 7 81V70');
        line(c, corners, '#2a0512', 13);
        line(c, corners, '#ff5530', 8);
        line(c, corners, '#ffd27a', 2.6);
      }),
    );
    const pulse = 0.5 + 0.5 * Math.sin(t * 6.5);
    const before = ctx.globalAlpha;
    ctx.globalAlpha = before * (0.68 + 0.32 * pulse);
    ctx.drawImage(base, x, y, size, size);
    ctx.globalAlpha = before;
    const inset = size * 0.045 * pulse;
    ctx.drawImage(frame, x + inset, y + inset, size - inset * 2, size - inset * 2);
  }

  /** Fire, oil, a ward or a burning foe's flames over a tile. */
  function overlay(ctx, kind, x, y, size, frame) {
    const px = pixels(ctx, size);
    ctx.drawImage(cached(`o|${kind}|${frame}|${px}`, () => render(px, 0, -20, 100, 120, (c) => OVERLAYS[kind](c, frame))), x, y - size * 0.2, size, size * 1.2);
  }

  /** A mob at tile scale, whatever its size in play, with the bounds of what was painted. */
  function portrait(px, kind) {
    return cached(`portrait|${kind}|${px}`, () => {
      const raw = render(px, -25, -30, 150, 135, (c) => MOBS[kind](c, 'idle', 1));
      const image = kind === 'wisp' ? raw : finish(raw, px / 100);
      const { data, width: w, height: h } = image.getContext('2d').getImageData(0, 0, image.width, image.height);
      let [x0, y0, x1, y1] = [w, h, 0, 0];
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          if (data[(j * w + i) * 4 + 3] < 40) continue;
          x0 = Math.min(x0, i);
          x1 = Math.max(x1, i + 1);
          y0 = Math.min(y0, j);
          y1 = Math.max(y1, j + 1);
        }
      }
      return { image, left: x0, top: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) };
    });
  }

  function icon(kind, sizePx) {
    const dpr = globalThis.devicePixelRatio || 1;
    const px = Math.round(sizePx * dpr);
    const canvas = makeCanvas(px, px);
    canvas.style.width = canvas.style.height = `${sizePx}px`;
    const c = canvas.getContext('2d');
    const boon = Object.hasOwn(BOONS, kind) ? BOONS[kind] : null;
    if (boon) {
      const [from, to, paint] = boon;
      c.drawImage(
        render(px, 0, 0, 100, 100, (b) => {
          form(b, oval(50, 50, 47), BRASS, 50, 50, 56, 2.5);
          fill(b, oval(50, 50, 40), radial(b, 42, 32, 62, from, to));
          line(b, oval(50, 50, 40), INK, 2.5);
          line(b, svg('M18 40Q24 18 48 15'), 'rgba(255,255,255,0.4)', 4);
        }),
        0,
        0,
      );
      const glyph = finish(render(px, 0, 0, 100, 100, paint), px / 100);
      c.drawImage(glyph, px * 0.13, px * 0.13, px * 0.74, px * 0.74);
    } else if (Object.hasOwn(MOBS, kind)) {
      const { image, left, top, width, height } = portrait(px, kind);
      // fill the icon, but never blow a small creature up past its size beside the others
      const k = Math.min((px * 0.96) / width, (px * 0.96) / height, 1);
      c.drawImage(image, left, top, width, height, (px - width * k) / 2, (px - height * k) / 2, width * k, height * k);
    } else {
      c.drawImage(itemSprite(px, kind, ''), -px / 10, -px / 10);
    }
    return canvas;
  }

  return { tile, entity, item, overlay, threat, glow, icon };
}
