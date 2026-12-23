// The garden on the canvas: the ground, everything on it, the camera and the small bursts of juice.
import { KINDS, SIGHT, canEat } from './engine.js';
import { COLOUR, INK, SHAPE, drawGlob, drawKind, drawSlime, hash, nib, pose } from './art.js';

const TAU = Math.PI * 2;
const GLOB_LIFE = 20; // seconds before the engine lets a glob soak away
const SWALLOW = 0.16;

const calm = matchMedia('(prefers-reduced-motion: reduce)');

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (a, b, v) => {
  const x = clamp((v - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

export const isDanger = (thing, playerR) => KINDS[thing.kind].temper === 'hunter' && canEat(thing.r, playerR);

// ---------------------------------------------------------------- ground
// Detail at five scales, each fading in and out with the zoom. It stays flat, pale and without
// ink or cast shadows, so that none of it looks like something to eat.

const SOIL = '#bd9e72';

function cellRandom(ix, iy, layer, n) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(layer * 31 + n, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function eachCell(box, size, spill, visit) {
  const x1 = Math.floor((box.right + spill * size) / size);
  const y1 = Math.floor((box.bottom + spill * size) / size);
  for (let iy = Math.floor((box.top - spill * size) / size); iy <= y1; iy++) {
    for (let ix = Math.floor((box.left - spill * size) / size); ix <= x1; ix++) visit(ix, iy, ix * size, iy * size);
  }
}

function blot(c, x, y, rx, ry, rot = 0) {
  c.moveTo(x + Math.cos(rot) * rx, y + Math.sin(rot) * rx);
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
}

function fillBlot(c, x, y, rx, ry, rot, colour) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fillStyle = colour;
  c.fill();
}

function grit(c, box, size) {
  for (const [n, colour] of [[0, 'rgba(105,75,42,0.42)'], [1, 'rgba(240,222,184,0.6)'], [2, 'rgba(140,108,66,0.3)']]) {
    c.beginPath();
    eachCell(box, size, 0, (ix, iy, x, y) => {
      for (let i = 0; i < 3; i++) {
        const k = n * 3 + i;
        const big = n === 2 ? 0.075 : 0.022;
        const r = size * (big * 0.5 + big * cellRandom(ix, iy, 0, k + 20));
        blot(c, x + cellRandom(ix, iy, 0, k) * size, y + cellRandom(ix, iy, 0, k + 10) * size, r, r * 0.75, k);
      }
    });
    c.fillStyle = colour;
    c.fill();
  }
}

function pebbles(c, box, size) {
  eachCell(box, size, 0.3, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 1, n);
    for (let i = 0; i < 2; i++) {
      if (rand(i) > 0.55) continue;
      const px = x + rand(i + 2) * size, py = y + rand(i + 4) * size;
      const r = size * (0.04 + rand(i + 6) * 0.09);
      const rot = rand(i + 8) * 3;
      fillBlot(c, px + r * 0.14, py + r * 0.2, r, r * 0.72, rot, 'rgba(100,72,44,0.2)');
      fillBlot(c, px, py, r, r * 0.72, rot, rand(i + 10) > 0.5 ? '#bcae93' : '#ab9678');
      fillBlot(c, px - r * 0.22, py - r * 0.24, r * 0.46, r * 0.26, rot, 'rgba(232,220,192,0.55)');
    }
    // A splinter of bark.
    if (rand(12) < 0.25) {
      fillBlot(c, x + rand(13) * size, y + rand(14) * size, size * 0.13, size * 0.028, rand(15) * TAU, 'rgba(122,82,48,0.45)');
    }
  });
}

function moss(c, box, size) {
  eachCell(box, size, 0.4, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 2, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.4) {
      const tone = rand(3) > 0.5 ? '128,138,66' : '112,130,72';
      for (const [spread, alpha, grow] of [[0.2, 0.3, 1], [0.15, 0.34, 0.55]]) {
        c.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = rand(i + 4) * TAU, d = Math.sqrt(rand(i + 14)) * size * spread;
          const r = size * (0.035 + rand(i + 24) * 0.055) * grow;
          blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d, r, r);
        }
        c.fillStyle = `rgba(${tone},${alpha})`;
        c.fill();
      }
      c.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = rand(i + 40) * TAU, d = Math.sqrt(rand(i + 52)) * size * 0.2;
        blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d, size * 0.009, size * 0.009);
      }
      c.fillStyle = 'rgba(196,196,108,0.55)';
      c.fill();
    } else if (rand(3) < 0.5) {
      // A dry twig.
      const a = rand(5) * TAU, l = size * 0.3;
      c.beginPath();
      c.moveTo(px, py);
      c.quadraticCurveTo(px + Math.cos(a + 0.3) * l * 0.6, py + Math.sin(a + 0.3) * l * 0.6, px + Math.cos(a) * l, py + Math.sin(a) * l);
      c.moveTo(px + Math.cos(a + 0.2) * l * 0.5, py + Math.sin(a + 0.2) * l * 0.5);
      c.lineTo(px + Math.cos(a + 0.9) * l * 0.75, py + Math.sin(a + 0.9) * l * 0.75);
      c.strokeStyle = 'rgba(112,82,54,0.4)';
      c.lineWidth = size * 0.016;
      c.lineCap = 'round';
      c.stroke();
    }
  });
}

function litter(c, box, size) {
  eachCell(box, size, 0.45, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 3, n);
    const px = x + rand(1) * size, py = y + rand(2) * size;
    if (rand(0) < 0.45) {
      // A fallen leaf, long faded.
      const l = size * (0.18 + rand(3) * 0.14);
      c.save();
      c.translate(px, py);
      c.rotate(rand(4) * TAU);
      c.beginPath();
      c.moveTo(-l, 0);
      c.bezierCurveTo(-l * 0.5, -l * 0.7, l * 0.4, -l * 0.55, l, 0);
      c.bezierCurveTo(l * 0.4, l * 0.55, -l * 0.5, l * 0.7, -l, 0);
      c.fillStyle = ['rgba(176,120,62,0.34)', 'rgba(186,148,70,0.36)', 'rgba(132,138,76,0.33)'][Math.floor(rand(5) * 3)];
      c.fill();
      c.beginPath();
      c.moveTo(-l * 1.2, 0);
      c.lineTo(l * 0.9, 0);
      for (let i = -1; i <= 1; i++) {
        for (const side of [-1, 1]) {
          c.moveTo(i * l * 0.34, 0);
          c.lineTo(i * l * 0.34 + l * 0.24, side * l * 0.3);
        }
      }
      c.strokeStyle = 'rgba(112,78,40,0.3)';
      c.lineWidth = l * 0.035;
      c.stroke();
      c.restore();
    } else if (rand(0) < 0.8) {
      // A tuft of grass seen from above.
      for (const [colour, turn, reach] of [['rgba(106,122,54,0.5)', 0, 1], ['rgba(148,158,80,0.55)', 0.4, 0.66]]) {
        c.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + rand(i + 6) * 0.7 + turn;
          const l = size * (0.09 + rand(i + 16) * 0.1) * reach;
          const w = size * 0.012;
          c.moveTo(px - Math.sin(a) * w, py + Math.cos(a) * w);
          c.quadraticCurveTo(px + Math.cos(a) * l * 0.6, py + Math.sin(a) * l * 0.6, px + Math.cos(a + 0.35) * l, py + Math.sin(a + 0.35) * l);
          c.quadraticCurveTo(px + Math.cos(a) * l * 0.4, py + Math.sin(a) * l * 0.4, px + Math.sin(a) * w, py - Math.cos(a) * w);
        }
        c.fillStyle = colour;
        c.fill();
      }
    }
  });
}

function paving(c, box, size) {
  eachCell(box, size, 0.3, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 4, n);
    const px = x + size * (0.3 + rand(1) * 0.4), py = y + size * (0.3 + rand(2) * 0.4);
    if (rand(0) < 0.42) {
      // A flagstone sunk into the soil.
      const trace = (grow) => {
        c.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + rand(3) * 2;
          const r = size * (0.24 + rand(i + 4) * 0.13) * grow;
          c.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r);
        }
        c.closePath();
      };
      c.lineJoin = 'round';
      trace(1.04);
      c.fillStyle = 'rgba(112,92,60,0.25)';
      c.fill();
      trace(0.97);
      c.fillStyle = rand(12) > 0.5 ? 'rgba(208,196,166,0.62)' : 'rgba(188,182,160,0.58)';
      c.fill();
      c.beginPath();
      for (let i = 0; i < 26; i++) {
        const a = rand(i + 20) * TAU, d = Math.sqrt(rand(i + 50)) * size * 0.2;
        const r = size * (0.004 + rand(i + 80) * 0.01);
        blot(c, px + Math.cos(a) * d, py + Math.sin(a) * d, r, r);
      }
      c.fillStyle = 'rgba(122,110,84,0.3)';
      c.fill();
    } else if (rand(0) < 0.62) {
      // The end of a bed: a short run of old bricks.
      c.save();
      c.translate(px, py);
      c.rotate((rand(3) > 0.5 ? 0 : Math.PI / 2) + (rand(4) - 0.5) * 0.3);
      for (let i = -3; i < 3; i++) {
        c.fillStyle = rand(i + 9) > 0.5 ? 'rgba(178,104,72,0.38)' : 'rgba(160,96,70,0.34)';
        c.fillRect(i * size * 0.13, -size * 0.045 + (rand(i + 20) - 0.5) * size * 0.012, size * 0.12, size * 0.09);
      }
      c.restore();
    }
    // Shade thrown by leaves overhead.
    if (rand(16) < 0.5) {
      const sx = x + rand(17) * size, sy = y + rand(18) * size;
      c.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = rand(i + 100) * TAU, d = rand(i + 110) * size * 0.3;
        blot(c, sx + Math.cos(a) * d, sy + Math.sin(a) * d, size * (0.07 + rand(i + 120) * 0.08), size * 0.04, a);
      }
      c.fillStyle = 'rgba(80,92,48,0.13)';
      c.fill();
    }
  });
}

// Soft washes of darker and lighter soil, at the same doubling scales.
function mottle(c, box, size, layer) {
  eachCell(box, size, 0.5, (ix, iy, x, y) => {
    const rand = (n) => cellRandom(ix, iy, 10 + layer, n);
    if (rand(0) > 0.6) return;
    const r = size * (0.25 + rand(3) * 0.25);
    const colour = rand(4) > 0.5 ? 'rgba(230,208,162,0.14)' : 'rgba(132,100,58,0.11)';
    for (const k of [1, 0.66]) fillBlot(c, x + rand(1) * size, y + rand(2) * size, r * k, r * k * 0.72, rand(5) * 3, colour);
  });
}

const LAYERS = [[6144, paving], [1536, litter], [384, moss], [96, pebbles], [24, grit]];

// `box` is the visible part of the world and `s` the screen pixels per world unit. The context is
// already in world coordinates.
export function drawGround(c, box, s) {
  c.fillStyle = SOIL;
  c.fillRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
  for (let layer = 0; layer < LAYERS.length; layer++) {
    const [size, paint] = LAYERS[layer];
    const px = size * s;
    const alpha = smooth(26, 60, px) * (1 - smooth(700, 1300, px));
    if (alpha < 0.02) continue;
    c.globalAlpha = alpha;
    mottle(c, box, size * 1.5, layer);
    paint(c, box, size);
    c.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- things

const posed = {};

function halo(c, t, grow, extra) {
  const [cx, rx, ry] = SHAPE[t.kind];
  c.beginPath();
  c.ellipse(t.x + Math.cos(t.heading) * cx * t.r, t.y + Math.sin(t.heading) * cx * t.r, rx * t.r * grow + extra, ry * t.r * grow + extra, t.heading, 0, TAU);
}

// Draws one thing in world coordinates, with its shadow and the marks that say what it is to the
// player. `o` = { s, time, phase, edible, danger, look }.
export function drawThing(c, t, { s, time, phase = 0, edible = false, danger = false, look = 0 }) {
  const px = t.r * s;
  const unit = 1 / s; // one screen pixel
  if (t.kind === 'glob') {
    const r = Math.max(t.r, 3 * unit); // a droplet stays visible however small
    c.globalAlpha = clamp(GLOB_LIFE - t.age, 0, 1);
    c.save();
    c.translate(t.x, t.y);
    c.beginPath();
    c.arc(r * 0.18, r * 0.26, r, 0, TAU);
    c.fillStyle = 'rgba(80,52,20,0.22)';
    c.fill();
    drawGlob(c, r, r * s, t.id, time);
    c.restore();
    c.globalAlpha = 1;
    return;
  }

  if (danger) {
    const hunting = t.mood === 'hunt';
    const beat = 0.5 + 0.5 * Math.sin(time * (hunting ? 11 : 4) + t.id);
    const r = t.r * 1.32 + (3 + beat * (hunting ? 5 : 2.5)) * unit;
    c.beginPath();
    c.arc(t.x, t.y, r, 0, TAU);
    c.fillStyle = `rgba(214,32,24,${hunting ? 0.2 + beat * 0.14 : 0.09 + beat * 0.05})`;
    c.fill();
    c.strokeStyle = 'rgba(255,240,215,0.75)';
    c.lineWidth = (hunting ? 6.5 : 4.5) * unit;
    c.stroke();
    c.strokeStyle = `rgba(206,22,22,${hunting ? 1 : 0.7 + beat * 0.3})`;
    c.lineWidth = (hunting ? 3.8 + beat : 2.4) * unit;
    c.stroke();
  }

  if (edible) {
    halo(c, t, 1.2, 3 * unit);
    c.fillStyle = 'rgba(255,236,96,0.32)';
    c.fill();
    c.lineWidth = clamp(px * 0.12, 0.8, 1.8) * unit;
    c.strokeStyle = 'rgba(255,250,196,0.85)';
    c.stroke();
  }

  // Edible things are lifted a little further off the ground.
  const drop = t.r * (edible ? 0.28 : 0.2);
  c.save();
  c.translate(drop * 0.7, drop);
  halo(c, t, 0.95, 0);
  c.restore();
  c.fillStyle = 'rgba(78,50,22,0.27)';
  c.fill();

  if (px < 4.5) {
    halo(c, t, 1, unit * 0.5);
    c.fillStyle = COLOUR[t.kind];
    c.fill();
    c.lineWidth = unit;
    c.strokeStyle = INK;
    c.stroke();
    return;
  }
  c.save();
  c.translate(t.x, t.y);
  c.rotate(t.heading);
  c.scale(t.r, t.r);
  drawKind(c, t.kind, pose(posed, { seed: t.id, t: time, phase, mood: t.mood, px, heading: t.heading, look }));
  c.restore();
}

// ---------------------------------------------------------------- the view

export function createView(canvas) {
  const c = canvas.getContext('2d');
  let width = 1;
  let height = 1;
  let ratio = 1;
  let scale = 1; // screen pixels per world unit
  let camX = 0;
  let camY = 0;
  let leadX = 0;
  let leadY = 0;
  let size = 6; // the player radius the zoom is set for
  let shake = 0;
  let ripple = 0;
  let pucker = 0;
  let killer = null;
  let dead = false;
  let won = false;
  let frames = 0;

  const creatures = new Map(); // id -> what only the drawing needs to remember
  const visible = [];
  const swallows = [];
  const trail = [];
  const particles = Array.from({ length: 220 }, () => ({ age: 1, life: 0 }));
  let nextParticle = 0;

  function resize() {
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }

  const onScreen = (x, y, margin = 0) =>
    Math.abs(x - camX) * scale < width / 2 + margin && Math.abs(y - camY) * scale < height / 2 + margin;

  function emit(type, x, y, vx, vy, life, r, colour) {
    const p = particles[nextParticle];
    nextParticle = (nextParticle + 1) % particles.length;
    p.type = type;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.age = 0;
    p.life = life;
    p.r = r;
    p.colour = colour;
  }

  function spray(type, x, y, count, speed, life, r, colour) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.3 + Math.random() * 0.7);
      emit(type, x, y, Math.cos(a) * v, Math.sin(a) * v, life * (0.6 + Math.random() * 0.4), r * (0.5 + Math.random()), colour);
    }
  }

  function event(e, state) {
    const p = state.player;
    const unit = p.r;
    if (e.type === 'spit') {
      pucker = 1;
      spray('drop', e.x, e.y, 1, unit * 2, 0.35, unit * 0.09, '#ffd60a');
    } else if (e.type === 'eat') {
      const share = e.r / p.r;
      ripple = Math.max(ripple, clamp(0.2 + share, 0, 1));
      if (e.kind === 'glob') return;
      const was = visible.find((t) => t.x === e.x && t.y === e.y);
      swallows.push({ kind: e.kind, x: e.x, y: e.y, r: e.r, heading: was?.heading ?? 0, id: was?.id ?? 1, age: 0 });
      spray('drop', e.x, e.y, Math.round(3 + share * 8), unit * 4, 0.45, unit * 0.11, '#ffd60a');
      emit('ring', e.x, e.y, 0, 0, 0.35, Math.max(e.r, unit * 0.4), 'rgb(255,240,120)');
    } else if (e.type === 'bump') {
      if (!calm.matches) shake = 6;
      spray('dust', e.x, e.y, 6, unit * 2, 0.5, unit * 0.16, '#d9c196');
    } else if (e.type === 'gulp') {
      spray('drop', e.x, e.y, 3, unit * 2, 0.35, unit * 0.08, '#ffd60a');
    } else if (e.type === 'die') {
      dead = true;
      let best = Infinity;
      for (const t of state.things) {
        const d = Math.hypot(t.x - e.x, t.y - e.y);
        if (t.kind === e.kind && d < best) [killer, best] = [t, d];
      }
      if (!calm.matches) shake = 12;
      spray('drop', p.x, p.y, 34, unit * 6, 0.8, unit * 0.18, '#ffd60a');
      spray('dust', p.x, p.y, 14, unit * 2.5, 0.9, unit * 0.45, '#e9d9a8');
    } else if (e.type === 'win') {
      won = true;
      const petals = ['#f6a0b4', '#fff3dc', '#ffd23a', '#e9604c', '#c9a0e8'];
      for (let i = 0; i < 150; i++) {
        const a = Math.random() * TAU;
        const v = unit * (1 + Math.random() * 11);
        emit('petal', p.x, p.y, Math.cos(a) * v, Math.sin(a) * v, 2 + Math.random() * 2.5, unit * (0.16 + Math.random() * 0.2), petals[i % petals.length]);
      }
    }
  }

  function reset(state) {
    creatures.clear();
    visible.length = swallows.length = trail.length = 0;
    for (const p of particles) p.life = 0;
    shake = ripple = pucker = leadX = leadY = 0;
    killer = null;
    dead = won = false;
    camX = state.player.x;
    camY = state.player.y;
    size = state.player.r;
  }

  function camera(state, dt) {
    const p = state.player;
    size += ((won ? p.r * 1.7 : p.r) - size) * ease(won ? 1.2 : 3, dt);
    scale = Math.max(width, height) / 2 / (SIGHT * size);
    // Hold on the killer, above the middle so that the result card does not hide it.
    if (killer) {
      camX += (killer.x - camX) * ease(5, dt);
      camY += (killer.y + (height * 0.26) / scale - camY) * ease(5, dt);
      return;
    }
    const most = (Math.min(width, height) * 0.08) / scale;
    const length = Math.hypot(p.vx, p.vy) * 0.25;
    const k = length > most ? most / length : 1;
    leadX += (p.vx * 0.25 * k - leadX) * ease(2.5, dt);
    leadY += (p.vy * 0.25 * k - leadY) * ease(2.5, dt);
    camX = p.x + leadX;
    camY = p.y + leadY;
  }

  function slimeTrail(p, time, dt) {
    const last = trail[trail.length - 1];
    if (!dead && dt > 0 && (!last || Math.hypot(p.x - last.x, p.y - last.y) > p.r * 0.35)) {
      trail.push({ x: p.x, y: p.y, r: p.r, born: time });
    }
    while (trail.length && (time - trail[0].born > 4 || trail.length > 90)) trail.shift();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // Three strengths, each stroked as one path so that its joints do not darken.
    for (let band = 0; band < 3; band++) {
      c.beginPath();
      let w = 0;
      for (let i = 1; i < trail.length; i++) {
        if (Math.min(2, Math.floor((time - trail[i].born) / 1.34)) !== band) continue;
        c.moveTo(trail[i - 1].x, trail[i - 1].y);
        c.lineTo(trail[i].x, trail[i].y);
        w = trail[i].r;
      }
      if (!w) continue;
      c.strokeStyle = `rgba(224,184,40,${[0.34, 0.21, 0.1][band]})`;
      c.lineWidth = w * [1.2, 0.95, 0.7][band];
      c.stroke();
      c.strokeStyle = `rgba(255,246,180,${[0.3, 0.18, 0.08][band]})`;
      c.lineWidth = w * 0.22;
      c.stroke();
    }
  }

  function drawParticles(dt) {
    const unit = 1 / scale;
    for (const p of particles) {
      if (p.age >= p.life) continue;
      p.age += dt;
      if (p.age >= p.life) continue;
      const drag = Math.exp(-dt * (p.type === 'petal' ? 1.4 : 4));
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= drag;
      p.vy *= drag;
      const left = 1 - p.age / p.life;
      c.globalAlpha = p.type === 'petal' ? Math.min(1, left * 3) : left;
      c.beginPath();
      if (p.type === 'ring') {
        c.arc(p.x, p.y, p.r * (1 + (1 - left) * 1.4), 0, TAU);
        c.lineWidth = 3 * unit;
        c.strokeStyle = p.colour;
        c.stroke();
        continue;
      }
      if (p.type === 'petal') {
        const a = p.age * 3 + p.life * 9;
        c.ellipse(p.x, p.y, p.r, p.r * (0.3 + 0.3 * Math.abs(Math.sin(a * 1.7))), a, 0, TAU);
      } else {
        c.arc(p.x, p.y, p.r * (p.type === 'dust' ? 1.6 - left * 0.6 : 0.4 + left * 0.6), 0, TAU);
      }
      c.fillStyle = p.colour;
      c.fill();
      if (p.type !== 'dust') nib(c, unit * 1.1, p.type === 'petal' ? 'rgba(90,50,30,0.6)' : '#9a6a08');
    }
    c.globalAlpha = 1;
  }

  // The meal is drawn into the slime, squashed as it goes.
  function drawSwallows(p, time, dt) {
    for (let i = swallows.length - 1; i >= 0; i--) {
      const w = swallows[i];
      w.age += dt;
      const k = w.age / SWALLOW;
      if (k >= 1) {
        swallows.splice(i, 1);
        continue;
      }
      const x = w.x + (p.x - w.x) * k * k;
      const y = w.y + (p.y - w.y) * k * k;
      const toward = Math.atan2(p.y - w.y, p.x - w.x);
      const grow = 1 - k * 0.75;
      c.save();
      c.translate(x, y);
      c.rotate(toward);
      c.scale(grow * (1 - k * 0.45), grow * (1 + k * 0.35));
      c.rotate(w.heading - toward);
      c.scale(w.r, w.r);
      drawKind(c, w.kind, pose(posed, { seed: w.id, t: time, px: w.r * scale, heading: w.heading }));
      c.restore();
    }
  }

  function remember(t, time, dt) {
    let m = creatures.get(t.id);
    if (!m) {
      m = { phase: hash(t.id) * TAU, mood: t.mood, noticed: 0, seen: 0 };
      creatures.set(t.id, m);
    }
    const speed = Math.hypot(t.vx, t.vy) / t.r;
    m.phase = (m.phase + dt * Math.min(24, speed * 6)) % (TAU * 100);
    if (t.mood !== m.mood) {
      if (t.mood === 'hunt') m.noticed = 1;
      m.mood = t.mood;
    }
    m.noticed = Math.max(0, m.noticed - dt);
    m.seen = frames;
    return m;
  }

  function bang(x, y, k) {
    const pop = 1 + Math.max(0, k - 0.8) * 2.5;
    c.save();
    c.translate(x, y);
    c.scale(pop, pop);
    c.beginPath();
    c.arc(0, 0, 11, 0, TAU);
    c.fillStyle = '#fff6e0';
    c.fill();
    nib(c, 2.2);
    c.fillStyle = '#c81c18';
    c.beginPath();
    c.moveTo(-2.6, -6.5);
    c.lineTo(2.6, -6.5);
    c.lineTo(1.1, 2);
    c.lineTo(-1.1, 2);
    c.fill();
    c.beginPath();
    c.arc(0, 5.4, 2, 0, TAU);
    c.fill();
    c.restore();
  }

  // An arrow at the edge of the screen, towards a hunter that cannot yet be seen.
  function chevron(p, t, time) {
    const fromX = width / 2 + (p.x - camX) * scale;
    const fromY = height / 2 + (p.y - camY) * scale;
    const dx = t.x - p.x, dy = t.y - p.y;
    const tx = dx > 0 ? (width - 30 - fromX) / dx : dx < 0 ? (30 - fromX) / dx : Infinity;
    const ty = dy > 0 ? (height - 56 - fromY) / dy : dy < 0 ? (120 - fromY) / dy : Infinity;
    const k = Math.min(tx, ty);
    const pulse = 1 + 0.16 * Math.sin(time * 11);
    c.save();
    c.translate(fromX + dx * k, fromY + dy * k);
    c.rotate(Math.atan2(dy, dx));
    c.scale(pulse, pulse);
    c.beginPath();
    c.moveTo(16, 0);
    c.lineTo(-8, -17);
    c.lineTo(-2, 0);
    c.lineTo(-8, 17);
    c.closePath();
    c.lineJoin = 'round';
    c.lineWidth = 5;
    c.strokeStyle = '#fff1da';
    c.stroke();
    c.fillStyle = '#d41f1a';
    c.fill();
    c.restore();
  }

  function draw(state, dt, time) {
    frames++;
    const p = state.player;
    camera(state, dt);
    shake *= Math.exp(-dt * 9);
    ripple *= Math.exp(-dt * 4);
    pucker *= Math.exp(-dt * 14);

    const jx = shake > 0.3 ? (Math.random() - 0.5) * shake : 0;
    const jy = shake > 0.3 ? (Math.random() - 0.5) * shake : 0;
    const z = ratio * scale;
    c.setTransform(z, 0, 0, z, ratio * (width / 2 + jx) - camX * z, ratio * (height / 2 + jy) - camY * z);
    const halfW = width / 2 / scale + 8 / scale, halfH = height / 2 / scale + 8 / scale;
    drawGround(c, { left: camX - halfW, right: camX + halfW, top: camY - halfH, bottom: camY + halfH }, scale);
    slimeTrail(p, time, dt);

    visible.length = 0;
    for (const t of state.things) {
      if (onScreen(t.x, t.y, t.r * 2.8 * scale + 16)) visible.push(t);
    }
    visible.sort((a, b) => a.r - b.r);

    const paint = (t) => {
      const m = KINDS[t.kind].type === 'creature' ? remember(t, time, dt) : null;
      if (t.mood === 'flee' && dt > 0 && Math.random() < dt * 5) {
        emit('dust', t.x - Math.cos(t.heading) * t.r, t.y - Math.sin(t.heading) * t.r, -t.vx * 0.15, -t.vy * 0.15, 0.45, t.r * 0.18, '#dcc79e');
      }
      drawThing(c, t, {
        s: scale,
        time,
        phase: m?.phase,
        edible: !dead && t.kind !== 'glob' && canEat(p.r, t.r),
        danger: isDanger(t, p.r),
        look: Math.atan2(p.y - t.y, p.x - t.x),
      });
    };
    // Smaller things lie under the slime and bigger ones over it.
    let i = 0;
    for (; i < visible.length && visible[i].r <= p.r; i++) paint(visible[i]);
    drawSwallows(p, time, dt);
    if (!dead) {
      c.save();
      c.translate(p.x, p.y);
      c.beginPath();
      c.ellipse(p.r * 0.16, p.r * 0.26, p.r * 0.98, p.r * 0.94, 0, 0, TAU);
      c.fillStyle = 'rgba(78,50,22,0.3)';
      c.fill();
      drawSlime(c, { r: p.r, t: time, px: p.r * scale, vx: p.vx, vy: p.vy, aimX: p.aimX, aimY: p.aimY, ripple, pucker });
      c.restore();
    }
    for (; i < visible.length; i++) paint(visible[i]);
    drawParticles(dt);

    // Screen space: warnings and the plate's soft edge.
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!dead && !won) {
      for (const t of visible) {
        const noticed = creatures.get(t.id)?.noticed;
        if (noticed && isDanger(t, p.r)) {
          bang(width / 2 + (t.x - camX) * scale, height / 2 + (t.y - camY) * scale - t.r * scale * 1.4 - 14, noticed);
        }
      }
      for (const t of state.things) {
        if (t.mood === 'hunt' && isDanger(t, p.r) && !onScreen(t.x, t.y, t.r * scale * 0.6)) chevron(p, t, time);
      }
    }

    if (frames % 240 === 0) {
      for (const [id, m] of creatures) if (frames - m.seen > 240) creatures.delete(id);
    }
  }

  // Where on the ground a point of the window is.
  function toWorld(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    return { x: (clientX - box.left - width / 2) / scale + camX, y: (clientY - box.top - height / 2) / scale + camY };
  }

  return { resize, reset, event, draw, toWorld, onScreen };
}
