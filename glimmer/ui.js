// Input, the frame loop and the screens: title, playing, paused and game over.
import { createGame, step, TICK, WATER_Y } from './engine.js';
import { createView } from './view.js';
import { createAudio } from './audio.js';
import { CALM, FULL, createPacer } from '../frames.js';
import { best, isMuted, recordScore, toggleMuted } from './storage.js';

const RETRY_DELAY = 400; // milliseconds, so that a frantic last tap does not restart at once
const SETTLED = 2000; // milliseconds after a fall by which the sparks have gone out
const HOVER_Y = WATER_Y * 0.46;

const $ = (id) => document.getElementById(id);
const canvas = $('world');
const view = createView(canvas);
const audio = createAudio(isMuted);

let mode = 'title'; // 'title' | 'playing' | 'paused' | 'over'
let game = null;
let previous = null; // position one tick ago, to draw smoothly between ticks
let wantsFlap = false;
let owed = 0; // seconds not yet simulated
let clock = 0; // animation time; stands still while paused
let scrolled = 0; // parallax left over from earlier runs
let diedAt = 0;
let last = performance.now();
let drawnFor = null; // the mode of the last picture
const due = createPacer();

function show(next) {
  mode = next;
  document.body.dataset.mode = next;
}

function start() {
  scrolled += game?.distance ?? 0;
  game = createGame((Math.random() * 2 ** 32) | 0);
  previous = { y: game.y, distance: 0 };
  owed = 0;
  view.reset();
  $('score').textContent = '0';
  show('playing');
}

function tap() {
  if (mode === 'over' && performance.now() - diedAt < RETRY_DELAY) return;
  if (mode === 'title' || mode === 'over') start();
  if (mode === 'paused') show('playing');
  wantsFlap = true;
}

function gameOver() {
  diedAt = performance.now();
  const record = recordScore(game.score);
  $('final').textContent = game.score;
  $('over-best').textContent = best();
  $('record').hidden = !record;
  show('over');
}

function tick() {
  previous = { y: game.y, distance: game.distance };
  step(game, { flap: wantsFlap });
  wantsFlap = false;
  for (const event of game.events) {
    audio.play(event);
    if (event === 'flap') view.flap(game.y);
    if (event === 'dew') view.dewdrop(game.y);
    if (event === 'gate' || event === 'dew') $('score').textContent = game.score;
    if (event === 'die') {
      view.die(game.y);
      gameOver();
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  // Nothing moves while paused, so one picture will do.
  if (mode === 'paused' && drawnFor === mode) {
    last = now;
    return;
  }
  const lively = !drawnFor || mode === 'playing' || (mode === 'over' && now - diedAt < SETTLED);
  if (!due(now, lively ? FULL : CALM)) return;
  const dt = mode === 'paused' ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  clock += dt;

  if (mode === 'playing') {
    owed += dt;
    while (owed >= TICK && mode === 'playing') {
      owed -= TICK;
      tick();
    }
  }

  let scene;
  if (!game) {
    scene = { y: HOVER_Y + Math.sin(clock * 2.4) * 9, vy: Math.cos(clock * 2.4) * 60, distance: 0, scroll: clock * 40, dead: false };
  } else {
    // A fallen firefly sinks to the water.
    if (mode === 'over') game.y = Math.min(WATER_Y + 4, game.y + 150 * dt);
    const blend = mode === 'over' ? 1 : owed / TICK;
    const distance = previous.distance + (game.distance - previous.distance) * blend;
    scene = {
      y: previous.y + (game.y - previous.y) * (mode === 'over' ? 1 : blend),
      vy: game.vy,
      distance,
      scroll: scrolled + distance,
      dead: game.dead,
    };
  }
  view.draw({ ...scene, game, time: clock }, dt);
  drawnFor = mode;
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (event.button === 0) tap();
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' && event.code !== 'ArrowUp') return;
  // A focused button or link keeps its usual meaning for Space.
  if (event.code === 'Space' && event.target.closest?.('button, a')) return;
  event.preventDefault();
  if (!event.repeat) tap();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'playing') {
    wantsFlap = false;
    show('paused');
  }
  if (!document.hidden) resize(); // a browser may have emptied the canvases meanwhile
});

function paintMute() {
  const muted = isMuted();
  $('mute').textContent = muted ? '🔇' : '🔊';
  $('mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
}
$('mute').addEventListener('click', (event) => {
  toggleMuted();
  audio.sync();
  paintMute();
  // After a mouse or finger, Space should flap again.
  if (event.detail) event.currentTarget.blur();
});

function resize() {
  view.resize();
  drawnFor = null; // that blanked it
}

new ResizeObserver(resize).observe(canvas);
view.resize();
paintMute();
$('title-best').textContent = best();
show('title');
requestAnimationFrame(frame);
