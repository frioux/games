// Input, the frame loop and the screens: title, contents, field guide, mutations, level intro,
// playing, paused and the result.
import {
  biteOf, bossOf, canLunge, canMutate, createGame, heatOf, isDanger, isEdible, isTimed, lowerIsBetter, lungeEvery, rivalsOf, score, squirtsLeft,
  step, KINDS, TICK, EAT_RATIO,
} from './engine.js';
import { createView } from './view.js';
import { createAudio } from './audio.js';
import { SLIMES, drawKind, drawSlime, icon, pose } from './art.js';
import { ALL_MUTATIONS, MUTATIONS, poolFor } from './mutations.js';
import { mutationIcon } from './mutations.art.js';
import { duration, length } from './format.js';
import { locks } from './progress.js';
import { RIVALS } from './kinds.js';
import { TIERS, daily, longOoze } from './runs.js';
import { LEVELS, WORLDS, worldById, worldOf } from './worlds/index.js';
import { THEMES } from './worlds/art.js';
import { CALM, FULL, createPacer } from '../frames.js';
import * as store from './storage.js';

const TAP_GUARD = 350; // milliseconds after a screen appears before its buttons listen
const PICK_GUARD = 450; // and after mutations turn up in the tray, in the middle of steering
const READ_AFTER = 280; // milliseconds held before a mutation in the tray explains itself instead of being taken
const END_HOLD = { eaten: 1.5, forbidden: 1.3, apex: 2.6, goal: 1.8, time: 1, beaten: 1.5, spent: 0.6 }; // seconds to watch
const URGENT = 20; // seconds left when the clock turns
const TOAST_FOR = 1.8;
const TIP_FOR = 3.6;
const LUNGE_FROM = 12; // seconds into somebody's very first run that the lunge is brought up
const CALLOUT_FOR = 1.7;
const DOUBLE_TAP = 300; // milliseconds from one tap to the next that lunges
const DOUBLE_TAP_REACH = 50; // and how far apart, in CSS pixels, they may land
const BEHIND_TITLE = 'garden-cat';
const OPENS_RUNS = 'garden-bed'; // passing this opens the Long Ooze and the daily
const KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};

const roomy = matchMedia('(hover: hover) and (pointer: fine)'); // a mouse, and so a keyboard
const unlockAll = new URLSearchParams(location.search).has('unlock');
const built = WORLDS.filter((world) => world.levels.length);
const ordered = built.flatMap((world) => world.levels);

const $ = (id) => document.getElementById(id);
const canvas = $('world');
const view = createView(canvas);
const audio = createAudio(store.isMuted);

let mode = 'title'; // 'title' | 'contents' | 'guide' | 'mutations' | 'intro' | 'playing' | 'paused' | 'over'
let shownAt = 0;
let level = LEVELS[BEHIND_TITLE];
let run = { type: 'level', id: BEHIND_TITLE }; // or { type: 'long', tier } or { type: 'daily', date }
let game = createGame(level, 7); // the world behind the screens
let pointer = null; // { id, x, y } while a finger or button is down
let lunging = null; // what to tell the next tick about lunging: true, or a way to go
let picking = null; // which of the mutations on offer the next tick is to take
let tapped = null; // a press too short to have been seen by a tick
let lastTap = null; // { at, x, y } of a press that the next may double
const held = new Set();
let ending = null; // seconds still to watch before the result
let banked = {}; // what of this run's meals the field guide already has
let owed = 0; // seconds not yet simulated
let clock = 0; // animation time; stands still while paused
let last = performance.now();
let toasts = []; // { text, about, long }
let toastLeft = 0;
let heart = 0;
let calloutLeft = 0;
let slow = 0; // seconds of slow motion left
let still = 0; // seconds of standing still, for a big bite
let ease = 1; // the pace of the world, creeping back to 1 after a pause
let wasReady = true;
let beginner = false; // whether this is the very first run
let sure = false; // whether throwing away a Long Ooze has been asked about
let poolBefore = []; // what could be offered when the run began

function show(next) {
  mode = next;
  shownAt = performance.now();
  document.body.dataset.mode = next;
  measureTray(); // it only shows in play
}

const lockedNow = () => (unlockAll ? new Map() : locks(WORLDS, (id) => store.record(id).passed));
const runsOpen = () => unlockAll || store.record(OPENS_RUNS).passed;
const totalStars = () => ordered.reduce((sum, entry) => sum + store.record(entry.id).stars, 0);
const poolNow = () => (unlockAll ? ALL_MUTATIONS : poolFor(totalStars()));
const many = (n, kind) => `${n} ${n === 1 ? KINDS[kind].label : KINDS[kind].plural}`;
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const withArticle = (word) => `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;
const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const number = (n) => Math.round(n).toLocaleString('en');

function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

function scoreText(goal, value) {
  switch (goal.type) {
    case 'collect': return many(value, goal.kind);
    case 'frenzy': return value === 1 ? '1 frenzy' : `${value} frenzies`;
    case 'thrift': return count(value, 'squirt');
    case 'points': case 'long': return `${number(value)} points`;
    case 'size': return length(value);
    default: return duration(value, true);
  }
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

const rivalKind = (temper) => `rival${temper[0].toUpperCase()}${temper.slice(1)}`;

// The kind that stands for a level: what it is about, or the biggest thing its goal can reach.
function emblem({ goal, roster, start, boss, rivals }) {
  if (goal.apex || goal.kind) return goal.apex ?? goal.kind;
  if (boss) return boss.kind;
  if (rivals) return rivalKind(rivals[0].temper);
  if (goal.type === 'thrift') return 'glob';
  if (goal.type === 'tidy') return Object.keys(goal.set).at(-1);
  const most = (goal.top ?? goal.gold ?? goal.r ?? start * 3) / EAT_RATIO;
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

// One of the two big buttons at the top of the contents.
function runButton(className, picture, name, about, note, act) {
  const text = make('span', 'text', make('b', '', name), make('small', '', about), note ? make('i', '', note) : '');
  const button = make('button', `run ${className}`, picture, text);
  button.disabled = !act;
  if (act) button.addEventListener('click', () => guarded(act));
  return button;
}

function paintRuns() {
  const open = runsOpen();
  const opener = `Pass ${LEVELS[OPENS_RUNS].name} to open`;
  const kept = store.keptRun();
  const date = today();
  const done = store.dailyResult(date);
  const streak = store.dailyStreak(date);
  const best = Math.max(...TIERS.map((_, tier) => store.longRecord(tier).points));
  const finished = TIERS.findLastIndex((_, tier) => store.longRecord(tier).time !== null);
  $('runs').replaceChildren(
    runButton(
      '', icon('skyMoon', 64, { silhouette: !open }), 'The Long Ooze', 'From a speck to the Moon in one go.',
      !open ? opener
      : kept ? `Carry on: ${length(kept.state.player.r)}, ${worldById(kept.state.world).name}`
      : best ? `best ${number(best)} points${finished >= 0 ? `, Moon absorbed (${TIERS[finished].name})` : ''}` : 'New',
      open && openLong,
    ),
    runButton(
      'daily', icon(emblem(daily(date).level), 64, { silhouette: !open }), 'Today’s ooze',
      open ? `${daily(date).level.name}. ${worldById(daily(date).level.world).name}` : 'The same for everyone, once a day.',
      !open ? opener
      : done ? `${starText(done.stars)} ${number(done.points)} points${streak > 1 ? `, ${streak} days running` : ''}`
      : streak ? `${count(streak, 'day')} running. Keep it up` : 'Not played yet',
      open && openDaily,
    ),
  );
}

function paintMutations() {
  const stars = totalStars();
  const pool = poolNow();
  $('mutation-count').textContent = `★ ${stars}, ${pool.length} of ${ALL_MUTATIONS.length} open`;
  $('mutation-list').replaceChildren(...ALL_MUTATIONS.map((id) => {
    const { name, ranks, stars: needs } = MUTATIONS[id];
    const open = pool.includes(id);
    const taken = store.tookMutation(id);
    return make(
      'li', open ? 'mutation' : 'mutation locked',
      mutationIcon(id, 60),
      make(
        'div', '',
        make('em', '', open ? (taken ? `taken × ${taken}` : '') : `★ ${needs}`),
        make('b', '', name),
        make('p', '', ranks[0]),
        ranks[1] ? make('p', '', `Again: ${ranks[1]}`) : '',
      ),
    );
  }));
}

function paintContents() {
  const locked = lockedNow();
  paintRuns();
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
  const range = !count ? '' : type === 'rival' ? 'any size' : `${length(minR)} – ${length(maxR)}`;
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
  const all = [...groups.flatMap((world) => Object.keys(world.kinds)), ...Object.keys(RIVALS)];
  $('found').textContent = `${all.filter((kind) => store.absorbed(kind)).length} of ${all.length} specimens`;
  $('specimens').replaceChildren(...groups.map((world) => make(
    'section', 'world',
    make('h3', '', world.name),
    make('ul', 'grid', ...Object.keys(world.kinds).sort((a, b) => KINDS[a].minR - KINDS[b].minR).map(specimen)),
  )), make(
    'section', 'world',
    make('h3', '', 'Your own kind'),
    make('ul', 'grid', ...Object.keys(RIVALS).map(specimen)),
  ));
}

function contents() {
  bank();
  paintContents();
  show('contents');
}

function title() {
  const stars = totalStars();
  $('title-stars').textContent = `★ ${stars} of ${ordered.length * 3}`;
  $('title-best').hidden = !stars;
  $('how').hidden = store.hasPlayed();
  show('title');
}

// ---------------------------------------------------------------- a level

// Sets up what `run` says, or takes up `kept`, a state put away earlier.
function prepare(kept = null) {
  let seed = (Math.random() * 2 ** 32) | 0;
  let pool = poolNow();
  if (run.type === 'long') level = longOoze(run.tier);
  else if (run.type === 'daily') {
    ({ level, seed } = daily(run.date));
    pool = ALL_MUTATIONS;
  } else level = LEVELS[run.id];
  game = kept ?? createGame(level, seed, { pool });
  poolBefore = poolNow();
  view.reset(game);
  banked = { ...game.eaten };
  beginner = !store.hasPlayed();
  owed = slow = still = calloutLeft = 0;
  ease = 1;
  ending = null;
  toasts = [];
  toastLeft = 0;
  pointer = tapped = lastTap = lunging = picking = trayed = null;
  held.clear();
  wasReady = true;
  $('toast').classList.remove('on');
  $('callout').classList.remove('on');
}

// The goal in words: one line of what to do, and what each star asks for.
function goalWords({ goal, time, rivals, boss }) {
  const under = () => goal.stars.map((seconds) => `under ${duration(seconds)}`);
  switch (goal.type) {
    case 'collect':
      return [`Absorb as many ${KINDS[goal.kind].plural} as you can in ${duration(time)}.`, goal.stars.map((n) => many(n, goal.kind))];
    case 'race':
      return [
        rivals ? `Be the first to reach ${length(goal.r)}. You have ${duration(time)}.` : `Reach ${length(goal.r)} as fast as you can. You have ${duration(time)}.`,
        under(),
      ];
    case 'boss':
      return [`${withArticle(KINDS[boss.kind].label).replace(/^a/, 'A')} is after you and will not give up. Outgrow it, then absorb it, within ${duration(time)}. You can grow back once.`, under()];
    case 'rivals':
      return [
        rivals.length === 1 ? `Absorb ${rivals[0].name} within ${duration(time)}. He would do the same to you.`
        : `Be the last ooze standing. You have ${duration(time)}.`,
        under(),
      ];
    case 'tidy':
      return [`Absorb ${Object.entries(goal.set).map(([kind, n]) => many(n, kind)).join(', ').replace(/, ([^,]*)$/, ' and $1')}, within ${duration(time)}.`, under()];
    case 'frenzy':
      return [`Eat without a pause to fill the ring and start a frenzy. Have as many as you can in ${duration(time)}.`, goal.stars.map((n) => scoreText(goal, n))];
    case 'thrift':
      return [`Reach ${length(goal.r)} with no more than ${goal.stars[0]} squirts. Drifting is free; there is no lunging.`, goal.stars.map((n) => `${n} squirts or fewer`)];
    case 'points':
      return [`Score as much as you can in ${duration(time)}. Big mouthfuls, long streaks and frenzies pay best.`, goal.stars.map((n) => scoreText(goal, n))];
    case 'long':
      return ['Grow through all eight worlds and absorb the Moon. Each world has something big that will come after you: absorb it and you change again.', []];
    default: {
      const top = goal.apex ? `absorb the ${KINDS[goal.apex].label}` : goal.top && length(goal.top);
      return [
        `Grow to ${length(goal.r)} before ${duration(time)} is up.${goal.apex ? ` Absorbing the ${KINDS[goal.apex].label} ends it in triumph.` : ''}`,
        [length(goal.r), length(goal.gold), top].filter(Boolean),
      ];
    }
  }
}

function intro(kicker) {
  const [line, stars] = goalWords(level);
  $('intro-world').textContent = kicker;
  $('intro-name').textContent = level.name;
  $('intro-brief').textContent = level.brief;
  $('intro-art').replaceChildren(icon(emblem(level), 96));
  $('intro-goal').textContent = line;
  $('intro-stars').replaceChildren(...stars.map((text, i) => make('li', '', make('i', '', starText(i + 1)), text)));
  const banned = game.forbidden;
  $('intro-forbidden').hidden = !banned.length;
  $('intro-forbidden').replaceChildren(
    `${level.forbiddenText ?? `Do not absorb: ${banned.map((kind) => KINDS[kind].plural).join(', ')}.`} Three slips are forgiven.`,
    make('div', '', ...banned.slice(0, 6).map((kind) => icon(kind))),
  );
  $('intro-tiers').hidden = run.type !== 'long';
  $('intro').querySelector('.card').scrollTop = 0;
  paintHud();
  show('intro');
}

function open(id) {
  run = { type: 'level', id };
  prepare();
  intro(worldOf(id).name);
}

function openDaily() {
  run = { type: 'daily', date: today() };
  prepare();
  intro(store.dailyResult(run.date) ? 'Today’s ooze, for practice' : `Today’s ooze: ${worldById(level.world).name}`);
}

// The Long Ooze carries on from where it was put away, or starts with a choice of tier.
function openLong() {
  const kept = store.keptRun();
  if (kept) {
    run = { type: 'long', tier: kept.tier };
    prepare(kept.state);
    paintHud();
    return pause();
  }
  chooseTier(TIERS.findLastIndex((_, tier) => store.longOpen(tier) || unlockAll));
}

function chooseTier(tier) {
  run = { type: 'long', tier };
  prepare();
  $('intro-tiers').replaceChildren(
    ...TIERS.map(({ name }, i) => {
      const button = make('button', 'pill', name);
      button.setAttribute('aria-pressed', String(i === tier));
      button.disabled = !(store.longOpen(i) || unlockAll);
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        chooseTier(i);
      });
      return button;
    }),
    make('p', '', TIERS[tier].about),
  );
  const { points, r, time } = store.longRecord(tier);
  intro(time !== null ? `Moon absorbed in ${duration(time)}` : points ? `best ${number(points)} points, ${length(r)}` : 'All eight worlds');
}

function begin() {
  store.markPlayed();
  show('playing');
  if (run.type === 'long') callout(worldById(game.world).name, 'Eat your way up.');
}

// Walking out on the day's one attempt counts as having had it.
function forfeit() {
  if (run.type === 'daily' && !game.result && game.time > 5) store.recordDaily(run.date, { points: game.points, stars: 0 });
}

// A Long Ooze is too long to lose to a slip of the thumb, so that asks first, and counts for the record.
function restart() {
  if (run.type === 'long') {
    if (!sure) {
      sure = true;
      $('restart').textContent = 'Really give up this run?';
      return;
    }
    bank();
    file(false);
    return chooseTier(run.tier);
  }
  bank();
  forfeit();
  prepare();
  begin();
}

function pause() {
  held.clear();
  pointer = tapped = lastTap = lunging = null;
  putAway();
  paintPaused();
  sure = false;
  $('restart').textContent = run.type === 'long' ? 'Give up this run' : 'Restart';
  paintSide();
  $('paused').querySelector('.card').scrollTop = 0;
  show('paused');
}

function paintPaused() {
  const { points, spares, mutations } = game;
  $('paused-about').textContent = [`${number(points)} points`, run.type === 'long' || level.spares ? spareText(spares) : ''].filter(Boolean).join(', ');
  $('paused-mutations').replaceChildren(...Object.entries(mutations).map(([id, rank]) =>
    make('li', '', mutationIcon(id, 34), make('span', '', make('b', '', `${MUTATIONS[id].name}${rank > 1 ? ' II' : ''}. `), MUTATIONS[id].ranks[rank - 1]))));
  $('paused-offer').hidden = !game.offer;
  $('paused-choices').replaceChildren(...(game.offer ?? []).map((id, i) => {
    const { name, about, note } = describe(id);
    const button = make('button', 'choice', mutationIcon(id, 48), make('span', '', note ? make('small', '', note) : '', make('b', '', name), make('span', '', about)));
    button.addEventListener('click', () => guarded(() => take(i)));
    return button;
  }));
}

const spareText = (n) => (n ? count(n, 'spare') : 'no spares');

// Saves the Long Ooze as it stands, and what the day's attempt has come to in case it goes no further.
function putAway() {
  bank();
  if (run.type === 'daily' && !game.result && game.time > 5) store.recordDaily(run.date, { points: game.points, stars: 0 }, true);
  if (run.type === 'long' && !game.result && game.time > 0) store.keepRun(run.tier, game);
}

function quit() {
  putAway();
  forfeit();
  contents();
}

function paintSide() {
  document.body.classList.toggle('lefty', store.isLefty());
  $('side').textContent = `Lunge button: ${store.isLefty() ? 'left' : 'right'}`;
}

// ---------------------------------------------------------------- mutations

// What taking a mutation now would mean.
function describe(id) {
  const { name, ranks, stars } = MUTATIONS[id];
  const had = game.mutations[id] ?? 0;
  const taste = !had && run.type !== 'daily' && !poolBefore.includes(id);
  return { name: name + (had ? ' II' : ''), about: ranks[had], stronger: had > 0, note: had ? 'Stronger' : taste ? `A taste of ★ ${stars}` : '' };
}

let trayed = 0; // the number of the offer in the tray, 0 for none, or null when another game has begun
let trayAt = 0;

// The mutations on offer, in the corner, there until one is taken.
function paintTray() {
  const tray = $('tray');
  const now = game.offer && !game.result ? game.offers : 0;
  if (now !== trayed) {
    trayed = now;
    trayAt = performance.now();
    tray.hidden = !now;
    tray.replaceChildren(make('i', ''), ...(now ? game.offer.map(trayChoice) : []));
    measureTray();
  }
  if (!now) return;
  const badge = tray.firstChild;
  const text = game.owed ? `+${game.owed}` : '';
  if (badge.textContent === text) return;
  if (game.owed > Number(badge.textContent)) audio.play('offer');
  badge.textContent = text;
  badge.setAttribute('aria-label', text && `${game.owed} more to come`);
}

function measureTray() {
  const { left, top, bottom, width } = $('tray').getBoundingClientRect();
  view.cover(width ? { left, top, bottom } : null);
}

// A tap takes it. Holding it shows what it does, and letting go then takes nothing: so does pressing
// here by mistake while meaning to steer.
function trayChoice(id, i) {
  const { name, about, stronger } = describe(id);
  const button = make('button', stronger ? 'stronger' : '', mutationIcon(id, 34), make('b', '', name), make('kbd', '', String(i + 1)), make('span', '', about));
  button.setAttribute('aria-label', `${name}. ${about}`);
  let press = null; // { id, at, timer }
  const letGo = () => {
    clearTimeout(press?.timer);
    press = null;
    button.classList.remove('held', 'reading');
  };
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (event.button !== 0 || press) return;
    // On its way down before the tray was there: meant for steering, unless a finger is doing that.
    if (!trayListens()) return pointer ? undefined : steer(event);
    press = { id: event.pointerId, at: performance.now(), timer: setTimeout(() => button.classList.add('reading'), READ_AFTER) };
    button.classList.add('held');
    try {
      button.setPointerCapture(event.pointerId);
    } catch {}
  });
  button.addEventListener('pointerup', (event) => {
    if (event.pointerId !== press?.id) return;
    const box = button.getBoundingClientRect();
    const inside = event.clientX > box.left - 8 && event.clientX < box.right + 8 && event.clientY > box.top - 8 && event.clientY < box.bottom + 8;
    const quick = performance.now() - press.at < READ_AFTER;
    letGo();
    if (inside && quick) take(i);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) button.addEventListener(type, (event) => event.pointerId === press?.id && letGo());
  // From the keyboard or a screen reader; a finger or mouse has been dealt with.
  button.addEventListener('click', (event) => (event.detail ? button.blur() : take(i)));
  return button;
}

const trayListens = () => performance.now() - Math.max(trayAt, shownAt) >= PICK_GUARD;

function take(i) {
  if (!game.offer?.[i] || ending !== null) return;
  if (mode === 'playing') {
    if (trayListens()) picking = i;
  } else if (mode === 'paused') {
    // One tick, for the engine to take it in.
    picking = i;
    tick();
    if (game.result) return show('playing');
    putAway();
    paintPaused();
    paintHud();
  }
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
  const place = (r, end) => Math.max(0, Math.log(r / start) / Math.log(end / start));
  const counted = (value) => ({ at: value / goal.stars[2], marks: [goal.stars[0] / goal.stars[2], goal.stars[1] / goal.stars[2]], end: goal.kind ?? null });
  switch (goal.type) {
    case 'collect': case 'points': return counted(score(game));
    case 'frenzy': return counted(score(game) + (game.frenzy > 0 ? 0 : heatOf(game)));
    case 'race': case 'thrift':
      return {
        at: place(game.player.r, goal.r), marks: [], end: null,
        dots: rivalsOf(game).map((t) => ({ at: place(t.r, goal.r), kind: t.kind })),
      };
    case 'boss': {
      const boss = bossOf(game);
      return { at: game.bossDown ? 1 : place(game.player.r, (boss ?? level.boss).r * EAT_RATIO), marks: [], end: level.boss.kind };
    }
    case 'rivals': return { at: 1 - rivalsOf(game).length / level.rivals.length, marks: [], end: null };
    case 'tidy': {
      const set = Object.entries(goal.set);
      const total = set.reduce((sum, [, n]) => sum + n, 0);
      return { at: set.reduce((sum, [kind, n]) => sum + Math.min(n, game.eaten[kind] ?? 0), 0) / total, marks: [], end: null };
    }
    default: {
      const end = goal.apex ? KINDS[goal.apex].minR * EAT_RATIO : goal.top ?? goal.gold;
      const marks = goal.type === 'long' ? [] : [place(goal.r, end), place(goal.gold, end)];
      return { at: place(game.player.r, end), marks, end: goal.apex ?? null };
    }
  }
}

function nextStar() {
  const { goal, player, time } = game;
  const timed = (what) => {
    const i = goal.stars.findLastIndex((seconds) => time <= seconds);
    return i < 0 ? what : `${'★'.repeat(i + 1)} under ${duration(goal.stars[i])}`;
  };
  switch (goal.type) {
    case 'collect': case 'frenzy': case 'points': {
      const i = goal.stars.findIndex((n) => score(game) < n);
      return i < 0 ? `★★★ ${scoreText(goal, score(game))}` : `${number(score(game))} / ${number(goal.stars[i])} for ${'★'.repeat(i + 1)}`;
    }
    case 'race': return timed(`reach ${length(goal.r)}`);
    case 'boss': return timed(`absorb the ${KINDS[level.boss.kind].label}`);
    case 'rivals': return timed(level.rivals.length > 1 ? 'be the last' : `absorb ${level.rivals[0].name}`);
    case 'tidy': return timed('clear the list');
    case 'thrift': {
      const i = goal.stars.findLastIndex((n) => game.squirts <= n);
      return i < 0 ? 'drift' : `${count(squirtsLeft(game), 'squirt')} left, ${'★'.repeat(i + 1)}`;
    }
    case 'long': return `${worldById(game.world).name}, ${spareText(game.spares)}`;
    default:
  }
  if (player.r < goal.r) return `★ at ${length(goal.r)}`;
  if (player.r < goal.gold) return `★★ at ${length(goal.gold)}`;
  if (goal.apex) return `★★★ absorb the ${KINDS[goal.apex].label}`;
  return !goal.top ? '★★' : player.r < goal.top ? `★★★ at ${length(goal.top)}` : '★★★';
}

let sideInfo = '';

// The shopping list, or how the rivals are doing, under the HUD.
function paintSideInfo() {
  const { goal } = game;
  let chips = [];
  if (goal.type === 'tidy') {
    chips = Object.entries(goal.set).map(([kind, n]) => ({ kind, text: String(Math.max(0, n - (game.eaten[kind] ?? 0))), gone: (game.eaten[kind] ?? 0) >= n }));
  } else if (goal.type === 'rivals' || goal.type === 'race') {
    chips = rivalsOf(game).map((t) => ({ colour: SLIMES[t.kind].body, text: `${t.name} ${length(t.r)}`, danger: isDanger(game, t), prey: isEdible(game, t) }));
  }
  const key = JSON.stringify(chips);
  if (key === sideInfo) return;
  sideInfo = key;
  $('side-info').replaceChildren(...chips.map(({ kind, colour, text, gone, danger, prey }) => {
    const dot = kind ? icon(kind, 24) : make('i', '');
    if (colour) dot.style.background = colour;
    return make('span', `chip${gone ? ' gone' : ''}${danger ? ' danger' : ''}${prey ? ' prey' : ''}`, dot, text);
  }));
}

function paintLunge() {
  const ready = canLunge(game);
  const button = $('lunge');
  document.body.classList.toggle('drifting', game.goal.type === 'thrift');
  button.hidden = game.goal.type === 'thrift' || (beginner && game.time < LUNGE_FROM);
  button.classList.toggle('wait', !ready);
  button.classList.toggle('nudge', ready && !store.hasLunged() && game.time > LUNGE_FROM);
  button.style.setProperty('--ready', (1 - game.lungeWait / lungeEvery(game)).toFixed(2));
  if (ready && !wasReady) audio.play('ready');
  wasReady = ready;
}

let endIcon; // the kind drawn at the end of the meter

function paintDots(dots) {
  const track = document.querySelector('.track');
  const old = track.querySelectorAll('b');
  if (old.length !== dots.length) {
    for (const dot of old) dot.remove();
    for (const { kind } of dots) {
      const dot = make('b', '');
      dot.style.background = SLIMES[kind].body;
      track.append(dot);
    }
  }
  track.querySelectorAll('b').forEach((dot, i) => {
    dot.style.left = `${Math.min(1, dots[i].at) * 100}%`;
  });
}

function paintHud() {
  const { goal, player, time, timeLeft } = game;
  write('size', length(player.r));
  write('time', timeLeft === null || isTimed(goal) ? duration(time) : duration(Math.ceil(timeLeft - 1e-6)));
  $('time').classList.toggle('urgent', timeLeft !== null && timeLeft <= URGENT);
  const { at, marks, end, dots = [] } = meter();
  paintDots(dots);
  const { nextPick, lastPick, start } = game;
  $('growth').hidden = !nextPick || !canMutate(game);
  if (nextPick) {
    const from = lastPick === nextPick ? start : lastPick;
    const grown = Math.max(0, Math.min(1, Math.log(player.r / from) / Math.log(nextPick / from)));
    $('growth-fill').style.width = `${grown * 100}%`;
    $('growth').classList.toggle('soon', grown > 0.85);
  }
  paintSideInfo();
  paintLunge();
  paintTray();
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

const culprit = () => game.culpritName ?? (game.culprit && KINDS[game.culprit].label);

function reasonText() {
  const { goal, reason, result, culpritName } = game;
  switch (reason) {
    case 'eaten': return `Absorbed by ${culpritName ?? withArticle(culprit())}`;
    case 'forbidden': return `You absorbed ${withArticle(culprit())}: that was against the rules`;
    case 'beaten': return `${culpritName} reached ${length(goal.r)} first`;
    case 'spent': return `Out of squirts: ${length(game.player.r)} of ${length(goal.r)}`;
    case 'apex': return `You absorbed the ${KINDS[goal.apex].label}`;
    case 'goal':
      if (goal.type === 'race') return `${length(goal.r)} in ${duration(game.time, true)}`;
      if (goal.type === 'thrift') return `${length(goal.r)} with ${count(game.squirts, 'squirt')}`;
      if (goal.type === 'boss') return `You absorbed the ${KINDS[level.boss.kind].label} that hunted you`;
      if (goal.type === 'tidy') return `All clear in ${duration(game.time, true)}`;
      if (level.rivals.length > 1) return 'You are the last ooze standing';
      return game.absorbedRivals ? `${level.rivals[0].name} is part of you now` : `Something else absorbed ${level.rivals[0].name}. It still counts`;
    default:
  }
  if (result === 'won') return goal.type === 'size' ? 'You grew all you could in the time' : `Time! ${scoreText(goal, score(game))}`;
  switch (goal.type) {
    case 'collect': return `Out of time: ${score(game)} of ${many(goal.stars[0], goal.kind)}`;
    case 'frenzy': case 'points': return `Out of time: ${scoreText(goal, score(game))}`;
    case 'boss': return `Out of time: the ${KINDS[level.boss.kind].label} is still out there`;
    case 'rivals': return `Out of time, with ${rivalsOf(game).map((t) => t.name).join(' and ')} still about`;
    case 'tidy': return 'Out of time, with things still on the list';
    default: return `Out of time: ${length(game.player.r)} of ${length(goal.r)}`;
  }
}

// The two of you side by side, to scale.
function recap() {
  const times = game.culpritTimes;
  $('recap').hidden = game.reason !== 'eaten';
  if (game.reason !== 'eaten') return;
  const width = 220;
  const height = 104;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const canvas = make('canvas', '');
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  canvas.style.width = `${width}px`;
  const c = canvas.getContext('2d');
  c.scale(ratio, ratio);
  const big = 38;
  const small = big / times;
  c.save();
  c.translate(width / 2 - big, height / 2);
  c.scale(big, big);
  drawKind(c, game.culprit, pose({}, { seed: 3, px: big, mood: 'hunt' }));
  c.restore();
  c.translate(width / 2 + big * 0.55 + small, height / 2);
  drawSlime(c, { r: small, t: 1, px: small, aimX: -1, aimY: 0, big: true });
  $('recap').replaceChildren(canvas, `It was ${times.toFixed(1)} times your size. You needed to be ${length(times * game.player.r * biteOf(game))}.`);
}

const nextLevel = () => {
  if (run.type !== 'level') return null;
  const next = ordered[ordered.findIndex((entry) => entry.id === level.id) + 1];
  return next && !lockedNow().has(next.id) ? next : null;
};

function tally() {
  return Object.keys(game.eaten)
    .sort((a, b) => KINDS[a].minR - KINDS[b].minR)
    .map((kind) => make('li', '', icon(kind), many(game.eaten[kind], kind)));
}

// Files the run under its kind, and says what there is to say about the best so far.
function file(passed, value = null) {
  const { goal, stars, points, biggest, time } = game;
  if (run.type === 'long') {
    store.keepRun(run.tier, null);
    const better = store.recordLong(run.tier, { points, r: biggest, time: passed ? time : null });
    return { better, best: store.longRecord(run.tier).points };
  }
  if (run.type === 'daily') {
    const better = store.recordDaily(run.date, { points, stars });
    return { better, best: store.dailyBest() };
  }
  const better = store.recordRun(run.id, { passed, stars, score: value, lowerIsBetter: lowerIsBetter(goal) });
  return { better, best: store.record(run.id).best };
}

function verdict(passed) {
  if (run.type === 'long') return passed ? 'The Moon!' : 'So far, so big';
  if (run.type === 'daily' && game.reason === 'time') return 'That’s time';
  return passed ? (game.reason === 'apex' ? 'Triumph!' : 'Passed') : 'Not this time';
}

function facts() {
  const { biggest, longest, frenzies, points, time } = game;
  const list = [...(game.goal.type === 'size' ? [] : [['Grew to', length(biggest)]]), ['Best streak', String(longest)], ['Frenzies', String(frenzies)]];
  if (game.catch) list.push(['Biggest catch', KINDS[game.catch.kind].label]);
  if (game.goal.type !== 'points' && run.type !== 'long') list.push(['Points', number(points)]);
  if (run.type === 'long') list.push(['Time', duration(time)], ['Got to', worldById(game.world).name]);
  $('facts').replaceChildren(...list.map(([name, value]) => make('div', '', make('dt', '', name), make('dd', '', value))));
  $('taken').replaceChildren(...Object.keys(game.mutations).map((id) => {
    const picture = mutationIcon(id, 38);
    picture.setAttribute('role', 'img');
    picture.setAttribute('aria-label', MUTATIONS[id].name);
    return picture;
  }));
}

// Mutations that this run's stars have opened, and a tier of the Long Ooze.
function opened(tierWas) {
  const fresh = poolNow().filter((id) => !poolBefore.includes(id));
  const lines = fresh.map((id) => make('p', '', mutationIcon(id, 40), `New mutation: ${MUTATIONS[id].name}`));
  if (run.type === 'long' && run.tier < 2 && !tierWas && store.longOpen(run.tier + 1)) lines.push(make('p', '', `New tier: ${TIERS[run.tier + 1].name}. ${TIERS[run.tier + 1].about}`));
  $('unlocked').hidden = !lines.length;
  $('unlocked').replaceChildren(...lines);
}

function result() {
  ending = null;
  bank();
  const { goal, stars } = game;
  const passed = game.result === 'won';
  const value = passed || !lowerIsBetter(goal) ? score(game) : null; // an unfinished race has no time
  const runsWereOpen = runsOpen();
  const tierWas = run.type === 'long' && store.longOpen(run.tier + 1);
  const { better, best } = file(passed, value);

  $('verdict').textContent = verdict(passed);
  $('reason').textContent = reasonText();
  recap();
  $('earned').hidden = goal.type === 'long';
  $('earned').replaceChildren(...[0, 1, 2].map((i) => {
    const star = make('i', i < stars ? 'got' : '', i < stars ? '★' : '☆');
    star.style.animationDelay = `${0.25 + i * 0.3}s`;
    if (i < stars) setTimeout(() => mode === 'over' && audio.play('star', i), 300 + i * 300);
    return star;
  }));
  $('earned').setAttribute('aria-label', `${stars} of 3 stars`);
  $('record').hidden = !better;
  $('score-name').textContent =
    goal.type === 'collect' ? 'Caught' : goal.type === 'frenzy' ? 'Frenzies' : goal.type === 'thrift' ? 'Squirts'
    : goal.type === 'size' ? 'Size' : isTimed(goal) ? 'Time' : 'Points';
  const short = (n) => (n === null ? '–' : ['size', 'race', 'boss', 'rivals', 'tidy'].includes(goal.type) ? scoreText(goal, n) : number(n));
  $('score').textContent = short(value);
  $('best').textContent = short(best || null);
  facts();
  opened(tierWas);
  if (!runsWereOpen && runsOpen()) {
    $('unlocked').hidden = false;
    $('unlocked').append(make('p', '', 'Now open: the Long Ooze and today’s ooze'));
  }
  $('tally').replaceChildren(...tally());

  const next = nextLevel();
  $('next-level').hidden = !next;
  $('next-level').classList.toggle('primary', Boolean(next) && passed);
  $('again').classList.toggle('primary', !(next && passed));
  $('share').hidden = run.type !== 'daily';
  $('share').textContent = 'Copy result';
  $('over').querySelector('.card').scrollTop = 0;
  show('over');
}

async function share() {
  const { stars, points } = game;
  const text = `Ooze ${run.date}, ${level.name}: ${starText(stars)} ${number(points)} points, ${scoreText({ type: 'frenzy' }, game.frenzies)}, streak of ${game.longest}`;
  try {
    await navigator.clipboard.writeText(text);
    $('share').textContent = 'Copied';
  } catch {
    $('share').textContent = 'Could not copy';
  }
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
  return wayTo(at.x, at.y);
}

function wayTo(clientX, clientY) {
  const to = view.toWorld(clientX, clientY);
  return { x: to.x - game.player.x, y: to.y - game.player.y };
}

// `way` is true for wherever the slime is aiming.
function lunge(way) {
  if (mode !== 'playing' || ending !== null) return;
  if (canLunge(game)) lunging = way;
  else audio.play('dud');
}

// Big words in the middle of the screen. `mood` is '', 'dire' or 'hot'.
function callout(title, detail = '', mood = '') {
  const box = $('callout');
  box.className = mood;
  box.children[0].textContent = title;
  box.children[1].textContent = detail;
  void box.offsetWidth; // starts the entrance again
  box.classList.add('on');
  calloutLeft = CALLOUT_FOR + detail.length * 0.012;
}

// `about` marks news that only the latest of is worth hearing.
function toast(text, about = null) {
  if (about) toasts = toasts.filter((each) => each.about !== about);
  toasts.push({ text, about });
}

// Something worth explaining, the first time it comes up.
function tip(id, text) {
  if (store.wasTold(id)) return;
  store.tell(id);
  toasts.unshift({ text, long: true });
}

// One thing at a time, and only once it has come up.
function teach() {
  if (toastLeft > 0 || toasts.length || calloutLeft > 0) return;
  if (game.offer) return tip('tray', roomy.matches ? 'Mutations: press 1, 2 or 3 to take one' : 'Mutations: tap to take, hold to read');
  if (game.goal.type !== 'thrift' && game.time > LUNGE_FROM && !store.hasLunged()) return tip('lunge', 'Double tap to lunge: fast, but it costs you');
  if (game.streak === 3 && !game.frenzy) return tip('streak', 'Keep eating: a full ring starts a frenzy');
  if (game.nextPick && canMutate(game) && game.player.r > game.lastPick * 1.08 && game.time > 4) return tip('change', 'Fill the green bar to earn a mutation');
  if (game.things.some((t) => t.gold && !view.onScreen(t.x, t.y))) tip('gold', 'The yellow arrow points to a golden treat');
}

// Bad news is on show, and is not to be talked over.
const warned = () => calloutLeft > 0 && $('callout').classList.contains('dire');

const TREATS = {
  spurt: 'a growth spurt',
  frenzy: 'instant frenzy',
  hush: 'every hunter near you falls asleep',
  clock: '12 more seconds',
  mutation: 'an extra mutation',
};

const sentence = (text) => text[0].toUpperCase() + text.slice(1);

function handle(event) {
  view.event(event, game);
  switch (event.type) {
    case 'eat': {
      const share = event.r / game.player.r;
      audio.play('eat', Math.min(1, share), event.streak);
      if (share > 0.55) still = Math.max(still, 0.05);
      break;
    }
    case 'gulp':
      if (view.onScreen(event.x, event.y)) audio.play('gulp');
      break;
    case 'unlock':
      if (event.hunter) {
        audio.play('turn');
        slow = 0.5;
        if (warned()) toast(`You can absorb ${KINDS[event.kind].plural} now`, 'unlock');
        else callout('The tables turn', `You can absorb ${KINDS[event.kind].plural} now`);
      } else if (event.kind === game.goal.apex) {
        audio.play('turn');
        slow = 0.5;
        callout(`Now for the ${KINDS[event.kind].label}`, 'You are big enough. Follow the arrow', 'hot');
      } else {
        audio.play('unlock');
        toast(`You can absorb ${KINDS[event.kind].plural} now`, 'unlock');
      }
      break;
    case 'hurt':
      audio.play('hurt');
      store.addAbsorbed({ [event.kind]: 1 }); // the field guide's only way to meet a hazard
      break;
    case 'spat':
      audio.play('hurt');
      callout('Spat it out!', `That was ${withArticle(KINDS[event.kind].label)}. ${game.slips ? `${['', 'One more slip is', 'Two more slips are'][game.slips]} forgiven` : 'The next slip ends it'}`, 'dire');
      break;
    case 'spare':
      audio.play('regrow');
      toast('It grew you a spare life');
      break;
    case 'lunge':
      audio.play('lunge');
      store.markLunged();
      break;
    case 'shell':
      audio.play('shell');
      slow = 0.3;
      break;
    case 'frenzy':
      audio.play('frenzy');
      if (!warned()) callout('Frenzy!', '', 'hot');
      break;
    case 'treat':
      audio.play('treat');
      toasts.unshift({ text: `Golden ${KINDS[event.kind].label}: ${TREATS[event.effect]}` });
      break;
    case 'steal':
      if (view.onScreen(event.x, event.y)) audio.play('steal');
      toast(`${event.name} got a golden treat`);
      break;
    case 'boss':
      audio.play('boss');
      callout(sentence(withArticle(KINDS[event.kind].label)), run.type === 'long' ? 'It has your scent. Outgrow it and it is dinner' : 'It has your scent, and it will not give up', 'dire');
      break;
    case 'turn':
      audio.play('turn');
      slow = 0.8;
      callout('Now turn on it', `You are big enough for the ${KINDS[event.kind].label}`);
      break;
    case 'rivalEaten':
      if (!event.by) {
        audio.play('rival');
        slow = 0.5;
        callout(`You absorbed ${event.name}`);
      } else toast(`${event.name} was absorbed by ${event.by}`);
      break;
    case 'world':
      audio.play('world');
      callout(worldById(event.id).name, 'You have outgrown the last place');
      store.keepRun(run.tier, game);
      break;
    case 'regrow':
      audio.play('die');
      audio.play('regrow');
      slow = 0.6;
      callout(`Absorbed by ${event.by ?? withArticle(KINDS[event.kind].label)}`, `It was ${event.times.toFixed(1)} times your size. A scrap of you survives: ${spareText(game.spares)} left`, 'dire');
      break;
    case 'streak':
      break;
    case 'mutate':
      audio.play('pick');
      store.addMutation(event.id);
      break;
    default:
      audio.play(event.type);
  }
}

function tick() {
  step(game, { aim: aim(), lunge: lunging, pick: picking });
  tapped = lunging = picking = null;
  for (const event of game.events) handle(event);
  if (!game.result) return;
  paintTray();
  if (game.result === 'won') slow = 0.7;
  ending = END_HOLD[game.reason];
  toasts = [];
  toastLeft = calloutLeft = 0;
  $('toast').classList.remove('on');
  $('callout').classList.remove('on');
}

function announce(dt) {
  if (calloutLeft > 0) {
    calloutLeft -= dt;
    if (calloutLeft <= 0) $('callout').classList.remove('on');
  }
  if (toastLeft > 0) {
    toastLeft -= dt;
    if (toastLeft <= 0) $('toast').classList.remove('on');
    else if (toastLeft > 0.25) return;
  }
  if (toastLeft <= 0 && toasts.length) {
    const { text, long } = toasts.shift();
    $('toast').textContent = text;
    $('toast').classList.add('on');
    toastLeft = long ? TIP_FOR : TOAST_FOR;
  }
}

// A heartbeat while something is after the player.
function dread(dt) {
  heart -= dt;
  if (heart > 0) return;
  const hunted = game.things.some((t) => t.mood === 'hunt' && isDanger(game, t));
  if (!hunted) return;
  audio.play('beat');
  heart = 0.75;
}

const SETTLED = 4000; // milliseconds into the result by which the confetti has come down
const STILL = ['contents', 'guide', 'mutations', 'paused']; // where nothing on the canvas moves, or it is covered
let drawnFor = null; // the mode of the last picture, or null if it has to be drawn again
const due = createPacer();

function frame(now) {
  requestAnimationFrame(frame);
  if (!due(now, !drawnFor || mode === 'playing' || (mode === 'over' && now - shownAt < SETTLED) ? FULL : CALM)) return;
  const real = mode === 'paused' ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  // Time stands still for a big bite, crawls for a big moment, and comes back gently after a pause.
  const pace = still > 0 ? 0.05 : slow > 0 ? 0.35 : ease;
  still -= real;
  slow -= real;
  ease = Math.min(1, ease + real * 1.6);
  const dt = mode === 'playing' ? real * pace : real;
  clock += dt;

  if (mode === 'playing') {
    if (ending !== null) {
      ending -= dt;
      if (ending <= 0) result();
    } else {
      owed += dt;
      while (owed >= TICK && ending === null && mode === 'playing') {
        owed -= TICK;
        tick();
      }
      if (ending === null) {
        dread(dt);
        teach();
      }
      paintHud();
    }
    announce(real);
  }
  if (!STILL.includes(mode) || drawnFor !== mode) view.draw(game, dt, clock);
  drawnFor = mode;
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
button('to-mutations', () => {
  paintMutations();
  $('mutations').scrollTop = 0;
  show('mutations');
});
button('side', () => {
  store.toggleLefty();
  paintSide();
});
button('share', share);
button('to-guide', () => {
  paintGuide();
  $('guide').scrollTop = 0;
  show('guide');
});
button('resume', () => show('playing'));
button('restart', restart);
button('quit', quit);
button('again', () => {
  prepare();
  begin();
});
button('next-level', () => open(nextLevel().id));
button('to-contents', contents);
$('mute').addEventListener('click', (event) => {
  store.toggleMuted();
  audio.sync();
  paintMute();
  if (event.detail) event.currentTarget.blur();
});

// A finger that goes where the slime is to go, until it lifts.
function steer(event) {
  pointer = tapped = { id: event.pointerId, x: event.clientX, y: event.clientY };
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {}
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (event.button !== 0) return;
  if (mode === 'intro') return guarded(begin);
  if (mode === 'paused') return guarded(() => show('playing'));
  if (mode !== 'playing') return;
  // A second finger lunges towards where it lands.
  if (pointer) {
    lastTap = null;
    lunge(wayTo(event.clientX, event.clientY));
    return;
  }
  steer(event);
  // So does a second tap, soon after and near the first. A third starts over.
  const tap = { at: performance.now(), x: event.clientX, y: event.clientY };
  const double = lastTap && tap.at - lastTap.at <= DOUBLE_TAP && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) <= DOUBLE_TAP_REACH;
  lastTap = double ? null : tap;
  if (double) lunge(wayTo(tap.x, tap.y));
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
$('intro').querySelector('.card').addEventListener('click', () => guarded(begin));
$('lunge').addEventListener('pointerdown', (event) => {
  event.preventDefault();
  lunge(true);
});
for (const id of ['lunge', 'tray']) {
  for (const type of ['touchstart', 'touchmove', 'touchend']) $(id).addEventListener(type, (event) => event.preventDefault(), { passive: false });
  $(id).addEventListener('contextmenu', (event) => event.preventDefault());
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
  if (/^(Digit|Numpad)[123]$/.test(event.code)) return take(Number(event.code.at(-1)) - 1);
  const go = event.code === 'Space' || event.code === 'Enter';
  if (!go && !KEYS[event.code]) return;
  // A focused button or link keeps its usual meaning for Space and Enter.
  if (go && event.target.closest?.('button, a')) return;
  if (mode === 'contents' || mode === 'guide' || mode === 'mutations') return; // these scroll
  event.preventDefault();
  if (mode === 'playing') {
    if (KEYS[event.code]) held.add(event.code);
    else if (event.code === 'Space' && !event.repeat) lunge(true);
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
  if (!document.hidden) return resize(); // a browser may have emptied the canvases meanwhile
  if (mode === 'playing' && ending === null) pause();
  bank(); // the tab may never come back
});

function paintMute() {
  const muted = store.isMuted();
  $('mute').textContent = muted ? '🔇' : '🔊';
  $('mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
}

function resize() {
  view.resize();
  drawnFor = null; // that blanked it
}

new ResizeObserver(() => {
  resize();
  measureTray();
}).observe(canvas);
view.resize();
view.reset(game);
paintMute();
paintSide();
title();
requestAnimationFrame(frame);
