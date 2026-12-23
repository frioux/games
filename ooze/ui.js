// Input, the frame loop and the screens: title, playing, paused, eaten and won.
import { createGame, step, KINDS, TICK } from './engine.js';
import { createView, isDanger } from './view.js';
import { createAudio } from './audio.js';
import { icon } from './art.js';
import { bestSize, bestTime, hasPlayed, isMuted, markPlayed, recordRun, toggleMuted } from './storage.js';

const RETRY_DELAY = 400; // milliseconds, so that a frantic last tap does not restart at once
const END_HOLD = { over: 1.3, won: 2.6 }; // seconds to watch before the result
const TOAST_FOR = 1.8;
const KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};

const $ = (id) => document.getElementById(id);
const canvas = $('world');
const view = createView(canvas);
const audio = createAudio(isMuted);

let mode = 'title'; // 'title' | 'playing' | 'paused' | 'over' | 'won'
let game = createGame(7); // the garden behind the title
let pointer = null; // { id, x, y } while a finger or button is down
let tapped = null; // a press too short to have been seen by a tick
const held = new Set();
let ending = null; // { mode, left } between the end of a run and its result
let owed = 0; // seconds not yet simulated
let clock = 0; // animation time; stands still while paused
let endedAt = 0;
let last = performance.now();
let toasts = [];
let toastLeft = 0;
let heart = 0;

function show(next) {
  mode = next;
  document.body.dataset.mode = next;
}

// Diameter in millimetres is the radius in world units.
function length(r) {
  if (r < 10) return `${Math.floor(r)} mm`;
  if (r < 1000) return `${r < 100 ? Math.floor(r) / 10 : Math.floor(r / 10)} cm`;
  return `${(Math.floor(r / 100) / 10).toFixed(1)} m`;
}

function duration(seconds, tenths = false) {
  const whole = Math.floor(seconds * 10) / 10;
  const minutes = Math.floor(whole / 60);
  const rest = tenths ? (whole % 60).toFixed(1) : String(Math.floor(whole % 60));
  return `${minutes}:${rest.padStart(tenths ? 4 : 2, '0')}`;
}

const withArticle = (word) => `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;

// Text is only touched when it changes.
function write(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text;
}

function hud() {
  write('size', length(game.player.r));
  write('time', duration(game.time));
}

function start() {
  game = createGame((Math.random() * 2 ** 32) | 0);
  view.reset(game);
  markPlayed();
  owed = 0;
  ending = null;
  toasts = [];
  toastLeft = 0;
  pointer = tapped = null;
  $('toast').classList.remove('on');
  hud();
  show('playing');
}

// Starts or resumes from a screen. Says whether it did anything.
function advance() {
  if (mode === 'playing') return false;
  if ((mode === 'over' || mode === 'won') && performance.now() - endedAt < RETRY_DELAY) return true;
  if (mode === 'paused') {
    pointer = tapped = null;
    show('playing');
  } else start();
  return true;
}

function tally() {
  const items = [];
  for (const [kind, { label, plural }] of Object.entries(KINDS)) {
    const count = game.eaten[kind];
    if (!count) continue;
    const item = document.createElement('li');
    item.append(icon(kind), `${count} ${count === 1 ? label : plural}`);
    items.push(item);
  }
  return items;
}

function result(next) {
  ending = null;
  endedAt = performance.now();
  const { biggest, won, time } = game;
  const first = !bestSize(); // nothing to beat yet
  const record = recordRun({ biggest, won, time });
  const panel = $(next);
  panel.querySelector('.tally').replaceChildren(...tally());
  if (won) {
    $('won-time').textContent = duration(time, true);
    $('won-best').textContent = duration(bestTime() ?? time, true);
    $('won-record').hidden = !record.time;
  } else {
    $('killer').textContent = `Eaten by ${withArticle(KINDS[game.killer].label)}`;
    $('over-size').textContent = length(biggest);
    $('over-best').textContent = length(bestSize());
    $('over-record').hidden = first || !record.size;
  }
  panel.querySelector('.card').scrollTop = 0;
  show(next);
}

function aim() {
  let x = 0;
  let y = 0;
  for (const code of held) {
    x += KEYS[code][0];
    y += KEYS[code][1];
  }
  if (x || y) return { x, y };
  const at = pointer ?? tapped;
  if (!at) return null;
  const to = view.toWorld(at.x, at.y);
  return { x: to.x - game.player.x, y: to.y - game.player.y };
}

function handle(event) {
  view.event(event, game);
  switch (event.type) {
    case 'eat':
      audio.play('eat', Math.min(1, event.r / game.player.r));
      break;
    case 'gulp':
      if (view.onScreen(event.x, event.y)) audio.play('gulp');
      break;
    case 'unlock':
      audio.play('unlock');
      toasts.push(`You can absorb ${KINDS[event.kind].plural} now`);
      break;
    case 'die':
      audio.play('die');
      toasts = [];
      toastLeft = 0;
      $('toast').classList.remove('on');
      ending = { mode: 'over', left: END_HOLD.over };
      break;
    case 'win':
      audio.play('win');
      ending = { mode: 'won', left: END_HOLD.won };
      break;
    default:
      audio.play(event.type);
  }
}

function tick() {
  step(game, { aim: aim() });
  tapped = null;
  for (const event of game.events) handle(event);
}

function announce(dt) {
  if (toastLeft > 0) {
    toastLeft -= dt;
    if (toastLeft <= 0) $('toast').classList.remove('on');
    else if (toastLeft > 0.25) return;
  }
  if (toastLeft <= 0 && toasts.length) {
    $('toast').textContent = toasts.shift();
    $('toast').classList.add('on');
    toastLeft = TOAST_FOR;
  }
}

// A heartbeat while something is after the player.
function dread(dt) {
  heart -= dt;
  if (heart > 0) return;
  const hunted = game.things.some((t) => t.mood === 'hunt' && isDanger(t, game.player.r));
  if (!hunted) return;
  audio.play('beat');
  heart = 0.75;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = mode === 'paused' ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  clock += dt;

  if (mode === 'playing') {
    if (ending) {
      ending.left -= dt;
      if (ending.left <= 0) result(ending.mode);
    } else {
      owed += dt;
      while (owed >= TICK && !ending) {
        owed -= TICK;
        tick();
      }
      if (!ending) dread(dt);
      hud();
    }
    announce(dt);
  }
  view.draw(game, dt, clock);
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (event.button !== 0 || advance()) return;
  pointer = tapped = { id: event.pointerId, x: event.clientX, y: event.clientY };
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {}
});
canvas.addEventListener('pointermove', (event) => {
  if (event.pointerId !== pointer?.id) return;
  pointer.x = event.clientX;
  pointer.y = event.clientY;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, (event) => {
    if (event.pointerId === pointer?.id) pointer = null;
  });
}
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
// iOS would otherwise zoom or rubber-band the page under a held finger.
for (const type of ['touchstart', 'touchmove']) canvas.addEventListener(type, (event) => event.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (event) => event.preventDefault());
// A long tally scrolls, so a tap on the result card (as opposed to a drag) also plays again.
for (const card of document.querySelectorAll('.result .card')) card.addEventListener('click', advance);

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const start = event.code === 'Space' || event.code === 'Enter';
  if (!start && !KEYS[event.code]) return;
  // A focused button or link keeps its usual meaning for Space and Enter.
  if (start && event.target.closest?.('button, a')) return;
  event.preventDefault();
  if (mode !== 'playing') {
    if (!event.repeat) advance();
  } else if (KEYS[event.code]) held.add(event.code);
});
window.addEventListener('keyup', (event) => held.delete(event.code));
window.addEventListener('blur', () => {
  held.clear();
  pointer = null;
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden || mode !== 'playing') return;
  held.clear();
  pointer = tapped = null;
  show('paused');
});

function paintMute() {
  const muted = isMuted();
  $('mute').textContent = muted ? '🔇' : '🔊';
  $('mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
}
$('mute').addEventListener('click', (event) => {
  toggleMuted();
  paintMute();
  // After a mouse or finger, Space should start the game again.
  if (event.detail) event.currentTarget.blur();
});

new ResizeObserver(() => view.resize()).observe(canvas);
view.resize();
view.reset(game);
paintMute();
if (bestSize()) {
  $('title-size').textContent = length(bestSize());
  const time = bestTime();
  $('title-time').textContent = time === null ? '' : ` · fastest ${duration(time, true)}`;
  $('title-best').hidden = false;
}
$('how').hidden = hasPlayed();
show('title');
requestAnimationFrame(frame);
