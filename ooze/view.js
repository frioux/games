// A world on the canvas: the ground, everything on it, the camera and the small bursts of juice.
import { KINDS, SIGHT, canEat } from './engine.js';
import { drawGlob, drawKind, drawSlime, kindArt, pose } from './art.js';
import { INK, TAU, clamp, drawGround, hash, nib } from './paint.js';
import { worldOf } from './worlds/index.js';
import { THEMES } from './worlds/art.js';

const GLOB_LIFE = 20; // seconds before the engine lets a glob soak away
const SWALLOW = 0.16;
const HUD_ROOM = 150; // screen pixels at the top that the arrows keep clear of
const NO = '#5b2a86'; // the colour of "do not"

const calm = matchMedia('(prefers-reduced-motion: reduce)');

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

export const isDanger = (thing, playerR) => KINDS[thing.kind].temper === 'hunter' && canEat(thing.r, playerR);

// ---------------------------------------------------------------- things

const posed = {};

function halo(c, t, grow, extra) {
  const [cx, rx, ry] = kindArt(t.kind).shape;
  c.beginPath();
  c.ellipse(t.x + Math.cos(t.heading) * cx * t.r, t.y + Math.sin(t.heading) * cx * t.r, rx * t.r * grow + extra, ry * t.r * grow + extra, t.heading, 0, TAU);
}

// A jagged amber collar: touching this will hurt.
function thorns(c, t, unit, time) {
  const inner = t.r * 1.18 + 2 * unit;
  const outer = t.r * 1.4 + 6 * unit + Math.sin(time * 3 + t.id) * unit;
  c.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const r = i % 2 ? inner : outer;
    c.lineTo(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r);
  }
  c.closePath();
  c.fillStyle = 'rgba(255,150,20,0.55)';
  c.fill();
  c.lineJoin = 'miter';
  c.lineWidth = 1.6 * unit;
  c.strokeStyle = '#2a1608';
  c.stroke();
}

// A dashed violet ring and a struck-through badge: absorbing this ends the level.
function noEntry(c, t, unit) {
  const r = t.r * 1.24 + 3 * unit;
  c.beginPath();
  c.arc(t.x, t.y, r, 0, TAU);
  c.lineWidth = 5 * unit;
  c.strokeStyle = '#fff6ff';
  c.stroke();
  c.setLineDash([6 * unit, 4 * unit]);
  c.lineWidth = 3 * unit;
  c.strokeStyle = NO;
  c.stroke();
  c.setLineDash([]);
}

function noEntryBadge(c, t, unit) {
  const size = clamp((t.r / unit) * 0.45, 6.5, 13) * unit;
  const x = t.x + t.r * 0.85;
  const y = t.y - t.r * 0.85;
  c.beginPath();
  c.arc(x, y, size, 0, TAU);
  c.fillStyle = '#fff';
  c.fill();
  c.moveTo(x - size * 0.66, y - size * 0.66);
  c.lineTo(x + size * 0.66, y + size * 0.66);
  c.lineWidth = size * 0.34;
  c.strokeStyle = NO;
  c.stroke();
}

// Draws one thing in world coordinates, with its shadow and the marks that say what it is to the
// player. `o` = { s, time, phase, edible, danger, forbidden, target, look, shadow }.
export function drawThing(c, t, { s, time, phase = 0, edible = false, danger = false, forbidden = false, target = false, look = 0, shadow = 'rgba(78,50,22,0.27)' }) {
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

  if (forbidden) noEntry(c, t, unit);
  if (t.kind !== 'glob' && KINDS[t.kind].type === 'hazard') thorns(c, t, unit, time);

  // What the level is about.
  if (target) {
    c.beginPath();
    c.arc(t.x, t.y, t.r * 1.4 + (4 + Math.sin(time * 5 + t.id) * 1.5) * unit, 0, TAU);
    c.lineWidth = 4 * unit;
    c.strokeStyle = 'rgba(58,39,24,0.55)';
    c.stroke();
    c.lineWidth = 2.2 * unit;
    c.strokeStyle = '#ffe25a';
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
  const { colour, lift = 1 } = kindArt(t.kind);
  const drop = t.r * (edible ? 0.28 : 0.2) * lift;
  c.save();
  c.translate(drop * 0.7, drop);
  halo(c, t, 0.95, 0);
  c.restore();
  c.fillStyle = shadow;
  c.fill();

  if (px < 4.5) {
    halo(c, t, 1, unit * 0.5);
    c.fillStyle = colour;
    c.fill();
    c.lineWidth = unit;
    c.strokeStyle = INK;
    c.stroke();
  } else {
    c.save();
    c.translate(t.x, t.y);
    c.rotate(t.heading);
    c.scale(t.r, t.r);
    drawKind(c, t.kind, pose(posed, { seed: t.id, t: time, phase, mood: t.mood, px, heading: t.heading, look }));
    c.restore();
  }
  if (forbidden) noEntryBadge(c, t, unit);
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
  let theme = THEMES.garden;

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
      spray('dust', e.x, e.y, 6, unit * 2, 0.5, unit * 0.16, theme.ground.dust);
    } else if (e.type === 'hurt') {
      if (!calm.matches) shake = 10;
      ripple = 1;
      spray('drop', e.x, e.y, 14, unit * 5, 0.6, unit * 0.14, '#ffd60a');
      emit('ring', e.x, e.y, 0, 0, 0.4, unit * 0.5, 'rgb(255,120,20)');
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
      spray('dust', p.x, p.y, 14, unit * 2.5, 0.9, unit * 0.45, theme.ground.dust);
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
    theme = THEMES[worldOf(state.level)?.id] ?? THEMES.garden;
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

  // An arrow at the edge of the screen, towards something that cannot yet be seen.
  function chevron(p, t, time, colour) {
    const fromX = width / 2 + (p.x - camX) * scale;
    const fromY = height / 2 + (p.y - camY) * scale;
    const dx = t.x - p.x, dy = t.y - p.y;
    const tx = dx > 0 ? (width - 30 - fromX) / dx : dx < 0 ? (30 - fromX) / dx : Infinity;
    const ty = dy > 0 ? (height - 56 - fromY) / dy : dy < 0 ? (HUD_ROOM - fromY) / dy : Infinity;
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
    c.fillStyle = colour;
    c.fill();
    c.restore();
  }

  // With none of the things being collected in sight, points at the nearest.
  function lead(state, time) {
    const p = state.player;
    let best = null;
    let near = Infinity;
    for (const t of state.things) {
      if (t.kind !== state.goal.kind || !canEat(p.r, t.r)) continue;
      if (onScreen(t.x, t.y)) return;
      const d = (t.x - p.x) ** 2 + (t.y - p.y) ** 2;
      if (d < near) [best, near] = [t, d];
    }
    if (best) chevron(p, best, time, '#f0b400');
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
    drawGround(c, theme.ground, { left: camX - halfW, right: camX + halfW, top: camY - halfH, bottom: camY + halfH }, scale);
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
      const forbidden = state.forbidden.includes(t.kind);
      const edible = !dead && t.kind !== 'glob' && KINDS[t.kind].type !== 'hazard' && !forbidden && canEat(p.r, t.r);
      drawThing(c, t, {
        s: scale,
        time,
        phase: m?.phase,
        edible,
        danger: isDanger(t, p.r),
        forbidden,
        target: edible && t.kind === state.goal.kind,
        look: Math.atan2(p.y - t.y, p.x - t.x),
        shadow: theme.ground.shadow,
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

    // Screen space: the world's own air, then warnings.
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    theme.ambience?.(c, { width, height, time, still: calm.matches });
    if (!dead && !won) {
      if (state.goal.type === 'collect') lead(state, time);
      for (const t of visible) {
        const noticed = creatures.get(t.id)?.noticed;
        if (noticed && isDanger(t, p.r)) {
          bang(width / 2 + (t.x - camX) * scale, height / 2 + (t.y - camY) * scale - t.r * scale * 1.4 - 14, noticed);
        }
      }
      for (const t of state.things) {
        if (t.mood === 'hunt' && isDanger(t, p.r) && !onScreen(t.x, t.y, t.r * scale * 0.6)) chevron(p, t, time, '#d41f1a');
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
