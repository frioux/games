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
// art.entity(ctx, kind, x, y, size, { t, facing, pose, flash, frozen, alpha, seed })
//   kind:    hero | slime | bat | skeleton | archer | ram | wisp | spark | mimic | king
//   facing:  'right' (default) | 'left'
//   pose:    hero 'idle' 'attack' 'hurt';  slime, bat, skeleton, king 'idle' 'attack';
//            archer 'idle' 'aiming';  ram 'idle' 'charging' 'stunned';  wisp 'idle';
//            spark 'idle' 'lit';  mimic 'disguised' 'idle' 'attack'
//   flash:   white silhouette.  frozen: stops moving and ices over.
//   seed:    any number, so that two mobs of a kind do not bob in step.
//   Sprites overdraw the tile (king by much), so draw rows from top to bottom.
//
// art.item(ctx, kind, x, y, size, { t, state, seed })
//   kind:    gem | heart | key | chest | shrine | potion | bomb | knife | blink | frost
//   state:   chest: 'closed' (default) | 'open';  shrine: 'lit' (default) | 'spent'
//
// art.threat(ctx, x, y, size, t)                 telegraphed-attack warning over a tile
// art.glow(ctx, cx, cy, radius, t, color, power) flickering additive light
// art.icon(kind, sizePx)                         new <canvas> of an item, mob or boon
//   boons:   hearty edge thorns leech bright aegis lunge cleave bombbag magnet phoenix quick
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

const INK = '#170c24';
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- path and paint helpers

function path(build) {
  const p = new Path2D();
  build(p);
  return p;
}
const oval = (cx, cy, rx, ry = rx, rot = 0) => path((p) => p.ellipse(cx, cy, rx, ry, rot, 0, TAU));
const box = (x, y, w, h, r = 0) =>
  path((p) => {
    p.moveTo(x + r, y);
    p.arcTo(x + w, y, x + w, y + h, r);
    p.arcTo(x + w, y + h, x, y + h, r);
    p.arcTo(x, y + h, x, y, r);
    p.arcTo(x, y, x + w, y, r);
    p.closePath();
  });
const poly = (...n) =>
  path((p) => {
    p.moveTo(n[0], n[1]);
    for (let i = 2; i < n.length; i += 2) p.lineTo(n[i], n[i + 1]);
    p.closePath();
  });
const svg = (d) => new Path2D(d);

function fill(c, p, style) {
  c.fillStyle = style;
  c.fill(p);
}
function line(c, p, style, width) {
  c.strokeStyle = style;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.stroke(p);
}
function linear(c, x0, y0, x1, y1, ...colors) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
  return g;
}
function radial(c, cx, cy, r, ...colors) {
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
  colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
  return g;
}
/** A rounded form lit from the upper left, with a soft inner edge. */
function form(c, p, [light, base, dark], cx, cy, r, stroke = 2.4) {
  const g = c.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.05, cx, cy, r * 1.25);
  g.addColorStop(0, light);
  g.addColorStop(0.5, base);
  g.addColorStop(1, dark);
  fill(c, p, g);
  if (stroke) line(c, p, INK, stroke);
}
function gloss(c, cx, cy, rx, ry, alpha = 0.55, rot = -0.5) {
  fill(c, oval(cx, cy, rx, ry, rot), `rgba(255,255,255,${alpha})`);
}
function eye(c, cx, cy, rx, ry = rx * 1.25) {
  fill(c, oval(cx, cy, rx, ry), INK);
  fill(c, oval(cx + rx * 0.3, cy - ry * 0.38, rx * 0.42), '#fff');
  fill(c, oval(cx - rx * 0.35, cy + ry * 0.4, rx * 0.18), 'rgba(255,255,255,0.8)');
}
function glowDot(c, cx, cy, r, color) {
  fill(c, oval(cx, cy, r), radial(c, cx, cy, r, color, color + '00'));
}
function star(cx, cy, outer, inner, points = 4, rot = -Math.PI / 2) {
  const n = [];
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i * Math.PI) / points;
    const r = i % 2 ? inner : outer;
    n.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  return poly(...n);
}
/** Animation frame number; safe for the slightly negative t of a first rAF callback. */
const cycle = (v, n) => ((Math.floor(v) % n) + n) % n;
function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------- hero

const HOOD = ['#ff8f6b', '#e0475a', '#8a1d4c'];
const BRASS = ['#ffe9a3', '#e2a83a', '#8a5418'];

function lantern(c, x, y) {
  line(c, svg(`M${x - 6} ${y - 11}Q${x} ${y - 23} ${x + 6} ${y - 11}`), INK, 6);
  line(c, svg(`M${x - 6} ${y - 11}Q${x} ${y - 23} ${x + 6} ${y - 11}`), '#e2a83a', 2.8);
  form(c, box(x - 11, y - 7, 22, 22, 7), ['#ffffff', '#ffe27a', '#ff9b22'], x + 3, y + 7, 14);
  fill(c, svg(`M${x} ${y - 3}C${x + 7} ${y + 4} ${x + 5} ${y + 11} ${x} ${y + 11}C${x - 5} ${y + 11} ${x - 7} ${y + 4} ${x} ${y - 3}Z`), '#fffbe0');
  form(c, box(x - 13, y - 13, 26, 8, 3), BRASS, x, y - 9, 14, 2);
  form(c, box(x - 12, y + 13, 24, 7, 3), BRASS, x, y + 16, 13, 2);
}

function paintHero(c, pose) {
  const hurt = pose === 'hurt';
  const attack = pose === 'attack';
  // boots
  for (const bx of [37, 58]) form(c, oval(bx, 89, 10, 6.5), ['#9a6a55', '#5e3a3c', '#341d2b'], bx, 89, 10);
  // cloak
  form(c, svg('M31 54C24 66 17 78 17 86C28 93 40 89 48 91C58 93 72 92 80 86C79 74 73 62 66 54Z'), HOOD, 46, 68, 34);
  line(c, svg('M36 68Q34 78 29 86'), 'rgba(70,8,40,0.45)', 3);
  line(c, svg('M57 70Q59 80 64 87'), 'rgba(70,8,40,0.45)', 3);
  fill(c, svg('M42 62Q50 76 52 90L43 90Q45 76 42 62Z'), 'rgba(255,190,120,0.28)');
  // hood with its floppy tip
  form(c, svg('M22 46C18 22 33 9 51 9C70 9 82 24 80 43C79 58 68 67 50 67C35 67 24 60 22 49C16 50 9 46 5 38C13 41 18 38 22 34Z'), HOOD, 49, 36, 34);
  line(c, svg('M29 28Q38 14 55 14'), 'rgba(255,205,170,0.65)', 3.2);
  // face
  fill(c, oval(56, 43, 21, 19.5), '#3b0f30');
  form(c, oval(57, 46, 18, 16), ['#fff0dc', '#ffd2ae', '#d98a80'], 58, 46, 20, 0);
  fill(c, svg('M38 40Q43 24 60 24Q73 25 76 40Q64 32 53 35Q44 37 38 40Z'), '#3b0f30');
  if (hurt) {
    line(c, svg('M47 42l7 4l-7 4M73 42l-7 4l7 4'), INK, 3);
    line(c, svg('M55 57q4 -5 8 0'), INK, 2.6);
  } else {
    eye(c, 50.5, 45, 4.2, 5.6);
    eye(c, 67, 45, 4.2, 5.6);
    if (attack) line(c, svg('M45 37l9 3M73 37l-9 3'), INK, 2.6);
    line(c, svg(attack ? 'M55 55h8' : 'M56 54q3 3.4 7 0'), INK, 2.4);
  }
  fill(c, oval(44, 52, 4, 2.6), 'rgba(255,90,110,0.55)');
  fill(c, oval(73, 52, 3, 2.4), 'rgba(255,90,110,0.55)');
  // arm and lantern
  const lx = attack ? 86 : 82;
  const ly = attack ? 45 : 67;
  line(c, svg(`M60 66Q70 74 ${lx - 4} ${ly - 16}`), INK, 13);
  line(c, svg(`M60 66Q70 74 ${lx - 4} ${ly - 16}`), '#d23f57', 8.5);
  lantern(c, lx, ly);
  form(c, oval(lx - 4, ly - 14, 6, 6), ['#fff0dc', '#ffd2ae', '#d98a80'], lx - 4, ly - 14, 7);
}

// ---------------------------------------------------------------- mobs

function paintSlime(c, pose) {
  const attack = pose === 'attack';
  const body = svg(
    attack
      ? 'M14 88C8 62 22 16 52 16C82 16 92 62 86 88Q76 95 68 90Q58 96 50 90Q40 96 32 90Q22 95 14 88Z'
      : 'M9 85C7 60 24 30 50 30C76 30 93 60 91 85Q88 94 74 91Q62 96 50 92Q36 96 25 91Q11 94 9 85Z',
  );
  form(c, body, ['#efff9a', '#76dd4b', '#1d8a50'], 50, 62, 44);
  c.save();
  c.clip(body);
  fill(c, oval(50, 96, 34, 16), 'rgba(235,255,140,0.45)');
  c.restore();
  gloss(c, 30, attack ? 34 : 45, 11, 6, 0.75, -0.7);
  gloss(c, 22, attack ? 49 : 59, 3.5, 3, 0.7);
  fill(c, oval(75, 76, 4), 'rgba(240,255,190,0.55)');
  fill(c, oval(68, 83, 2.4), 'rgba(240,255,190,0.55)');
  const y = attack ? 48 : 63;
  eye(c, 42, y, 6, 7.5);
  eye(c, 66, y, 6, 7.5);
  if (attack) {
    fill(c, oval(54, y + 19, 10, 12), INK);
    fill(c, oval(54, y + 25, 6, 4.5), '#ff7d8f');
  } else {
    line(c, svg(`M49 ${y + 10}q5 6 11 0`), INK, 3);
  }
  fill(c, oval(33, y + 10, 5, 3), 'rgba(255,110,130,0.5)');
  fill(c, oval(76, y + 10, 5, 3), 'rgba(255,110,130,0.5)');
}

const BAT = ['#d6a8ff', '#8f5bd6', '#47267f'];

function paintBat(c, pose, frame) {
  const lift = [-19, -5, 15, -5][frame];
  for (const s of [-1, 1]) {
    c.save();
    c.translate(50 + s * 15, 50);
    c.scale(s, 1);
    const tip = lift * 1.15;
    const wing = svg(
      `M0 -4C10 ${-20 + tip * 0.5} 28 ${-22 + tip} 43 ${-8 + tip}` +
        `Q34 ${-4 + tip * 0.8} 34 ${10 + tip * 0.7}Q25 ${2 + tip * 0.5} 20 ${16 + tip * 0.4}Q13 ${8 + tip * 0.2} 2 12Z`,
    );
    form(c, wing, ['#b98af0', '#7343b8', '#3b1d6b'], 18, tip * 0.5, 30);
    line(c, svg(`M2 0Q18 ${-12 + tip * 0.6} 40 ${-8 + tip}M8 0Q22 ${-2 + tip * 0.5} 33 ${9 + tip * 0.7}`), 'rgba(40,12,80,0.5)', 2);
    c.restore();
  }
  for (const s of [-1, 1]) {
    form(c, poly(50 + s * 6, 34, 50 + s * 23, 12, 50 + s * 24, 42), BAT, 50 + s * 15, 28, 16);
    fill(c, poly(50 + s * 12, 33, 50 + s * 20, 21, 50 + s * 20, 37), '#ff9ec4');
  }
  form(c, oval(50, 51, 23, 22), BAT, 50, 51, 26);
  gloss(c, 40, 38, 7, 3.5, 0.45);
  for (const s of [-1, 1]) {
    fill(c, oval(50 + s * 10, 48, 7.5, 8), '#fff27a');
    fill(c, oval(50 + s * 9, 49, 3.4, 5.5), INK);
    fill(c, oval(50 + s * 9 + 1.5, 46, 1.8), '#fff');
    line(c, svg(`M${50 + s * 18} 37L${50 + s * 4} 42`), INK, 3.4);
  }
  const open = pose === 'attack';
  fill(c, svg(open ? 'M40 60Q50 59 60 60Q57 73 50 73Q43 73 40 60Z' : 'M42 61Q50 67 58 61Q50 64 42 61Z'), INK);
  fill(c, poly(43, 61, 49, 62, 46, 68), '#fff');
  fill(c, poly(51, 62, 57, 61, 54, 68), '#fff');
  for (const s of [-1, 1]) form(c, oval(50 + s * 8, 73, 4.5, 3.5), BAT, 50 + s * 8, 73, 5, 2);
}

const BONE = ['#fffdf0', '#e9dfc4', '#9d8a86'];

function paintSkeleton(c, pose) {
  const attack = pose === 'attack';
  for (const bx of [39, 59]) {
    line(c, svg(`M${bx} 74V88`), INK, 11);
    line(c, svg(`M${bx} 74V88`), BONE[1], 6.5);
    form(c, oval(bx + 2, 89, 8, 5), BONE, bx, 89, 9);
  }
  // ribs
  form(c, box(33, 57, 33, 21, 9), ['#6b5270', '#453050', '#2a1a38'], 49, 66, 20);
  line(c, svg('M49 60V78M38 63q11 5 22 0M39 70q10 5 20 0'), BONE[1], 4.2);
  // skull
  form(c, svg('M22 34C22 16 35 7 50 7C66 7 78 17 78 34C78 43 74 48 69 50L68 57Q68 62 62 62H40Q34 62 34 57L32 50C26 47 22 42 22 34Z'), BONE, 50, 32, 34);
  gloss(c, 37, 18, 8, 4.5, 0.85);
  for (const x of [41, 64]) {
    fill(c, oval(x, 37, 8.5, 9.5), '#2c1431');
    glowDot(c, x + 1, 38, 7, '#ffab33');
    fill(c, oval(x + 1, 38, 3), '#fff2b0');
  }
  if (attack) line(c, svg('M31 25L48 30M73 25L57 30'), INK, 3.6);
  fill(c, poly(53, 46, 49, 52, 57, 52), '#4a2c44');
  line(c, svg('M42 56H62M47 53v8M54 53v8'), INK, 2);
  line(c, svg('M68 14l-5 8l5 4'), '#9d8a86', 2.4);
  // round shield
  form(c, oval(27, 70, 14, 15), ['#c99968', '#8d5c3f', '#4d2b2b'], 27, 70, 17);
  line(c, oval(27, 70, 9.5, 10.5), '#c9cfe0', 3);
  form(c, oval(27, 70, 4), ['#fff', '#b9c2d8', '#636b8c'], 27, 70, 5, 1.5);
  // sword
  c.save();
  c.translate(74, 68);
  c.rotate(attack ? 0.85 : 0.2);
  form(c, poly(-5, -8, -5, -36, 0, -45, 5, -36, 5, -8), ['#ffffff', '#b9c6df', '#69739a'], 0, -26, 22);
  line(c, svg('M0 -38V-12'), 'rgba(90,100,140,0.6)', 1.6);
  fill(c, oval(2, -21, 2, 3), '#a5683f');
  form(c, box(-11, -10, 22, 7, 3), BRASS, 0, -7, 12, 2);
  form(c, box(-3.5, -4, 7, 14, 3), ['#a9714e', '#74452f', '#43231f'], 0, 3, 9, 2);
  c.restore();
  form(c, oval(74, 68, 6), BONE, 74, 68, 7);
}

const GOBLIN = ['#e8f58a', '#9fc443', '#4f7230'];
const LEATHER = ['#c58a58', '#8a5234', '#4c2829'];

function paintArcher(c, pose) {
  const aiming = pose === 'aiming';
  for (const bx of [36, 56]) form(c, oval(bx, 89, 9.5, 6), LEATHER, bx, 89, 10);
  // quiver
  c.save();
  c.translate(25, 58);
  c.rotate(-0.45);
  for (const x of [-4, 3]) {
    line(c, svg(`M${x} -12V-28`), '#e9d3a0', 2.5);
    form(c, poly(x - 4.5, -25, x, -33, x + 4.5, -25, x, -28), ['#ff9b8a', '#e0475a', '#8a1d4c'], x, -28, 6, 1.6);
  }
  form(c, box(-9, -16, 18, 36, 6), LEATHER, 0, 0, 20);
  c.restore();
  form(c, svg('M32 58Q28 76 27 83Q48 91 68 83Q66 68 62 58Z'), LEATHER, 46, 70, 24);
  line(c, svg('M30 77Q48 83 66 77'), '#e2a83a', 4);
  // ears, head, cap
  form(c, svg('M28 40Q12 36 3 22Q22 22 34 31Z'), GOBLIN, 20, 29, 18);
  form(c, svg('M70 40Q88 36 96 24Q78 21 66 31Z'), GOBLIN, 80, 29, 18);
  form(c, oval(50, 40, 23, 22), GOBLIN, 50, 40, 27);
  form(c, svg('M26 36C25 15 39 9 51 10Q60 2 72 6Q64 10 66 16C74 21 76 29 74 36Q51 23 26 36Z'), ['#b98a62', '#7a4a3c', '#43233a'], 50, 20, 25);
  if (aiming) {
    fill(c, oval(43, 42, 6, 7), '#fff6b0');
    eye(c, 45, 43, 3, 4);
    line(c, svg('M55 43q6 -4 12 0'), INK, 3.2);
  } else {
    for (const x of [44, 62]) {
      fill(c, oval(x, 41, 6.2, 7), '#fff6b0');
      eye(c, x + 1, 42, 3.4, 4.6);
    }
  }
  line(c, svg('M36 31L49 36M70 31L58 36'), INK, 3);
  fill(c, oval(54, 50, 5, 4), '#6f9433');
  fill(c, svg('M43 54Q53 62 64 53Q54 57 43 54Z'), INK);
  fill(c, poly(46, 55, 51, 56, 48, 60), '#fff');
  // bow
  const limb = svg(aiming ? 'M70 34Q100 62 70 90' : 'M74 36Q94 62 74 88');
  line(c, limb, INK, 10);
  line(c, limb, '#c9803f', 5.5);
  if (aiming) {
    line(c, svg('M70 34L47 64L70 90'), '#fff4da', 2);
    line(c, svg('M47 64H92'), INK, 6);
    line(c, svg('M47 64H92'), '#f0d9a4', 3);
    form(c, poly(88, 56, 104, 64, 88, 72, 92, 64), ['#fff', '#cfd8ee', '#6b7598'], 94, 64, 10, 2);
    fill(c, poly(47, 57, 57, 64, 47, 71, 51, 64), '#ff6470');
    form(c, oval(48, 66, 6.5), GOBLIN, 48, 66, 8);
  } else {
    line(c, svg('M74 36V88'), '#fff4da', 1.8);
    form(c, oval(38, 70, 6), GOBLIN, 38, 70, 7);
  }
  form(c, oval(83, 62, 7), GOBLIN, 83, 62, 8);
}

const HIDE = ['#eeb37a', '#b96f4b', '#673546'];
const HORN = ['#fffbe2', '#efd49a', '#a9744e'];

function paintRam(c, pose) {
  const charging = pose === 'charging';
  const stunned = pose === 'stunned';
  for (const bx of [24, 41, 62, 77]) form(c, box(bx - 7, 74, 14, 19, 5), ['#8a5a58', '#59333f', '#331b2b'], bx, 82, 11);
  form(c, oval(46, 62, 37, 27), HIDE, 46, 60, 42);
  // woolly ruff
  for (const [x, y, r] of [[24, 45, 11], [38, 38, 13], [55, 37, 13], [69, 45, 11]])
    form(c, oval(x, y, r), ['#fff0d2', '#e3bd8e', '#9a6a55'], x, y, r + 3, 2);
  c.save();
  if (charging) {
    c.translate(6, 9);
    c.translate(56, 58);
    c.rotate(0.16);
    c.translate(-56, -58);
  }
  form(c, svg('M34 46Q58 33 82 46Q86 66 72 82Q58 90 44 82Q30 66 34 46Z'), ['#f6c690', '#c67c52', '#7a3f46'], 58, 62, 30);
  form(c, oval(58, 77, 16, 11), ['#ffe0c0', '#e6ab8a', '#a5615c'], 58, 77, 18);
  fill(c, oval(52, 76, 3, 4, 0.4), INK);
  fill(c, oval(65, 76, 3, 4, -0.4), INK);
  if (stunned) {
    for (const x of [47, 70]) {
      line(c, svg(`M${x - 5} 55l10 10M${x + 5} 55l-10 10`), INK, 3.6);
    }
    fill(c, svg('M60 84q8 1 8 9q-7 3 -10 -4Z'), '#ff7d8f');
  } else {
    for (const x of [47, 70]) {
      if (charging) {
        glowDot(c, x, 60, 11, '#ff3a2a');
        fill(c, oval(x, 60, 5, 5), '#ffe066');
        fill(c, oval(x, 61, 2.4, 3.4), INK);
      } else {
        eye(c, x, 60, 4.6, 5.6);
      }
    }
    line(c, svg(charging ? 'M39 48L54 56M78 48L63 56' : 'M40 52L53 53M77 52L64 53'), INK, 3.8);
  }
  // curled horns
  for (const s of [-1, 1]) {
    c.save();
    c.translate(58, 0);
    c.scale(s, 1);
    form(c, svg('M8 44C16 24 46 24 44 50C43 68 24 70 22 56C22 48 31 46 33 54C38 46 32 36 22 40C16 43 14 48 12 52Z'), HORN, 30, 44, 24);
    line(c, svg('M22 31l4 10M34 32l-2 10M42 43l-9 5M41 58l-8 -5'), 'rgba(140,90,50,0.55)', 2);
    c.restore();
  }
  c.restore();
  if (charging) {
    line(c, svg('M-12 52H4M-18 66H2M-10 80H6'), 'rgba(255,240,220,0.8)', 4);
    for (const [x, y, r] of [[6, 91, 8], [-6, 93, 6]]) fill(c, oval(x, y, r), 'rgba(220,200,190,0.75)');
  }
}

function paintWisp(c, pose, frame) {
  const s = [0, 6, 1, -6][frame];
  const flame = svg(
    `M50 ${8 + Math.abs(s) * 0.6}C${54 + s} 22 ${72 + s} 24 ${74} 38Q${82 - s} 32 ${82 - s} 24C${92} 42 ${84} 52 ${83} 58` +
      `C${82} 76 ${68} 84 ${52} 84Q${40} ${86} ${30 - s} ${94}Q${34} 82 ${28} 76C${18} 68 ${14} 52 ${22 + s} 34` +
      `Q${23} 42 ${31} 43C${32} 28 ${48 - s} 24 50 ${8 + Math.abs(s) * 0.6}Z`,
  );
  c.globalAlpha = 0.85;
  form(c, flame, ['#ffffff', '#79e4ff', '#4a58d8'], 52, 58, 40, 0);
  c.globalAlpha = 1;
  line(c, flame, 'rgba(215,250,255,0.9)', 2.4);
  fill(c, oval(52, 57, 24, 22), radial(c, 52, 57, 26, '#ffffff', 'rgba(230,252,255,0.85)', 'rgba(190,240,255,0)'));
  fill(c, oval(43, 55, 5.5, 8), '#1d1a5c');
  fill(c, oval(63, 55, 5.5, 8), '#1d1a5c');
  fill(c, oval(45, 52, 2), '#fff');
  fill(c, oval(65, 52, 2), '#fff');
  fill(c, oval(53, 68, 4, 5), '#1d1a5c');
}

function paintSpark(c, pose, frame) {
  const lit = pose === 'lit';
  for (const bx of [36, 64]) form(c, oval(bx, 89, 11, 7), ['#ffc46b', '#e3742f', '#8a3324'], bx, 89, 11);
  const shell = lit ? ['#ffd0a0', '#e8473d', '#7c1636'] : ['#a7a5e0', '#55518c', '#241f48'];
  form(c, oval(50, 60, 30, 29), shell, 50, 60, 34);
  gloss(c, 36, 45, 9, 5.5, 0.65, -0.7);
  form(c, box(41, 25, 20, 13, 4), ['#e6e8f6', '#999fbd', '#4d5274'], 51, 30, 13);
  const fuse = svg('M51 27Q50 12 66 13Q73 14 75 8');
  line(c, fuse, INK, 7);
  line(c, fuse, '#e9c98a', 3.4);
  const flare = lit ? (frame ? 17 : 13) : 6;
  glowDot(c, 76, 7, flare + 5, '#ffb02e');
  fill(c, star(76, 7, flare, flare * 0.4, lit ? 6 : 4, frame * 0.5), lit ? '#ffe35c' : '#ffc04d');
  fill(c, oval(76, 7, flare * 0.3), '#fff');
  for (const x of [42, 63]) {
    fill(c, oval(x, 58, 8, 9), '#fff');
    fill(c, oval(x + 1, lit ? 58 : 60, lit ? 3 : 4.6, lit ? 3.6 : 5.8), INK);
    fill(c, oval(x + 2.6, 57, 1.7), '#fff');
  }
  if (lit) {
    fill(c, oval(53, 76, 9, 7), INK);
    line(c, svg('M32 46l15 4M73 46l-15 4'), INK, 3.6);
  } else {
    line(c, svg('M46 73q7 5 14 0'), INK, 3);
  }
}

const WOOD = ['#d9925a', '#9a5537', '#552a2b'];

function chestBands(c, y, h) {
  for (const x of [22, 70]) form(c, box(x, y, 9, h, 2), BRASS, x + 4, y + h / 2, h, 2);
}

function chestBase(c) {
  form(c, box(14, 56, 72, 33, 7), WOOD, 50, 66, 46);
  line(c, svg('M17 72H83'), 'rgba(60,20,25,0.55)', 2.5);
  chestBands(c, 56, 33);
  form(c, box(13, 54, 74, 8, 3), BRASS, 50, 57, 40, 2);
}

function chestLid(c) {
  form(c, svg('M14 56V45C14 27 30 24 50 24C70 24 86 27 86 45V56Q86 58 84 58H16Q14 58 14 56Z'), WOOD, 50, 40, 44);
  line(c, svg('M17 41Q50 33 83 41'), 'rgba(60,20,25,0.55)', 2.5);
  for (const x of [22, 70]) form(c, svg(`M${x} 57V${x < 50 ? 29 : 27}q4 -2 9 0V57Z`), BRASS, x + 4, 40, 24, 2);
  form(c, box(13, 52, 74, 7, 3), BRASS, 50, 54, 40, 2);
}

function paintChest(c, state) {
  if (state === 'open') {
    form(c, svg('M16 44L19 22C22 8 78 8 81 22L84 44Z'), ['#7c4334', '#59302f', '#321b27'], 50, 28, 40);
    line(c, svg('M19 23C22 10 78 10 81 23'), '#e2a83a', 5);
    fill(c, box(16, 42, 68, 18, 6), '#2a1020');
    fill(c, oval(50, 52, 33, 13), radial(c, 50, 52, 34, '#fffbd0', '#ffc02e', 'rgba(255,150,30,0)'));
    for (const [x, y, r] of [[31, 55, 7], [44, 52, 8], [58, 54, 8], [70, 56, 6]])
      form(c, oval(x, y, r, r * 0.7), BRASS, x, y, r, 1.6);
    chestBase(c);
    fill(c, star(68, 30, 9, 2.4), '#fff8c8');
    fill(c, star(33, 38, 6, 1.6), '#fff8c8');
  } else {
    chestBase(c);
    chestLid(c);
  }
  form(c, box(42, 50, 16, 19, 5), BRASS, 50, 58, 12);
  fill(c, oval(50, 58, 3.2), INK);
  fill(c, poly(48.5, 59, 51.5, 59, 53, 65, 47, 65), INK);
}

function paintMimic(c, pose) {
  if (pose === 'disguised') {
    paintChest(c, 'closed');
    // the only tell: one tooth
    form(c, poly(31, 57, 38, 57, 34.5, 64), ['#fff', '#fff', '#d8cbb8'], 34, 59, 6, 1.4);
    return;
  }
  const gape = pose === 'attack' ? 13 : 0;
  fill(c, box(16, 36 - gape, 68, 32 + gape, 8), '#3a0d26');
  chestBase(c);
  c.save();
  c.translate(0, -23 - gape);
  chestLid(c);
  for (let x = 17; x < 82; x += 13) form(c, poly(x, 58, x + 12, 58, x + 6, 72), ['#fff', '#fff6e2', '#c9b49c'], x + 6, 61, 10, 1.8);
  for (const x of [37, 64]) {
    fill(c, oval(x, 39, 9.5, 10), '#fff06a');
    line(c, oval(x, 39, 9.5, 10), INK, 2.4);
    fill(c, oval(x + 1, 40, 2.8, 7), INK);
    fill(c, oval(x + 3, 36, 2), '#fff');
  }
  line(c, svg('M24 26L45 33M77 26L56 33'), INK, 4.5);
  c.restore();
  for (let x = 17; x < 82; x += 13) form(c, poly(x, 58, x + 12, 58, x + 6, 46), ['#fff', '#fff6e2', '#c9b49c'], x + 6, 53, 10, 1.8);
  form(c, svg('M39 54Q56 48 66 57Q72 66 74 79Q75 91 64 89Q55 87 57 76Q58 66 50 65Q41 64 39 54Z'), ['#ffb0c0', '#f25a7c', '#a8224f'], 58, 66, 24);
  line(c, svg('M48 57Q64 60 65 81'), '#b8265a', 2.2);
}

const ROCK = ['#8a5a60', '#4f2f3d', '#251320'];

function lava(c, d, width = 3.2) {
  const p = svg(d);
  line(c, p, 'rgba(255,90,20,0.45)', width * 2.6);
  line(c, p, '#ff7a1f', width);
  line(c, p, '#ffe27a', width * 0.4);
}

function paintKing(c, pose) {
  const attack = pose === 'attack';
  for (const bx of [34, 66]) {
    form(c, box(bx - 11, 73, 22, 20, 7), ROCK, bx, 81, 17);
    lava(c, `M${bx - 7} 87l6 -3l7 4`, 2);
  }
  form(c, svg('M15 48Q20 30 50 30Q80 30 85 48L78 76Q68 86 50 86Q32 86 22 76Z'), ROCK, 50, 54, 44);
  lava(c, 'M28 64l10 6l-2 10M72 62l-9 9l4 9M50 74l-4 8l5 4');
  // head
  form(c, svg('M28 34Q30 20 50 20Q70 20 72 34L74 52Q70 68 50 70Q30 68 26 52Z'), ['#a26d6c', '#633a47', '#331a2a'], 50, 42, 32);
  fill(c, svg('M30 37L47 44L45 50Q34 52 31 45Z'), '#2a0d18');
  fill(c, svg('M70 37L53 44L55 50Q66 52 69 45Z'), '#2a0d18');
  for (const x of [39, 61]) {
    glowDot(c, x, 46, 11, '#ff9a1f');
    fill(c, oval(x, 46, 4.6, 3.6), '#fff4a8');
  }
  // molten mouth
  const mouth = svg(attack ? 'M34 53Q50 51 66 53Q63 70 50 70Q37 70 34 53Z' : 'M36 56Q50 54 64 56Q60 66 50 66Q40 66 36 56Z');
  fill(c, mouth, radial(c, 50, 64, 18, '#fff3a0', '#ff8a1f', '#c92a14'));
  line(c, mouth, INK, 2.4);
  for (const x of [42, 50, 58]) fill(c, poly(x - 4, 55, x + 4, 55, x, 61), '#3a1c28');
  // crown
  form(c, svg('M24 30L19 2L35 15L50 -6L65 15L81 2L76 30Q50 21 24 30Z'), BRASS, 50, 14, 38);
  line(c, svg('M26 25Q50 17 74 25'), '#fff0b0', 2);
  form(c, poly(50, 8, 57, 17, 50, 26, 43, 17), ['#ffb0b0', '#ff2e50', '#8a0a34'], 50, 17, 10, 2);
  for (const [x, y] of [[19, 2], [50, -6], [81, 2]]) form(c, oval(x, y, 4.5), BRASS, x, y, 6, 2);
  // pauldrons and fists
  for (const s of [-1, 1]) {
    c.save();
    c.translate(50, 0);
    c.scale(s, 1);
    form(c, poly(22, 43, 30, 30, 36, 40, 45, 36, 43, 56, 26, 58), ROCK, 32, 46, 18);
    lava(c, 'M28 50l7 -4l5 5', 1.8);
    const y = attack ? 30 : 70;
    form(c, svg(`M30 ${y - 10}Q44 ${y - 17} 52 ${y - 5}Q55 ${y + 8} 43 ${y + 13}Q30 ${y + 14} 27 ${y + 3}Z`), ROCK, 40, y, 18);
    lava(c, `M33 ${y - 1}l8 3l7 -3M38 ${y + 5}l3 5`, 2);
    c.restore();
  }
}

// ---------------------------------------------------------------- items

function paintGem(c) {
  const outline = poly(31, 24, 69, 24, 86, 43, 50, 84, 14, 43);
  fill(c, outline, '#22c9ee');
  fill(c, poly(31, 24, 50, 43, 14, 43), '#7df3ff');
  fill(c, poly(31, 24, 69, 24, 50, 43), '#d5fdff');
  fill(c, poly(69, 24, 86, 43, 50, 43), '#4bdcf6');
  fill(c, poly(14, 43, 33, 43, 50, 84), '#38c2ee');
  fill(c, poly(33, 43, 67, 43, 50, 84), '#86f0ff');
  fill(c, poly(67, 43, 86, 43, 50, 84), '#1679c4');
  line(c, svg('M14 43H86M31 24L50 43L69 24M33 43L50 84L67 43'), 'rgba(255,255,255,0.55)', 1.6);
  line(c, outline, INK, 3);
  fill(c, star(32, 34, 10, 2.2), '#fff');
}

function heartPath(cx, cy, k) {
  return svg(
    `M${cx} ${cy + 30 * k}C${cx - 16 * k} ${cy + 20 * k} ${cx - 36 * k} ${cy + 4 * k} ${cx - 36 * k} ${cy - 12 * k}` +
      `C${cx - 36 * k} ${cy - 34 * k} ${cx - 10 * k} ${cy - 37 * k} ${cx} ${cy - 17 * k}` +
      `C${cx + 10 * k} ${cy - 37 * k} ${cx + 36 * k} ${cy - 34 * k} ${cx + 36 * k} ${cy - 12 * k}` +
      `C${cx + 36 * k} ${cy + 4 * k} ${cx + 16 * k} ${cy + 20 * k} ${cx} ${cy + 30 * k}Z`,
  );
}
const RED = ['#ffb4c0', '#ff3d66', '#a10c3c'];

function paintHeart(c) {
  form(c, heartPath(50, 53, 1), RED, 50, 50, 40, 3);
  gloss(c, 30, 37, 9, 5.5, 0.75, -0.7);
  gloss(c, 23, 50, 3, 3, 0.6);
}

function paintKey(c) {
  c.save();
  c.translate(50, 52);
  c.rotate(-0.75);
  const shaft = path((p) => {
    p.addPath(box(-6, -6, 12, 46, 3));
    p.addPath(box(4, 20, 14, 8, 2));
    p.addPath(box(4, 32, 11, 8, 2));
  });
  line(c, shaft, INK, 5);
  fill(c, shaft, linear(c, -8, 0, 14, 0, '#fff0a8', '#ffc21f', '#b06d0c'));
  const bow = path((p) => {
    p.arc(0, -20, 19, 0, TAU);
    p.moveTo(8, -20);
    p.arc(0, -20, 8, 0, TAU, true);
  });
  line(c, bow, INK, 5);
  fill(c, bow, linear(c, -18, -38, 16, -4, '#fff6bd', '#ffc21f', '#a9650a'));
  line(c, svg('M-13 -25Q-9 -35 3 -35'), 'rgba(255,255,255,0.8)', 3);
  c.restore();
}

function paintShrine(c, state) {
  const lit = state !== 'spent';
  const stone = lit ? ['#e4deff', '#948cc4', '#47406f'] : ['#8c8a9c', '#5d5a70', '#322f44'];
  form(c, box(8, 80, 84, 13, 5), stone, 40, 84, 48);
  form(c, box(17, 62, 66, 21, 4), stone, 40, 66, 42);
  form(c, box(10, 54, 80, 12, 5), stone, 40, 56, 46);
  form(c, svg('M33 55H67V76L58 70L50 79L42 70L33 76Z'), lit ? ['#ff8f9c', '#d6365c', '#7c1644'] : ['#77748a', '#4a475c', '#262438'], 46, 62, 24, 2.2);
  line(c, svg('M34 59H66'), lit ? '#ffd23f' : '#77748a', 3);
  for (const x of [20, 80]) {
    form(c, box(x - 5, 40, 10, 16, 3), ['#fff8e6', '#e6d3ae', '#9c7c62'], x, 46, 11, 2);
    if (!lit) continue;
    glowDot(c, x, 32, 11, '#ffb02e');
    form(c, svg(`M${x} 24Q${x + 7} 35 ${x} 39Q${x - 7} 35 ${x} 24Z`), ['#ffffff', '#ffd23f', '#ff7a2a'], x, 34, 8, 1.6);
  }
  if (lit) {
    glowDot(c, 50, 25, 30, '#ffc93f');
    fill(c, poly(50, 2, 66, 24, 50, 47, 34, 24), '#ffc21f');
    fill(c, poly(50, 2, 34, 24, 50, 29), '#fff0a0');
    fill(c, poly(50, 2, 66, 24, 50, 29), '#ffd94a');
    fill(c, poly(66, 24, 50, 47, 50, 29), '#e8860f');
    line(c, svg('M34 24L50 29L66 24M50 2V47'), 'rgba(255,255,255,0.65)', 1.4);
    line(c, poly(50, 2, 66, 24, 50, 47, 34, 24), INK, 2.8);
    fill(c, star(43, 19, 7, 1.8), '#fff');
  } else {
    form(c, poly(38, 54, 43, 45, 51, 50, 57, 43, 63, 54), ['#77748a', '#4a475c', '#262438'], 50, 49, 14, 2);
  }
}

function paintPotion(c) {
  const glass = svg('M41 30V42C27 47 20 57 20 66C20 81 33 89 50 89C67 89 80 81 80 66C80 57 73 47 59 42V30Z');
  fill(c, glass, 'rgba(200,225,255,0.4)');
  c.save();
  c.clip(glass);
  fill(c, svg('M10 58Q30 50 50 58T90 57V95H10Z'), linear(c, 0, 52, 0, 90, '#ff8ad0', '#e0219a', '#7a0f78'));
  fill(c, oval(38, 72, 4), 'rgba(255,220,245,0.8)');
  fill(c, oval(58, 66, 2.6), 'rgba(255,220,245,0.8)');
  c.restore();
  line(c, glass, INK, 3.2);
  form(c, box(36, 26, 28, 8, 3), ['#fff', '#bcd6f6', '#6e86b8'], 50, 30, 16, 2.4);
  form(c, box(40, 13, 20, 15, 4), ['#e3b073', '#a9713f', '#62382a'], 50, 20, 13, 2.4);
  line(c, svg('M31 58Q26 68 32 78'), 'rgba(255,255,255,0.8)', 4.5);
}

function paintBomb(c) {
  form(c, oval(47, 61, 29, 28), ['#a6a9d6', '#474878', '#1b1936'], 47, 61, 34, 3);
  gloss(c, 35, 48, 9, 5.5, 0.7, -0.7);
  c.save();
  c.translate(63, 37);
  c.rotate(0.65);
  form(c, box(-10, -7, 20, 13, 3), ['#e6e8f6', '#999fbd', '#4d5274'], 0, 0, 13);
  c.restore();
  const fuse = svg('M68 31Q72 18 82 20');
  line(c, fuse, INK, 7);
  line(c, fuse, '#e9c98a', 3.4);
  glowDot(c, 82, 19, 17, '#ffb02e');
  fill(c, star(82, 19, 12, 4, 6), '#ffe35c');
  fill(c, oval(82, 19, 3.6), '#fff');
}

function paintKnife(c) {
  c.save();
  c.translate(50, 52);
  c.rotate(0.75);
  form(c, svg('M-10 6V-24Q-8 -38 4 -46Q13 -28 10 6Z'), ['#ffffff', '#bfccea', '#646e9c'], 0, -18, 28, 3);
  line(c, svg('M2 -36V0'), 'rgba(90,100,150,0.55)', 2);
  line(c, svg('M-5 -22Q-4 -32 1 -38'), '#fff', 2.6);
  form(c, box(-18, 4, 36, 10, 5), BRASS, 0, 9, 19, 2.6);
  form(c, box(-7, 13, 14, 25, 5), ['#c5764f', '#8a3f35', '#4c1f2c'], 0, 24, 15, 2.6);
  line(c, svg('M-6 20l12 4M-6 28l12 4'), '#e2a83a', 2.4);
  form(c, oval(0, 40, 8), BRASS, 0, 40, 9, 2.4);
  c.restore();
}

function paintBlink(c) {
  form(c, box(22, 22, 56, 60, 6), ['#fff8e0', '#f0d9a6', '#b88c60'], 50, 48, 46);
  for (const y of [20, 82]) {
    form(c, box(14, y - 8, 72, 15, 7.5), ['#ffe6b8', '#d9ac72', '#8c5c42'], 50, y - 2, 36);
    for (const x of [15, 85]) form(c, oval(x, y - 0.5, 5.5, 8), BRASS, x, y, 8, 2.2);
  }
  const swirl = svg('M50 52c4 -2 8 2 5 6c-5 5 -14 0 -13 -8c1 -10 15 -13 21 -5c8 10 0 25 -13 25c-15 0 -23 -16 -17 -29');
  line(c, swirl, 'rgba(190,110,255,0.4)', 11);
  line(c, swirl, '#7b2fe0', 5.5);
  line(c, swirl, '#dcb0ff', 1.8);
  fill(c, star(67, 34, 10, 2.5), '#b85cff');
}

function paintFrost(c) {
  glowDot(c, 50, 52, 46, '#8fe4ff');
  const flake = path((p) => {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      const at = (r, side = 0) => [50 + Math.cos(a) * r - Math.sin(a) * side, 52 + Math.sin(a) * r + Math.cos(a) * side];
      p.moveTo(50, 52);
      p.lineTo(...at(36));
      p.moveTo(...at(33, -9));
      p.lineTo(...at(23));
      p.lineTo(...at(33, 9));
    }
  });
  line(c, flake, INK, 11);
  line(c, flake, '#7fd6ff', 6.5);
  line(c, flake, '#f2fdff', 2.4);
  form(c, star(50, 52, 16, 12, 6), ['#ffffff', '#9fe6ff', '#3f8fdd'], 50, 52, 16, 2.4);
}

// ---------------------------------------------------------------- boons

const BOONS = {
  hearty: ['#ff8fa3', '#c41f55', (c) => {
    form(c, heartPath(50, 52, 0.82), RED, 50, 48, 34);
    fill(c, path((p) => { p.addPath(box(45, 36, 10, 30, 3)); p.addPath(box(35, 46, 30, 10, 3)); }), '#fff');
  }],
  edge: ['#8fb7ff', '#3550b8', (c) => {
    c.save();
    c.translate(50, 50);
    c.rotate(0.75);
    form(c, poly(-9, 10, -9, -26, 0, -40, 9, -26, 9, 10), ['#fff', '#cdd8f4', '#7b86b4'], 0, -12, 26);
    line(c, svg('M0 -30V6'), '#7b86b4', 2.4);
    form(c, box(-20, 9, 40, 9, 4), BRASS, 0, 13, 20);
    form(c, box(-5, 17, 10, 17, 3), WOOD, 0, 25, 11);
    form(c, oval(0, 36, 6.5), BRASS, 0, 36, 7);
    c.restore();
  }],
  thorns: ['#8fe67a', '#1f7a47', (c) => {
    form(c, star(50, 50, 38, 21, 9), ['#eaff9a', '#6fcb46', '#23683a'], 50, 50, 40);
    form(c, oval(50, 50, 17), ['#3f8f50', '#1f5a3c', '#10352c'], 50, 50, 18);
    fill(c, heartPath(50, 51, 0.34), '#ff6f8e');
  }],
  leech: ['#c98bff', '#5c1f9e', (c) => {
    form(c, svg('M50 14C62 34 76 46 76 62C76 77 64 87 50 87C36 87 24 77 24 62C24 46 38 34 50 14Z'), RED, 50, 58, 38);
    for (const s of [-1, 1]) form(c, svg(`M${50 + s * 17} 44Q${50 + s * 16} 62 ${50 + s * 8} 73Q${50 + s * 4} 57 ${50 + s * 4} 46Z`), ['#fff', '#fff6e2', '#cbb8a8'], 50 + s * 10, 54, 16);
  }],
  bright: ['#ffd76a', '#c4571a', (c) => {
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI + (i * Math.PI) / 8;
      if (i % 4 === 2) continue;
      line(c, svg(`M${50 + Math.cos(a) * 28} ${54 + Math.sin(a) * 28}L${50 + Math.cos(a) * 39} ${54 + Math.sin(a) * 39}`), '#fff6c0', 5);
    }
    c.save();
    c.translate(50, 54);
    c.scale(1.5, 1.5);
    lantern(c, 0, 0);
    c.restore();
  }],
  aegis: ['#7fe3ff', '#14609e', (c) => {
    form(c, svg('M50 14L80 24V48C80 68 66 81 50 88C34 81 20 68 20 48V24Z'), ['#ffffff', '#b8c6ea', '#56628f'], 50, 46, 42);
    form(c, svg('M50 24L70 31V48C70 62 61 72 50 77C39 72 30 62 30 48V31Z'), ['#9fd8ff', '#2f9bff', '#0b4a9a'], 50, 46, 30);
    form(c, star(50, 48, 15, 6.5, 5), BRASS, 50, 48, 16);
  }],
  lunge: ['#ffb36b', '#b0421f', (c) => {
    line(c, svg('M14 38H34M10 52H30M18 66H36'), '#fff1d0', 5);
    form(c, svg('M36 40H56V28L86 51L56 74V62H36Z'), ['#fff8c0', '#ffc21f', '#b86a0a'], 58, 48, 30);
  }],
  cleave: ['#ff9a7a', '#8f2340', (c) => {
    line(c, svg('M18 40Q30 10 66 16'), '#ffe9c8', 6);
    c.save();
    c.translate(52, 54);
    c.rotate(0.65);
    form(c, box(-4.5, -30, 9, 66, 4), WOOD, 0, 2, 30);
    form(c, svg('M3 -28Q22 -36 32 -44Q44 -18 32 6Q22 -2 3 -8Z'), ['#fff', '#c3cee8', '#636d98'], 22, -20, 28);
    form(c, svg('M-3 -26Q-16 -30 -20 -18Q-16 -8 -3 -10Z'), ['#fff', '#c3cee8', '#636d98'], -10, -18, 14);
    c.restore();
  }],
  bombbag: ['#d0a878', '#6a3d2a', (c) => {
    c.save();
    c.translate(12, -6);
    c.scale(0.75, 0.75);
    paintBomb(c);
    c.restore();
    form(c, svg('M32 46Q18 62 20 74Q22 88 50 88Q78 88 80 74Q82 62 68 46Z'), ['#e9bd85', '#b57a48', '#6b3e2e'], 50, 68, 34);
    line(c, svg('M31 49Q50 57 69 49'), '#7a2838', 6);
    fill(c, star(50, 71, 11, 4.6, 5), '#ffe08a');
  }],
  magnet: ['#9fd0ff', '#2d4fa8', (c) => {
    const u = svg('M22 24H40V54C40 68 60 68 60 54V24H78V55C78 92 22 92 22 55Z');
    form(c, u, RED, 50, 54, 40);
    for (const x of [22, 60]) form(c, box(x, 22, 18, 16, 2), ['#fff', '#d3dbee', '#8089ac'], x + 9, 30, 14);
    fill(c, star(50, 16, 10, 3), '#fff6b0');
  }],
  phoenix: ['#ffcf5c', '#a51d2c', (c) => {
    const flame = ['#fff6a8', '#ff9a1f', '#d12a1f'];
    for (const s of [-1, 1]) {
      form(c, svg(`M${50 + s * 6} 50C${50 + s * 16} 30 ${50 + s * 30} 30 ${50 + s * 40} 14C${50 + s * 40} 32 ${50 + s * 42} 36 ${50 + s * 34} 46Q${50 + s * 42} 46 ${50 + s * 42} 40C${50 + s * 40} 60 ${50 + s * 26} 66 ${50 + s * 8} 64Z`), flame, 50 + s * 24, 44, 28);
    }
    form(c, svg('M50 26C62 30 62 46 58 54Q66 70 56 88Q52 76 50 74Q48 76 44 88Q34 70 42 54C38 46 38 30 50 26Z'), flame, 50, 48, 30);
    eye(c, 46, 39, 2.6);
    eye(c, 55, 39, 2.6);
    fill(c, poly(47, 45, 54, 45, 50.5, 52), '#8a3324');
  }],
  quick: ['#7ff0c0', '#0f7a6a', (c) => {
    for (const s of [-1, 1]) form(c, svg(`M${50 + s * 8} 46Q${50 + s * 28} 24 ${50 + s * 42} 30Q${50 + s * 34} 36 ${50 + s * 38} 42Q${50 + s * 28} 44 ${50 + s * 30} 50Q${50 + s * 20} 52 ${50 + s * 8} 58Z`), ['#fff', '#e8f4ff', '#9fb4d8'], 50 + s * 24, 40, 22);
    form(c, poly(56, 12, 32, 54, 47, 54, 41, 89, 70, 42, 53, 42), ['#fffbd0', '#ffd23f', '#d67a0a'], 50, 46, 40);
  }],
};

function paintUnknown(c) {
  form(c, box(14, 14, 72, 72, 12), ['#ff9af0', '#ff2ad4', '#8a0a70'], 50, 50, 50, 3);
  line(c, svg('M38 40C38 26 62 26 62 40C62 50 50 49 50 60'), '#fff', 8);
  fill(c, oval(50, 74, 5), '#fff');
}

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

const MOBS = {
  hero: paintHero,
  slime: paintSlime,
  bat: paintBat,
  skeleton: paintSkeleton,
  archer: paintArcher,
  ram: paintRam,
  wisp: paintWisp,
  spark: paintSpark,
  mimic: paintMimic,
  king: paintKing,
};
const ITEM_PAINT = {
  gem: paintGem,
  heart: paintHeart,
  key: paintKey,
  chest: paintChest,
  shrine: paintShrine,
  potion: paintPotion,
  bomb: paintBomb,
  knife: paintKnife,
  blink: paintBlink,
  frost: paintFrost,
};

const makeCanvas = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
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
      const big = kind === 'king';
      const [ox, oy, w, h] = big ? [-40, -75, 180, 180] : [-30, -20, 160, 130];
      const raw = render(px, ox, oy, w, h, (c) => {
        if (left) {
          c.translate(100, 0);
          c.scale(-1, 1);
        }
        if (big) {
          c.translate(50, 94);
          c.scale(1.45, 1.45);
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
    const { facing = 'right', flash = false, frozen = false, alpha = 1, seed = 0 } = opts;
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
        breathe(2, 0.025);
        break;
      case 'archer':
        if (pose !== 'aiming') breathe(3, 0.03);
        break;
      default:
        breathe(3.2, 0.032);
    }

    const cx = x + (50 + dx) * u;
    const feet = y + 92 * u;
    const reach = kind === 'king' ? 62 : kind === 'bat' || kind === 'wisp' ? 24 : 36;
    shadow(ctx, cx, feet, reach * u * (1 - lift / 60), 0.75);

    if (kind === 'wisp') light(ctx, cx, y + (55 - lift) * u, 72 * u, '#4fc8ff', 0.5 + 0.1 * Math.sin(t * 9));
    if (kind === 'king') light(ctx, cx, y + 45 * u, 130 * u, '#ff5a14', 0.3 + 0.08 * Math.sin(t * 3));
    if (kind === 'hero') light(ctx, cx + (left ? -32 : 32) * u, y + 62 * u, 62 * u, '#ffb23c', 0.34 * flicker(t));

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
      place(ctx, ice.image, x, y, size, px, ice.ox, ice.oy);
    }

    if (kind === 'hero') {
      light(ctx, cx + (left ? -32 : 32) * u, y + (pose === 'attack' ? 48 : 70) * u, 27 * u, '#ffc24a', 0.5 * flicker(t));
    } else if (kind === 'ram' && pose === 'stunned') {
      for (let i = 0; i < 3; i++) {
        const a = t * 4 + (i * TAU) / 3;
        const dizzy = cached(`dizzy|${px}`, () => render(px, -12, -12, 24, 24, (c) => {
          const s = star(0, 0, 10, 4.5, 5);
          line(c, s, INK, 3.5);
          fill(c, s, '#ffe35c');
        }));
        place(ctx, dizzy, x + (58 + Math.cos(a) * 28) * u, y + (20 + Math.sin(a) * 8) * u, size, px, -12, -12);
      }
    } else if (kind === 'spark' && pose === 'lit') {
      light(ctx, cx, y + 58 * u, 70 * u, '#ff3b1f', 0.3 + 0.3 * Math.sin(t * 17));
    } else if (kind === 'archer' && pose === 'aiming') {
      light(ctx, x + (left ? 2 : 98) * u, y + 64 * u, 20 * u, '#ff5040', 0.55 + 0.4 * Math.sin(t * 10));
    } else if (kind === 'king') {
      for (let i = 0; i < 5; i++) {
        const rise = cycle((t * 0.5 + i * 0.21) * 1000, 1000) / 1000;
        ctx.fillStyle = `rgba(255,${150 + i * 20},60,${1 - rise})`;
        ctx.fillRect(x + (-10 + i * 29 + Math.sin(t * 2 + i) * 8) * u, y + (70 - rise * 110) * u, 4 * u, 4 * u);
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

  const SPARKLY = { gem: '#40e8ff', heart: '#ff4f7a', key: '#ffd23f', blink: '#b46aff', frost: '#7fdcff', potion: '#ff5ac8' };

  function item(ctx, kind, x, y, size, opts = {}) {
    const { state = '', seed = 0 } = opts;
    const t = (opts.t ?? 0) + seed * 1.37;
    const u = size / 100;
    const px = pixels(ctx, size);
    // furniture sits on the floor at full size; pickups are smaller and float
    const fixed = kind === 'chest' || kind === 'shrine';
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
      const sprite = mobSprite(px, kind, 'idle', 0, false);
      const k = kind === 'king' ? 0.56 : 0.86;
      c.translate(px * 0.5 * (1 - k), px * (0.95 - 0.92 * k));
      c.scale(k, k);
      c.drawImage(sprite.image, (sprite.ox * px) / 100, (sprite.oy * px) / 100);
    } else {
      c.drawImage(itemSprite(px, kind, ''), -px / 10, -px / 10);
    }
    return canvas;
  }

  return { tile, entity, item, threat, glow, icon };
}
