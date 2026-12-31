// Draws the causeway on the canvas: the night sea, the keep the Murk pours from, the lamp-lit deck,
// the Watch, and every spark. The scenery is painted once into a layer; the rest is drawn each frame.
//
// Everything is drawn on one coarse grid of pixels, which the page then blows up, so all the lengths in
// here are in those pixels and what is drawn should land on whole ones.
import { WIDTH, LENGTH, SQUAD_Y, RAIL, VAULT_Y, AURA, WARDEN_Y, halfWidth, wardenX } from './engine.js';
import { WEAPONS, FOES, BOSSES } from './content.js';
import { GLOWS, rgbOf, burning, carried, lightsIn, falling } from './glow.js';
import { PALETTE, TONES, PRIZES, cel, lit, bearer, stamp, write, fitting, measure, peek, glowSprite, forgetSprites, shade, ranked } from './art.js';

const TAU = Math.PI * 2;
const MARGIN = 14; // how much scenery is painted beyond the screen's edges, for when it shakes
const FAR = 0.45; // how much smaller the far end is drawn
const START = -14; // where the deck meets the keep
const END = LENGTH + 10;
const TILE_SPEED = 24;
const BOSS_COLOR = Object.fromEntries(BOSSES.map((boss) => [boss.id, boss.color]));
const FINE = 2.6; // about how many pixels a causeway unit should cover up close
const STEPS = [0, 1, 0, 2]; // the frames of everyone's walk
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// A repeatable scatter: the same n always gives the same number in [0, 1).
const noise = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A number in little room: 9999, 12.3k, 4.56M, and past the billions 1.23e12. */
export function short(n) {
  if (!Number.isFinite(n)) return '∞';
  if (n < 10000) return String(Math.round(n));
  if (n >= 1e12) {
    const power = Math.floor(Math.log10(n) + 1e-9);
    return `${(Math.floor((n / 10 ** power) * 100) / 100).toFixed(2)}e${power}`;
  }
  const units = ['k', 'M', 'B'];
  let u = -1;
  while (n >= 1000 && u < units.length - 1) {
    n /= 1000;
    u++;
  }
  return (n >= 100 ? n.toFixed(0) : n.toFixed(1)) + units[u];
}

// Bayer's grid: where a pixel stands decides how readily it takes the next tone.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

export function createView(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false }); // the scenery covers all of it, so there is nothing to blend
  const LIGHTS = {
    gold: '255,208,110', teal: '110,240,215', violet: '190,110,255',
    white: '255,250,235', ember: '255,140,70', ice: '150,225,255',
    ...Object.fromEntries(Object.entries(GLOWS).map(([id, { rgb }]) => [id, String(rgb)])), // and one for each weapon
  };
  const light = {};
  let probed = 0;
  function paintLights() {
    for (const [name, rgb] of Object.entries(LIGHTS)) light[name] = glowSprite(rgb);
  }
  paintLights();

  let w = 360;
  let h = 640;
  let dot = 1; // how many CSS pixels wide one of ours is
  let cx = 180;
  let top = 120; // screen y of the causeway's row 0
  let roadH = 500;
  let unit = 3;
  let horizon = 100;
  let moon = { x: 70, y: 60, r: 17 };
  let scene = null; // the painted scenery, for one side of the rails
  let sceneSide = 0;
  let veil = null;

  let shake = 0;
  let hurt = 0; // red at the edges after a bite
  let flash = 0; // white, for the big moments
  let flares = {}; // how lately each weapon fired, 1 falling to 0
  let flashes = []; // { id, x, y, reach, power, life, max }: light from what goes off, in causeway units
  let lights = []; // all there is to see by this frame, from glow.js
  let pulse = 0; // the Watch glows when it grows
  let gateHit = 0;
  let sparks = []; // { x, y, vx, vy, life, max, color, size, glow, pull }
  let rings = []; // { x, y, r, life, max, color, wide }
  let words = []; // { x, y, text, life, color, size }, size being one of the lettering's
  let bolts = []; // { points, life }
  let stains = []; // { x, y, r, life } in causeway units
  let orbs = []; // { x0, y0, mx, my, t } flying to the Watch
  let budget = 0; // sparks still allowed this frame

  const depth = (y) => FAR + (1 - FAR) * (y / LENGTH);
  /** Which row of the causeway a line of the screen looks at: sy backwards. */
  const rowAt = (py) => {
    const c = ((py - top) / roadH) * (FAR + (1 - FAR) / 2);
    return ((Math.sqrt(Math.max(0, FAR * FAR + 2 * (1 - FAR) * c)) - FAR) / (1 - FAR)) * LENGTH;
  };
  const sx = (x, y) => cx + (x - WIDTH / 2) * unit * depth(y);
  const sy = (y) => {
    const t = y / LENGTH;
    return top + ((FAR * t + ((1 - FAR) * t * t) / 2) / (FAR + (1 - FAR) / 2)) * roadH;
  };

  function layer(margin = 0) {
    const made = document.createElement('canvas');
    made.width = w + margin * 2;
    made.height = h + margin * 2;
    const g = made.getContext('2d');
    g.translate(margin, margin);
    return [made, g];
  }

  function resize() {
    const wide = canvas.clientWidth || 360;
    const high = canvas.clientHeight || 640;
    const ratio = window.devicePixelRatio || 1;
    const crown = Math.max(118, high * 0.2);
    const near = Math.min((wide * 0.93) / WIDTH, ((high - crown + 4) * 0.82) / WIDTH);
    // One of our pixels is a whole number of the screen's, whichever brings a unit closest to its proper size.
    let coarse = 1;
    const off = (n) => Math.abs(Math.log((near * ratio) / n / FINE));
    while (off(coarse + 1) < off(coarse)) coarse++;
    dot = coarse / ratio;
    w = Math.ceil(wide / dot);
    h = Math.ceil(high / dot);
    canvas.width = w;
    canvas.height = h;
    ctx.imageSmoothingEnabled = true; // only the lights are ever stretched
    top = Math.round(crown / dot);
    roadH = h - top + 4;
    unit = near / dot;
    cx = Math.round(w / 2);
    horizon = Math.round(sy(START));
    // The moon rises over the keep's wall, beside its left tower.
    const span = WIDTH * unit * depth(START);
    const r = cel('moon', Math.max(13, Math.min(22, wide * 0.04)) / dot).u;
    moon = { x: Math.round(Math.max(r + 4, cx - span * 0.89 - r * 0.6)), y: Math.round(Math.max(r + 4, horizon - span * 0.36 - r - 3)), r };
    scene = null;
    paintVeil();
  }

  // Everything painted ahead of time lives on canvases of its own, and a browser may empty those
  // behind our back. Paint them all again.
  function repaint() {
    forgetSprites();
    paintLights();
    scene = null;
    paintVeil();
  }

  // The middle of a light is solid. If it reads back as nothing, the canvases have been emptied.
  function lost() {
    try {
      const size = light.white.width;
      return light.white.getContext('2d').getImageData(size >> 1, size >> 1, 1, 1).data[3] === 0;
    } catch {
      return false;
    }
  }

  // -------------------------------------------------------------------------------------------
  // Shapes in whole pixels. Each is gathered into one path, so that it is laid down in a single coat.

  /** A solid oval, line by line. */
  function oval(g, x, y, rx, ry) {
    x = Math.round(x);
    y = Math.round(y);
    const tall = Math.max(1, Math.round(ry));
    g.beginPath();
    for (let j = -tall; j < tall; j++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((j + 0.5) / tall) ** 2)));
      if (half) g.rect(x - half, y + j, half * 2, 1);
    }
    g.fill();
  }

  /** The outline of an oval, or part of one, or dashes along it (that many pixels on, then off). */
  function hoop(g, x, y, rx, ry, wide = 1, { from = 0, to = TAU, dash = 0, shift = 0 } = {}) {
    const n = Math.max(8, Math.ceil((rx + ry) * 0.6 * (to - from)));
    const size = Math.max(1, Math.round(wide));
    const seen = new Set();
    g.beginPath();
    for (let i = 0; i < n; i++) {
      if (dash && (((i + shift) % (dash * 2)) + dash * 2) % (dash * 2) >= dash) continue;
      const a = from + (i / n) * (to - from);
      const px = Math.round(x + Math.cos(a) * rx - size / 2);
      const py = Math.round(y + Math.sin(a) * ry - size / 2);
      if (seen.has(px * 4096 + py)) continue;
      seen.add(px * 4096 + py);
      g.rect(px, py, size, size);
    }
    g.fill();
  }

  /** Adds a stepped line to the path in hand. */
  function streak(g, x0, y0, x1, y1, wide = 1) {
    x0 = Math.round(x0 - wide / 2);
    x1 = Math.round(x1 - wide / 2);
    y0 = Math.round(y0);
    y1 = Math.round(y1);
    const n = Math.min(Math.abs(x1 - x0), Math.abs(y1 - y0)) + 1; // so many straight runs
    const flat = Math.abs(x1 - x0) > Math.abs(y1 - y0);
    if (y1 < y0) [x0, y0, x1, y1] = [x1, y1, x0, y0];
    const lean = Math.sign(x1 - x0);
    for (let i = 0; i < n; i++) {
      if (flat) {
        const a = Math.round((Math.abs(x1 - x0) + 1) * (i / n));
        const b = Math.round((Math.abs(x1 - x0) + 1) * ((i + 1) / n));
        g.rect(lean > 0 ? x0 + a : x0 - b + 1, y0 + i, b - a + wide - 1, wide);
      } else {
        const a = Math.round((y1 - y0 + 1) * (i / n));
        const b = Math.round((y1 - y0 + 1) * ((i + 1) / n));
        g.rect(x0 + lean * i, y0 + a, wide, b - a);
      }
    }
  }

  /** Paints an area pixel by pixel. tone(x, y) gives [r, g, b], or nothing to leave the pixel bare. */
  function dots(g, y0, y1, tone) {
    const [left, right] = [-MARGIN, w + MARGIN];
    const made = new ImageData(right - left, y1 - y0);
    for (let y = y0, i = 0; y < y1; y++) {
      for (let x = left; x < right; x++, i += 4) {
        const c = tone(x, y);
        if (!c) continue;
        made.data[i] = c[0];
        made.data[i + 1] = c[1];
        made.data[i + 2] = c[2];
        made.data[i + 3] = 255;
      }
    }
    const sheet = document.createElement('canvas');
    sheet.width = made.width;
    sheet.height = made.height;
    sheet.getContext('2d').putImageData(made, 0, 0);
    g.drawImage(sheet, left, y0);
  }

  // -------------------------------------------------------------------------------------------
  // Scenery, painted once

  function paintVeil() {
    const [made, g] = layer();
    const dark = g.createRadialGradient(w / 2, h * 0.58, Math.min(w, h) * 0.35, w / 2, h * 0.58, Math.max(w, h) * 0.78);
    dark.addColorStop(0, 'rgba(3,5,20,0)');
    dark.addColorStop(1, 'rgba(3,5,20,0.62)');
    g.fillStyle = dark;
    g.fillRect(0, 0, w, h);
    veil = made;
  }

  /** The tone some way down a list of them, with the change from each to the next scattered over a few lines. */
  function graded(tones, t, sift) {
    const place = Math.max(0, Math.min(tones.length - 1, t * (tones.length - 1)));
    const i = Math.floor(place);
    return tones[(place - i - 0.5) * 2.2 + 0.5 > sift ? Math.min(i + 1, tones.length - 1) : i];
  }

  function paintSky(g) {
    dots(g, -MARGIN, horizon + 1, (x, y) => graded(TONES.sky, y / horizon, bayer(x + 64, y + 64)));
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(noise(i) * w);
      const y = Math.floor(noise(i + 40) ** 1.6 * horizon * 0.92);
      g.globalAlpha = 0.3 + Math.round(noise(i + 9) * 3) * 0.2;
      g.fillStyle = noise(i + 5) > 0.8 ? '#ffe9c0' : '#dfe6ff';
      g.fillRect(x, y, 1, 1);
      if (noise(i + 77) > 0.93) {
        g.fillRect(x - 1, y, 3, 1);
        g.fillRect(x, y - 1, 1, 3);
      }
    }
    // Long thin clouds, lit along the top.
    for (let i = 0; i < 6; i++) {
      const x = noise(i + 300) * w;
      const y = Math.round(horizon * (0.2 + noise(i + 310) * 0.55));
      const len = w * (0.14 + noise(i + 320) * 0.2);
      const tall = 2 + Math.floor(noise(i + 330) * 3);
      for (let j = -tall; j <= tall; j++) {
        const half = Math.round(len * Math.sqrt(1 - (j / (tall + 1)) ** 2) * (0.6 + noise(i * 9 + j + 340) * 0.4));
        g.fillStyle = PALETTE.cloud[j < 0 ? 1 : 0];
        g.fillRect(Math.round(x + (noise(i * 7 + j + 350) - 0.5) * len * 0.5) - half, y + j, half * 2, 1);
      }
    }
    // The moon and its halo.
    g.globalAlpha = 0.45;
    g.drawImage(light.white, moon.x - moon.r * 5, moon.y - moon.r * 5, moon.r * 10, moon.r * 10);
    g.globalAlpha = 1;
    stamp(g, cel('moon', moon.r), moon.x, moon.y);
  }

  function paintSea(g) {
    // The change from tone to tone is broken up into dashes, longer the nearer they are.
    dots(g, horizon, h + MARGIN, (x, y) => {
      const t = (y - horizon) / (h - horizon);
      const dash = 3 + Math.floor(t * 9);
      return graded(TONES.sea, t ** 0.6, noise(Math.floor((x + noise(y) * 40) / dash) * 3.7 + y * 11.3));
    });
    // The moon's road on the water.
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const y = Math.round(horizon + 2 + t * t * (h - horizon) * 0.9);
      const half = Math.round((moon.r * 0.35 + t * moon.r * 2.6) * (0.5 + noise(i + 500)));
      g.fillStyle = `rgba(255,236,190,${0.42 * (1 - t) + 0.05})`;
      g.fillRect(Math.round(moon.x - half + (noise(i + 520) - 0.5) * 12 * t), y, half * 2, t > 0.6 ? 2 : 1);
    }
    // Far sea stacks, in two rows.
    for (const [scale, seed] of [[1, 0], [1.5, 50]]) {
      for (let i = 0; i < 7; i++) {
        const x = noise(i + seed + 600) * w;
        if (Math.abs(x - cx) < w * 0.24) continue;
        stamp(g, cel('stack', ((9 + noise(i + seed + 610) * 18) * scale) / dot), x, horizon + 1);
      }
    }
    // Mist where sea meets sky.
    for (let j = -8; j < 12; j++) {
      g.fillStyle = `rgba(190,150,200,${(Math.round((1 - Math.abs(j - 1) / 11) * 4) / 4) * 0.34})`;
      g.fillRect(-MARGIN, horizon + j, w + MARGIN * 2, 1);
    }
    // Rocks beside the causeway, with foam at their feet, far ones first.
    const rocks = [];
    for (let i = 0; i < 6; i++) {
      const row = 20 + noise(i + 700) * 110;
      rocks.push([row, i % 2 ? WIDTH + 16 + noise(i + 710) * 22 : -16 - noise(i + 710) * 22, 5 + noise(i + 720) * 7]);
    }
    rocks.sort((a, b) => a[0] - b[0]);
    for (const [row, x, size] of rocks) stamp(g, cel('rock', size * unit * depth(row) * 0.6), sx(x, row), sy(row));
  }

  function paintKeep(g) {
    stamp(g, cel('keep', WIDTH * unit * depth(START)), cx, horizon + 1);
  }

  /** The paving, seen pixel by pixel: which stone each looks at, how worn it is there, and the light on it. */
  function paintDeck(g, side) {
    const wear = {};
    for (const [name, count] of [['stone', 4], ['plank', 2], ['tide', 2], ['wave', 1]]) {
      wear[name] = [];
      for (let i = 0; i < count; i++) {
        const marks = new Int8Array(32 * 24);
        for (let n = 0; n < marks.length; n++) {
          const [r, , , a] = peek(name, i, n % 32, n >> 5);
          marks[n] = a ? (r > 127 ? 1 : -1) : 0;
        }
        wear[name].push(marks);
      }
    }
    const lampSide = side < 0 ? 1 : 0;
    const strips = [[RAIL, lampSide ? 'bronze' : 'brass'], [WIDTH - RAIL, lampSide ? 'brass' : 'bronze']];
    const mix = (c, [r, gr, b], much) => [c[0] + (r - c[0]) * much, c[1] + (gr - c[1]) * much, c[2] + (b - c[2]) * much];
    const line = {}; // what is the same all along one line of the screen
    const look = (py) => {
      const y = rowAt(py + 0.5);
      const course = Math.floor((y - START) / 8);
      return { py, y, k: unit * depth(y), course, v: (y - START) / 8 - course };
    };
    // The deck's shadow on the water.
    g.fillStyle = 'rgba(2,4,18,0.45)';
    for (let py = horizon; py < h + MARGIN; py++) {
      const half = Math.round((WIDTH / 2 + 6) * unit * depth(rowAt(py)));
      g.fillRect(cx - half, py, half * 2, 1);
    }
    dots(g, horizon, h + MARGIN, (px, py) => {
      if (line.py !== py) {
        const above = look(py - 1);
        const before = look(py - 2);
        Object.assign(line, look(py));
        line.joint = above.course !== line.course;
        line.lip = !line.joint && before.course !== above.course;
        line.near = Math.min(1, (line.y - START) / (END - START));
        // The parapets stand up from the deck's edges.
        line.edge = (WIDTH / 2) * line.k;
        line.wall = (WIDTH / 2) * unit * depth(rowAt(py + 5 * line.k));
      }
      const { k, course, v } = line;
      const away = px + 0.5 - cx;
      const x = WIDTH / 2 + away / k;
      if (Math.abs(away) >= line.edge) {
        const out = Math.abs(away) - line.edge;
        const thick = Math.max(2, line.wall - line.edge);
        if (out > thick) return null;
        const bright = away < 0 ? 1 : 0;
        if (out > thick - 1) return TONES.wall[3 + bright];
        return TONES.wall[out < 1 || line.joint ? 0 : 1 + bright];
      }
      for (const [at, metal] of strips) {
        const d = Math.floor((x - at) * k);
        if (d === 0) return TONES[metal][line.joint ? 2 : 1];
        if (d === -1 || d === 1) return TONES[metal][0];
      }
      // Flagstones down the middle, planks under the lanterns, sea-green stone under the chest.
      const rail = x < RAIL ? 0 : x > WIDTH - RAIL ? 1 : -1;
      const kind = rail < 0 ? 'stone' : rail === lampSide ? 'plank' : 'tide';
      const wide = rail < 0 ? 14 : RAIL;
      const from = rail < 0 ? RAIL + (course % 2 ? 7 : 0) : rail * (WIDTH - RAIL);
      const slab = Math.floor((x - from) / wide);
      const u = (x - from) / wide - slab;
      const n = noise(course * 3.1 + slab * 17.7 + (rail + 1) * 5);
      let tone = Math.round(1.5 + line.near * 2.6 + (n - 0.5) * 1.7);
      if (line.joint || (rail < 0 && u * wide * k < 1)) tone -= 2;
      else if (line.lip) tone += 1;
      else if (k > 1.3) {
        const cell = Math.floor(v * 24) * 32 + Math.floor(u * 32);
        tone += wear[kind][Math.floor(n * 97) % wear[kind].length][cell];
        if (kind === 'tide' && course % 2) tone += wear.wave[0][cell];
      }
      let c = TONES[kind][Math.max(0, Math.min(7, tone))];
      // Moonlight from the left, and the glow of the keep's gate, each a flat wash over a whole stone.
      const lit = Math.max(0, 1 - (rail < 0 ? from + (slab + 0.5) * wide : rail * WIDTH) / 60);
      if (lit) c = mix(c, [150, 170, 255], lit * 0.13);
      const gleam = Math.max(0, 1 - (course * 8) / 42);
      return gleam ? mix(c, [190, 80, 230], gleam * 0.5) : c;
    });
    for (const x of [0, WIDTH]) {
      for (const row of lampRows) {
        const k = unit * depth(row);
        stamp(g, cel('lamp', k), sx(x, row) + (x ? 1 : -1) * k, sy(row) - 4 * k);
      }
    }
  }
  const lampRows = [8, 44, 80, 116, 152];

  function paintScene(side) {
    const [made, g] = layer(MARGIN);
    paintSky(g);
    paintSea(g);
    paintKeep(g);
    paintDeck(g, side);
    scene = made;
    sceneSide = side;
  }

  // -------------------------------------------------------------------------------------------
  // What moves

  function glow(kind, x, y, rx, ry = rx, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(light[kind], x - rx, y - ry, rx * 2, ry * 2);
    ctx.globalAlpha = 1;
  }

  /** The weapons' light on a cel that has just been put down at (x, y), standing at (col, row) on the causeway. */
  function shine(name, u, frame, x, y, col, row, much = 1) {
    ctx.globalCompositeOperation = 'lighter';
    for (const { id, power, lean } of falling(lights, col, row)) {
      if (power * much < 0.04) continue;
      ctx.globalAlpha = power * much;
      stamp(ctx, lit(name, u, frame, lean, rgbOf(id)), x, y);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function lampposts() {
    for (const x of [0, WIDTH]) {
      for (const row of lampRows) {
        const k = unit * depth(row);
        shine('lamp', k, 0, sx(x, row) + (x ? 1 : -1) * k, sy(row) - 4 * k, x, row);
      }
    }
  }

  function ambience(game, time) {
    const t = calm.matches ? 0 : time;
    ctx.globalCompositeOperation = 'lighter';
    // Stars that twinkle.
    const keep = WIDTH * unit * depth(START) * 1.65;
    for (let i = 0; i < 14; i++) {
      if (Math.abs(noise(i + 900) * w - cx) < keep && noise(i + 910) > 0.3) continue; // behind the walls
      const a = 0.5 + 0.5 * Math.sin(t * (1 + noise(i) * 2) + i * 9);
      glow('white', noise(i + 900) * w, noise(i + 910) * horizon * 0.8, 1 + a * 2, undefined, a * 0.8);
    }
    // Glints on the water, and the moon's road shimmering.
    ctx.fillStyle = '#cfe0ff';
    for (let i = 0; i < 44; i++) {
      const far = noise(i + 7) ** 1.5;
      const y = horizon + 6 + far * (h - horizon);
      const a = Math.max(0, Math.sin(t * (0.7 + noise(i + 3)) + i * 4));
      ctx.globalAlpha = a * (0.08 + far * 0.12);
      const len = Math.round(4 + far * 16);
      ctx.fillRect(Math.round(((noise(i + 90) * w + t * (3 + far * 7)) % (w + 40)) - 20), Math.round(y), len, 1);
    }
    ctx.fillStyle = '#ffe9b8';
    for (let i = 0; i < 10; i++) {
      const far = (i + 0.5) / 10;
      ctx.globalAlpha = 0.25 * Math.max(0, Math.sin(t * 2.2 + i * 2.1)) * (1 - far * 0.6);
      const half = Math.round(moon.r * (0.4 + far * 2.2));
      ctx.fillRect(moon.x - half, Math.round(horizon + 3 + far * far * (h - horizon) * 0.85), half * 2, far > 0.6 ? 2 : 1);
    }
    ctx.globalAlpha = 1;
    // The gate breathes.
    const span = WIDTH * unit * depth(START);
    const breath = 0.75 + 0.25 * Math.sin(t * 1.7) + (game.boss ? 0.3 : 0);
    glow('violet', cx, horizon - span * 0.12, span * 1.1 * breath, span * 0.8 * breath, 0.7);
    // Lamps along the parapets.
    for (const x of [0, WIDTH]) {
      for (const row of lampRows) {
        const k = unit * depth(row);
        const flicker = 0.85 + 0.15 * Math.sin(t * 11 + row + x) * Math.sin(t * 7.3 + row);
        glow('gold', sx(x, row) + (x ? 1 : -1) * k, sy(row) - 15.8 * k, 15 * k * flicker, undefined, 0.85);
        // And the pool of light each throws on the deck.
        glow('gold', sx(x ? WIDTH - 7 : 7, row), sy(row), 20 * k, 7 * k, 0.28 * flicker);
      }
    }
    // Arrows down the lantern rail, showing which way it runs.
    const lamps = game.vaultSide < 0 ? WIDTH - RAIL : 0;
    ctx.fillStyle = '#ffc463';
    const roll = (t * TILE_SPEED) % 20;
    ctx.globalAlpha = 0.18;
    for (let row = roll - 20; row < LENGTH; row += 20) {
      if (row < START + 4) continue;
      const wide = Math.max(1, Math.round(0.9 * unit * depth(row)));
      const tip = Math.round(sx(lamps + RAIL / 2, row + 4));
      ctx.beginPath();
      for (const end of [lamps + 6, lamps + RAIL - 6]) streak(ctx, sx(end, row), sy(row), tip, sy(row + 4), wide);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // What each kind of tile is lettered in and lit by, and the tones of its slab, line by line, from the atlas.
  const PLAQUE = {
    troops: { ink: '#4a2203', light: 'gold' },
    coins: { ink: '#0d3a52', light: 'ice' },
    relic: { ink: '#2c0a5c', light: 'violet' },
  };
  PRIZES.forEach((kind, frame) => {
    const tones = Array.from({ length: 14 }, (_, y) => `rgb(${[...peek('slab', frame, 6, y)].slice(0, 3)})`);
    Object.assign(PLAQUE[kind], { tones, frame });
  });

  function tile(side, y, kind, value, dim, time) {
    if (y < START) return;
    const x0 = side < 0 ? 2.5 : WIDTH - RAIL + 2.5;
    const x1 = side < 0 ? RAIL - 2.5 : WIDTH - 2.5;
    const look = PLAQUE[kind];
    const mid = sx((x0 + x1) / 2, y);
    const k = unit * depth(y);
    if (!dim) {
      ctx.globalCompositeOperation = 'lighter';
      glow(look.light, mid, sy(y), 16 * k, 7.5 * k, 0.55 + 0.12 * Math.sin(time * 5 + y));
      ctx.globalCompositeOperation = 'source-over';
    }
    const a = Math.round(sy(y - 3.6));
    const face = Math.max(4, Math.round(sy(y + 3.6)) - a);
    const front = Math.max(1, Math.round(1.1 * k));
    const rim = look.tones[0];
    ctx.globalAlpha = dim ? 0.6 : 1;
    // Line by line, following the rail as it widens: the rim, a bright lip, the face, then its front edge.
    for (let j = 0; j <= face + front; j++) {
      const row = y - 3.6 + (7.2 * Math.min(j, face)) / face;
      const left = Math.round(sx(x0, row));
      const right = Math.round(sx(x1, row));
      if (j === 0 || j === face + front) {
        ctx.fillStyle = rim;
        ctx.fillRect(left + 1, a + j, right - left - 2, 1);
        continue;
      }
      ctx.fillStyle = rim;
      ctx.fillRect(left, a + j, 1, 1);
      ctx.fillRect(right - 1, a + j, 1, 1);
      ctx.fillStyle = look.tones[j === 1 ? 1 : j < face ? 2 + Math.floor(((j - 2) / (face - 2)) * 9) : 11];
      ctx.fillRect(left + 1, a + j, right - left - 2, 1);
    }
    // The weapons' light catches its front edge, and creeps up the face.
    ctx.globalCompositeOperation = 'lighter';
    for (const { id, power } of falling(lights, (x0 + x1) / 2, dim ? VAULT_Y : y)) {
      if (power < 0.04) continue;
      ctx.fillStyle = `rgb(${rgbOf(id)})`;
      for (const [from, much] of [[0, 0.22], [0.55, 0.26], [1, 0.5]]) {
        const j0 = Math.max(1, Math.round(face * from));
        ctx.globalAlpha = power * much * (dim ? 0.6 : 1);
        for (let j = j0; j < face + front; j++) {
          const row = y - 3.6 + (7.2 * Math.min(j, face)) / face;
          const left = Math.round(sx(x0, row));
          ctx.fillRect(left + 1, a + j, Math.round(sx(x1, row)) - left - 2, 1);
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = dim ? 0.6 : 1;
    const my = a + Math.round(face / 2) + 1;
    const room = (x1 - x0) * k - 4;
    if (kind === 'relic') stamp(ctx, cel('star'), mid, my);
    else {
      const text = kind === 'troops' ? `+${short(value)}` : short(value);
      const size = fitting(text, room - (kind === 'coins' ? 9 : 0), face - 2);
      write(ctx, text, size, mid + (kind === 'coins' ? 4 : 0), my, look.ink);
      if (kind === 'coins') stamp(ctx, cel('pearl'), mid - measure(text, size) / 2 - 1, my);
    }
    ctx.globalAlpha = 1;
  }

  function seaChest(col, row, prize, time) {
    const [x, y, k] = [sx(col, row), sy(row), unit * depth(row)];
    ctx.globalCompositeOperation = 'lighter';
    glow(PLAQUE[prize].light, x, y - 4 * k, 15 * k, 12 * k, 0.6 + 0.2 * Math.sin(time * 3));
    ctx.globalCompositeOperation = 'source-over';
    stamp(ctx, cel('chest', k, PLAQUE[prize].frame), x, y);
    shine('chest', k, PLAQUE[prize].frame, x, y, col, VAULT_Y); // the light at the gate shines through to it
  }

  function gate(game, time) {
    const v = game.vault;
    if (!v) return;
    const x0 = v.side < 0 ? 0 : WIDTH - RAIL;
    const back = VAULT_Y - 4 - v.tiles.length * 9 - 2;
    seaChest(x0 + RAIL / 2, back, v.prize, time);
    for (let i = v.tiles.length - 1; i >= 0; i--) tile(v.side, VAULT_Y - 4 - i * 9, v.tiles[i].kind, v.tiles[i].value, true, time);

    // The door, more cracked the more it is worn.
    const k = unit * depth(VAULT_Y);
    const jolt = gateHit > 0 && !calm.matches ? Math.floor(Math.random() * 3) - 1 : 0;
    const worn = 1 - Math.max(0, v.hp / v.max);
    const cracks = Math.min(6, Math.floor(worn * 7));
    const mx = Math.round(sx(x0 + RAIL / 2, VAULT_Y)) + jolt;
    const base = Math.round(sy(VAULT_Y));
    stamp(ctx, cel('gate', k, cracks), mx, base);
    shine('gate', k, cracks, mx, base, x0 + RAIL / 2, VAULT_Y);
    // The seal in the middle says how much it will still take.
    const my = base - Math.round(7.1 * k);
    const r = Math.round(5.7 * k);
    ctx.fillStyle = '#062129';
    oval(ctx, mx, my, r, r);
    ctx.fillStyle = '#1f5c5c';
    hoop(ctx, mx, my, r, r, 2);
    ctx.fillStyle = gateHit > 0 ? '#ffffff' : '#7ff0d8';
    if (worn < 1) hoop(ctx, mx, my, r, r, 2, { from: -Math.PI / 2, to: -Math.PI / 2 + TAU * (1 - worn) });
    const text = short(Math.max(1, Math.ceil(v.hp)));
    write(ctx, text, fitting(text, r * 2 - 5, r), mx, my, '#eafffb', '#062129');
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) glow('teal', mx + side * 9.6 * k, base - 18.5 * k, 8 * k, undefined, 0.6);
    if (gateHit > 0) glow('teal', mx, my, r * 2.4, undefined, gateHit * 3);
    ctx.globalCompositeOperation = 'source-over';
  }

  function foe(f, time) {
    const k = unit * depth(f.y);
    const x = sx(f.x, f.y);
    const y = sy(f.y);
    const px = f.r * k * 1.2; // screen pixels for one unit of the figure
    const t = calm.matches ? 0 : time;
    if (f.kind === 'hexer') {
      ctx.fillStyle = 'rgba(100,255,220,0.5)';
      hoop(ctx, x, y, AURA * k, AURA * k * 0.5, 1, { dash: 4, shift: Math.floor(t * 9) });
    }
    ctx.fillStyle = 'rgba(2,3,16,0.42)';
    oval(ctx, x, y, px * 1.1, px * 0.38);
    if (f.slowT > 0) {
      ctx.fillStyle = 'rgba(160,230,255,0.4)';
      oval(ctx, x, y, px * 1.35, px * 0.5);
    }
    const pace = t * (f.boss ? 4 : 9) + f.phase;
    const step = Math.sin(pace);
    const hop = f.kind === 'shade' ? (2 + step) * px * 0.25 : Math.abs(step) * px * 0.1;
    const kind = f.boss === 'sealed' && f.immune ? 'sealedShut' : f.kind;
    const frame = STEPS[Math.floor((pace / TAU) * 4) & 3];
    if (f.faded) ctx.globalAlpha = 0.22;
    if (f.kind === 'bloat' || f.boss) {
      ctx.globalCompositeOperation = 'lighter';
      glow(f.boss ? 'violet' : 'ember', x, y - px * 1.1, px * (2.4 + step * 0.3), undefined, f.boss ? 0.45 : 0.5);
      ctx.globalCompositeOperation = 'source-over';
    }
    stamp(ctx, cel(kind, px, frame, f.rank ?? 0, f.hurt > 0), x, y - hop);
    ctx.globalAlpha = 1;
    if (!(f.hurt > 0)) shine(kind, px, frame, x, y - hop, f.x, f.y, f.faded ? 0.22 : 1);
    if (f.burnT > 0) {
      ctx.globalCompositeOperation = 'lighter';
      glow('ember', x + Math.sin(t * 17 + f.phase) * px * 0.3, y - px * (1.4 + 0.5 * Math.abs(Math.sin(t * 13 + f.phase))), px * 1.1);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  /** The wardens: lone keepers pacing from rail to rail ahead of the Watch. */
  function wardens(game, time) {
    const k = unit * depth(WARDEN_Y);
    const size = 3.4 * k;
    const t = calm.matches ? 0 : time;
    for (let i = 0; i < game.wardens; i++) {
      const at = wardenX(game, i);
      const x = sx(at, WARDEN_Y);
      const y = sy(WARDEN_Y);
      ctx.fillStyle = 'rgba(2,3,16,0.4)';
      oval(ctx, x, y, size, size * 0.36);
      const pace = t * 9 + i * 1.7;
      stamp(ctx, bearer(size, STEPS[Math.floor((pace / TAU) * 4) & 3], rgbOf(game.weapon)), x, y - Math.abs(Math.sin(pace)) * size * 0.14);
      ctx.globalCompositeOperation = 'lighter';
      glow('teal', x, y - size * 1.6, size * 3.2, size * 2.6, 0.5);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  function watch(game, time) {
    const { x: wx, n, guard } = game.squad;
    if (n <= 0) return;
    const reach = halfWidth(n);
    const x = sx(wx, SQUAD_Y);
    const y = sy(SQUAD_Y);
    const k = unit * depth(SQUAD_Y);
    const t = calm.matches ? 0 : time;
    const shown = Math.min(n, 40);
    const size = Math.max(2.3, Math.min(3.6, (reach / Math.sqrt(shown)) * 1.7)) * k;
    const keepers = [];
    for (let i = 0; i < shown; i++) {
      const spread = Math.sqrt((i + 0.5) / shown);
      const turn = i * 2.39996;
      keepers.push([Math.cos(turn) * spread * reach * 0.92, Math.sin(turn) * spread * reach * 0.42, i]);
    }
    const arms = carried(game); // every third keeper has the sidearm, if there is one
    keepers.sort((a, b) => a[1] - b[1]);
    for (const [dx, dy, i] of keepers) {
      const px = x + dx * k;
      const py = y + dy * k;
      ctx.fillStyle = 'rgba(2,3,16,0.4)';
      oval(ctx, px, py, size, size * 0.36);
      const pace = t * 6 + i * 1.7;
      stamp(ctx, bearer(size, STEPS[Math.floor((pace / TAU) * 4) & 3], rgbOf(arms[i % 3 === 2 ? arms.length - 1 : 0][0])), px, py - Math.abs(Math.sin(pace)) * size * 0.12);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const [id, share] of arms) {
      const flare = flares[id] ?? 0;
      glow(id, x, y - size * 2, (reach + 5) * k * (1 + flare * 0.07), (reach * 0.5 + 6) * k * (1 + flare * 0.06), Math.min(0.6, 0.28 * share * burning(id, time, flare, calm.matches)));
    }
    if (pulse > 0) glow('gold', x, y - size * 2, (reach + 5) * k * (1 + pulse * 0.5), (reach * 0.5 + 6) * k, pulse * 0.5);
    ctx.globalCompositeOperation = 'source-over';
    if (guard > 0) {
      ctx.fillStyle = `rgba(160,225,255,${0.55 + 0.25 * Math.sin(t * 5)})`;
      hoop(ctx, x, y - size, (reach + 3.5) * k, (reach * 0.42 + 5) * k, 2, { from: Math.PI, to: TAU });
      hoop(ctx, x, y, (reach + 3.5) * k, (reach * 0.42 + 2.5) * k);
    }
    // The head count, on a plate that swells as the Watch does.
    const label = short(n);
    const swell = Math.round(pulse * 2);
    const half = Math.ceil(measure(label, 'large') / 2) + 6 + swell;
    const mid = Math.round(x);
    const ly = Math.round(y + (reach * 0.42 + 6.5) * k);
    const tall = 10 + swell;
    for (const [inset, color] of [[0, '#0c0a24'], [1, hurt > 0.3 ? '#ff7b7b' : '#ffd56b'], [2, '#0b1430']]) {
      ctx.fillStyle = color;
      ctx.fillRect(mid - half + inset, ly - tall + inset + 2, (half - inset) * 2, (tall - inset - 2) * 2);
      ctx.fillRect(mid - half + inset + 2, ly - tall + inset, (half - inset - 2) * 2, (tall - inset) * 2);
    }
    write(ctx, label, 'large', mid, ly, hurt > 0.3 ? '#ffb0b0' : '#fff3b0');
  }

  function shots(game) {
    ctx.globalCompositeOperation = 'lighter';
    const byWeapon = {};
    for (const shot of game.shots) (byWeapon[shot.w] ??= []).push(shot);
    for (const [id, list] of Object.entries(byWeapon)) {
      const weapon = WEAPONS[id];
      // Each shot's light runs along the stones beneath it. The more there are, the less each adds.
      const { reach, power } = GLOWS[id].shot;
      for (const shot of list) {
        const d = unit * depth(shot.y);
        glow(id, sx(shot.x, shot.y), sy(shot.y), reach * 0.7 * d, reach * 0.35 * d, power * Math.min(0.35, 4 / list.length));
      }
      if (weapon.splash) {
        ctx.globalCompositeOperation = 'source-over';
        for (const shot of list) {
          const x = sx(shot.x, shot.y);
          const y = sy(shot.y) - 3 * unit * depth(shot.y);
          const r = 1.7 * unit * depth(shot.y);
          stamp(ctx, cel('keg', r), x, y);
          ctx.globalCompositeOperation = 'lighter';
          glow(id, x, y - r, r * 2.6);
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.globalCompositeOperation = 'lighter';
        continue;
      }
      const tail = weapon.pierce ? 0.06 : id === 'storm' ? 0.035 : 0.04;
      const trace = (wide) => {
        ctx.beginPath();
        for (const shot of list) {
          const lift = 2.5 * unit * depth(shot.y);
          const [bx, by] = [shot.x - shot.vx * tail, shot.y - shot.vy * tail];
          streak(ctx, sx(shot.x, shot.y), sy(shot.y) - lift, sx(bx, by), sy(by) - lift, wide);
        }
        ctx.fill();
      };
      ctx.fillStyle = weapon.color;
      ctx.globalAlpha = 0.55;
      trace(weapon.pierce ? 3 : 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      trace(1);
      for (const shot of list) {
        const d = unit * depth(shot.y);
        glow(id, sx(shot.x, shot.y), sy(shot.y) - 2.5 * d, (id === 'pitch' ? 3.6 : 2.2) * d, undefined, 0.8);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function decals(dt) {
    for (const stain of stains) {
      stain.life -= dt;
      const k = unit * depth(stain.y);
      ctx.fillStyle = `rgba(14,4,30,${Math.min(0.4, stain.life * 0.2)})`;
      oval(ctx, sx(stain.x, stain.y), sy(stain.y), stain.r * k * 1.5, stain.r * k * 0.6);
    }
    stains = stains.filter((stain) => stain.life > 0);
  }

  function effects(game, dt) {
    for (const s of sparks) {
      if (s.glow) continue;
      s.life -= dt;
      s.vy += (260 / dot) * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      ctx.globalAlpha = Math.max(0, s.life / s.max);
      ctx.fillStyle = s.color;
      const size = Math.max(1, Math.round(s.size * 2 * (0.5 + 0.5 * (s.life / s.max))));
      ctx.fillRect(Math.round(s.x - size / 2), Math.round(s.y - size / 2), size, size);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const s of sparks) {
      if (!s.glow) continue;
      s.life -= dt;
      s.vy += (120 / dot) * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      glow(s.glow, s.x, s.y, s.size * 3, undefined, Math.max(0, s.life / s.max));
    }
    sparks = sparks.filter((s) => s.life > 0);
    for (const ring of rings) {
      ring.life -= dt;
      const t = 1 - Math.max(0, ring.life / ring.max);
      const grow = 1 - (1 - t) ** 3;
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.fillStyle = ring.color;
      hoop(ctx, ring.x, ring.y, ring.r * grow, ring.r * grow * 0.55, (ring.wide / dot) * (1 - t) + 1);
    }
    rings = rings.filter((ring) => ring.life > 0);
    for (const bolt of bolts) {
      bolt.life -= dt;
      ctx.globalAlpha = Math.max(0, bolt.life / 0.14);
      for (const [color, wide] of [['#b88cff', 3], ['#ffffff', 1]]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        bolt.points.forEach((p, i, all) => i && streak(ctx, ...all[i - 1], ...p, wide));
        ctx.fill();
      }
    }
    bolts = bolts.filter((bolt) => bolt.life > 0);
    // Motes of lantern light flying to the Watch.
    const home = [sx(game.squad.x, SQUAD_Y), sy(SQUAD_Y) - 10 / dot];
    for (const orb of orbs) {
      orb.t += dt / 0.4;
      const t = Math.min(1, orb.t);
      const u = 1 - t;
      const x = u * u * orb.x0 + 2 * u * t * orb.mx + t * t * home[0];
      const y = u * u * orb.y0 + 2 * u * t * orb.my + t * t * home[1];
      glow(orb.kind, x, y, 9 / dot, undefined, 0.9);
      if (t >= 1) pulse = 1;
    }
    orbs = orbs.filter((orb) => orb.t < 1);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    for (const word of words) {
      word.life -= dt;
      word.y -= (38 / dot) * dt;
      ctx.globalAlpha = Math.min(1, word.life * 3);
      write(ctx, word.text, word.size, word.x, word.y, word.color, '#0c0a24');
    }
    words = words.filter((word) => word.life > 0);
    ctx.globalAlpha = 1;
  }

  function burst(x, y, color, count, speed, glowKind = null, size = 2.6) {
    count = Math.min(count, budget);
    budget -= count;
    speed /= dot;
    size /= dot;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * TAU;
      const v = speed * (0.35 + Math.random() * 0.65);
      const max = 0.3 + Math.random() * 0.35;
      sparks.push({
        x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v * 0.7 - speed * 0.5,
        life: max, max, color, size: size * (0.6 + Math.random() * 0.8), glow: glowKind,
      });
    }
  }
  const say = (x, y, text, color, size = 'mid') => {
    if (words.length < 16) words.push({ x: x + (Math.random() - 0.5) * (18 / dot), y, text, life: 1, color, size });
  };

  return {
    resize,
    reset() {
      sparks = [];
      rings = [];
      words = [];
      bolts = [];
      stains = [];
      orbs = [];
      flares = {};
      flashes = [];
      shake = hurt = flash = pulse = gateHit = 0;
    },
    /** Which spot across the causeway a point on the screen stands for, at the Watch's row. */
    across: (clientX) => WIDTH / 2 + (clientX - canvas.getBoundingClientRect().left - cx * dot) / (unit * dot * depth(SQUAD_Y)),
    /** Shows what one engine event looked like. */
    show(event) {
      const x = sx(event.x ?? 0, event.y ?? 0);
      const y = sy(event.y ?? 0);
      const k = unit * depth(event.y ?? 0);
      switch (event.t) {
        case 'shoot': flares[event.w] = 1; break;
        case 'hit': burst(x, y - 3 * k, null, 1, 50, event.w, 1.6); break;
        case 'kill': {
          const color = ranked(FOES[event.kind]?.color ?? BOSS_COLOR[event.kind], event.rank ?? 0);
          burst(x, y - event.r * k, shade(color, -0.2), event.boss ? 40 : 5, event.boss ? 300 : 110, null, event.boss ? 5 : 2.4 + event.r * 0.4);
          if (stains.length < 70) stains.push({ x: event.x, y: event.y, r: event.r, life: 4 });
          if (rings.length < 14) rings.push({ x, y, r: event.r * k * 2.2, life: 0.25, max: 0.25, color: shade(color, 0.4), wide: 3 });
          if (event.boss) {
            budget = 60;
            burst(x, y - event.r * k, null, 50, 320, 'violet', 5);
            rings.push({ x, y, r: w * 0.7, life: 0.8, max: 0.8, color: '#e9c8ff', wide: 10 });
            shake = 18;
            flash = 0.7;
          }
          break;
        }
        case 'chip':
          gateHit = 0.08;
          burst(x, y - 8 * k, null, 1, 90, 'teal', 1.8);
          break;
        case 'gain':
          say(x, y - 30 / dot, `+${short(event.value)}`, '#ffe27a', 'large');
          for (let i = 0; i < 3 && orbs.length < 24; i++) orbs.push({ x0: x, y0: y - 6 / dot, mx: x + ((Math.random() - 0.5) * 90) / dot, my: y - (50 + Math.random() * 50) / dot, t: -i * 0.12, kind: 'gold' });
          break;
        case 'pearls':
          say(x, y - 30 / dot, `+${short(event.value)} pearls`, '#dff6ff');
          for (let i = 0; i < 3 && orbs.length < 24; i++) orbs.push({ x0: x, y0: y - 6 / dot, mx: x + ((Math.random() - 0.5) * 90) / dot, my: y - (50 + Math.random() * 50) / dot, t: -i * 0.12, kind: 'ice' });
          break;
        case 'relic': flash = 0.4; break;
        case 'bite':
          say(x, y - 36 / dot, `−${short(event.value)}`, '#ff7b7b', 'large');
          burst(x, y - 10 / dot, '#1c5c6e', 6, 140);
          shake = Math.max(shake, 7);
          hurt = 1;
          break;
        case 'guard': rings.push({ x, y, r: 26 / dot, life: 0.3, max: 0.3, color: '#a8e4ff', wide: 4 }); break;
        case 'eat': say(x, y - 20 / dot, 'snatched!', '#ffb36b'); break;
        case 'crit': say(x, y - 22 / dot, '!!', '#ffffff'); break;
        case 'boom':
          if (rings.length < 14) rings.push({ x, y, r: event.r * k * 1.3, life: 0.35, max: 0.35, color: '#ffc37a', wide: 6 });
          burst(x, y - 2 * k, null, 6, 160, 'ember', 3);
          if (flashes.length < 12) flashes.push({ id: 'blast', x: event.x, y: event.y, reach: event.r * 3, power: 0.9, life: 0.35, max: 0.35 });
          shake = Math.max(shake, 3);
          break;
        case 'zap':
          if (flashes.length < 12) flashes.push({ id: 'storm', ...event.points[0], reach: 26, power: 0.7, life: 0.3, max: 0.3 });
          if (bolts.length < 10) {
            const points = [];
            event.points.forEach((p, i) => {
              const px = sx(p.x, p.y);
              const py = sy(p.y) - 5 * unit * depth(p.y);
              if (i) {
                const last = points[points.length - 1];
                points.push([(last[0] + px) / 2 + ((Math.random() - 0.5) * 14) / dot, (last[1] + py) / 2 + ((Math.random() - 0.5) * 14) / dot]);
              }
              points.push([px, py]);
            });
            bolts.push({ points, life: 0.14 });
          }
          break;
        case 'vault': {
          budget = 60;
          const vx = sx(event.side < 0 ? RAIL / 2 : WIDTH - RAIL / 2, VAULT_Y);
          const vy = sy(VAULT_Y) - 8 * unit * depth(VAULT_Y);
          burst(vx, vy, '#2f9a98', 18, 260, null, 4);
          burst(vx, vy, null, 24, 240, 'teal', 4);
          rings.push({ x: vx, y: sy(VAULT_Y), r: 90 / dot, life: 0.5, max: 0.5, color: '#9ff5e2', wide: 8 });
          shake = 10;
          flash = 0.3;
          break;
        }
        case 'rally':
          rings.push({ x: sx(WIDTH / 2, SQUAD_Y), y: sy(SQUAD_Y), r: w, life: 0.8, max: 0.8, color: '#ffe27a', wide: 12 });
          shake = 14;
          flash = 0.8;
          break;
        default:
      }
    },
    repaint,
    draw(game, time, dt) {
      if (time - probed > 1 || time < probed) {
        probed = time;
        if (lost()) repaint();
      }
      budget = 28;
      for (const id in flares) flares[id] = Math.max(0, flares[id] - dt / 0.25);
      for (const each of flashes) each.life -= dt;
      flashes = flashes.filter((each) => each.life > 0);
      lights = lightsIn(game, { time, flares, flashes: calm.matches ? [] : flashes, still: calm.matches });
      gateHit = Math.max(0, gateHit - dt);
      pulse = Math.max(0, pulse - dt * 3);
      hurt = Math.max(0, hurt - dt * 2.2);
      flash = Math.max(0, flash - dt * 2.5);
      if (!scene || sceneSide !== game.vaultSide) paintScene(game.vaultSide);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.save();
      if (shake > 0.3 && !calm.matches) ctx.translate(...[0, 0].map(() => Math.round(((Math.random() - 0.5) * shake) / dot)));
      shake *= Math.exp(-dt * 9);
      ctx.drawImage(scene, -MARGIN, -MARGIN);
      ambience(game, time);
      lampposts();
      decals(dt);
      gate(game, time);
      for (const each of game.tiles) tile(each.side, each.y, each.kind, each.value, false, time);
      // The light of the Watch's weapons on the stones.
      ctx.globalCompositeOperation = 'lighter';
      const k = unit * depth(SQUAD_Y);
      const reach = halfWidth(game.squad.n);
      for (const [id, share] of game.squad.n > 0 ? carried(game) : []) {
        const { reach: far, power } = GLOWS[id];
        glow(id, sx(game.squad.x, SQUAD_Y), sy(SQUAD_Y), (reach + far * 0.42) * k, (reach * 0.5 + far * 0.24) * k, Math.min(0.8, 0.85 * power * share * burning(id, time, flares[id], calm.matches)));
      }
      ctx.globalCompositeOperation = 'source-over';
      const order = game.foes.slice().sort((a, b) => a.y - b.y);
      for (const each of order) foe(each, time);
      // Murk hangs in the keep's gate; what comes out of it comes out of the dark.
      const fog = ctx.createLinearGradient(0, horizon - 14, 0, sy(34));
      fog.addColorStop(0, 'rgba(120,60,170,0)');
      fog.addColorStop(0.35, 'rgba(96,48,150,0.5)');
      fog.addColorStop(1, 'rgba(60,30,110,0)');
      ctx.fillStyle = fog;
      ctx.fillRect(-10, horizon - 14, w + 20, sy(34) - horizon + 14);
      shots(game);
      wardens(game, time);
      watch(game, time);
      effects(game, dt);
      ctx.restore();
      ctx.drawImage(veil, 0, 0);
      if (hurt > 0) {
        const red = ctx.createRadialGradient(w / 2, h * 0.6, Math.min(w, h) * 0.3, w / 2, h * 0.6, Math.max(w, h) * 0.7);
        red.addColorStop(0, 'rgba(255,40,70,0)');
        red.addColorStop(1, `rgba(255,40,70,${hurt * 0.45})`);
        ctx.fillStyle = red;
        ctx.fillRect(0, 0, w, h);
      }
      if (flash > 0 && !calm.matches) {
        ctx.fillStyle = `rgba(255,250,235,${flash * 0.5})`;
        ctx.fillRect(0, 0, w, h);
      }
    },
  };
}
