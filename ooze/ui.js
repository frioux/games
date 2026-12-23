// Input, the frame loop and the screens: title, contents, field guide, level intro, playing, paused
// and the result.
import { createGame, step, score, KINDS, TICK, EAT_RATIO } from './engine.js';
import { createView, isDanger } from './view.js';
import { createAudio } from './audio.js';
import { icon } from './art.js';
import { duration, length } from './format.js';
import { locks } from './progress.js';
import { LEVELS, WORLDS, worldOf } from './worlds/index.js';
import { THEMES } from './worlds/art.js';
import * as store from './storage.js';

const TAP_GUARD = 350; // milliseconds after a screen appears before its buttons listen
const END_HOLD = { eaten: 1.3, forbidden: 1.3, apex: 2.6, goal: 1.6, time: 1 }; // seconds to watch
const URGENT = 20; // seconds left when the clock turns
const TOAST_FOR = 1.8;
const BEHIND_TITLE = 'garden-cat';
const KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};

const unlockAll = new URLSearchParams(location.search).has('unlock');
const built = WORLDS.filter((world) => world.levels.length);
const ordered = built.flatMap((world) => world.levels);

const $ = (id) => document.getElementById(id);
const canvas = $('world');
const view = createView(canvas);
const audio = createAudio(store.isMuted);

let mode = 'title'; // 'title' | 'contents' | 'guide' | 'intro' | 'playing' | 'paused' | 'over'
let shownAt = 0;
let level = LEVELS[BEHIND_TITLE];
let game = createGame(level, 7); // the world behind the screens
let pointer = null; // { id, x, y } while a finger or button is down
let tapped = null; // a press too short to have been seen by a tick
const held = new Set();
let ending = null; // seconds still to watch before the result
let banked = {}; // what of this run's meals the field guide already has
let owed = 0; // seconds not yet simulated
let clock = 0; // animation time; stands still while paused
let last = performance.now();
let toasts = [];
let toastLeft = 0;
let heart = 0;

function show(next) {
  mode = next;
  shownAt = performance.now();
  document.body.dataset.mode = next;
}

const lockedNow = () => (unlockAll ? new Map() : locks(WORLDS, (id) => store.record(id).passed));
const many = (n, kind) => `${n} ${n === 1 ? KINDS[kind].label : KINDS[kind].plural}`;
const withArticle = (word) => `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;
const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

function scoreText(goal, value) {
  if (goal.type === 'collect') return many(value, goal.kind);
  return goal.type === 'race' ? duration(value, true) : length(value);
}

function make(tag, className, ...children) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

// Text is only touched when it changes.
function write(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text;
}

// The kind that stands for a level: what it is about, or the biggest thing its goal can reach.
function emblem({ goal, roster }) {
  if (goal.apex || goal.kind) return goal.apex ?? goal.kind;
  const most = (goal.top ?? goal.gold ?? goal.r ?? goal.stars[0]) / EAT_RATIO;
  const meals = roster.filter((kind) => KINDS[kind].type !== 'hazard' && KINDS[kind].minR <= most);
  return meals.sort((a, b) => KINDS[a].minR - KINDS[b].minR).at(-1) ?? roster[0];
}

// ---------------------------------------------------------------- contents and field guide

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

function levelRow(entry, locked) {
  const gate = locked.get(entry.id);
  const { stars, best } = store.record(entry.id);
  const text = make(
    'span', 'text',
    make('b', '', entry.name),
    make('small', '', gate ? `Pass ${gate.name} to open` : entry.brief),
  );
  if (!gate) {
    text.append(make('span', 'marks', make('i', 'starline', starText(stars)), best === null ? '' : `best ${scoreText(entry.goal, best)}`));
  }
  const row = make('button', 'level', icon(emblem(entry), 46, { silhouette: Boolean(gate) }), text);
  row.disabled = Boolean(gate);
  row.addEventListener('click', () => guarded(() => open(entry.id)));
  return make('li', '', row);
}

function paintContents() {
  const locked = lockedNow();
  $('worlds').replaceChildren(...WORLDS.map((world, i) => {
    if (!world.levels.length) return make('p', 'unexplored', `${ROMAN[i]} · ${world.name}: unexplored`);
    const plate = make(
      'section', 'world',
      make('h3', '', make('small', '', `Plate ${ROMAN[i]}`), world.name),
      make('ul', '', ...world.levels.map((entry) => levelRow(entry, locked))),
    );
    plate.style.setProperty('--accent', THEMES[world.id].accent ?? '#54702f');
    return plate;
  }));
}

function specimen(kind) {
  const { type, label, minR, maxR } = KINDS[kind];
  const count = store.absorbed(kind);
  const range = count ? `${length(minR)} – ${length(maxR)}` : '';
  const item = make(
    'li', count ? 'specimen' : 'specimen unknown',
    icon(kind, 64, { silhouette: !count }),
    make('b', '', count ? label : '?'),
    make('small', '', range),
    make('small', 'count', count ? `${type === 'hazard' ? 'pricked' : 'absorbed'} × ${count}` : ''),
  );
  if (!count) item.setAttribute('aria-label', 'Not yet found');
  return item;
}

function paintGuide() {
  const groups = WORLDS.filter((world) => Object.keys(world.kinds).length);
  const all = groups.flatMap((world) => Object.keys(world.kinds));
  $('found').textContent = `${all.filter((kind) => store.absorbed(kind)).length} of ${all.length} specimens`;
  $('specimens').replaceChildren(...groups.map((world) => make(
    'section', 'world',
    make('h3', '', world.name),
    make('ul', 'grid', ...Object.keys(world.kinds).sort((a, b) => KINDS[a].minR - KINDS[b].minR).map(specimen)),
  )));
}

function contents() {
  bank();
  paintContents();
  show('contents');
}

function title() {
  const stars = ordered.reduce((sum, entry) => sum + store.record(entry.id).stars, 0);
  $('title-stars').textContent = `★ ${stars} of ${ordered.length * 3}`;
  $('title-best').hidden = !stars;
  $('how').hidden = store.hasPlayed();
  show('title');
}

// ---------------------------------------------------------------- a level

function prepare(id) {
  level = LEVELS[id];
  game = createGame(level, (Math.random() * 2 ** 32) | 0);
  view.reset(game);
  banked = {};
  owed = 0;
  ending = null;
  toasts = [];
  toastLeft = 0;
  pointer = tapped = null;
  held.clear();
  $('toast').classList.remove('on');
}

// The goal in words: one line of what to do, and what each star asks for.
function goalWords({ goal, time }) {
  if (goal.type === 'collect') {
    return [
      `Absorb as many ${KINDS[goal.kind].plural} as you can in ${duration(time)}.`,
      goal.stars.map((n) => many(n, goal.kind)),
    ];
  }
  if (goal.type === 'race') {
    return [
      `Reach ${length(goal.r)} as fast as you can. You have ${duration(time)}.`,
      goal.stars.map((seconds) => `under ${duration(seconds)}`),
    ];
  }
  const top = goal.apex ? `absorb the ${KINDS[goal.apex].label}` : goal.top && length(goal.top);
  return [
    `Grow to ${length(goal.r)} before ${duration(time)} is up.${goal.apex ? ` Absorbing the ${KINDS[goal.apex].label} ends it in triumph.` : ''}`,
    [length(goal.r), length(goal.gold), top].filter(Boolean),
  ];
}

function open(id) {
  prepare(id);
  const [line, stars] = goalWords(level);
  $('intro-world').textContent = worldOf(id).name;
  $('intro-name').textContent = level.name;
  $('intro-brief').textContent = level.brief;
  $('intro-art').replaceChildren(icon(emblem(level), 96));
  $('intro-goal').textContent = line;
  $('intro-stars').replaceChildren(...stars.map((text, i) => make('li', '', make('i', '', starText(i + 1)), text)));
  const banned = game.forbidden;
  $('intro-forbidden').hidden = !banned.length;
  $('intro-forbidden').replaceChildren(
    level.forbiddenText ?? `Do not absorb: ${banned.map((kind) => KINDS[kind].plural).join(', ')}.`,
    ...banned.slice(0, 6).map((kind) => icon(kind)),
  );
  $('intro').querySelector('.card').scrollTop = 0;
  paintHud();
  show('intro');
}

function begin() {
  store.markPlayed();
  show('playing');
}

function restart() {
  bank();
  prepare(level.id);
  begin();
}

function pause() {
  held.clear();
  pointer = tapped = null;
  show('paused');
}

// Adds what has been absorbed since last time to the field guide.
function bank() {
  const fresh = {};
  for (const [kind, count] of Object.entries(game.eaten)) fresh[kind] = count - (banked[kind] ?? 0);
  store.addAbsorbed(fresh);
  banked = { ...game.eaten };
}

// ---------------------------------------------------------------- the HUD

// Where the meter for this level runs from and to, and its marks, as shares of its length.
function meter() {
  const { goal, start } = game;
  if (goal.type === 'collect') {
    const end = goal.stars[2];
    return { at: score(game) / end, marks: [goal.stars[0] / end, goal.stars[1] / end], end: goal.kind };
  }
  const end = goal.type === 'race' ? goal.r : goal.apex ? KINDS[goal.apex].minR * EAT_RATIO : goal.top ?? goal.gold;
  const place = (r) => Math.max(0, Math.log(r / start) / Math.log(end / start));
  const marks = goal.type === 'race' ? [] : [place(goal.r), place(goal.gold)];
  return { at: place(game.player.r), marks, end: goal.apex ?? null };
}

function nextStar() {
  const { goal, player, time } = game;
  if (goal.type === 'collect') {
    const i = goal.stars.findIndex((n) => score(game) < n);
    return i < 0 ? `★★★ ${many(score(game), goal.kind)}` : `${score(game)} / ${goal.stars[i]} for ${'★'.repeat(i + 1)}`;
  }
  if (goal.type === 'race') {
    const i = goal.stars.findLastIndex((seconds) => time <= seconds);
    return i < 0 ? `reach ${length(goal.r)}` : `${'★'.repeat(i + 1)} under ${duration(goal.stars[i])}`;
  }
  if (player.r < goal.r) return `★ at ${length(goal.r)}`;
  if (player.r < goal.gold) return `★★ at ${length(goal.gold)}`;
  if (goal.apex) return `★★★ absorb the ${KINDS[goal.apex].label}`;
  return !goal.top ? '★★' : player.r < goal.top ? `★★★ at ${length(goal.top)}` : '★★★';
}

let endIcon; // the kind drawn at the end of the meter

function paintHud() {
  const { goal, player, time, timeLeft } = game;
  write('size', length(player.r));
  write('time', goal.type === 'race' ? duration(time) : duration(Math.ceil(timeLeft - 1e-6)));
  $('time').classList.toggle('urgent', timeLeft <= URGENT);
  const { at, marks, end } = meter();
  $('fill').style.width = `${Math.min(1, at) * 100}%`;
  for (const [i, id] of ['mark-pass', 'mark-gold'].entries()) {
    $(id).hidden = !(marks[i] < 0.995);
    $(id).style.left = `${marks[i] * 100}%`;
  }
  if (end !== endIcon) {
    endIcon = end;
    $('meter-end').replaceChildren(end ? icon(end, 30) : '★');
  }
  write('next', nextStar());
}

// ---------------------------------------------------------------- the result

function reasonText() {
  const { goal, reason, result, culprit } = game;
  if (reason === 'eaten') return `Eaten by ${withArticle(KINDS[culprit].label)}`;
  if (reason === 'forbidden') return `You absorbed ${withArticle(KINDS[culprit].label)}: that was against the rules`;
  if (reason === 'apex') return `You absorbed the ${KINDS[culprit ?? goal.apex].label}`;
  if (reason === 'goal') return `${length(goal.r)} in ${duration(game.time, true)}`;
  if (result === 'won') return `Time! ${scoreText(goal, score(game))}`;
  if (goal.type === 'collect') return `Out of time: ${score(game)} of ${many(goal.stars[0], goal.kind)}`;
  return `Out of time: ${length(game.player.r)} of ${length(goal.r)}`;
}

const nextLevel = () => {
  const next = ordered[ordered.findIndex((entry) => entry.id === level.id) + 1];
  return next && !lockedNow().has(next.id) ? next : null;
};

function tally() {
  return Object.keys(game.eaten)
    .sort((a, b) => KINDS[a].minR - KINDS[b].minR)
    .map((kind) => make('li', '', icon(kind), many(game.eaten[kind], kind)));
}

function result() {
  ending = null;
  bank();
  const { goal, stars } = game;
  const passed = game.result === 'won';
  const value = passed || goal.type !== 'race' ? score(game) : null; // an unfinished race has no time
  const record = store.recordRun(level.id, { passed, stars, score: value, lowerIsBetter: goal.type === 'race' });
  const best = store.record(level.id).best;

  $('verdict').textContent = passed ? (game.reason === 'apex' ? 'Triumph!' : 'Passed') : 'Not this time';
  $('reason').textContent = reasonText();
  $('earned').replaceChildren(...[0, 1, 2].map((i) => {
    const star = make('i', i < stars ? 'got' : '', i < stars ? '★' : '☆');
    star.style.animationDelay = `${0.25 + i * 0.3}s`;
    return star;
  }));
  $('earned').setAttribute('aria-label', `${stars} of 3 stars`);
  $('record').hidden = !record;
  $('score-name').textContent = goal.type === 'collect' ? 'Caught' : goal.type === 'race' ? 'Time' : 'Size';
  const short = (n) => (n === null ? '–' : goal.type === 'collect' ? String(n) : scoreText(goal, n));
  $('score').textContent = short(value);
  $('best').textContent = short(best);
  $('tally').replaceChildren(...tally());

  const next = nextLevel();
  $('next-level').hidden = !next;
  $('next-level').classList.toggle('primary', Boolean(next) && passed);
  $('again').classList.toggle('primary', !(next && passed));
  $('over').querySelector('.card').scrollTop = 0;
  show('over');
}

// ---------------------------------------------------------------- the loop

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
    case 'hurt':
      audio.play('hurt');
      store.addAbsorbed({ [event.kind]: 1 }); // the field guide's only way to meet a hazard
      break;
    default:
      audio.play(event.type);
  }
}

function tick() {
  step(game, { aim: aim() });
  tapped = null;
  for (const event of game.events) handle(event);
  if (!game.result) return;
  ending = END_HOLD[game.reason];
  toasts = [];
  toastLeft = 0;
  $('toast').classList.remove('on');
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
    if (ending !== null) {
      ending -= dt;
      if (ending <= 0) result();
    } else {
      owed += dt;
      while (owed >= TICK && ending === null) {
        owed -= TICK;
        tick();
      }
      if (ending === null) dread(dt);
      paintHud();
    }
    announce(dt);
  }
  view.draw(game, dt, clock);
}

// ---------------------------------------------------------------- input

// A tap that brought a screen up should not also press a button on it.
function guarded(act) {
  if (performance.now() - shownAt >= TAP_GUARD) act();
}

const button = (id, act) => $(id).addEventListener('click', (event) => {
  // After a mouse or finger, Space should not press the same button again.
  if (event.detail) event.currentTarget.blur();
  guarded(act);
});

button('back', () => (mode === 'contents' ? title() : contents()));
button('pause', pause);
button('to-guide', () => {
  paintGuide();
  $('guide').scrollTop = 0;
  show('guide');
});
button('resume', () => show('playing'));
button('restart', restart);
button('quit', contents);
button('again', () => {
  open(level.id);
  begin();
});
button('next-level', () => open(nextLevel().id));
button('to-contents', contents);
$('mute').addEventListener('click', (event) => {
  store.toggleMuted();
  paintMute();
  if (event.detail) event.currentTarget.blur();
});

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (event.button !== 0) return;
  if (mode === 'intro') return guarded(begin);
  if (mode === 'paused') return guarded(() => show('playing'));
  if (mode !== 'playing') return;
  pointer = tapped = { id: event.pointerId, x: event.clientX, y: event.clientY };
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {}
});
// On release, so that the contents do not appear under a finger still down.
canvas.addEventListener('pointerup', () => {
  if (mode === 'title') contents();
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

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.code === 'Escape') {
    if (mode === 'playing') pause();
    else if (mode === 'paused') show('playing');
    else if (mode === 'contents') title();
    else if (mode !== 'title') contents();
    return;
  }
  const go = event.code === 'Space' || event.code === 'Enter';
  if (!go && !KEYS[event.code]) return;
  // A focused button or link keeps its usual meaning for Space and Enter.
  if (go && event.target.closest?.('button, a')) return;
  if (mode === 'contents' || mode === 'guide') return; // these scroll
  event.preventDefault();
  if (mode === 'playing') {
    if (KEYS[event.code]) held.add(event.code);
  } else if (!event.repeat) {
    guarded(() => {
      if (mode === 'title') contents();
      else if (mode === 'intro') begin();
      else if (mode === 'paused') show('playing');
      else document.querySelector('#over .primary').click();
    });
  }
});
window.addEventListener('keyup', (event) => held.delete(event.code));
window.addEventListener('blur', () => {
  held.clear();
  pointer = null;
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (mode === 'playing' && ending === null) pause();
  bank(); // the tab may never come back
});

function paintMute() {
  const muted = store.isMuted();
  $('mute').textContent = muted ? '🔇' : '🔊';
  $('mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
}

new ResizeObserver(() => view.resize()).observe(canvas);
view.resize();
view.reset(game);
paintMute();
title();
requestAnimationFrame(frame);
