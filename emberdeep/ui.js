// Screens, routing and the game session.
import { AFFIXES, BOONS, FAMILIES, FOES, GATES, HEROES, ITEMS, SKILLS, TIERS, TWISTS } from './content.js';
import { boonCard, chosen, listenDen, RARITIES, shelfCalls, showDen, showSetup } from './den.js';
import { $, art, button, gems, number, paintPictures, picture } from './dom.js';
import { createState, isLegal, pathStep, preview, rerollCost, SKIP_GEMS, skillCost } from './engine.js';
import { TRIAL_COUNT, SECOND_CHAPTER, trialLevel, trialStars } from './levels.js';
import { boonPool, checkFeats, endRun, FEATS } from './progress.js';
import { canTake, FLOORS, play, replay, runActions, runScore, seededRun, startRun, tokenOf, totals } from './run.js';
import { createView } from './view.js';
import { reducedMotion } from './fx.js';
import { createAudio } from './audio.js';
import { animateScene } from './scene.js';
import * as store from './storage.js';

const cleanSeed = (text) => text.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24);
const newSeed = () => Math.random().toString(36).slice(2, 8).padEnd(6, '0');
const dailySeed = (date) => `daily-${date}`;
const plural = (n, word) => `${number(n)} ${word}${n === 1 ? '' : 's'}`;

const CARRIED = Object.keys(ITEMS);
const AIMED_ITEMS = ['bomb', 'knife', 'blink'];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const RULERS = ['queen', 'gaoler', 'king', 'moth'];
const KILLERS = {
  slime: 'A slime got you.', slimelet: 'Brought down by a slimelet.', bat: 'A bat got you.', skeleton: 'A skeleton cut you down.', bones: 'A heap of bones got you.',
  archer: 'An archer found the mark.', ram: 'A ram ran you over.', wisp: 'A wisp snuffed you out.', mimic: 'That was no chest.',
  shield: 'A shieldbearer stood its ground.', mole: 'A burrower came up under you.', beetle: 'An oil beetle got its bite in.', imp: 'An imp had the last laugh.',
  hexer: 'A hexer did its own dirty work.', bonecaller: 'The bonecaller outlasted you.', brute: 'A brute swung wide.',
  queen: 'Mother Slime landed on you.', gaoler: 'The Gaoler reeled you in.', king: 'The Cinder King struck you down.', moth: 'The Dusk Moth put out your light.',
  blast: 'Caught in the blast.', spikes: 'Skewered on the spikes.', fire: 'Burnt by the deep’s own fire.', pit: 'A long way down.', crash: 'Broken against a wall.',
};
const KILLER_ICONS = { blast: 'barrel', fire: 'bolt', crash: 'crusher', pit: 'longfall' };
const AIM_COLORS = {
  bomb: '#ffaa3c', knife: '#bee6ff', blink: '#c890ff', frost: '#9fe6ff',
  heave: '#ffcf5c', dash: '#7ff0c0', bolt: '#ff8a2a', flare: '#fff3b0', hook: '#ffb0a0', swap: '#c890ff', whirl: '#9fe6ff', lure: '#ffd23f',
};

const audio = createAudio(store.isMuted);
const overlay = $('#overlay');
let game = null;

const view = createView({
  canvas: $('#board'), art, onSwipe: swipe, onTap: tap, onPress: press, covered: () => !overlay.hidden,
});
listenDen(audio);
paintPictures(document);

const SPEAKER = '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>';
const SOUND_ICON = `<svg viewBox="0 0 24 24">${SPEAKER}<path d="M16 8.5q3 3.5 0 7M18.5 6q5 6 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const MUTED_ICON = `<svg viewBox="0 0 24 24">${SPEAKER}<path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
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
    if (n >= 1 && n <= TRIAL_COUNT && trialOpen(n)) return startGame({ mode: 'trial', n });
    return go('#trials', true);
  }
  if (seed && cleanSeed(seed[1])) return startGame({ mode: 'seed', seed: cleanSeed(seed[1]) });
  if (hash === '#descent') return startGame({ mode: 'descent' });
  if (hash === '#daily') return startGame({ mode: 'daily', date: store.localDate() });
  if (hash === '#trials') return showSelect();
  if (hash === '#den') {
    showDen();
    return showScreen('den');
  }
  if (hash === '#setup') {
    showSetup();
    return showScreen('setup');
  }
  return showHome();
}

function showScreen(id) {
  for (const screen of document.querySelectorAll('.screen')) {
    const active = screen.id === id;
    screen.classList.toggle('active', active);
    screen.inert = !active;
  }
  if (id !== 'game') setBiome('crypt');
}

function setBiome(biome) {
  const colors = { crypt: ['#0d0c1d', '#211d42'], cavern: ['#06151a', '#0f3136'], ember: ['#140809', '#361318'] }[biome];
  document.documentElement.style.setProperty('--page', colors[0]);
  document.documentElement.style.setProperty('--page-top', colors[1]);
  $('meta[name="theme-color"]').content = colors[0];
}

// ---------------------------------------------------------------- home

const totalStars = () => Array.from({ length: TRIAL_COUNT }, (_, i) => store.trialBest(i + 1)?.stars ?? 0).reduce((a, b) => a + b, 0);
// Either chapter can be started at any time; within one, each trial opens the next.
const trialOpen = (n) => n === 1 || n === SECOND_CHAPTER || Boolean(store.trialBest(n)) || Boolean(store.trialBest(n - 1));

function showHome() {
  const run = store.savedRun('descent');
  const record = [store.bestScore() ? `Best ${number(store.bestScore())}` : '', store.wins() ? plural(store.wins(), 'win') : ''].filter(Boolean).join(' · ');
  const old = store.oldBestScore() ? `Best under the old rules ${number(store.oldBestScore())}` : '';
  $('#descent-status').textContent = run ? `Continue · floor ${run.depth} of ${FLOORS}` : record || old || `${FLOORS} floors down, and no easy way`;
  const today = store.localDate();
  const result = store.dailyResult(today);
  const saved = store.savedRun('daily');
  const hero = HEROES[seededRun(dailySeed(today)).hero].name;
  const parts = [result ? `Today ${number(result.score)}` : saved?.date === today ? `Continue · floor ${saved.depth}` : `Today you are ${hero}`];
  const streak = store.dailyStreak();
  if (streak) parts.push(`${streak}-day streak`);
  $('#daily-status').textContent = parts.join(' · ');
  $('#trials-status').textContent = `${totalStars()} / ${TRIAL_COUNT * 3} stars`;
  $('#go-den').innerHTML = `The den ${gems(store.profile().gems)}`;
  $('#go-den').classList.toggle('calls', shelfCalls());
  paintPictures($('#go-den'));
  paintMute();
  showScreen('home');
  animateScene(chosen().hero);
}

function paintMute() {
  const el = $('#mute');
  el.innerHTML = store.isMuted() ? MUTED_ICON : SOUND_ICON;
  el.setAttribute('aria-label', store.isMuted() ? 'Turn sound on' : 'Turn sound off');
}

$('#mute').addEventListener('click', () => {
  store.toggleMuted();
  paintMute();
  audio.sync().then(() => audio.play('tap'));
});
$('#go-trials').addEventListener('click', () => go('#trials'));
$('#go-descent').addEventListener('click', () => (store.savedRun('descent') ? showContinueSheet() : go('#setup')));
$('#go-daily').addEventListener('click', () => go('#daily'));
$('#go-seed').addEventListener('click', showSeedSheet);
$('#go-den').addEventListener('click', () => go('#den'));
$('#den-back').addEventListener('click', () => back(''));
$('#setup-back').addEventListener('click', () => back(''));
$('#set-out').addEventListener('click', () => go('#descent', true));
document.addEventListener('click', (event) => {
  if (event.target.closest('button, a') && !event.target.closest('.slot, .way, [data-buy]')) audio.play('tap');
});

function showContinueSheet() {
  const run = store.savedRun('descent');
  const { hero, tier } = run.options;
  openOverlay(
    `<h2>Descent</h2>
     <div class="portrait">${picture(hero, 96)}</div>
     <p>${HEROES[hero]?.name} is on floor ${run.depth} of ${FLOORS}${tier ? `, on ${TIERS[tier]?.name}` : ''}.</p>
     ${button('resume', 'Continue', 'primary')}
     ${button('fresh', 'End it and start anew')}
     ${button('close', 'Cancel', 'ghost')}`,
    {
      resume: () => go('#descent'),
      fresh: () => {
        const state = replay(run.options, run.log);
        if (state) closeBooks('descent', state);
        store.clearRun('descent');
        go('#setup');
      },
      close: closeOverlay,
    },
  );
}

function showSeedSheet() {
  openOverlay(
    `<h2>Seeded run</h2>
     <p>The same seed always digs the same deep and sends down the same hero. Share the link to race a friend.</p>
     <form class="seed-form">
       <input name="seed" placeholder="type a seed" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go">
       <button class="btn primary">Play</button>
     </form>
     ${button('surprise', 'Surprise me')}
     ${button('close', 'Cancel', 'ghost')}`,
    { surprise: () => go(`#seed=${newSeed()}`), close: closeOverlay },
  );
  overlay.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault();
    const seed = cleanSeed(event.target.elements.seed.value);
    if (seed) go(`#seed=${seed}`);
    else event.target.elements.seed.focus();
  });
}

// ---------------------------------------------------------------- trial select

const path = $('#path');
const CHAPTERS = [[1, SECOND_CHAPTER - 1, 'Ways of the deep'], [SECOND_CHAPTER, TRIAL_COUNT, 'Ways to throw it at people']];

function showSelect() {
  path.textContent = '';
  let row = 1;
  for (const [first, end, title] of CHAPTERS) {
    path.insertAdjacentHTML('beforeend', `<h3 style="grid-row:${row++}">${title}</h3>`);
    for (let n = first; n <= end; n++) {
      const [line, place] = [Math.floor((n - first) / 3), (n - first) % 3];
      const level = trialLevel(n);
      const best = store.trialBest(n);
      const locked = !trialOpen(n);
      const el = document.createElement('button');
      el.className = `node ${level.biome}${locked ? ' locked' : ''}${!locked && !best ? ' current' : ''}`;
      el.disabled = locked;
      el.dataset.chapter = first;
      // The path snakes: left to right, then right to left.
      el.style.gridArea = `${row + line} / ${(line % 2 ? 2 - place : place) + 1}`;
      const marks = [0, 1, 2].map((i) => `<i class="${i < (best?.stars ?? 0) ? 'on' : ''}">★</i>`).join('');
      el.innerHTML = `<b>${n}</b>${locked ? LOCK_ICON : `<span class="mini">${marks}</span>`}`;
      el.setAttribute('aria-label', locked ? `Trial ${n}, locked` : `Trial ${n}, ${level.name}`);
      el.addEventListener('click', () => go(`#trial=${n}`));
      path.append(el);
    }
    row += Math.ceil((end - first + 1) / 3);
  }
  $('#star-total').textContent = `★ ${totalStars()}/${TRIAL_COUNT * 3}`;
  showScreen('select');
  drawTrails();
  const current = path.querySelector('.current');
  const scroller = $('#path-scroll');
  scroller.scrollTop = current ? current.offsetTop - scroller.clientHeight / 2 : 0;
}

// Dotted trails joining the nodes of a chapter, drawn once they are laid out.
function drawTrails() {
  path.querySelector(':scope > svg')?.remove();
  const lines = CHAPTERS.map(([first]) => {
    const points = [...path.querySelectorAll(`[data-chapter="${first}"]`)].map((n) => `${n.offsetLeft + n.offsetWidth / 2},${n.offsetTop + n.offsetHeight / 2}`);
    return `<polyline points="${points.join(' ')}" fill="none" stroke="rgba(255,190,100,0.45)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 14"/>`;
  });
  path.insertAdjacentHTML('afterbegin', `<svg width="${path.clientWidth}" height="${path.scrollHeight}">${lines.join('')}</svg>`);
}
window.addEventListener('resize', () => {
  if ($('#select').classList.contains('active')) drawTrails();
});
$('#select-back').addEventListener('click', () => back(''));

// ---------------------------------------------------------------- game session

function saveSession(session) {
  if (session.mode === 'trial') return;
  store.saveRun(session.mode, { options: session.options, date: session.date, depth: session.state.run.depth, log: session.log.join(' ') });
}

function openSession({ mode, n, seed, date }) {
  if (mode === 'trial') return { mode, n, state: createState(trialLevel(n)), log: [] };
  const saved = store.savedRun(mode);
  const fits = saved && (mode === 'descent' || (mode === 'daily' ? saved.date === date : saved.options.seed === seed));
  const restored = fits ? replay(saved.options, saved.log) : null;
  if (restored) return { mode, options: saved.options, date, state: restored, log: saved.log ? saved.log.split(' ') : [] };
  const options = mode === 'descent' ? { seed: newSeed(), ...chosen(), pool: boonPool(store.profile()) } : seededRun(seed ?? dailySeed(date));
  return { mode, options, date, state: startRun(options), log: [] };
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
  const session = {
    ...openSession(params), params, hash: location.hash, busy: false, buffered: null, armed: null, travel: null, travelTimer: 0, moves: 0, warned: false,
    heard: new Set(), feats: [],
  };
  game = session;
  saveSession(session);
  showScreen('game');
  showFloor(session);
}

function modeName({ mode, date, options }) {
  if (mode === 'daily') return store.dailyResult(date) ? 'Daily practice' : 'Daily';
  if (mode === 'seed') return `Seed ${options.seed}`;
  return options.tier ? TIERS[options.tier].name : 'Descent';
}

function showFloor(session) {
  const { state, mode } = session;
  setBiome(state.biome);
  $('#title').textContent = state.name;
  $('#subtitle').textContent = mode === 'trial' ? `Trial ${session.n} · par ${state.par}` : `${modeName(session)} · floor ${state.run.depth} of ${FLOORS}`;
  $('#build').style.visibility = mode === 'trial' ? 'hidden' : '';
  $('#build').replaceChildren(art.icon(state.hero.kind, 38));
  session.warned = false;
  view.start();
  view.load(state);
  $('#hearts').textContent = '';
  hideToast();
  syncHud(session);
  if (state.tip && !session.log.length) showToast(state.tip, true);
  if (mode !== 'trial') {
    noteFoes(state);
    if (!state.turns && state.status === 'play') introduce(state);
  }
  if (state.status !== 'play') showNext(session);
  else tips(session);
}

// Foes on this floor go into the field notes.
function noteFoes(state) {
  const profile = store.profile();
  const fresh = [...new Set(state.mobs.filter((m) => !m.hidden).map((m) => m.kind))].filter((kind) => !profile.met.includes(kind));
  if (!fresh.length) return;
  profile.met.push(...fresh);
  store.saveProfile();
}

// The name of the floor, large, for a moment.
function introduce(state) {
  const ruler = state.mobs.find((m) => RULERS.includes(m.kind));
  const elite = state.reward === 'rare' && state.run.route.at(-1) === 'skull';
  const twist = TWISTS[state.twist];
  const words = ruler ? FOES[ruler.kind].text : twist ? `${twist.name}. ${twist.text}` : '';
  const box = $('#intro');
  box.innerHTML = `<small>${elite ? 'Champions · floor' : 'Floor'} ${state.run.depth}</small><b>${ruler ? FOES[ruler.kind].name : state.name}</b>${words ? `<small>${words}</small>` : ''}`;
  box.getAnimations().forEach((a) => a.cancel());
  box.animate(
    [{ opacity: 0, transform: 'scale(1.25)' }, { opacity: 1, transform: 'none', offset: 0.12 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }],
    { duration: words ? 2600 : 1500, easing: 'ease-out' },
  );
  if (ruler) audio.play('roar');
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

const near = (s, kind) => s.items.some((i) => i.kind === kind && Math.abs(i.x - s.hero.x) + Math.abs(i.y - s.hero.y) <= 2);
// Each is said once, the first time it is about something in plain sight.
const TIPS = [
  ['start', () => true, 'Swipe to step. Walk into a foe to strike it and shove it back.'],
  ['threat', (s) => s.threats.some((t) => t.damage && !t.wait && t.source !== 'spikes' && t.source !== 'fire'), 'Red tiles are hit next turn. Step off, or shove the attacker so it hits something else.'],
  ['wait', (s) => s.threats.some((t) => t.wait), 'Dashed tiles are hit the turn after next. Time to get clear, or to push someone in.'],
  ['free', (s) => s.free, 'A kill earns a free step. The foes stand still until you take it.'],
  ['skill', (s) => runActions(s).some((a) => a.type === 'skill'), 'Skills burn ember, and kills bring more. Tap yours to see what it would do here, then swipe a way.'],
  ['barrel', (s) => near(s, 'barrel'), 'Walk into a barrel to send it rolling. It blows up where it stops.'],
  ['brazier', (s) => near(s, 'brazier'), 'Walk into a brazier to tip its coals ahead of you. Oil burns all at once.'],
  ['spikes', (s) => s.tiles.includes('spikes'), 'Spikes come up every third turn. A foe shoved onto them is hurt at once.'],
  ['pit', (s) => s.tiles.includes('pit') && s.mobs.length, 'Anything shoved into a pit is gone, unless it can fly.'],
  ['cracked', (s) => s.tiles.includes('cracked'), 'Cracked stone breaks when a blast or a flying foe hits it. There is a chest behind this one.'],
  ['cursed', (s) => near(s, 'cursed'), 'A cursed chest holds 10 gems, and company.'],
];

function tips(session) {
  const { state, mode } = session;
  if (mode === 'trial' || !$('#toast').hidden || state.status !== 'play' || state.cleared) return;
  const tip = TIPS.find(([id, applies]) => applies(state) && store.firstTime(id));
  if (!tip) return;
  session.moves = 0;
  showToast(tip[2], true);
}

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

function setEmber(ember, maxEmber) {
  const box = $('#ember');
  if (box.childElementCount !== maxEmber) {
    box.textContent = '';
    for (let i = 0; i < maxEmber; i++) box.append(document.createElement('i'));
  }
  [...box.children].forEach((pip, i) => pip.classList.toggle('on', i < ember));
  box.classList.toggle('full', ember === maxEmber);
  box.setAttribute('aria-label', `${ember} of ${maxEmber} ember`);
}

function setCombo(n, clock) {
  const box = $('#combo');
  box.hidden = n < 2;
  if (n >= 2) box.innerHTML = `Chain <b>x${n}</b> ${'<i></i>'.repeat(clock)}`;
}

const gemText = ({ state, mode }) => (mode === 'trial' ? `${state.gemsGot}/${state.gemsTotal}` : number(state.hero.gems));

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
  $('#ember').hidden = !hero.skills.length;
  setEmber(hero.ember, hero.maxEmber);
  setCombo(state.combo, state.comboClock);
  syncSlots(session);
  syncWays(session);
  syncHints(session);
}

// With the floor quiet there is nothing left to fight, only a way down to choose.
function syncWays({ state, mode }) {
  const box = $('#ways');
  const open = mode !== 'trial' && state.cleared && state.status === 'play';
  $('#dock').hidden = open;
  box.hidden = !open;
  if (!open) return;
  box.innerHTML = state.exits.map(({ gate }, i) => `<button class="way" data-way="${i}">${picture(gate, 44)}<span><b>${GATES[gate].name}</b><small>${GATES[gate].text}</small></span></button>`).join('');
  paintPictures(box);
}
$('#ways').addEventListener('click', (event) => {
  const el = event.target.closest('[data-way]');
  if (el) leave(Number(el.dataset.way));
});

function leave(i) {
  if (!ready()) return;
  stopTravel();
  disarm();
  perform({ type: 'leave', i });
}

// Slots for skills and carried things. Every slot keeps its place, so the thumb learns where it is.
function syncSlots(session) {
  const { state, armed } = session;
  const { hero } = state;
  const legal = new Set((state.status === 'play' ? runActions(state) : []).map((a) => (a.type === 'skill' ? `skill${a.slot}` : a.item)));
  const slotHtml = ({ key, icon, label, count, cost, plus, hint }) => {
    if (count === 0) return '<span class="slot none"></span>';
    const corner = cost === undefined ? `<span class="count">${count}</span>` : `<span class="cost">${'<i></i>'.repeat(cost) || 'free'}</span>`;
    return `<button class="slot" data-key="${key}" aria-label="${label}">${picture(icon, cost === undefined ? 34 : 42)}<small>${label}${plus ? ' +' : ''}</small>${corner}<kbd>${hint}</kbd></button>`;
  };
  const paint = (box, slots) => {
    const signature = JSON.stringify(slots);
    if (box.dataset.signature !== signature) {
      box.dataset.signature = signature;
      box.innerHTML = slots.map(slotHtml).join('');
      paintPictures(box);
    }
    for (const el of box.querySelectorAll('[data-key]')) {
      el.classList.toggle('useless', !legal.has(el.dataset.key));
      el.classList.toggle('armed', armed?.key === el.dataset.key);
      el.setAttribute('aria-pressed', armed?.key === el.dataset.key);
    }
  };
  paint($('#skills'), hero.skills.map((skill, i) => ({
    key: `skill${i}`, icon: skill.id, label: SKILLS[skill.id].name, cost: skillCost(state, skill), plus: skill.plus, hint: i + 1,
  })));
  paint($('#items'), CARRIED.map((item, i) => ({ key: item, icon: item, label: ITEMS[item].name.split(' ')[0], count: hero.inv[item], hint: i + 4 })));
}

/**
 * What an action would do before the foes answer, for drawing:
 * {dir, to, tiles, path: [from, to], pushes: [{from, to, falls}], marks: [{x, y, damage, dies}], hurt}
 */
function outcome(state, action) {
  const { events } = preview(state, action);
  const { hero } = state;
  const out = { dir: action.dx === undefined ? null : { dx: action.dx, dy: action.dy }, to: null, tiles: [], path: null, pushes: [], marks: [], hurt: 0 };
  // A mimic must not be given away.
  const marks = new Map(state.mobs.filter((m) => !m.hidden).map((m) => [m.id, { x: m.x, y: m.y, damage: 0, dies: false }]));
  for (const e of events) {
    const mark = marks.get(e.id);
    if (e.type === 'hurt' && e.id === 0) out.hurt += e.amount;
    else if (e.type === 'hurt' && mark) mark.damage += e.amount;
    else if (e.type === 'die' && mark) mark.dies = true;
    else if (e.type === 'move' && e.id === 0) {
      if (e.how !== 'step') out.path = [e.from, e.to];
      if (e.how !== 'shove') out.to = e.to;
    } else if (e.type === 'move') out.pushes.push({ id: e.id, from: e.from, to: e.to });
    else if (e.type === 'fall' && mark) {
      const push = out.pushes.find((p) => p.id === e.id);
      if (push) Object.assign(push, { to: e.at, falls: true });
      else out.pushes.push({ id: e.id, from: { x: mark.x, y: mark.y }, to: e.at, falls: true });
    } else if (e.type === 'explode' || e.type === 'fire') out.tiles.push(...e.tiles);
    else if (e.type === 'skill') {
      out.tiles.push(...e.tiles);
      if (e.id === 'bolt' || e.id === 'lure') out.to = e.tiles.at(-1);
    } else if (e.type === 'roll') out.path = [e.from, e.to];
    else if (e.type === 'throw') Object.assign(out, { path: [{ x: hero.x, y: hero.y }, e.path.at(-1)], to: e.path.at(-1) });
  }
  // A tile named twice would be painted twice as strong.
  out.tiles = [...new Map(out.tiles.map((t) => [t.y * state.w + t.x, t])).values()];
  out.marks = [...marks.values()].filter((m) => m.damage || m.dies);
  return out;
}

// What walking into the things beside the hero would do.
function syncHints({ state }) {
  const options = [];
  for (const [dx, dy] of state.status === 'play' ? DIRS : []) {
    const [x, y] = [state.hero.x + dx, state.hero.y + dy];
    const mob = state.mobs.some((m) => m.x === x && m.y === y && !m.dug && !m.hidden);
    const thing = state.items.some((i) => i.x === x && i.y === y && (i.kind === 'barrel' || i.kind === 'brazier'));
    const action = { type: 'move', dx, dy };
    if ((mob || thing) && isLegal(state, action)) options.push(outcome(state, action));
  }
  view.setHints(options);
}

// Sends a picked-up thing from the board to its place in the HUD.
function fly(kind, at, target, delay = 0) {
  if (reducedMotion()) return;
  const from = view.screenOf(at.x, at.y);
  const box = target.getBoundingClientRect();
  if (!box.width) return;
  const icon = art.icon(kind, 30);
  $('#flyers').append(icon);
  const move = (x, y, k) => `translate(${x - 15}px, ${y - 15}px) scale(${k})`;
  const side = (Math.random() - 0.5) * 50;
  icon.animate(
    [
      { transform: move(from.x, from.y, 0.6) },
      { transform: move(from.x + side, from.y - 30, 1.3), offset: 0.35 },
      { transform: move(box.left + box.width / 2, box.top + box.height / 2, 0.6) },
    ],
    { duration: 480, delay, easing: 'cubic-bezier(0.5, 0, 0.6, 1)', fill: 'backwards' },
  ).onfinish = () => icon.remove();
}

const slotOf = (key) => $(`#items [data-key="${key}"]`) ?? $('#items');

const SOUNDS = {
  block: 'ward', clang: 'clang', heavy: 'thud', crash: 'thud', fall: 'fall', ignite: 'ignite', fire: 'burn', roll: 'roll', tip: 'ignite', lit: 'tick',
  gust: 'gust', chain: 'chain', dig: 'burrow', ward: 'hex', reveal: 'bite', rage: 'roar', shoot: 'knife', explode: 'bomb', slam: 'bomb', free: 'free', bribe: 'coin',
  floorDone: 'stairs', dead: 'death', win: 'victory', boon: 'boon', clear: 'clear', dusk: 'raise', destroy: 'thud', revive: 'unlock', quick: 'free',
  attack: 'hit', heal: 'heal', die: 'kill', throw: 'knife', spawn: 'raise', pay: 'gem',
};
const MOVE_SOUNDS = { blink: 'blink', shove: 'shove', charge: 'dash', leap: 'whirl', erupt: 'erupt', leave: 'dash' };
const HEAVY_BLOWS = ['leap', 'slam', 'gust', 'dive', 'chain'];

// Sound, buzz and HUD changes, in step with the animation.
function onEvent(session, event) {
  if (game !== session) return;
  const { state, heard } = session;
  const { hero } = state;
  const hearts = (hp) => setHearts(hp, hero.maxHp, hero.shield);
  // The same noise from six foes at once is still one noise.
  const sound = (name, arg) => {
    if (heard.has(name)) return;
    heard.add(name);
    setTimeout(() => heard.delete(name), 45);
    audio.play(name, arg);
  };
  if (SOUNDS[event.type]) sound(SOUNDS[event.type]);
  switch (event.type) {
    case 'move':
      if (MOVE_SOUNDS[event.how]) sound(MOVE_SOUNDS[event.how]);
      else if (event.how === 'step' && event.id === 0) sound('step');
      break;
    case 'attack':
      if (event.id === 0) audio.buzz(12);
      break;
    case 'crash':
      audio.buzz(18);
      break;
    case 'hurt':
      if (event.by === 'spikes') sound('impale');
      if (event.id !== 0) break;
      sound('hurt');
      audio.buzz([40, 30, 60]);
      hearts(event.hp);
      break;
    case 'heal':
    case 'revive':
      hearts(event.hp);
      break;
    case 'block':
      hearts(hero.hp);
      break;
    case 'combo':
      if (event.n >= 2) sound('combo', event.n);
      setCombo(event.n, 3);
      break;
    case 'ember':
      for (let i = 0; i < event.amount; i++) fly('ember', event.at, $('#ember'), i * 70);
      setEmber(event.ember, hero.maxEmber);
      if (event.ember === hero.maxEmber) sound('emberFull');
      else sound('ember', Math.max(1, event.ember));
      break;
    case 'pay':
      if (session.mode !== 'trial') for (let i = 0; i < Math.min(6, event.amount); i++) fly('gem', event.at, $('#gems'), i * 45);
      break;
    case 'pickup': {
      const { kind } = event.item;
      if (kind === 'gem' || kind === 'hoard') {
        if (session.mode === 'trial') fly('gem', event.at, $('#gems'));
        break;
      }
      sound(kind === 'key' ? 'key' : 'item');
      audio.buzz(8);
      syncSlots(session);
      fly(kind, event.at, kind === 'key' ? $('#keys') : kind === 'heart' ? $('#hearts') : slotOf(kind));
      break;
    }
    case 'open':
      if (event.tile === 'chest') {
        sound('chest');
        syncSlots(session);
        showToast(event.loot === 'gems' ? 'The chest held 5 gems!' : `The chest held a ${event.loot === 'key' ? 'key' : ITEMS[event.loot].name.toLowerCase()}!`);
        if (event.loot !== 'gems') fly(event.loot, event.at, event.loot === 'key' ? $('#keys') : slotOf(event.loot));
      } else sound(event.tile === 'cursed' ? 'curse' : 'door');
      break;
    case 'use':
      if (event.item === 'potion' || event.item === 'frost') sound(event.item);
      break;
    case 'skill':
      sound(event.id);
      audio.buzz(20);
      break;
    case 'explode':
    case 'slam':
      audio.buzz(60);
      break;
    case 'telegraph':
      sound(HEAVY_BLOWS.includes(event.kind) ? 'tension' : 'tick');
      break;
    case 'dead':
      audio.buzz([80, 60, 160]);
      break;
    default:
  }
}

// ---------------------------------------------------------------- turns

const ready = () => game && overlay.hidden && game.state.status === 'play';

// Plays one action on the board. While a turn is still animating, the newest action waits its turn.
async function perform(action) {
  const session = game;
  if (!session) return;
  if (session.busy) {
    session.buffered = action;
    view.hurry();
    return;
  }
  const { state } = session;
  if (!runActions(state).some((a) => tokenOf(a) === tokenOf(action))) return refuse(session, action);
  if (action.type === 'move' && leavesTooSoon(session, action)) return;
  session.busy = true;
  const events = advance(session, action);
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
    const pause = state.status === 'choosing' ? (action.type === 'reroll' ? 0 : 650) : state.status === 'floorDone' ? 450 : 1100;
    later(session, pause, () => (result ? showResult(session, result) : showNext(session)));
    return;
  }
  announceFeats(session);
  if (events.some((e) => e.type === 'hurt' && e.id === 0)) {
    session.buffered = null;
    stopTravel();
    if (state.hero.hp === 1) audio.play('heartbeat');
  }
  if (session.buffered) {
    const queued = session.buffered;
    session.buffered = null;
    perform(queued);
  } else if (session.travel) travelOn(session);
  else tips(session);
}

// One step of the run, written into its log.
function advance(session, action) {
  const { state, events } = play(session.state, action);
  session.state = state;
  session.log.push(tokenOf(action));
  return events;
}

function refuse(session, action) {
  const { state } = session;
  stopTravel();
  if (action.type !== 'move') return;
  view.nudge(action.dx, action.dy);
  audio.play('bump');
  const tile = state.tiles[(state.hero.y + action.dy) * state.w + state.hero.x + action.dx];
  if (tile === 'locked') showToast('Locked. Find a key.');
  if (tile === 'stairs') showToast('Barred, until every foe is down.');
}

// Walking out on a fight costs the boon, so that takes a second push.
function leavesTooSoon(session, { dx, dy }) {
  const { state } = session;
  const { hero } = state;
  if (!state.reward || state.cleared || session.warned || state.tiles[(hero.y + dy) * state.w + hero.x + dx] !== 'stairs') return false;
  session.warned = true;
  stopTravel();
  view.nudge(dx, dy);
  audio.play('bump');
  showToast('Leave now and you get no boon. Step again to go.');
  return true;
}

function later(session, ms, fn) {
  session.busy = true;
  setTimeout(() => {
    if (game !== session) return;
    session.busy = false;
    fn();
  }, ms);
}

function killerOf(events) {
  const by = events.find((e) => e.type === 'dead')?.by;
  return { by, text: KILLERS[by] ?? 'The deep claimed you.' };
}

// Banks a run that is over, however it ended.
function closeBooks(mode, state, date) {
  const won = state.status === 'won';
  const score = runScore(state);
  const first = mode === 'daily' && !store.dailyResult(date);
  const record = score > store.bestScore();
  const spoils = endRun(store.profile(), state);
  store.recordRun(score, won);
  if (first) store.recordDaily(date, { score, floor: state.run.depth, won });
  store.clearRun(mode);
  return { score, won, record, practice: mode === 'daily' && !first, ...spoils };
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
  countBoons(events);
  if (state.status === 'dead') return { ...closeBooks(mode, state, session.date), killer: killerOf(events) };
  if (state.status === 'won') return closeBooks(mode, state, session.date);
  if (events.some((e) => e.type === 'clear')) {
    session.feats = checkFeats(store.profile(), state);
    store.saveProfile();
  }
  saveSession(session);
  return null;
}

function countBoons(events) {
  const { taken } = store.profile();
  for (const e of events) if (e.type === 'boon') taken[e.id] = (taken[e.id] ?? 0) + 1;
  store.saveProfile();
}

function announceFeats(session) {
  if (!session.feats.length) return;
  const names = session.feats.map((id) => (FEATS[id].hero ? `${HEROES[FEATS[id].hero].name} will go down for you now` : `${FEATS[id].name}, ${FEATS[id].gems} gems for the den`));
  session.feats = [];
  audio.play('unlock');
  showToast(`Feat done: ${names.join('; ')}.`);
}

function swipe(dx, dy) {
  if (!ready()) return;
  stopTravel();
  if (game.armed?.aimed) return release(dx, dy);
  disarm();
  perform({ type: 'move', dx, dy });
}

function press() {
  if (!game?.travel) return false;
  stopTravel();
  return true;
}

function tap(x, y) {
  if (!ready()) return;
  const session = game;
  const { state, armed } = session;
  const dx = x - state.hero.x;
  const dy = y - state.hero.y;
  if (armed) {
    if (!armed.aimed) return release();
    if (!dx && !dy) return disarm();
    return Math.abs(dx) > Math.abs(dy) ? release(Math.sign(dx), 0) : release(0, Math.sign(dy));
  }
  const way = state.cleared ? state.exits.findIndex((e) => e.x === x && e.y === y) : -1;
  if (way >= 0) return leave(way);
  if (!dx && !dy) return perform({ type: 'wait' });
  if (Math.abs(dx) + Math.abs(dy) === 1) return perform({ type: 'move', dx, dy });
  const mob = state.mobs.find((m) => m.x === x && m.y === y && !m.hidden);
  if (mob) {
    const affix = AFFIXES[mob.affix];
    return showToast(`${affix ? `${affix.name} ` : ''}${FOES[mob.kind].name}: ${FOES[mob.kind].text}${affix ? ` ${affix.text}` : ''}`);
  }
  if (session.busy || !pathStep(state, x, y)) return;
  session.travel = { x, y, foes: state.mobs.length };
  view.setMarker(session.travel);
  travelStep(session);
}

function travelStep(session) {
  const { travel, state } = session;
  if (game !== session || !travel) return;
  const step = pathStep(state, travel.x, travel.y);
  if (!step) return stopTravel();
  perform({ type: 'move', ...step });
  view.setMarker(session.travel);
}

// Keeps walking unless a foe is close or the hero stands in the way of a blow.
function travelOn(session) {
  const { travel, state } = session;
  const { hero } = state;
  const alarm = state.mobs.some((m) => !m.hidden && Math.abs(m.x - hero.x) + Math.abs(m.y - hero.y) <= 2)
    || state.threats.some((t) => t.damage && t.x === hero.x && t.y === hero.y) || state.mobs.length > travel.foes;
  if (alarm || (hero.x === travel.x && hero.y === travel.y)) return stopTravel();
  view.setMarker(travel);
  clearTimeout(session.travelTimer);
  session.travelTimer = setTimeout(() => travelStep(session), 10);
}

function stopTravel() {
  if (!game) return;
  clearTimeout(game.travelTimer);
  game.travel = null;
  view.setMarker(null);
}

// ---------------------------------------------------------------- aiming

function arm(key) {
  const session = game;
  stopTravel();
  if (session.busy) view.finish();
  const { state } = session;
  const slot = key.startsWith('skill') ? Number(key.slice(5)) : null;
  const skill = slot === null ? null : state.hero.skills[slot];
  const base = skill ? { type: 'skill', slot } : { type: 'use', item: key };
  const aimed = skill ? SKILLS[skill.id].aim : AIMED_ITEMS.includes(key);
  const actions = (aimed ? DIRS.map(([dx, dy]) => ({ ...base, dx, dy })) : [base]).filter((a) => isLegal(state, a));
  if (!actions.length) {
    audio.play('deny');
    return showToast(whyNot(state, skill, key));
  }
  const aim = { color: AIM_COLORS[skill?.id ?? key], options: key === 'potion' ? [] : actions.map((a) => outcome(state, a)), dir: null };
  session.armed = { key, base, aimed, aim };
  view.setAim(aim);
  audio.play('tap');
  const { name, text } = skill ? SKILLS[skill.id] : ITEMS[key];
  showToast(`${name}: ${text} ${aimed ? 'Swipe or tap a direction.' : 'Tap again to use it.'}`, true);
  syncSlots(session);
}

function whyNot(state, skill, key) {
  if (skill) {
    const cost = skillCost(state, skill);
    if (state.hero.ember < cost) return `Not enough ember. ${SKILLS[skill.id].name} costs ${cost}. Kills bring more.`;
    return skill.id === 'heave' ? 'Stand next to a foe to heave it.' : 'Nothing for that to do from here.';
  }
  if (key === 'potion') return state.hero.boons.includes('hunger') ? 'Red Hunger lets nothing else heal you.' : 'Already at full health.';
  return key === 'frost' ? 'No foes in sight.' : 'No room to use that here.';
}

function release(dx, dy) {
  const { base, aimed } = game.armed;
  const action = aimed ? { ...base, dx, dy } : base;
  if (!isLegal(game.state, action)) return audio.play('bump');
  disarm();
  perform(action);
}

function disarm() {
  if (!game?.armed) return;
  game.armed = null;
  view.setAim(null);
  hideToast();
  syncSlots(game);
}

function pressSlot(key) {
  if (!ready()) return;
  const { armed } = game;
  if (armed?.key !== key) {
    disarm();
    arm(key);
  } else if (armed.aimed) disarm();
  else release();
}

// A slot can be tapped, or dragged towards where it should go.
for (const box of [$('#skills'), $('#items')]) {
  let drag = null;
  const lean = (event) => {
    const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
    if (Math.hypot(dx, dy) < 26) return null;
    return Math.abs(dx) > Math.abs(dy) ? { dx: Math.sign(dx), dy: 0 } : { dx: 0, dy: Math.sign(dy) };
  };
  box.addEventListener('pointerdown', (event) => {
    const el = event.target.closest('[data-key]');
    if (!el || event.button > 0) return;
    drag = { id: event.pointerId, key: el.dataset.key, x: event.clientX, y: event.clientY, moved: false };
    box.setPointerCapture(event.pointerId);
  });
  box.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id || !ready()) return;
    const dir = lean(event);
    if (dir && !drag.moved) {
      drag.moved = true;
      if (game.armed?.key !== drag.key) {
        disarm();
        arm(drag.key);
      }
    }
    if (drag.moved && game.armed) game.armed.aim.dir = dir;
  });
  box.addEventListener('pointerup', (event) => {
    if (event.pointerId !== drag?.id) return;
    const { key, moved } = drag;
    const dir = lean(event);
    drag = null;
    if (!moved) return pressSlot(key);
    if (!ready() || !game.armed) return;
    if (dir) release(dir.dx, dir.dy);
    else disarm();
  });
  box.addEventListener('pointercancel', () => {
    drag = null;
    disarm();
  });
}

function wait() {
  if (!ready()) return;
  stopTravel();
  disarm();
  perform({ type: 'wait' });
}
// A second finger never makes a click, so this goes by the press; a click with no press behind it is from the keyboard.
$('#wait').addEventListener('pointerdown', (event) => event.button || wait());
$('#wait').addEventListener('click', (event) => event.detail || wait());
$('#build').addEventListener('click', showBuild);

const KEYS = {
  ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0],
  w: [0, -1], d: [1, 0], s: [0, 1], a: [-1, 0], k: [0, -1], l: [1, 0], j: [0, 1], h: [-1, 0],
};
let lastKey = 0;

document.addEventListener('keydown', (event) => {
  if (!game || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key === 'Escape') {
    if (game.armed) disarm();
    else if (overlay.hidden) showPause();
    else if (overlay.querySelector('[data-action="resume"]')) closeOverlay();
    return;
  }
  if (!overlay.hidden) {
    // Number keys pick from a sheet of cards.
    const card = overlay.querySelectorAll('.card')[Number(key) - 1];
    if (card && !event.repeat) card.click();
    return;
  }
  if (!ready()) return;
  const dir = KEYS[key];
  const slot = /^[1-8]$/.test(key) ? (key < 4 ? `skill${key - 1}` : CARRIED[key - 4]) : key === 'Enter' ? game.armed?.key : null;
  const waiting = key === ' ' || key === '.';
  if (!dir && !slot && !waiting && key !== 'b') return;
  event.preventDefault();
  if (event.repeat && (slot || performance.now() - lastKey < 130)) return;
  lastKey = performance.now();
  if (dir) swipe(...dir);
  else if (waiting) wait();
  else if (key === 'b') showBuild();
  else if (!$('#ways').hidden && $(`[data-way="${key - 1}"]`)) leave(key - 1);
  else if ($(`[data-key="${slot}"]`)) pressSlot(slot);
});

// ---------------------------------------------------------------- overlays

function openOverlay(html, actions, kind = '') {
  overlay.innerHTML = `<div class="sheet ${kind}" role="dialog" aria-modal="true">${html}</div>`;
  overlay.hidden = false;
  overlay.scrollTop = 0;
  overlay.onclick = (event) => {
    const el = event.target.closest('[data-action]');
    if (el) actions[el.dataset.action]?.(el);
  };
  paintPictures(overlay);
}

function closeOverlay() {
  overlay.hidden = true;
  overlay.innerHTML = '';
  overlay.onclick = null;
}

const CONTROLS = `<h3>Controls</h3>
  <dl class="controls">
    <dt>Step or strike</dt><dd>Swipe, or tap the tile beside you</dd>
    <dt>Walk</dt><dd>Tap a far tile. Touch again to stop</dd>
    <dt>Wait</dt><dd>Tap your hero or Wait</dd>
    <dt>Read a foe</dt><dd>Tap one that is not beside you</dd>
    <dt>Skill or item</dt><dd>Tap it, then swipe or tap a direction, or tap it again if it needs no aim</dd>
    <dt>Quick aim</dt><dd>Drag from its button and let go</dd>
    <dt>Cancel aim</dt><dd>Tap it again, or tap your hero</dd>
    <dt>Boons</dt><dd>Top right button</dd>
    <dt>Pause</dt><dd>Top left button</dd>
  </dl>
  <h3>Keys</h3>
  <dl class="controls">
    <dt>Step or aim</dt><dd>Arrows, WASD or HJKL</dd>
    <dt>Wait</dt><dd>Space or .</dd>
    <dt>Skills</dt><dd>1 to 3</dd>
    <dt>Items</dt><dd>4 to 8</dd>
    <dt>Use, no aim</dt><dd>Same number again, or Enter</dd>
    <dt>Pick a card or stair</dt><dd>Number keys</dd>
    <dt>Boons</dt><dd>B</dd>
    <dt>Pause, resume</dt><dd>Esc (cancels an aim first)</dd>
  </dl>`;

function showPause() {
  const session = game;
  if (!session || session.state.status !== 'play') return;
  stopTravel();
  disarm();
  hideToast();
  const { mode } = session;
  const soundLabel = () => (store.isMuted() ? 'Sound & buzz: off' : 'Sound & buzz: on');
  openOverlay(
    `<h2>Paused</h2>
     ${mode === 'trial' ? '' : '<p>Your run is saved after every turn.</p>'}
     ${button('resume', 'Resume', 'primary')}
     ${mode === 'trial' ? button('restart', 'Restart') : button('giveup', 'End this run')}
     ${button('sound', soundLabel())}
     ${button('quit', mode === 'trial' ? 'Trials' : 'Save and quit', 'ghost')}
     ${CONTROLS}`,
    {
      resume: closeOverlay,
      restart: () => startGame(session.params),
      // A run cannot be got back, so that takes a second tap. One not yet begun is nothing to put on record.
      giveup: (el) => {
        if (!session.log.length) {
          store.clearRun(mode);
          return go('');
        }
        if (!el.dataset.sure) {
          el.dataset.sure = true;
          el.textContent = 'Tap again to end it';
          return;
        }
        showResult(session, { ...closeBooks(mode, session.state, session.date), killer: { text: 'You turned back.' } });
      },
      sound: (el) => {
        store.toggleMuted();
        audio.sync();
        el.textContent = soundLabel();
      },
      quit: () => (mode === 'trial' ? back('#trials') : go('')),
    },
  );
}
$('#pause').addEventListener('click', showPause);

const line = (icon, title, text, kind = '') => `<div class="line ${kind}">${picture(icon, 44)}<span><b>${title}</b><small>${text}</small></span></div>`;

function showBuild() {
  if (!ready()) return;
  const { hero } = game.state;
  stopTravel();
  disarm();
  const boons = [...new Set(hero.boons)].map((id) => {
    const n = hero.boons.filter((other) => other === id).length;
    return line(id, `${BOONS[id].name}${n > 1 ? ` x${n}` : ''}`, BOONS[id].text);
  });
  openOverlay(
    `<h2>${HEROES[hero.kind].name}</h2>
     <p>${HEROES[hero.kind].knack}</p>
     ${hero.skills.map(({ id, plus }) => line(id, `${SKILLS[id].name}${plus ? ' +' : ''}`, `${SKILLS[id].text}${plus ? ` ${SKILLS[id].plus}` : ''}`)).join('')}
     ${boons.join('') || '<p>No boons yet. Clear a floor to choose one.</p>'}
     ${button('resume', 'Back to it', 'primary')}`,
    { resume: closeOverlay },
  );
}

// Whatever comes after the board has gone quiet: a boon, a stop or the next floor.
function showNext(session) {
  if ($('#toast').dataset.tip === 'true') hideToast();
  const { status } = session.state;
  if (status === 'choosing') showOffer(session);
  else if (status === 'stop') showStop(session);
  else if (status === 'floorDone') descend(session);
}

function descend(session) {
  advance(session, { type: 'descend' });
  saveSession(session);
  closeOverlay();
  if (session.state.status === 'stop') showStop(session);
  else showFloor(session);
}

const purse = ({ hero }) => `<div class="purse"><span>${picture('heart', 22)}${hero.hp}/${hero.maxHp}</span>${gems(hero.gems)}</div>`;

function showOffer(session) {
  const { state } = session;
  const cost = rerollCost(state);
  const act = (action) => {
    closeOverlay();
    perform(action);
  };
  openOverlay(
    `<h2>${state.offer.rare ? 'A rare find' : `Floor ${state.run.depth} is quiet`}</h2>
     ${purse(state)}
     ${state.choices.map((id, i) => boonCard(id, { attributes: `data-action="pick" data-id="${id}" style="animation-delay:${0.06 + i * 0.08}s"` })).join('')}
     <div class="pair">
       ${button('reroll', `Look again ${gems(cost)}`, '', state.hero.gems >= cost ? '' : 'disabled')}
       ${button('skip', `Leave them, take ${gems(SKIP_GEMS)}`)}
     </div>`,
    {
      pick: (el) => act({ type: 'boon', id: el.dataset.id }),
      reroll: () => {
        audio.play('coin');
        act({ type: 'reroll' });
      },
      skip: () => act({ type: 'skip' }),
    },
  );
}

const STOPS = {
  market: 'Everything has a price. Most of it is fair.', hearth: 'Warm hands. Choose one.', forge: 'The anvil is hot. Choose one.',
  altar: 'It does not take gems.', vault: 'Open as many as you dare. One of them bites, and then the rest slam shut.',
};

// What a stop has on offer: [picture, title, words].
function describe({ kind, id, gain, loot }, open) {
  if (kind === 'chest') {
    if (!open) return ['chest', 'Shut tight', ''];
    return loot.kind === 'bite' ? ['mimic', 'It bit you!', `${loot.gain} hearts gone.`] : describe(loot, true);
  }
  switch (kind) {
    case 'boon': return [id, BOONS[id].name, BOONS[id].text + (gain ? ` Comes with ${gain} gems.` : '')];
    case 'item': return [id, ITEMS[id].name, ITEMS[id].text];
    case 'skill': return [id, `Learn ${SKILLS[id].name}`, SKILLS[id].text];
    case 'temper': return [id, `Temper ${SKILLS[id].name}`, SKILLS[id].plus];
    case 'heal': return ['potion', 'Rest', `Heal ${gain} hearts.`];
    case 'heart': return ['heart', 'A stouter heart', `${gain} more heart, and it comes full.`];
    case 'wick': return ['ember', 'A longer wick', `Hold ${gain} more ember, and fill up now.`];
    default: return ['gem', `${gain} gems`, ''];
  }
}

function costOf({ cost = {} }) {
  if (cost.gems) return gems(cost.gems);
  if (cost.maxHp) return `<span class="blood">${picture('heart', 20)}${cost.maxHp} heart, for good</span>`;
  return cost.hp ? `<span class="blood">${picture('heart', 20)}${cost.hp} hearts</span>` : '';
}

function stopCard(state, option, i) {
  const open = option.done || option.closed;
  const [icon, title, text] = describe(option, open);
  const { rarity, fam } = (option.kind === 'boon' && BOONS[option.id]) || {};
  const tone = RARITIES[rarity] ?? '';
  return `<button class="card ${tone} ${option.done ? 'spent' : option.closed ? 'closed' : ''}" data-action="take" data-i="${i}" ${canTake(state, i) ? '' : 'disabled'}>
    ${picture(icon, state.stop.gate === 'vault' ? 64 : 48)}
    <span>${tone ? `<em>${tone}${rarity ? ` · ${FAMILIES[fam]}` : ''}</em>` : ''}<b>${title}</b>${text ? `<small>${text}</small>` : ''}${option.done || option.cost?.gems ? '' : costOf(option)}</span>${option.cost?.gems && !option.done ? costOf(option) : ''}</button>`;
}

function showStop(session, scroll = 0) {
  const { state } = session;
  const { gate, options, many } = state.stop;
  const waiting = !many && options.some((o, i) => canTake(state, i));
  openOverlay(
    `<div class="stop-head">${picture(gate, 52)}<span><h2>${GATES[gate].name}</h2><p>${STOPS[gate]}</p></span></div>
     ${purse(state)}
     <div class="offers ${gate}">${options.map((option, i) => stopCard(state, option, i)).join('')}</div>
     ${button('on', state.run.depth + 1 === FLOORS ? 'Down to the last floor' : 'Go on down', waiting ? '' : 'primary')}`,
    {
      take: (el) => {
        const option = options[Number(el.dataset.i)];
        const events = advance(session, { type: 'take', i: Number(el.dataset.i) });
        countBoons(events);
        saveSession(session);
        const bit = events.some((e) => e.type === 'bite');
        if (bit) audio.buzz([40, 30, 60]);
        audio.play(bit ? 'bite' : gate === 'altar' ? 'curse' : { boon: 'boon', chest: 'chest', heal: 'heal', item: 'buy' }[option.kind] ?? 'unlock');
        showStop(session, overlay.scrollTop);
      },
      on: () => descend(session),
    },
    options.some((o) => o.done) ? 'still' : '',
  );
  overlay.scrollTop = scroll;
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
  hideToast();
  if (session.mode === 'trial') showTrialResult(session, result);
  else showRunResult(session, result);
}

const portraitOf = ({ by }) => (by ? `<div class="portrait">${picture(KILLER_ICONS[by] ?? (FOES[by] ? by : 'doom'), 96)}</div>` : '');

function showTrialResult(session, { stars, killer }) {
  const { n, state } = session;
  const actions = {
    next: () => go(`#trial=${n + 1}`, true),
    retry: () => startGame(session.params),
    levels: () => back('#trials'),
  };
  if (killer) {
    openOverlay(`<h2>Your light went out</h2>${portraitOf(killer)}<p>${killer.text}</p>${button('retry', 'Try again', 'primary')}${button('levels', 'Trials', 'ghost')}`, actions, 'lost');
    return;
  }
  const check = (on, text) => `<li class="${on ? 'on' : ''}">${on ? '✓' : '·'} ${text}</li>`;
  openOverlay(
    `<h2>${n === TRIAL_COUNT ? 'The last trial, done!' : 'Trial complete!'}</h2>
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

// How most of the foes went, for the end of the tale.
const WAYS = {
  crash: 'against walls', pit: 'down pits', fire: 'by fire', blast: 'in blasts', foe: 'by each other', spikes: 'on spikes', hero: 'by hand', skill: 'by skill', knife: 'by knife',
};
const waysOf = (tally) => Object.keys(WAYS).filter((k) => tally[k]).sort((a, b) => tally[b] - tally[a]).slice(0, 3).map((k) => `${tally[k]} ${WAYS[k]}`).join(', ');

function showRunResult(session, { score, won, record, practice, killer, bank, feats, tier }) {
  const { mode, state, options, date } = session;
  const { hero, run } = state;
  const { kills, turns, tally } = totals(state);
  const link = `${location.origin === 'null' ? location.href.split('#')[0] : location.origin + location.pathname}#seed=${options.seed}`;
  const summary = `${won ? 'got to the bottom' : `reached floor ${run.depth} of ${FLOORS}`} as ${HEROES[run.hero].name}`;
  let note = record ? '<b>New best!</b>' : `Best ${number(store.bestScore())}`;
  if (mode === 'daily') note = practice ? `Practice. Today’s score is ${number(store.dailyResult(date).score)}.` : `${store.dailyStreak()}-day streak`;
  const news = feats.map((id) => {
    const { name, text, hero: opened, gems: pay } = FEATS[id];
    return opened ? line(opened, name, `${HEROES[opened].name} will go down for you now.`, 'news') : line('gem', name, `${text} ${pay} gems for the den.`, 'news');
  });
  if (tier) news.push(line('skull', TIERS[tier].name, `A harder Descent is open. ${TIERS[tier].text}`, 'news'));
  openOverlay(
    `<h2>${won ? 'The deep is quiet' : killer.by ? 'Your light went out' : 'Back in the daylight'}</h2>
     ${won ? `<div class="portrait">${picture(run.hero, 96)}</div>` : portraitOf(killer)}
     <p>${won ? 'You brought down its ruler and came back up.' : `${killer.text}<br>Floor ${run.depth} of ${FLOORS} · ${state.name}`}</p>
     <div class="final">0</div><small class="note">score · ${note}</small>
     ${news.join('')}
     <div class="build">${[...hero.skills.map((k) => k.id), ...hero.boons].map((id) => picture(id, 34)).join('')}</div>
     <p class="tale">${plural(kills, 'foe')} felled in ${plural(turns, 'turn')}${kills ? `: ${waysOf(tally)}` : ''}.${tally.bestCombo > 1 ? ` Best chain x${tally.bestCombo}.` : ''}</p>
     <p>${gems(bank)} for the den</p>
     ${button('again', mode === 'descent' ? 'Go again' : 'Play again', 'primary')}
     <div class="pair">${mode === 'descent' ? button('setup', 'Change hero') : button('share', 'Share')}${button('den', 'The den')}</div>
     ${button('home', 'Home', 'ghost')}`,
    {
      again: () => startGame(session.params),
      setup: () => go('#setup', true),
      den: () => go('#den', true),
      share: (el) => share(mode === 'daily' ? `Emberdeep Daily ${date}: I ${summary}, ${number(score)} points` : `Emberdeep: I ${summary}, ${number(score)} points. Try it: ${link}`, el),
      home: () => go(''),
    },
    won ? 'won' : 'lost',
  );
  if (won) embers();
  if (news.length) audio.play('unlock');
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
