// Draws the causeway on the canvas: the night sea, the keep the Murk pours from, the lamp-lit deck,
// the Watch, and every spark. The scenery is painted once into a layer; the rest is drawn each frame.
import { WIDTH, LENGTH, SQUAD_Y, RAIL, VAULT_Y, AURA, WARDEN_Y, halfWidth, wardenX } from './engine.js';
import { WEAPONS, FOES, BOSSES } from './content.js';
import { sprite, glowSprite, forgetSprites, shade, ranked } from './art.js';

const TAU = Math.PI * 2;
const FAR = 0.45; // how much smaller the far end is drawn
const START = -14; // where the deck meets the keep
const END = LENGTH + 10;
const TILE_SPEED = 24;
const BOSS_COLOR = Object.fromEntries(BOSSES.map((boss) => [boss.id, boss.color]));
const FONT = "ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, sans-serif";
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

// Cracks across the chest's gate, as fractions of its door, shown one by one as it weakens.
const CRACKS = [
  [[0.1, 0.1], [0.3, 0.3], [0.22, 0.5]], [[0.9, 0.15], [0.7, 0.4], [0.8, 0.62]], [[0.5, 0], [0.42, 0.2]],
  [[0.15, 0.95], [0.35, 0.72], [0.3, 0.55]], [[0.85, 0.95], [0.68, 0.78]], [[0.5, 1], [0.6, 0.8], [0.5, 0.7]],
];

export function createView(canvas) {
  const ctx = canvas.getContext('2d');
  const LIGHTS = {
    gold: '255,208,110', teal: '110,240,215', violet: '190,110,255',
    white: '255,250,235', ember: '255,140,70', ice: '150,225,255',
  };
  const light = {};
  let probed = 0;
  function paintLights() {
    for (const [name, rgb] of Object.entries(LIGHTS)) light[name] = glowSprite(rgb);
  }
  paintLights();
  const shotLight = { bow: 'gold', grape: 'ember', harpoon: 'white', rime: 'ice', keg: 'ember', storm: 'violet', pitch: 'ember' };

  let w = 360;
  let h = 640;
  let ratio = 1;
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
  let muzzle = 0;
  let pulse = 0; // the Watch glows when it grows
  let gateHit = 0;
  let sparks = []; // { x, y, vx, vy, life, max, color, size, glow, pull }
  let rings = []; // { x, y, r, life, max, color, wide }
  let words = []; // { x, y, text, life, color, size }
  let bolts = []; // { points, life }
  let stains = []; // { x, y, r, life } in causeway units
  let orbs = []; // { x0, y0, mx, my, t } flying to the Watch
  let budget = 0; // sparks still allowed this frame

  const depth = (y) => FAR + (1 - FAR) * (y / LENGTH);
  const sx = (x, y) => cx + (x - WIDTH / 2) * unit * depth(y);
  const sy = (y) => {
    const t = y / LENGTH;
    return top + ((FAR * t + ((1 - FAR) * t * t) / 2) / (FAR + (1 - FAR) / 2)) * roadH;
  };

  function layer() {
    const made = document.createElement('canvas');
    made.width = Math.round(w * ratio);
    made.height = Math.round(h * ratio);
    const g = made.getContext('2d');
    g.scale(ratio, ratio);
    return [made, g];
  }

  function resize() {
    ratio = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth || 360;
    h = canvas.clientHeight || 640;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    top = Math.max(118, h * 0.2);
    roadH = h - top + 4;
    unit = Math.min((w * 0.93) / WIDTH, (roadH * 0.82) / WIDTH);
    cx = w / 2;
    horizon = sy(START);
    // The moon rises over the keep's wall, beside its left tower.
    const span = WIDTH * unit * depth(START);
    const r = Math.max(13, Math.min(22, w * 0.04));
    moon = { x: Math.max(r + 6, cx - span * 0.89 - r * 0.6), y: horizon - span * 0.3 - r - 5, r };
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

  function quad(g, x0, x1, y0, y1) {
    g.beginPath();
    g.moveTo(sx(x0, y0), sy(y0));
    g.lineTo(sx(x1, y0), sy(y0));
    g.lineTo(sx(x1, y1), sy(y1));
    g.lineTo(sx(x0, y1), sy(y1));
    g.closePath();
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

  function paintSky(g) {
    const sky = g.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#060820');
    sky.addColorStop(0.45, '#161a4c');
    sky.addColorStop(0.8, '#3a2c6c');
    sky.addColorStop(1, '#7c4d7e');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, horizon + 1);
    for (let i = 0; i < 90; i++) {
      const y = noise(i + 40) ** 1.6 * horizon * 0.92;
      g.globalAlpha = 0.25 + noise(i + 9) * 0.7;
      g.fillStyle = noise(i + 5) > 0.8 ? '#ffe9c0' : '#dfe6ff';
      const size = noise(i + 77) > 0.9 ? 2 : 1.2;
      g.fillRect(noise(i) * w, y, size, size);
    }
    g.globalAlpha = 1;
    // The moon.
    const halo = g.createRadialGradient(moon.x, moon.y, moon.r * 0.6, moon.x, moon.y, moon.r * 7);
    halo.addColorStop(0, 'rgba(255,240,200,0.5)');
    halo.addColorStop(0.25, 'rgba(210,190,255,0.16)');
    halo.addColorStop(1, 'rgba(210,190,255,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, w, horizon);
    const disc = g.createRadialGradient(moon.x - moon.r * 0.3, moon.y - moon.r * 0.3, 1, moon.x, moon.y, moon.r);
    disc.addColorStop(0, '#fffbe6');
    disc.addColorStop(1, '#f1d9a0');
    g.fillStyle = disc;
    g.beginPath();
    g.arc(moon.x, moon.y, moon.r, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(190,150,110,0.3)';
    for (const [dx, dy, r] of [[0.3, -0.2, 0.22], [-0.35, 0.3, 0.16], [0.1, 0.45, 0.12], [-0.2, -0.45, 0.1]]) {
      g.beginPath();
      g.arc(moon.x + dx * moon.r, moon.y + dy * moon.r, r * moon.r, 0, TAU);
      g.fill();
    }
    // Long thin clouds.
    for (let i = 0; i < 5; i++) {
      const x = noise(i + 300) * w;
      const y = horizon * (0.25 + noise(i + 310) * 0.6);
      const len = w * (0.25 + noise(i + 320) * 0.3);
      const cloud = g.createLinearGradient(0, y - 5, 0, y + 6);
      cloud.addColorStop(0, 'rgba(150,130,200,0.28)');
      cloud.addColorStop(1, 'rgba(20,18,60,0.4)');
      g.fillStyle = cloud;
      g.beginPath();
      g.ellipse(x, y, len, 4 + noise(i + 330) * 4, 0, 0, TAU);
      g.fill();
    }
  }

  function paintSea(g) {
    const sea = g.createLinearGradient(0, horizon, 0, h);
    sea.addColorStop(0, '#6a5590');
    sea.addColorStop(0.06, '#34407e');
    sea.addColorStop(0.4, '#14275a');
    sea.addColorStop(1, '#060f2a');
    g.fillStyle = sea;
    g.fillRect(0, horizon, w, h - horizon);
    // The moon's road on the water.
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const y = horizon + 3 + t * t * (h - horizon) * 0.9;
      const half = (5 + t * 46) * (0.5 + noise(i + 500));
      g.fillStyle = `rgba(255,236,190,${0.4 * (1 - t) + 0.04})`;
      g.fillRect(moon.x - half + (noise(i + 520) - 0.5) * 16 * t, y, half * 2, 1 + t * 1.6);
    }
    // Far sea stacks, in two rows.
    for (const [tone, scale, seed] of [['#2b2a63', 1, 0], ['#17183f', 1.5, 50]]) {
      g.fillStyle = tone;
      for (let i = 0; i < 7; i++) {
        const x = noise(i + seed + 600) * w;
        if (Math.abs(x - cx) < w * 0.24) continue;
        const wide = (14 + noise(i + seed + 610) * 28) * scale;
        const tall = (8 + noise(i + seed + 620) * 22) * scale;
        g.beginPath();
        g.moveTo(x - wide, horizon + 2);
        g.quadraticCurveTo(x - wide * 0.5, horizon - tall * 1.1, x - wide * 0.1, horizon - tall);
        g.quadraticCurveTo(x + wide * 0.4, horizon - tall * 0.7, x + wide, horizon + 2);
        g.fill();
      }
    }
    // Mist where sea meets sky.
    const mist = g.createLinearGradient(0, horizon - 16, 0, horizon + 26);
    mist.addColorStop(0, 'rgba(190,150,200,0)');
    mist.addColorStop(0.45, 'rgba(190,150,200,0.36)');
    mist.addColorStop(1, 'rgba(190,150,200,0)');
    g.fillStyle = mist;
    g.fillRect(0, horizon - 16, w, 42);
    // Rocks beside the causeway, with foam at their feet.
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const row = 20 + noise(i + 700) * 110;
      const x = sx(side < 0 ? -16 - noise(i + 710) * 22 : WIDTH + 16 + noise(i + 710) * 22, row);
      const y = sy(row);
      const size = (5 + noise(i + 720) * 7) * unit * depth(row) * 0.6;
      g.fillStyle = 'rgba(200,225,255,0.22)';
      g.beginPath();
      g.ellipse(x, y, size * 1.5, size * 0.35, 0, 0, TAU);
      g.fill();
      const rock = g.createLinearGradient(x - size, y - size, x + size, y);
      rock.addColorStop(0, '#4b4f86');
      rock.addColorStop(1, '#0c1030');
      g.fillStyle = rock;
      g.beginPath();
      g.moveTo(x - size, y);
      g.lineTo(x - size * 0.5, y - size * 0.9);
      g.lineTo(x + size * 0.1, y - size * 1.25);
      g.lineTo(x + size * 0.8, y - size * 0.5);
      g.lineTo(x + size, y);
      g.fill();
    }
  }

  function paintKeep(g) {
    const span = WIDTH * unit * depth(START); // the deck's width where it meets the gate
    const base = horizon + 1;
    const ink = g.createLinearGradient(0, base - span * 0.8, 0, base);
    ink.addColorStop(0, '#191a46');
    ink.addColorStop(1, '#090a22');
    g.fillStyle = ink;
    // The curtain wall with its battlements.
    const wallW = span * 1.5;
    const wallH = span * 0.3;
    g.fillRect(cx - wallW, base - wallH, wallW * 2, wallH);
    const tooth = wallW / 11;
    for (let i = 0; i < 22; i += 2) g.fillRect(cx - wallW + i * tooth, base - wallH - tooth * 0.45, tooth, tooth * 0.5);
    // Towers.
    for (const [dx, tw, th] of [[-0.72, 0.17, 0.62], [0.72, 0.17, 0.62], [-1.45, 0.13, 0.44], [1.45, 0.13, 0.44]]) {
      const x = cx + dx * span;
      const half = tw * span;
      const tall = th * span;
      g.fillRect(x - half, base - tall, half * 2, tall);
      g.beginPath();
      g.moveTo(x - half * 1.25, base - tall);
      g.lineTo(x, base - tall - half * 2.1);
      g.lineTo(x + half * 1.25, base - tall);
      g.fill();
      g.fillStyle = 'rgba(210,150,255,0.85)';
      g.fillRect(x - 1, base - tall * 0.78, 2, 4);
      g.fillRect(x - 1, base - tall * 0.5, 2, 4);
      g.fillStyle = ink;
    }
    // Moonlight on the left edges.
    g.fillStyle = 'rgba(170,170,240,0.18)';
    g.fillRect(cx - wallW, base - wallH, wallW * 2, 1.5);
    for (const dx of [-0.72, 0.72]) g.fillRect(cx + dx * span - 0.17 * span, base - 0.62 * span, 1.5, 0.62 * span);
    // The gate: a pointed arch with a deep violet throat.
    const half = span * 0.52;
    const arch = () => {
      g.beginPath();
      g.moveTo(cx - half, base + 2);
      g.lineTo(cx - half, base - span * 0.2);
      g.quadraticCurveTo(cx - half, base - span * 0.42, cx, base - span * 0.5);
      g.quadraticCurveTo(cx + half, base - span * 0.42, cx + half, base - span * 0.2);
      g.lineTo(cx + half, base + 2);
      g.closePath();
    };
    arch();
    const throat = g.createRadialGradient(cx, base - span * 0.1, 2, cx, base - span * 0.1, span * 0.6);
    throat.addColorStop(0, '#ff9ae6');
    throat.addColorStop(0.35, '#a13bd6');
    throat.addColorStop(1, '#2a0d52');
    g.fillStyle = throat;
    g.fill();
    g.strokeStyle = '#05061a';
    g.lineWidth = 3;
    arch();
    g.stroke();
  }

  function paintDeck(g, side) {
    // The deck's shadow on the water.
    g.fillStyle = 'rgba(2,4,18,0.45)';
    quad(g, -5, WIDTH + 5, START, END);
    g.fill();
    const lamps = side < 0 ? WIDTH - RAIL : 0; // the lantern rail's left edge
    const chest = side < 0 ? 0 : WIDTH - RAIL;
    for (let row = START; row < END; row += 8) {
      const near = (row - START) / (END - START);
      const odd = Math.round((row - START) / 8) % 2;
      // Flagstones down the middle.
      for (let i = -1; i < 4; i++) {
        const x0 = Math.max(RAIL, RAIL + i * 14 + (odd ? 7 : 0));
        const x1 = Math.min(WIDTH - RAIL, RAIL + (i + 1) * 14 + (odd ? 7 : 0));
        if (x1 <= x0) continue;
        const n = noise(row * 3.1 + i * 17.7);
        g.fillStyle = `hsl(${228 + n * 14},${16 + n * 6}%,${17 + n * 8 + near * 13}%)`;
        quad(g, x0, x1, row, row + 8);
        g.fill();
        if (noise(row + i * 5.3) > 0.86) {
          // Moss, or a crack.
          const mx = x0 + (x1 - x0) * noise(row * 1.7 + i);
          g.fillStyle = 'rgba(70,140,110,0.13)';
          g.beginPath();
          g.ellipse(sx(mx, row + 4), sy(row + 4), 4 * unit * depth(row), 1.6 * unit * depth(row), 0, 0, TAU);
          g.fill();
        }
      }
      // Planks under the lanterns, sea-green stone under the chest.
      const n = noise(row * 7.3);
      g.fillStyle = `hsl(${26 + n * 8},${34 + n * 10}%,${15 + n * 5 + near * 9}%)`;
      quad(g, lamps, lamps + RAIL, row, row + 8);
      g.fill();
      g.fillStyle = `hsl(${186 + n * 10},${34 + n * 8}%,${13 + n * 5 + near * 8}%)`;
      quad(g, chest, chest + RAIL, row, row + 8);
      g.fill();
      if (odd) {
        // A wave cut into the chest rail.
        g.strokeStyle = 'rgba(140,240,220,0.22)';
        g.lineWidth = Math.max(1, 0.5 * unit * depth(row));
        g.beginPath();
        for (let i = 0; i <= 8; i++) {
          const x = chest + 5 + (i * (RAIL - 10)) / 8;
          const y = row + 4 + Math.sin(i * 1.6) * 1.2;
          if (i) g.lineTo(sx(x, y), sy(y));
          else g.moveTo(sx(x, y), sy(y));
        }
        g.stroke();
      }
      // Mortar.
      g.strokeStyle = 'rgba(4,6,22,0.6)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(sx(0, row), sy(row));
      g.lineTo(sx(WIDTH, row), sy(row));
      for (let i = 0; i < 4; i++) {
        const x = RAIL + i * 14 + (odd ? 7 : 0);
        if (x <= RAIL || x >= WIDTH - RAIL) continue;
        g.moveTo(sx(x, row), sy(row));
        g.lineTo(sx(x, row + 8), sy(row + 8));
      }
      g.stroke();
    }
    // Brass strips along the lantern rail, bronze along the chest's.
    for (const [x, color] of [[lamps, '#d9a557'], [lamps + RAIL, '#d9a557'], [chest, '#4fb3a6'], [chest + RAIL, '#4fb3a6']]) {
      if (x <= 0 || x >= WIDTH) continue;
      g.strokeStyle = 'rgba(4,6,22,0.7)';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(sx(x, START), sy(START));
      g.lineTo(sx(x, END), sy(END));
      g.stroke();
      g.strokeStyle = color;
      g.globalAlpha = 0.7;
      g.lineWidth = 1.5;
      g.stroke();
      g.globalAlpha = 1;
    }
    // Moonlight from the left, and the dark under the keep's gate.
    g.save();
    quad(g, 0, WIDTH, START, END);
    g.clip();
    const moonlit = g.createLinearGradient(sx(0, 80), 0, sx(WIDTH, 80), 0);
    moonlit.addColorStop(0, 'rgba(150,170,255,0.16)');
    moonlit.addColorStop(0.6, 'rgba(150,170,255,0)');
    g.fillStyle = moonlit;
    g.fillRect(0, horizon, w, h);
    const throat = g.createLinearGradient(0, horizon, 0, sy(26));
    throat.addColorStop(0, 'rgba(190,80,230,0.55)');
    throat.addColorStop(1, 'rgba(190,80,230,0)');
    g.fillStyle = throat;
    g.fillRect(0, horizon, w, sy(26) - horizon);
    g.restore();
    // Parapets, seen from inside, and the lamp posts standing on them.
    for (const x of [0, WIDTH]) {
      const lift = (row) => 5 * unit * depth(row);
      g.beginPath();
      g.moveTo(sx(x, START), sy(START));
      g.lineTo(sx(x, END), sy(END));
      g.lineTo(sx(x, END), sy(END) - lift(END));
      g.lineTo(sx(x, START), sy(START) - lift(START));
      g.closePath();
      const stone = g.createLinearGradient(0, horizon, 0, h);
      stone.addColorStop(0, '#15173c');
      stone.addColorStop(1, '#2a2f5c');
      g.fillStyle = stone;
      g.fill();
      g.strokeStyle = x ? '#3b4278' : '#565fa0';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(sx(x, END), sy(END) - lift(END));
      g.lineTo(sx(x, START), sy(START) - lift(START));
      g.stroke();
      for (const row of lampRows) {
        const k = unit * depth(row);
        const px = sx(x, row);
        const py = sy(row) - 5 * k;
        g.fillStyle = '#0b0d28';
        g.fillRect(px - 0.9 * k, py - 9 * k, 1.8 * k, 9 * k);
        g.fillRect(px - 1.8 * k, py - 10 * k, 3.6 * k, 1.2 * k);
        g.fillStyle = '#ffe9a8';
        g.fillRect(px - 1.2 * k, py - 13.4 * k, 2.4 * k, 3.4 * k);
        g.strokeStyle = '#0b0d28';
        g.lineWidth = Math.max(1, 0.5 * k);
        g.strokeRect(px - 1.2 * k, py - 13.4 * k, 2.4 * k, 3.4 * k);
        g.beginPath();
        g.moveTo(px - 1.9 * k, py - 13.4 * k);
        g.lineTo(px, py - 15.6 * k);
        g.lineTo(px + 1.9 * k, py - 13.4 * k);
        g.fillStyle = '#0b0d28';
        g.fill();
      }
    }
  }
  const lampRows = [8, 44, 80, 116, 152];

  function paintScene(side) {
    const [made, g] = layer();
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

  function ambience(game, time) {
    const t = calm.matches ? 0 : time;
    ctx.globalCompositeOperation = 'lighter';
    // Stars that twinkle.
    for (let i = 0; i < 14; i++) {
      const a = 0.5 + 0.5 * Math.sin(t * (1 + noise(i) * 2) + i * 9);
      glow('white', noise(i + 900) * w, noise(i + 910) * horizon * 0.8, 2 + a * 3, undefined, a * 0.8);
    }
    // Glints on the water, and the moon's road shimmering.
    ctx.fillStyle = '#cfe0ff';
    for (let i = 0; i < 44; i++) {
      const far = noise(i + 7) ** 1.5;
      const y = horizon + 6 + far * (h - horizon);
      const a = Math.max(0, Math.sin(t * (0.7 + noise(i + 3)) + i * 4));
      ctx.globalAlpha = a * (0.08 + far * 0.12);
      const len = 6 + far * 26;
      ctx.fillRect(((noise(i + 90) * w + t * (4 + far * 10)) % (w + 60)) - 30, y, len, 1 + far);
    }
    ctx.fillStyle = '#ffe9b8';
    for (let i = 0; i < 10; i++) {
      const far = (i + 0.5) / 10;
      ctx.globalAlpha = 0.25 * Math.max(0, Math.sin(t * 2.2 + i * 2.1)) * (1 - far * 0.6);
      const half = 8 + far * 40;
      ctx.fillRect(moon.x - half, horizon + 4 + far * far * (h - horizon) * 0.85, half * 2, 1.5 + far * 2);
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
        glow('gold', sx(x, row), sy(row) - 16.5 * k, 15 * k * flicker, undefined, 0.85);
        // And the pool of light each throws on the deck.
        glow('gold', sx(x ? WIDTH - 7 : 7, row), sy(row), 20 * k, 7 * k, 0.28 * flicker);
      }
    }
    // Arrows down the lantern rail, showing which way it runs.
    const lamps = game.vaultSide < 0 ? WIDTH - RAIL : 0;
    ctx.strokeStyle = '#ffc463';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const roll = (t * TILE_SPEED) % 20;
    for (let row = roll - 20; row < LENGTH; row += 20) {
      if (row < START + 4) continue;
      const k = unit * depth(row);
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = Math.max(1.5, 1.1 * k);
      ctx.beginPath();
      ctx.moveTo(sx(lamps + 6, row), sy(row));
      ctx.lineTo(sx(lamps + RAIL / 2, row + 4), sy(row + 4));
      ctx.lineTo(sx(lamps + RAIL - 6, row), sy(row));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  const PLAQUE = {
    troops: { face: ['#fff3b4', '#ffbe45', '#e37d1c'], edge: '#6b3206', ink: '#4a2203', light: 'gold' },
    coins: { face: ['#ffffff', '#c4ecfb', '#7fc3e2'], edge: '#124760', ink: '#0d3a52', light: 'ice' },
    relic: { face: ['#f6e4ff', '#c592ff', '#8a4be6'], edge: '#3a1173', ink: '#2c0a5c', light: 'violet' },
  };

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
    const a = sy(y - 3.6);
    const b = sy(y + 3.6);
    // A raised slab: its front edge first, then its face.
    quad(ctx, x0, x1, y - 3.6, y + 3.6);
    ctx.save();
    ctx.translate(0, 1.6 * k);
    ctx.fillStyle = look.edge;
    ctx.fill();
    ctx.restore();
    const face = ctx.createLinearGradient(0, a, 0, b);
    face.addColorStop(0, look.face[0]);
    face.addColorStop(0.35, look.face[1]);
    face.addColorStop(1, look.face[2]);
    ctx.globalAlpha = dim ? 0.5 : 1;
    ctx.fillStyle = face;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = look.edge;
    ctx.lineWidth = Math.max(1, 0.45 * k);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = Math.max(1, 0.35 * k);
    ctx.beginPath();
    ctx.moveTo(sx(x0 + 1.2, y - 2.6), sy(y - 2.6));
    ctx.lineTo(sx(x1 - 1.2, y - 2.6), sy(y - 2.6));
    ctx.stroke();
    ctx.font = `900 ${Math.max(8, 5.4 * k)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = look.ink;
    ctx.globalAlpha = dim ? 0.75 : 1;
    const text = kind === 'troops' ? `+${short(value)}` : kind === 'coins' ? short(value) : '★';
    if (kind === 'coins') {
      const tw = ctx.measureText(text).width;
      ctx.fillText(text, mid + 1.6 * k, sy(y) + 0.3 * k);
      const pearl = ctx.createRadialGradient(mid - tw / 2 - 1.6 * k, sy(y) - 0.6 * k, 0, mid - tw / 2 - 1.2 * k, sy(y), 1.7 * k);
      pearl.addColorStop(0, '#fff');
      pearl.addColorStop(1, '#6fb3d6');
      ctx.fillStyle = pearl;
      ctx.beginPath();
      ctx.arc(mid - tw / 2 - 1.2 * k, sy(y), 1.6 * k, 0, TAU);
      ctx.fill();
    } else ctx.fillText(text, mid, sy(y) + 0.3 * k);
    ctx.globalAlpha = 1;
  }

  function seaChest(x, y, k, prize, time) {
    const glowKind = PLAQUE[prize].light;
    ctx.globalCompositeOperation = 'lighter';
    glow(glowKind, x, y - 4 * k, 15 * k, 12 * k, 0.6 + 0.2 * Math.sin(time * 3));
    ctx.globalCompositeOperation = 'source-over';
    const half = 6.5 * k;
    const tall = 6 * k;
    const wood = ctx.createLinearGradient(0, y - tall * 1.6, 0, y);
    wood.addColorStop(0, '#8a5a2c');
    wood.addColorStop(1, '#3a2010');
    ctx.fillStyle = wood;
    ctx.fillRect(x - half, y - tall, half * 2, tall);
    ctx.beginPath();
    ctx.moveTo(x - half, y - tall);
    ctx.quadraticCurveTo(x, y - tall * 1.9, x + half, y - tall);
    ctx.fill();
    // Light spilling from under the lid.
    ctx.fillStyle = PLAQUE[prize].face[0];
    ctx.fillRect(x - half, y - tall - 0.5 * k, half * 2, 1 * k);
    ctx.fillStyle = '#e8b84a';
    for (const dx of [-0.6, 0.6]) ctx.fillRect(x + dx * half - 0.7 * k, y - tall * 1.42, 1.4 * k, tall * 1.42);
    ctx.fillRect(x - 1.3 * k, y - tall - 0.4 * k, 2.6 * k, 2.6 * k);
    ctx.strokeStyle = '#1c0e06';
    ctx.lineWidth = Math.max(1, 0.4 * k);
    ctx.strokeRect(x - half, y - tall, half * 2, tall);
  }

  function gate(game, time) {
    const v = game.vault;
    if (!v) return;
    const x0 = v.side < 0 ? 0 : WIDTH - RAIL;
    const back = VAULT_Y - 4 - v.tiles.length * 9 - 2;
    seaChest(sx(x0 + RAIL / 2, back), sy(back), unit * depth(back), v.prize, time);
    for (let i = v.tiles.length - 1; i >= 0; i--) tile(v.side, VAULT_Y - 4 - i * 9, v.tiles[i].kind, v.tiles[i].value, true, time);

    const k = unit * depth(VAULT_Y);
    const jolt = gateHit > 0 && !calm.matches ? (Math.random() - 0.5) * 2.5 : 0;
    const a = sx(x0, VAULT_Y) + jolt;
    const b = sx(x0 + RAIL, VAULT_Y) + jolt;
    const base = sy(VAULT_Y);
    const tall = 17 * k;
    const post = 3 * k;
    const left = a + post;
    const right = b - post;
    const doorTop = base - tall * 0.84;
    const worn = 1 - Math.max(0, v.hp / v.max);
    // The door: bronze gone green, barred.
    const door = ctx.createLinearGradient(0, doorTop, 0, base);
    door.addColorStop(0, '#2f9a98');
    door.addColorStop(1, '#0d3b47');
    ctx.fillStyle = door;
    ctx.fillRect(left, doorTop, right - left, base - doorTop);
    ctx.strokeStyle = 'rgba(180,255,240,0.35)';
    ctx.lineWidth = Math.max(1, 0.6 * k);
    ctx.beginPath();
    for (let i = 1; i < 6; i++) {
      const x = left + ((right - left) * i) / 6;
      ctx.moveTo(x, doorTop);
      ctx.lineTo(x, base);
    }
    ctx.stroke();
    ctx.fillStyle = '#0a2c36';
    ctx.fillRect(left, doorTop + (base - doorTop) * 0.16, right - left, 1.4 * k);
    ctx.fillRect(left, base - (base - doorTop) * 0.2, right - left, 1.4 * k);
    // Cracks, with light behind them.
    ctx.strokeStyle = '#c9fff2';
    ctx.lineWidth = Math.max(1, 0.5 * k);
    ctx.lineJoin = 'round';
    for (let i = 0; i < Math.floor(worn * (CRACKS.length + 1)) && i < CRACKS.length; i++) {
      ctx.beginPath();
      CRACKS[i].forEach(([u, t], n) => {
        const x = left + u * (right - left);
        const y = doorTop + t * (base - doorTop);
        if (n) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.stroke();
    }
    ctx.strokeStyle = '#06202a';
    ctx.lineWidth = Math.max(1.5, 0.6 * k);
    ctx.strokeRect(left, doorTop, right - left, base - doorTop);
    // The posts, each with a sea-glass cap.
    for (const x of [a, right]) {
      const stone = ctx.createLinearGradient(x, 0, x + post, 0);
      stone.addColorStop(0, '#5a638f');
      stone.addColorStop(1, '#232850');
      ctx.fillStyle = stone;
      ctx.fillRect(x, base - tall, post, tall);
      ctx.fillStyle = '#8ff5df';
      ctx.beginPath();
      ctx.moveTo(x + post / 2, base - tall - 3.4 * k);
      ctx.lineTo(x + post, base - tall);
      ctx.lineTo(x, base - tall);
      ctx.fill();
    }
    // The seal in the middle says how much it will still take.
    const mx = (a + b) / 2;
    const my = (doorTop + base) / 2;
    const r = Math.min((right - left) * 0.42, tall * 0.34);
    ctx.fillStyle = '#062129';
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(127,240,216,0.25)';
    ctx.lineWidth = Math.max(2, r * 0.18);
    ctx.stroke();
    ctx.strokeStyle = gateHit > 0 ? '#ffffff' : '#7ff0d8';
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(mx, my, r, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - worn));
    ctx.stroke();
    const text = short(Math.max(1, Math.ceil(v.hp)));
    ctx.font = `900 ${Math.max(9, r * (text.length > 4 ? 0.62 : text.length > 3 ? 0.74 : 0.9))}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#eafffb';
    ctx.fillText(text, mx, my + r * 0.04);
    ctx.globalCompositeOperation = 'lighter';
    for (const x of [a + post / 2, right + post / 2]) glow('teal', x, base - tall - 1.5 * k, 8 * k, undefined, 0.8);
    if (gateHit > 0) glow('teal', mx, my, r * 2.4, undefined, gateHit * 3);
    ctx.globalCompositeOperation = 'source-over';
  }

  function stamp(sp, whited, x, y, px, squash = 1) {
    const k = px / sp.scale;
    ctx.drawImage(whited ? sp.flash : sp.image, x - sp.footX * k, y - sp.footY * k * squash, sp.size * k, sp.size * k * squash);
  }

  function foe(f, time) {
    const k = unit * depth(f.y);
    const x = sx(f.x, f.y);
    const y = sy(f.y);
    const px = f.r * k * 1.2; // screen pixels for one unit of the figure
    const t = calm.matches ? 0 : time;
    if (f.kind === 'hexer') {
      ctx.strokeStyle = 'rgba(100,255,220,0.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 7]);
      ctx.lineDashOffset = -t * 14;
      ctx.beginPath();
      ctx.ellipse(x, y, AURA * k, AURA * k * 0.5, 0, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = 'rgba(2,3,16,0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y, px * 1.05, px * 0.38, 0, 0, TAU);
    ctx.fill();
    if (f.slowT > 0) {
      ctx.fillStyle = 'rgba(160,230,255,0.4)';
      ctx.beginPath();
      ctx.ellipse(x, y, px * 1.3, px * 0.5, 0, 0, TAU);
      ctx.fill();
    }
    const step = Math.sin(t * (f.boss ? 4 : 9) + f.phase);
    const squash = 1 + step * 0.05;
    const hop = f.kind === 'shade' ? (2 + step) * px * 0.25 : Math.abs(step) * px * 0.1;
    const kind = f.boss === 'sealed' && f.immune ? 'sealedShut' : f.kind;
    const sp = sprite(kind, ranked(FOES[f.kind]?.color ?? BOSS_COLOR[f.kind], f.rank ?? 0), f.boss ? 192 : 96);
    if (f.faded) ctx.globalAlpha = 0.22;
    if (f.kind === 'bloat' || f.boss) {
      ctx.globalCompositeOperation = 'lighter';
      glow(f.boss ? 'violet' : 'ember', x, y - px * 1.1, px * (2.4 + step * 0.3), undefined, f.boss ? 0.45 : 0.5);
      ctx.globalCompositeOperation = 'source-over';
    }
    stamp(sp, f.hurt > 0, x, y - hop, px, squash);
    ctx.globalAlpha = 1;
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
    const sp = sprite('keeper');
    const t = calm.matches ? 0 : time;
    for (let i = 0; i < game.wardens; i++) {
      const at = wardenX(game, i);
      const x = sx(at, WARDEN_Y);
      const y = sy(WARDEN_Y);
      ctx.fillStyle = 'rgba(2,3,16,0.4)';
      ctx.beginPath();
      ctx.ellipse(x, y, size, size * 0.36, 0, 0, TAU);
      ctx.fill();
      stamp(sp, false, x, y - Math.abs(Math.sin(t * 9 + i * 1.7)) * size * 0.14, size);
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
    keepers.sort((a, b) => a[1] - b[1]);
    const sp = sprite('keeper');
    for (const [dx, dy, i] of keepers) {
      const px = x + dx * k;
      const py = y + dy * k;
      ctx.fillStyle = 'rgba(2,3,16,0.4)';
      ctx.beginPath();
      ctx.ellipse(px, py, size, size * 0.36, 0, 0, TAU);
      ctx.fill();
      stamp(sp, false, px, py - Math.abs(Math.sin(t * 6 + i * 1.7)) * size * 0.12, size, 1 + Math.sin(t * 6 + i * 1.7) * 0.03);
    }
    ctx.globalCompositeOperation = 'lighter';
    glow('gold', x, y - size * 2, (reach + 5) * k * (1 + muzzle * 1.2 + pulse * 0.5), (reach * 0.5 + 6) * k * (1 + muzzle), 0.28 + muzzle * 1.4 + pulse * 0.5);
    ctx.globalCompositeOperation = 'source-over';
    if (guard > 0) {
      ctx.strokeStyle = `rgba(160,225,255,${0.55 + 0.25 * Math.sin(t * 5)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(x, y - size, (reach + 3.5) * k, (reach * 0.42 + 5) * k, 0, Math.PI, TAU);
      ctx.stroke();
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(x, y, (reach + 3.5) * k, (reach * 0.42 + 2.5) * k, 0, 0, TAU);
      ctx.stroke();
    }
    // The head count, on a plate.
    const label = short(n);
    const font = Math.max(15, 5.6 * k) * (1 + pulse * 0.35);
    ctx.font = `900 ${font}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ly = y + (reach * 0.42 + 6.5) * k;
    const half = ctx.measureText(label).width / 2 + font * 0.55;
    ctx.fillStyle = 'rgba(6,14,32,0.86)';
    ctx.beginPath();
    ctx.roundRect(x - half, ly - font * 0.72, half * 2, font * 1.44, font * 0.72);
    ctx.fill();
    ctx.strokeStyle = hurt > 0.3 ? '#ff7b7b' : '#ffd56b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = hurt > 0.3 ? '#ffb0b0' : '#fff3b0';
    ctx.fillText(label, x, ly + font * 0.04);
  }

  function shots(game) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const byWeapon = {};
    for (const shot of game.shots) (byWeapon[shot.w] ??= []).push(shot);
    for (const [id, list] of Object.entries(byWeapon)) {
      const weapon = WEAPONS[id];
      if (weapon.splash) {
        ctx.globalCompositeOperation = 'source-over';
        for (const shot of list) {
          const x = sx(shot.x, shot.y);
          const y = sy(shot.y) - 3 * unit * depth(shot.y);
          const r = 1.7 * unit * depth(shot.y);
          ctx.fillStyle = '#5a3418';
          ctx.beginPath();
          ctx.arc(x, y, r, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = '#d9a557';
          ctx.lineWidth = Math.max(1, r * 0.3);
          ctx.beginPath();
          ctx.moveTo(x - r, y);
          ctx.lineTo(x + r, y);
          ctx.stroke();
          ctx.globalCompositeOperation = 'lighter';
          glow('ember', x, y - r, r * 2.6);
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.globalCompositeOperation = 'lighter';
        continue;
      }
      const tail = weapon.pierce ? 0.06 : id === 'storm' ? 0.035 : 0.04;
      const trace = () => {
        ctx.beginPath();
        for (const shot of list) {
          const lift = 2.5 * unit * depth(shot.y);
          ctx.moveTo(sx(shot.x, shot.y), sy(shot.y) - lift);
          ctx.lineTo(sx(shot.x - shot.vx * tail, shot.y - shot.vy * tail), sy(shot.y - shot.vy * tail) - lift);
        }
      };
      const k = unit * depth(SQUAD_Y - 40);
      ctx.strokeStyle = weapon.color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = Math.max(1.6, (weapon.pierce ? 0.9 : 0.6) * k);
      trace();
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      for (const shot of list) {
        const d = unit * depth(shot.y);
        glow(shotLight[id], sx(shot.x, shot.y), sy(shot.y) - 2.5 * d, (id === 'pitch' ? 3.6 : 2.2) * d, undefined, 0.8);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function decals(dt) {
    for (const stain of stains) {
      stain.life -= dt;
      const k = unit * depth(stain.y);
      ctx.fillStyle = `rgba(14,4,30,${Math.min(0.4, stain.life * 0.2)})`;
      ctx.beginPath();
      ctx.ellipse(sx(stain.x, stain.y), sy(stain.y), stain.r * k * 1.5, stain.r * k * 0.6, 0, 0, TAU);
      ctx.fill();
    }
    stains = stains.filter((stain) => stain.life > 0);
  }

  function effects(game, dt) {
    for (const s of sparks) {
      if (s.glow) continue;
      s.life -= dt;
      s.vy += 260 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      ctx.globalAlpha = Math.max(0, s.life / s.max);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (0.5 + 0.5 * (s.life / s.max)), 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const s of sparks) {
      if (!s.glow) continue;
      s.life -= dt;
      s.vy += 120 * dt;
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
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.wide * (1 - t) + 1;
      ctx.beginPath();
      ctx.ellipse(ring.x, ring.y, ring.r * grow, ring.r * grow * 0.55, 0, 0, TAU);
      ctx.stroke();
    }
    rings = rings.filter((ring) => ring.life > 0);
    for (const bolt of bolts) {
      bolt.life -= dt;
      ctx.globalAlpha = Math.max(0, bolt.life / 0.14);
      for (const [color, wide] of [['#b88cff', 5], ['#ffffff', 1.5]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = wide;
        ctx.beginPath();
        bolt.points.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.stroke();
      }
    }
    bolts = bolts.filter((bolt) => bolt.life > 0);
    // Motes of lantern light flying to the Watch.
    const home = [sx(game.squad.x, SQUAD_Y), sy(SQUAD_Y) - 10];
    for (const orb of orbs) {
      orb.t += dt / 0.4;
      const t = Math.min(1, orb.t);
      const u = 1 - t;
      const x = u * u * orb.x0 + 2 * u * t * orb.mx + t * t * home[0];
      const y = u * u * orb.y0 + 2 * u * t * orb.my + t * t * home[1];
      glow(orb.kind, x, y, 9, undefined, 0.9);
      if (t >= 1) pulse = 1;
    }
    orbs = orbs.filter((orb) => orb.t < 1);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const word of words) {
      word.life -= dt;
      word.y -= 38 * dt;
      const age = 1 - word.life / 1;
      const pop = age < 0.15 ? 0.6 + (age / 0.15) * 0.6 : 1.2 - Math.min(0.2, (age - 0.15) * 2);
      ctx.font = `900 ${word.size * pop}px ${FONT}`;
      ctx.globalAlpha = Math.min(1, word.life * 3);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(6,10,30,0.85)';
      ctx.strokeText(word.text, word.x, word.y);
      ctx.fillStyle = word.color;
      ctx.fillText(word.text, word.x, word.y);
    }
    words = words.filter((word) => word.life > 0);
    ctx.globalAlpha = 1;
  }

  function burst(x, y, color, count, speed, glowKind = null, size = 2.6) {
    count = Math.min(count, budget);
    budget -= count;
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
  const say = (x, y, text, color, size = 18) => {
    if (words.length < 16) words.push({ x: x + (Math.random() - 0.5) * 18, y, text, life: 1, color, size });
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
      shake = hurt = flash = muzzle = pulse = gateHit = 0;
    },
    /** Which spot across the causeway a point on the screen stands for, at the Watch's row. */
    across: (clientX) => WIDTH / 2 + (clientX - canvas.getBoundingClientRect().left - cx) / (unit * depth(SQUAD_Y)),
    /** Shows what one engine event looked like. */
    show(event) {
      const x = sx(event.x ?? 0, event.y ?? 0);
      const y = sy(event.y ?? 0);
      const k = unit * depth(event.y ?? 0);
      switch (event.t) {
        case 'shoot': muzzle = 0.06; break;
        case 'hit': burst(x, y - 3 * k, null, 1, 50, shotLight[event.w], 1.6); break;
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
          say(x, y - 30, `+${short(event.value)}`, '#ffe27a', 20);
          for (let i = 0; i < 3 && orbs.length < 24; i++) orbs.push({ x0: x, y0: y - 6, mx: x + (Math.random() - 0.5) * 90, my: y - 50 - Math.random() * 50, t: -i * 0.12, kind: 'gold' });
          break;
        case 'pearls':
          say(x, y - 30, `+${short(event.value)} pearls`, '#dff6ff');
          for (let i = 0; i < 3 && orbs.length < 24; i++) orbs.push({ x0: x, y0: y - 6, mx: x + (Math.random() - 0.5) * 90, my: y - 50 - Math.random() * 50, t: -i * 0.12, kind: 'ice' });
          break;
        case 'relic': flash = 0.4; break;
        case 'bite':
          say(x, y - 36, `−${short(event.value)}`, '#ff7b7b', 20);
          burst(x, y - 10, '#1c5c6e', 6, 140);
          shake = Math.max(shake, 7);
          hurt = 1;
          break;
        case 'guard': rings.push({ x, y, r: 26, life: 0.3, max: 0.3, color: '#a8e4ff', wide: 4 }); break;
        case 'eat': say(x, y - 20, 'snatched!', '#ffb36b', 14); break;
        case 'crit': say(x, y - 22, '!!', '#ffffff', 16); break;
        case 'boom':
          if (rings.length < 14) rings.push({ x, y, r: event.r * k * 1.3, life: 0.35, max: 0.35, color: '#ffc37a', wide: 6 });
          burst(x, y - 2 * k, null, 6, 160, 'ember', 3);
          shake = Math.max(shake, 3);
          break;
        case 'zap':
          if (bolts.length < 10) {
            const points = [];
            event.points.forEach((p, i) => {
              const px = sx(p.x, p.y);
              const py = sy(p.y) - 5 * unit * depth(p.y);
              if (i) {
                const last = points[points.length - 1];
                points.push([(last[0] + px) / 2 + (Math.random() - 0.5) * 14, (last[1] + py) / 2 + (Math.random() - 0.5) * 14]);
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
          rings.push({ x: vx, y: sy(VAULT_Y), r: 90, life: 0.5, max: 0.5, color: '#9ff5e2', wide: 8 });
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
      muzzle = Math.max(0, muzzle - dt);
      gateHit = Math.max(0, gateHit - dt);
      pulse = Math.max(0, pulse - dt * 3);
      hurt = Math.max(0, hurt - dt * 2.2);
      flash = Math.max(0, flash - dt * 2.5);
      if (!scene || sceneSide !== game.vaultSide) paintScene(game.vaultSide);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.save();
      if (shake > 0.3 && !calm.matches) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      shake *= Math.exp(-dt * 9);
      ctx.drawImage(scene, -8, -8, w + 16, h + 16);
      ambience(game, time);
      decals(dt);
      gate(game, time);
      for (const each of game.tiles) tile(each.side, each.y, each.kind, each.value, false, time);
      // The Watch's lantern light on the stones.
      ctx.globalCompositeOperation = 'lighter';
      const k = unit * depth(SQUAD_Y);
      const reach = halfWidth(game.squad.n);
      if (game.squad.n > 0) glow('gold', sx(game.squad.x, SQUAD_Y), sy(SQUAD_Y), (reach + 30) * k, (reach * 0.5 + 16) * k, 0.5);
      ctx.globalCompositeOperation = 'source-over';
      const order = game.foes.slice().sort((a, b) => a.y - b.y);
      for (const each of order) foe(each, time);
      // Murk hangs in the keep's gate; what comes out of it comes out of the dark.
      const fog = ctx.createLinearGradient(0, horizon - 20, 0, sy(34));
      fog.addColorStop(0, 'rgba(120,60,170,0)');
      fog.addColorStop(0.35, 'rgba(96,48,150,0.5)');
      fog.addColorStop(1, 'rgba(60,30,110,0)');
      ctx.fillStyle = fog;
      ctx.fillRect(-10, horizon - 20, w + 20, sy(34) - horizon + 20);
      shots(game);
      wardens(game, time);
      watch(game, time);
      effects(game, dt);
      ctx.restore();
      ctx.drawImage(veil, 0, 0, w, h);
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
