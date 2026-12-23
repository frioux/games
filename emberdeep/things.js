// Emberdeep: painters for pickups and furniture. Each is (c, state) on a 100-unit tile.
import {
  paintChest, INK, TAU, path, oval, box, poly, svg, fill, line, linear, radial, form, gloss, glowDot, star, rng, BRASS, RED, heartPath,
} from './paint.js';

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

export function paintBomb(c) {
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

// ---------------------------------------------------------------- flames

/** A tongue of flame standing on (x, y), w wide and h tall; `lean` pushes its tip sideways. */
function tongue(x, y, w, h, lean = 0) {
  const r = w / 2;
  return svg(
    `M${x} ${y}C${x - r * 1.3} ${y} ${x - r * 1.25} ${y - h * 0.34} ${x - r * 0.5} ${y - h * 0.55}` +
      `C${x - r * 0.1} ${y - h * 0.7} ${x + lean * 0.4} ${y - h * 0.8} ${x + lean} ${y - h}` +
      `C${x + lean * 0.5 + r * 0.25} ${y - h * 0.72} ${x + r * 1.35} ${y - h * 0.48} ${x + r * 1.1} ${y - h * 0.22}` +
      `C${x + r} ${y - h * 0.05} ${x + r * 0.6} ${y} ${x} ${y}Z`,
  );
}

/** A layered flame: red skirt, orange body, pale core. */
export function flame(c, x, y, w, h, lean = 0, stroke = 0) {
  const outer = tongue(x, y, w, h, lean);
  if (stroke) line(c, outer, INK, stroke * 2);
  fill(c, outer, linear(c, 0, y - h, 0, y, '#ff7a1f', '#ff4a1c', '#c81e2c'));
  fill(c, tongue(x, y - h * 0.02, w * 0.68, h * 0.7, lean * 0.6), linear(c, 0, y - h * 0.7, 0, y, '#ffb21f', '#ff8c1a'));
  fill(c, tongue(x, y - h * 0.04, w * 0.36, h * 0.4, lean * 0.3), '#fff3a0');
}

/** A bold skull about 2r wide, centred on (x, y). */
export function skullShape(c, x, y, r, stroke = r * 0.14) {
  const head = path((p) => {
    p.moveTo(x - r * 0.52, y + r * 0.55);
    p.bezierCurveTo(x - r * 1.35, y + r * 0.2, x - r * 1.1, y - r, x, y - r);
    p.bezierCurveTo(x + r * 1.1, y - r, x + r * 1.35, y + r * 0.2, x + r * 0.52, y + r * 0.55);
    p.lineTo(x + r * 0.5, y + r);
    p.lineTo(x - r * 0.5, y + r);
    p.closePath();
  });
  line(c, head, INK, stroke * 2);
  fill(c, head, linear(c, x, y - r, x, y + r, '#ffffff', '#fffdf0', '#d9cdbb'));
  for (const s of [-1, 1]) fill(c, oval(x + s * r * 0.42, y - r * 0.02, r * 0.29, r * 0.32), INK);
  fill(c, poly(x, y + r * 0.28, x + r * 0.15, y + r * 0.54, x - r * 0.15, y + r * 0.54), INK);
  for (const s of [-1, 1]) line(c, svg(`M${x + s * r * 0.17} ${y + r * 0.72}V${y + r}`), INK, r * 0.1);
}

// ---------------------------------------------------------------- furniture and markers

function paintBarrel(c) {
  const body = svg('M27 24C14 40 14 72 27 88Q50 97 73 88C86 72 86 40 73 24Z');
  form(c, body, ['#e08a58', '#a8452f', '#541d28'], 50, 54, 42, 3);
  c.save();
  c.clip(body);
  line(c, svg('M35 24Q27 56 35 93M50 26V95M65 24Q73 56 65 93'), 'rgba(50,10,20,0.45)', 2.4);
  for (const y of [34, 76]) {
    const hoop = svg(`M10 ${y - 4}Q50 ${y + 8} 90 ${y - 4}`);
    line(c, hoop, INK, 11);
    line(c, hoop, '#8d93b8', 7);
    line(c, svg(`M20 ${y - 1.5}Q36 ${y + 2.5} 46 ${y + 0.5}`), '#e4e8fb', 2.2);
  }
  c.restore();
  line(c, body, INK, 3);
  form(c, oval(50, 24, 23, 8), ['#c97a4c', '#7c3428', '#431a22'], 50, 24, 24, 3);
  const fuse = svg('M54 23Q56 8 70 10');
  line(c, fuse, INK, 7);
  line(c, fuse, '#f0d294', 3.4);
  glowDot(c, 71, 10, 13, '#ffb02e');
  fill(c, star(71, 10, 10, 3.4, 6), '#ffe35c');
  fill(c, oval(71, 10, 3), '#fff');
  flame(c, 50, 70, 27, 33, 4, 2.4);
}

function paintBrazier(c) {
  const legs = svg('M32 66L20 90M68 66L80 90M50 70V89');
  line(c, legs, INK, 11);
  line(c, legs, '#6a6488', 6);
  glowDot(c, 50, 42, 44, '#ff8a1f');
  flame(c, 32, 56, 24, 34, -5, 1.8);
  flame(c, 68, 56, 24, 30, 6, 1.8);
  flame(c, 50, 57, 34, 52, 4, 1.8);
  for (const [x, y, r] of [[28, 56, 9], [44, 54, 10], [60, 55, 10], [73, 57, 8]]) {
    form(c, oval(x, y, r, r * 0.75), ['#ffe27a', '#ff6a1a', '#7a1420'], x, y, r, 1.8);
  }
  form(c, svg('M14 57H86C84 72 70 79 50 79C30 79 16 72 14 57Z'), ['#a9a4c8', '#565072', '#24203a'], 50, 64, 40, 3);
  form(c, box(11, 54, 78, 8, 4), ['#c9c4e4', '#77709a', '#373250'], 50, 57, 40, 2.4);
}

function paintDecoy(c) {
  const stake = svg('M50 90V60');
  line(c, stake, INK, 12);
  line(c, stake, '#8a5537', 7);
  form(c, poly(36, 92, 42, 83, 58, 83, 64, 92), ['#8a5a60', '#4f2f3d', '#251320'], 50, 86, 16, 2.4);
  glowDot(c, 50, 43, 48, '#ff6fc0');
  const handle = svg('M36 22Q50 -2 64 22');
  line(c, handle, INK, 8);
  line(c, handle, '#b9a6c8', 4);
  form(c, box(27, 24, 46, 40, 13), ['#ffffff', '#ffb4e4', '#c4479e'], 56, 52, 30, 3);
  form(c, box(24, 17, 52, 11, 4), ['#e9def4', '#a993bc', '#5c4a74'], 50, 22, 28, 2.6);
  form(c, box(26, 60, 48, 10, 4), ['#e9def4', '#a993bc', '#5c4a74'], 50, 65, 26, 2.6);
  // painted on: flat eyes and a wide grin
  for (const x of [40, 60]) fill(c, oval(x, 39, 4, 5.5), '#5a0d4a');
  line(c, svg('M36 49Q50 61 64 49'), '#5a0d4a', 4);
  line(c, svg('M36 49l-2 -3M64 49l2 -3'), '#5a0d4a', 3);
}

function paintHoard(c) {
  glowDot(c, 50, 60, 50, '#ffd23f');
  for (const [x, y] of [[20, 82], [38, 85], [62, 85], [80, 82], [29, 73], [72, 72], [50, 80], [42, 67], [60, 66]]) {
    form(c, oval(x, y, 13, 8), BRASS, x, y, 13, 2.2);
    line(c, oval(x, y - 0.5, 6, 3.2), 'rgba(138,84,24,0.6)', 1.6);
  }
  const jewel = (x, y, k, [light, base, dark]) => {
    const outline = poly(x - 9 * k, y - 11 * k, x + 9 * k, y - 11 * k, x + 17 * k, y - 2 * k, x, y + 17 * k, x - 17 * k, y - 2 * k);
    line(c, outline, INK, 5);
    fill(c, outline, base);
    fill(c, poly(x - 9 * k, y - 11 * k, x + 9 * k, y - 11 * k, x, y - 2 * k), light);
    fill(c, poly(x + 17 * k, y - 2 * k, x, y - 2 * k, x, y + 17 * k), dark);
  };
  jewel(29, 62, 0.85, ['#ffc0e4', '#ff4fa8', '#a8106a']);
  jewel(70, 60, 0.9, ['#d8ffb0', '#5fdc55', '#1d7a46']);
  jewel(50, 49, 1.35, ['#d5fdff', '#35d0f0', '#1679c4']);
  fill(c, star(41, 41, 11, 2.6), '#fff');
  fill(c, star(78, 36, 8, 2), '#fff8c8');
  fill(c, star(18, 52, 6, 1.6), '#fff8c8');
}

const HEX_WOOD = ['#7a4f9c', '#432560', '#180a28'];
const HEX_TRIM = ['#fffdf0', '#e9dfc4', '#9d8a86'];

function hexBase(c) {
  form(c, box(14, 56, 72, 33, 7), HEX_WOOD, 50, 66, 46);
  line(c, svg('M17 73H83'), 'rgba(10,0,25,0.6)', 2.5);
  for (const x of [20, 72]) form(c, box(x, 56, 8, 33, 2), HEX_TRIM, x + 4, 72, 33, 2);
  form(c, box(12, 84, 76, 7, 3), HEX_TRIM, 50, 87, 40, 2);
}

/** A row of fangs hanging from y (dir 1) or rising from it (dir -1). */
function fangs(c, y, dir, x0, x1, n, h) {
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * w;
    form(c, poly(x, y, x + w, y, x + w / 2, y + dir * h), HEX_TRIM, x + w / 2, y, h, 1.8);
  }
}

function paintCursed(c, state) {
  glowDot(c, 50, 58, 50, '#b0164f');
  if (state === 'open') {
    form(c, svg('M16 44L19 22C22 8 78 8 81 22L84 44Z'), ['#4c2a66', '#2a1442', '#12061e'], 50, 28, 40);
    line(c, svg('M19 23C22 10 78 10 81 23'), '#e9dfc4', 5);
    fill(c, box(16, 42, 68, 18, 6), '#160414');
    fill(c, oval(50, 52, 33, 13), radial(c, 50, 52, 34, '#ffd0d8', '#ff2a55', 'rgba(150,10,60,0)'));
    fangs(c, 43, 1, 18, 82, 7, 8);
    hexBase(c);
    fangs(c, 57, -1, 18, 82, 6, 9);
  } else {
    hexBase(c);
    form(c, svg('M14 56V45C14 27 30 24 50 24C70 24 86 27 86 45V56Q86 58 84 58H16Q14 58 14 56Z'), HEX_WOOD, 50, 40, 44);
    for (const x of [20, 72]) form(c, svg(`M${x} 57V${x < 50 ? 29 : 27}q4 -2 8 0V57Z`), HEX_TRIM, x + 4, 40, 24, 2);
    fangs(c, 54, 1, 15, 85, 7, 11);
    form(c, box(13, 50, 74, 7, 3), HEX_TRIM, 50, 52, 40, 2);
  }
  glowDot(c, 50, 68, 20, '#ff2a40');
  form(c, box(41, 58, 18, 19, 5), ['#ffb4c0', '#ff3d66', '#8a0a30'], 50, 66, 13, 2.6);
  fill(c, oval(50, 66, 3.4), '#2a0010');
  fill(c, poly(48.3, 67, 51.7, 67, 53, 73, 47, 73), '#2a0010');
}

function paintEmber(c) {
  glowDot(c, 50, 54, 48, '#ff8a1f');
  const outer = svg('M50 8C56 28 82 40 82 64C82 82 68 92 50 92C32 92 18 82 18 64C18 50 26 42 33 33C34 44 38 47 42 48C38 32 44 18 50 8Z');
  line(c, outer, INK, 7);
  fill(c, outer, linear(c, 0, 8, 0, 92, '#ffb21f', '#ff6a1a', '#d8262c'));
  fill(c, tongue(50, 87, 42, 48, 3), '#ffc21f');
  fill(c, tongue(50, 85, 24, 28, 2), '#fff8c8');
  gloss(c, 31, 62, 4, 7, 0.55, 0.4);
}

function paintDoom(c) {
  skullShape(c, 50, 49, 37, 5);
}

// ---------------------------------------------------------------- overlays: (c, frame) on a tile

function fireTile(c, frame) {
  const ph = (frame / 6) * TAU;
  fill(c, oval(50, 68, 60, 36), radial(c, 50, 68, 60, 'rgba(255,150,30,0.7)', 'rgba(255,80,20,0.4)', 'rgba(200,20,30,0)'));
  // [x, foot, width, height, phase]: back to front, feet and heights uneven so that rows do not show
  const tongues = [
    [27, 62, 22, 27, 0.3], [66, 56, 24, 28, 2.4], [88, 74, 21, 36, 4.1], [12, 83, 22, 37, 3.2],
    [45, 79, 32, 47, 1.1], [71, 90, 28, 37, 5.3], [27, 96, 25, 28, 4.6], [50, 99, 21, 22, 0.9], [91, 97, 17, 22, 2.0],
  ];
  for (const [x, y, w, h, off] of tongues) {
    const k = 0.82 + 0.24 * Math.sin(ph + off);
    flame(c, x, y, w * (1.08 - 0.08 * k), h * k, Math.sin(ph + off * 2) * 6);
  }
  for (const [x, off] of [[34, 0], [78, 2], [52, 4]]) {
    const rise = ((frame + off) % 6) / 6;
    fill(c, oval(x + Math.sin(ph + off) * 4, 46 - rise * 26, 2.8 * (1 - rise * 0.6)), '#ffd23f');
  }
}

function oilTile(c, variant) {
  const rand = rng(variant * 7 + 5);
  for (let i = 0; i < 4; i++) rand();
  // Flat along the middle of each side so that neighbours join. Each corner is a ragged bite of its own depth,
  // worked out for the top left and turned into place.
  const bites = [0, 1, 2, 3].map(() => [3 + rand() * 5, 3 + rand() * 5, rand()]);
  const turn = (q, x, y) => [[x, y], [100 - y, x], [100 - x, 100 - y], [y, 100 - x]][q].join(' ');
  const curve = (q) => {
    const [mx, my] = bites[q];
    return `C${turn(q, 2, 17)} ${turn(q, mx - 5, my + 5)} ${turn(q, mx, my)}S${turn(q, 17, 2)} ${turn(q, 24, 0)}`;
  };
  const pool = svg([0, 1, 2, 3].map((q) => `${q ? 'L' : 'M'}${turn(q, 0, 24)}${curve(q)}`).join('') + 'Z');
  fill(c, pool, '#140d10');
  for (let q = 0; q < 4; q++) {
    line(c, svg(`M${turn(q, 0, 24)}${curve(q)}`), 'rgba(226,150,70,0.35)', 3);
    const [mx, my, chance] = bites[q];
    if (chance < 0.5 || mx + my < 11) continue;
    const [x, y] = turn(q, mx * 0.35, my * 0.35).split(' ').map(Number);
    fill(c, oval(x, y, 3 + chance * 4, 2.5 + chance * 3), '#140d10');
  }
  c.save();
  c.clip(pool);
  const sheen = ['rgba(255,150,50,', 'rgba(70,150,160,', 'rgba(210,90,40,', 'rgba(255,200,90,'];
  for (let i = 0; i < 4; i++) {
    const x = 20 + rand() * 60;
    const y = 20 + rand() * 60;
    fill(c, oval(x, y, 34, 11, rand() * 0.6 - 0.3), radial(c, x, y, 32, `${sheen[(i + variant) % 4]}0.2)`, `${sheen[(i + variant) % 4]}0)`));
  }
  // the highlights sit somewhere else in every variant
  const [x, y, tilt] = [[34, 32, 0], [62, 58, 0.5], [60, 30, 0.9], [36, 64, -0.4]][variant % 4];
  c.translate(x, y);
  c.rotate(tilt);
  line(c, svg('M-13 7Q-8 -7 10 -6'), 'rgba(255,226,176,0.6)', 3);
  line(c, svg('M-4 20q14 3 24 -4'), 'rgba(255,190,110,0.35)', 2.4);
  c.restore();
}

function wardBubble(c, frame) {
  const ph = (frame / 4) * TAU;
  const rx = 44 + Math.sin(ph) * 1.6;
  const ry = 44 - Math.sin(ph) * 1.6;
  const shell = oval(50, 52, rx, ry);
  fill(c, shell, radial(c, 50, 52, 45, 'rgba(160,215,255,0)', 'rgba(150,210,255,0.08)', 'rgba(150,215,255,0.48)'));
  line(c, shell, 'rgba(60,120,220,0.55)', 5.5);
  line(c, shell, '#d8f4ff', 2.6);
  line(c, svg('M17 46Q20 22 42 15'), 'rgba(255,255,255,0.9)', 5);
  fill(c, oval(16.5, 56, 2.6), '#fff');
  line(c, svg('M81 66Q75 82 62 88'), 'rgba(255,255,255,0.5)', 3);
  const a = ph + 0.4;
  fill(c, star(50 + Math.cos(a) * rx, 52 + Math.sin(a) * ry, 8, 2), '#fff');
}

function burningTile(c, frame) {
  const ph = (frame / 6) * TAU;
  fill(c, oval(50, 89, 40, 10), radial(c, 50, 89, 40, 'rgba(255,140,30,0.7)', 'rgba(255,70,20,0)'));
  const tongues = [
    [14, 74, 17, 34, -5, 0], [86, 70, 17, 34, 5, 2.6], [22, 91, 22, 36, -4, 4.2],
    [78, 92, 22, 33, 4, 1.4], [42, 97, 15, 17, -2, 3.3], [61, 96, 16, 20, 2, 5.4],
  ];
  for (const [x, y, w, h, lean, off] of tongues) {
    flame(c, x, y, w, h * (0.8 + 0.28 * Math.sin(ph + off)), lean + Math.sin(ph + off * 2) * 4, 1.2);
  }
  for (const [x, off] of [[10, 1], [90, 4]]) {
    const rise = ((frame + off) % 6) / 6;
    fill(c, oval(x + Math.sin(ph + off) * 3, 44 - rise * 30, 2.8 * (1 - rise * 0.6)), '#ffd23f');
  }
}

export const OVERLAYS = { fire: fireTile, oil: oilTile, ward: wardBubble, burning: burningTile };

export const ITEM_PAINT = {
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
  barrel: paintBarrel,
  brazier: paintBrazier,
  decoy: paintDecoy,
  hoard: paintHoard,
  cursed: paintCursed,
  ember: paintEmber,
  doom: paintDoom,
};
