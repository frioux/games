// Screens, menus, input and the game loop.
import { drawHeroScene, drawIcon } from './art.js';
import { createAudio } from './audio.js';
import { BARGAINS, BOSSES, CHARMS, CREATURES, FAMILIES, FEATS, FLOW, HEADWINDS, ISLANDS_PER_SKY, ISLES, RARITIES, SKIES, TRIALS, UNLOCKS, WEAPONS } from './content.js';
import { choose, createRun, payout, step, swapHands, TICK } from './engine.js';
import { CALM, FULL, createPacer } from '../frames.js';
import * as store from './storage.js';
import { createView } from './view.js';

const $ = (selector) => document.querySelector(selector);
const number = (value) => value.toLocaleString('en-US');
const newSeed = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');
// ?seed=anything makes "Run" replay the same islands, for sharing and for chasing bugs.
const fixedSeed = new URLSearchParams(location.search).get('seed');
const touchFirst = matchMedia('(pointer: coarse)').matches;

const STICK_RADIUS = 56;
const STICK_DEAD = 8;
const MAX_STEPS = 5;
const PICK_DELAY = 350;
const EDGE = 24;
const MOODS = ['dawn', 'storm', 'night'];

const audio = createAudio(store.isMuted);
const overlay = $('#overlay');
const canvas = $('#world');
const view = createView(canvas);

let game = null;
let frameId = 0;
let lastTime = 0;
const due = createPacer();

// ---------------------------------------------------------------- small builders

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function button(label, className, onClick) {
  const el = element('button', className, label);
  el.addEventListener('click', onClick);
  return el;
}

function icon(kind, id, size) {
  const el = element('canvas', 'icon');
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  el.width = el.height = Math.round(size * dpr);
  el.style.width = el.style.height = `${size}px`;
  el.setAttribute('aria-hidden', 'true');
  drawIcon(el, kind, id);
  return el;
}

const levelPips = (level, max) => {
  const el = element('span', 'levels');
  for (let i = 0; i < max; i++) el.append(element('i', i < level ? 'on' : ''));
  el.setAttribute('aria-label', `level ${level} of ${max}`);
  return el;
};

const rarityLabel = (rarity) => element('span', `rarity ${rarity}`, RARITIES[rarity].name);

function familyLabel(family) {
  const el = element('span', 'family', FAMILIES[family].name);
  el.style.setProperty('--family', FAMILIES[family].color);
  el.prepend(icon('family', family, 16));
  return el;
}

// Wings describes each level separately; every other charm has one line.
const charmText = (id, level) => CHARMS[id].levels?.[level - 1] ?? CHARMS[id].text;
const weaponName = ({ id, level }) => (level === 4 ? WEAPONS[id].evolve.name : WEAPONS[id].name);
const weaponIcon = ({ id, level }) => [level === 4 ? 'evolved' : 'weapon', id];
const depthOf = (state) => state.progress.sky * (ISLANDS_PER_SKY + 1) + state.progress.island + 1;
const isAre = (boss) => (BOSSES[boss].count > 1 ? 'are' : 'is');
const plural = (n, word) => `${number(n)} ${word}${n === 1 ? '' : 's'}`;

function depthName(depth) {
  const sky = Math.floor((depth - 1) / (ISLANDS_PER_SKY + 1));
  const island = (depth - 1) % (ISLANDS_PER_SKY + 1);
  return `${SKIES[sky].name}, ${island === ISLANDS_PER_SKY ? 'keeper' : `island ${island + 1}`}`;
}

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// ---------------------------------------------------------------- screens

function showScreen(id) {
  for (const screen of document.querySelectorAll('.screen')) {
    const active = screen.id === id;
    screen.classList.toggle('active', active);
    screen.inert = !active;
  }
  if (id === 'home') animateHome();
}

function showHome() {
  stopGame();
  closeOverlay();
  const { bestDepth, bestScore, wins } = store.records();
  $('#best-depth').textContent = bestDepth ? depthName(bestDepth) : 'None yet';
  $('#best-score').textContent = number(bestScore);
  $('#wins').textContent = number(wins);
  const result = store.dailyResult(store.localDate());
  const streak = store.dailyStreak();
  $('#daily-status').textContent = [
    result ? `Today: ${number(result.score)}${result.won ? ', won' : ''}` : 'One scored run a day',
    streak ? `${streak} day streak` : '',
  ].filter(Boolean).join(' · ');
  const { found, total } = codexCount();
  $('#codex-status').textContent = `${found} of ${total}`;
  const ready = Object.keys(UNLOCKS).some(canBuy);
  $('#nest-status').textContent = `${plural(store.feathers(), 'feather')}`;
  $('#go-nest').classList.toggle('ready', ready);
  $('#go-tier').hidden = !store.tiersOpen();
  $('#tier-status').textContent = store.tier() ? `Headwind ${store.tier()}: ${HEADWINDS[store.tier() - 1].name}` : 'No headwind';
  paintMute($('#mute'));
  showScreen('home');
}

function paintMute(el) {
  el.replaceChildren(icon('ui', store.isMuted() ? 'muted' : 'sound', 26));
  el.setAttribute('aria-label', store.isMuted() ? 'Turn sound on' : 'Turn sound off');
}

$('#mute').addEventListener('click', () => {
  store.toggleMuted();
  paintMute($('#mute'));
  audio.sync().then(() => audio.play('tap'));
});

// The animated vignette on the home screen.
const scene = $('#hero-scene');
let sceneFrame = 0;
const sceneDue = createPacer();

function drawScene(now) {
  if (!$('#home').classList.contains('active')) {
    sceneFrame = 0;
    return;
  }
  sceneFrame = requestAnimationFrame(drawScene);
  if (!sceneDue(now, CALM)) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const width = Math.round(scene.clientWidth * dpr);
  const height = Math.round(scene.clientHeight * dpr);
  if (scene.width !== width || scene.height !== height) Object.assign(scene, { width, height });
  drawHeroScene(scene, now / 1000);
}

function animateHome() {
  if (!sceneFrame) sceneFrame = requestAnimationFrame(drawScene);
}

// Another screen gets its own history entry, so back (and the iOS edge swipe) returns home.
function enter(screen) {
  if (history.state?.screen) history.replaceState({ screen }, '');
  else history.pushState({ screen }, '');
}

function leaveToHome() {
  stopGame();
  if (history.state?.screen) history.back();
  else showHome();
}

window.addEventListener('popstate', () => {
  // Mid-run, back pauses instead of leaving: an edge swipe is easy to make by accident.
  if (game && !game.over) {
    history.pushState({ screen: 'game' }, '');
    pause();
  } else showHome();
});

$('#go-run').addEventListener('click', () => startGame('run'));
$('#go-daily').addEventListener('click', () => startGame('daily'));
$('#go-tier').addEventListener('click', showTiers);
$('#go-codex').addEventListener('click', () => {
  enter('codex');
  showCodex();
});
$('#go-nest').addEventListener('click', openNest);
$('#codex-back').addEventListener('click', leaveToHome);
$('#nest-back').addEventListener('click', leaveToHome);

// ---------------------------------------------------------------- headwinds

function showTiers() {
  const sheet = element('div', 'sheet tiers');
  sheet.append(element('h2', '', 'Headwinds'), element('p', '', 'Each one adds its rule to those above it. Harder runs pay more feathers.'));
  const list = element('div', 'tier-list');
  const open = store.tiersOpen();
  [{ name: 'No headwind', text: 'The sky as you know it.' }, ...HEADWINDS].forEach(({ name, text }, n) => {
    const row = element('button', 'tier');
    row.disabled = n > open;
    row.classList.toggle('on', n === store.tier());
    const body = element('span');
    body.append(element('b', '', name), element('small', '', n > open ? `Win with headwind ${n - 1} to open this.` : text));
    row.append(element('i', '', String(n)), body);
    row.addEventListener('click', () => {
      store.setTier(n);
      for (const el of list.children) el.classList.toggle('on', el === row);
    });
    list.append(row);
  });
  const done = button('Done', 'btn primary', showHome);
  done.dataset.escape = '';
  sheet.append(list, done);
  openOverlay('dim', sheet);
}

// ---------------------------------------------------------------- the nest: feathers and feats

const owned = (id) => store.unlocks().includes(id);
const canBuy = (id) => !owned(id) && store.feathers() >= UNLOCKS[id].price && (!UNLOCKS[id].needs || owned(UNLOCKS[id].needs));
const UNLOCK_ICONS = {
  friends: ['family', 'friend'], hoard: ['family', 'hoard'], legends: ['charm', 'secondsun'], lunch: ['shop', 'heart'],
  reroll: ['ui', 'reroll'], reroll2: ['ui', 'reroll'], pocket: ['reward', 'arms'], headstart: ['ui', 'surge'],
  keepsake: ['reward', 'pick'], scarf: ['ui', 'heart'],
};

function openNest() {
  enter('nest');
  showNest();
  $('#nest-scroll').scrollTop = 0;
}

function showNest() {
  $('#nest-total').replaceChildren(icon('ui', 'feather', 22), number(store.feathers()));
  const shelf = element('div', 'goods');
  const order = Object.keys(UNLOCKS).sort((a, b) => owned(a) - owned(b) || UNLOCKS[a].price - UNLOCKS[b].price);
  for (const id of order) {
    const { name, text, price, needs, kind } = UNLOCKS[id];
    const row = element('article', owned(id) ? 'ware owned' : 'ware');
    const body = element('span', 'body');
    body.append(element('b', '', name), element('small', '', text));
    row.append(icon(...(kind === 'weapon' ? ['weapon', id] : UNLOCK_ICONS[id]), 44), body);
    if (owned(id)) row.append(icon('ui', 'check', 28));
    else {
      const waits = needs && !owned(needs);
      const pay = element('button', 'buy');
      pay.append(icon('ui', waits ? 'lock' : 'feather', 18), String(price));
      pay.setAttribute('aria-label', waits ? `${name} needs ${UNLOCKS[needs].name} first` : `Unlock ${name} for ${price} feathers`);
      pay.classList.toggle('poor', !canBuy(id));
      pay.addEventListener('click', () => {
        if (!store.buy(id)) {
          audio.play('nope');
          pulse(pay);
          return;
        }
        audio.play('unlock');
        showNest();
      });
      row.append(pay);
    }
    shelf.append(row);
  }
  const feats = element('div', 'goods');
  for (const [id, { name, text, pay }] of Object.entries(FEATS)) {
    const done = store.feats().includes(id);
    const row = element('article', done ? 'ware owned' : 'ware');
    const body = element('span', 'body');
    body.append(element('b', '', name), element('small', '', text));
    const worth = element('span', 'worth');
    worth.append(icon('ui', done ? 'check' : 'feather', 18), done ? 'Done' : String(pay));
    row.append(body, worth);
    feats.append(row);
  }
  $('#nest-scroll').replaceChildren(
    element('p', 'lead', 'Every island you finish earns feathers, win or lose. What you unlock here is yours for good.'),
    element('h3', '', 'Unlocks'), shelf,
    element('h3', '', `Feats, ${store.feats().length} of ${Object.keys(FEATS).length}`), feats,
  );
  showScreen('nest');
}

// ---------------------------------------------------------------- codex

const FOES = { ...CREATURES, ...BOSSES };
const SHELVES = { weapons: WEAPONS, charms: CHARMS, evolved: WEAPONS, foes: FOES };

function codexCount() {
  const known = store.codex();
  let found = 0;
  let total = 0;
  for (const [shelf, table] of Object.entries(SHELVES)) {
    found += known[shelf].filter((id) => table[id]).length;
    total += Object.keys(table).length;
  }
  return { found, total };
}

const HELP = [
  ['Flow', 'Fell foes, slip past shots and dodge late to build flow. The higher it is, the faster you move and strike, and the more motes you find. It drains when you dawdle, and drops when you are hurt.'],
  ['Perfect dodge', 'Dash at the last moment, just as a blow lands. Time slows, the dash comes straight back, and you hit harder for a while.'],
  ['Shove', 'Dashing into foes throws them. Off the edge they are gone for good. Into a rock, they are stunned.'],
  ['Surge', 'Felling foes fills the Surge button. When it glows, press it. Every weapon has its own.'],
  ['Two hands', 'Find a second weapon and both attack at once. The first one is the one your Surge uses. Swap them on the pause screen.'],
  ['Evolving', 'Every weapon has one charm that changes it for good. Sharpen the weapon to level 3 and hold that charm.'],
  ['Families', 'Three different charms of one family wake its bonus.'],
];

function showCodex() {
  const known = store.codex();
  const tile = (seen, art, name, lines, label) => {
    const el = element('article', seen ? 'entry' : 'entry unknown');
    el.append(icon(...(seen ? art : ['ui', 'unknown']), 52), element('b', '', seen ? name : '?'));
    if (seen) {
      if (label) el.append(label);
      for (const line of lines) el.append(element('small', '', line));
    } else el.setAttribute('aria-label', 'Not found yet');
    return el;
  };
  const shelf = (...tiles) => {
    const grid = element('div', 'shelf');
    grid.append(...tiles);
    return grid;
  };
  const help = element('div', 'help');
  for (const [name, text] of HELP) {
    const row = element('details');
    row.append(element('summary', '', name), element('p', '', text));
    help.append(row);
  }
  const parts = [element('h3', '', 'How the wind works'), help, element('h3', '', 'Weapons')];
  parts.push(shelf(...Object.entries(WEAPONS).flatMap(([id, w]) => {
    const evolved = known.evolved.includes(id);
    const { charm, name } = w.evolve;
    const recipe = known.weapons.includes(id) && (evolved || known.charms.includes(charm)) ? `Level 3 with ${CHARMS[charm].name} makes ${name}.` : 'One charm would change it for good.';
    return [
      tile(known.weapons.includes(id), ['weapon', id], w.name, [w.text, recipe]),
      tile(evolved, ['evolved', id], name, [w.levels[3].text, `Surge: ${w.surge[1].name}. ${w.surge[1].text}`]),
    ];
  })));
  for (const [family, { name, set }] of Object.entries(FAMILIES)) {
    const ids = Object.keys(CHARMS).filter((id) => CHARMS[id].family === family);
    const title = element('h3', 'family-title');
    title.append(icon('family', family, 26), name, element('small', '', `Three different ones: ${set}`));
    parts.push(title, shelf(...ids.map((id) => {
      const el = tile(known.charms.includes(id), ['charm', id], CHARMS[id].name, [charmText(id, 1)], rarityLabel(CHARMS[id].rarity));
      if (known.charms.includes(id)) el.classList.add(CHARMS[id].rarity);
      return el;
    })));
  }
  parts.push(element('h3', '', 'Creatures and keepers'));
  parts.push(shelf(...Object.entries(FOES).map(([id, foe]) => tile(known.foes.includes(id), ['creature', id], foe.name, [foe.text]))));
  $('#codex-scroll').replaceChildren(...parts);
  const { found, total } = codexCount();
  $('#codex-total').textContent = `${found}/${total}`;
  $('#codex-scroll').scrollTop = 0;
  showScreen('codex');
}

// ---------------------------------------------------------------- overlay

function openOverlay(kind, sheet) {
  releaseStick();
  overlay.className = kind;
  sheet.tabIndex = -1;
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  overlay.replaceChildren(sheet);
  overlay.hidden = false;
  overlay.scrollTop = 0;
  $('#app').inert = true;
  // Focus the sheet, not a button, so a Space meant as a dash cannot press anything.
  sheet.focus({ preventScroll: true });
}

function closeOverlay() {
  overlay.hidden = true;
  overlay.replaceChildren();
  $('#app').inert = false;
}

// ---------------------------------------------------------------- a run

function startGame(mode) {
  stopGame();
  closeOverlay();
  const date = mode === 'daily' ? store.localDate() : null;
  const seed = date ? `daily-${date}` : fixedSeed ?? newSeed();
  game = {
    mode, date, state: createRun({ seed, mode, unlocks: store.unlocks(), tier: store.tier(), gentle: store.fledgling() }),
    acc: 0, hitstop: 0, slow: 0, pace: 1, dash: false, surge: false, paused: false, over: false, overWait: 0, offer: null,
    moved: 0, dashed: false, coach: null, hud: {},
  };
  enter('game');
  showScreen('game');
  view.resize();
  view.reset(game.state);
  $('#banner').replaceChildren();
  $('#toasts').replaceChildren();
  $('#callout').replaceChildren();
  coach(store.hinted() ? null : 'move');
  syncHud();
  syncOffer();
  lastTime = performance.now();
  frameId = requestAnimationFrame(frame);
}

function stopGame() {
  if (!game) return;
  cancelAnimationFrame(frameId);
  releaseStick();
  audio.wind(false);
  audio.music(null);
  game = null;
}

const simulating = () => game && !game.paused && !game.over && (game.state.status === 'play' || game.state.status === 'cleared');

function frame(now) {
  frameId = requestAnimationFrame(frame);
  if (!due(now, simulating() || game.overWait > 0 ? FULL : CALM)) return;
  const real = Math.max(0, Math.min(0.1, (now - lastTime) / 1000));
  lastTime = now;
  if (game.paused) return;
  const { state } = game;
  // Slow motion scales the clock; the simulation itself never knows.
  const dt = game.slow > 0 ? real * game.pace : real;
  game.slow -= real;
  if (simulating()) advance(dt);
  view.draw(state, game.hitstop > 0 ? 0 : dt);
  audio.wind(simulating() && state.hero.flying);
  audio.music(game.over || !state.map ? null : {
    mood: MOODS[state.progress.sky],
    level: state.status === 'play' ? state.hero.flowTier : 0,
    boss: state.status === 'play' && Boolean(state.progress.boss),
  });
  syncHud();
  syncOffer();
  if (game.over && game.overWait > 0) {
    game.overWait -= real;
    if (game.overWait <= 0) showEnd();
  }
}

function slowly(seconds, pace) {
  game.slow = Math.max(game.slow, seconds);
  game.pace = pace;
  audio.duck();
}

const freezeFrame = (seconds) => (game.hitstop = Math.max(game.hitstop, seconds));

function advance(dt) {
  const { state } = game;
  if (game.hitstop > 0) {
    game.hitstop -= dt;
    return;
  }
  game.acc += dt;
  for (let steps = 0; game.acc >= TICK; steps++) {
    // After a hitch, drop the backlog rather than fast-forwarding through it.
    if (steps === MAX_STEPS) {
      game.acc = 0;
      break;
    }
    game.acc -= TICK;
    const events = step(state, { ...moveVector(), dash: game.dash, surge: game.surge });
    game.dash = false;
    game.surge = false;
    handle(events);
    if (!simulating() || game.hitstop > 0) {
      game.acc = 0;
      break;
    }
  }
  if (state.hero.moving) game.moved += dt;
}

// Sound, haptics, banners, hit-stop and records for everything the engine reports.
// Wind Sickle is heard through its 'slash' events.
const SHOT_SOUNDS = { sling: 'sling', gullwing: 'gullwing', storm: 'zap', blades: 'blade', gourd: 'gourd', lance: 'lance', nettle: 'plant', lens: 'beam', comet: 'thud' };
const BLASTS = {
  strike: 'strike', meteor: 'boom', burst: 'boom', frost: 'freeze', static: 'zap', divebomb: 'slam', slam: 'slam', erupt: 'rumble',
};
// Events that are just a sound of the same or another name.
const SOUNDS = {
  slash: 'slash', caught: 'catch', crash: 'stun', plummet: 'plummet', freeze: 'freeze', land: 'land', sweptBack: 'fell',
  telegraph: 'warn', spawnWarn: 'spawn', wake: 'wake', gate: 'gate', heal: 'heart', shove: 'shove', graze: 'graze', reflect: 'graze',
  gust: 'gust', eclipse: 'eclipse', crack: 'crack', ray: 'beamwarn', drumbeat: 'rumble', spin: 'beamwarn', reap: 'slash', scrap: 'scrap', reroll: 'reroll', swap: 'card',
};

function handle(events) {
  if (!events.length) return;
  const { state } = game;
  view.handle(events, state);
  for (const event of events) {
    if (SOUNDS[event.type]) audio.play(SOUNDS[event.type]);
    switch (event.type) {
      case 'shoot':
        if (SHOT_SOUNDS[event.weapon]) audio.play(SHOT_SOUNDS[event.weapon]);
        break;
      case 'hit':
        // Burning ticks all the time and would drown out real hits.
        if (event.source !== 'burn') audio.play(event.crit ? 'crit' : 'hit');
        break;
      case 'enemyDie':
        store.discover('foes', event.kind);
        audio.play(event.boss || event.elite ? 'bigdie' : 'die', Math.min(15, state.streak.n));
        if (event.boss) {
          freezeFrame(0.16);
          slowly(1.1, 0.25);
          audio.buzz([60, 40, 120]);
        } else if (event.elite) {
          freezeFrame(0.1);
          slowly(0.3, 0.4);
        }
        break;
      case 'telegraph':
        // The first blow ever aimed at this player comes in slow motion, with a word on what to do about it.
        if (['bite', 'blast', 'burst', 'charge', 'swoop', 'spit', 'erupt'].includes(event.attack) && Math.hypot(event.x - state.hero.x, event.y - state.hero.y) < 6
          && tip('dodge', touchFirst ? 'A blow is coming! Dash just before it lands, and time slows.' : 'A blow is coming! Press Space just before it lands, and time slows.', '#dash')) slowly(1.3, 0.3);
        break;
      case 'explode':
        audio.play(BLASTS[event.kind] ?? 'burst');
        break;
      case 'line':
        audio.play(event.attack === 'dart' ? 'trap' : event.attack === 'quake' ? 'slam' : 'strike');
        break;
      case 'terrain':
        audio.play(event.kind === 'crumble' ? 'crumble' : 'crack');
        break;
      case 'perfect':
        audio.play('perfect');
        audio.buzz(18);
        slowly(0.34, 0.3);
        callout('Perfect', 'perfect');
        break;
      case 'flow':
        audio.play(event.up ? 'tierup' : 'tierdown', event.tier);
        if (event.up && event.tier === 2) tip('flow', 'Your flow is up: you run and strike faster. Keep fighting to hold on to it.');
        if (event.up && event.tier > 1) callout(FLOW[event.tier].name, `gust t${event.tier}`);
        break;
      case 'streak':
        audio.play('streak', event.step);
        callout(event.text, 'streak');
        break;
      case 'surgeReady':
        audio.play('surgeready');
        tip('surge', touchFirst ? 'Your Surge is full. Press the glowing button in a crowd.' : 'Your Surge is full. Press E in a crowd.', '#surge');
        break;
      case 'surge':
        if (game.coach === '#surge') hideHint();
        audio.play('surge');
        audio.play('boom');
        audio.buzz([30, 20, 60]);
        freezeFrame(0.12);
        callout(WEAPONS[event.id].surge[event.evolved ? 1 : 0].name, 'surge');
        break;
      case 'heroHurt':
        audio.play('hurt');
        audio.buzz([40, 30, 60]);
        freezeFrame(0.08);
        pulse($('#hearts'));
        break;
      case 'heroBlock':
        audio.play('aegis');
        toast('charm', 'aegis', 'Aegis popped');
        break;
      case 'revive':
        audio.play('revive');
        audio.buzz([60, 40, 60, 40, 200]);
        freezeFrame(0.3);
        slowly(0.8, 0.3);
        pulse($('#hearts'));
        banner('Phoenix Feather', 'You rise again', 'gold');
        break;
      case 'dash':
        audio.play('dash');
        game.dashed = true;
        if (game.coach === '#dash') hideHint();
        break;
      case 'liftoff':
        audio.play(event.source === 'vent' ? 'vent' : 'liftoff');
        break;
      case 'pickup':
        audio.play(event.kind);
        if (event.kind === 'heart') toast('ui', 'heart', 'Heart found');
        if (event.kind === 'chest') toast('shop', 'charm', event.value > 1 ? 'Lucky chest!' : 'Treasure chest!');
        break;
      case 'waveStart':
        audio.play('wave');
        if (!state.progress.boss) banner('More are coming', `${plural(state.progress.left, 'foe')} left`, 'brief');
        break;
      case 'turn':
        audio.play('gust');
        slowly(0.6, 0.4);
        banner('The wind turns', 'You outlasted them', 'good');
        break;
      case 'timeUp':
        audio.play('nope');
        toast('ui', 'clock', 'Out of time. No lucky charm.');
        break;
      case 'trap':
        audio.play('trap');
        banner(event.opened < 3 ? 'The traps wake' : 'All three! Now run', event.opened < 3 ? 'Take another, or take a gate' : '', 'danger');
        break;
      case 'cleared':
        audio.play('cleared');
        announceClear();
        break;
      case 'island':
        announceIsland(event);
        break;
      case 'bossPhase':
        audio.play('phase');
        audio.buzz([50, 30, 50]);
        slowly(0.5, 0.35);
        banner(`${BOSSES[event.kind].name} ${isAre(event.kind)} ${event.phase === 3 ? 'furious' : 'angry'}`, '', 'danger');
        break;
      case 'bossTires':
        audio.play('stun');
        banner(`${BOSSES[event.kind].name} ${isAre(event.kind)} tiring`, 'Every blow hurts more now', 'good');
        break;
      case 'offer':
        audio.play(event.offer.type === 'evolve' ? 'evolve' : event.offer.type === 'bargain' ? 'bargain' : event.offer.found && event.offer.choices[0].rarity === 'legendary' ? 'legend' : 'card');
        break;
      case 'family':
        audio.play('family');
        toast('family', event.family, `${FAMILIES[event.family].name} wakes. ${FAMILIES[event.family].set}`);
        break;
      case 'evolve':
        banner(event.name, WEAPONS[event.id].levels[3].text, 'gold');
        store.discover('evolved', event.id);
        break;
      case 'pick':
        remember(event);
        break;
      case 'dead':
        audio.play('death');
        audio.buzz([80, 60, 160]);
        slowly(1, 0.3);
        finish(event.by);
        break;
      case 'won':
        audio.play('victory');
        finish(null);
        break;
      default:
    }
  }
}

function announceClear() {
  const { progress, hurtHere } = game.state;
  banner(hurtHere ? 'Island cleared' : 'Untouched', 'Walk into a gate', 'good');
  if (progress.isle === 'gauntlet' && progress.timer > 0) toast('ui', 'clock', `${Math.ceil(progress.timer)} seconds to spare. Lucky charm!`);
  if (progress.reward === 'feast') toast('reward', 'feast', game.state.hero.bargains.includes('dryspell') ? 'The feast is dust, but there are 20 motes' : 'Feast! Two hearts and 20 motes');
}

function announceIsland(event) {
  const sky = SKIES[event.sky];
  const isle = ISLES[event.isle];
  const quiet = ['shrine', 'peddler'].includes(event.isle);
  if (event.boss) {
    audio.play('boss');
    banner(BOSSES[event.boss].name, BOSSES[event.boss].text, 'danger');
  } else if (event.trial) banner(TRIALS[event.trial].name, TRIALS[event.trial].text, 'danger');
  else if (event.island === 0) banner(sky.name, sky.text, 'sky');
  else if (event.isle !== 'camps') banner(isle.name, isle.text, quiet ? 'good' : 'danger');
  if (event.island === 2 && event.sky === 0) tip('shove', 'Dash into foes near the edge to throw them off the island.');
  // The bubble comes back by itself on each island, which is easy to miss.
  if (game.state.hero.charms.aegis && (event.sky || event.island)) toast('charm', 'aegis', 'Aegis recharged');
}

function remember({ kind, id }) {
  if (kind === 'charm') store.discover('charms', id);
  else if (WEAPONS[id]) store.discover('weapons', id);
}

function finish(killer) {
  const { state, mode, date } = game;
  const won = state.status === 'won';
  const depth = depthOf(state);
  const scored = mode === 'daily' && !store.dailyResult(date);
  const pay = payout(state);
  const record = store.recordRun({ score: state.score, depth, stats: state.stats, pay: payout(state) });
  if (scored) store.recordDaily(date, { score: state.score, depth, won });
  game.over = true;
  // A moment to see what happened before the summary covers it.
  game.overWait = 1.3;
  game.result = { won, depth, scored, killer, ...record };
  releaseStick();
}

function swap() {
  handle(swapHands(game.state));
}

// ---------------------------------------------------------------- HUD

const hud = {
  hearts: $('#hearts'), motes: $('#motes'), sky: $('#sky-name'), pips: $('#pips'), wave: $('#wave'), timer: $('#timer'),
  boss: $('#boss'), build: $('#build'), dash: $('#dash'), surge: $('#surge'), flow: $('#flow'), streak: $('#streak'),
};
hud.motes.firstElementChild.replaceWith(icon('ui', 'mote', 22));
$('#pause').append(icon('ui', 'pause', 22));
hud.dash.firstElementChild.append(icon('ui', 'dash', 36));

// Runs `paint` only when `value` changed, so the HUD costs nothing on a quiet frame.
function changed(key, value, paint) {
  if (game.hud[key] === value) return;
  game.hud[key] = value;
  paint();
}

function syncHud() {
  const { state } = game;
  const { hero, progress, streak } = state;
  // Before the weapon is chosen there is nothing to steer, so only the pause button shows.
  $('#game').classList.toggle('picking', !state.map);
  // Between fights the flow holds still, and the gates want the room.
  $('#game').classList.toggle('quiet', state.status === 'cleared');

  changed('hearts', `${hero.hp}/${hero.maxHp}`, () => {
    const size = hero.maxHp > 5 ? 22 : 28;
    const full = (i) => (i < hero.hp ? 'heart' : 'heartEmpty');
    hud.hearts.replaceChildren(...Array.from({ length: hero.maxHp }, (_, i) => icon('ui', full(i), size)));
    hud.hearts.setAttribute('aria-label', `${hero.hp} of ${hero.maxHp} hearts`);
    $('#game').classList.toggle('low', hero.hp === 1);
  });
  changed('motes', hero.motes, () => {
    hud.motes.lastElementChild.textContent = number(hero.motes);
    hud.motes.setAttribute('aria-label', `${hero.motes} motes`);
  });

  changed('place', `${progress.sky}/${progress.island}`, () => {
    hud.sky.textContent = SKIES[progress.sky].name;
    [...hud.pips.children].forEach((pip, i) => {
      pip.classList.toggle('done', i < progress.island);
      pip.classList.toggle('now', i === progress.island);
    });
  });

  changed('flow', Math.round(hero.flow), () => hud.flow.style.setProperty('--flow', hero.flow / 100));
  changed('tier', hero.flowTier, () => {
    hud.flow.className = `t${hero.flowTier}`;
    hud.flow.querySelector('b').textContent = FLOW[hero.flowTier].name;
  });
  changed('streak', streak.n >= 3 ? streak.n : 0, () => {
    hud.streak.hidden = streak.n < 3;
    hud.streak.textContent = `×${streak.n}`;
    pulse(hud.streak);
  });

  const bosses = state.enemies.filter((enemy) => enemy.boss);
  let wave = '';
  if (state.status === 'cleared') wave = { peddler: 'Shop open', shrine: 'Quiet', vault: 'Three chests' }[state.map?.type] ?? 'Pick a gate';
  else if (progress.isle === 'crumble') wave = 'Run for a gate';
  else if (!bosses.length && progress.left && progress.isle !== 'ambush') wave = `${progress.left} left`;
  changed('wave', wave, () => (hud.wave.textContent = wave));

  const time = state.status === 'play' && progress.timer ? Math.ceil(progress.timer) : 0;
  changed('timer', time, () => {
    hud.timer.hidden = !time;
    hud.timer.textContent = time;
    hud.timer.classList.toggle('hot', time <= 5);
    hud.timer.setAttribute('aria-label', `${time} seconds left`);
    if (time && time <= 5) audio.play('tick');
  });

  // Two bells share a bar.
  const health = bosses.reduce((sum, b) => sum + b.hp, 0);
  const most = bosses.length && bosses[0].maxHp * (BOSSES[bosses[0].kind].count ?? 1);
  changed('boss', bosses.length ? `${bosses[0].kind}/${Math.ceil((health / most) * 200)}` : '', () => {
    hud.boss.hidden = !bosses.length;
    if (!bosses.length) return;
    hud.boss.firstElementChild.textContent = BOSSES[bosses[0].kind].name;
    hud.boss.querySelector('i').style.width = `${Math.max(0, health / most) * 100}%`;
  });

  const hands = [hero.weapon, hero.offhand].filter(Boolean);
  const key = hands.map((w) => `${w.id}${w.level}`).join();
  changed('build', `${key}|${hero.sets}|${hero.bargains}`, () => {
    // Charms are listed on the pause screen; here only what changes how you play.
    hud.build.replaceChildren(...hands.map((w, i) => {
      const slot = element('span', i ? 'slot weapon off' : 'slot weapon');
      slot.append(icon(...weaponIcon(w), i ? 30 : 38), levelPips(Math.min(3, w.level), 3));
      if (w.level === 4) slot.classList.add('evolved');
      return slot;
    }), ...hero.sets.map((id) => small('family', id)), ...hero.bargains.map((id) => small('bargain', id)));
  });

  changed('dash', `${hero.dashCharges}/${hero.dashMax}/${Math.round(hero.dashRecharge * 40)}`, () => {
    hud.dash.style.setProperty('--charge', hero.dashCharges >= hero.dashMax ? 1 : hero.dashRecharge);
    hud.dash.classList.toggle('empty', hero.dashCharges === 0);
    hud.dash.lastElementChild.replaceChildren(
      ...(hero.dashMax > 1 ? Array.from({ length: hero.dashMax }, (_, i) => element('i', i < hero.dashCharges ? 'on' : '')) : []),
    );
    hud.dash.setAttribute('aria-label', `Dash, ${hero.dashCharges} of ${hero.dashMax} ready`);
  });
  changed('surgeArt', hands[0] ? hands[0].id : '', () => {
    if (hands[0]) hud.surge.firstElementChild.replaceChildren(icon('surge', hands[0].id, 52));
  });
  changed('surge', Math.floor(hero.surge / 2), () => {
    const ready = hero.surge >= 100;
    hud.surge.style.setProperty('--charge', hero.surge / 100);
    hud.surge.classList.toggle('ready', ready);
    hud.surge.setAttribute('aria-label', ready ? 'Surge, ready' : `Surge, ${Math.floor(hero.surge)} percent`);
  });

  // The first lesson, a step at a time: each goes when it has been done.
  if (game.coach === 'move' && game.moved > 0.8) coach('dash');
  if (game.coach === 'dash' && game.dashed) {
    store.setHinted();
    hideHint();
  }
}

function small(kind, id) {
  const slot = element('span', 'slot');
  slot.append(icon(kind, id, 24));
  return slot;
}

let hintTimer = 0;

const LESSONS = {
  move: touchFirst ? 'Drag anywhere to move. You attack on your own.' : 'Move with WASD or the arrows. You attack on your own.',
  dash: touchFirst ? 'Tap the orange button, or anywhere with a second finger, to dash.' : 'Press Space to dash.',
};

function showHint(text, about) {
  const hint = $('#hint');
  clearTimeout(hintTimer);
  hint.hidden = !text;
  hint.classList.remove('done');
  hint.textContent = text;
  game.coach = about;
  for (const id of ['#dash', '#surge']) $(id).classList.toggle('coach', id === about || id === `#${about}`);
}

const coach = (lesson) => showHint(LESSONS[lesson] ?? '', lesson);

function hideHint() {
  if (game) game.coach = null;
  for (const id of ['#dash', '#surge']) $(id).classList.remove('coach');
  $('#hint').classList.add('done');
  hintTimer = setTimeout(() => ($('#hint').hidden = true), 900);
}

// Something worth knowing, said once ever, at the moment it matters. `about` is the button it is about, if any.
// Says whether it was said.
function tip(id, text, about = null) {
  if (!store.firstTime(id)) return false;
  store.setHinted();
  showHint(text, about);
  hintTimer = setTimeout(hideHint, 6500);
  return true;
}

function pulse(el) {
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}

// One banner at a time: the newest news wins.
function banner(title, text = '', kind = '') {
  $('#callout').replaceChildren();
  const el = element('div', `banner ${kind}`);
  el.append(element('b', '', title));
  if (text) el.append(element('small', '', text));
  el.addEventListener('animationend', () => el.remove());
  $('#banner').replaceChildren(el);
}

// A word shouted over the fight. It must be gone again before it is in the way.
function callout(text, kind) {
  // Two big lines at once are neither of them read, and the banner's news matters more.
  if ($('#banner').childElementCount) return;
  const el = element('b', kind, text);
  el.addEventListener('animationend', () => el.remove());
  $('#callout').replaceChildren(el);
}

function toast(kind, id, text) {
  const el = element('div', 'toast');
  el.append(icon(kind, id, 24), element('span', '', text));
  el.addEventListener('animationend', () => el.remove());
  const box = $('#toasts');
  box.append(el);
  while (box.children.length > 3) box.firstElementChild.remove();
}

// ---------------------------------------------------------------- input

let stick = null;
const held = new Set();

const KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};

function moveVector() {
  if (stick) {
    const dx = stick.x - stick.ox;
    const dy = stick.y - stick.oy;
    const d = Math.hypot(dx, dy);
    if (d > STICK_DEAD) {
      const k = Math.min(1, (d - STICK_DEAD) / (STICK_RADIUS - STICK_DEAD)) / d;
      return { mx: dx * k, my: dy * k };
    }
  }
  let mx = 0;
  let my = 0;
  for (const code of held) {
    mx += KEYS[code][0];
    my += KEYS[code][1];
  }
  mx = Math.sign(mx);
  my = Math.sign(my);
  const length = Math.hypot(mx, my) || 1;
  return { mx: mx / length, my: my / length };
}

function pressDash() {
  if (simulating()) game.dash = true;
}

function pressSurge() {
  if (!simulating()) return;
  if (game.state.hero.surge >= 100) game.surge = true;
  else audio.play('nope');
}

function at(event) {
  const box = canvas.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}

const showStick = () => view.setStick(stick && { ox: stick.ox, oy: stick.oy, x: stick.x, y: stick.y });

function releaseStick() {
  if (!stick) return;
  stick = null;
  showStick();
}

canvas.addEventListener('pointerdown', (event) => {
  if (!game || (event.pointerType === 'mouse' && event.button !== 0)) return;
  event.preventDefault();
  if (stick) return pressDash();
  const p = at(event);
  stick = { id: event.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {
    // The pointer has already gone; its up event will release the stick.
  }
  showStick();
});

canvas.addEventListener('pointermove', (event) => {
  if (stick?.id !== event.pointerId) return;
  Object.assign(stick, at(event));
  // The base trails a finger that goes far, so turning back never needs a long drag.
  const dx = stick.x - stick.ox;
  const dy = stick.y - stick.oy;
  const d = Math.hypot(dx, dy);
  if (d > STICK_RADIUS) {
    stick.ox += dx * (1 - STICK_RADIUS / d);
    stick.oy += dy * (1 - STICK_RADIUS / d);
  }
  showStick();
});

for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, (event) => {
    if (stick?.id === event.pointerId) releaseStick();
  });
}

for (const [id, press] of [['#dash', pressDash], ['#surge', pressSurge]]) {
  // pointerdown, not click: a second finger does not produce a click while the first is down.
  $(id).addEventListener('pointerdown', (event) => {
    event.preventDefault();
    press();
  });
  // A keyboard activation is a click with no pointer behind it.
  $(id).addEventListener('click', (event) => {
    if (event.detail === 0) press();
  });
}
$('#pause').addEventListener('click', pause);

// Touches that start at the screen edge would begin the iOS back swipe. Only those are cancelled:
// cancelling every touch would stop iOS counting any of them as the tap that may start sound.
$('#game').addEventListener('touchstart', (event) => {
  if (event.target.closest('button')) return;
  const x = event.changedTouches[0].clientX;
  if (x < EDGE || x > window.innerWidth - EDGE) event.preventDefault();
}, { passive: false });

document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (!overlay.hidden) return overlayKey(event);
  if (!game) {
    if (event.key === 'Escape' && !$('#home').classList.contains('active')) leaveToHome();
    return;
  }
  if (event.code === 'Escape' || event.code === 'KeyP') {
    pause();
  } else if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) pressDash();
  } else if (event.code === 'KeyE' || event.code === 'KeyK' || event.key === 'Shift') {
    if (!event.repeat) pressSurge();
  } else if (event.code === 'KeyQ') {
    if (!event.repeat && simulating()) swap();
  } else if (KEYS[event.code]) {
    event.preventDefault();
    held.add(event.code);
  }
});
document.addEventListener('keyup', (event) => {
  held.delete(event.code);
  // macOS swallows the keyup of anything released while Command is down.
  if (event.key === 'Meta') held.clear();
});

function overlayKey(event) {
  const pickCard = /^(?:Digit|Numpad)([1-4])$/.exec(event.code);
  const cards = [...overlay.querySelectorAll('.card')];
  if (event.code === 'Space' && !event.target.closest('button')) event.preventDefault();
  if (event.repeat) {
    // A key still held from play must not work a button.
    if (event.code === 'Space' || event.code === 'Enter') event.preventDefault();
    return;
  }
  if (pickCard && cards[pickCard[1] - 1]) {
    cards[pickCard[1] - 1].focus();
  } else if (event.code === 'Escape' || (event.code === 'KeyP' && game?.paused)) {
    overlay.querySelector('[data-escape]')?.click();
  } else if (KEYS[event.code] && cards.length) {
    event.preventDefault();
    const now = cards.indexOf(document.activeElement);
    const [x, y] = KEYS[event.code];
    cards[now < 0 ? 0 : (now + x + y + cards.length) % cards.length].focus();
  } else if (KEYS[event.code] && game) {
    // Keep the direction, so it carries straight on when the menu closes.
    held.add(event.code);
  }
}

function leaveFocus() {
  held.clear();
  releaseStick();
  pause();
}
window.addEventListener('blur', leaveFocus);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) leaveFocus();
  // The daily card shows today's date, so refresh it when the app comes back.
  else if ($('#home').classList.contains('active') && overlay.hidden) showHome();
});

function resize() {
  if (!game) return;
  view.resize();
  // Resizing blanks the canvas, and a paused game is not redrawing it.
  if (game.paused) view.draw(game.state, 0);
}
window.addEventListener('resize', resize);
window.visualViewport?.addEventListener('resize', resize);

// Stop iOS pinch and double-tap zoom, and the long-press menu, from fighting the game.
document.addEventListener('gesturestart', (event) => event.preventDefault());
document.addEventListener('dblclick', (event) => event.preventDefault());
document.addEventListener('contextmenu', (event) => event.preventDefault());

document.addEventListener('click', (event) => {
  const target = event.target.closest('button, a');
  if (target && !target.matches('.card, #dash, #surge, #mute, .buy')) audio.play('tap');
});

// ---------------------------------------------------------------- offer cards

// What the button on a lone find says.
const TAKE = { charm: 'Take it', upgrade: 'Sharpen', evolve: 'Evolve' };

// Shows the menu the engine is waiting on, once.
function syncOffer() {
  const { state } = game;
  if (game.paused || game.over || !state.offer || game.offer === state.offer) return;
  game.offer = state.offer;
  game.dash = false;
  game.surge = false;
  showOffer(state.offer);
}

const inHand = () => [game.state.hero.weapon, game.state.hero.offhand].filter(Boolean);

// What a charm would do for the build beyond its own text: a recipe met, or a family woken.
function charmNotes(id) {
  const { charms, sets } = game.state.hero;
  const notes = [];
  for (const w of inHand()) {
    if (WEAPONS[w.id].evolve.charm !== id || w.level === 4 || charms[id]) continue;
    const { name } = WEAPONS[w.id].evolve;
    notes.push(w.level === 3 ? `Turns your ${WEAPONS[w.id].name} into ${name}!` : `At level 3 your ${WEAPONS[w.id].name} becomes ${name}`);
  }
  const { family } = CHARMS[id];
  const have = Object.keys(charms).filter((other) => CHARMS[other].family === family).length;
  if (!charms[id] && !sets.includes(family) && have === 2) notes.push(`Wakes ${FAMILIES[family].name}: ${FAMILIES[family].set}`);
  return notes;
}

// How a weapon evolves. The recipe is no secret: half the fun is chasing it.
function weaponNotes(id, level) {
  if (level === 4) return [];
  const { charm, name } = WEAPONS[id].evolve;
  const ready = game.state.hero.charms[charm];
  return [`Level 3 with ${CHARMS[charm].name}${ready ? ' (you have it)' : ''}: ${name}`];
}

function cardDetails(choice) {
  const { kind, id, level } = choice;
  const { hero } = game.state;
  if (kind === 'charm') {
    const { max } = CHARMS[id];
    const tag = level > 1 ? `Level ${level} of ${max}` : max > 1 ? `New, up to ${max}` : 'New';
    return { art: ['charm', id], tag, level: max > 1 ? [level, max] : null, rarity: CHARMS[id].rarity, family: CHARMS[id].family, notes: charmNotes(id) };
  }
  if (kind === 'weapon') {
    const tag = game.offer.type === 'weapon' ? `Surge: ${WEAPONS[id].surge[0].name}` : hero.offhand ? `Replaces ${weaponName(hero.offhand)}` : 'Attacks alongside your first';
    return { art: ['weapon', id], tag, level: [level, 3], notes: weaponNotes(id, level) };
  }
  if (kind === 'upgrade') return { art: ['weapon', id], tag: `To level ${level}`, level: [level, 3], notes: weaponNotes(id, level) };
  if (kind === 'evolve') return { art: ['evolved', id], tag: `Surge: ${WEAPONS[id].surge[1].name}`, notes: [] };
  if (kind === 'bargain') return { art: ['bargain', id], tag: 'For the whole run', notes: [], bane: choice.bane };
  if (kind === 'restock') return { art: ['shop', 'restock'], tag: 'New charms on every stall', notes: [] };
  return { art: ['shop', 'heart'], tag: `You have ${hero.hp} of ${hero.maxHp} hearts`, notes: [] };
}

function skipLabel(offer) {
  if (offer.scrap) return `${offer.found ? 'Scrap it' : 'Take none'} for ${offer.scrap} motes`;
  if (offer.type === 'arms') return `Keep my ${weaponName(game.state.hero.offhand)}`;
  return offer.type === 'bargain' ? 'Walk away' : 'Leave';
}

function showOffer(offer) {
  const sheet = element('div', `sheet offer ${offer.type}${offer.found ? ' found' : ''}`);
  const opening = offer.type === 'weapon';
  const head = element('header');
  head.append(element('h2', '', offer.type === 'shop' ? 'The Peddler' : offer.title));
  if (opening) head.append(element('p', '', 'The kite is packed. What will you carry?'));
  if (offer.type === 'bargain') head.append(element('p', '', 'Power now. The price lasts all run.'));
  if (offer.type === 'shop') {
    const purse = element('p', 'purse');
    purse.append('You have ', icon('ui', 'mote', 18), ` ${number(game.state.hero.motes)}`);
    head.append(purse);
  }
  sheet.append(head);

  // The finger that was steering must not also pick a card: a card takes only a press that
  // starts after a short pause.
  const armedAt = performance.now() + PICK_DELAY;
  let pressed = null;
  const list = element('div', 'cards');
  offer.choices.forEach((choice, index) => {
    const details = cardDetails(choice);
    const card = element('button', 'card');
    card.style.animationDelay = `${index * 0.07}s`;
    if (!choice.affordable) {
      card.classList.add('poor');
      card.setAttribute('aria-disabled', 'true');
    }
    const body = element('span', 'body');
    if (details.rarity) {
      card.classList.add(details.rarity);
      const labels = element('span', 'labels');
      labels.append(rarityLabel(details.rarity), familyLabel(details.family));
      body.append(labels);
    }
    const tag = element('span', 'tag', details.tag);
    if (details.level) tag.append(levelPips(...details.level));
    body.append(element('b', '', choice.name), tag, element('small', '', choice.text));
    if (details.bane) body.append(element('small', 'bane', details.bane));
    for (const note of details.notes) body.append(element('span', 'note', note));
    card.append(icon(...details.art, offer.found ? 96 : 56), body);
    if (offer.found) card.append(element('span', 'take', TAKE[choice.kind]));
    if (choice.price) {
      const price = element('span', 'price');
      price.append(icon('ui', 'mote', 18), String(choice.price));
      card.append(price);
    }
    card.addEventListener('pointerdown', () => {
      pressed = performance.now() >= armedAt ? card : null;
    });
    card.addEventListener('click', (event) => {
      if (performance.now() < armedAt || (event.detail > 0 && pressed !== card)) return;
      if (!choice.affordable) {
        audio.play('nope');
        pulse(card);
        return;
      }
      resolve(index);
    });
    list.append(card);
  });
  sheet.append(list);

  const late = (index) => (event) => {
    if (performance.now() >= armedAt || event.detail === 0) resolve(index);
  };
  const others = element('div', 'others');
  if (offer.canReroll) {
    const again = button(`Draw again (${game.state.rerolls})`, 'btn ghost', late(-2));
    again.prepend(icon('ui', 'reroll', 20));
    others.append(again);
  }
  if (offer.canSkip) {
    const skip = button(skipLabel(offer), 'btn ghost', late(-1));
    if (offer.scrap) skip.prepend(icon('ui', 'scrap', 20));
    skip.dataset.escape = '';
    others.append(skip);
  }
  if (others.children.length) sheet.append(others);
  if (!opening) sheet.append(buildStrip());
  openOverlay(opening ? 'choice opening' : offer.found ? 'choice found' : 'choice', sheet);
}

// The current build, under the cards: tap an icon to read what it does.
function buildStrip() {
  const box = element('div', 'strip');
  const about = element('p', '', 'Tap to see what you carry.');
  const row = element('div', 'row');
  for (const item of buildList()) {
    const el = button('', 'chip-button', () => (about.textContent = `${item.name}: ${item.text}`));
    el.setAttribute('aria-label', item.name);
    el.append(icon(...item.art, 28));
    if (item.level > 1 && !item.weapon) el.append(element('em', '', String(item.level)));
    row.append(el);
  }
  box.append(row, about);
  return box;
}

// Everything the hero carries, weapons first and charms by family.
function buildList() {
  const { charms, sets, bargains } = game.state.hero;
  const families = Object.keys(FAMILIES);
  const place = (id) => families.indexOf(CHARMS[id].family);
  return [
    ...inHand().map((w) => ({
      weapon: true, art: weaponIcon(w), level: Math.min(3, w.level), max: 3, name: weaponName(w),
      text: WEAPONS[w.id].levels[w.level - 1].text, notes: weaponNotes(w.id, w.level),
    })),
    ...sets.map((id) => ({ art: ['family', id], name: `${FAMILIES[id].name} family`, text: FAMILIES[id].set })),
    ...bargains.map((id) => ({ art: ['bargain', id], name: BARGAINS[id].name, text: `${BARGAINS[id].boon} ${BARGAINS[id].bane}` })),
    ...Object.entries(charms).sort(([a], [b]) => place(a) - place(b)).map(([id, level]) => (
      { charm: id, art: ['charm', id], level, max: CHARMS[id].max, name: CHARMS[id].name, text: charmText(id, level) })),
  ];
}

function resolve(index) {
  const { state, offer } = game;
  const events = choose(state, index);
  // choose() refuses by changing nothing, which leaves the same menu open.
  if (state.offer === offer) return;
  if (offer.type === 'weapon') store.countRun();
  if (index >= 0) audio.play(offer.choices[index].price ? 'buy' : 'card');
  closeOverlay();
  game.offer = null;
  game.acc = 0;
  lastTime = performance.now();
  handle(events);
  syncHud();
  syncOffer();
}

// ---------------------------------------------------------------- pause

// Each thing to do, then how: by touch or mouse, and by keyboard.
const CONTROLS = [
  ['Move', 'Drag anywhere, or WASD or the arrows'],
  ['Attack', 'Your weapons do it on their own'],
  ['Dash', 'Orange button, a second finger, or Space'],
  ['Surge', 'Glowing button when full, or E, K or Shift'],
  ['Swap weapons', 'The Surge button on this screen, or Q'],
  ['Fly', 'Step on a whirly vent. With Wings, push into open sky'],
  ['Land', 'Let go over ground'],
  ['Gates', 'Walk into an open one'],
  ['Stalls', 'Walk up to one'],
  ['Cards', 'Tap one, or 1 to 4 then Enter'],
  ['Pause', 'Button at the top, Esc or P'],
  ['Resume', 'Resume, Esc or P'],
];

function controlsList() {
  const box = element('div', 'controls');
  const list = element('dl');
  for (const [name, how] of CONTROLS) list.append(element('dt', '', name), element('dd', '', how));
  box.append(element('h3', '', 'Controls'), list);
  return box;
}

function buildSummary() {
  const list = element('ul', 'summary');
  if (!game.state.hero.weapon) return list;
  for (const item of buildList()) {
    const row = element('li');
    const body = element('span');
    const name = element('b', '', item.name);
    if (item.max > 1) name.append(levelPips(item.level, item.max));
    if (item.charm) name.append(rarityLabel(CHARMS[item.charm].rarity), familyLabel(CHARMS[item.charm].family));
    body.append(name, element('small', '', item.text));
    for (const note of item.notes ?? []) body.append(element('span', 'note', note));
    row.append(icon(...item.art, 36), body);
    list.append(row);
  }
  return list;
}

function pause() {
  // A card menu already holds the game still.
  if (!game || game.paused || game.over || !overlay.hidden) return;
  game.paused = true;
  game.dash = false;
  game.surge = false;
  audio.wind(false);
  audio.music(null);
  showPause();
}

function resume() {
  closeOverlay();
  game.paused = false;
  game.acc = 0;
  lastTime = performance.now();
}

function showPause() {
  const { hero, tier, gentle } = game.state;
  const sheet = element('div', 'sheet');
  const go = button('Resume', 'btn primary', resume);
  go.dataset.escape = '';
  sheet.append(element('h2', '', 'Paused'));
  if (tier) sheet.append(element('p', '', `Headwind ${tier}: ${HEADWINDS[tier - 1].name}`));
  if (gentle) sheet.append(element('p', '', 'A kind wind: one more heart, and slower foes in the first sky, until you fell a keeper.'));
  sheet.append(go);
  if (hero.offhand) {
    const swapper = button(`Use ${weaponName(hero.offhand)} for your Surge`, 'btn', () => {
      swap();
      showPause();
    });
    swapper.prepend(icon('ui', 'swap', 22));
    sheet.append(swapper);
  }
  const sound = button('', 'btn', () => {
    store.toggleMuted();
    audio.sync();
    label();
  });
  const label = () => (sound.textContent = store.isMuted() ? 'Sound and buzz: off' : 'Sound and buzz: on');
  label();
  sheet.append(
    controlsList(),
    buildSummary(),
    sound,
    button('Restart run', 'btn', showRestart),
    button('Quit to home', 'btn ghost', leaveToHome),
  );
  openOverlay('dim', sheet);
}

function showRestart() {
  const sheet = element('div', 'sheet');
  const cancel = button('Keep playing this one', 'btn primary', showPause);
  cancel.dataset.escape = '';
  sheet.append(
    element('h2', '', 'Restart the run?'),
    element('p', '', game.mode === 'daily' ? 'You will start today’s islands again from the beginning.' : 'This build will be lost, and no feathers banked.'),
    cancel,
    button('Restart', 'btn', () => startGame(game.mode)),
  );
  openOverlay('dim', sheet);
}

// ---------------------------------------------------------------- end of a run

const CAUSES = { fall: 'The wind dropped you.', thorn: 'The thorns got you.', lightning: 'Lightning found you.', trap: 'A trap got you.' };

function showEnd() {
  const { state, mode, date, result } = game;
  const { won, depth, best, scored, killer, feathers, feats } = result;
  const { stats } = state;
  const sheet = element('div', `sheet end ${won ? 'won' : 'lost'}`);
  const foe = FOES[killer];

  sheet.append(element('h2', '', won ? 'The sky is yours!' : 'Swept away'));
  if (won) {
    const opens = !stats.tier && store.records().wins === 1 ? ' A headwind waits on the home screen, if you want it harder.' : '';
    sheet.append(element('p', '', `The last keeper has fallen and the light is back.${opens}`));
  } else {
    const line = element('p', 'cause');
    if (foe) line.append(icon('creature', killer, 40));
    line.append(foe ? `${foe.name} got you.` : CAUSES[killer] ?? 'The sky got you.');
    sheet.append(line);
  }
  const score = element('div', 'score');
  score.append(element('strong', '', number(state.score)), element('span', '', 'score'));
  if (best.score) score.append(element('em', 'flag', 'New best'));
  sheet.append(score);

  const earned = element('div', 'earned');
  const tally = element('p', 'tally');
  const count = element('b', '', '+0');
  tally.append(icon('ui', 'feather', 28), count, 'feathers');
  earned.append(tally);
  for (const id of feats) {
    const row = element('p', 'feat');
    row.append(icon('ui', 'check', 20), element('b', '', FEATS[id].name), element('span', '', FEATS[id].text), element('em', '', `+${FEATS[id].pay}`));
    earned.append(row);
  }
  if (state.gentle && stats.bosses) earned.append(element('p', '', 'Your first keeper! From now on the wind goes no easier on you.'));
  sheet.append(earned);
  countUp(count, feathers);
  if (feats.length) setTimeout(() => audio.play('feat'), 500);

  const facts = element('dl', 'facts');
  const fact = (name, value, flag) => {
    const box = element('div');
    box.append(element('dt', '', name), element('dd', '', value));
    if (flag) box.append(element('em', 'flag', flag));
    facts.append(box);
  };
  fact('Reached', depthName(depth), best.depth ? 'Furthest yet' : '');
  fact('Time', clock(stats.time));
  fact('Foes felled', number(stats.kills));
  fact('Best streak', `×${stats.streakBest}`);
  fact('Flow peak', FLOW.findLast((tier) => stats.flowPeak >= tier.from).name);
  fact('Perfect dodges', number(stats.perfects));
  fact('Over the edge', number(stats.shoves));
  fact('Hearts lost', number(stats.damage));
  if (stats.tier) fact('Headwind', String(stats.tier));
  sheet.append(facts);

  if (mode === 'daily') {
    const streak = store.dailyStreak();
    sheet.append(element('p', 'daily-note', scored
      ? `Daily ${date} recorded. ${streak} day streak.`
      : `Practice run. Today’s scored result is ${number(store.dailyResult(date).score)}. ${streak} day streak.`));
  }

  const home = button('Home', 'btn ghost', leaveToHome);
  home.dataset.escape = '';
  const actions = element('div', 'actions');
  actions.append(button('Play again', 'btn primary', () => startGame(mode)));
  if (Object.keys(UNLOCKS).some(canBuy)) {
    actions.append(button('Spend feathers', 'btn', () => {
      stopGame();
      closeOverlay();
      openNest();
    }));
  }
  actions.append(home);
  sheet.append(actions, element('h3', '', 'Your build'), buildSummary());

  if (won) {
    const sparks = element('div', 'sparks');
    sparks.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 40; i++) {
      const spark = element('i');
      spark.style.cssText = `left:${Math.random() * 100}%;animation-delay:${Math.random() * 3}s;--hue:${Math.floor(Math.random() * 360)}`;
      sparks.append(spark);
    }
    sheet.append(sparks);
  }
  openOverlay(won ? 'dim dawn' : 'dim dusk', sheet);
}

function countUp(el, total) {
  let n = 0;
  const tick = () => {
    if (!el.isConnected && n) return;
    n = Math.min(total, n + Math.max(1, Math.round(total / 24)));
    el.textContent = `+${n}`;
    audio.play('feather', n);
    if (n < total) setTimeout(tick, 45);
  };
  setTimeout(tick, 350);
}

showHome();
