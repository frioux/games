// Screens, menus, input and the game loop.
import { drawHeroScene, drawIcon } from './art.js';
import { createAudio } from './audio.js';
import { BOSSES, CHARMS, CREATURES, ISLANDS_PER_SKY, RARITIES, SKIES, WEAPONS } from './content.js';
import { choose, createRun, step, TICK } from './engine.js';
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

const audio = createAudio(store.isMuted);
const overlay = $('#overlay');
const canvas = $('#world');
const view = createView(canvas);

let game = null;
let frameId = 0;
let lastTime = 0;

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

// Wings describes each level separately; every other charm has one line.
const charmText = (id, level) => CHARMS[id].levels?.[level - 1] ?? CHARMS[id].text;
const weaponText = (id, level) => WEAPONS[id].levels[level - 1].text;
const depthOf = (state) => state.progress.sky * (ISLANDS_PER_SKY + 1) + state.progress.island + 1;

function depthName(depth) {
  const sky = Math.floor((depth - 1) / (ISLANDS_PER_SKY + 1));
  const island = (depth - 1) % (ISLANDS_PER_SKY + 1);
  return `${SKIES[sky].name}, ${island === ISLANDS_PER_SKY ? 'boss' : `island ${island + 1}`}`;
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
  $('#codex-status').textContent = `Found ${found} of ${total}`;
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
  audio.play('tap');
});

// The animated vignette on the home screen.
const scene = $('#hero-scene');
let sceneFrame = 0;

function drawScene(now) {
  if (!$('#home').classList.contains('active')) {
    sceneFrame = 0;
    return;
  }
  sceneFrame = requestAnimationFrame(drawScene);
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
$('#go-codex').addEventListener('click', () => {
  enter('codex');
  showCodex();
});
$('#codex-back').addEventListener('click', leaveToHome);

// ---------------------------------------------------------------- codex

function codexCount() {
  const { weapons, charms } = store.codex();
  return {
    found: weapons.filter((id) => WEAPONS[id]).length + charms.filter((id) => CHARMS[id]).length,
    total: Object.keys(WEAPONS).length + Object.keys(CHARMS).length,
  };
}

function showCodex() {
  const known = store.codex();
  const shelves = [['Weapons', 'weapon', WEAPONS, known.weapons], ['Charms', 'charm', CHARMS, known.charms]];
  $('#codex-scroll').replaceChildren(...shelves.flatMap(([title, kind, table, found]) => {
    const grid = element('div', 'shelf');
    for (const [id, entry] of Object.entries(table)) {
      const seen = found.includes(id);
      const tile = element('article', seen ? 'entry' : 'entry unknown');
      tile.append(icon(seen ? kind : 'ui', seen ? id : 'unknown', 52), element('b', '', seen ? entry.name : '?'));
      if (seen && entry.rarity) {
        tile.classList.add(entry.rarity);
        tile.append(rarityLabel(entry.rarity));
      }
      // Wings has no single line, so show what its first level does.
      if (seen) tile.append(element('small', '', entry.text ?? entry.levels[0]));
      else tile.setAttribute('aria-label', 'Not found yet');
      grid.append(tile);
    }
    return [element('h3', '', title), grid];
  }));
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
    mode, date, state: createRun({ seed, mode }),
    acc: 0, hitstop: 0, dash: false, paused: false, over: false, overWait: 0, offer: null,
    boomerangs: 0, moved: false, dashed: false, hud: {},
  };
  enter('game');
  showScreen('game');
  view.resize();
  view.reset(game.state);
  $('#banner').replaceChildren();
  $('#toasts').replaceChildren();
  showHint(!store.hinted());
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
  game = null;
}

const simulating = () => game && !game.paused && !game.over && (game.state.status === 'play' || game.state.status === 'cleared');

function frame(now) {
  frameId = requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.1, (now - lastTime) / 1000));
  lastTime = now;
  if (game.paused) return;
  const { state } = game;
  if (simulating()) advance(dt);
  view.draw(state, dt);
  audio.wind(simulating() && state.hero.flying);
  syncHud();
  syncOffer();
  if (game.over && game.overWait > 0) {
    game.overWait -= dt;
    if (game.overWait <= 0) showEnd();
  }
}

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
    const events = step(state, { ...moveVector(), dash: game.dash });
    game.dash = false;
    handle(events);
    if (!simulating() || game.hitstop > 0) {
      game.acc = 0;
      break;
    }
  }
  if (state.hero.moving) game.moved = true;
  checkCatch();
}

// The engine has no event for a boomerang coming home, so count the ones in the air.
function checkCatch() {
  const out = game.state.shots.filter((shot) => shot.kind === 'gullwing').length;
  if (out < game.boomerangs && game.state.hero.weapon?.id === 'gullwing' && game.state.status === 'play') audio.play('catch');
  game.boomerangs = out;
}

// Sound, haptics, banners, hit-stop and records for everything the engine reports.
const SHOT_SOUNDS = { sling: 'sling', gullwing: 'gullwing', storm: 'zap', blades: 'blade', gourd: 'gourd', lance: 'lance' };

function handle(events) {
  if (!events.length) return;
  const { state } = game;
  view.handle(events, state);
  for (const event of events) {
    switch (event.type) {
      case 'shoot':
        audio.play(SHOT_SOUNDS[event.weapon]);
        break;
      case 'hit':
        // Burning ticks all the time and would drown out real hits.
        if (event.source === 'tempest') audio.play('strike');
        else if (event.source !== 'burn') audio.play(event.crit ? 'crit' : 'hit');
        break;
      case 'enemyDie':
        audio.play(event.boss || event.elite ? 'bigdie' : 'die');
        if (event.boss || event.elite) game.hitstop = 0.07;
        break;
      case 'explode':
        audio.play(event.kind === 'strike' ? 'strike' : 'burst');
        break;
      case 'heroHurt':
        audio.play('hurt');
        audio.buzz([40, 30, 60]);
        game.hitstop = 0.055;
        pulse($('#hearts'));
        break;
      case 'heroBlock':
        audio.play('aegis');
        toast('charm', 'aegis', 'Aegis popped');
        break;
      case 'revive':
        audio.play('revive');
        audio.buzz([60, 40, 60, 40, 200]);
        game.hitstop = 0.3;
        pulse($('#hearts'));
        banner('Phoenix Feather', 'You rise again', 'gold');
        break;
      case 'heal':
        audio.play('heart');
        break;
      case 'dash':
        audio.play('dash');
        game.dashed = true;
        break;
      case 'liftoff':
        audio.play(event.source === 'vent' ? 'vent' : 'liftoff');
        break;
      case 'land':
        audio.play('land');
        break;
      case 'sweptBack':
        audio.play('fell');
        break;
      case 'pickup':
        audio.play(event.kind);
        if (event.kind === 'heart') toast('ui', 'heart', 'Heart found');
        if (event.kind === 'chest') toast('shop', 'charm', event.value > 1 ? 'Lucky chest!' : 'Treasure chest!');
        break;
      case 'telegraph':
        audio.play('warn');
        break;
      case 'spawnWarn':
        audio.play('spawn');
        break;
      case 'wake':
        audio.play('wake');
        break;
      case 'waveStart':
        audio.play('wave');
        banner(`Wave ${event.wave} of ${event.waves}`);
        break;
      case 'cleared':
        audio.play('cleared');
        announceClear();
        break;
      case 'gate':
        audio.play('gate');
        break;
      case 'island':
        announceIsland(event);
        break;
      case 'bossPhase':
        audio.play('phase');
        banner(`${BOSSES[event.kind].name} is enraged`, '', 'danger');
        break;
      case 'offer':
        audio.play(event.offer.found && event.offer.choices[0].rarity === 'legendary' ? 'legend' : 'card');
        break;
      case 'pick':
        remember(event);
        break;
      case 'dead':
        audio.play('death');
        audio.buzz([80, 60, 160]);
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
  const { progress } = game.state;
  banner('Island cleared', 'Walk into a gate', 'good');
  if (progress.reward === 'feast') toast('reward', 'feast', 'Feast! Two hearts and 15 motes');
  if (progress.reward === 'elite') toast('ui', 'mote', 'Elite bounty: 25 motes');
}

function announceIsland(event) {
  const sky = SKIES[event.sky];
  if (event.boss) {
    audio.play('boss');
    banner(BOSSES[event.boss].name, BOSSES[event.boss].text, 'danger');
  } else if (event.island === 0) banner(sky.name, sky.text, 'sky');
  else if (event.reward === 'peddler') banner('The Peddler', 'Spend your motes, then take a gate', 'good');
  else if (event.reward === 'elite') banner('Elite island', 'Something big is here', 'danger');
  // The bubble comes back by itself on each island, which is easy to miss.
  if (game.state.hero.charms.aegis && (event.sky || event.island)) toast('charm', 'aegis', 'Aegis recharged');
}

function remember({ kind, id }) {
  if (kind === 'charm') store.discover('charms', id);
  else if (kind === 'weapon' || kind === 'upgrade') store.discover('weapons', id);
}

function finish(killer) {
  const { state, mode, date } = game;
  const won = state.status === 'won';
  const depth = depthOf(state);
  const scored = mode === 'daily' && !store.dailyResult(date);
  const best = store.recordRun({ score: state.score, depth, won });
  if (scored) store.recordDaily(date, { score: state.score, depth, won });
  game.over = true;
  // A moment to see what happened before the summary covers it.
  game.overWait = 1.1;
  game.result = { won, depth, best, scored, killer };
  releaseStick();
}

// ---------------------------------------------------------------- HUD

const hud = {
  hearts: $('#hearts'), motes: $('#motes'), sky: $('#sky-name'), pips: $('#pips'), wave: $('#wave'),
  boss: $('#boss'), build: $('#build'), dash: $('#dash'),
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
  const { hero, progress } = state;
  // Before the weapon is chosen there is nothing to steer, so only the pause button shows.
  $('#game').classList.toggle('picking', !state.map);

  changed('hearts', `${hero.hp}/${hero.maxHp}`, () => {
    const size = hero.maxHp > 5 ? 22 : 28;
    const full = (i) => (i < hero.hp ? 'heart' : 'heartEmpty');
    hud.hearts.replaceChildren(...Array.from({ length: hero.maxHp }, (_, i) => icon('ui', full(i), size)));
    hud.hearts.setAttribute('aria-label', `${hero.hp} of ${hero.maxHp} hearts`);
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

  const boss = state.enemies.find((enemy) => enemy.boss);
  let wave = '';
  if (state.status === 'cleared') wave = state.map?.type === 'peddler' ? 'Shop open' : 'Pick a gate';
  else if (!boss && progress.wave && progress.left) wave = `${progress.left} left`;
  changed('wave', wave, () => (hud.wave.textContent = wave));

  changed('boss', boss ? `${boss.kind}/${Math.ceil((boss.hp / boss.maxHp) * 200)}` : '', () => {
    hud.boss.hidden = !boss;
    if (!boss) return;
    hud.boss.firstElementChild.textContent = BOSSES[boss.kind].name;
    hud.boss.querySelector('i').style.width = `${Math.max(0, boss.hp / boss.maxHp) * 100}%`;
  });

  const build = `${hero.weapon?.id}${hero.weapon?.level}|${Object.entries(hero.charms).join()}`;
  changed('build', build, () => {
    if (!hero.weapon) return hud.build.replaceChildren();
    const weapon = element('span', 'slot weapon');
    weapon.append(icon('weapon', hero.weapon.id, 36), levelPips(hero.weapon.level, 3));
    hud.build.replaceChildren(weapon, ...Object.entries(hero.charms).map(([id, level]) => {
      const slot = element('span', 'slot');
      slot.append(icon('charm', id, 26));
      if (level > 1) slot.append(element('em', '', String(level)));
      return slot;
    }));
  });

  changed('dash', `${hero.dashCharges}/${hero.dashMax}/${Math.round(hero.dashRecharge * 40)}`, () => {
    hud.dash.style.setProperty('--charge', hero.dashCharges >= hero.dashMax ? 1 : hero.dashRecharge);
    hud.dash.classList.toggle('empty', hero.dashCharges === 0);
    hud.dash.lastElementChild.replaceChildren(
      ...(hero.dashMax > 1 ? Array.from({ length: hero.dashMax }, (_, i) => element('i', i < hero.dashCharges ? 'on' : '')) : []),
    );
    hud.dash.setAttribute('aria-label', `Dash, ${hero.dashCharges} of ${hero.dashMax} ready`);
  });

  if (!$('#hint').hidden && game.moved && game.dashed) {
    store.setHinted();
    $('#hint').classList.add('done');
    game.hud.hintTimer = setTimeout(() => ($('#hint').hidden = true), 900);
  }
}

function showHint(show) {
  const hint = $('#hint');
  hint.hidden = !show;
  hint.classList.remove('done');
  hint.textContent = touchFirst
    ? 'Drag to move. Tap with a second finger, or the button, to dash. You attack on your own.'
    : 'Move with WASD or arrows. Space dashes. You attack on your own.';
}

function pulse(el) {
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}

// One banner at a time: the newest news wins.
function banner(title, text = '', kind = '') {
  const el = element('div', `banner ${kind}`);
  el.append(element('b', '', title));
  if (text) el.append(element('small', '', text));
  el.addEventListener('animationend', () => el.remove());
  $('#banner').replaceChildren(el);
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

// pointerdown, not click: a second finger does not produce a click while the first is down.
$('#dash').addEventListener('pointerdown', (event) => {
  event.preventDefault();
  pressDash();
});
// A keyboard activation is a click with no pointer behind it.
$('#dash').addEventListener('click', (event) => {
  if (event.detail === 0) pressDash();
});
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
    if (event.key === 'Escape' && $('#codex').classList.contains('active')) leaveToHome();
    return;
  }
  if (event.code === 'Escape' || event.code === 'KeyP') {
    pause();
  } else if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) pressDash();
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
  if (target && !target.matches('.card, #dash, #mute')) audio.play('tap');
});

// ---------------------------------------------------------------- offer cards

// What the button on a lone find says.
const TAKE = { charm: 'Take it', weapon: 'Swap to this', upgrade: 'Sharpen' };

// Shows the menu the engine is waiting on, once.
function syncOffer() {
  const { state } = game;
  if (game.paused || game.over || !state.offer || game.offer === state.offer) return;
  game.offer = state.offer;
  game.dash = false;
  showOffer(state.offer);
}

function cardDetails(choice) {
  const { kind, id, level } = choice;
  const hero = game.state.hero;
  if (kind === 'charm') {
    const { max } = CHARMS[id];
    const note = level > 1 ? `${CHARMS[id].name} ${level} of ${max}` : max > 1 ? `New, up to ${max}` : 'New';
    return { art: ['charm', id], tag: note, level: max > 1 ? [level, max] : null, rarity: choice.rarity };
  }
  if (kind === 'weapon') {
    const tag = game.offer.type === 'weapon' ? 'Weapon' : `Swap, level ${level}`;
    return { art: ['weapon', id], tag, level: [level, 3] };
  }
  if (kind === 'upgrade') return { art: ['weapon', id], tag: `Upgrade to level ${level}`, level: [level, 3] };
  if (kind === 'hone') {
    const next = Math.min(3, hero.weapon.level + 1);
    return { art: ['shop', 'hone'], tag: `Upgrade to level ${next}`, level: [next, 3] };
  }
  return { art: ['shop', 'heart'], tag: `You have ${hero.hp} of ${hero.maxHp} hearts` };
}

function showOffer(offer) {
  const sheet = element('div', offer.found ? 'sheet offer found' : 'sheet offer');
  const opening = offer.type === 'weapon';
  const head = element('header');
  head.append(element('h2', '', offer.type === 'shop' ? 'The Peddler' : offer.title));
  if (opening) head.append(element('p', '', 'The kite is packed. What will you carry?'));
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
    const tag = element('span', 'tag', details.tag);
    if (details.level) tag.append(levelPips(...details.level));
    if (details.rarity) {
      card.classList.add(details.rarity);
      body.append(rarityLabel(details.rarity));
    }
    body.append(element('b', '', choice.name), tag, element('small', '', choice.text));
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

  if (offer.canSkip) {
    const skip = button(offer.type === 'shop' ? 'Leave' : 'Keep my weapon as it is', 'btn ghost', (event) => {
      if (performance.now() >= armedAt || event.detail === 0) resolve(-1);
    });
    skip.dataset.escape = '';
    sheet.append(skip);
  }
  if (!opening) sheet.append(buildStrip());
  openOverlay(opening ? 'choice opening' : offer.found ? 'choice found' : 'choice', sheet);
}

// The current build, under the cards: tap an icon to read what it does.
function buildStrip() {
  const { weapon, charms } = game.state.hero;
  const box = element('div', 'strip');
  const about = element('p', '', 'Tap to see what you carry.');
  const row = element('div', 'row');
  for (const item of buildList(weapon, charms)) {
    const el = button('', 'chip-button', () => (about.textContent = `${item.name}: ${item.text}`));
    el.setAttribute('aria-label', item.name);
    el.append(icon(item.kind, item.id, 28));
    if (item.kind === 'charm' && item.level > 1) el.append(element('em', '', String(item.level)));
    row.append(el);
  }
  box.append(row, about);
  return box;
}

function buildList(weapon, charms) {
  return [
    { kind: 'weapon', id: weapon.id, level: weapon.level, max: 3, name: WEAPONS[weapon.id].name, text: weaponText(weapon.id, weapon.level) },
    ...Object.entries(charms).map(([id, level]) => (
      { kind: 'charm', id, level, max: CHARMS[id].max, name: CHARMS[id].name, text: charmText(id, level) })),
  ];
}

function resolve(index) {
  const { state, offer } = game;
  const events = choose(state, index);
  // choose() refuses by changing nothing, which leaves the same menu open.
  if (state.offer === offer) return;
  if (offer.type === 'weapon') store.countRun();
  if (index >= 0) audio.play(offer.choices[index].price && !state.offer ? 'buy' : 'card');
  closeOverlay();
  game.offer = null;
  game.acc = 0;
  lastTime = performance.now();
  handle(events);
  syncHud();
  syncOffer();
}

// ---------------------------------------------------------------- pause

function buildSummary() {
  const { weapon, charms } = game.state.hero;
  const list = element('ul', 'summary');
  if (!weapon) return list;
  for (const item of buildList(weapon, charms)) {
    const row = element('li');
    const body = element('span');
    const name = element('b', '', item.name);
    if (item.max > 1) name.append(levelPips(item.level, item.max));
    if (item.kind === 'charm') name.append(rarityLabel(CHARMS[item.id].rarity));
    body.append(name, element('small', '', item.text));
    row.append(icon(item.kind, item.id, 36), body);
    list.append(row);
  }
  return list;
}

function pause() {
  // A card menu already holds the game still.
  if (!game || game.paused || game.over || !overlay.hidden) return;
  game.paused = true;
  game.dash = false;
  audio.wind(false);
  showPause();
}

function resume() {
  closeOverlay();
  game.paused = false;
  game.acc = 0;
  lastTime = performance.now();
}

function showPause() {
  const sheet = element('div', 'sheet');
  const go = button('Resume', 'btn primary', resume);
  go.dataset.escape = '';
  const sound = button('', 'btn', () => {
    store.toggleMuted();
    label();
  });
  const label = () => (sound.textContent = store.isMuted() ? 'Sound and buzz: off' : 'Sound and buzz: on');
  label();
  sheet.append(
    element('h2', '', 'Paused'),
    go,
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
    element('p', '', game.mode === 'daily' ? 'You will start today’s islands again from the beginning.' : 'This build will be lost.'),
    cancel,
    button('Restart', 'btn', () => startGame(game.mode)),
  );
  openOverlay('dim', sheet);
}

// ---------------------------------------------------------------- end of a run

function showEnd() {
  const { state, mode, date, result } = game;
  const { won, depth, best, scored, killer } = result;
  const sheet = element('div', `sheet end ${won ? 'won' : 'lost'}`);
  const foe = BOSSES[killer] ?? CREATURES[killer];
  const cause = foe ? `${foe.name} got you.` : killer === 'fall' ? 'The wind dropped you.' : 'The thorns got you.';

  sheet.append(element('h2', '', won ? 'The sky is yours!' : 'Swept away'));
  if (won) sheet.append(element('p', '', 'The Eclipse Crown has fallen and the light is back.'));
  else {
    const line = element('p', 'cause');
    if (foe) line.append(icon('creature', killer, 40));
    line.append(cause);
    sheet.append(line);
  }
  const score = element('div', 'score');
  score.append(element('strong', '', number(state.score)), element('span', '', 'score'));
  if (best.score) score.append(element('em', 'flag', 'New best'));
  sheet.append(score);

  const facts = element('dl', 'facts');
  const fact = (name, value, flag) => {
    const box = element('div');
    box.append(element('dt', '', name), element('dd', '', value));
    if (flag) box.append(element('em', 'flag', flag));
    facts.append(box);
  };
  fact('Reached', depthName(depth), best.depth ? 'Furthest yet' : '');
  fact('Foes felled', number(state.stats.kills));
  fact('Time', clock(state.stats.time));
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
  actions.append(button('Play again', 'btn primary', () => startGame(mode)), home);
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

showHome();
