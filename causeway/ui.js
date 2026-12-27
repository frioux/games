// Input, the frame loop and the screens: title, playing, card pick, paused, game over, armoury, records.
import { createGame, step, choose, summary, TICK } from './engine.js';
import { createView, short } from './view.js';
import { createAudio } from './audio.js';
import { aim, pick } from './pilot.js';
import { WEAPONS, WEAPON_IDS, FOES, BOSSES, META, MAX_DREAD, DREAD_STAGE, metaCost } from './content.js';
import * as store from './storage.js';

const PICK_DELAY = 450; // milliseconds before a card can be taken, so that a drag in progress takes none
const NAMES = { ...FOES, ...Object.fromEntries(BOSSES.map((boss) => [boss.id, boss])) };

const $ = (id) => document.getElementById(id);
const canvas = $('world');
const view = createView(canvas);
const audio = createAudio(store.isMuted);

let mode = 'title'; // 'title' | 'playing' | 'pick' | 'paused' | 'over' | 'shop' | 'records'
let game = null;
let demo = true; // the game behind the title screen plays itself
let target = null; // where the player is pointing, across the causeway
let held = 0; // -1, 0 or 1 from the keyboard
let owed = 0;
let clock = 0;
let last = performance.now();
const shown = {}; // what the HUD last said, so the page is only touched on a change

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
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
  game = createGame({ seed: seed(), weapon: store.weapon(), weapons: store.unlockedWeapons() });
  view.reset();
}

function start() {
  demo = false;
  target = null;
  held = 0;
  owed = 0;
  game = createGame({
    seed: seed(), weapon: store.weapon(), weapons: store.unlockedWeapons(), meta: store.meta(), dread: store.dread(),
  });
  view.reset();
  show('playing');
  banner('Stage 1', 'Lanterns on the amber rail. A sea chest behind the green gate.');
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
    $(id).textContent = text;
  };
  set('stage', `Stage ${game.stage}`);
  set('pearls', `◦ ${short(Math.floor(game.coins))}`);
  set('guard', `🛡 ${game.squad.guard}`);
  $('guard').hidden = game.squad.guard <= 0;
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

function dealCards() {
  const relic = !game.stageDone;
  $('pick-title').textContent = relic ? 'A relic from the chest' : `Stage ${game.stage} held`;
  $('cards').replaceChildren(...game.cards.map((card, i) => {
    const button = el('button', { className: 'choice' },
      el('span', { className: 'icon', textContent: card.icon }),
      el('b', { textContent: card.name }, card.level > 1 ? el('i', { textContent: `×${card.level}` }) : ''),
      el('span', { textContent: card.text }));
    button.addEventListener('click', () => {
      if (mode !== 'pick' || $('pick').classList.contains('wait')) return;
      choose(game, i);
      react(game.events);
      if (game.phase === 'pick') dealCards();
      else {
        target = null;
        show('playing');
      }
    });
    return button;
  }));
  $('pick').classList.add('wait');
  setTimeout(() => $('pick').classList.remove('wait'), PICK_DELAY);
  show('pick');
}

function finish() {
  const run = summary(game);
  const result = store.recordRun(run);
  $('over-stage').textContent = run.stage;
  $('over-pearls').textContent = `◦ ${short(run.pearls)}`;
  $('over-kills').textContent = short(run.kills);
  $('over-peak').textContent = short(run.peak);
  $('record').hidden = !result.record;
  const opened = result.weapons.map((id) => `New weapon: ${WEAPONS[id].name}`);
  if (result.dreadOpened) opened.push(`Dread ${result.dreadOpened} is open: tougher Murk, more pearls`);
  $('opened').replaceChildren(...opened.map((text) => el('li', { textContent: text })));
  show('over');
}

function tick() {
  if (demo) {
    step(game, { target: aim(game) });
    react(game.events);
    if (game.phase === 'pick') choose(game, pick(game));
    if (game.phase === 'over' || game.stage > 12) startDemo();
    return;
  }
  const aimAt = held ? game.squad.x + held * 100 : target;
  step(game, { target: aimAt });
  react(game.events);
  if (game.phase === 'pick') dealCards();
  else if (game.phase === 'over') finish();
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  const running = mode === 'playing' || (demo && mode !== 'paused');
  if (running) {
    clock += dt;
    owed += dt;
    while (owed >= TICK && (mode === 'playing' || demo)) {
      owed -= TICK;
      tick();
    }
  }
  if (!demo) hud();
  view.draw(game, clock, running ? dt : 0);
}

// ---------------------------------------------------------------------------------------------
// The title screen and its two sheets

function paintTitle() {
  const chosen = store.weapon();
  $('weapons').replaceChildren(...WEAPON_IDS.map((id) => {
    const open = store.isUnlocked(id);
    const button = el('button', {
      className: open ? 'pill' : 'pill locked',
      textContent: (open ? '' : '🔒 ') + WEAPONS[id].name,
    });
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(id === chosen));
    button.addEventListener('click', () => {
      if (open) {
        store.setWeapon(id);
        audio.play('card');
        paintTitle();
        startDemo();
      } else {
        audio.play('no');
        $('weapon-note').textContent = `${WEAPONS[id].name}: ${WEAPONS[id].text.toLowerCase()} to unlock.`;
      }
    });
    return button;
  }));
  $('weapon-note').textContent = WEAPONS[chosen].blurb;
  $('dread-row').hidden = store.dreadOpen() === 0;
  $('dread').textContent = `Dread ${store.dread()}`;
  $('dread-down').disabled = store.dread() === 0;
  $('dread-up').disabled = store.dread() >= store.dreadOpen();
  $('title-pearls').textContent = `◦ ${short(store.pearls())}`;
  const best = store.bestStage(store.dread());
  $('title-best').replaceChildren(...(best ? ['Furthest: stage ', el('b', { textContent: best })] : ['']));
}

function paintShop() {
  $('shop-pearls').textContent = `◦ ${short(store.pearls())}`;
  const levels = store.meta();
  $('goods').replaceChildren(...Object.entries(META).map(([id, good]) => {
    const level = levels[id];
    const full = level >= good.max;
    const cost = metaCost(id, level);
    const button = el('button', { className: 'pill', textContent: full ? 'Full' : `◦ ${short(cost)}`, disabled: full || store.pearls() < cost });
    button.addEventListener('click', () => {
      audio.play(store.buy(id) ? 'buy' : 'no');
      paintShop();
    });
    return el('li', {},
      el('b', { textContent: good.name }, el('i', { textContent: `${level}/${good.max}` })),
      el('span', { textContent: good.text }),
      button);
  }));
}

function paintRecords() {
  const life = store.life();
  const rows = [
    ['Furthest stage', life.bestStage], ['Runs', life.runs], ['Murk slain', short(life.kills)],
    ['Most keepers', short(life.peak)], ['Bosses downed', life.bosses], ['Chests cracked', life.vaults],
  ];
  for (let d = 1; d <= store.dreadOpen(); d++) rows.push([`Furthest, dread ${d}`, store.bestStage(d)]);
  if (store.dreadOpen() < MAX_DREAD) rows.push([`Dread ${store.dreadOpen() + 1}`, `Stage ${DREAD_STAGE}`]);
  $('tally').replaceChildren(...rows.map(([name, value]) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: value }))));
  $('armory').replaceChildren(...WEAPON_IDS.map((id) => {
    const weapon = WEAPONS[id];
    const open = store.isUnlocked(id);
    const dot = el('i', { className: 'dot' });
    dot.style.background = weapon.color;
    return el('li', { className: open ? '' : 'unknown' },
      el('b', {}, dot, weapon.name),
      el('span', { textContent: open ? weapon.blurb : `${weapon.text} to unlock.` }));
  }));
  const seen = store.seen();
  $('bestiary').replaceChildren(...Object.entries(NAMES).map(([kind, foe]) => {
    const dot = el('i', { className: 'dot' });
    dot.style.background = seen[kind] ? foe.color : '#555';
    return el('li', { className: seen[kind] ? '' : 'unknown' },
      el('b', {}, dot, seen[kind] ? foe.name : '???'),
      el('span', { textContent: seen[kind] ? foe.note : 'Not met yet.' }));
  }));
}

function toTitle() {
  startDemo();
  paintTitle();
  show('title');
}

$('play').addEventListener('click', start);
$('again').addEventListener('click', start);
$('to-title').addEventListener('click', toTitle);
$('to-shop').addEventListener('click', () => {
  paintShop();
  show('shop');
});
$('to-records').addEventListener('click', () => {
  paintRecords();
  show('records');
});
for (const back of document.querySelectorAll('.back')) {
  back.addEventListener('click', () => {
    paintTitle();
    show('title');
  });
}
$('dread-down').addEventListener('click', () => {
  store.setDread(store.dread() - 1);
  paintTitle();
});
$('dread-up').addEventListener('click', () => {
  store.setDread(store.dread() + 1);
  paintTitle();
});

// ---------------------------------------------------------------------------------------------
// Playing

function pause() {
  if (mode !== 'playing') return;
  held = 0;
  show('paused');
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
  if (mode === 'pick' && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
    $('cards').children[Number(event.code.slice(5)) - 1]?.click();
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

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

function paintMute() {
  const muted = store.isMuted();
  $('mute').textContent = muted ? '🔇' : '🔊';
  $('mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
}
$('mute').addEventListener('click', (event) => {
  store.toggleMuted();
  paintMute();
  if (event.detail) event.currentTarget.blur();
});

new ResizeObserver(() => view.resize()).observe(canvas);
view.resize();
paintMute();
toTitle();
requestAnimationFrame(frame);
