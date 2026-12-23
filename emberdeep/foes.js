// Emberdeep: the hero and foe painters. Each is (c, pose, frame) on a 100-unit tile, feet at y = 92.
import {
  INK, oval, box, poly, svg, fill, line, linear, radial, form, gloss, eye, glowDot, star, BRASS, WOOD, ROCK, BONE, HORN, GOBLIN, LEATHER, HOOD, RED,
  lantern, chestBase, chestLid, paintChest, lava,
} from './paint.js';

// ---------------------------------------------------------------- heroes

const STEEL = ['#eef4ff', '#8e9cc0', '#464f74'];

const SKIN = ['#fff0dc', '#ffd2ae', '#d98a80'];
const HOOD_SHAPE = 'M22 46C18 22 33 9 51 9C70 9 82 24 80 43C79 58 68 67 50 67C35 67 24 60 22 49C16 50 9 46 5 38C13 41 18 38 22 34Z';
const CLOAK_SHAPE = 'M31 54C24 66 17 78 17 86C28 93 40 89 48 91C58 93 72 92 80 86C79 74 73 62 66 54Z';

// One body for every hero: a palette, plus small extras drawn behind the cloak, under the face and on top.
const LOOKS = {
  keeper: {
    hood: HOOD, sleeve: '#d23f57', fold: 'rgba(70,8,40,0.45)', sheen: 'rgba(255,205,170,0.65)', shade: '#3b0f30',
  },
  wick: {
    hood: ['#8dffd8', '#17b890', '#07605f'], sleeve: '#17a585', fold: 'rgba(0,45,50,0.5)', sheen: 'rgba(215,255,240,0.7)', shade: '#072e33', slim: 0.86,
    behind(c, attack) {
      const y = attack ? -6 : 0;
      form(c, svg(`M38 60Q22 ${56 + y} 12 ${62 + y}Q6 ${66 + y} -3 ${60 + y}L2 ${70 + y}L-4 ${78 + y}Q10 ${76 + y} 18 ${71 + y}Q28 ${68 + y} 40 70Z`), ['#fff2a8', '#ffc53d', '#b96a14'], 18, 66 + y, 24);
    },
    front(c) {
      form(c, box(32, 62, 36, 8, 4), ['#fff2a8', '#ffc53d', '#b96a14'], 50, 66, 20, 2);
      line(c, svg('M30 77Q48 83 68 77'), '#4c2829', 4.5);
      c.save();
      c.translate(36, 79);
      c.rotate(0.55);
      form(c, poly(-3.5, 3, 3.5, 3, 0, 18), ['#fff', '#b9c6df', '#69739a'], 0, 9, 10, 1.6);
      form(c, box(-7, -1, 14, 5, 2), BRASS, 0, 1, 8, 1.6);
      form(c, box(-3, -11, 6, 11, 2.5), LEATHER, 0, -6, 7, 1.6);
      c.restore();
    },
  },
  ash: {
    hood: ['#857c8c', '#453f52', '#1d1928'], sleeve: '#4c455c', fold: 'rgba(8,4,14,0.6)', sheen: 'rgba(255,170,100,0.55)', shade: '#1a0c16',
    front(c, attack) {
      // ember trim on hood and hem, soot on the cheeks, a flame on the hood tip
      line(c, svg('M36 67Q24 61 22 49Q18 38 24 27'), '#ff7a1f', 3.6);
      line(c, svg('M19 85Q30 90 48 88Q62 92 78 84'), '#ff7a1f', 4);
      line(c, svg('M22 85Q32 88 46 86'), '#ffd23f', 1.6);
      for (const [x, y, rx, ry] of [[43, 51, 6, 3.4], [71, 50, 4.5, 3], [62, 58, 3, 2]]) fill(c, oval(x, y, rx, ry, -0.3), 'rgba(70,40,50,0.55)');
      const h = attack ? 6 : 0;
      const flame = svg(`M7 40C-6 34 -3 20 6 ${12 - h}Q5 22 11 24Q11 16 18 ${8 - h}C18 22 24 26 19 35Q16 42 7 40Z`);
      form(c, flame, ['#fff6b0', '#ff9a1f', '#d9361a'], 9, 30, 18, 2);
      fill(c, oval(10, 33, 3.6, 6, -0.2), '#fff6c0');
    },
  },
  magpie: {
    hood: ['#7a86c8', '#262a4a', '#0d0d1e'], sleeve: '#eef0ff', fold: 'rgba(0,0,10,0.55)', sheen: 'rgba(90,210,255,0.85)', shade: '#141226',
    front(c) {
      // white bib and hood panel, blue sheen, a long feather and a gold coin pin
      form(c, svg('M36 66Q48 72 66 65Q70 78 68 90Q56 93 46 90Q38 80 36 66Z'), ['#ffffff', '#e6e9fb', '#9aa0c6'], 52, 76, 20, 2);
      form(c, svg('M27 45C24 29 33 17 47 14Q35 27 36 41Q37 54 45 64Q29 60 27 45Z'), ['#ffffff', '#e6e9fb', '#9aa0c6'], 34, 36, 24, 1.8);
      line(c, svg('M57 13Q72 18 76 34'), '#3fc4ff', 3.4);
      const feather = svg('M30 20C18 16 8 4 7 -8C20 -6 34 2 37 16Z');
      form(c, feather, ['#c8f4ff', '#2f8fe0', '#132a66'], 20, 6, 22, 2);
      line(c, svg('M11 -4Q24 6 34 17'), '#fff', 1.8);
      form(c, oval(54, 68, 6.5), BRASS, 54, 68, 8, 2);
      fill(c, star(54, 68, 3.6, 1.4), '#fff6c0');
    },
  },
  hollow: {
    hood: ['#fffdf2', '#ddd6c4', '#8d86a0'], sleeve: '#cfc8b8', fold: 'rgba(60,45,80,0.45)', sheen: 'rgba(255,255,255,0.9)', shade: '#0b0714',
    hollow: true,
    cloak: 'M31 54C24 66 17 78 13 90L24 84L28 93L38 86L46 94L54 86L63 93L68 85L80 92L76 80L84 85C80 72 74 62 66 54Z',
    front(c) {
      for (const d of ['M25 24l9 5l-3 6', 'M70 20l-4 9l6 4', 'M25 76l8 -3']) line(c, svg(d), 'rgba(80,60,100,0.6)', 2);
    },
  },
};

function blueLantern(c, x, y) {
  const handle = svg(`M${x - 6} ${y - 11}Q${x} ${y - 23} ${x + 6} ${y - 11}`);
  line(c, handle, INK, 6);
  line(c, handle, '#c9cfe6', 2.8);
  form(c, box(x - 11, y - 7, 22, 22, 7), ['#ffffff', '#8fe4ff', '#2a6ae0'], x + 3, y + 7, 14);
  fill(c, svg(`M${x} ${y - 4}C${x + 8} ${y + 4} ${x + 5} ${y + 11} ${x} ${y + 11}C${x - 5} ${y + 11} ${x - 7} ${y + 4} ${x} ${y - 4}Z`), '#f2fdff');
  form(c, box(x - 13, y - 13, 26, 8, 3), STEEL, x, y - 9, 14, 2);
  form(c, box(x - 12, y + 13, 24, 7, 3), STEEL, x, y + 16, 13, 2);
}

function paintHero(c, pose, look) {
  const hurt = pose === 'hurt';
  const attack = pose === 'attack';
  c.save();
  if (look.slim) {
    c.translate(50, 0);
    c.scale(look.slim, 1);
    c.translate(-50, 0);
  }
  // boots
  for (const bx of [37, 58]) form(c, oval(bx, 89, 10, 6.5), ['#9a6a55', '#5e3a3c', '#341d2b'], bx, 89, 10);
  look.behind?.(c, attack);
  // cloak
  form(c, svg(look.cloak ?? CLOAK_SHAPE), look.hood, 46, 68, 34);
  line(c, svg('M36 68Q34 78 29 86'), look.fold, 3);
  line(c, svg('M57 70Q59 80 64 87'), look.fold, 3);
  if (look === LOOKS.keeper) fill(c, svg('M42 62Q50 76 52 90L43 90Q45 76 42 62Z'), 'rgba(255,190,120,0.28)');
  // hood with its floppy tip
  form(c, svg(HOOD_SHAPE), look.hood, 49, 36, 34);
  line(c, svg('M29 28Q38 14 55 14'), look.sheen, 3.2);
  // face
  fill(c, oval(56, 43, 21, 19.5), look.shade);
  if (look.hollow) {
    for (const x of [49, 66]) {
      glowDot(c, x, 45, 11, '#5fc8ff');
      if (hurt) line(c, svg(`M${x - 5} 45h10`), '#e8fbff', 3);
      else {
        fill(c, oval(x, 45, attack ? 5 : 4, attack ? 3.6 : 5.2), '#d6f6ff');
        fill(c, oval(x + 1, 44, 2), '#fff');
      }
    }
  } else {
    form(c, oval(57, 46, 18, 16), SKIN, 58, 46, 20, 0);
    fill(c, svg('M38 40Q43 24 60 24Q73 25 76 40Q64 32 53 35Q44 37 38 40Z'), look.shade);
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
  }
  look.front?.(c, attack);
  // arm and lantern
  const lx = attack ? 86 : 82;
  const ly = attack ? 45 : 67;
  line(c, svg(`M60 66Q70 74 ${lx - 4} ${ly - 16}`), INK, 13);
  line(c, svg(`M60 66Q70 74 ${lx - 4} ${ly - 16}`), look.sleeve, 8.5);
  (look.hollow ? blueLantern : lantern)(c, lx, ly);
  form(c, oval(lx - 4, ly - 14, 6, 6), look.hollow ? BONE : SKIN, lx - 4, ly - 14, 7);
  c.restore();
}

const heroPainter = (name) => (c, pose) => paintHero(c, pose, LOOKS[name]);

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


function paintKing(c, pose) {
  const attack = pose === 'attack';
  const stunned = pose === 'stunned';
  for (const bx of [34, 66]) {
    form(c, box(bx - 11, 73, 22, 20, 7), ROCK, bx, 81, 17);
    lava(c, `M${bx - 7} 87l6 -3l7 4`, 2);
  }
  c.save();
  if (stunned) c.translate(0, 5);
  form(c, svg('M15 48Q20 30 50 30Q80 30 85 48L78 76Q68 86 50 86Q32 86 22 76Z'), ROCK, 50, 54, 44);
  lava(c, 'M28 64l10 6l-2 10M72 62l-9 9l4 9M50 74l-4 8l5 4');
  // head
  c.save();
  if (stunned) {
    c.translate(54, 68);
    c.rotate(0.14);
    c.translate(-50, -60);
  }
  form(c, svg('M28 34Q30 20 50 20Q70 20 72 34L74 52Q70 68 50 70Q30 68 26 52Z'), ['#a26d6c', '#633a47', '#331a2a'], 50, 42, 32);
  if (stunned) {
    // heavy lids, guttering eyes and a lolling, panting mouth
    for (const x of [39, 61]) {
      glowDot(c, x, 47, 8, '#c95a1f');
      line(c, svg(`M${x - 7} 44q7 7 14 0`), '#2a0d18', 4.5);
      line(c, svg(`M${x - 5} 47q5 4 10 0`), '#ffb060', 2.2);
    }
    const gasp = oval(50, 61, 11, 9);
    fill(c, gasp, radial(c, 50, 64, 12, '#e8781f', '#8a2414', '#3a0d14'));
    line(c, gasp, INK, 2.4);
    fill(c, svg('M45 66Q45 80 53 79Q60 77 56 66Z'), '#ff8a3a');
  } else {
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
  }
  // crown
  c.save();
  if (stunned) {
    c.translate(68, 30);
    c.rotate(0.42);
    c.translate(-56, -27);
  }
  form(c, svg('M24 30L19 2L35 15L50 -6L65 15L81 2L76 30Q50 21 24 30Z'), BRASS, 50, 14, 38);
  line(c, svg('M26 25Q50 17 74 25'), '#fff0b0', 2);
  form(c, poly(50, 8, 57, 17, 50, 26, 43, 17), ['#ffb0b0', '#ff2e50', '#8a0a34'], 50, 17, 10, 2);
  for (const [x, y] of [[19, 2], [50, -6], [81, 2]]) form(c, oval(x, y, 4.5), BRASS, x, y, 6, 2);
  c.restore();
  c.restore();
  c.restore();
  // pauldrons and fists
  for (const s of [-1, 1]) {
    c.save();
    c.translate(50, 0);
    c.scale(s, 1);
    form(c, poly(22, 43, 30, 30, 36, 40, 45, 36, 43, 56, 26, 58), ROCK, 32, 46, 18);
    lava(c, 'M28 50l7 -4l5 5', 1.8);
    const y = attack ? 30 : stunned ? 79 : 70;
    form(c, svg(`M30 ${y - 10}Q44 ${y - 17} 52 ${y - 5}Q55 ${y + 8} 43 ${y + 13}Q30 ${y + 14} 27 ${y + 3}Z`), ROCK, 40, y, 18);
    lava(c, `M33 ${y - 1}l8 3l7 -3M38 ${y + 5}l3 5`, 2);
    c.restore();
  }
  if (stunned) {
    for (const [x, y, r] of [[12, 22, 7], [3, 11, 4.5], [88, 26, 6], [97, 15, 3.5]]) form(c, oval(x, y, r), ['#ffffff', '#c9c2d8', '#7a7090'], x, y, r + 2, 1.6);
  }
}

// ---------------------------------------------------------------- small foes and rulers added later

const glint = (c, x, y, r, color, core = '#fff6c0') => {
  glowDot(c, x, y, r * 2.4, color);
  fill(c, oval(x, y, r), core);
};
const cross = (c, x, y, r, color = INK, width = 3.4) => line(c, svg(`M${x - r} ${y - r}l${r * 2} ${r * 2}M${x + r} ${y - r}l${-r * 2} ${r * 2}`), color, width);
/** A thick limb: ink underneath, colour on top. */
const limb = (c, d, color, width) => {
  const p = svg(d);
  line(c, p, INK, width + 4.5);
  line(c, p, color, width);
};

const GUARD = ['#8d86b8', '#554c7c', '#2a2347'];

function paintShield(c, pose) {
  const attack = pose === 'attack';
  for (const bx of [27, 47]) form(c, oval(bx, 89, 10, 6), LEATHER, bx, 89, 10);
  // mace arm, behind everything
  const mx = attack ? 14 : 13;
  const my = attack ? 21 : 74;
  limb(c, attack ? 'M30 62Q10 54 14 36' : 'M30 62Q18 66 14 74', GOBLIN[1], 7);
  limb(c, attack ? `M${mx} 38L${mx + 4} ${my}` : 'M14 74L8 86', WOOD[1], 4.5);
  const [hx, hy] = attack ? [mx + 4, my - 4] : [8, 86];
  form(c, star(hx, hy, attack ? 15 : 9, attack ? 9 : 6, 8), STEEL, hx, hy, attack ? 15 : 9, 2.2);
  form(c, oval(attack ? 14 : 14, attack ? 37 : 74, 6), GOBLIN, 14, attack ? 37 : 74, 7);
  form(c, box(22, 56, 36, 30, 10), GUARD, 36, 68, 26);
  // ear, head, helmet
  form(c, svg('M24 46Q10 44 0 32Q18 29 30 37Z'), GOBLIN, 16, 37, 16);
  form(c, oval(39, 44, 21, 19), GOBLIN, 39, 44, 24);
  if (attack) {
    for (const x of [33, 45]) glint(c, x, 43, 4.2, '#ff3a2a', '#ffe066');
    fill(c, svg('M28 52Q40 50 50 53Q46 66 38 65Q30 63 28 52Z'), INK);
    fill(c, poly(31, 53, 36, 53, 33, 58), '#fff');
  } else {
    for (const x of [33, 46]) eye(c, x, 45, 3.6, 4.4);
    line(c, svg('M33 56q7 -3 13 0'), INK, 2.6);
  }
  line(c, svg('M27 38L38 41M54 38L43 41'), INK, 3);
  form(c, svg('M16 38C16 6 62 6 62 36Q39 29 16 38Z'), STEEL, 38, 24, 26);
  form(c, poly(34, 16, 39, 1, 44, 16), BRASS, 39, 12, 9, 2);
  line(c, svg('M18 35Q39 27 60 33'), '#3a4264', 3);
  // the tower shield
  c.save();
  if (attack) {
    c.translate(72, 92);
    c.rotate(0.13);
    c.translate(-68, -92);
  }
  const door = svg('M46 90V42C46 14 96 14 96 42V90Q71 98 46 90Z');
  form(c, door, ['#f4f8ff', '#8b9bc4', '#3d466e'], 70, 56, 46, 3);
  const inner = svg('M53 85V43C53 24 89 24 89 43V85Q71 90 53 85Z');
  fill(c, inner, linear(c, 53, 28, 89, 90, '#c3cfee', '#7281ac', '#4a547e'));
  line(c, inner, '#39416a', 2.2);
  line(c, svg('M71 32V86'), '#dfe7ff', 3.5);
  form(c, oval(71, 57, 10.5), BRASS, 71, 57, 13, 2.4);
  fill(c, oval(71, 57, 3.4), INK);
  for (const [x, y] of [[50, 43], [50, 64], [50, 85], [92, 43], [92, 64], [92, 85], [71, 24]]) form(c, oval(x, y, 2.8), BRASS, x, y, 4, 1.4);
  line(c, svg('M55 42Q58 28 70 27'), 'rgba(255,255,255,0.85)', 3.6);
  line(c, svg('M80 68l6 8M84 66l4 5'), 'rgba(40,45,80,0.55)', 1.8);
  c.restore();
  form(c, oval(attack ? 49 : 45, 68, 4.5, 8), GOBLIN, 46, 68, 9, 2);
}

const MOLE = ['#a8745a', '#62402f', '#321c1b'];
const PAW = ['#fff1e6', '#f6c9b8', '#b9707a'];
const EARTH = ['#c08a5c', '#835238', '#48281f'];

/** A digging paw: a broad palm with four long claws fanned towards `aim` (radians). */
function paw(c, x, y, aim, s) {
  c.save();
  c.translate(x, y);
  c.rotate(aim);
  for (const [i, dy] of [-10, -3.5, 3.5, 10].entries()) {
    const reach = [17, 23, 23, 17][i];
    form(c, svg(`M4 ${dy - 3.6}Q${reach} ${dy - 4.6} ${reach + 5} ${dy + 4}Q${reach - 4} ${dy + 2} 4 ${dy + 3.6}Z`), ['#ffffff', '#fdf0d6', '#c9a58c'], reach / 2, dy, 12, 1.8);
  }
  form(c, oval(0, 0, s, s * 1.08), PAW, 0, 0, s + 3);
  c.restore();
}

function paintMole(c, pose) {
  const attack = pose === 'attack';
  if (pose === 'dug') {
    const mound = svg('M4 92Q10 78 22 76Q28 60 44 62Q52 54 64 63Q78 62 82 76Q94 80 97 92Q50 99 4 92Z');
    form(c, mound, EARTH, 48, 74, 46);
    for (const [x, y, r] of [[16, 86, 6], [84, 87, 7], [30, 70, 4.5], [72, 68, 4]]) form(c, oval(x, y, r, r * 0.8), EARTH, x, y, r + 1, 2);
    line(c, svg('M50 58L46 68L51 72M22 80L32 82L36 92M78 78L68 83L70 92M64 65L68 72'), '#2a1414', 2.8);
    fill(c, oval(52, 79, 22, 11), '#1c0b12');
    for (const x of [44, 61]) glint(c, x, 78, 3.8, '#ffb02e', '#fff0a0');
    for (const [x, d] of [[33, -1], [70, 1]]) {
      for (let i = 0; i < 3; i++) form(c, poly(x + i * 4.5 * d - 2.6, 92, x + i * 4.5 * d + 2.6, 92, x + i * 6 * d, 79 + i * 2), ['#fff', '#fdf0d6', '#c9a58c'], x, 86, 9, 1.6);
    }
    return;
  }
  for (const bx of [30, 58]) form(c, oval(bx, 89, 11, 6), PAW, bx, 89, 11);
  form(c, svg('M14 82C8 56 20 26 46 24C66 23 76 36 78 46Q88 50 94 55Q92 62 78 64C80 84 66 92 46 92C30 92 17 90 14 82Z'), MOLE, 46, 56, 46);
  line(c, svg('M40 26q2 -9 8 -10q-2 6 2 9M31 30q-3 -8 1 -11q1 6 6 7'), INK, 3);
  fill(c, svg('M36 66Q54 56 72 66Q70 88 52 89Q38 86 36 66Z'), 'rgba(255,205,170,0.22)');
  gloss(c, 30, 40, 10, 5, 0.35, -0.7);
  // snout and nose
  form(c, svg('M62 52Q76 46 90 52Q90 64 76 66Q64 66 62 52Z'), ['#ffd9cc', '#e9a596', '#a9646a'], 74, 55, 18, 2);
  form(c, oval(90, 54, 8.5, 7.5), ['#ffd0e0', '#ff6f9c', '#b0245c'], 90, 54, 10, 2.4);
  gloss(c, 87, 50, 2.8, 2, 0.8);
  for (const x of [50, 67]) {
    if (attack) glint(c, x, 43, 4.6, '#ff3a2a', '#ffe066');
    else eye(c, x, 43, 4.6, 5.4);
  }
  line(c, svg(attack ? 'M42 33L55 38M76 34L63 38' : 'M45 35l8 1M72 35l-8 1'), INK, 3);
  line(c, svg('M72 62l-12 6M76 65l-8 9'), 'rgba(255,240,230,0.8)', 1.4);
  if (attack) {
    fill(c, svg('M60 63Q72 68 82 64Q80 80 70 80Q62 78 60 63Z'), INK);
    for (const x of [66, 74]) form(c, poly(x - 4, 65, x + 3, 66, x - 1, 73), ['#fff', '#fff', '#d8cbb8'], x, 68, 5, 1.2);
    paw(c, 14, 40, -2.0, 13);
    paw(c, 85, 31, -1.05, 13);
    line(c, svg('M2 66l8 6M6 56l6 3'), 'rgba(255,240,220,0.7)', 3);
  } else {
    line(c, svg('M66 67q4 4 9 1'), INK, 2.4);
    paw(c, 24, 76, 1.95, 12);
    paw(c, 68, 79, 0.85, 14);
  }
}

const SHELL = ['#a890f0', '#40277e', '#130a30'];

function paintBeetle(c, pose) {
  const attack = pose === 'attack';
  // oil: a drip at the tail and a slick under it
  fill(c, oval(14, 93, 13, 4), '#0c0718');
  fill(c, oval(10, 92, 4.5, 1.4), 'rgba(170,140,255,0.8)');
  const leg = (d, x, y) => {
    limb(c, d, '#3b2766', 5);
    glint(c, x, y, attack ? 4 : 3, '#ffb020', '#ffd45a');
  };
  leg('M32 72L18 80L19 91', 18, 80);
  leg('M46 76L40 85L43 92', 40, 85);
  leg('M62 76L70 83L66 92', 70, 83);
  c.save();
  if (attack) {
    c.translate(30, 78);
    c.rotate(-0.25);
    c.translate(-30, -78);
  }
  const shell = svg('M9 66C8 40 24 25 45 25C68 25 80 45 76 66Q70 82 44 82Q14 82 9 66Z');
  form(c, shell, SHELL, 44, 52, 40, 2.8);
  line(c, svg('M46 27Q34 48 36 80'), '#ffab24', attack ? 4.5 : 2.8);
  line(c, svg('M46 27Q34 48 36 80'), '#fff0a0', attack ? 1.8 : 0.9);
  line(c, svg('M13 68Q40 80 73 68'), '#ffab24', 2.4);
  gloss(c, 27, 40, 11, 6.5, 0.85, -0.7);
  gloss(c, 18, 54, 3.5, 3, 0.7);
  gloss(c, 57, 38, 7, 3.5, 0.45, 0.6);
  // head
  for (const d of attack ? ['M72 48Q70 26 58 20', 'M84 48Q88 24 100 24'] : ['M72 50Q72 32 62 28', 'M84 50Q92 36 99 40']) limb(c, d, '#5a3ea0', 2.6);
  glint(c, attack ? 58 : 62, attack ? 20 : 28, 3, '#ffb020', '#ffd45a');
  glint(c, attack ? 100 : 99, attack ? 24 : 40, 3, '#ffb020', '#ffd45a');
  form(c, oval(77, 63, 18, 17), ['#8a70d0', '#33206a', '#140b32'], 77, 63, 21);
  for (const x of [72, 86]) {
    if (attack) glint(c, x, 59, 5.6, '#ff8a10', '#fff0a0');
    else {
      fill(c, oval(x, 59, 6, 7), '#ffd45a');
      eye(c, x + 1, 60, 3.6, 4.6);
    }
  }
  const jaw = attack ? 9 : 3;
  form(c, svg(`M70 74Q${66 - jaw} ${82 + jaw} ${77 - jaw} ${86 + jaw / 2}Q73 80 78 76Z`), HORN, 72, 80, 10, 1.8);
  form(c, svg(`M85 74Q${91 + jaw} ${80 + jaw} ${81 + jaw} ${86 + jaw / 2}Q84 80 79 76Z`), HORN, 84, 80, 10, 1.8);
  if (attack) fill(c, oval(78, 78, 5, 4), INK);
  c.restore();
  leg('M24 74L10 77L6 90', 10, 77);
  form(c, svg('M10 68C16 78 16 84 11 84C6 84 6 78 10 68Z'), ['#8a70d0', '#1c1034', '#05020c'], 11, 79, 8, 1.6);
  gloss(c, 9.5, 79, 1.5, 2, 0.9);
}

const IMP = ['#ffd27a', '#ff7a1f', '#a92710'];

function fireball(c, x, y, r, frame) {
  const s = [0, 3, -1, -3][frame] ?? 0;
  glowDot(c, x, y, r * 1.8, '#ff6a10');
  const f = svg(
    `M${x - r} ${y}C${x - r} ${y - r * 0.7} ${x - r * 0.5} ${y - r * 0.6} ${x - r * 0.6 + s} ${y - r * 1.45}` +
      `Q${x - r * 0.1} ${y - r * 0.9} ${x + s} ${y - r * 1.7}Q${x + r * 0.2} ${y - r} ${x + r * 0.8 + s} ${y - r * 1.25}` +
      `C${x + r * 0.7} ${y - r * 0.6} ${x + r} ${y - r * 0.5} ${x + r} ${y}C${x + r} ${y + r * 1.3} ${x - r} ${y + r * 1.3} ${x - r} ${y}Z`,
  );
  form(c, f, ['#fff6a0', '#ffa51f', '#e0341a'], x, y, r * 1.3, 2.4);
  fill(c, oval(x + 1, y + r * 0.15, r * 0.5), '#fff3b0');
  fill(c, oval(x + 2, y + r * 0.1, r * 0.24), '#fff');
}

function paintImp(c, pose, frame) {
  const attack = pose === 'attack';
  // tail with a flame tip
  limb(c, 'M42 82Q16 92 14 72Q13 64 19 60', IMP[1], 4.5);
  fireball(c, 20, 56, 6, frame);
  // stubby wings
  for (const s of [-1, 1]) form(c, svg(`M${50 + s * 12} 66Q${50 + s * 28} 46 ${50 + s * 36} 54Q${50 + s * 30} 58 ${50 + s * 32} 68Q${50 + s * 24} 64 ${50 + s * 14} 74Z`), ['#ff9a5a', '#c93a1c', '#6a1016'], 50 + s * 24, 62, 18, 2);
  for (const bx of [42, 60]) {
    limb(c, `M${bx} 80V88`, IMP[1], 7);
    form(c, oval(bx + 2, 90, 7.5, 4), ['#8a5a4a', '#55282a', '#2c1218'], bx, 90, 9, 2);
  }
  form(c, oval(51, 74, 15, 13), IMP, 51, 72, 18);
  fill(c, oval(54, 77, 8, 7), '#ffd36a');
  // ears, horns, head
  for (const s of [-1, 1]) {
    form(c, svg(`M${52 + s * 16} 50Q${52 + s * 32} 46 ${52 + s * 36} 36Q${52 + s * 24} 37 ${52 + s * 14} 42Z`), IMP, 52 + s * 24, 43, 14, 2);
    form(c, svg(`M${52 + s * 6} 38Q${52 + s * 8} 24 ${52 + s * 20} 21Q${52 + s * 16} 29 ${52 + s * 18} 41Z`), ['#8a5060', '#4a2232', '#1f0c18'], 52 + s * 12, 30, 12, 2);
  }
  form(c, oval(52, 52, 20, 18), IMP, 52, 52, 23);
  gloss(c, 42, 42, 6, 3.4, 0.6);
  for (const x of [46, 62]) {
    fill(c, oval(x, 51, 6, 6.5), '#fff27a');
    fill(c, oval(x + 1.2, 52, 2.6, 4.6), INK);
    fill(c, oval(x + 2.4, 49, 1.4), '#fff');
  }
  line(c, svg('M38 43L51 48M70 43L57 48'), INK, 3.2);
  if (attack) {
    fill(c, svg('M43 60Q54 58 65 60Q62 72 54 72Q46 71 43 60Z'), INK);
    fill(c, oval(54, 69, 5, 2.6), '#ffd23f');
    fill(c, poly(46, 61, 51, 61, 48.5, 66), '#fff');
    fill(c, poly(58, 61, 63, 61, 60.5, 66), '#fff');
    limb(c, 'M38 68Q20 52 33 27', IMP[1], 6.5);
    limb(c, 'M65 68Q84 52 71 27', IMP[1], 6.5);
    fireball(c, 52, 17, 19, frame);
    for (const x of [33, 71]) form(c, oval(x, 27, 5.5), IMP, x, 27, 7, 2);
  } else {
    fill(c, svg('M44 61Q54 70 64 60Q54 65 44 61Z'), INK);
    fill(c, poly(47, 62.5, 52, 64, 49, 68), '#fff');
    limb(c, 'M39 70Q30 74 32 80', IMP[1], 5.5);
    limb(c, 'M64 70Q76 70 78 64', IMP[1], 5.5);
    fireball(c, 79, 59, 5.5, frame);
    form(c, oval(78, 64, 4.5), IMP, 78, 64, 6, 1.8);
  }
}

const JADE = ['#7df0bc', '#1c8f6c', '#093c3a'];

function paintHexer(c, pose) {
  const attack = pose === 'attack';
  for (const bx of [38, 56]) form(c, oval(bx, 89, 9, 5), LEATHER, bx, 89, 10);
  // robe with a jagged hem
  form(c, svg('M34 50Q24 70 18 90L27 87L32 93L40 87L48 93L56 87L64 92L72 88Q68 68 60 50Z'), JADE, 44, 68, 36);
  line(c, svg('M46 62Q44 76 46 90'), '#d9ff6a', 3);
  line(c, svg('M31 66Q28 78 25 86M58 66Q62 78 64 86'), 'rgba(0,30,30,0.5)', 2.8);
  line(c, svg('M31 66Q46 72 62 66'), '#e2a83a', 3.6);
  for (const [x, y] of [[36, 74], [37, 80]]) form(c, oval(x, y, 3.2, 3.8), BONE, x, y, 5, 1.5);
  // tall bent hood
  form(c, svg('M24 52C18 36 24 20 38 12Q28 8 14 16Q22 0 42 1C62 3 70 24 68 40Q68 58 48 60Q30 60 24 52Z'), JADE, 44, 32, 32);
  line(c, svg('M28 34Q32 16 46 10'), 'rgba(200,255,225,0.6)', 3);
  const face = svg('M38 40C38 24 64 22 66 40Q67 54 53 55Q39 54 38 40Z');
  fill(c, face, '#08181c');
  line(c, face, '#d9ff6a', 2.4);
  for (const x of [47, 60]) glint(c, x, 39, attack ? 4.6 : 3.4, '#a8ff30', '#f4ffc0');
  line(c, svg('M41 31L50 36M66 31L56 36'), JADE[2], 3);
  if (attack) fill(c, oval(54, 48, 5, 4.5), '#b8ff50');
  else line(c, svg('M48 48l3 -2l3 2l3 -2l3 2'), '#b8ff50', 1.8);
  // the crooked staff
  c.save();
  if (attack) c.translate(1, 4);
  limb(c, 'M80 92L76 70L83 52L77 34L81 25', WOOD[1], 5);
  form(c, svg('M81 28C68 27 66 12 74 6Q73 15 80 18Q88 20 90 8C97 18 93 28 81 28Z'), WOOD, 80, 18, 16, 2.2);
  const r = attack ? 13 : 8;
  glowDot(c, 81, 10, r * 2.2, '#8cff40');
  form(c, poly(81, 10 - r, 81 + r, 10, 81, 10 + r, 81 - r, 10), ['#ffffff', '#c4ff5a', '#3f9a20'], 81, 10, r + 2, 2);
  line(c, svg(`M81 ${10 - r * 0.55}V${10 + r * 0.55}M${81 - r * 0.45} 8L81 ${10 - r * 0.1}L${81 + r * 0.45} 8`), '#16401c', 2);
  if (attack) for (const [x, y, k] of [[62, 6, 4], [97, 27, 4.5], [66, 24, 3]]) fill(c, star(x, y, k * 1.5, k * 0.45), '#e8ffa0');
  c.restore();
  const hy = attack ? 56 : 66;
  limb(c, `M54 60Q66 ${hy + 6} 77 ${hy}`, JADE[1], 8);
  form(c, oval(79, hy, 5.5), ['#f0ffd8', '#b7d99a', '#5f8a60'], 79, hy, 7, 2);
  if (attack) {
    limb(c, 'M40 60Q26 52 17 40', JADE[1], 8);
    glint(c, 14, 35, 5, '#8cff40', '#e8ffa0');
  }
}

const PLUM = ['#b98cf2', '#6b3db4', '#2b145c'];

function paintBonecaller(c, pose) {
  const attack = pose === 'attack';
  // tall robe, ragged hem, bone trim
  form(c, svg('M36 44Q28 66 25 92L32 88L38 94L46 89L54 94L61 89L70 92Q68 64 62 44Z'), PLUM, 46, 66, 36);
  line(c, svg('M49 54V90'), '#2b145c', 4);
  line(c, svg('M41 62l8 5l9 -5M39 72l10 5l11 -5'), BONE[1], 3.4);
  form(c, svg('M26 56Q30 40 50 40Q70 40 74 56L64 52L58 61L50 53L42 61L36 52Z'), ['#8a62c8', '#47257e', '#1f0e40'], 50, 48, 28);
  const staff = (dy) => {
    limb(c, `M82 ${92 + dy}L81 ${30 + dy}`, BONE[1], 5);
    for (const y of [46, 72]) form(c, oval(81.5, y + dy, 4.5, 3.4), BONE, 81.5, y + dy, 5, 1.6);
    form(c, oval(81, 27 + dy, 8.5, 8), BONE, 81, 27 + dy, 10, 2);
    fill(c, oval(78, 27 + dy, 2, 2.6), INK);
    fill(c, oval(85, 27 + dy, 2, 2.6), INK);
    form(c, svg(`M75 ${22 + dy}Q68 ${14 + dy} 72 ${7 + dy}Q74 ${16 + dy} 81 ${19 + dy}Q88 ${16 + dy} 90 ${7 + dy}Q94 ${14 + dy} 87 ${22 + dy}Z`), HORN, 81, 15 + dy, 12, 1.8);
  };
  if (attack) {
    glowDot(c, 50, 30, 40, '#3dff80');
    staff(-6);
    limb(c, 'M36 54Q18 48 13 24', PLUM[1], 9);
    limb(c, 'M62 56Q76 58 81 46', PLUM[1], 9);
    glint(c, 12, 15, 7, '#3dff80', '#d8ffe4');
    fill(c, star(12, 15, 13, 3), '#b8ffca');
    form(c, oval(13, 23, 5.5), BONE, 13, 23, 7, 2);
    form(c, oval(81, 46, 5.5), BONE, 81, 46, 7, 2);
    for (const [x, y] of [[24, 6], [96, 40], [6, 40]]) fill(c, star(x, y, 5, 1.5), '#8cffaa');
  } else {
    staff(0);
    limb(c, 'M62 56Q70 70 79 62', PLUM[1], 9);
    form(c, oval(81, 61, 5.5), BONE, 81, 61, 7, 2);
    limb(c, 'M37 55Q28 66 31 74', PLUM[1], 9);
    form(c, oval(31, 76, 4.5), BONE, 31, 76, 6, 2);
  }
  // an animal skull: horns, long muzzle
  for (const s of [-1, 1]) form(c, svg(`M${46 + s * 8} 18C${46 + s * 14} 0 ${46 + s * 34} 0 ${46 + s * 32} 20Q${46 + s * 30} 30 ${46 + s * 23} 27Q${46 + s * 28} 12 ${46 + s * 19} 11Q${46 + s * 13} 12 ${46 + s * 12} 23Z`), ['#f3d9a4', '#b98a5c', '#5e3b34'], 46 + s * 22, 14, 18, 2.2);
  form(c, svg('M30 28C30 12 62 10 66 25Q74 32 80 42Q80 50 70 49L58 45Q52 51 42 48Q30 42 30 28Z'), BONE, 48, 28, 28);
  for (const [x, y, r] of [[43, 28, 6], [60, 28, 5.4]]) {
    fill(c, oval(x, y, r, r * 1.1, -0.2), '#1c0c28');
    glint(c, x + 0.6, y + 0.6, attack ? 3.8 : 2.4, '#3dff80', '#d8ffe4');
  }
  fill(c, oval(74, 41, 2, 2.8, -0.6), '#2c1431');
  line(c, svg('M54 42l2 5M60 43l2 5M66 45l1 4'), '#4a2c44', 1.8);
  line(c, svg('M49 16l-3 8l4 4'), '#9d8a86', 2);
}

const OLD = ['#f2e6bc', '#c6b183', '#6f5c4c'];

function paintBones(c, pose) {
  const attack = pose === 'attack';
  // mismatched legs
  limb(c, 'M43 76L36 83L40 90', OLD[1], 4.5);
  limb(c, 'M55 75L60 90', OLD[1], 4.5);
  for (const x of [42, 63]) form(c, oval(x, 90, 6, 3.6), OLD, x, 90, 7, 2);
  // a bent spine with loose ribs
  limb(c, 'M48 62Q42 69 49 77', OLD[1], 4.5);
  limb(c, 'M36 66Q46 72 58 63', OLD[1], 3.4);
  limb(c, 'M40 73Q48 77 54 72', OLD[1], 3.4);
  // trailing arm
  limb(c, 'M38 65L27 72L29 82', OLD[1], 3.8);
  form(c, oval(29, 83, 3.8), OLD, 29, 83, 5, 1.6);
  // a piece not yet attached
  c.save();
  c.translate(18, 89);
  c.rotate(-0.25);
  limb(c, 'M-7 0H7', OLD[1], 3.6);
  for (const x of [-8, 8]) form(c, oval(x, 0, 3.6), OLD, x, 0, 4, 1.6);
  c.restore();
  if (attack) {
    limb(c, 'M57 66L74 56L76 38', OLD[1], 4);
    c.save();
    c.translate(78, 27);
    c.rotate(0.55);
    limb(c, 'M0 16V-17', OLD[1], 6.5);
    for (const [x, y] of [[-4.5, -19], [4.5, -19], [-3.5, 17], [3.5, 17]]) form(c, oval(x, y, 5), OLD, x, y, 6, 1.8);
    c.restore();
    form(c, oval(76, 38, 4.6), OLD, 76, 38, 5, 1.6);
  } else {
    limb(c, 'M56 65L68 70L71 78', OLD[1], 3.8);
    form(c, oval(71, 79, 3.8), OLD, 71, 79, 5, 1.6);
  }
  // skull, askew
  c.save();
  c.translate(52, 47);
  c.rotate(-0.22);
  form(c, svg(`M-18 -2C-18 -17 -8 -21 1 -21C12 -21 19 -13 19 -1Q19 7 13 9L12 ${attack ? 11 : 13}H-10L-11 9Q-18 6 -18 -2Z`), OLD, 0, -5, 22);
  if (attack) form(c, box(-9, 17, 21, 8, 4), OLD, 1, 20, 12, 2);
  fill(c, oval(-6, -2, 5, 5.5), '#241026');
  fill(c, oval(9, -3, 6.5, 7), '#241026');
  glint(c, 10, -2, attack ? 4.2 : 3, '#58ff9a', '#e0ffe8');
  fill(c, poly(2, 4, -1, 8, 4, 8), '#4a2c44');
  line(c, svg('M-5 12v-4M1 12v-3M7 12v-4'), INK, 1.6);
  line(c, svg('M-9 -18l3 6l-5 4l3 5'), '#6f5c4c', 2);
  c.restore();
}

const TROLL = ['#bcd4ec', '#6c8cb4', '#34456c'];

function club(c, x, y, angle) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  form(c, svg('M-5 10L-6 -8Q-19 -24 -16 -38Q-13 -50 1 -50Q17 -50 18 -36Q19 -22 7 -8L5 10Q0 14 -5 10Z'), WOOD, 0, -28, 28, 2.8);
  for (const [sx, sy, a] of [[-16, -34, -1.6], [-9, -46, -0.7], [10, -47, 0.6], [17, -32, 1.6]]) {
    c.save();
    c.translate(sx, sy);
    c.rotate(a);
    form(c, poly(-4.5, 2, 0, -10, 4.5, 2), STEEL, 0, -3, 7, 1.8);
    c.restore();
  }
  line(c, svg('M-8 -20Q0 -24 8 -20'), '#41222a', 2.4);
  fill(c, oval(4, -34, 3.4, 4.4), '#552a2b');
  c.restore();
}

function paintBrute(c, pose) {
  const attack = pose === 'attack';
  const stunned = pose === 'stunned';
  for (const bx of [27, 62]) {
    form(c, box(bx - 11, 72, 23, 21, 8), TROLL, bx, 80, 16);
    for (const dx of [-3, 4, 11]) fill(c, oval(bx + dx, 91, 2.6, 2), '#e9dfc4');
  }
  if (attack) {
    club(c, 22, 30, -0.55);
    limb(c, 'M30 50Q8 50 22 30', TROLL[1], 14);
  }
  // hunched back, belly, loincloth
  form(c, svg('M10 62C4 32 24 14 46 16C68 17 84 30 82 56Q82 80 64 84H30Q12 82 10 62Z'), TROLL, 44, 46, 46, 2.8);
  fill(c, oval(52, 64, 21, 16), 'rgba(215,232,248,0.45)');
  gloss(c, 27, 30, 10, 5.5, 0.4, -0.7);
  for (const [x, y, r] of [[20, 47, 3], [27, 55, 2], [17, 58, 2]]) fill(c, oval(x, y, r), '#42587e');
  form(c, svg('M22 75Q46 83 74 73L70 86L62 82L57 91L49 84L40 90L34 83L25 86Z'), LEATHER, 48, 80, 28, 2.2);
  line(c, svg('M21 74Q46 84 75 72'), '#4c2829', 4);
  // head
  const dy = stunned ? 9 : 0;
  c.save();
  c.translate(0, dy);
  if (stunned) {
    c.translate(62, 40);
    c.rotate(0.18);
    c.translate(-62, -40);
  }
  form(c, svg('M42 30Q28 26 30 40Q36 46 44 40Z'), TROLL, 36, 36, 12);
  form(c, svg('M40 34C40 16 54 10 64 10C78 10 86 22 85 34Q92 44 88 52Q80 62 64 60Q42 58 40 34Z'), TROLL, 60, 34, 28);
  line(c, svg('M60 12q-2 -9 5 -12M68 12q2 -7 9 -7'), INK, 3);
  if (stunned) {
    cross(c, 57, 32, 4.4);
    cross(c, 74, 32, 4.4);
  } else {
    for (const x of [57, 74]) {
      if (attack) glint(c, x, 32, 4.6, '#ff3a2a', '#ffe066');
      else eye(c, x, 33, 3.8, 4.4);
    }
    line(c, svg(attack ? 'M46 21L62 29M85 22L70 29' : 'M48 25L63 27M83 25L69 27'), INK, 4.5);
  }
  form(c, oval(68, 41, 7, 6), ['#d8e8f8', '#85a4ca', '#465c88'], 68, 41, 8, 2);
  if (attack) {
    fill(c, svg('M50 47Q66 44 84 47Q80 64 66 64Q54 62 50 47Z'), INK);
    fill(c, oval(67, 59, 8, 3.4), '#ff7d8f');
  } else if (stunned) {
    fill(c, oval(66, 52, 10, 5), INK);
    fill(c, svg('M66 53q10 0 10 11q-6 5 -10 -2Z'), '#ff7d8f');
  } else {
    line(c, svg('M52 50Q66 54 82 49'), INK, 3);
  }
  form(c, svg('M52 53Q49 45 54 39Q56 47 61 52Z'), HORN, 55, 47, 8, 1.8);
  form(c, svg('M78 52Q84 45 82 39Q76 45 72 52Z'), HORN, 78, 47, 8, 1.8);
  c.restore();
  if (attack) {
    limb(c, 'M70 62Q92 62 90 74', TROLL[1], 14);
    form(c, oval(90, 75, 10), TROLL, 90, 75, 12);
    form(c, oval(22, 30, 10), TROLL, 22, 30, 12);
  } else if (stunned) {
    club(c, 58, 78, 1.52);
    limb(c, 'M24 50Q4 68 9 84', TROLL[1], 14);
    form(c, oval(10, 84, 10, 9), TROLL, 10, 84, 12);
    limb(c, 'M68 62Q86 70 84 82', TROLL[1], 12);
    form(c, oval(84, 83, 9), TROLL, 84, 83, 11);
  } else {
    club(c, 88, 70, 0.3);
    limb(c, 'M30 46Q10 60 17 76', TROLL[1], 14);
    form(c, oval(18, 77, 10), TROLL, 18, 77, 12);
    limb(c, 'M66 62Q78 76 88 70', TROLL[1], 13);
    form(c, oval(88, 69, 10, 9), TROLL, 88, 69, 12);
    line(c, svg('M83 68h9M84 73h8'), 'rgba(30,45,80,0.55)', 1.8);
  }
}

const GOO = ['#efff9a', '#76dd4b', '#1d8a50'];

function paintSlimelet(c, pose) {
  const attack = pose === 'attack';
  const top = attack ? 46 : 55;
  const body = svg(`M24 89C22 76 36 ${top + 8} 46 ${top + 2}Q50 ${top - 4} 57 ${top - 6}Q55 ${top} 58 ${top + 3}C70 ${top + 10} 79 76 76 89Q68 95 60 91Q50 95 41 91Q31 95 24 89Z`);
  form(c, body, GOO, 50, 76, 26);
  gloss(c, 37, top + 18, 6, 3.4, 0.8, -0.7);
  const y = attack ? 65 : 73;
  eye(c, 46, y, 5, 6.2);
  eye(c, 62, y, 5, 6.2);
  if (attack) {
    fill(c, oval(54, y + 14, 7, 8), INK);
    fill(c, oval(54, y + 18, 4, 3), '#ff7d8f');
  } else {
    line(c, svg(`M51 ${y + 8}q3.5 4 7 0`), INK, 2.6);
  }
}

/** A slimelet asleep inside its mother. */
function unborn(c, x, y, r) {
  form(c, oval(x, y, r, r * 0.85), ['rgba(250,255,190,0.95)', 'rgba(170,240,100,0.85)', 'rgba(70,170,80,0.85)'], x, y, r + 2, 0);
  line(c, oval(x, y, r, r * 0.85), 'rgba(20,80,45,0.85)', 1.8);
  for (const s of [-1, 1]) fill(c, oval(x + s * r * 0.38, y - 1, 2.1, 2.8), '#123c2c');
}

function paintQueen(c, pose) {
  const attack = pose === 'attack';
  const stunned = pose === 'stunned';
  const body = svg(
    attack
      ? 'M4 89C-2 56 14 14 50 13C86 14 104 56 96 89Q86 96 76 91Q64 97 52 91Q40 97 28 91Q16 96 4 89Z'
      : stunned
        ? 'M-6 89C-4 68 16 40 50 42C84 40 106 68 106 89Q94 96 82 91Q68 97 52 92Q36 97 22 91Q8 96 -6 89Z'
        : 'M1 87C-1 56 18 23 50 23C82 23 101 56 99 87Q90 96 78 91Q66 97 52 91Q38 97 25 91Q11 96 1 87Z',
  );
  form(c, body, ['#e8ff8a', '#3fb84e', '#0e5a50'], 50, 58, 54, 2.8);
  c.save();
  c.clip(body);
  fill(c, oval(50, 97, 52, 30), radial(c, 50, 94, 52, '#ffe14a', 'rgba(255,200,40,0.75)', 'rgba(255,200,40,0)'));
  unborn(c, 16, 76, 11);
  unborn(c, 85, 74, 10);
  unborn(c, 30, 88, 7);
  for (const [x, y, r] of [[84, 56, 3.6], [76, 86, 4.5], [13, 60, 2.6]]) line(c, oval(x, y, r), 'rgba(245,255,200,0.8)', 1.6);
  c.restore();
  gloss(c, 22, stunned ? 62 : attack ? 34 : 43, 12, 6.5, 0.7, -0.8);
  gloss(c, 12, stunned ? 74 : attack ? 49 : 56, 3.6, 3, 0.7);
  const y = stunned ? 62 : attack ? 40 : 51;
  if (stunned) {
    cross(c, 38, y, 6, INK, 4);
    cross(c, 68, y, 6, INK, 4);
    line(c, svg(`M42 ${y + 19}q5 -5 10 0t10 0t9 0`), INK, 3.4);
  } else {
    for (const x of [38, 68]) {
      eye(c, x, y, 7.5, 9.5);
      if (attack) fill(c, oval(x + 0.5, y + 1, 2.8, 3.6), '#ffdf3a');
    }
    // lashes and brows
    line(c, svg(`M31 ${y - 7}l-6 -4M75 ${y - 7}l6 -4`), INK, 3);
    line(c, svg(attack ? `M28 ${y - 17}L46 ${y - 10}M78 ${y - 17}L60 ${y - 10}` : `M31 ${y - 13}q7 -4 13 -1M75 ${y - 13}q-7 -4 -13 -1`), INK, 3.4);
    if (attack) {
      const mouth = svg(`M32 ${y + 14}Q53 ${y + 8} 74 ${y + 14}Q70 ${y + 42} 53 ${y + 42}Q36 ${y + 42} 32 ${y + 14}Z`);
      fill(c, mouth, '#0a2a20');
      fill(c, oval(53, y + 34, 11, 6), '#ff7d8f');
      line(c, mouth, INK, 2.6);
      for (const x of [40, 60]) fill(c, poly(x, y + 12.5, x + 8, y + 12, x + 4, y + 20), '#fff');
    } else {
      line(c, svg(`M45 ${y + 15}q8 9 17 0`), INK, 3.4);
    }
  }
  fill(c, oval(27, y + 12, 6.5, 3.6), 'rgba(255,100,120,0.55)');
  fill(c, oval(80, y + 12, 6.5, 3.6), 'rgba(255,100,120,0.55)');
  // crown of golden bubbles
  const crown = stunned
    ? [[14, 45, 6], [78, 40, 8.5], [90, 52, 6], [62, 40, 5], [99, 64, 4]]
    : [[27, attack ? 17 : 27, 7], [39, attack ? 8 : 18, 8.5], [54, attack ? 3 : 13, 10.5], [69, attack ? 8 : 18, 8.5], [81, attack ? 18 : 28, 7]];
  for (const [x, cy, r] of crown) {
    form(c, oval(x, cy, r), ['#fffbe0', '#ffd93a', '#b97a10'], x, cy, r + 2, 2.4);
    gloss(c, x - r * 0.35, cy - r * 0.35, r * 0.32, r * 0.22, 0.95);
  }
}

const COAT = ['#ff9d62', '#c24a30', '#5c1a24'];
const COWL = ['#bdb6e6', '#6f64a8', '#2e2656'];
const IRON = ['#d8dcea', '#7c829c', '#353a54'];

function chain(c, points) {
  for (let i = 0; i + 3 < points.length; i += 2) {
    const [x0, y0, x1, y1] = points.slice(i, i + 4);
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 7));
    for (let j = 0; j < n; j++) {
      const k = (j + 0.5) / n;
      const link = oval(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 5, j % 2 ? 1.8 : 3.4, Math.atan2(y1 - y0, x1 - x0));
      line(c, link, INK, 5);
      line(c, link, '#c3c9de', 2.2);
    }
  }
}

function hook(c, x, y, angle, s = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(s, s);
  const p = svg('M0 0V12C0 27 -20 27 -19 10');
  line(c, p, INK, 11);
  line(c, p, '#c3c9de', 6);
  line(c, svg('M-19 10l6 6'), '#c3c9de', 4);
  line(c, svg('M1 3V12'), '#fff', 2);
  form(c, oval(0, 0, 4.5), IRON, 0, 0, 6, 1.8);
  c.restore();
}

function paintGaoler(c, pose) {
  const attack = pose === 'attack';
  const stunned = pose === 'stunned';
  for (const bx of [31, 61]) form(c, box(bx - 11, 80, 23, 13, 6), ['#6a5a62', '#3a2c38', '#1c1420'], bx, 85, 14);
  // long coat and apron
  form(c, svg('M22 42Q10 66 14 88Q48 96 82 88Q82 62 70 42Z'), COAT, 44, 62, 44, 2.8);
  fill(c, svg('M36 56H62L66 90Q50 93 34 90Z'), 'rgba(70,14,30,0.4)');
  line(c, svg('M17 70Q48 80 80 69'), '#2a1620', 7);
  form(c, box(43, 68, 13, 12, 2), BRASS, 49, 74, 9, 2);
  // ring of keys, hanging wide of the coat
  line(c, oval(27, 76, 9), INK, 6);
  line(c, oval(27, 76, 9), '#e2a83a', 3);
  for (const [x, y, a] of [[21, 82, 0.6], [30, 84, -0.15]]) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    limb(c, 'M0 0V12M0 8h5M0 12h5', '#ffd45a', 2.8);
    c.restore();
  }
  // hood and iron mask
  c.save();
  if (stunned) {
    c.translate(52, 56);
    c.rotate(0.24);
    c.translate(-52, -52);
  }
  form(c, svg('M22 50C16 20 32 2 52 2C74 2 88 20 82 50L74 46L68 56Q52 62 38 56L32 46Z'), COWL, 50, 28, 38, 2.8);
  line(c, svg('M29 30Q34 10 52 8'), 'rgba(200,200,235,0.5)', 3);
  fill(c, oval(58, 34, 22, 23), '#0e0814');
  const mask = svg('M41 24Q58 14 76 24L74 44Q68 57 58 58Q46 56 42 44Z');
  form(c, mask, ['#f2f5ff', '#a3aac8', '#525a7c'], 56, 32, 30, 2.6);
  line(c, svg('M58 19V57'), '#4a5070', 3);
  for (const [x, y] of [[45, 27], [72, 27], [46, 42], [71, 42]]) fill(c, oval(x, y, 1.8), '#2c3048');
  fill(c, box(44, 29, 12, 9, 3), '#10081a');
  fill(c, box(61, 29, 12, 9, 3), '#10081a');
  line(c, svg('M49 46v7M55 47v8M62 47v8M68 46v7'), '#10081a', 3);
  if (stunned) {
    cross(c, 50, 33.5, 3.4, '#ffd9a0', 2.4);
    cross(c, 67, 33.5, 3.4, '#ffd9a0', 2.4);
  } else {
    for (const x of [50, 67]) glint(c, x, 33.5, attack ? 4.4 : 3, attack ? '#ff2a1a' : '#ff9a1f', attack ? '#ffe066' : '#ffd27a');
    line(c, svg(attack ? 'M42 24L56 29M75 24L61 29' : 'M43 26h13M61 26h13'), '#2c3048', 3.4);
  }
  c.restore();
  // shoulders
  for (const x of [23, 72]) {
    form(c, oval(x, 49, 13, 10), IRON, x, 49, 15);
    fill(c, oval(x, 46, 2.4), '#2c3048');
  }
  // the free arm and the chain arm
  if (attack) {
    limb(c, 'M24 52Q6 58 10 72', COAT[1], 11);
    form(c, oval(10, 73, 8), IRON, 10, 73, 10);
    limb(c, 'M72 52Q94 46 88 24', COAT[1], 11);
    chain(c, [88, 22, 72, 2, 46, -6, 22, 2, 14, 16]);
    hook(c, 14, 17, 0.45, 1.2);
    form(c, oval(88, 23, 9), IRON, 88, 23, 11);
    line(c, svg('M2 34Q0 -4 38 -16M104 8Q96 -6 78 -10'), 'rgba(235,240,255,0.7)', 3.4);
  } else if (stunned) {
    limb(c, 'M24 52Q6 66 10 82', COAT[1], 11);
    form(c, oval(11, 83, 8), IRON, 11, 83, 10);
    limb(c, 'M72 52Q92 64 86 80', COAT[1], 11);
    chain(c, [86, 82, 96, 92, 66, 94, 48, 91]);
    hook(c, 48, 91, 1.55);
    form(c, oval(86, 81, 9), IRON, 86, 81, 11);
  } else {
    limb(c, 'M24 52Q8 62 14 74', COAT[1], 11);
    form(c, oval(15, 75, 8), IRON, 15, 75, 10);
    limb(c, 'M72 52Q90 54 88 66', COAT[1], 11);
    chain(c, [88, 66, 100, 52, 102, 68]);
    chain(c, [88, 68, 90, 78]);
    hook(c, 93, 75, -0.1, 0.8);
    form(c, oval(87, 66, 9), IRON, 87, 66, 11);
  }
}

const WING = ['#d8cfee', '#8578a8', '#453864'];

function eyeSpot(c, x, y, r) {
  form(c, oval(x, y, r), ['#fff0b0', '#ffab2e', '#a84c14'], x, y, r + 2, 2.2);
  fill(c, oval(x, y, r * 0.56), '#1c0e2c');
  fill(c, oval(x + r * 0.2, y - r * 0.22, r * 0.2), '#fff');
}

function paintMoth(c, pose, frame) {
  const attack = pose === 'attack';
  const stunned = pose === 'stunned';
  const lift = stunned ? 30 : (attack ? [-22, -10, 4, -10] : [-17, -2, 17, -2])[frame];
  for (const s of [-1, 1]) {
    c.save();
    c.translate(50 + s * 8, 52);
    c.scale(s, 1);
    // hind wing
    form(c, svg(`M0 4Q22 ${2 + lift * 0.4} 36 ${18 + lift * 0.55}Q42 ${34 + lift * 0.4} 28 ${36 + lift * 0.3}Q22 ${42 + lift * 0.2} 14 ${34 + lift * 0.2}Q4 30 0 14Z`), ['#b5a3cc', '#64537f', '#2e2248'], 20, 22 + lift * 0.4, 24, 2.6);
    eyeSpot(c, 23, 24 + lift * 0.38, 5.5);
    // fore wing
    form(c, svg(`M0 -6C10 ${-30 + lift * 0.5} 32 ${-42 + lift} 52 ${-34 + lift}Q58 ${-26 + lift} 50 ${-18 + lift * 0.9}Q54 ${-6 + lift * 0.8} 42 ${-2 + lift * 0.7}Q40 ${8 + lift * 0.5} 26 ${8 + lift * 0.3}Q12 12 0 8Z`), WING, 24, -16 + lift * 0.6, 36, 2.8);
    line(c, svg(`M2 -2Q22 ${-18 + lift * 0.6} 46 ${-30 + lift}M4 2Q24 ${-4 + lift * 0.5} 42 ${-8 + lift * 0.75}`), 'rgba(50,30,80,0.45)', 2);
    line(c, svg(`M16 ${-28 + lift * 0.7}Q32 ${-38 + lift} 47 ${-32 + lift}`), '#f3ecff', 3);
    eyeSpot(c, 32, -18 + lift * 0.72, attack ? 11.5 : 10);
    c.restore();
  }
  // furry body
  form(c, svg('M37 56Q34 84 50 92Q66 84 63 56Z'), ['#b9a6c8', '#6c587e', '#33253f'], 48, 70, 24);
  line(c, svg('M39 68Q50 74 61 68M41 77Q50 83 59 77M45 85Q50 88 55 85'), '#ffb43a', 2.8);
  for (const [x, y, r] of [[38, 56, 9], [50, 59, 10], [62, 56, 9]]) form(c, oval(x, y, r), ['#fffaf2', '#d9ccd8', '#8c7596'], x, y, r + 2, 2);
  // feathered antennae and head
  const droop = stunned ? 22 : 0;
  for (const s of [-1, 1]) {
    const stem = `M${52 + s * 7} 30Q${52 + s * 12} ${8 + droop} ${52 + s * 28} ${6 + droop * 1.6}`;
    limb(c, stem, '#e8c890', 2.4);
    for (let i = 1; i <= 4; i++) {
      const k = i / 4.4;
      const x = (1 - k) ** 2 * (52 + s * 7) + 2 * k * (1 - k) * (52 + s * 12) + k * k * (52 + s * 28);
      const y = (1 - k) ** 2 * 30 + 2 * k * (1 - k) * (8 + droop) + k * k * (6 + droop * 1.6);
      line(c, svg(`M${x} ${y}l${s * -1} -7M${x} ${y}l${s * 6} 3`), '#e8c890', 2);
    }
  }
  form(c, oval(52, 40, 17, 15), ['#e6dcee', '#9a86ae', '#4d3b64'], 52, 40, 20);
  for (const x of [44, 61]) {
    if (stunned) {
      fill(c, oval(x, 41, 7.5, 8), '#6a4a3a');
      cross(c, x, 41, 4, '#ffd9a0', 2.8);
    } else {
      glowDot(c, x, 41, attack ? 17 : 12, '#ffab20');
      fill(c, oval(x, 41, 7.6, 8.6), '#ffc53a');
      fill(c, oval(x + 1, 42, 3, 4.6), '#4a1c10');
      fill(c, oval(x + 2.6, 38, 2.2), '#fff');
    }
  }
  line(c, svg(attack ? 'M35 29L50 35M70 29L55 35' : 'M37 31q7 -3 12 1M68 31q-7 -3 -12 1'), INK, 2.8);
  if (attack) {
    fill(c, oval(53, 52, 6, 5), INK);
    fill(c, poly(48, 49, 51, 49, 49.5, 54), '#fff');
    fill(c, poly(55, 49, 58, 49, 56.5, 54), '#fff');
    line(c, svg('M4 76Q16 82 30 78M10 87Q24 93 36 88M96 76Q84 82 70 78M90 87Q76 93 64 88'), 'rgba(235,225,255,0.75)', 3);
  } else {
    line(c, svg('M50 49q3 3 6 0'), INK, 2.4);
  }
}

export const MOBS = {
  hero: heroPainter('keeper'),
  keeper: heroPainter('keeper'),
  wick: heroPainter('wick'),
  ash: heroPainter('ash'),
  magpie: heroPainter('magpie'),
  hollow: heroPainter('hollow'),
  slime: paintSlime,
  bat: paintBat,
  skeleton: paintSkeleton,
  archer: paintArcher,
  ram: paintRam,
  wisp: paintWisp,
  spark: paintSpark,
  mimic: paintMimic,
  shield: paintShield,
  mole: paintMole,
  beetle: paintBeetle,
  imp: paintImp,
  hexer: paintHexer,
  bonecaller: paintBonecaller,
  bones: paintBones,
  brute: paintBrute,
  slimelet: paintSlimelet,
  queen: paintQueen,
  gaoler: paintGaoler,
  moth: paintMoth,
  king: paintKing,
};
