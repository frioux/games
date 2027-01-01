// Screens, routing and the game session.
import { applyMove, createState, findHint, finishBonus, frostLeft, starCount, status } from './engine.js';
import { dailyLevel, journeyLevel, randomLevel } from './levels.js';
import { createBoard } from './board.js';
import { createFx, reducedMotion } from './fx.js';
import { createAudio } from './audio.js';
import { installDefs, pieceSvg, PALETTE } from './shapes.js';
import * as store from './storage.js';

const $ = (selector) => document.querySelector(selector);
const number = (value) => value.toLocaleString('en-US');
const stars = (count) => '⭐'.repeat(count);
const starRow = (count) => [0, 1, 2].map((i) => `<i class="${i < count ? 'on' : ''}">★</i>`).join('');
const cleanSeed = (text) => text.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24);
const newSeed = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');

installDefs();
const fx = createFx($('#fx'));
const audio = createAudio(store.isMuted);
const overlay = $('#overlay');
let game = null;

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
  fx.clear();
  const hash = location.hash;
  const level = /^#level=(\d+)$/.exec(hash);
  const seed = /^#seed=(.+)$/.exec(hash);
  if (level) {
    const n = Number(level[1]);
    if (n >= 1 && n <= store.unlockedLevel()) return startGame({ mode: 'journey', n });
    return go('#journey', true);
  }
  if (seed && cleanSeed(seed[1])) return startGame({ mode: 'random', seed: cleanSeed(seed[1]) });
  if (hash === '#daily') return startGame({ mode: 'daily', date: store.localDate() });
  if (hash === '#journey') return showSelect();
  return showHome();
}

function showScreen(id) {
  for (const screen of document.querySelectorAll('.screen')) {
    const active = screen.id === id;
    screen.classList.toggle('active', active);
    screen.inert = !active;
  }
}

// ---------------------------------------------------------------- home

function showHome() {
  const best = store.dailyBest(store.localDate());
  const streak = store.dailyStreak();
  const parts = [best ? `Today ${stars(best.stars)} ${number(best.score)}` : 'Not played today'];
  if (streak) parts.push(`🔥 ${streak} day${streak === 1 ? '' : 's'}`);
  $('#daily-status').textContent = parts.join(' · ');
  $('#journey-status').textContent = `Level ${store.unlockedLevel()}`;
  paintMute();
  showScreen('home');
}

function paintMute() {
  const button = $('#mute');
  button.textContent = store.isMuted() ? '🔇' : '🔊';
  button.setAttribute('aria-label', store.isMuted() ? 'Turn sound on' : 'Turn sound off');
}

$('#mute').addEventListener('click', () => {
  store.toggleMuted();
  audio.sync();
  paintMute();
});
$('#go-journey').addEventListener('click', () => go('#journey'));
$('#go-daily').addEventListener('click', () => go('#daily'));
$('#go-random').addEventListener('click', showRandomSheet);

for (const [i, el] of document.querySelectorAll('.logo-pieces span').entries()) el.innerHTML = pieceSvg(i, null);

function showRandomSheet() {
  openOverlay(
    `<h2>Random level</h2>
     <button class="btn primary" data-action="surprise">Surprise me</button>
     <form class="seed-form">
       <input name="seed" placeholder="or type a seed" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go">
       <button class="btn">Play</button>
     </form>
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

// ---------------------------------------------------------------- level select

const path = $('#path');
let shownLevels = 0;

function addLevels(upTo) {
  const unlocked = store.unlockedLevel();
  for (let n = shownLevels + 1; n <= upTo; n++) {
    const index = n - 1;
    const line = Math.floor(index / 4);
    const button = document.createElement('button');
    const best = store.levelBest(n);
    const locked = n > unlocked;
    button.className = `node${locked ? ' locked' : ''}${n === unlocked ? ' current' : ''}`;
    button.disabled = locked;
    button.style.gridRow = line + 1;
    // The path snakes: left to right, then right to left.
    button.style.gridColumn = (line % 2 ? 3 - (index % 4) : index % 4) + 1;
    button.innerHTML = `<b>${locked ? '🔒' : n}</b><span class="mini">${locked ? n : starRow(best?.stars ?? 0)}</span>`;
    button.setAttribute('aria-label', locked ? `Level ${n}, locked` : `Level ${n}`);
    button.addEventListener('click', () => go(`#level=${n}`));
    path.append(button);
  }
  shownLevels = Math.max(shownLevels, upTo);
}

function showSelect() {
  path.textContent = '';
  shownLevels = 0;
  addLevels(Math.ceil(Math.max(store.unlockedLevel() + 12, 24) / 4) * 4);
  showScreen('select');
  const scroller = $('#path-scroll');
  const current = path.querySelector('.current');
  scroller.scrollTop = current ? current.offsetTop - scroller.clientHeight / 2 : 0;
}

$('#path-scroll').addEventListener('scroll', (event) => {
  const el = event.currentTarget;
  if (el.scrollTop + el.clientHeight > el.scrollHeight - 200) addLevels(shownLevels + 16);
}, { passive: true });
$('#select-back').addEventListener('click', () => back(''));

// ---------------------------------------------------------------- game session

function levelFor(params) {
  if (params.mode === 'journey') return journeyLevel(params.n);
  if (params.mode === 'daily') return dailyLevel(params.date);
  return randomLevel(params.seed);
}

const titleFor = ({ mode, n, date, seed }) =>
  mode === 'journey' ? `Level ${n}` : mode === 'daily' ? `Daily · ${date.slice(5)}` : `Seed ${seed}`;

function stopGame() {
  if (!game) return;
  clearTimeout(game.hintTimer);
  game.board.destroy();
  game = null;
}

function startGame(params) {
  stopGame();
  closeOverlay();
  fx.clear();
  const level = levelFor(params);
  const state = createState(level);
  showScreen('game');
  $('#title').textContent = titleFor(params);
  $('#tip').textContent =
    level.tip ?? (level.noFail ? 'Score as high as you can in 25 moves.' : params.mode === 'random' ? 'Share this page’s link to share the level.' : '');
  buildHud(state);

  const session = { params, level, state, hash: location.hash, busy: false, over: false, hintTimer: 0 };
  session.board = createBoard({
    wrap: $('#board-wrap'),
    state,
    fx,
    audio,
    onSwap: (a, b) => playMove(session, a, b),
    onTouch: () => scheduleHint(session),
  });
  game = session;
  scheduleHint(session);
}

function showHint(session) {
  if (game === session && !session.busy && !session.over && overlay.hidden) session.board.hint(findHint(session.state));
}

// The hint button is the main way to get a hint; the idle one only helps someone who is really stuck.
function scheduleHint(session) {
  clearTimeout(session.hintTimer);
  session.hintTimer = setTimeout(() => showHint(session), 30000);
}

$('#hint').addEventListener('click', () => {
  if (game) showHint(game);
});

async function playMove(session, a, b) {
  if (session.busy || session.over) return;
  const { state, board, level, params } = session;
  const { ok, steps } = applyMove(state, a, b);
  if (!steps.length) return;
  session.busy = true;
  board.setLocked(true);
  clearTimeout(session.hintTimer);

  let bonus = [];
  let result = null;
  if (ok) {
    setMoves(state.movesLeft, level);
    const outcome = status(state);
    if (outcome !== 'playing') {
      // Settle the result and save it now, so leaving mid-animation loses nothing.
      session.over = true;
      if (outcome === 'won' && !level.noFail) bonus = finishBonus(state);
      result = { won: outcome === 'won', score: state.score, stars: outcome === 'won' ? starCount(state) : 0 };
      record(params, result);
    }
  }

  // One sequence, because the board only catches up with the engine once it has played everything.
  if (bonus.length) {
    const banner = { type: 'banner', text: params.mode === 'daily' ? 'Done!' : 'Level clear!' };
    steps.push(banner, ...bonus);
  }
  const alive = () => game === session;
  await board.play(steps, (step) => {
    if (step.type === 'banner') setMoves(0, level);
    followStep(step);
  });
  if (!alive()) return;
  if (result) {
    await new Promise((resolve) => setTimeout(resolve, 450));
    if (alive()) showResult(session, result);
    return;
  }
  session.busy = false;
  board.setLocked(false);
  scheduleHint(session);
}

function record(params, { won, score, stars: count }) {
  if (params.mode === 'journey' && won) store.recordLevel(params.n, count, score);
  if (params.mode === 'daily') store.recordDaily(params.date, count, score);
}

// ---------------------------------------------------------------- HUD

function bump(el) {
  if (reducedMotion()) return;
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], 260);
}

function setMoves(moves, level) {
  const el = $('#moves');
  el.textContent = moves;
  el.parentElement.classList.toggle('low', moves <= 3 && moves < level.moves);
  bump(el);
}

function setScore(score) {
  const el = $('#score');
  el.textContent = number(score);
  const max = Number($('#starbar').dataset.max);
  $('#fill').style.transform = `scaleX(${Math.min(1, score / max)})`;
  for (const mark of document.querySelectorAll('#starbar .mark')) {
    const reached = score >= Number(mark.dataset.at);
    if (reached && !mark.classList.contains('on')) bump(mark.firstChild);
    mark.classList.toggle('on', reached);
  }
}

function setGoals(collected, frost) {
  for (const chip of document.querySelectorAll('.chip[data-kind]')) {
    const { kind } = chip.dataset;
    const remaining = kind === 'frost' ? frost : Math.max(0, Number(chip.dataset.count) - collected[Number(kind)]);
    const el = chip.querySelector('b');
    const text = remaining ? String(remaining) : '✓';
    if (el.textContent !== text) {
      el.textContent = text;
      chip.classList.toggle('done', !remaining);
      bump(chip);
    }
  }
}

function followStep(step) {
  if (step.score !== undefined) setScore(step.score);
  if (step.type === 'clear') setGoals(step.collected, step.frostLeft);
  if (step.type === 'bonus') bump($('#score'));
  if (step.type === 'shuffle') $('#tip').textContent = `No moves left on the board, so it was reshuffled.`;
}

function buildHud(state) {
  const { goal, stars: thresholds } = state;
  const max = thresholds[2];
  const bar = $('#starbar');
  bar.dataset.max = max;
  bar.querySelectorAll('.mark').forEach((mark, i) => {
    mark.dataset.at = thresholds[i];
    mark.style.left = `${(thresholds[i] / max) * 100}%`;
    mark.classList.remove('on');
  });

  const chip = (icon, attributes) => `<span class="chip" ${attributes}>${icon}<b></b></span>`;
  const goals = $('#goals');
  if (goal.type === 'collect') {
    goals.innerHTML = goal.items
      .map((it) => chip(`<span class="icon" title="${PALETTE[it.colour].name}">${pieceSvg(it.colour, null)}</span>`, `data-kind="${it.colour}" data-count="${it.count}"`))
      .join('');
  } else if (goal.type === 'frost') {
    goals.innerHTML = chip('<span class="icon ice"></span>', 'data-kind="frost"');
  } else {
    const label = state.noFail ? '🏆 High score' : `🎯 Score ${number(goal.target)}`;
    goals.innerHTML = `<span class="chip">${label}</span>`;
  }
  setGoals(state.collected, frostLeft(state));
  setScore(0);
  const moves = $('#moves');
  moves.textContent = state.movesLeft;
  moves.parentElement.classList.remove('low');
}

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

function exitTarget(params) {
  return params.mode === 'journey' ? '#journey' : '';
}

const CONTROLS = `<h3>Controls</h3>
  <dl class="controls">
    <dt>Swap</dt><dd>Swipe a piece toward the one next to it</dd>
    <dt>Or</dt><dd>Tap a piece, then the one next to it</dd>
    <dt>Hint</dt><dd>💡 button</dd>
    <dt>Pause</dt><dd>❚❚ button or Esc</dd>
    <dt>Resume</dt><dd>Resume button or Esc</dd>
  </dl>`;

function showPause() {
  const session = game;
  if (!session || session.over) return;
  clearTimeout(session.hintTimer);
  session.board.clearHint();
  const soundLabel = () => (store.isMuted() ? '🔇 Sound & buzz off' : '🔊 Sound & buzz on');
  openOverlay(
    `<h2>Paused</h2>
     <button class="btn primary" data-action="resume">Resume</button>
     <button class="btn" data-action="restart">Restart</button>
     <button class="btn" data-action="sound">${soundLabel()}</button>
     ${session.params.mode === 'journey' ? '<button class="btn" data-action="levels">Levels</button>' : ''}
     <button class="btn ghost" data-action="home">Home</button>
     ${CONTROLS}`,
    {
      resume: () => {
        closeOverlay();
        scheduleHint(session);
      },
      restart: () => startGame(session.params),
      sound: (button) => {
        store.toggleMuted();
        audio.sync();
        button.textContent = soundLabel();
      },
      levels: () => back('#journey'),
      home: () => go(''),
    },
  );
}
$('#pause').addEventListener('click', showPause);
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !game || game.over) return;
  if (overlay.hidden) showPause();
  else {
    closeOverlay();
    scheduleHint(game);
  }
});

async function share(text, button) {
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied!';
    }
  } catch (error) {
    if (error.name !== 'AbortError') button.textContent = text;
  }
}

function showResult(session, { won, score, stars: count }) {
  const { params } = session;
  const actions = {
    retry: () => startGame(params),
    home: () => go(''),
    levels: () => back(exitTarget(params)),
    next: () => go(`#level=${params.n + 1}`, true),
    fresh: () => go(`#seed=${newSeed()}`, true),
    share: (button) => share(`Tumble Daily ${params.date} ${stars(count)} ${number(score)}`.replace('  ', ' '), button),
    link: (button) => share(`Tumble seed ${params.seed}: ${location.href}`, button),
  };
  const button = (action, label, kind = '') => `<button class="btn ${kind}" data-action="${action}">${label}</button>`;

  let title;
  let note = '';
  let buttons;
  if (params.mode === 'daily') {
    title = 'Daily complete!';
    note = `Best today ${number(store.dailyBest(params.date).score)} · 🔥 ${store.dailyStreak()}`;
    buttons = button('share', 'Share', 'primary') + button('retry', 'Play again') + button('home', 'Home', 'ghost');
  } else if (!won) {
    title = 'Out of moves';
    note = 'So close. Have another go!';
    buttons =
      button('retry', 'Retry', 'primary') +
      (params.mode === 'random' ? button('fresh', 'New random level') + button('home', 'Home', 'ghost') : button('levels', 'Levels', 'ghost'));
  } else if (params.mode === 'journey') {
    title = 'Level complete!';
    note = `Best ${number(store.levelBest(params.n).score)}`;
    buttons = button('next', 'Next level', 'primary') + button('retry', 'Replay') + button('levels', 'Levels', 'ghost');
  } else {
    title = 'Level complete!';
    note = `Seed <b>${params.seed}</b>`;
    buttons =
      button('fresh', 'New random level', 'primary') + button('link', 'Share level') + button('retry', 'Replay') + button('home', 'Home', 'ghost');
  }

  openOverlay(
    `<h2>${title}</h2>
     <div class="stars">${'<span>★</span>'.repeat(3)}</div>
     <div class="final">0</div>
     <p>${note}</p>${buttons}`,
    actions,
    won ? 'won' : 'lost',
  );

  const sheet = overlay.firstChild;
  const current = () => sheet.isConnected;
  audio.play(won ? 'win' : 'lose');
  if (won) {
    fx.confetti();
    audio.buzz([30, 60, 30, 60, 80]);
  }
  sheet.querySelectorAll('.stars span').forEach((star, i) => {
    if (i >= count) return;
    setTimeout(() => {
      if (!current()) return;
      star.classList.add('on');
      audio.play('star', i);
    }, 500 + i * 320);
  });
  const final = sheet.querySelector('.final');
  const start = performance.now();
  const duration = reducedMotion() ? 1 : 1100;
  const countUp = (now) => {
    const p = Math.min(1, Math.max(0, (now - start) / duration));
    final.textContent = number(Math.round(score * (1 - (1 - p) ** 3)));
    if (p < 1 && current()) requestAnimationFrame(countUp);
  };
  requestAnimationFrame(countUp);
}

// Stop iOS pinch and double-tap zoom from fighting the game.
document.addEventListener('gesturestart', (event) => event.preventDefault());
document.addEventListener('dblclick', (event) => event.preventDefault());

// An edge swipe aimed at a piece can trigger the browser's back gesture. Mid-level, the first
// back pauses instead of leaving; back again (or the pause menu) really leaves.
window.addEventListener('popstate', () => {
  const started = game && !game.over && game.state.movesLeft < game.level.moves;
  if (started && overlay.hidden && location.hash !== game.hash) {
    history.pushState({ prev: location.hash }, '', urlFor(game.hash));
    showPause();
    return;
  }
  route();
});
// The daily card shows today's date, so refresh it when the app comes back.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && $('#home').classList.contains('active')) showHome();
});
route();
