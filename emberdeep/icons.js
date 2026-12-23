// Emberdeep: painters for medallions (boons, skills, gates, elite affixes). Each is [inner colour, outer colour, (c) => glyph].
// Glyphs are drawn about three quarters the size of the medallion and outlined by art.js, so shapes are kept few and fat.
import { paintBomb, flame, skullShape } from './things.js';
import {
  path, oval, box, poly, svg, fill, line, form, eye, gloss, glowDot, star, INK, paintChest, BRASS, WOOD, RED, BONE,
  lantern, heartPath,
} from './paint.js';

// ---------------------------------------------------------------- grounds, one per family

const SHOVE = ['#e6bd86', '#6b3d22'];
const FIRE = ['#ff8f52', '#9c1a10'];
const BOMB = ['#8d8fc0', '#22204a'];
const KNIFE = ['#b4cede', '#2f4d66'];
const EMBER = ['#ffdc6e', '#b5630c'];
const SPEED = ['#94f7cc', '#0c7358'];
const GREED = ['#e3ec6c', '#2f6e22'];
const GUARD = ['#8fbcff', '#33369e'];
const CURSE = ['#2c1040', '#c4223c'];
const SKILL = ['#ffbe45', '#8c0d34'];

const STEEL = ['#ffffff', '#c3cee8', '#636d98'];
const IRON = ['#b9b8d8', '#62618a', '#2b2846'];
const FLAME = ['#fff6a8', '#ff9a1f', '#d12a1f'];
const GOLD = ['#fffbd0', '#ffd23f', '#c5720a'];
const CREAM = ['#ffffff', '#fff3d6', '#d8b98e'];

// ---------------------------------------------------------------- shapes

/** A fat stroke with an ink edge. */
function band(c, d, color, width) {
  const p = svg(d);
  line(c, p, INK, width + 5);
  line(c, p, color, width);
}
const shape = (c, d, tones, x, y, r) => form(c, svg(d), tones, x, y, r, 2.6);

function turned(c, x, y, angle, draw, k = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(k, k);
  draw();
  c.restore();
}

function coin(c, x, y, r) {
  form(c, oval(x, y, r), GOLD, x, y, r, 2.6);
  line(c, oval(x, y, r * 0.62), '#b8680c', r * 0.14);
}

/** A broad-bladed knife pointing up, centred on the guard. */
function dagger(c, blade = STEEL, grip = WOOD) {
  form(c, poly(-12, 2, -12, -30, 0, -48, 12, -30, 12, 2), blade, -3, -20, 28, 2.6);
  line(c, svg('M0 -34V-4'), 'rgba(80,80,130,0.5)', 3);
  form(c, box(-7, 6, 14, 24, 4), grip, 0, 18, 14, 2.4);
  form(c, box(-21, -1, 42, 11, 5), BRASS, 0, 4, 22, 2.4);
  form(c, oval(0, 34, 8), BRASS, 0, 34, 9, 2.4);
}

const drop = (x, y, k) =>
  `M${x} ${y - 24 * k}C${x + 8 * k} ${y - 9 * k} ${x + 17 * k} ${y - 2 * k} ${x + 17 * k} ${y + 9 * k}` +
  `C${x + 17 * k} ${y + 30 * k} ${x - 17 * k} ${y + 30 * k} ${x - 17 * k} ${y + 9 * k}` +
  `C${x - 17 * k} ${y - 2 * k} ${x - 8 * k} ${y - 9 * k} ${x} ${y - 24 * k}Z`;

// ---------------------------------------------------------------- boons

export const BOONS = {
  // shove
  boots: [...SHOVE, (c) => {
    shape(c, 'M28 10H58V46Q62 56 80 58Q90 62 90 76V78H24Q28 46 28 10Z', ['#c98a62', '#7d4330', '#3d1c22'], 48, 46, 44);
    shape(c, 'M67 57Q90 60 90 78H64Z', STEEL, 76, 68, 18);
    form(c, box(20, 75, 72, 14, 5), IRON, 50, 82, 38);
    form(c, box(24, 8, 38, 13, 5), BRASS, 43, 14, 20);
    form(c, box(28, 40, 32, 10, 3), BRASS, 44, 45, 17, 2);
  }],
  crusher: [...SHOVE, (c) => {
    turned(c, 50, 50, 0.7, () => {
      form(c, box(-7, -8, 14, 56, 5), WOOD, 0, 20, 30);
      form(c, box(-32, -38, 64, 36, 7), IRON, -6, -24, 36);
      for (const x of [-32, 20]) form(c, box(x, -41, 12, 42, 3), STEEL, x + 4, -24, 22);
    });
  }],
  aftershock: [...SHOVE, (c) => {
    line(c, oval(50, 56, 36, 17), INK, 13);
    line(c, oval(50, 56, 36, 17), '#fff3d0', 7);
    for (const [x, y, r] of [[27, 33, 20], [74, 40, 17], [53, 75, 22]]) form(c, star(x, y, r, r * 0.46, 5), GOLD, x, y, r);
  }],
  longfall: [...SHOVE, (c) => {
    form(c, oval(50, 72, 42, 19), ['#c59a78', '#8a5a45', '#4a2a26'], 50, 72, 42, 3);
    fill(c, oval(50, 72, 31, 12), '#10061a');
    shape(c, 'M38 8H62V40H76L50 74L24 40H38Z', CREAM, 50, 34, 34);
  }],
  hothands: [...SHOVE, (c) => {
    shape(c, 'M30 90L27 66Q12 54 15 44Q22 38 32 52V20Q38 12 44 20V44V14Q50 6 56 14V44V18Q62 10 68 18V48V28Q74 21 80 28V64Q80 76 72 82L70 90Z', ['#ff9a7a', '#e0393c', '#85102e'], 52, 52, 44);
    flame(c, 54, 74, 27, 36, 4, 2);
  }],
  domino: [...SHOVE, (c) => {
    const tile = (x, y, a, dots) => turned(c, x, y, a, () => {
      form(c, box(-15, -30, 30, 60, 6), CREAM, -4, -8, 38, 3);
      line(c, svg('M-11 0H11'), INK, 4);
      for (const [dx, dy] of dots) fill(c, oval(dx, dy, 5.5), INK);
    });
    tile(29, 57, 0.08, [[0, -15], [-5, 10], [5, 20]]);
    tile(66, 52, 0.62, [[-5, -20], [5, -10], [0, 15]]);
  }],

  // fire
  spread: [...FIRE, (c) => {
    flame(c, 23, 78, 30, 40, -8, 3);
    flame(c, 77, 78, 30, 40, 8, 3);
    flame(c, 50, 89, 46, 78, 5, 3);
  }],
  bellows: [...FIRE, (c) => {
    turned(c, 56, 44, 0.72, () => {
      band(c, 'M-8 -20L-23 -44M8 -20L23 -44', '#f0c078', 10);
      shape(c, 'M0 30C-38 22 -40 -28 -14 -28H14C40 -28 38 22 0 30Z', ['#e8b27a', '#9a5537', '#4c222a'], 0, -6, 38);
      line(c, svg('M-24 -6Q0 6 24 -6M-18 10Q0 20 18 10'), '#4c222a', 4);
      form(c, poly(-9, 27, 9, 27, 4, 50, -4, 50), BRASS, 0, 36, 13);
      form(c, oval(0, -13, 7), BRASS, 0, -13, 8, 2);
    });
    for (const [x, y, r] of [[21, 77, 10], [12, 91, 6.5], [35, 91, 6]]) form(c, oval(x, y, r), CREAM, x, y, r, 2);
  }],
  salamander: [...FIRE, (c) => {
    turned(c, 50, 50, 0.6, () => {
      const skin = ['#fff9b0', '#ffcf1f', '#b86a08'];
      const legs = 'M-8 -13L-26 -12L-32 -27M8 -13L24 -22L36 -16M-9 12L-27 14L-31 28M9 12L24 4L36 11';
      band(c, legs, '#ffcf1f', 8);
      shape(c, 'M-12 -6C-16 14 -8 20 -8 28C-8 44 14 52 28 40C36 32 36 20 30 16C30 30 16 38 8 30C4 24 14 14 12 -6Q10 -22 0 -22Q-10 -22 -12 -6Z', skin, -4, 4, 36);
      shape(c, 'M0 -48C16 -46 19 -28 9 -18Q0 -12 -9 -18C-19 -28 -16 -46 0 -48Z', skin, -3, -34, 20);
      for (const [x, y, r] of [[-3, -5, 6], [3, 11, 5], [1, 29, 4.5]]) fill(c, oval(x, y, r, r * 1.2), '#2a1430');
      for (const x of [-8, 8]) eye(c, x, -33, 4.5);
    });
  }],
  tinder: [...FIRE, (c) => {
    flame(c, 50, 55, 42, 52, 5, 2.6);
    for (const a of [-0.34, 0.34]) turned(c, 50, 68, a, () => {
      form(c, box(-40, -8, 80, 16, 7), ['#e6b27a', '#9a5a34', '#4c2420'], 0, -2, 40, 2.6);
    });
    form(c, box(40, 57, 20, 25, 4), CREAM, 50, 68, 16);
    line(c, svg('M41 66H59M41 74H59'), '#c22a3c', 3.5);
  }],
  pyre: [...FIRE, (c) => {
    flame(c, 50, 90, 78, 86, 6, 3);
    skullShape(c, 50, 62, 23, 3);
  }],

  // bombs
  bombbag: [...BOMB, (c) => {
    turned(c, 12, -6, 0, () => paintBomb(c), 0.75);
    shape(c, 'M32 46Q18 62 20 74Q22 88 50 88Q78 88 80 74Q82 62 68 46Z', ['#e9bd85', '#b57a48', '#6b3e2e'], 50, 68, 34);
    line(c, svg('M31 49Q50 57 69 49'), '#7a2838', 6);
    fill(c, star(50, 71, 11, 4.6, 5), '#ffe08a');
  }],
  slowburn: [...BOMB, (c) => {
    const glass = svg('M27 16H73C73 36 58 42 55 50C58 58 73 64 73 84H27C27 64 42 58 45 50C42 42 27 36 27 16Z');
    fill(c, glass, '#cfe6ff');
    c.save();
    c.clip(glass);
    flame(c, 50, 88, 46, 36, 3);
    fill(c, poly(30, 27, 70, 27, 50, 49), '#ff7a1f');
    c.restore();
    line(c, glass, INK, 3.4);
    for (const y of [8, 81]) form(c, box(19, y, 62, 12, 5), BRASS, 50, y + 5, 32);
  }],
  blastcoat: [...BOMB, (c) => {
    shape(c, 'M34 12L50 24L66 12L84 22L94 58L78 63L73 44L80 90H20L27 44L22 63L6 58L16 22Z', ['#f0b878', '#b5643a', '#5e2a2c'], 50, 46, 50);
    shape(c, 'M34 12L50 24L66 12L62 36L50 26L38 36Z', CREAM, 50, 24, 18);
    form(c, star(50, 60, 21, 10, 8), GOLD, 50, 60, 20);
    fill(c, oval(50, 60, 6.5), '#e0393c');
  }],
  powder: [...BOMB, (c) => {
    form(c, heartPath(47, 58, 0.98), ['#a6a9d6', '#474878', '#1b1936'], 42, 52, 40, 3);
    gloss(c, 28, 46, 8, 5, 0.7, -0.7);
    form(c, box(46, 30, 18, 14, 3), STEEL, 55, 37, 11);
    band(c, 'M57 30Q62 12 77 16', '#f0d294', 5);
    glowDot(c, 79, 17, 17, '#ffb02e');
    fill(c, star(79, 17, 13, 4.4, 6), '#ffe35c');
    fill(c, oval(79, 17, 4), '#fff');
    flame(c, 47, 74, 20, 26, 2);
  }],

  // knives
  belt: [...KNIFE, (c) => {
    for (const [x, a] of [[24, -0.12], [50, 0], [76, 0.12]]) turned(c, x, 56, a, () => {
      form(c, box(-7, -34, 14, 30, 4), ['#f0c088', '#b4562e', '#641c24'], 0, -20, 18);
      form(c, box(-11, -8, 22, 9, 3), BRASS, 0, -4, 12);
      form(c, oval(0, -38, 8), BRASS, 0, -38, 9);
      form(c, poly(-9, 20, 9, 20, 0, 40), STEEL, 0, 26, 12);
    });
    form(c, box(6, 52, 88, 24, 6), ['#a8765a', '#6a3b30', '#351820'], 50, 62, 46, 3);
    for (const x of [24, 50, 76]) line(c, svg(`M${x} 53V75`), '#e2a83a', 5);
  }],
  homing: [...KNIFE, (c) => {
    band(c, 'M66 16C94 28 94 70 64 82Q48 88 34 80', '#ffd23f', 9);
    shape(c, 'M45 63L18 70L40 94Z', GOLD, 32, 76, 18);
    turned(c, 40, 41, -0.65, () => dagger(c), 0.95);
  }],
  skewer: [...KNIFE, (c) => {
    turned(c, 50, 50, 0.86, () => {
      form(c, box(-4.5, -30, 9, 66, 3), STEEL, 0, 0, 30);
      form(c, poly(-12, -28, 0, -52, 12, -28), STEEL, -2, -36, 16);
      form(c, box(-15, 30, 30, 9, 4), BRASS, 0, 34, 16);
      form(c, box(-6, 38, 12, 16, 4), WOOD, 0, 46, 9);
      for (const [y, tones] of [[-12, ['#d8ff9a', '#63cc48', '#1f6a3a']], [15, RED]]) {
        form(c, oval(0, y, 22, 12), tones, -3, y - 2, 22, 2.6);
        line(c, svg(`M0 ${y - 12}V${y - 2}`), STEEL[1], 8);
        for (const s of [-1, 1]) fill(c, oval(s * 9, y + 1, 3.4), INK);
      }
    });
  }],
  hardthrow: [...KNIFE, (c) => {
    form(c, star(68, 40, 30, 14, 8), ['#fff', '#ffd23f', '#e8641a'], 68, 40, 30);
    band(c, 'M8 55H26M12 76H36M30 90H46', '#ffffff', 6);
    turned(c, 40, 61, 0.93, () => dagger(c), 0.92);
  }],

  // ember
  deepwick: [...EMBER, (c) => {
    glowDot(c, 50, 25, 30, '#fff8c0');
    shape(c, 'M30 48Q50 40 70 48V86Q50 94 30 86Z', CREAM, 46, 62, 34);
    shape(c, 'M30 48Q50 40 70 48Q69 62 62 56Q58 52 57 66Q55 74 50 66V56Q42 56 40 62Q33 64 30 48Z', ['#ffffff', '#ffdfa0', '#d8954a'], 48, 54, 26);
    flame(c, 50, 46, 30, 42, 4, 2.6);
    form(c, box(18, 83, 64, 11, 5), IRON, 50, 88, 34);
  }],
  slowmatch: [...EMBER, (c) => {
    const rope = 'M46 58C46 50 60 52 58 62C55 76 32 72 32 56C32 36 64 32 74 50C88 76 58 94 36 86C8 76 10 36 36 24Q52 17 66 24';
    band(c, rope, '#f2dcae', 10);
    c.setLineDash([3, 9]);
    line(c, svg(rope), '#a9744e', 9);
    c.setLineDash([]);
    glowDot(c, 72, 24, 26, '#ffffff');
    form(c, star(72, 24, 20, 8, 7), ['#fff', '#ff9a1f', '#d12a1f'], 72, 24, 20);
    fill(c, oval(72, 24, 5.5), '#fff6a8');
  }],
  thrift: [...EMBER, (c) => {
    band(c, 'M20 22C32 8 62 12 58 31Q55 46 36 47C58 47 66 62 58 76C48 92 24 88 18 76', '#fff8e6', 13);
    flame(c, 77, 90, 34, 50, 4, 3);
  }],
  brand: [...EMBER, (c) => {
    band(c, 'M16 88L52 52', '#62618a', 9);
    band(c, 'M14 90L28 76', '#9a5537', 13);
    glowDot(c, 66, 36, 40, '#ff3b1f');
    form(c, oval(65, 37, 27), ['#ffb070', '#e0312c', '#7c1020'], 65, 37, 28, 3);
    form(c, star(65, 37, 22, 9.5, 5), ['#ffffff', '#ffe35c', '#ff9a1f'], 65, 37, 22);
  }],
  showman: [...EMBER, (c) => {
    shape(c, 'M28 70L22 18Q50 8 78 18L72 70Z', ['#8a7ab8', '#3d2e68', '#1a1036'], 44, 36, 42);
    form(c, poly(26, 52, 74, 52, 73, 66, 27, 66), RED, 50, 58, 26);
    form(c, oval(50, 74, 43, 13), ['#8a7ab8', '#3d2e68', '#1a1036'], 44, 70, 44, 3);
    form(c, star(50, 37, 17, 7.5, 5), GOLD, 50, 37, 17);
  }],

  // speed
  quick: [...SPEED, (c) => {
    for (const s of [-1, 1]) shape(c, `M${50 + s * 8} 46Q${50 + s * 28} 24 ${50 + s * 42} 30Q${50 + s * 34} 36 ${50 + s * 38} 42Q${50 + s * 28} 44 ${50 + s * 30} 50Q${50 + s * 20} 52 ${50 + s * 8} 58Z`, ['#fff', '#e8f4ff', '#9fb4d8'], 50 + s * 24, 40, 22);
    shape(c, 'M56 12L32 54H47L41 89L70 42H53Z', GOLD, 50, 46, 40);
  }],
  unbroken: [...SPEED, (c) => {
    const loop = 'M50 50C64 28 90 28 90 50C90 72 64 72 50 50C36 28 10 28 10 50C10 72 36 72 50 50Z';
    band(c, loop, '#ffd23f', 14);
    line(c, svg('M18 42Q24 33 34 36M64 37Q76 31 82 42'), '#fffbd0', 5);
  }],
  lunge: [...SPEED, (c) => {
    band(c, 'M12 36H30M8 50H28M14 64H32', '#fff8e0', 6);
    shape(c, 'M36 38H56V22L92 50L56 78V62H36Z', GOLD, 58, 48, 34);
  }],
  cleave: [...SPEED, (c) => {
    band(c, 'M14 42Q28 8 68 14', '#ffffff', 7);
    turned(c, 52, 54, 0.65, () => {
      form(c, box(-5.5, -30, 11, 68, 4), WOOD, 0, 2, 30);
      shape(c, 'M3 -28Q22 -36 34 -46Q48 -18 34 8Q22 -2 3 -6Z', STEEL, 22, -20, 30);
      shape(c, 'M-3 -26Q-16 -30 -22 -18Q-16 -6 -3 -8Z', STEEL, -10, -18, 14);
    });
  }],
  trail: [...SPEED, (c) => {
    flame(c, 46, 93, 70, 90, -20, 3);
    const skin = ['#8a5a50', '#4c2830', '#22101c'];
    turned(c, 58, 54, 0.42, () => {
      shape(c, 'M-14 -8C-4 -17 16 -13 17 2C18 14 9 18 11 28C13 45 -13 45 -13 28C-13 14 -20 4 -14 -8Z', skin, -3, 4, 30);
      for (const [x, y, r] of [[-12, -23, 8], [3, -27, 6.5], [15, -20, 5.5], [23, -10, 5]]) form(c, oval(x, y, r), skin, x, y, r + 1, 2.6);
    }, 1.05);
  }],

  // greed
  gilded: [...GREED, (c) => {
    const stack = (x, top, n) => {
      for (let i = 0; i < n; i++) {
        const y = 80 - i * 13;
        form(c, svg(`M${x - 19} ${y - 6}V${y + 4}Q${x} ${y + 17} ${x + 19} ${y + 4}V${y - 6}Z`), BRASS, x, y, 22);
      }
      form(c, oval(x, top, 19, 9), GOLD, x, top, 20);
    };
    stack(32, 35, 4);
    stack(68, 61, 2);
    fill(c, star(72, 32, 16, 4), '#fff');
  }],
  goldedge: [...GREED, (c) => {
    turned(c, 46, 52, 0.75, () => {
      form(c, poly(-13, 10, -13, -30, 0, -48, 13, -30, 13, 10), GOLD, -3, -16, 30);
      line(c, svg('M0 -32V2'), '#c5720a', 3.5);
      form(c, box(-24, 8, 48, 11, 5), IRON, 0, 13, 24);
      form(c, box(-6, 18, 12, 18, 3), WOOD, 0, 27, 11);
      form(c, oval(0, 40, 8), RED, 0, 40, 9);
    });
    fill(c, star(78, 22, 17, 4), '#fff');
    coin(c, 73, 73, 17);
  }],
  blood: [...GREED, (c) => {
    coin(c, 44, 46, 34);
    shape(c, drop(66, 64, 1.05), RED, 62, 66, 22);
    gloss(c, 60, 66, 4, 7, 0.7, 0.3);
  }],
  haggle: [...GREED, (c) => {
    band(c, 'M27 27Q8 16 14 6', '#fff1d0', 4);
    shape(c, 'M16 18L52 16L90 56Q92 60 88 64L64 88Q60 92 56 88L18 50Z', ['#ff9a8a', '#e0393c', '#8a1030'], 46, 44, 46);
    fill(c, oval(29, 29, 6), INK);
    line(c, svg('M48 70L68 42'), '#fff8e6', 7);
    fill(c, oval(48, 48, 7), '#fff8e6');
    fill(c, oval(69, 65, 7), '#fff8e6');
  }],

  // guard
  hearty: [...GUARD, (c) => {
    form(c, heartPath(50, 52, 0.95), RED, 50, 48, 38);
    fill(c, path((p) => { p.addPath(box(44, 32, 12, 36, 3)); p.addPath(box(32, 44, 36, 12, 3)); }), '#fff');
  }],
  edge: [...GUARD, (c) => {
    turned(c, 50, 50, 0.75, () => {
      form(c, poly(-10, 10, -10, -28, 0, -44, 10, -28, 10, 10), STEEL, 0, -12, 26);
      line(c, svg('M0 -32V4'), '#ff9a1f', 4);
      form(c, box(-21, 9, 42, 10, 4), BRASS, 0, 13, 21);
      form(c, box(-6, 18, 12, 17, 3), WOOD, 0, 26, 11);
      form(c, oval(0, 39, 7.5), BRASS, 0, 39, 8);
    });
    flame(c, 22, 44, 24, 34, -3, 2);
  }],
  thorns: [...GUARD, (c) => {
    form(c, star(50, 50, 42, 25, 8), ['#eaff9a', '#6fcb46', '#23683a'], 50, 50, 44);
    form(c, oval(50, 50, 21), ['#3f8f50', '#1f5a3c', '#10352c'], 50, 50, 22);
    fill(c, heartPath(50, 51, 0.42), '#ff6f8e');
  }],
  leech: [...GUARD, (c) => {
    shape(c, drop(50, 58, 1.55), RED, 46, 58, 40);
    for (const s of [-1, 1]) shape(c, `M${50 + s * 20} 46Q${50 + s * 19} 64 ${50 + s * 10} 77Q${50 + s * 4} 60 ${50 + s * 4} 48Z`, BONE, 50 + s * 11, 56, 18);
  }],
  aegis: [...GUARD, (c) => {
    shape(c, 'M50 10L84 22V48C84 70 68 84 50 92C32 84 16 70 16 48V22Z', ['#ffffff', '#b8c6ea', '#56628f'], 50, 46, 46);
    shape(c, 'M50 21L73 30V48C73 63 63 74 50 80C37 74 27 63 27 48V30Z', ['#d8fbff', '#4fd0f0', '#1168a8'], 46, 42, 34);
    line(c, svg('M36 36L44 33M36 45L56 33'), '#fff', 5);
  }],
  phoenix: [...GUARD, (c) => {
    for (const s of [-1, 1]) {
      shape(c, `M${50 + s * 6} 50C${50 + s * 16} 30 ${50 + s * 30} 30 ${50 + s * 42} 12C${50 + s * 42} 30 ${50 + s * 44} 36 ${50 + s * 36} 46Q${50 + s * 44} 46 ${50 + s * 44} 40C${50 + s * 42} 60 ${50 + s * 26} 66 ${50 + s * 8} 64Z`, FLAME, 50 + s * 24, 44, 28);
    }
    shape(c, 'M50 24C63 28 63 46 58 54Q66 70 57 90Q52 76 50 74Q48 76 43 90Q34 70 42 54C37 46 37 28 50 24Z', FLAME, 50, 48, 30);
    eye(c, 45.5, 39, 3);
    eye(c, 55.5, 39, 3);
    fill(c, poly(46, 45, 55, 45, 50.5, 53), '#8a3324');
  }],

  // curses
  glass: [...CURSE, (c) => {
    shape(c, 'M50 6C56 28 84 40 84 64C84 82 68 92 50 92C32 92 16 82 16 64C16 50 24 40 32 30C33 42 37 46 42 46C38 30 44 16 50 6Z', ['#ffffff', '#9ff0ff', '#3f86d0'], 42, 56, 46);
    line(c, svg('M54 8L46 34L60 48L42 62L54 74L46 91M60 48L82 56M42 62L18 68'), INK, 4.5);
  }],
  hunger: [...CURSE, (c) => {
    const maw = svg('M8 40Q30 18 50 32Q70 18 92 40Q84 88 50 88Q16 88 8 40Z');
    fill(c, maw, '#2a0012');
    c.save();
    c.clip(maw);
    fill(c, oval(50, 86, 28, 20), '#ff6f8e');
    c.restore();
    line(c, maw, INK, 11);
    line(c, maw, '#ff3d55', 6);
    for (const [x, y, h] of [[18, 36, 20], [34, 31, 13], [52, 31, 13], [68, 36, 20]]) shape(c, `M${x} ${y}L${x + 14} ${y - 2}L${x + 7} ${y + h}Z`, BONE, x + 7, y + 6, 12);
    for (const [x, y] of [[26, 76], [43, 85], [60, 74]]) shape(c, `M${x} ${y}L${x + 7} ${y - 14}L${x + 14} ${y + 1}Z`, BONE, x + 7, y - 4, 10);
  }],
  greedy: [...CURSE, (c) => {
    for (const s of [-1, 1]) shape(c, `M${50 + s * 14} 34Q${50 + s * 44} 34 ${50 + s * 40} 6Q${50 + s * 52} 40 ${50 + s * 30} 54Z`, RED, 50 + s * 34, 30, 22);
    coin(c, 50, 58, 33);
    for (const s of [-1, 1]) fill(c, poly(50 + s * 22, 42, 50 + s * 5, 54, 50 + s * 18, 59), INK);
    fill(c, svg('M31 66Q50 74 69 66Q62 84 50 84Q38 84 31 66Z'), INK);
    fill(c, poly(39, 70, 45, 72, 42, 78), '#fff');
    fill(c, poly(61, 70, 55, 72, 58, 78), '#fff');
  }],
  pact: [...CURSE, (c) => {
    shape(c, 'M22 16H78V74H22Z', ['#fff8e0', '#eed8a8', '#a9805a'], 44, 36, 48);
    for (const y of [15, 76]) form(c, box(14, y - 8, 72, 15, 7.5), ['#ffe6b8', '#d9ac72', '#8c5c42'], 50, y - 2, 36);
    line(c, svg('M32 32H68M32 45H56'), '#6a3b4a', 5.5);
    shape(c, 'M62 68L58 92L68 85L76 93L76 68Z', RED, 67, 80, 14);
    form(c, star(67, 62, 20, 16, 9), RED, 64, 58, 20);
    fill(c, heartPath(67, 63, 0.26), '#4a0520');
  }],

  // ---------------------------------------------------------------- skills
  heave: [...SKILL, (c) => {
    band(c, 'M16 88C10 48 30 24 56 26', '#fff3d6', 12);
    shape(c, 'M46 10L76 30L44 48Z', CREAM, 56, 30, 20);
    shape(c, 'M54 84C54 68 63 52 74 52C85 52 94 68 94 84Q94 92 74 92Q54 92 54 84Z', ['#e8ff9a', '#7ed348', '#2a7a3a'], 68, 68, 26);
    for (const x of [66, 81]) eye(c, x, 74, 4);
  }],
  dash: [...SKILL, (c) => {
    for (const [x, tones] of [[6, ['#ffd23f', '#ff9a1f', '#d1641f']], [32, GOLD], [58, CREAM]]) {
      shape(c, `M${x} 18H${x + 16}L${x + 38} 50L${x + 16} 82H${x}L${x + 22} 50Z`, tones, x + 18, 44, 34);
    }
  }],
  bolt: [...SKILL, (c) => {
    turned(c, 50, 50, 0.8, () => {
      flame(c, 0, -2, 46, -52, 0);
      shape(c, 'M-26 -14C-26 -48 26 -48 26 -14C24 2 14 8 16 28Q6 18 4 12Q2 30 -4 48Q-6 26 -10 14Q-12 22 -22 30C-18 8 -26 0 -26 -14Z', FLAME, -4, -14, 36);
      fill(c, oval(0, -20, 13), '#fffbe0');
    });
  }],
  flare: [...SKILL, (c) => {
    form(c, star(50, 50, 47, 20, 8), GOLD, 50, 50, 47);
    form(c, oval(50, 50, 19), ['#ffffff', '#fff8c8', '#ffd23f'], 50, 50, 21);
  }],
  hook: [...SKILL, (c) => {
    for (const [x, y] of [[82, 14], [69, 26]]) {
      turned(c, x, y, 0.8, () => {
        line(c, oval(0, 0, 8, 12), INK, 10);
        line(c, oval(0, 0, 8, 12), '#d3dbee', 5);
      });
    }
    shape(c, 'M55 30L68 43Q62 50 58 56C70 78 52 94 36 90C18 86 12 68 16 48L30 60L28 66Q28 78 40 78Q52 76 44 62Q38 50 55 30Z', STEEL, 36, 62, 40);
  }],
  swap: [...SKILL, (c) => {
    for (const a of [0, Math.PI]) turned(c, 50, 50, a, () => {
      shape(c, 'M-37 -2C-37 -30 -10 -44 14 -32L20 -42L34 -10L0 -8L7 -19C-6 -27 -21 -19 -21 -2Z', a ? GOLD : CREAM, -10, -24, 36);
    });
  }],
  whirl: [...SKILL, (c) => {
    for (let i = 0; i < 3; i++) turned(c, 50, 50, (i * Math.PI * 2) / 3, () => {
      shape(c, 'M-6 -8C-14 -38 14 -52 40 -34C20 -34 12 -22 13 -4Z', STEEL, 6, -30, 28);
    }, 1.08);
    form(c, oval(50, 50, 15), GOLD, 50, 50, 16);
  }],
  lure: [...SKILL, (c) => {
    turned(c, 50, 54, 0, () => {
      band(c, 'M-16 -30Q0 -56 16 -30', '#e9def4', 5);
      form(c, box(-27, -26, 54, 52, 15), ['#ffffff', '#ffa8e0', '#b83a90'], 8, 8, 34, 3);
      form(c, box(-31, -33, 62, 13, 5), IRON, 0, -27, 32);
      form(c, box(-29, 24, 58, 13, 5), IRON, 0, 30, 30);
      for (const x of [-12, 12]) fill(c, oval(x, -7, 5, 7), '#4a0840');
      line(c, svg('M-17 7Q0 23 17 7'), '#4a0840', 5.5);
    });
  }],

  // ---------------------------------------------------------------- gates
  market: ['#7fe6cc', '#0d5c66', (c) => {
    for (const x of [16, 76]) form(c, box(x, 34, 9, 48, 2), WOOD, x + 4, 56, 24);
    form(c, box(10, 62, 80, 28, 5), ['#e9a86e', '#a8603a', '#5a2a2a'], 40, 70, 44);
    coin(c, 38, 55, 12);
    shape(c, 'M57 62C50 50 60 44 63 42H71C74 44 84 50 77 62Z', ['#ffb4c0', '#e0475a', '#8a1d4c'], 66, 52, 14);
    const awning = svg('M18 10H82L94 38Q86 48 78 38Q71 48 64 38Q57 48 50 38Q43 48 36 38Q29 48 22 38Q14 48 6 38Z');
    fill(c, awning, '#fff6e2');
    c.save();
    c.clip(awning);
    for (const x of [6, 39, 72]) fill(c, poly(x + 12, 8, x + 25, 8, x + 22, 52, x, 52), '#e0393c');
    c.restore();
    line(c, awning, INK, 3);
  }],
  hearth: ['#ffb968', '#70200f', (c) => {
    flame(c, 50, 72, 58, 68, 6, 3);
    for (const a of [-0.3, 0.3]) turned(c, 50, 78, a, () => {
      form(c, box(-40, -7.5, 80, 15, 7), ['#e6b27a', '#9a5a34', '#4c2420'], 0, -2, 40, 2.6);
      for (const x of [-35, 35]) fill(c, oval(x, 0, 3.5, 5), '#f5d49a');
    });
  }],
  forge: ['#b8c2d8', '#343850', (c) => {
    shape(c, 'M6 44Q14 62 36 62L40 70L28 78V88H76V78L64 70L66 62H88V44Z', ['#8f8cb0', '#46426a', '#1d1a34'], 46, 56, 46);
    form(c, box(26, 42, 66, 11, 3), STEEL, 54, 47, 34);
    turned(c, 46, 24, -0.5, () => {
      form(c, box(0, -4.5, 36, 9, 4), WOOD, 18, 0, 20);
      form(c, box(-14, -15, 22, 30, 5), IRON, -4, -4, 18);
    });
    fill(c, star(24, 34, 15, 4, 6), '#ffe35c');
    fill(c, star(72, 36, 8, 2.4), '#ffe35c');
  }],
  altar: ['#d9607c', '#3c0620', (c) => {
    shape(c, 'M24 68H76L82 90H18Z', ['#c9c0e0', '#8078a0', '#3e3658'], 44, 76, 34);
    form(c, box(10, 54, 80, 16, 5), ['#e4deff', '#948cc4', '#47406f'], 44, 58, 44);
    shape(c, 'M30 55H46V72Q42 82 38 72V66Q34 70 30 62Z', RED, 38, 64, 14);
    shape(c, drop(58, 28, 0.95), RED, 54, 30, 20);
    gloss(c, 52, 30, 3.5, 7, 0.75, 0.4);
  }],
  vault: ['#ffe58a', '#7c4c0c', (c) => turned(c, -3, -5, 0, () => paintChest(c, ''), 1.06)],
  skull: ['#b783e0', '#2e0b48', (c) => {
    for (const s of [-1, 1]) shape(c, `M${50 + s * 20} 46Q${50 + s * 46} 48 ${50 + s * 40} 12Q${50 + s * 56} 46 ${50 + s * 42} 62Q${50 + s * 32} 70 ${50 + s * 20} 62Z`, ['#fffbe2', '#efb04a', '#8a4a1e'], 50 + s * 36, 40, 28);
    skullShape(c, 50, 58, 31, 3);
    for (const s of [-1, 1]) fill(c, oval(50 + s * 13, 58, 4.5), '#ff3d55');
  }],

  // ---------------------------------------------------------------- elite affixes
  swift: ['#8ae8ff', '#1668a0', (c) => {
    shape(c, 'M92 14C60 10 24 24 8 46Q20 46 26 42Q14 56 16 66Q26 60 36 58Q28 70 32 80Q44 68 56 68Q80 58 92 14Z', ['#ffffff', '#e8f4ff', '#8fa8d8'], 50, 36, 46);
    line(c, svg('M26 42Q50 26 72 22M36 58Q54 42 74 36'), '#8fa8d8', 4.5);
    band(c, 'M54 82H86M66 93H80', '#ffffff', 5);
  }],
  burning: ['#ffd05a', '#b01c14', (c) => {
    flame(c, 50, 93, 76, 90, 7, 3);
    for (const s of [-1, 1]) fill(c, poly(50 + s * 24, 52, 50 + s * 6, 63, 50 + s * 19, 71), INK);
    line(c, svg('M36 81L43 76L50 81L57 76L64 81'), INK, 4.5);
  }],
  warded: ['#a8e4ff', '#264c9c', (c) => {
    form(c, oval(50, 50, 43), ['#f4fdff', '#8fd6ff', '#2a68c0'], 50, 50, 46, 3);
    const hex = poly(50, 25, 72, 37, 72, 63, 50, 75, 28, 63, 28, 37);
    line(c, hex, INK, 12);
    line(c, hex, '#fff', 7);
    line(c, svg('M17 40Q23 20 42 13'), '#fff', 6);
  }],
  volatile: ['#8c87b0', '#211c3a', (c) => {
    form(c, star(50, 50, 48, 27, 9), FLAME, 50, 50, 48);
    form(c, oval(50, 50, 23), ['#a6a9d6', '#474878', '#1b1936'], 45, 45, 26, 3);
    line(c, svg('M50 37V52'), '#fff6a8', 8);
    fill(c, oval(50, 63, 4.5), '#fff6a8');
  }],
  stout: ['#d8c0a0', '#54342a', (c) => {
    line(c, oval(50, 27, 17, 16), INK, 16);
    line(c, oval(50, 27, 17, 16), '#8d8bb0', 10);
    shape(c, 'M28 36H72L90 84Q92 92 82 92H18Q8 92 10 84Z', ['#a9a8c8', '#54527a', '#24213c'], 40, 56, 46);
    line(c, svg('M31 45L22 72'), 'rgba(255,255,255,0.6)', 5);
    form(c, star(52, 66, 16, 7, 5), GOLD, 52, 66, 16);
  }],
};
