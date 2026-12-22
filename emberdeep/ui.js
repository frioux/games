// Screens, routing and the game session.
import { createArt } from './art.js';
import { act, BOONS, createState, legalActions, pathStep } from './engine.js';
import { FLOORS, descentFloor, nextFloor, runScore, startRun } from './gen.js';
import { TRIAL_COUNT, trialLevel, trialStars } from './levels.js';
import { createView } from './view.js';
import { reducedMotion } from './fx.js';
import { createAudio } from './audio.js';
import * as store from './storage.js';

const $ = (selector) => document.querySelector(selector);
const number = (value) => value.toLocaleString('en-US');
const cleanSeed = (text) => text.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24);
const newSeed = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');
const dailySeed = (date) => `daily-${date}`;

const ITEMS = ['potion', 'bomb', 'knife', 'blink', 'frost'];
const ITEM_NAMES = { potion: 'Potion', bomb: 'Bomb', knife: 'Knife', blink: 'Blink', frost: 'Frost' };
const AIMED = ['bomb', 'knife', 'blink'];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const LETTERS = ['u', 'r', 'd', 'l'];
const CODES = { potion: 'P', bomb: 'B', knife: 'K', blink: 'J', frost: 'F' };
const KILLERS = {
  slime: ['A slime got you.', 'slime'], bat: ['A bat got you.', 'bat'], skeleton: ['A skeleton cut you down.', 'skeleton'],
  archer: ['An archer found the mark.', 'archer'], ram: ['A ram ran you over.', 'ram'], wisp: ['A wisp snuffed you out.', 'wisp'],
  mimic: ['That was no chest.', 'mimic'], king: ['The Cinder King struck you down.', 'king'], slam: ['The Cinder King struck you down.', 'king'],
  blast: ['Caught in the blast.', 'spark'], spikes: ['Skewered on the spikes.', null],
};

const art = createArt();
const audio = createAudio(store.isMuted);
const overlay = $('#overlay');
let game = null;

const view = createView({ canvas: $('#board'), art, onSwipe: swipe, onTap: tap, onPress: press });

for (const el of document.querySelectorAll('[data-icon]')) el.append(art.icon(el.dataset.icon, el.closest('.counter') ? 26 : 46));

const SPEAKER = '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>';
const SOUND_ICON = `<svg viewBox="0 0 24 24">${SPEAKER}<path d="M16 8.5q3 3.5 0 7M18.5 6q5 6 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const MUTED_ICON = `<svg viewBox="0 0 24 24">${SPEAKER}<path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const MAP_ICON = '<svg viewBox="0 0 24 24"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const LOCK_ICON = '<svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="4" y="10" width="16" height="12" rx="3" fill="currentColor"/></svg>';

// ---------------------------------------------------------------- routing

const urlFor = (hash) => location.pathname + location.search + hash;

function go(hash, replace = false) {
  if (replace) history.replaceState(history.state, '', urlFor(hash));
  else history.pushState({ prev: location.hash }, '', urlFor(hash));
  route();
}

// Step back if the previous entry is where we want to be, so the back button stays sensible.
function back(hash) {
  if (history.state?.prev === hash) history.back();
  else go(hash, true);
}

function route() {
  closeOverlay();
  stopGame();
  const hash = location.hash;
  const trial = /^#trial=(\d+)$/.exec(hash);
  const seed = /^#seed=(.+)$/.exec(hash);
  if (trial) {
    const n = Number(trial[1]);
    if (n >= 1 && n <= unlockedTrial()) return startGame({ mode: 'trial', n });
    return go('#trials', true);
  }
  if (seed && cleanSeed(seed[1])) return startGame({ mode: 'seed', seed: cleanSeed(seed[1]) });
  if (hash === '#descent') return startGame({ mode: 'descent' });
  if (hash === '#daily') return startGame({ mode: 'daily', date: store.localDate() });
  if (hash === '#trials') return showSelect();
  return showHome();
}

function showScreen(id) {
  for (const screen of document.querySelectorAll('.screen')) {
    const active = screen.id === id;
    screen.classList.toggle('active', active);
    screen.inert = !active;
  }
  if (id !== 'game') setBiome('crypt');
  if (id === 'home') animateHome();
}

function setBiome(biome) {
  const colors = { crypt: ['#0d0c1d', '#211d42'], cavern: ['#06151a', '#0f3136'], ember: ['#140809', '#361318'] }[biome];
  document.documentElement.style.setProperty('--page', colors[0]);
  document.documentElement.style.setProperty('--page-top', colors[1]);
  $('meta[name="theme-color"]').content = colors[0];
}

// ---------------------------------------------------------------- home

const totalStars = () => Array.from({ length: TRIAL_COUNT }, (_, i) => store.trialBest(i + 1)?.stars ?? 0).reduce((a, b) => a + b, 0);

function unlockedTrial() {
  let n = 1;
  while (n < TRIAL_COUNT && store.trialBest(n)) n++;
  return n;
}

function showHome() {
  $('#trials-status').textContent = `${totalStars()} / ${TRIAL_COUNT * 3} stars`;
  const run = store.savedRun('descent');
  const record = [store.bestScore() ? `Best ${number(store.bestScore())}` : '', store.wins() ? `${store.wins()} ${store.wins() === 1 ? 'win' : 'wins'}` : ''].filter(Boolean).join(' · ');
  $('#descent-status').textContent = run ? `Continue · floor ${run.depth} of ${FLOORS}` : record || `${FLOORS} floors down to the Cinder King`;
  const today = store.localDate();
  const result = store.dailyResult(today);
  const saved = store.savedRun('daily');
  const parts = [result ? `Today ${number(result.score)}` : saved?.date === today ? `Continue · floor ${saved.depth}` : 'One scored run a day'];
  const streak = store.dailyStreak();
  if (streak) parts.push(`${streak}-day streak`);
  $('#daily-status').textContent = parts.join(' · ');
  paintMute();
  showScreen('home');
}

function paintMute() {
  const button = $('#mute');
  button.innerHTML = store.isMuted() ? MUTED_ICON : SOUND_ICON;
  button.setAttribute('aria-label', store.isMuted() ? 'Turn sound on' : 'Turn sound off');
}

$('#mute').addEventListener('click', () => {
  store.toggleMuted();
  paintMute();
  audio.play('tap');
});
$('#go-trials').addEventListener('click', () => go('#trials'));
$('#go-descent').addEventListener('click', () => (store.savedRun('descent') ? showContinueSheet() : go('#descent')));
$('#go-daily').addEventListener('click', () => go('#daily'));
$('#go-seed').addEventListener('click', showSeedSheet);
document.addEventListener('click', (event) => {
  if (event.target.closest('button, a')) audio.play('tap');
});

function showContinueSheet() {
  const run = store.savedRun('descent');
  openOverlay(
    `<h2>Descent</h2>
     <p>You are on floor ${run.depth} of ${FLOORS}.</p>
     <button class="btn primary" data-action="resume">Continue</button>
     <button class="btn" data-action="fresh">Abandon and start anew</button>
     <button class="btn ghost" data-action="close">Cancel</button>`,
    {
      resume: () => go('#descent'),
      fresh: () => {
        store.clearRun('descent');
        go('#descent');
      },
      close: closeOverlay,
    },
  );
}

function showSeedSheet() {
  openOverlay(
    `<h2>Seeded run</h2>
     <p>The same seed always digs the same dungeon. Share the link to race a friend.</p>
     <form class="seed-form">
       <input name="seed" placeholder="type a seed" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go">
       <button class="btn primary">Play</button>
     </form>
     <button class="btn" data-action="surprise">Surprise me</button>
     <button class="btn ghost" data-action="close">Cancel</button>`,
    { surprise: () => go(`#seed=${newSeed()}`), close: closeOverlay },
  );
  overlay.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault();
    const seed = cleanSeed(event.target.elements.seed.value);
    if (seed) go(`#seed=${seed}`);
    else event.target.elements.seed.focus();
  });
}

// The little vignette on the home screen.
const scene = $('#hero-scene');
let sceneFrame = 0;

function drawHomeScene(now) {
  if (!$('#home').classList.contains('active')) {
    sceneFrame = 0;
    return;
  }
  sceneFrame = requestAnimationFrame(drawHomeScene);
  const { width: w, height: h } = scene.getBoundingClientRect();
  if (!w || !h) return;
  const dpr = window.devicePixelRatio || 1;
  if (scene.width !== Math.round(w * dpr) || scene.height !== Math.round(h * dpr)) {
    scene.width = Math.round(w * dpr);
    scene.height = Math.round(h * dpr);
  }
  const c = scene.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const t = now / 1000;
  const s = Math.round(Math.min(64, h / 4));
  const cols = Math.ceil(w / s / 2) * 2 + 1;
  const left = Math.round((w - cols * s) / 2);
  const mid = (cols - 1) / 2;
  const rows = Math.ceil(h / s);
  const top = h - rows * s;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const wall = y === 0 || (y === 1 && Math.abs(x - mid) >= 2);
      const kind = !wall ? 'floor' : y === 1 && Math.abs(x - mid) === 2 ? 'torch' : 'wall';
      const below = y === 0 && Math.abs(x - mid) >= 2;
      art.tile(c, kind, left + x * s, top + y * s, s, {
        biome: 'crypt', variant: (x * 7 + y * 3) % 13, t,
        walls: { n: y <= 1, s: below, e: wall, w: wall },
      });
    }
  }
  const cx = w / 2;
  const cy = h * 0.66;
  const big = Math.min(h * 0.55, 150);
  for (const [kind, side, row] of [['gem', -1.9, 0.1], ['chest', 2.1, -0.12], ['potion', 1.35, 0.36]]) {
    art.item(c, kind, cx + side * s - s / 2, cy + row * big - s / 2, s, { t, seed: side });
  }
  art.entity(c, 'slime', cx - 2.9 * s, cy - s * 0.8, s, { t, seed: 3 });
  art.entity(c, 'hero', cx - big * 0.6, cy - big * 0.6, big, { t });

  // Fade to nothing inside every edge, so the vignette has no border.
  c.save();
  c.globalCompositeOperation = 'destination-in';
  c.translate(w / 2, h / 2);
  c.scale(w / 2, h / 2);
  const fade = c.createRadialGradient(0, 0, 0.25, 0, 0, 1);
  fade.addColorStop(0, '#000');
  fade.addColorStop(0.55, 'rgba(0,0,0,0.85)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fade;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
  // Kept inside the canvas, or its edge would show as a line.
  art.glow(c, cx + big * 0.14, cy, (h - cy) * 0.98, t, '#ff9d3c', 1.4);
  for (const side of [-2, 2]) art.glow(c, cx + side * s, top + 1.6 * s, s * 1.5, t + side, '#ff8a2a', 0.8);
  // Something watches from the dark.
  if (t % 5 < 4.4) {
    for (const [ex, ey] of [[w * 0.86, h * 0.42], [w * 0.1, h * 0.8]]) {
      c.fillStyle = '#ffcf5c';
      c.beginPath();
      c.ellipse(ex, ey, 2.6, 3.4, 0, 0, Math.PI * 2);
      c.ellipse(ex + 11, ey, 2.6, 3.4, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
}

function animateHome() {
  if (!sceneFrame) sceneFrame = requestAnimationFrame(drawHomeScene);
}

// ---------------------------------------------------------------- trial select

const path = $('#path');

function showSelect() {
  const unlocked = unlockedTrial();
  path.textContent = '';
  for (let n = 1; n <= TRIAL_COUNT; n++) {
    const line = Math.floor((n - 1) / 3);
    const level = trialLevel(n);
    const best = store.trialBest(n);
    const locked = n > unlocked;
    const button = document.createElement('button');
    button.className = `node ${level.biome}${locked ? ' locked' : ''}${n === unlocked && !best ? ' current' : ''}`;
    button.disabled = locked;
    button.style.gridRow = line + 1;
    // The path snakes: left to right, then right to left.
    button.style.gridColumn = (line % 2 ? 2 - ((n - 1) % 3) : (n - 1) % 3) + 1;
    const marks = [0, 1, 2].map((i) => `<i class="${i < (best?.stars ?? 0) ? 'on' : ''}">★</i>`).join('');
    button.innerHTML = `<b>${n}</b>${locked ? LOCK_ICON : `<span class="mini">${marks}</span>`}`;
    button.setAttribute('aria-label', locked ? `Trial ${n}, locked` : `Trial ${n}, ${level.name}`);
    button.addEventListener('click', () => go(`#trial=${n}`));
    path.append(button);
  }
  $('#star-total').textContent = `★ ${totalStars()}/${TRIAL_COUNT * 3}`;
  showScreen('select');
  drawTrail();
  const current = path.querySelector('.current');
  const scroller = $('#path-scroll');
  scroller.scrollTop = current ? current.offsetTop - scroller.clientHeight / 2 : 0;
}

// A dotted trail joining the nodes, drawn once they are laid out.
function drawTrail() {
  path.querySelector(':scope > svg')?.remove();
  const points = [...path.querySelectorAll('.node')].map((n) => `${n.offsetLeft + n.offsetWidth / 2},${n.offsetTop + n.offsetHeight / 2}`);
  path.insertAdjacentHTML('afterbegin', `<svg width="${path.clientWidth}" height="${path.scrollHeight}"><polyline points="${points.join(' ')}" fill="none" stroke="rgba(255,190,100,0.45)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 14"/></svg>`);
}
window.addEventListener('resize', () => {
  if ($('#select').classList.contains('active')) drawTrail();
});
$('#select-back').addEventListener('click', () => back(''));

// ---------------------------------------------------------------- saved runs

const tokenOf = (a) => {
  if (a.type === 'boon') return `+${a.id}`;
  if (a.type === 'wait') return '.';
  const dir = a.dx === undefined ? '' : LETTERS[DIRS.findIndex(([x, y]) => x === a.dx && y === a.dy)];
  return a.type === 'move' ? dir : `${CODES[a.item]}${dir}`;
};

function actionOf(token) {
  if (token.startsWith('+')) return { type: 'boon', id: token.slice(1) };
  if (token === '.') return { type: 'wait' };
  const dir = (letter) => {
    const [dx, dy] = DIRS[LETTERS.indexOf(letter)];
    return { dx, dy };
  };
  if (LETTERS.includes(token)) return { type: 'move', ...dir(token) };
  const item = ITEMS.find((i) => CODES[i] === token[0]);
  return { type: 'use', item, ...(token[1] && dir(token[1])) };
}

const isLegal = (state, action) => legalActions(state).some((a) => tokenOf(a) === tokenOf(action));

// Rebuilds a run by playing its log again. Null if the log no longer fits the game.
function replay(seed, log) {
  try {
    let state = startRun(seed);
    for (const token of log ? log.split(' ') : []) {
      if (state.status === 'floorDone') state = nextFloor(state);
      const action = actionOf(token);
      if (!isLegal(state, action)) return null;
      act(state, action);
    }
    return state.status === 'dead' || state.status === 'won' ? null : state;
  } catch {
    return null;
  }
}

function saveSession(session) {
  if (session.mode === 'trial') return;
  store.saveRun(session.mode, { seed: session.seed, date: session.date, depth: session.state.run.depth, log: session.log.join(' ') });
}

// ---------------------------------------------------------------- game session

function openSession({ mode, n, seed, date }) {
  if (mode === 'trial') return { mode, n, state: createState(trialLevel(n)), log: [] };
  const saved = store.savedRun(mode);
  const fits = saved && (mode === 'descent' || (mode === 'daily' ? saved.date === date : saved.seed === seed));
  const restored = fits ? replay(saved.seed, saved.log) : null;
  if (restored) return { mode, seed: saved.seed, date, state: restored, log: saved.log ? saved.log.split(' ') : [] };
  const fresh = seed ?? (mode === 'daily' ? dailySeed(date) : newSeed());
  return { mode, seed: fresh, date, state: startRun(fresh), log: [] };
}

function stopGame() {
  if (!game) return;
  clearTimeout(game.travelTimer);
  game = null;
  view.stop();
  $('#flyers').textContent = '';
}

function startGame(params) {
  stopGame();
  closeOverlay();
  const session = { ...openSession(params), params, hash: location.hash, busy: false, buffered: null, armed: null, travel: null, travelTimer: 0, moves: 0 };
  game = session;
  saveSession(session);
  showScreen('game');
  showFloor(session);
}

function showFloor(session) {
  const { state, mode } = session;
  setBiome(state.biome);
  if (mode === 'trial') {
    $('#title').textContent = state.name;
    $('#subtitle').textContent = `Trial ${session.n} · par ${state.par}`;
  } else {
    $('#title').textContent = state.name;
    const label = mode === 'daily' ? (store.dailyResult(session.date) ? 'Daily practice' : 'Daily') : mode === 'seed' ? `Seed ${session.seed}` : 'Descent';
    $('#subtitle').textContent = `${label} · floor ${state.run.depth} of ${FLOORS}`;
  }
  const map = $('#map');
  map.hidden = mode === 'trial';
  $('#map-space').hidden = mode !== 'trial';
  map.innerHTML = MAP_ICON;
  map.setAttribute('aria-pressed', store.minimapOn());
  view.start();
  view.load(state);
  view.setMinimap(store.minimapOn() && mode !== 'trial');
  $('#hearts').textContent = '';
  syncHud(session);
  hideToast();
  if (state.tip && !session.log.length) showToast(state.tip, true);
  else if (mode !== 'trial' && !session.log.length && state.run.depth === 1) showToast('Swipe to step. Walk into foes to strike. Find the glowing stairs.', true);
  if (state.status === 'choosing') showBoons(session);
  else if (state.status === 'floorDone') showFloorCleared(session);
}

function showToast(text, isTip = false) {
  const toast = $('#toast');
  toast.textContent = text;
  toast.dataset.tip = isTip;
  toast.hidden = false;
  clearTimeout(toast.timer);
  if (!isTip) toast.timer = setTimeout(hideToast, 2600);
}
function hideToast() {
  $('#toast').hidden = true;
}
$('#toast').addEventListener('click', hideToast);

// ---------------------------------------------------------------- HUD

function setHearts(hp, maxHp, shield) {
  const box = $('#hearts');
  const px = maxHp > 8 ? 22 : maxHp > 6 ? 26 : 32;
  const signature = `${maxHp}|${shield}`;
  if (box.dataset.signature !== signature || !box.firstChild) {
    box.dataset.signature = signature;
    box.textContent = '';
    for (let i = 0; i < maxHp; i++) box.append(art.icon('heart', px));
    if (shield) box.append(art.icon('aegis', px));
    box.dataset.hp = hp;
  }
  const before = Number(box.dataset.hp);
  [...box.children].slice(0, maxHp).forEach((heart, i) => {
    heart.classList.toggle('empty', i >= hp);
    if (!reducedMotion() && i >= Math.min(before, hp) && i < Math.max(before, hp)) {
      heart.classList.remove('pop');
      void heart.offsetWidth;
      heart.classList.add('pop');
    }
  });
  box.dataset.hp = hp;
  box.setAttribute('aria-label', `${hp} of ${maxHp} hearts`);
}

function setCounter(id, value) {
  const el = $(`#${id} b`);
  if (el.textContent === String(value)) return;
  el.textContent = value;
  if (!reducedMotion()) el.parentElement.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], 240);
}

const gemText = ({ state, mode }) => (mode === 'trial' ? `${state.gemsGot}/${state.gemsTotal}` : number(state.run.gems + state.gems));

function syncHud(session) {
  const { state, mode } = session;
  const { hero } = state;
  setHearts(hero.hp, hero.maxHp, hero.shield);
  setCounter('gems', gemText(session));
  setCounter('keys', hero.keys);
  $('#keys').hidden = !hero.keys;
  $('#turns').hidden = mode !== 'trial';
  setCounter('turns', state.turns);
  $('#turns').classList.toggle('over', mode === 'trial' && state.turns > state.par);
  syncItems(session);
  syncBoons(session);
}

function syncItems(session) {
  const { state } = session;
  const box = $('#items');
  const carried = ITEMS.filter((item) => state.hero.inv[item] > 0);
  const signature = carried.map((item) => `${item}${state.hero.inv[item]}`).join();
  if (box.dataset.signature !== signature) {
    box.dataset.signature = signature;
    box.textContent = '';
    for (const item of carried) {
      const button = document.createElement('button');
      button.className = 'slot';
      button.dataset.item = item;
      button.append(art.icon(item, 36));
      button.insertAdjacentHTML('beforeend', `<small>${ITEM_NAMES[item]}</small><span class="count">${state.hero.inv[item]}</span>`);
      button.addEventListener('click', () => useItem(item));
      box.append(button);
    }
  }
  const legal = new Set(legalActions(state).map((a) => a.item));
  for (const button of box.children) {
    button.classList.toggle('useless', !legal.has(button.dataset.item));
    button.classList.toggle('armed', session.armed === button.dataset.item);
    button.setAttribute('aria-pressed', session.armed === button.dataset.item);
  }
}

function syncBoons({ state }) {
  const box = $('#boons');
  const boons = state.hero.boons;
  if (box.dataset.signature === boons.join() && box.childElementCount === boons.length) return;
  box.dataset.signature = boons.join();
  box.textContent = '';
  for (const id of boons) {
    const button = document.createElement('button');
    button.setAttribute('aria-label', BOONS[id].name);
    button.append(art.icon(id, 30));
    button.addEventListener('click', () => showToast(`${BOONS[id].name}: ${BOONS[id].text}`));
    box.append(button);
  }
}

// Sends a picked-up thing from the board to its place in the HUD.
function fly(kind, at, target) {
  if (!target || reducedMotion()) return;
  const from = view.screenOf(at.x, at.y);
  const box = target.getBoundingClientRect();
  if (!box.width) return;
  const icon = art.icon(kind, 34);
  $('#flyers').append(icon);
  const move = (x, y, k) => `translate(${x - 17}px, ${y - 17}px) scale(${k})`;
  const to = [box.left + box.width / 2, box.top + box.height / 2];
  icon.animate(
    [
      { transform: move(from.x, from.y, 1) },
      { transform: move(from.x, from.y - 34, 1.4), offset: 0.3 },
      { transform: move(...to, 0.7) },
    ],
    { duration: 520, easing: 'cubic-bezier(0.5, 0, 0.6, 1)' },
  ).onfinish = () => icon.remove();
}

const slotOf = (item) => $(`#items [data-item="${item}"]`) ?? $('#items');

// Sound, buzz and HUD changes, in step with the animation.
function onEvent(session, event) {
  if (game !== session) return;
  const { state } = session;
  switch (event.type) {
    case 'move':
      if (event.id === 0) audio.play(event.how === 'blink' ? 'blink' : 'step');
      else if (event.how === 'charge') audio.play('door');
      break;
    case 'attack':
      audio.play('hit');
      if (event.id === 0) audio.buzz(12);
      break;
    case 'hurt':
      if (event.id !== 0) break;
      audio.play('hurt');
      audio.buzz([40, 30, 60]);
      setHearts(event.hp, state.hero.maxHp, state.hero.shield);
      break;
    case 'heal':
      audio.play('heal');
      setHearts(event.hp, state.hero.maxHp, state.hero.shield);
      break;
    case 'block':
      audio.play('bump');
      setHearts(state.hero.hp, state.hero.maxHp, state.hero.shield);
      break;
    case 'revive':
      audio.play('boon');
      setHearts(event.hp, state.hero.maxHp, state.hero.shield);
      break;
    case 'die':
      audio.play('kill');
      break;
    case 'pickup': {
      const { kind } = event.item;
      const sound = { gem: 'gem', key: 'key', heart: 'item' }[kind] ?? 'item';
      audio.play(sound);
      audio.buzz(8);
      syncHud(session);
      const target = kind === 'gem' ? $('#gems') : kind === 'key' ? $('#keys') : kind === 'heart' ? $('#hearts') : slotOf(kind);
      fly(kind, event.at, target);
      break;
    }
    case 'open':
      if (event.tile === 'chest') {
        audio.play('chest');
        syncHud(session);
        const loot = event.loot === 'gems' ? 'gem' : event.loot;
        showToast(event.loot === 'gems' ? 'The chest held 3 gems!' : event.loot === 'key' ? 'The chest held a key!' : `The chest held a ${ITEM_NAMES[loot].toLowerCase()}!`);
        fly(loot, event.at, loot === 'gem' ? $('#gems') : loot === 'key' ? $('#keys') : slotOf(loot));
      } else if (event.tile === 'shrine') audio.play('boon');
      else {
        audio.play('door');
        syncHud(session);
      }
      break;
    case 'use':
      if (event.item === 'potion') audio.play('potion');
      else if (event.item === 'frost') audio.play('frost');
      else if (event.item !== 'blink') audio.play('knife');
      break;
    case 'shoot':
      audio.play('knife');
      break;
    case 'explode':
    case 'slam':
      audio.play('bomb');
      audio.buzz(60);
      break;
    case 'telegraph':
      audio.play('tick');
      break;
    case 'floorDone':
      audio.play('stairs');
      break;
    case 'dead':
      audio.play('death');
      audio.buzz([80, 60, 160]);
      break;
    case 'win':
      audio.play('victory');
      break;
    case 'boon':
      audio.play('boon');
      break;
    default:
  }
}

// ---------------------------------------------------------------- turns

const ready = () => game && overlay.hidden && game.state.status === 'play';

// Plays one action. While a turn is still animating, the newest action waits its turn.
async function perform(action) {
  const session = game;
  if (!session || !overlay.hidden) return;
  if (session.busy) {
    session.buffered = action;
    return;
  }
  const { state } = session;
  if (state.status !== 'play' && action.type !== 'boon') return;
  if (!isLegal(state, action)) {
    if (action.type === 'move') {
      view.nudge(action.dx, action.dy);
      audio.play('bump');
      if (state.tiles[(state.hero.y + action.dy) * state.w + state.hero.x + action.dx] === 'locked') showToast('Locked. Find a key.');
    }
    stopTravel();
    return;
  }
  session.busy = true;
  const events = act(state, action);
  session.log.push(tokenOf(action));
  if (++session.moves === 4 && $('#toast').dataset.tip === 'true') hideToast();
  // Settle the outcome before animating, so leaving mid-animation loses nothing.
  const result = settle(session, events);
  await view.play(events, (event) => onEvent(session, event));
  if (game !== session) return;
  syncHud(session);
  session.busy = false;
  if (state.status !== 'play') {
    session.buffered = null;
    stopTravel();
    if (state.status === 'choosing') showBoons(session);
    else if (result) later(session, state.status === 'floorDone' ? 500 : 900, () => showResult(session, result));
    else if (state.status === 'floorDone') later(session, 500, () => showFloorCleared(session));
    return;
  }
  if (events.some((e) => e.type === 'hurt' && e.id === 0)) stopTravel();
  if (session.buffered) {
    const next = session.buffered;
    session.buffered = null;
    perform(next);
  } else travelOn(session);
}

function later(session, ms, fn) {
  session.busy = true;
  setTimeout(() => {
    if (game !== session) return;
    session.busy = false;
    fn();
  }, ms);
}

// What struck the blow that emptied the last heart.
function killerOf(events) {
  const by = events.find((e) => e.type === 'dead')?.by;
  return KILLERS[by] ?? ['The deep claimed you.', null];
}

// Records a finished trial or run. Returns what the result sheet needs, or null if play goes on.
function settle(session, events) {
  const { state, mode } = session;
  if (mode === 'trial') {
    if (state.status === 'floorDone') {
      const stars = trialStars(state);
      store.recordTrial(session.n, stars, state.turns);
      return { stars };
    }
    return state.status === 'dead' ? { killer: killerOf(events) } : null;
  }
  if (state.status !== 'dead' && state.status !== 'won') {
    saveSession(session);
    return null;
  }
  const won = state.status === 'won';
  const score = runScore(state);
  const first = mode === 'daily' && !store.dailyResult(session.date);
  const record = score > store.bestScore();
  store.recordRun(score, won);
  if (first) store.recordDaily(session.date, { score, floor: state.run.depth, won });
  store.clearRun(mode);
  return { score, won, record, practice: mode === 'daily' && !first, killer: won ? null : killerOf(events) };
}


function swipe(dx, dy) {
  if (!ready()) return;
  stopTravel();
  if (game.armed) throwItem(dx, dy);
  else perform({ type: 'move', dx, dy });
}

function press() {
  if (!game?.travel) return false;
  stopTravel();
  return true;
}

function tap(x, y) {
  if (!ready()) return;
  const session = game;
  const { state } = session;
  const dx = x - state.hero.x;
  const dy = y - state.hero.y;
  if (session.armed) {
    if (!dx && !dy) return disarm();
    return Math.abs(dx) > Math.abs(dy) ? throwItem(Math.sign(dx), 0) : throwItem(0, Math.sign(dy));
  }
  if (!dx && !dy) return perform({ type: 'wait' });
  if (Math.abs(dx) + Math.abs(dy) === 1) return perform({ type: 'move', dx, dy });
  if (session.busy || !pathStep(state, x, y)) return;
  session.travel = { x, y, known: visibleMobs(state) };
  view.setMarker(session.travel);
  travelStep(session);
}

const visibleMobs = (state) => new Set(state.mobs.filter((m) => !m.hidden && state.visible[m.y * state.w + m.x]).map((m) => m.id));

function travelStep(session) {
  const { travel, state } = session;
  if (game !== session || !travel) return;
  const step = pathStep(state, travel.x, travel.y);
  if (!step) return stopTravel();
  perform({ type: 'move', ...step });
  view.setMarker(session.travel);
}

// Keeps walking unless something new has come into view or a foe is close.
function travelOn(session) {
  const { travel, state } = session;
  if (!travel) return;
  const { hero } = state;
  const alarm = [...visibleMobs(state)].some((id) => {
    const mob = state.mobs.find((m) => m.id === id);
    return !travel.known.has(id) || Math.abs(mob.x - hero.x) + Math.abs(mob.y - hero.y) <= 2;
  });
  if (alarm || (hero.x === travel.x && hero.y === travel.y)) return stopTravel();
  view.setMarker(travel);
  clearTimeout(session.travelTimer);
  session.travelTimer = setTimeout(() => travelStep(session), 20);
}

function stopTravel() {
  if (!game) return;
  clearTimeout(game.travelTimer);
  game.travel = null;
  view.setMarker(null);
}

// Where each direction would send a thrown or blinking item, found by trying it on a copy.
function aimPreview(state, item) {
  const options = [];
  for (const [dx, dy] of DIRS) {
    const action = { type: 'use', item, dx, dy };
    if (!isLegal(state, action)) continue;
    const events = act(structuredClone(state), action);
    const seen = (t) => state.seen[t.y * state.w + t.x];
    if (item === 'blink') {
      const move = events.find((e) => e.type === 'move' && e.id === 0);
      options.push({ to: move.to, blast: [] });
    } else {
      const path = events.find((e) => e.type === 'throw').path.filter(seen);
      if (!path.length) continue;
      const to = path.at(-1);
      const blast = item === 'bomb'
        ? [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => ({ x: to.x + i, y: to.y + j })))
        : [];
      options.push({ to, blast: blast.filter((t) => t.x >= 0 && t.y >= 0 && t.x < state.w && t.y < state.h && seen(t)) });
    }
  }
  return { item, options };
}

function useItem(item) {
  if (!ready()) return;
  const session = game;
  stopTravel();
  if (session.armed === item) return disarm();
  disarm();
  const { state } = session;
  if (AIMED.includes(item)) {
    if (session.busy) view.finish();
    const preview = aimPreview(state, item);
    if (!preview.options.length) return showToast('No room to use that here.');
    session.armed = item;
    view.setAim(preview);
    showToast(`${ITEM_NAMES[item]}: swipe or tap a direction.`);
  } else if (isLegal(state, { type: 'use', item })) perform({ type: 'use', item });
  else showToast(item === 'potion' ? 'Already at full health.' : 'No foes in sight.');
  syncItems(session);
}

function throwItem(dx, dy) {
  const item = game.armed;
  const action = { type: 'use', item, dx, dy };
  if (!isLegal(game.state, action)) return audio.play('bump');
  disarm();
  perform(action);
}

function disarm() {
  if (!game) return;
  game.armed = null;
  view.setAim(null);
  if ($('#toast').dataset.tip !== 'true') hideToast();
  syncItems(game);
}

function wait() {
  if (!ready()) return;
  stopTravel();
  disarm();
  perform({ type: 'wait' });
}
$('#wait').addEventListener('click', wait);

$('#map').addEventListener('click', () => {
  store.toggleMinimap();
  view.setMinimap(store.minimapOn());
  $('#map').setAttribute('aria-pressed', store.minimapOn());
});

const KEYS = {
  ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0],
  w: [0, -1], d: [1, 0], s: [0, 1], a: [-1, 0], k: [0, -1], l: [1, 0], j: [0, 1], h: [-1, 0],
};
let lastKey = 0;

document.addEventListener('keydown', (event) => {
  if (!game || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === 'Escape') {
    if (game.armed) disarm();
    else if (overlay.hidden) showPause();
    else if (overlay.querySelector('[data-action="resume"]')) closeOverlay();
    return;
  }
  if (!ready()) return;
  const dir = KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  const item = [...$('#items').children][Number(event.key) - 1]?.dataset.item;
  const waiting = event.key === ' ' || event.key === '.';
  if (!dir && !item && !waiting) return;
  event.preventDefault();
  if (event.repeat && (item || performance.now() - lastKey < 130)) return;
  lastKey = performance.now();
  if (dir) swipe(...dir);
  else if (waiting) wait();
  else useItem(item);
});

// ---------------------------------------------------------------- overlays

function openOverlay(html, actions, kind = '') {
  overlay.innerHTML = `<div class="sheet ${kind}" role="dialog" aria-modal="true">${html}</div>`;
  overlay.hidden = false;
  overlay.onclick = (event) => {
    const button = event.target.closest('[data-action]');
    if (button) actions[button.dataset.action]?.(button);
  };
}

function closeOverlay() {
  overlay.hidden = true;
  overlay.innerHTML = '';
  overlay.onclick = null;
}

const button = (action, label, kind = '') => `<button class="btn ${kind}" data-action="${action}">${label}</button>`;

function showPause() {
  const session = game;
  if (!session || session.state.status !== 'play') return;
  stopTravel();
  disarm();
  hideToast();
  const { mode } = session;
  const soundLabel = () => (store.isMuted() ? 'Sound & buzz: off' : 'Sound & buzz: on');
  const scored = mode === 'daily' && !store.dailyResult(session.date) && session.log.length;
  openOverlay(
    `<h2>Paused</h2>
     ${mode === 'trial' ? '' : '<p>Your run is saved after every turn.</p>'}
     ${button('resume', 'Resume', 'primary')}
     ${button('restart', mode === 'descent' ? 'Abandon and start anew' : 'Restart')}
     ${scored ? '<p><small>Restarting ends today’s scored run.</small></p>' : ''}
     ${button('sound', soundLabel())}
     ${button('quit', mode === 'trial' ? 'Trials' : 'Save and quit', 'ghost')}`,
    {
      resume: closeOverlay,
      restart: () => {
        if (scored) store.recordDaily(session.date, { score: runScore(session.state), floor: session.state.run.depth, won: false });
        if (mode !== 'trial') store.clearRun(mode);
        startGame(session.params);
      },
      sound: (el) => {
        store.toggleMuted();
        el.textContent = soundLabel();
      },
      quit: () => (mode === 'trial' ? back('#trials') : go('')),
    },
  );
}
$('#pause').addEventListener('click', showPause);

function showBoons(session) {
  const { state } = session;
  const cards = state.choices
    .map((id, i) => `<button class="card" data-action="pick" data-id="${id}" style="animation-delay:${0.08 + i * 0.09}s"><span></span><span><b>${BOONS[id].name}</b><small>${BOONS[id].text}</small></span></button>`)
    .join('');
  openOverlay(`<h2>The shrine wakes</h2><p>Choose one boon.</p>${cards}`, {
    pick: (el) => {
      closeOverlay();
      perform({ type: 'boon', id: el.dataset.id });
    },
  });
  for (const card of overlay.querySelectorAll('.card')) card.firstChild.replaceWith(art.icon(card.dataset.id, 60));
}

function showFloorCleared(session) {
  const { state } = session;
  const next = descentFloor(session.seed, state.run.depth + 1);
  const biomes = { crypt: 'The Crypt', cavern: 'The Glowcap Cavern', ember: 'The Ember Depths' };
  const boss = state.run.depth + 1 === FLOORS;
  openOverlay(
    `<h2>Floor ${state.run.depth} cleared</h2>
     <p>Score <b>${number(runScore(state))}</b></p>
     <div class="portrait"></div>
     <p>Next: <b>${next.name}</b><br>${boss ? 'The Cinder King is waiting.' : biomes[next.biome]}</p>
     ${button('down', 'Descend', 'primary')}
     ${button('quit', 'Save and quit', 'ghost')}`,
    {
      down: () => {
        closeOverlay();
        session.state = nextFloor(session.state);
        saveSession(session);
        showFloor(session);
      },
      quit: () => go(''),
    },
  );
  overlay.querySelector('.portrait').append(art.icon(boss ? 'king' : { crypt: 'skeleton', cavern: 'wisp', ember: 'ram' }[next.biome], 96));
}

async function share(text, el) {
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      el.textContent = 'Copied!';
    }
  } catch (error) {
    if (error.name !== 'AbortError') el.textContent = text;
  }
}

function embers() {
  if (reducedMotion()) return;
  const colors = ['#ffd23f', '#ff8a2e', '#ff5c6c', '#fff3c0', '#5cf2c2'];
  for (let i = 0; i < 70; i++) {
    const dot = document.createElement('span');
    dot.className = 'mote';
    dot.style.setProperty('--c', colors[i % colors.length]);
    $('#flyers').append(dot);
    const x = Math.random() * innerWidth;
    dot.animate(
      [
        { transform: `translate(${x}px, ${innerHeight + 20}px)`, opacity: 1 },
        { transform: `translate(${x + (Math.random() - 0.5) * 160}px, ${Math.random() * innerHeight * 0.6}px)`, opacity: 0 },
      ],
      { duration: 1400 + Math.random() * 1600, delay: Math.random() * 900, easing: 'ease-out', fill: 'both' },
    ).onfinish = () => dot.remove();
  }
}

function showResult(session, result) {
  if (session.mode === 'trial') showTrialResult(session, result);
  else showRunResult(session, result);
}

function showTrialResult(session, { stars, killer }) {
  const { n, state } = session;
  const actions = {
    next: () => go(`#trial=${n + 1}`, true),
    retry: () => startGame(session.params),
    levels: () => back('#trials'),
  };
  if (killer) {
    openOverlay(`<h2>Your light went out</h2><div class="portrait"></div><p>${killer[0]}</p>${button('retry', 'Try again', 'primary')}${button('levels', 'Trials', 'ghost')}`, actions, 'lost');
    addPortrait(killer[1]);
    return;
  }
  const check = (on, text) => `<li class="${on ? 'on' : ''}">${on ? '✓' : '·'} ${text}</li>`;
  openOverlay(
    `<h2>${n === TRIAL_COUNT ? 'All trials done!' : 'Trial complete!'}</h2>
     <div class="stars">${'<span>★</span>'.repeat(3)}</div>
     <ul class="checks">
       ${check(true, 'Reached the stairs')}
       ${check(state.gemsGot === state.gemsTotal, `Gems ${state.gemsGot} of ${state.gemsTotal}`)}
       ${check(state.turns <= state.par, `Turns ${state.turns} (par ${state.par})`)}
     </ul>
     ${n < TRIAL_COUNT ? button('next', 'Next trial', 'primary') : ''}
     ${button('retry', 'Retry', n < TRIAL_COUNT ? '' : 'primary')}
     ${button('levels', 'Trials', 'ghost')}`,
    actions,
    'won',
  );
  const sheet = overlay.firstChild;
  sheet.querySelectorAll('.stars span').forEach((star, i) => {
    if (i >= stars) return;
    setTimeout(() => {
      if (!sheet.isConnected) return;
      star.classList.add('on');
      audio.play('star', i);
    }, 400 + i * 330);
  });
  if (stars === 3) embers();
}

function addPortrait(kind) {
  const box = overlay.querySelector('.portrait');
  if (kind) box.append(art.icon(kind, 96));
  else box.remove();
}

function showRunResult(session, { score, won, record, practice, killer }) {
  const { mode, state, seed, date } = session;
  const link = `${location.origin === 'null' ? location.href.split('#')[0] : location.origin + location.pathname}#seed=${seed}`;
  const summary = won ? 'beat the Cinder King' : `reached floor ${state.run.depth} of ${FLOORS}`;
  let note = record ? '<b>New best!</b>' : store.bestScore() ? `Best ${number(store.bestScore())}` : '';
  if (mode === 'daily') {
    note = practice ? `Practice run. Today’s score is ${number(store.dailyResult(date).score)}.` : `${store.dailyStreak()}-day streak`;
  }
  openOverlay(
    `<h2>${won ? 'The King has fallen!' : 'Your light went out'}</h2>
     <div class="portrait"></div>
     <p>${won ? 'Emberdeep is quiet at last.' : `${killer[0]}<br>Floor ${state.run.depth} of ${FLOORS} · ${state.name}`}</p>
     <div class="final">0</div><small>score</small>
     <p>${note}</p>
     ${button('again', mode === 'descent' ? 'New run' : 'Play again', 'primary')}
     ${mode === 'descent' ? '' : button('share', 'Share')}
     ${button('home', 'Home', 'ghost')}`,
    {
      again: () => startGame(session.params),
      share: (el) => share(mode === 'daily' ? `Emberdeep Daily ${date}: I ${summary}, ${number(score)} points` : `Emberdeep: I ${summary}, ${number(score)} points. Try it: ${link}`, el),
      home: () => go(''),
    },
    won ? 'won' : 'lost',
  );
  addPortrait(won ? 'hero' : killer[1]);
  if (won) embers();
  const sheet = overlay.firstChild;
  const final = sheet.querySelector('.final');
  const start = performance.now();
  const duration = reducedMotion() ? 1 : 900;
  const countUp = (now) => {
    const p = Math.min(1, Math.max(0, (now - start) / duration));
    final.textContent = number(Math.round(score * (1 - (1 - p) ** 3)));
    if (p < 1 && sheet.isConnected) requestAnimationFrame(countUp);
  };
  requestAnimationFrame(countUp);
}

// ---------------------------------------------------------------- page

// Stop iOS pinch and double-tap zoom from fighting the game.
document.addEventListener('gesturestart', (event) => event.preventDefault());
document.addEventListener('dblclick', (event) => event.preventDefault());

// Mid-game, the first back pauses instead of leaving (an edge swipe is easy to make by accident).
window.addEventListener('popstate', () => {
  const started = game && game.log.length && game.state.status === 'play';
  if (started && overlay.hidden && location.hash !== game.hash) {
    history.pushState({ prev: location.hash }, '', urlFor(game.hash));
    showPause();
    return;
  }
  route();
});
// The daily card shows today's date, so refresh it when the app comes back.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && $('#home').classList.contains('active') && overlay.hidden) showHome();
});
route();
