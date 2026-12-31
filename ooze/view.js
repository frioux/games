// A world on the canvas: the ground, everything on it, the camera and the small bursts of juice.
import {
  KINDS, SIGHT, biteOf, canLunge, dropsOf, heatOf, isDanger, isEdible, isForbidden, isTarget, streakShare,
} from './engine.js';
import { SLIMES, drawGlob, drawKind, drawSlime, kindArt, pose } from './art.js';
import { INK, TAU, clamp, drawGround, hash, nib } from './paint.js';
import { createGround } from './ground.js';
import { sharpness } from '../frames.js';
import { THEMES } from './worlds/art.js';

const GLOB_LIFE = 20; // seconds before the engine lets a glob soak away
const SWALLOW = 0.16;
const HUD_ROOM = 150; // screen pixels at the top that the arrows keep clear of
const NO = '#5b2a86'; // the colour of "do not"

const calm = matchMedia('(prefers-reduced-motion: reduce)');

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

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

// How near something is to being small enough to absorb: a dial that fills as the player grows.
function almost(c, t, unit, share) {
  const r = t.r * 1.16 + 4 * unit;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(t.x, t.y, r, 0, TAU);
  c.lineWidth = 3.4 * unit;
  c.strokeStyle = 'rgba(58,39,24,0.28)';
  c.stroke();
  c.beginPath();
  c.arc(t.x, t.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * share);
  c.lineWidth = 2.4 * unit;
  c.strokeStyle = '#fff3a0';
  c.stroke();
}

function star(c, x, y, r, turn) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = turn + (i / 8) * TAU;
    const k = i % 2 ? r * 0.34 : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
}

// A golden treat: rays behind it, and a twinkle in front.
function rays(c, t, unit, time) {
  const r = t.r * 1.5 + 7 * unit;
  c.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = time * 0.7 + (i / 24) * TAU;
    const k = i % 2 ? r * 0.72 : r * (1.05 + 0.12 * Math.sin(time * 5 + i));
    c.lineTo(t.x + Math.cos(a) * k, t.y + Math.sin(a) * k);
  }
  c.closePath();
  c.fillStyle = 'rgba(255,204,30,0.75)';
  c.fill();
  c.lineWidth = 1.6 * unit;
  c.strokeStyle = '#a86a00';
  c.stroke();
}

function twinkle(c, t, unit, time) {
  c.beginPath();
  c.arc(t.x, t.y, t.r * 1.02, 0, TAU);
  c.fillStyle = 'rgba(255,205,40,0.38)';
  c.fill();
  for (let i = 0; i < 3; i++) {
    const beat = (time * 0.8 + i / 3) % 1;
    const a = i * 2.1 + Math.floor(time * 0.8 + i / 3) * 1.7;
    star(c, t.x + Math.cos(a) * t.r * 0.9, t.y + Math.sin(a) * t.r * 0.9, Math.sin(beat * Math.PI) * (t.r * 0.32 + 4 * unit), 0);
    c.fillStyle = '#fffbe0';
    c.fill();
    c.lineWidth = unit;
    c.strokeStyle = '#a86a00';
    c.stroke();
  }
}

// Little stars circling the head of something stunned.
function daze(c, t, unit, time) {
  for (let i = 0; i < 3; i++) {
    const a = time * 4 + (i / 3) * TAU;
    star(c, t.x + Math.cos(a) * t.r * 0.8, t.y - t.r * 0.35 + Math.sin(a) * t.r * 0.35, t.r * 0.16 + 3.5 * unit, a);
    c.fillStyle = '#fff6c0';
    c.fill();
    c.lineWidth = 1.2 * unit;
    c.strokeStyle = INK;
    c.stroke();
  }
}

// Draws one thing in world coordinates, with its shadow and the marks that say what it is to the
// player. `o` = { s, time, phase, edible, danger, forbidden, target, near, look, shadow, tiled }; `near` is
// how close, from 0 to 1, a solid thing is to being edible, or 0 to say nothing about it.
export function drawThing(c, t, { s, time, phase = 0, edible = false, danger = false, forbidden = false, target = false, near = 0, look = 0, shadow = 'rgba(78,50,22,0.27)', tiled = false }) {
  const px = t.r * s;
  const unit = 1 / s; // one screen pixel
  if (t.kind === 'glob') {
    const r = Math.max(t.r, 3 * unit); // a droplet stays visible however small
    if (t.lure > 0) {
      const beat = (time * 1.5) % 1;
      c.beginPath();
      c.arc(t.x, t.y, r * (1.2 + beat * 2), 0, TAU);
      c.lineWidth = 2 * unit;
      c.strokeStyle = `rgba(255,240,140,${1 - beat})`;
      c.stroke();
    }
    c.globalAlpha = clamp(GLOB_LIFE - t.age, 0, 1);
    c.save();
    c.translate(t.x, t.y);
    c.beginPath();
    c.arc(r * 0.18, r * 0.26, r, 0, TAU);
    c.fillStyle = 'rgba(80,52,20,0.22)';
    c.fill();
    drawGlob(c, r, r * s, t.id, time, t.from ?? 'player', tiled);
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

  if (t.gold) rays(c, t, unit, time);
  if (near) almost(c, t, unit, near);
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

  if (KINDS[t.kind].type === 'rival') {
    c.save();
    c.translate(t.x, t.y);
    const { temper } = KINDS[t.kind];
    drawSlime(c, {
      r: t.r, t: time + t.id, px, vx: t.vx, vy: t.vy, aimX: Math.cos(t.heading), aimY: Math.sin(t.heading), kind: t.kind,
      scowl: temper === 'bully' || t.mood === 'hunt', big: temper === 'skittish' || t.mood === 'flee', gape: t.mood === 'hunt' ? 1 : 0, tiled,
    });
    c.restore();
  } else if (px < 4.5) {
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
    drawKind(c, t.kind, pose(posed, { seed: t.id, t: time, phase, mood: t.mood === 'lured' ? 'hunt' : t.mood, px, heading: t.heading, look }));
    c.restore();
  }
  if (t.slow > 0) {
    c.save();
    c.translate(t.x, t.y);
    for (let i = 0; i < 5; i++) {
      const a = hash(t.id, i) * TAU;
      c.beginPath();
      c.arc(Math.cos(a) * t.r * 0.7, Math.sin(a) * t.r * 0.7, t.r * (0.16 + hash(t.id, i + 9) * 0.14), 0, TAU);
      c.fillStyle = 'rgba(255,214,10,0.85)';
      c.fill();
      c.lineWidth = unit;
      c.strokeStyle = '#9a6a08';
      c.stroke();
    }
    c.restore();
  }
  if (t.gold) twinkle(c, t, unit, time);
  if (t.stun > 0.1) daze(c, t, unit, time);
  if (forbidden) noEntryBadge(c, t, unit);
}

// ---------------------------------------------------------------- the view

export function createView(canvas) {
  const c = canvas.getContext('2d', { alpha: false }); // it covers the page, so there is nothing to blend it with
  const ground = createGround(c);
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
  let covered = null; // the part of the window at its right edge that arrows keep out of
  let fading = null; // { theme, left }: the ground of the world being left behind
  let kick = 0; // a brief zoom on a big moment
  let stretch = 0;
  let heat = 0; // how far into the colours of a frenzy, from 0 to 1
  let gape = 0;

  const creatures = new Map(); // id -> what only the drawing needs to remember
  const visible = [];
  const swallows = [];
  const trail = [];
  const words = []; // { text, x, y, age, life, size, colour }, in world coordinates
  const particles = Array.from({ length: 320 }, () => ({ age: 1, life: 0 }));
  let nextParticle = 0;

  function resize() {
    width = canvas.clientWidth || 1;
    height = canvas.clientHeight || 1;
    ratio = sharpness(width, height);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ground.forget();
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

  let tally = null; // the points on show, which a quick run of meals adds to rather than piling up

  function score(points, x, y, size, colour) {
    if (tally && words.includes(tally) && tally.age < 0.3) {
      tally.points += points;
      Object.assign(tally, { text: `+${tally.points}`, age: Math.min(tally.age, 0.12), size: Math.min(26, Math.max(size, tally.size + 0.6)), colour });
      return;
    }
    say(`+${points}`, x, y, size, colour);
    tally = words.at(-1);
    tally.points = points;
  }

  // Words that float up from where something happened.
  function say(text, x, y, size = 15, colour = '#fff6c8', life = 0.9) {
    if (words.length > 14) words.shift();
    words.push({ text, x, y, age: 0, life, size, colour });
  }

  function jolt(amount) {
    if (!calm.matches) kick = Math.max(kick, amount);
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
      gape = 0;
      if (e.kind === 'glob') return;
      stretch = -clamp(0.25 + share, 0, 0.9);
      const was = visible.find((t) => t.id === e.id);
      swallows.push({ kind: e.kind, x: e.x, y: e.y, r: e.r, heading: was?.heading ?? 0, id: e.id, age: 0 });
      spray('drop', e.x, e.y, Math.round(3 + share * 8), unit * 4, 0.45, unit * 0.11, SLIMES[KINDS[e.kind].type === 'rival' ? e.kind : 'player'].body);
      emit('ring', e.x, e.y, 0, 0, 0.35, Math.max(e.r, unit * 0.4), 'rgb(255,240,120)');
      // Clear of the slime, and a little scattered, so that they can be read.
      score(e.points, p.x + (Math.random() - 0.5) * unit * 3.4, p.y - unit * (1.7 + Math.random() * 0.9), 11 + Math.min(12, e.streak * 0.5 + share * 8), e.gold ? '#ffd84a' : state.frenzy > 0 ? '#ffb45a' : '#fff6c8');
      if (share > 0.62) {
        jolt(0.05 + share * 0.05);
        emit('ring', p.x, p.y, 0, 0, 0.5, unit * 1.3, 'rgb(255,250,200)');
      }
      if (e.boss || e.name) {
        jolt(0.16);
        if (!calm.matches) shake = 9;
        confetti(p, 60);
      }
    } else if (e.type === 'bump') {
      if (!calm.matches) shake = 6;
      spray('dust', e.x, e.y, 6, unit * 2, 0.5, unit * 0.16, theme.ground.dust);
    } else if (e.type === 'hurt') {
      if (!calm.matches) shake = 10;
      ripple = 1;
      say('ouch', e.x, e.y, 18, '#ffb080');
      spray('drop', e.x, e.y, 14, unit * 5, 0.6, unit * 0.14, '#ffd60a');
      emit('ring', e.x, e.y, 0, 0, 0.4, unit * 0.5, 'rgb(255,120,20)');
    } else if (e.type === 'spat') {
      if (!calm.matches) shake = 10;
      ripple = pucker = 1;
      spray('drop', e.x, e.y, 14, unit * 5, 0.6, unit * 0.14, '#ffd60a');
      emit('ring', e.x, e.y, 0, 0, 0.4, unit * 0.6, NO);
    } else if (e.type === 'gulp') {
      spray('drop', e.x, e.y, 3, unit * 2, 0.35, unit * 0.08, '#ffd60a');
    } else if (e.type === 'lunge') {
      stretch = 1;
      pucker = 1;
      spray('drop', e.x - e.dx * unit, e.y - e.dy * unit, 9, unit * 5, 0.4, unit * 0.12, '#ffd60a');
      emit('ring', e.x, e.y, 0, 0, 0.3, unit, 'rgb(255,250,210)');
    } else if (e.type === 'tear') {
      jolt(0.08);
      if (!calm.matches) shake = 9;
      say('rip!', e.x, e.y, 20, '#ffd0a0');
      gape = 1;
      ripple = 1;
      spray('dust', e.x, e.y, 8, unit * 4, 0.5, unit * 0.2, theme.ground.dust);
    } else if (e.type === 'shell') {
      jolt(0.12);
      if (!calm.matches) shake = 12;
      say('thick hide!', p.x, p.y - unit * 1.6, 20, '#ffe0a8', 1.3);
      spray('drop', e.x, e.y, 16, unit * 6, 0.6, unit * 0.16, '#9a6a3c');
      emit('ring', p.x, p.y, 0, 0, 0.5, unit * 1.4, 'rgb(180,120,60)');
    } else if (e.type === 'burst') {
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU;
        emit('dust', e.x, e.y, Math.cos(a) * e.r * 3.4, Math.sin(a) * e.r * 3.4, 0.8, unit * 0.2, i % 2 ? '#c9a0e8' : '#f3e6fa');
      }
      emit('wave', e.x, e.y, 0, 0, 0.45, e.r, 'rgb(190,140,225)');
    } else if (e.type === 'frenzy') {
      jolt(0.12);
      emit('wave', p.x, p.y, 0, 0, 0.6, unit * 9, 'rgb(255,150,40)');
      confetti(p, 24, ['#ff9d1f', '#ffd45c', '#ff6a3a']);
    } else if (e.type === 'treat') {
      jolt(0.1);
      confetti(e, 26, ['#ffd84a', '#fff6c0', '#ffb300']);
    } else if (e.type === 'streak') {
      if (e.n >= 5) say(`streak of ${e.n}`, p.x, p.y - unit * 1.5, 14, '#fff6c8', 1.2);
    } else if (e.type === 'close') {
      say('close one! +150', p.x, p.y - unit * 1.7, 19, '#c8f5ff', 1.4);
    } else if (e.type === 'unlock' && e.hunter) {
      jolt(0.12);
      emit('wave', p.x, p.y, 0, 0, 0.7, unit * 14, 'rgb(255,226,90)');
    } else if (e.type === 'turn') {
      jolt(0.16);
      emit('wave', p.x, p.y, 0, 0, 0.9, unit * 18, 'rgb(255,226,90)');
      emit('wave', p.x, p.y, 0, 0, 0.6, unit * 12, 'rgb(255,250,210)');
    } else if (e.type === 'steal') {
      if (onScreen(e.x, e.y)) say('mine!', e.x, e.y, 17, '#ffc0d0', 1.2);
    } else if (e.type === 'world') {
      fading = { theme, left: 1 };
      theme = THEMES[e.id];
      jolt(0.14);
      emit('wave', p.x, p.y, 0, 0, 1, unit * 18, 'rgb(255,250,220)');
    } else if (e.type === 'regrow') {
      if (!calm.matches) shake = 14;
      size = p.r * 2;
      spray('drop', p.x, p.y, 34, unit * 9, 0.9, unit * 0.25, '#ffd60a');
      emit('wave', p.x, p.y, 0, 0, 0.8, unit * 14, 'rgb(230,60,40)');
    } else if (e.type === 'mutate') {
      ripple = 1;
      confetti(p, 20, ['#a8e08a', '#fff3a0', '#7cc8b4']);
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
      confetti(p, 150);
    }
  }

  function confetti({ x, y }, count, colours = ['#f6a0b4', '#fff3dc', '#ffd23a', '#e9604c', '#c9a0e8']) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const v = size * (1 + Math.random() * 11);
      const life = (count > 100 ? 2 : 0.8) * (1 + Math.random());
      emit('petal', x, y, Math.cos(a) * v, Math.sin(a) * v, life, size * (0.16 + Math.random() * 0.2), colours[i % colours.length]);
    }
  }

  function reset(state) {
    creatures.clear();
    visible.length = swallows.length = trail.length = words.length = 0;
    for (const p of particles) p.life = 0;
    shake = ripple = pucker = leadX = leadY = kick = stretch = heat = gape = 0;
    fading = null;
    killer = null;
    dead = won = false;
    theme = THEMES[state.world] ?? THEMES.garden;
    camX = state.player.x;
    camY = state.player.y;
    size = state.player.r;
  }

  function camera(state, dt) {
    const p = state.player;
    size += ((won ? p.r * 1.7 : p.r) - size) * ease(won ? 1.2 : 3, dt);
    scale = (Math.max(width, height) / 2 / (SIGHT * size)) * (1 + kick);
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
      if (p.type === 'wave') {
        c.arc(p.x, p.y, p.r * (1 - left * left), 0, TAU);
        c.lineWidth = (3 + 9 * left) * unit;
        c.strokeStyle = p.colour;
        c.stroke();
        continue;
      }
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

  // The streak, as a ring round the slime: dots for the meals, and the time left as its strength.
  function streakRing(state, time) {
    const p = state.player;
    const unit = 1 / scale;
    const r = p.r * 1.42 + 6 * unit;
    c.lineCap = 'round';
    if (state.frenzy > 0) {
      c.beginPath();
      c.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(state.frenzy / 5, 0, 1));
      c.lineWidth = 6 * unit;
      c.strokeStyle = '#8a2a0c';
      c.stroke();
      c.lineWidth = 3.4 * unit;
      c.strokeStyle = Math.sin(time * 20) > 0 ? '#ffd45c' : '#ff9d1f';
      c.stroke();
      return;
    }
    if (state.streak < 2) return;
    const fade = streakShare(state);
    c.globalAlpha = 0.35 + 0.65 * Math.min(1, fade * 2);
    c.beginPath();
    c.arc(p.x, p.y, r, 0, TAU);
    c.lineWidth = 4 * unit;
    c.strokeStyle = 'rgba(58,39,24,0.3)';
    c.stroke();
    c.beginPath();
    c.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, heatOf(state)));
    c.lineWidth = 6 * unit;
    c.strokeStyle = '#8a4a0c';
    c.stroke();
    c.lineWidth = 3.6 * unit;
    c.strokeStyle = '#ffae2b';
    c.stroke();
    c.globalAlpha = 1;
  }

  // What the mutations have done to the player's body, under it and round it.
  function growths(state, time) {
    const p = state.player;
    const unit = 1 / scale;
    const { feelers = 0, barbs = 0, hide = 0 } = state.mutations;
    if (feelers || state.frenzy > 0) {
      c.lineCap = 'round';
      let reaching = 0;
      const reach = p.r * (1 + Math.max([0, 1.8, 2.8][feelers], state.frenzy > 0 ? 1.6 : 0));
      const most = p.r * Math.max([0, 0.4, 0.6][feelers], state.frenzy > 0 ? 0.5 : 0);
      for (const t of visible) {
        if (reaching > 7) break;
        if (t.r > most || !isEdible(state, t) || state.forbidden.includes(t.kind)) continue;
        const dx = t.x - p.x, dy = t.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > reach || d < p.r) continue;
        reaching++;
        const bend = Math.sin(time * 9 + t.id) * 0.18;
        c.beginPath();
        c.moveTo(p.x + (dx / d) * p.r * 0.8, p.y + (dy / d) * p.r * 0.8);
        c.quadraticCurveTo(p.x + dx * 0.6 - dy * bend, p.y + dy * 0.6 + dx * bend, t.x, t.y);
        c.lineWidth = p.r * 0.17 + 2 * unit;
        c.strokeStyle = '#83560a';
        c.stroke();
        c.lineWidth = p.r * 0.17;
        c.strokeStyle = '#ffd60a';
        c.stroke();
      }
    }
    if (barbs) {
      const out = canLunge(state) || state.lunging > 0 ? 1 : 0.45;
      c.beginPath();
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + time * 0.15;
        const tip = p.r * (1.02 + 0.2 * barbs * out);
        c.moveTo(p.x + Math.cos(a - 0.1) * p.r * 0.94, p.y + Math.sin(a - 0.1) * p.r * 0.94);
        c.lineTo(p.x + Math.cos(a) * tip, p.y + Math.sin(a) * tip);
        c.lineTo(p.x + Math.cos(a + 0.1) * p.r * 0.94, p.y + Math.sin(a + 0.1) * p.r * 0.94);
      }
      c.fillStyle = '#fff3dc';
      c.fill();
      c.lineWidth = 1.4 * unit;
      c.strokeStyle = INK;
      c.stroke();
    }
    if (hide && state.hideWait <= 0) {
      c.beginPath();
      c.arc(p.x, p.y, p.r * 1.07, 0, TAU);
      c.lineWidth = p.r * 0.16;
      c.strokeStyle = '#a8703c';
      c.stroke();
      c.setLineDash([p.r * 0.05, p.r * 0.32]);
      c.lineWidth = p.r * 0.2;
      c.strokeStyle = '#5c3718';
      c.stroke();
      c.setLineDash([]);
    }
  }

  function drawDrops(state, time) {
    for (const [i, drop] of dropsOf(state).entries()) {
      c.save();
      c.translate(drop.x, drop.y);
      const a = Math.atan2(drop.y - state.player.y, drop.x - state.player.x) + Math.PI / 2;
      drawSlime(c, { r: drop.r, t: time + i, px: drop.r * scale, aimX: Math.cos(a), aimY: Math.sin(a), kind: state.frenzy > 0 ? 'frenzy' : 'player', tiled: theme.tiled });
      c.restore();
    }
  }

  // In screen pixels, over everything.
  function drawWords(dt) {
    c.textAlign = 'center';
    c.lineJoin = 'round';
    for (let i = words.length - 1; i >= 0; i--) {
      const w = words[i];
      w.age += dt;
      if (w.age >= w.life) {
        words.splice(i, 1);
        continue;
      }
      const k = w.age / w.life;
      const pop = Math.min(1, w.age * 9) * (1 + 0.25 * Math.max(0, 1 - w.age * 6));
      c.globalAlpha = Math.min(1, (1 - k) * 2.5);
      c.font = `800 ${(w.size * pop).toFixed(1)}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
      const x = width / 2 + (w.x - camX) * scale;
      const y = height / 2 + (w.y - camY) * scale - 34 * k;
      c.lineWidth = 3.5;
      c.strokeStyle = INK;
      c.strokeText(w.text, x, y);
      c.fillStyle = w.colour;
      c.fillText(w.text, x, y);
    }
    c.globalAlpha = 1;
  }

  // What a rival or a boss goes by.
  function label(t, name, colour) {
    const x = width / 2 + (t.x - camX) * scale;
    const y = height / 2 + (t.y + t.r) * scale - camY * scale + 17;
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.font = '800 12px ui-rounded, "SF Pro Rounded", system-ui, sans-serif';
    c.lineWidth = 3.5;
    c.strokeStyle = 'rgba(255,248,228,0.9)';
    c.strokeText(name, x, y);
    c.fillStyle = colour;
    c.fillText(name, x, y);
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
  function chevron(p, t, time, colour, small = false) {
    const fromX = width / 2 + (p.x - camX) * scale;
    const fromY = height / 2 + (p.y - camY) * scale;
    const dx = t.x - p.x, dy = t.y - p.y;
    const tx = dx > 0 ? (width - 30 - fromX) / dx : dx < 0 ? (30 - fromX) / dx : Infinity;
    const ty = dy > 0 ? (height - 56 - fromY) / dy : dy < 0 ? (HUD_ROOM - fromY) / dy : Infinity;
    let k = Math.min(tx, ty);
    // Not under whatever is laid over the corner.
    if (covered && fromX + dx * k > covered.left - 20 && fromY + dy * k > covered.top - 20 && fromY + dy * k < covered.bottom + 20) {
      const back = [dx > 0 && (covered.left - 20 - fromX) / dx, dy > 0 && (covered.top - 20 - fromY) / dy].filter((each) => each > 0 && each < k);
      if (back.length) k = Math.max(...back);
    }
    const pulse = (small ? 0.72 : 1) * (1 + (small ? 0.05 : 0.16) * Math.sin(time * 11));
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

  // With none of the things the level is about in sight, points at the nearest.
  function lead(state, time) {
    const p = state.player;
    let best = null;
    let near = Infinity;
    for (const t of state.things) {
      if (!isTarget(state, t) || !isEdible(state, t)) continue;
      if (onScreen(t.x, t.y)) return;
      const d = (t.x - p.x) ** 2 + (t.y - p.y) ** 2;
      if (d < near) [best, near] = [t, d];
    }
    if (best) chevron(p, best, time, '#f0b400');
  }

  // The edges of the screen warm up in a frenzy.
  function glow(strength, time) {
    const beat = calm.matches ? 0.5 : 0.5 + 0.5 * Math.sin(time * 9);
    for (const [inset, alpha] of [[4, 0.5], [13, 0.28], [26, 0.14]]) {
      c.lineWidth = inset === 4 ? 9 : 14;
      c.strokeStyle = `rgba(255,${120 + Math.round(beat * 60)},20,${alpha * strength})`;
      c.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
    }
  }

  function draw(state, dt, time) {
    frames++;
    const p = state.player;
    camera(state, dt);
    shake *= Math.exp(-dt * 9);
    ripple *= Math.exp(-dt * 4);
    pucker *= Math.exp(-dt * 14);
    kick *= Math.exp(-dt * 7);
    if (state.lunging > 0) stretch = 1;
    else stretch *= Math.exp(-dt * 9);
    heat += ((state.frenzy > 0 ? 1 : 0) - heat) * ease(8, dt);

    const jx = shake > 0.3 ? (Math.random() - 0.5) * shake : 0;
    const jy = shake > 0.3 ? (Math.random() - 0.5) * shake : 0;
    const z = ratio * scale;
    c.setTransform(z, 0, 0, z, ratio * (width / 2 + jx) - camX * z, ratio * (height / 2 + jy) - camY * z);
    const halfW = width / 2 / scale + 8 / scale, halfH = height / 2 / scale + 8 / scale;
    const box = { left: camX - halfW, right: camX + halfW, top: camY - halfH, bottom: camY + halfH };
    if (fading) {
      fading.left -= dt / 1.6;
      if (fading.left <= 0) fading = null;
    }
    if (fading) {
      drawGround(c, fading.theme.ground, box, scale);
      drawGround(c, theme.ground, box, scale, 1 - fading.left);
    } else ground.draw(theme.ground, box, scale, ratio >= 1.5);
    slimeTrail(p, time, dt);

    visible.length = 0;
    for (const t of state.things) {
      if (onScreen(t.x, t.y, t.r * 2.8 * scale + 16)) visible.push(t);
    }
    visible.sort((a, b) => a.r - b.r);

    const bite = biteOf(state);
    let mouthful = false;
    const paint = (t) => {
      const m = KINDS[t.kind].type === 'creature' ? remember(t, time, dt) : null;
      if (t.mood === 'flee' && dt > 0 && Math.random() < dt * 5) {
        emit('dust', t.x - Math.cos(t.heading) * t.r, t.y - Math.sin(t.heading) * t.r, -t.vx * 0.15, -t.vy * 0.15, 0.45, t.r * 0.18, '#dcc79e');
      }
      const forbidden = isForbidden(state, t);
      const edible = !dead && !state.forbidden.includes(t.kind) && isEdible(state, t);
      const { type } = KINDS[t.kind];
      const close = p.r / (t.r * bite);
      if (edible && !swallows.length && (t.x - p.x) ** 2 + (t.y - p.y) ** 2 < (p.r * 1.9 + t.r) ** 2) mouthful = true;
      drawThing(c, t, {
        s: scale,
        time,
        phase: m?.phase,
        edible,
        danger: isDanger(state, t),
        forbidden,
        target: edible && isTarget(state, t),
        near: !dead && !edible && close > 0.72 && type !== 'hazard' && type !== 'glob' && !state.forbidden.includes(t.kind) ? (close - 0.72) / 0.28 : 0,
        look: Math.atan2(p.y - t.y, p.x - t.x),
        shadow: theme.ground.shadow,
        tiled: theme.tiled,
      });
    };
    // Smaller things lie under the slime and bigger ones over it.
    let i = 0;
    for (; i < visible.length && visible[i].r <= p.r; i++) paint(visible[i]);
    drawSwallows(p, time, dt);
    gape += ((mouthful ? 1 : 0) - gape) * ease(12, dt);
    if (!dead) {
      streakRing(state, time);
      growths(state, time);
      c.save();
      c.translate(p.x, p.y);
      c.beginPath();
      c.ellipse(p.r * 0.16, p.r * 0.26, p.r * 0.98, p.r * 0.94, 0, 0, TAU);
      c.fillStyle = 'rgba(78,50,22,0.3)';
      c.fill();
      drawSlime(c, { r: p.r, t: time, px: p.r * scale, vx: p.vx, vy: p.vy, aimX: p.aimX, aimY: p.aimY, ripple, pucker, stretch, gape, kind: heat > 0.5 ? 'frenzy' : 'player', tiled: theme.tiled });
      c.restore();
      drawDrops(state, time);
    }
    for (; i < visible.length; i++) paint(visible[i]);
    drawParticles(dt);

    // Screen space: the world's own air, then warnings.
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    theme.ambience?.(c, { width, height, time, still: calm.matches });
    if (heat > 0.02) glow(heat, time);
    if (!dead && !won) {
      const { type: goal } = state.goal;
      if (goal === 'collect' || goal === 'tidy' || state.goal.apex) lead(state, time);
      let gold = null; // the nearest treat: an arrow each would be a crowd
      let far = Infinity;
      for (const t of state.things) {
        const { type } = KINDS[t.kind];
        if (type === 'rival' && onScreen(t.x, t.y, 30)) label(t, t.name, SLIMES[t.kind].ink);
        else if (t.boss && onScreen(t.x, t.y, 30)) label(t, ...(isEdible(state, t) ? ['yours now', '#3f6b1c'] : [`the ${KINDS[t.kind].label}`, '#9c1c18']));
        if (t.gold) {
          const d = (t.x - p.x) ** 2 + (t.y - p.y) ** 2;
          if (d < far) [gold, far] = [t, d];
        }
        if (onScreen(t.x, t.y, t.r * scale * 0.6)) continue;
        if (t.gold) continue;
        if (t.boss && t.mood !== 'hunt') chevron(p, t, time, isEdible(state, t) ? '#f0b400' : '#7c2320', !isEdible(state, t));
        else if (type === 'rival' && (goal === 'rivals' || goal === 'race') && t.mood !== 'hunt') chevron(p, t, time, SLIMES[t.kind].body, true);
      }
      if (gold && !onScreen(gold.x, gold.y, gold.r * scale * 0.6)) chevron(p, gold, time, '#ffd84a', true);
      for (const t of visible) {
        const noticed = creatures.get(t.id)?.noticed;
        if (noticed && isDanger(state, t)) {
          bang(width / 2 + (t.x - camX) * scale, height / 2 + (t.y - camY) * scale - t.r * scale * 1.4 - 14, noticed);
        }
      }
      for (const t of state.things) {
        if (t.mood === 'hunt' && isDanger(state, t) && !onScreen(t.x, t.y, t.r * scale * 0.6)) chevron(p, t, time, '#d41f1a');
      }
    }

    drawWords(dt);

    if (frames % 240 === 0) {
      for (const [id, m] of creatures) if (frames - m.seen > 240) creatures.delete(id);
    }
  }

  /** Keeps the arrows out from under something at the right edge: { left, top, bottom }, or null. */
  function cover(box) {
    covered = box;
  }

  // Where on the ground a point of the window is.
  function toWorld(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    return { x: (clientX - box.left - width / 2) / scale + camX, y: (clientY - box.top - height / 2) / scale + camY };
  }

  return { resize, reset, event, draw, toWorld, onScreen, cover };
}
