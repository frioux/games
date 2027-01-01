// Input, the frame loop and the screens: title, playing, paused, game over, armoury, records.
import { createGame, step, choose, summary, rank, TICK } from './engine.js';
import { createView, short } from './view.js';
import { createAudio } from './audio.js';
import { aim, pick } from './pilot.js';
import { WEAPONS, WEAPON_IDS, FOES, BOSSES, META, WORKS, metaCost, workCost, emberNeed, flameOf, wardenShare } from './content.js';
import { picture, roomy, FRAMES } from './art.js';
import { CALM, FULL, createPacer } from '../frames.js';
import * as store from './storage.js';

const PICK_DELAY = 450; // milliseconds before a card just dealt can be taken, so that a tap meant for something else takes none
const READ_AFTER = 280; // milliseconds held before a card in the tray explains itself instead of being taken
const DRAG = 12; // pixels a press on the tray may slip before it is steering
const NAMES = { ...FOES, ...Object.fromEntries(BOSSES.map((boss) => [boss.id, boss])) };

const $ = (id) => document.getElementById(id);
const canvas = $('world');
const view = createView(canvas);
const audio = createAudio(store.isMuted);

let mode = 'title'; // 'title' | 'playing' | 'paused' | 'over' | 'shop' | 'beacon' | 'records'
let from = 'title'; // the screen a sheet goes back to
let game = null;
let demo = true; // the game behind the title screen plays itself
let target = null; // where the player is pointing, across the causeway
let held = 0; // -1, 0 or 1 from the keyboard
let owed = 0;
let clock = 0;
let last = performance.now();
let drawnFor = null; // the mode of the last picture, or null if it has to be drawn again
const due = createPacer();
let dealt = null; // the cards the page shows, and since when
let dealtAt = 0;
let kept = 0; // when the run was last kept, by the page's clock
const KEEP_EVERY = 3000; // milliseconds
const shown = {}; // what the HUD last said, so the page is only touched on a change

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** Something from the atlas, to set in the page. Its size is in our pixels; the stylesheet says how big those are. */
function art(name, u) {
  return dress(el('i'), name, u);
}
function dress(node, name, u) {
  const { url, w, h } = picture(name, u);
  node.classList.add('art');
  node.style.cssText = `--w:${w};--h:${h};background-image:${url}`;
  return node;
}

/** Puts words in a node, with every ◦, ✦ and ◈ among them drawn as a pearl, an ember or a shield. */
const TOKENS = { '◦': ['pearl', 'Pearls'], '✦': ['ember', 'Embers'], '◈': ['ward', 'Bites the Watch can shrug off'] };
function put(node, text) {
  node.replaceChildren(...String(text).split(/([◦✦◈]) ?/).filter(Boolean).map((part) => {
    if (!TOKENS[part]) return part;
    const [name, label] = TOKENS[part];
    const token = art(name);
    token.classList.add('token');
    token.setAttribute('role', 'img');
    token.setAttribute('aria-label', label);
    return token;
  }));
  return node;
}

/**
 * How big our pixels are on the page. Each kind is a whole number of the screen's own, so that they all come out
 * the same size and sharp: fine for small print (tiny where there is no room even for that), dot for most things, fat for headings, and logo for the title.
 */
function sizePixels() {
  const ratio = window.devicePixelRatio || 1;
  const set = (name, size) => document.documentElement.style.setProperty(`--${name}`, `${size}px`);
  const wide = innerWidth;
  for (const [name, size] of Object.entries({ fine: 1.5, dot: 2, fat: 3, vast: wide < 600 ? 3 : 4 })) set(name, Math.max(1, Math.round(size * ratio)) / ratio);
  set('tiny', Math.ceil(1.2 * ratio) / ratio);
  const logo = Math.min((wide - 24) / picture('title').w, innerHeight / 150, 5);
  set('logo', Math.max(1, Math.floor(logo * ratio)) / ratio);
}

function show(next) {
  mode = next;
  document.body.dataset.mode = next;
}

function seed() {
  return (Math.random() * 2 ** 32) | 0;
}

function startDemo() {
  demo = true;
  game = createGame({ seed: seed(), weapon: store.weapon(), weapons: store.ownedWeapons(), works: store.works() });
  view.reset();
}

function start() {
  demo = false;
  target = null;
  held = 0;
  owed = 0;
  game = createGame({
    seed: seed(), weapon: store.weapon(), weapons: store.ownedWeapons(), meta: store.meta(), works: store.works(),
    flame: store.flame(), start: store.startStage(),
  });
  view.reset();
  show('playing');
  if (game.stage > 1) banner(`Stage ${game.stage}`, 'The Watch marches past what gave it no trouble.');
  else banner('Stage 1', 'Lanterns on the amber rail. A sea chest behind the green gate.');
}

/** Keeps the run in progress, so that a page reloaded or thrown away does not end it. */
function keep() {
  if (demo || !game || !['playing', 'paused'].includes(mode)) return;
  store.keepRun(game);
  kept = performance.now();
}

/** Picks up the run the page was in the middle of when it went away. Says whether there was one. */
function pickUp() {
  const run = store.keptRun();
  if (!run) return false;
  demo = false;
  target = null;
  held = 0;
  owed = 0;
  game = run;
  view.reset();
  show('paused');
  return true;
}

function banner(title, note = '') {
  const node = $('banner');
  node.querySelector('b').textContent = title;
  node.querySelector('small').textContent = note;
  node.classList.remove('on');
  void node.offsetWidth; // start the animation afresh
  node.classList.add('on');
}

function hud() {
  const set = (id, text) => {
    if (shown[id] === text) return;
    shown[id] = text;
    put($(id), text);
  };
  set('stage', `Stage ${game.stage}`);
  set('pearls', `◦ ${short(Math.floor(game.coins))}`);
  set('guard', `◈ ${game.squad.guard}`);
  $('guard').hidden = game.squad.guard <= 0;
  paintCards();
  const boss = game.boss;
  $('boss').hidden = !boss;
  if (boss) {
    set('boss-name', NAMES[boss.kind].name + (boss.immune ? ' — sealed' : ''));
    $('boss-bar').style.width = `${Math.max(0, (boss.hp / boss.max) * 100)}%`;
  }
}

function react(events) {
  for (const event of events) {
    view.show(event);
    if (demo) continue;
    switch (event.t) {
      case 'shoot': case 'chip': case 'gain': case 'pearls': case 'bite': case 'guard': case 'boom':
      case 'vault': case 'relic': case 'bossdown': case 'clear': case 'rally': case 'over': case 'card':
        audio.play(event.t);
        break;
      case 'kill': audio.play('kill'); break;
      case 'boss':
        audio.play('boss');
        banner(NAMES[event.id].name, NAMES[event.id].note);
        break;
      case 'stage':
        if (!event.boss) banner(`Stage ${event.stage}`);
        else banner(`Stage ${event.stage}`, 'Something large is coming.');
        break;
      case 'rank':
        banner('The Murk deepens', 'Each of these is worth a thousand of the last.');
        break;
      case 'met':
        if (FOES[event.kind] && event.kind !== 'grunt' && !store.seen()[event.kind]) {
          banner(FOES[event.kind].name, FOES[event.kind].note);
        }
        break;
      default:
    }
    if (event.t === 'rally') banner('Last stand!', 'The Watch rallies.');
  }
}

// ---------------------------------------------------------------------------------------------
// Upgrades: in the tray while playing, and spelled out on the pause screen. The march does not wait for them.

function take(i) {
  if (demo || !['playing', 'paused'].includes(mode) || !game.cards?.[i] || !ready()) return;
  choose(game, i);
  react(game.events);
  paintCards();
  keep();
}

const ready = () => dealt === game.cards && performance.now() - dealtAt >= PICK_DELAY;

/** Shows the cards on offer, if they are not the ones already showing. */
function paintCards() {
  const more = game.picks - 1;
  if (game.cards && shown.more !== more) {
    shown.more = more;
    $('offer-title').textContent = more > 0 ? `Choose an upgrade (+${more})` : 'Choose an upgrade';
    $('tray').dataset.more = more > 0 ? `+${more}` : '';
  }
  if (dealt === game.cards) return;
  dealt = game.cards;
  dealtAt = performance.now();
  $('tray').hidden = $('offer').hidden = !dealt;
  $('tray').replaceChildren(...(dealt ?? []).map(trayCard));
  $('cards').replaceChildren(...(dealt ?? []).map((card, i) => {
    const button = el('button', { className: 'choice' }, ...face(card));
    button.addEventListener('click', () => take(i));
    return button;
  }));
}

const face = (card) => [
  art(`card-${card.id}`),
  el('b', { textContent: card.name }, card.level > 1 ? el('i', { textContent: `×${card.level}` }) : ''),
  el('span', { className: 'text', textContent: card.text }),
];

// A tap takes it. Holding it shows what it does, and letting go then takes nothing. The tray lies where
// thumbs steer, so a press that slides, or that was on its way down before the cards came, steers instead.
function trayCard(card, i) {
  const button = el('button', {}, ...face(card));
  button.setAttribute('aria-label', `${card.name}. ${card.text}`);
  let press = null; // { id, x, y, at, timer, steering }
  const letGo = () => {
    clearTimeout(press?.timer);
    press = null;
    button.classList.remove('held', 'reading');
  };
  const steering = (event) => {
    clearTimeout(press.timer);
    press.steering = true;
    button.classList.remove('held', 'reading');
    point(event);
  };
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (event.button !== 0 || press) return;
    button.setPointerCapture?.(event.pointerId);
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, at: performance.now() };
    if (!ready()) return steering(event);
    press.timer = setTimeout(() => button.classList.add('reading'), READ_AFTER);
    button.classList.add('held');
  });
  button.addEventListener('pointermove', (event) => {
    if (event.pointerId !== press?.id) return;
    if (press.steering || Math.hypot(event.clientX - press.x, event.clientY - press.y) > DRAG) steering(event);
  });
  button.addEventListener('pointerup', (event) => {
    if (event.pointerId !== press?.id) return;
    const tapped = !press.steering && performance.now() - press.at < READ_AFTER;
    letGo();
    if (tapped) take(i);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, (event) => event.pointerId === press?.id && letGo());
  }
  // From the keyboard or a screen reader; a finger or mouse has been dealt with.
  button.addEventListener('click', (event) => (event.detail ? button.blur() : take(i)));
  return button;
}

function finish() {
  const run = summary(game);
  const result = store.recordRun(run);
  store.dropRun();
  $('over-stage').textContent = run.stage;
  put($('over-pearls'), `◦ ${short(run.pearls)}`);
  $('over-kills').textContent = short(run.kills);
  $('over-peak').textContent = short(run.peak);
  $('record').hidden = !result.record;
  paintOver();
  show('over');
}

function tick() {
  if (demo) {
    step(game, { target: aim(game) });
    react(game.events);
    if (game.cards) choose(game, pick(game));
    if (game.phase === 'over' || game.stage > 12) startDemo();
    return;
  }
  const aimAt = held ? game.squad.x + held * 100 : target;
  step(game, { target: aimAt });
  react(game.events);
  if (game.phase === 'over') finish();
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!due(now, !drawnFor || mode === 'playing' ? FULL : CALM)) return;
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  const running = mode === 'playing' || (demo && mode !== 'paused');
  if (running) {
    // The game behind the title keeps its own time; the player's runs as fast as they have set it.
    const dt2 = demo ? dt : dt * store.speed();
    clock += dt2;
    owed += dt2;
    const began = performance.now();
    while (owed >= TICK && (mode === 'playing' || demo)) {
      owed -= TICK;
      tick();
      // A device that cannot keep up at this speed runs as fast as it can instead of falling ever further behind.
      if (performance.now() - began > 30) owed = 0;
    }
    view.draw(game, clock, dt2);
    if (now - kept > KEEP_EVERY) keep();
  } else if (drawnFor !== mode) view.draw(game, clock, 0); // and then nothing moves
  drawnFor = mode;
  if (!demo) hud();
}

// ---------------------------------------------------------------------------------------------
// The title screen and its two sheets

/** What the beacon would give for the pearls gathered since it was last lit. */
function offer() {
  const gain = store.emberOffer();
  if (gain >= 1) return `Rekindling now wins ✦ ${short(gain)}, and a Watch ×${short(flameOf(store.beacon() + gain))}.`;
  return `◦ ${short(emberNeed(1) - store.tide())} more and the beacon can be rekindled.`;
}

function paintOver() {
  put($('over-beacon'), offer());
  $('over-to-beacon').classList.toggle('ready', store.emberOffer() >= 1);
}

function paintTitle() {
  const chosen = store.weapon();
  const owned = store.ownedWeapons();
  $('weapons').replaceChildren(...owned.map((id) => {
    const button = el('button', { className: 'round', title: WEAPONS[id].name }, art(`arm-${id}`));
    button.setAttribute('aria-label', WEAPONS[id].name);
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(id === chosen));
    button.addEventListener('click', () => {
      store.setWeapon(id);
      audio.play('card');
      paintTitle();
      startDemo();
    });
    return button;
  }));
  $('weapon-note').replaceChildren(el('b', { textContent: WEAPONS[chosen].name }), ` ${WEAPONS[chosen].blurb}`);
  const skip = store.skip();
  $('march-row').hidden = skip < 2;
  $('march').textContent = store.marching() ? `Start on stage ${skip}` : 'Start on stage 1';
  $('march').setAttribute('aria-checked', String(store.marching()));
  $('march-note').textContent = store.marching()
    ? `Up to stage ${skip} gave no trouble last time. Tap to fight through from the start.`
    : `Tap to march straight to stage ${skip}.`;
  put($('title-pearls'), `◦ ${short(store.pearls())}`);
  $('to-beacon').hidden = store.life().runs === 0;
  $('to-beacon').classList.toggle('ready', store.emberOffer() >= 1);
  $('title-embers').textContent = store.beacon() ? `×${short(store.flame())}` : '';
  const best = store.life().bestStage;
  $('title-best').replaceChildren(...(best ? ['Furthest: stage ', el('b', { textContent: best })] : ['']));
}

function paintBeacon() {
  const gain = store.emberOffer();
  $('beacon-note').textContent = store.beacon()
    ? `Rekindled ${store.rekindled()} ${store.rekindled() === 1 ? 'time' : 'times'}. Every Watch is ×${short(store.flame())} as large.`
    : 'It has gone out. Lit, it makes every Watch larger, for good.';
  put($('rekindle-note'), gain >= 1
    ? `Burn the ◦ ${short(store.tide())} gathered since it was last lit, and all the armoury bought with them. Every Watch from now on is ×${short(flameOf(store.beacon() + gain))} as large, not ×${short(store.flame())}. The longer you wait, the more it wins.`
    : `${offer()} Rekindling burns your pearls and the armoury, and makes every Watch larger.`);
  put($('rekindle'), gain >= 1 ? `Rekindle ✦ +${short(gain)}` : 'Rekindle');
  $('rekindle').disabled = gain < 1;
  $('rekindle').classList.remove('sure');
  put($('beacon-embers'), `✦ ${short(store.embers())}`);

  const levels = store.works();
  const item = (picked, name, tag, text, cost, done) => {
    const button = put(el('button', { className: 'pill', disabled: done || store.embers() < cost }), done ? 'Yours' : `✦ ${short(cost)}`);
    return [el('li', {}, art(picked), el('b', { textContent: name }, tag ? el('i', { textContent: tag }) : ''), el('span', { textContent: text }), button), button];
  };
  const rows = [];
  for (const id of WEAPON_IDS.filter((each) => WEAPONS[each].cost)) {
    const weapon = WEAPONS[id];
    const [row, button] = item(`arm-${id}`, weapon.name, '', weapon.blurb, weapon.cost, store.isOwned(id));
    button.addEventListener('click', () => {
      audio.play(store.buyWeapon(id) ? 'buy' : 'no');
      paintBeacon();
    });
    rows.push(row);
    if (!store.isOwned(id)) break; // one new weapon on show at a time
  }
  let hint = '';
  for (const [id, work] of Object.entries(WORKS)) {
    if (!store.workShown(id)) {
      if (!hint && store.beacon() < work.from) hint = `Something more wakes when the beacon has burned ✦ ${short(work.from)} in all.`;
      continue;
    }
    const level = levels[id];
    const full = level >= (work.max ?? Infinity);
    const text = id === 'drill' ? `${work.text}. Now ${Math.round(wardenShare(level) * 100)}% each.` : work.text;
    const [row, button] = item(`work-${id}`, work.name, work.max ? `${level}/${work.max}` : `${level}`, text, workCost(id, level), false);
    if (full) Object.assign(button, { textContent: 'Full', disabled: true });
    button.addEventListener('click', () => {
      audio.play(store.buyWork(id) ? 'buy' : 'no');
      paintBeacon();
    });
    rows.push(row);
  }
  $('works').replaceChildren(...rows);
  put($('beacon-hint'), hint);
}

$('rekindle').addEventListener('click', () => {
  const button = $('rekindle');
  if (!button.classList.contains('sure')) {
    button.classList.add('sure');
    button.textContent = 'Burn it all?';
    return;
  }
  if (store.rekindle()) audio.play('rally');
  paintBeacon();
});

function paintShop() {
  put($('shop-pearls'), `◦ ${short(store.pearls())}`);
  const levels = store.meta();
  $('goods').replaceChildren(...Object.entries(META).map(([id, good]) => {
    const level = levels[id];
    const full = level >= (good.max ?? Infinity);
    const cost = metaCost(id, level);
    const button = put(el('button', { className: 'pill', disabled: full || store.pearls() < cost }), full ? 'Full' : `◦ ${short(cost)}`);
    button.addEventListener('click', () => {
      audio.play(store.buy(id) ? 'buy' : 'no');
      paintShop();
    });
    return el('li', {},
      art(`good-${id}`),
      el('b', { textContent: good.name }, el('i', { textContent: good.max ? `${level}/${good.max}` : `${level}` })),
      el('span', { textContent: good.text }),
      button);
  }));
}

function paintRecords() {
  const life = store.life();
  const rows = [
    ['Furthest stage', life.bestStage], ['Runs', life.runs], ['Murk slain', short(life.kills)],
    ['Most keepers', short(life.peak)], ['Bosses downed', life.bosses], ['Chests cracked', life.vaults],
    ['Pearls gathered', short(life.pearls)], ['Murk rank', rank(Math.max(1, life.bestStage)) + 1],
    ['Rekindlings', store.rekindled()], ['Watch', `×${short(store.flame())}`],
  ];
  $('tally').replaceChildren(...rows.map(([name, value]) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: value }))));
  $('armory').replaceChildren(...WEAPON_IDS.map((id) => {
    const weapon = WEAPONS[id];
    const open = store.isOwned(id);
    return el('li', { className: open ? '' : 'unknown' },
      art(open ? `arm-${id}` : 'key-unknown'),
      el('b', { textContent: open ? weapon.name : '???' }),
      el('span', { textContent: open ? weapon.blurb : 'Bought at the beacon.' }));
  }));
  const seen = store.seen();
  $('bestiary').replaceChildren(...Object.entries(NAMES).map(([kind, foe]) => {
    return el('li', { className: seen[kind] ? '' : 'unknown' },
      seen[kind] ? art(kind, roomy(kind, 24)) : art('key-unknown'),
      el('b', { textContent: seen[kind] ? foe.name : '???' }),
      el('span', { textContent: seen[kind] ? foe.note : 'Not met yet.' }));
  }));
}

function toTitle() {
  startDemo();
  paintTitle();
  show('title');
}

/** Opens the armoury or the beacon over the title or the game-over screen, and remembers which. */
function sheet(name, paint) {
  if (mode === 'title' || mode === 'over') from = mode;
  paint();
  show(name);
}

function welcome() {
  const gathered = store.comeBack();
  $('away').hidden = !gathered;
  if (gathered) $('away').replaceChildren('The night watch gathered ', put(el('b'), `◦ ${short(gathered)}`), ' while you were away.');
  if (mode === 'title') paintTitle();
}

$('play').addEventListener('click', start);
$('again').addEventListener('click', start);
$('to-title').addEventListener('click', toTitle);
$('to-shop').addEventListener('click', () => sheet('shop', paintShop));
$('over-shop').addEventListener('click', () => sheet('shop', paintShop));
$('to-beacon').addEventListener('click', () => sheet('beacon', paintBeacon));
$('over-to-beacon').addEventListener('click', () => sheet('beacon', paintBeacon));
$('march').addEventListener('click', () => {
  store.setMarching(!store.marching());
  audio.play('card');
  paintTitle();
});
$('to-records').addEventListener('click', () => {
  paintRecords();
  show('records');
});
for (const back of document.querySelectorAll('.back')) {
  back.addEventListener('click', () => {
    if (from === 'over' && mode !== 'records') {
      paintOver();
      show('over');
    } else {
      paintTitle();
      show('title');
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Playing

function pause() {
  if (mode !== 'playing') return;
  held = 0;
  show('paused');
  keep();
}
function resume() {
  if (mode !== 'paused') return;
  target = null;
  show('playing');
}
$('pause').addEventListener('click', pause);
$('resume').addEventListener('click', resume);
$('quit').addEventListener('click', () => {
  if (mode === 'paused') finish();
});

const FRACTIONS = { 0.25: '¼', 0.5: '½' };
function paintSpeed() {
  const speed = store.speed();
  const text = `${FRACTIONS[speed] ?? speed}×`;
  $('speed').textContent = text;
  $('speed').classList.toggle('changed', speed !== 1);
  $('speed').setAttribute('aria-label', `Speed ${text}. Tap to go faster.`);
  $('pace-now').textContent = text;
  $('slower').disabled = speed === store.SPEEDS[0];
  $('faster').disabled = speed === store.SPEEDS.at(-1);
}
function changeSpeed(by) {
  store.stepSpeed(by);
  paintSpeed();
}
// The button in the bar only goes faster, and from the fastest back to the usual speed.
$('speed').addEventListener('click', (event) => {
  if (store.speed() === store.SPEEDS.at(-1)) store.setSpeed(1);
  else store.stepSpeed(1);
  paintSpeed();
  if (event.detail) event.currentTarget.blur();
});
$('slower').addEventListener('click', () => changeSpeed(-1));
$('faster').addEventListener('click', () => changeSpeed(1));

const point = (event) => {
  if (mode === 'playing') target = view.across(event.clientX);
};
canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  canvas.setPointerCapture?.(event.pointerId);
  point(event);
});
canvas.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'mouse' || event.buttons || event.pressure > 0) point(event);
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
// The mouse steers without a button held, and goes on doing so over the tray.
$('tray').addEventListener('pointermove', (event) => {
  if (event.pointerType === 'mouse') point(event);
});
$('tray').addEventListener('contextmenu', (event) => event.preventDefault());

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const down = new Set();
function steer() {
  const left = LEFT.some((code) => down.has(code));
  const right = RIGHT.some((code) => down.has(code));
  held = right - left;
  if (!held && game && !demo) target = game.squad.x;
}
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyP' || event.code === 'Escape') {
    if (mode === 'playing') pause();
    else resume();
    return;
  }
  if (event.code === 'BracketLeft' || event.code === 'BracketRight') {
    if (mode === 'playing' || mode === 'paused') changeSpeed(event.code === 'BracketLeft' ? -1 : 1);
    return;
  }
  if (['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
    if (!event.repeat) take(Number(event.code.slice(5)) - 1);
    return;
  }
  if (![...LEFT, ...RIGHT].includes(event.code)) return;
  event.preventDefault();
  down.add(event.code);
  steer();
});
window.addEventListener('keyup', (event) => {
  down.delete(event.code);
  steer();
});
window.addEventListener('blur', () => {
  down.clear();
  held = 0;
});

function repaint() {
  view.repaint();
  drawnFor = null;
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause();
    keep();
    store.leave();
  } else {
    repaint();
    welcome();
  }
});
window.addEventListener('pagehide', () => {
  keep();
  store.leave();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) repaint();
});
canvas.addEventListener('contextrestored', repaint);

function paintMute() {
  const muted = store.isMuted();
  $('mute').replaceChildren(art(muted ? 'key-mute' : 'key-sound'));
  $('mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
}
$('mute').addEventListener('click', (event) => {
  store.toggleMuted();
  audio.sync();
  paintMute();
  if (event.detail) event.currentTarget.blur();
});

for (const name of FRAMES) document.documentElement.style.setProperty(`--${name}`, picture(name).url);
for (const node of document.querySelectorAll('[data-art]')) dress(node, node.dataset.art);
sizePixels();
new ResizeObserver(() => {
  sizePixels();
  view.resize();
  drawnFor = null; // that blanked it
}).observe(canvas);
view.resize();
paintMute();
paintSpeed();
if (!pickUp()) toTitle();
welcome();
requestAnimationFrame(frame);
