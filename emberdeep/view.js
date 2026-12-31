// The board: canvas renderer, turn animation and pointer gestures. The whole floor always fits.
//
// The engine's state is already in its final shape when a turn is animated, so the view keeps its
// own picture of the board, moves it along as the events play, and copies the state again after.
// Everything moves by the view's own clock, which big moments may stop or slow.
import { FOES, GATES } from './content.js';
import { createFx, reducedMotion } from './fx.js';
import { CALM, FULL, createPacer } from '../frames.js';

const EDGE = 28;
const VOID = '#05040c';
const SOLID = new Set(['wall', 'torch', 'cracked']);
// How much of the outer wall may fall off the sides of a narrow screen, in tiles.
const CROP = 0.45;
const TRAVEL_MS = { step: 105, charge: 130, shove: 85, dash: 130, swap: 120, leap: 230, erupt: 90, blink: 60, leave: 240 };

const AURAS = { swift: '#5cf2ff', burning: '#ff7a2f', warded: '#8fb8ff', volatile: '#ffd23f', stout: '#c98bff' };
const CAUSES = {
  pit: ['Long way down!', '#b9a4ff'], crash: ['Crunch!', '#ffd27a'], spikes: ['Skewered!', '#ffb0c0'], fire: ['Burnt out!', '#ff9a3c'],
  blast: ['Boom!', '#ffb03a'], foe: ['Friendly fire!', '#8dffb4'],
};
const SKILL_COLORS = {
  heave: '#ffcf5c', dash: '#7ff0c0', bolt: '#ff8a2a', flare: '#fff3b0', hook: '#ffb0a0', swap: '#c890ff', whirl: '#9fe6ff', lure: '#ffd23f',
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const easeOut = (p) => 1 - (1 - p) ** 3;
const hash = (x, y) => Math.abs((x * 73856093) ^ (y * 19349663) ^ 0x5bd1) >> 3;
const centre = (p) => [p.x + 0.5, p.y + 0.5];
const steps = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const throwTime = (event) => 40 + steps(event.from, event.path.at(-1)) * 32;
const rollTime = (event) => 60 + steps(event.from, event.to) * 42;

function poseOf(m) {
  if (m.dug) return 'dug';
  if (m.stun > 0 && !m.frozen) return 'stunned';
  if (m.hidden) return 'disguised';
  if (!m.intent) return 'idle';
  return { archer: 'aiming', ram: 'charging', spark: 'lit' }[m.kind] ?? 'attack';
}

// How long the events after this one have to wait for it, in ms.
function delayOf(event) {
  switch (event.type) {
    case 'move': return event.how === 'step' ? (event.id === 0 ? 40 : 0) : TRAVEL_MS[event.how];
    case 'attack': return 50;
    case 'skill': return 70;
    case 'throw': return throwTime(event);
    case 'shoot': return event.path.length * 24;
    case 'roll': return rollTime(event);
    case 'chain':
    case 'explode': return 90;
    case 'slam':
    case 'gust':
    case 'tip': return 60;
    case 'die': return 25;
    default: return 0;
  }
}

// covered() says whether a sheet lies over the board.
export function createView({ canvas, art, covered = () => false, onSwipe, onTap, onPress }) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const fx = createFx();
  const due = createPacer();

  let state = null;
  let board = null; // the view's picture of the state
  let ents = new Map();
  let shots = [];
  let ghosts = []; // things on their way out: {type: 'die'|'fall'|'open'|'beam', start, ms, ...}
  let queue = [];
  let turn = null; // {start, end, resolve, hook}
  let darkness = null; // eased, per tile
  let aim = null; // {options: [outcome], dir, color} (see outcome() in ui.js)
  let hints = [];
  let marker = null;
  let width = 0;
  let height = 0;
  let size = 40;
  let left = 0;
  let top = 0;
  let frame = 0;
  let last = 0;
  let stirred = 0; // when something last happened on the board, or it had to be drawn again
  let clock = 0; // ms
  let hold = 0; // real ms for which the clock stands still
  let slow = 0; // real ms for which it crawls
  let hurried = false;
  let nudged = null;
  let hurtAt = -1e9;
  let lightImage = null; // what lightCanvas is filled from
  let floor = null; // the dark the board stands on, and its shadow, painted once: blurring is slow
  const signs = new Map();

  // ---------------------------------------------------------------- model

  const entity = (source, kind) => ({ id: source.id, kind, x: source.x, y: source.y, facing: 'right', pose: 'idle', hp: source.hp, maxHp: source.maxHp });

  function sync() {
    const s = state;
    board = {
      tiles: s.tiles.slice(),
      open: s.open.slice(),
      fire: s.fire.slice(),
      oil: s.oil.slice(),
      items: new Map(s.items.map((i) => [i.id, { ...i, tween: null }])),
      threats: s.threats,
      spikes: s.spikesUp ? 'up' : s.spikesRise ? 'warn' : 'down',
      cleared: s.cleared,
    };
    const next = new Map();
    const hero = ents.get(0) ?? entity(s.hero, s.hero.kind);
    Object.assign(hero, { x: s.hero.x, y: s.hero.y, hp: s.hero.hp, maxHp: s.hero.maxHp });
    next.set(0, hero);
    for (const m of s.mobs) {
      const e = ents.get(m.id) ?? entity(m, m.kind);
      Object.assign(e, {
        x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, pose: poseOf(m), frozen: m.frozen > 0, hidden: m.hidden, burn: m.burn > 0, ward: m.ward > 0, affix: m.affix,
      });
      if (m.intent?.dx) e.facing = m.intent.dx < 0 ? 'left' : 'right';
      else if (!m.awake || !ents.has(m.id)) e.facing = m.x > s.hero.x ? 'left' : 'right';
      next.set(m.id, e);
    }
    ents = next;
  }

  function load(next) {
    finish();
    state = next;
    ents = new Map();
    shots = [];
    ghosts = [];
    aim = null;
    hints = [];
    marker = null;
    hurtAt = -1e9;
    hold = 0;
    slow = 0;
    fx.clear();
    sync();
    darkness = new Float32Array(state.w * state.h).fill(1);
    lightCanvas.width = state.w + 2;
    lightCanvas.height = state.h + 2;
    lightImage = lightCanvas.getContext('2d').createImageData(lightCanvas.width, lightCanvas.height);
    for (let i = 0; i < lightImage.data.length; i += 4) lightImage.data.set([7, 5, 22], i);
    measure();
  }

  function measure() {
    const rect = canvas.getBoundingClientRect();
    width = Math.round(rect.width);
    height = Math.round(rect.height);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    stirred = performance.now(); // that blanked it
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!state) return;
    size = Math.max(16, Math.floor(Math.min(64, width / (state.w - CROP * 2), height / (state.h - CROP * 2))));
    left = Math.round((width - state.w * size) / 2);
    top = Math.round((height - state.h * size) / 2);
    paintFloor(dpr);
  }

  const BLUR = 28;
  const DROP = 10;
  const RIM = BLUR + DROP; // how far past the board its shadow may show
  function paintFloor(dpr) {
    floor = document.createElement('canvas');
    floor.width = Math.round((state.w * size + RIM * 2) * dpr);
    floor.height = Math.round((state.h * size + RIM * 2) * dpr);
    const c = floor.getContext('2d');
    c.scale(dpr, dpr);
    // Shadows take no notice of the scale.
    c.shadowColor = 'rgba(0,0,0,0.7)';
    c.shadowBlur = BLUR;
    c.shadowOffsetY = DROP;
    c.fillStyle = VOID;
    c.fillRect(RIM, RIM, state.w * size, state.h * size);
  }

  // ---------------------------------------------------------------- moments

  function impact(ms) {
    if (!reducedMotion()) hold = Math.max(hold, ms);
  }
  function slowMotion(ms) {
    if (!reducedMotion()) slow = Math.max(slow, ms);
  }
  const banner = (text, color, scale = 0.8) =>
    fx.text(state.w / 2, state.h * 0.36, text, color, Math.min(scale, (state.w * 1.5) / text.length), 1.5);

  // Keeps floating words on the board when they start next to a wall.
  function say(p, text, color, scale = 0.34) {
    const half = Math.min(state.w / 2, text.length * scale * 0.3 + CROP);
    fx.text(clamp(p.x + 0.5, half, state.w - half), p.y + 0.1, text, color, scale);
  }

  // ---------------------------------------------------------------- animation

  function applyMove(e, { from, to, how }) {
    if (to.x !== from.x && how !== 'shove') e.facing = to.x < from.x ? 'left' : 'right';
    e.x = to.x;
    e.y = to.y;
    if (how === 'blink') {
      fx.burst(...centre(from), '#c890ff', 14);
      fx.ring(...centre(to), '#c890ff', 0.9);
      e.appear = clock;
      return;
    }
    if (how === 'erupt') {
      e.pose = 'idle';
      e.appear = clock;
      fx.burst(...centre(to), '#b98a5a', 18, 3.4, 0.14);
      fx.shake(6);
      return;
    }
    e.tween = { from, start: clock, ms: TRAVEL_MS[how], hop: how === 'step' ? 0.18 : how === 'leap' ? 1.3 : 0, slide: how === 'shove', trail: how === 'dash' || how === 'leave' };
    if (how === 'swap') fx.ring(...centre(to), '#c890ff', 0.8);
    if (how === 'charge' || how === 'dash' || how === 'shove') {
      const n = steps(from, to);
      for (let i = 0; i < n; i++) {
        fx.burst(from.x + ((to.x - from.x) * i) / n + 0.5, from.y + ((to.y - from.y) * i) / n + 0.85, how === 'dash' ? '#7ff0c0' : '#d8c3b0', 3, 1);
      }
    }
  }

  function applyHurt(e, { id, amount, hp, by }) {
    e.flash = clock + 110;
    e.hp = hp;
    const mine = id === 0;
    fx.text(e.x + 0.5, e.y + 0.25, `-${amount}`, mine ? '#ff5470' : amount > 1 ? '#ffd23f' : '#fff2a8', mine ? 0.6 : 0.42 + Math.min(4, amount) * 0.07);
    fx.burst(...centre(e), mine ? '#ff4f6d' : by === 'fire' ? '#ff8a2a' : '#ffe9a8', 5 + amount * 3);
    if (!mine) {
      if (by === 'hero') impact(35);
      return;
    }
    e.hurting = clock + 260;
    hurtAt = clock;
    fx.shake(7 + amount * 2);
    impact(70);
  }

  function applyDeath({ id, kind, at, by }) {
    const e = ents.get(id);
    ents.delete(id);
    if (by === 'pit') return; // the fall has already shown it
    const scale = FOES[kind].boss ? 2 : 1;
    ghosts.push({ type: 'die', kind, x: at.x, y: at.y, facing: e?.facing, start: clock, ms: 170 });
    fx.burst(...centre(at), '#d9d2ff', 12 * scale, 2.4 * scale, 0.13);
    fx.burst(...centre(at), '#ffd27a', 8 * scale, 3.2);
    fx.ring(...centre(at), '#ffffff', 0.7 * scale);
    impact(by === 'hero' ? 55 : 30);
  }

  function applyOpen({ at, tile }) {
    if (tile === 'door' || tile === 'locked') {
      const i = at.y * state.w + at.x;
      board.tiles[i] = 'door';
      board.open[i] = true;
      fx.burst(at.x + 0.5, at.y + 0.8, tile === 'locked' ? '#ffd23f' : '#d8c3b0', 8, 1.6);
      return;
    }
    for (const item of board.items.values()) if (item.x === at.x && item.y === at.y) board.items.delete(item.id);
    ghosts.push({ type: 'open', kind: tile, ...at, start: clock, ms: 900 });
    fx.burst(...centre(at), tile === 'cursed' ? '#c060ff' : '#ffd23f', 18, 2.8);
    if (tile === 'cursed') fx.shake(6);
  }

  function applySkill({ id, dir, tiles }) {
    const hero = ents.get(0);
    const color = SKILL_COLORS[id];
    if (dir?.dx) hero.facing = dir.dx < 0 ? 'left' : 'right';
    hero.striking = clock + 220;
    if (id === 'bolt' || id === 'hook') ghosts.push({ type: 'beam', from: { x: hero.x, y: hero.y }, to: tiles.at(-1), color, start: clock, ms: 260 });
    if (id === 'bolt') for (const t of tiles) fx.burst(...centre(t), '#ffb03a', 6, 2);
    if (id === 'whirl' || id === 'flare') {
      const reach = Math.max(...tiles.map((t) => steps(t, hero)));
      fx.ring(...centre(hero), color, reach + 0.6);
      fx.burst(...centre(hero), color, 26, 3 + reach);
      if (id === 'flare') for (const t of tiles) fx.bloom(t.x + 0.5, t.y + 0.5, '#fff0a0', steps(t, hero) * 0.03);
    }
    if (id === 'heave') {
      fx.ring(...centre(tiles[0]), color, 1);
      impact(60);
    }
    fx.shake(4);
  }

  function applyCrash(e, { at, dir }) {
    const [x, y] = [at.x + 0.5 - dir.dx * 0.5, at.y + 0.5 - dir.dy * 0.5];
    fx.burst(x, y, '#ffffff', 8, 3.4, 0.08);
    fx.burst(x, y, '#d8c3b0', 8, 2.6, 0.14);
    fx.ring(x, y, '#ffe9a8', 0.6);
    fx.shake(6);
    impact(60);
    if (e) e.squash = { ...dir, start: clock };
  }

  // Events about the whole board or the hero alone.
  function applyWorld(event) {
    const hero = ents.get(0);
    switch (event.type) {
      case 'combo': {
        const [word, color] = CAUSES[event.by] ?? ['', '#ffd23f'];
        const text = [word, event.n >= 2 ? `x${event.n}` : ''].filter(Boolean).join(' ');
        if (text) say({ x: event.at.x, y: event.at.y - 0.45 }, text, color, 0.36 + Math.min(event.n, 7) * 0.035);
        if (event.n >= 3) fx.shake(3 + Math.min(event.n, 8));
        break;
      }
      case 'heal':
        fx.text(hero.x + 0.5, hero.y + 0.25, `+${event.amount}`, '#8dffb4', 0.5);
        fx.burst(...centre(hero), '#8dffb4', 12, 1.6);
        break;
      case 'bribe':
        say(hero, `Paid off! -${event.cost}`, '#ffd23f');
        fx.burst(...centre(hero), '#8ef3ff', 16, 3);
        break;
      case 'revive':
        banner('Reborn!', '#ffcf5c');
        fx.ring(...centre(hero), '#ff9a1f', 2.4);
        fx.burst(...centre(hero), '#ffb02e', 34, 4);
        fx.shake(12);
        slowMotion(500);
        break;
      case 'free':
        fx.ring(...centre(hero), '#7ff0c0', 0.9);
        break;
      case 'quick':
        say(hero, 'Quickstep!', '#7ff0c0');
        break;
      case 'dead':
        hero.deadAt = clock;
        fx.burst(...centre(hero), '#ffb23c', 26, 3);
        fx.shake(14);
        slowMotion(700);
        break;
      case 'win':
        fx.shake(16);
        slowMotion(1100);
        for (let i = 0; i < 6; i++) fx.ring(...centre(event.at), '#ffd23f', 1 + i);
        fx.burst(...centre(event.at), '#ffd23f', 50, 6, 0.14);
        break;
      case 'clear':
        board.cleared = true;
        board.fire.fill(0);
        slowMotion(420);
        banner(event.swift ? 'Swift clear!' : 'Floor clear!', event.swift ? '#7ff0c0' : '#ffd23f');
        for (const exit of state.exits) fx.ring(...centre(exit), '#ffd23f', 1.4);
        break;
      case 'dusk':
        banner('Too slow! They come.', '#b9a4ff', 0.6);
        fx.shake(5);
        break;
      case 'floorDone':
        hero.sinkAt = clock + 80;
        fx.burst(...centre(event.at), '#ffe27a', 16, 2);
        break;
      case 'pickup':
        board.items.delete(event.item.id);
        fx.burst(...centre(event.at), event.item.kind === 'gem' ? '#8ef3ff' : '#ffe9a8', 7, 1.6, 0.06);
        break;
      case 'open':
        applyOpen(event);
        break;
      case 'throw':
        shots.push({ kind: event.item, points: [event.from, ...event.path], start: clock, ms: throwTime(event) });
        break;
      case 'explode':
        for (const t of event.tiles) fx.bloom(t.x + 0.5, t.y + 0.5, '#ff7a1f', Math.hypot(t.x - event.at.x, t.y - event.at.y) * 0.04);
        fx.burst(...centre(event.at), '#ffd27a', 24, 4.8);
        fx.ring(...centre(event.at), '#ffb03a', 1.9);
        fx.shake(11);
        impact(70);
        break;
      case 'slam':
        for (const t of event.tiles) fx.bloom(t.x + 0.5, t.y + 0.5, '#ff3355');
        fx.shake(8);
        break;
      case 'gust':
        for (const t of event.tiles) for (let i = 0; i < 2; i++) fx.streak(...centre(t), event.dir.dx, event.dir.dy, '#e6dcff');
        fx.shake(5);
        break;
      case 'roll': {
        const item = board.items.get(event.id);
        if (item) Object.assign(item, { x: event.to.x, y: event.to.y, tween: { from: event.from, start: clock, ms: rollTime(event) } });
        break;
      }
      case 'gone':
        board.items.delete(event.id);
        fx.burst(...centre(event.at), '#c98f5a', 8, 2.4, 0.12);
        break;
      case 'tip':
        board.items.delete(event.id);
        for (let i = 0; i < 8; i++) fx.streak(...centre(event.at), event.dir.dx, event.dir.dy, '#ffb03a');
        break;
      case 'lit':
        if (board.items.has(event.id)) board.items.get(event.id).lit = true;
        break;
      case 'place':
        board.items.set(event.id, { id: event.id, kind: event.kind, ...event.at });
        fx.ring(...centre(event.at), '#ffd23f', 1);
        break;
      case 'fire':
        for (const t of event.tiles) {
          const i = t.y * state.w + t.x;
          board.oil[i] = false;
          board.fire[i] = Math.max(1, board.fire[i]);
          fx.burst(t.x + 0.5, t.y + 0.7, '#ff9a3c', 2, 1.5);
        }
        break;
      case 'destroy':
        board.tiles[event.at.y * state.w + event.at.x] = 'floor';
        fx.burst(...centre(event.at), '#c9b8a8', 16, 3, 0.14);
        break;
      case 'freeze':
        fx.ring(...centre(hero), '#9fe6ff', 4);
        for (const m of event.ids.map((id) => ents.get(id)).filter(Boolean)) {
          m.frozen = true;
          fx.burst(...centre(m), '#d6f6ff', 10, 1.8);
        }
        break;
      case 'spawn':
        ents.set(event.id, { ...entity({ id: event.id, ...event.at, hp: 1, maxHp: 1 }, event.kind), appear: clock });
        fx.burst(...centre(event.at), '#b9a4ff', 12);
        break;
      case 'spikes':
        board.spikes = event.up ? 'up' : state.spikesRise ? 'warn' : 'down';
        break;
      default:
    }
  }

  // Events about one figure, `e`.
  function applyFigure(e, event) {
    switch (event.type) {
      case 'move':
        applyMove(e, event);
        break;
      case 'attack':
        if (event.dir.dx) e.facing = event.dir.dx < 0 ? 'left' : 'right';
        e.lunge = { ...event.dir, start: clock };
        e.striking = clock + 170;
        break;
      case 'hurt':
        applyHurt(e, event);
        break;
      case 'crash':
        applyCrash(e, event);
        break;
      case 'fall':
        if (event.climbs) {
          fx.burst(...centre(event.at), '#b9a4ff', 12, 2);
          fx.shake(6);
          break;
        }
        e.gone = true;
        ghosts.push({ type: 'fall', kind: event.kind, ...event.at, start: clock, ms: 420 });
        break;
      case 'block':
        e.ward = false;
        say(e, 'Blocked!', '#9fe6ff');
        fx.ring(...centre(e), '#9fe6ff', 0.8);
        break;
      case 'clang':
        say(e, 'Clang!', '#dfe6ff');
        fx.burst(...centre(e), '#ffffff', 9, 3, 0.06);
        break;
      case 'heavy':
        // Once is news; at every blow it would only be in the way.
        if (!e.known) say(e, 'Too heavy!', '#e0c9ff');
        e.known = true;
        e.squash = { dx: 0, dy: 1, start: clock };
        break;
      case 'shoot':
        if (event.path.length) shots.push({ kind: 'arrow', points: [{ x: e.x, y: e.y }, ...event.path], start: clock, ms: event.path.length * 24 });
        break;
      case 'chain':
        if (event.path.length) ghosts.push({ type: 'beam', from: { x: e.x, y: e.y }, to: event.path.at(-1), color: '#c9c3e8', links: true, start: clock, ms: 300 });
        break;
      case 'ignite':
        e.burn = true;
        fx.burst(...centre(e), '#ff8a2a', 9, 2);
        break;
      case 'stun':
        e.pose = 'stunned';
        break;
      case 'ward': {
        e.ward = true;
        const from = ents.get(event.from);
        if (from && from !== e) ghosts.push({ type: 'beam', from: { x: from.x, y: from.y }, to: { x: e.x, y: e.y }, color: '#8fb8ff', start: clock, ms: 280 });
        break;
      }
      case 'dig':
        e.pose = 'dug';
        fx.burst(...centre(e), '#b98a5a', 14, 2.6, 0.13);
        break;
      case 'telegraph':
        fx.text(e.x + 0.5, e.y - 0.05, '!', '#ff8a5a', 0.4, 0.5);
        break;
      case 'rage':
        banner('Enraged!', '#ff5470');
        fx.ring(...centre(e), '#ff3355', 3);
        fx.shake(12);
        impact(120);
        break;
      case 'reveal':
        Object.assign(e, { hidden: false, pose: 'idle' });
        say(e, 'Mimic!', '#ff8fa3', 0.4);
        fx.burst(...centre(e), '#ff5a7c', 12);
        break;
      default:
    }
  }

  function apply(event) {
    if (event.type === 'skill') return applySkill(event);
    if (event.type === 'die') return applyDeath(event);
    applyWorld(event);
    const e = ents.get(event.id);
    if (e) applyFigure(e, event);
  }

  // Ends the running turn at once: everything left is applied and the board catches up.
  function finish() {
    if (!turn) return;
    const { resolve, hook } = turn;
    turn = null;
    for (const { event } of queue.splice(0)) {
      apply(event);
      hook(event);
    }
    hurried = false;
    sync();
    resolve();
  }

  /** Animates one turn's events, calling `hook(event)` as each happens. */
  function play(events, hook) {
    finish();
    let at = 0;
    let phase = 0;
    let end = 0;
    for (const event of events) {
      if (event.phase !== phase) {
        phase = event.phase;
        // Foes answer once the hero has all but arrived.
        at = Math.max(at, end - 45);
      }
      queue.push({ at, event });
      const length = event.type === 'move' ? TRAVEL_MS[event.how] : event.type === 'attack' ? 100 : delayOf(event);
      end = Math.max(end, at + length);
      at += delayOf(event);
    }
    // Old warnings stay up until the foes act.
    if (!events.some((e) => e.phase > 0)) board.threats = state.threats;
    marker = null;
    hints = [];
    return new Promise((resolve) => {
      turn = { start: clock, end: Math.max(end, 85), resolve, hook };
      step();
    });
  }

  function step() {
    while (turn && !hold && queue.length && queue[0].at <= clock - turn.start) {
      const { event } = queue.shift();
      if (event.phase > 0) board.threats = state.threats;
      apply(event);
      turn.hook(event);
    }
    if (turn && !queue.length && clock - turn.start >= turn.end) finish();
  }

  // A refused move: a small shove towards the wall.
  function nudge(dx, dy) {
    nudged = { dx, dy, start: clock };
  }

  // ---------------------------------------------------------------- drawing: ground

  const solidAt = (x, y) => x < 0 || y < 0 || x >= state.w || y >= state.h || SOLID.has(board.tiles[y * state.w + x]);

  function drawTile(x, y, t) {
    const i = y * state.w + x;
    const kind = board.tiles[i];
    const walls = { n: solidAt(x, y - 1), s: solidAt(x, y + 1), e: solidAt(x + 1, y), w: solidAt(x - 1, y) };
    const tileState = kind === 'door' ? (board.open[i] ? 'open' : 'closed') : kind === 'spikes' ? board.spikes : undefined;
    let variant = hash(x, y);
    // Keep the decorated floor looks rare enough to stay special.
    if (kind === 'floor' && variant % 16 >= 13 && hash(y + 7, x + 3) % 2) variant = hash(y, x) % 13;
    art.tile(ctx, kind, x * size, y * size, size, { biome: state.biome, variant, walls, state: tileState, t });
  }

  const within = (p, hero) => Math.hypot(p.x - hero.x, p.y - hero.y) <= state.light + 0.6;

  // One pixel of darkness per tile, smoothly scaled up over the board.
  function drawDarkness(dt) {
    const s = state;
    const hero = ents.get(0);
    const k = 1 - Math.exp(-dt * 14);
    const c = lightCanvas.getContext('2d');
    for (let i = 0; i < s.w * s.h; i++) {
      const d = Math.hypot((i % s.w) - hero.x, Math.floor(i / s.w) - hero.y);
      const dark = clamp((d - 2.2) * 0.045, 0, 0.3) + clamp((d - s.light) * 0.5, 0, 0.52);
      darkness[i] += (dark * (board.fire[i] ? 0.3 : 1) - darkness[i]) * k;
    }
    for (let y = 0; y < lightCanvas.height; y++) {
      for (let x = 0; x < lightCanvas.width; x++) {
        const i = clamp(y - 1, 0, s.h - 1) * s.w + clamp(x - 1, 0, s.w - 1);
        lightImage.data[(y * lightCanvas.width + x) * 4 + 3] = Math.round(darkness[i] * 255);
      }
    }
    c.putImageData(lightImage, 0, 0);
    ctx.drawImage(lightCanvas, -size, -size, lightCanvas.width * size, lightCanvas.height * size);
  }

  function label(text, x, y, px, color, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${Math.round(px)}px ui-rounded, 'SF Pro Rounded', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, px * 0.28);
    ctx.strokeStyle = '#170c24';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function dot(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Red lands next turn, dashed amber the turn after, and a green cross is a grave about to open.
  function drawThreats(t) {
    const tiles = new Map();
    for (const threat of board.threats) {
      if (threat.source === 'fire') continue;
      const i = threat.y * state.w + threat.x;
      const old = tiles.get(i);
      if (!old || threat.wait < old.wait || (threat.wait === old.wait && threat.damage > old.damage)) tiles.set(i, threat);
    }
    for (const { x, y, damage, wait, source } of tiles.values()) {
      const [px, py] = [x * size, y * size];
      if (source === 'raise') {
        ctx.strokeStyle = `rgba(120,255,160,${0.65 + 0.25 * Math.sin(t * 5)})`;
        ctx.lineWidth = Math.max(2, size * 0.06);
        ctx.beginPath();
        ctx.arc(px + size / 2, py + size / 2, size * 0.36, 0, Math.PI * 2);
        ctx.moveTo(px + size * 0.3, py + size * 0.3);
        ctx.lineTo(px + size * 0.7, py + size * 0.7);
        ctx.moveTo(px + size * 0.7, py + size * 0.3);
        ctx.lineTo(px + size * 0.3, py + size * 0.7);
        ctx.stroke();
      } else if (wait > 0) {
        ctx.fillStyle = 'rgba(255,190,70,0.14)';
        ctx.strokeStyle = `rgba(255,200,90,${0.55 + 0.2 * Math.sin(t * 4)})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([size * 0.16, size * 0.12]);
        ctx.beginPath();
        ctx.roundRect(px + 3, py + 3, size - 6, size - 6, size * 0.16);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        art.threat(ctx, px, py, size, t);
        // A dot for each heart, where a blow would cost more than one.
        for (let k = 0; damage > 1 && k < damage; k++) {
          dot(px + size * (0.15 + k * 0.17), py + size * 0.86, size * 0.09, '#170c24');
          dot(px + size * (0.15 + k * 0.17), py + size * 0.86, size * 0.06, '#ff5470');
        }
      }
    }
  }

  function drawExits(t) {
    for (const { x, y, gate } of state.exits) {
      const open = !state.sealed || board.cleared;
      if (!signs.has(gate)) signs.set(gate, art.icon(gate, 64));
      const px = size * (open ? 0.86 : 0.7);
      const bob = open ? Math.sin(t * 2.4 + x) * size * 0.05 : 0;
      ctx.globalAlpha = open ? 1 : 0.55;
      ctx.drawImage(signs.get(gate), (x + 0.5) * size - px / 2, (y + 0.42) * size - px / 2 + bob, px, px);
      ctx.globalAlpha = 1;
      if (board.cleared) label(GATES[gate].name, clamp((x + 0.5) * size, size * 1.6, (state.w - 1.6) * size), (y + 1.08) * size, size * 0.32, '#ffe9a8');
    }
  }

  // ---------------------------------------------------------------- drawing: things that move

  function position(e) {
    let { x, y } = e;
    let hop = 0;
    let sx = 1;
    let sy = 1;
    if (e.tween) {
      const p = (clock - e.tween.start) / e.tween.ms;
      if (p >= 1) e.tween = null;
      else {
        const q = e.tween.slide ? p : easeOut(p);
        x = e.tween.from.x + (e.x - e.tween.from.x) * q;
        y = e.tween.from.y + (e.y - e.tween.from.y) * q;
        if (e.tween.hop && !reducedMotion()) {
          hop = Math.sin(p * Math.PI) * e.tween.hop;
          sy = p < 0.7 ? 1.08 : 0.9;
        }
      }
    }
    if (e.lunge) {
      const p = (clock - e.lunge.start) / 150;
      if (p >= 1) e.lunge = null;
      else {
        const reach = Math.sin(p * Math.PI) * 0.42;
        x += Math.sign(e.lunge.dx) * reach;
        y += Math.sign(e.lunge.dy) * reach;
      }
    }
    if (e.squash) {
      const p = (clock - e.squash.start) / 190;
      if (p >= 1) e.squash = null;
      else {
        const k = Math.sin(p * Math.PI);
        x += e.squash.dx * k * 0.16;
        y += e.squash.dy * k * 0.12;
        sx = 1 - (e.squash.dx ? 0.3 : -0.2) * k;
        sy = 1 - (e.squash.dy ? 0.3 : -0.2) * k;
      }
    }
    if (e.id === 0 && nudged) {
      const p = (clock - nudged.start) / 140;
      if (p >= 1) nudged = null;
      else {
        x += nudged.dx * Math.sin(p * Math.PI) * 0.12;
        y += nudged.dy * Math.sin(p * Math.PI) * 0.12;
      }
    }
    return { x, y, hop, sx, sy };
  }

  // Stretches from the feet.
  function sprite(kind, x, y, sx, sy, opts) {
    const [px, py] = [x * size, y * size];
    ctx.save();
    ctx.translate(px + size / 2, py + size * 0.92);
    ctx.scale(sx, sy);
    ctx.translate(-px - size / 2, -py - size * 0.92);
    art.entity(ctx, kind, px, py, size, opts);
    ctx.restore();
  }

  function drawEntity(e, t) {
    if (e.gone) return;
    const at = position(e);
    let alpha = 1;
    let { sy } = at;
    if (e.appear) {
      const p = (clock - e.appear) / 180;
      if (p >= 1) e.appear = null;
      else {
        alpha = p;
        sy *= 0.5 + 0.5 * easeOut(p);
      }
    }
    if (e.id === 0) {
      if (e.deadAt) alpha = clamp(1 - (clock - e.deadAt) / 500, 0, 1);
      if (e.sinkAt) {
        const p = clamp((clock - e.sinkAt) / 300, 0, 1);
        alpha = 1 - p;
        sy *= 1 - 0.5 * p;
      }
      if (!alpha) return;
    }
    let { pose } = e;
    if (e.id === 0) pose = e.hurting > clock ? 'hurt' : e.striking > clock ? 'attack' : 'idle';
    else if (e.striking > clock && pose === 'idle') pose = 'attack';
    const opts = { t, facing: e.facing, pose, flash: e.flash > clock, frozen: e.frozen, alpha, seed: e.id, aura: AURAS[e.affix] };
    if (e.tween?.trail) {
      for (const k of [0.45, 0.25]) {
        sprite(e.kind, at.x + (e.tween.from.x - at.x) * k, at.y + (e.tween.from.y - at.y) * k, 1, 1, { ...opts, alpha: 0.3 });
      }
    }
    sprite(e.kind, at.x, at.y - at.hop, at.sx, sy, opts);
    if (e.burn) art.overlay(ctx, 'burning', at.x * size, (at.y - at.hop) * size, size, Math.floor(t * 12 + e.id) % 6);
    if (e.ward) art.overlay(ctx, 'ward', at.x * size, (at.y - at.hop) * size, size, Math.floor(t * 6) % 4);
  }

  // Where the lantern does not reach there is only a pair of eyes.
  function drawEyes(e, t) {
    if (e.hidden || e.pose === 'dug' || (t + e.id * 0.7) % 3.4 > 3.2) return;
    ctx.fillStyle = '#ffcf5c';
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse((e.x + 0.5 + k * 0.13) * size, (e.y + 0.42) * size, size * 0.055, size * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHealth(e) {
    if (e.id === 0 || e.hidden || e.gone || e.pose === 'dug' || FOES[e.kind].boss || e.maxHp <= 1) return;
    const at = position(e);
    const gap = 1.5;
    const each = Math.min(size * 0.17, (size * 0.86 - gap) / e.maxHp - gap);
    const w = each * e.maxHp + gap * (e.maxHp + 1);
    const x = (at.x + 0.5) * size - w / 2;
    const y = (at.y - at.hop - 0.06) * size;
    ctx.fillStyle = '#170c24';
    ctx.fillRect(x, y, w, 6.5);
    for (let i = 0; i < e.maxHp; i++) {
      ctx.fillStyle = i < e.hp ? '#ff4f6d' : '#4a3350';
      ctx.fillRect(x + gap + i * (each + gap), y + gap, each, 3.5);
    }
  }

  // Rulers get a proper bar along the top wall.
  function drawRuler(e) {
    const w = Math.min(width * 0.78, 330);
    const x = (width - w) / 2;
    const y = Math.max(20, top + size * 0.42);
    const bar = (color, bx, by, bw, bh) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, bh / 2);
      ctx.fill();
    };
    bar('#170c24', x - 3, y - 3, w + 6, 16);
    bar('#4a2338', x, y, w, 10);
    bar(e.hp * 2 <= e.maxHp ? '#ff7a2f' : '#ff4f6d', x, y, Math.max(10, (w * e.hp) / e.maxHp), 10);
    label(FOES[e.kind].name, width / 2, y - 7, 15, '#ffe9a8');
  }

  function drawItem(item, t) {
    let { x, y } = item;
    if (item.tween) {
      const p = clamp((clock - item.tween.start) / item.tween.ms, 0, 1);
      x = item.tween.from.x + (x - item.tween.from.x) * p;
      y = item.tween.from.y + (y - item.tween.from.y) * p;
    }
    const shiver = item.lit ? Math.sin(t * 60) * size * 0.03 : 0;
    art.item(ctx, item.kind, x * size + shiver, y * size, size, { t, seed: item.id });
    if (item.lit) art.overlay(ctx, 'burning', x * size, y * size, size, Math.floor(t * 14) % 6);
    if (item.ttl) label(String(item.ttl), (x + 0.84) * size, (y + 0.2) * size, size * 0.32, item.ttl <= 3 ? '#ff8ca0' : '#ffe9a8');
  }

  function drawBeam(g, p) {
    ctx.save();
    ctx.globalAlpha = 1 - p * p;
    ctx.lineCap = 'round';
    if (g.links) ctx.setLineDash([size * 0.1, size * 0.16]);
    for (const [color, w] of [['#170c24', 0.24], [g.color, 0.15], ['#ffffff', 0.05]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = size * w * (g.links ? 1 : 1 - p * 0.6);
      ctx.beginPath();
      ctx.moveTo((g.from.x + 0.5) * size, (g.from.y + 0.5) * size);
      ctx.lineTo((g.to.x + 0.5) * size, (g.to.y + 0.5) * size);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGhost(g, t) {
    const p = clamp((clock - g.start) / g.ms, 0, 1);
    if (g.type === 'die') sprite(g.kind, g.x, g.y, 1 + p * 0.35, 1 + p * 0.35, { t, facing: g.facing, flash: true, alpha: 1 - p });
    else if (g.type === 'open') {
      ctx.globalAlpha = clamp((1 - p) * 3, 0, 1);
      art.item(ctx, g.kind, g.x * size, g.y * size, size, { t, state: 'open' });
      ctx.globalAlpha = 1;
    } else if (g.type === 'fall') {
      const k = 1 - easeOut(p) * 0.85;
      const [cx, cy] = [(g.x + 0.5) * size, (g.y + 0.5) * size];
      ctx.save();
      ctx.translate(cx, cy + p * 0.25 * size);
      ctx.scale(k, k);
      ctx.translate(-cx, -cy);
      art.entity(ctx, g.kind, g.x * size, g.y * size, size, { t: t * 4, alpha: 1 - p * p });
      ctx.restore();
    } else drawBeam(g, p);
  }

  function drawShot(shot, t) {
    const p = clamp((clock - shot.start) / Math.max(1, shot.ms), 0, 1);
    const f = p * (shot.points.length - 1);
    const i = Math.min(shot.points.length - 2, Math.floor(f));
    const [a, b] = [shot.points[i], shot.points[i + 1]];
    const x = (a.x + (b.x - a.x) * (f - i) + 0.5) * size;
    let y = (a.y + (b.y - a.y) * (f - i) + 0.5) * size;
    ctx.save();
    if (shot.kind === 'bomb' || shot.kind === 'flame') y -= Math.sin(p * Math.PI) * size * 0.9;
    ctx.translate(x, y);
    if (shot.kind === 'arrow') {
      ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
      ctx.lineCap = 'round';
      for (const [color, w] of [['#170c24', 0.12], ['#f0d9a4', 0.06]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = size * w;
        ctx.beginPath();
        ctx.moveTo(-size * 0.35, 0);
        ctx.lineTo(size * 0.22, 0);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(size * 0.4, 0);
      ctx.lineTo(size * 0.14, -size * 0.13);
      ctx.lineTo(size * 0.14, size * 0.13);
      ctx.fill();
    } else {
      // Turning the context would upset the art's sprite sizing, so thrown things only bob.
      art.item(ctx, shot.kind === 'flame' ? 'ember' : shot.kind, -size / 2, -size / 2, size, { t });
    }
    ctx.restore();
    return p < 1;
  }

  // ---------------------------------------------------------------- drawing: what would happen

  function drawArrow(from, to, color, alpha) {
    const [x0, y0] = [(from.x + 0.5) * size, (from.y + 0.5) * size];
    const [x1, y1] = [(to.x + 0.5) * size, (to.y + 0.5) * size];
    const angle = Math.atan2(y1 - y0, x1 - x0);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [style, w] of [['#170c24', 0.2], [color, 0.1]]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = size * w;
      ctx.beginPath();
      ctx.moveTo(x0 + Math.cos(angle) * size * 0.42, y0 + Math.sin(angle) * size * 0.42);
      ctx.lineTo(x1, y1);
      for (const bend of [2.5, -2.5]) {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + Math.cos(angle + bend) * size * 0.24, y1 + Math.sin(angle + bend) * size * 0.24);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Under the figures: the ground it touches. `strong` when it is being aimed.
  function drawOutcomeGround(o, color, strong, t) {
    const pulse = 0.6 + 0.4 * Math.sin(t * 6);
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.globalAlpha = (strong ? 0.26 : 0.12) + 0.06 * pulse;
    for (const tile of o.tiles) ctx.fillRect(tile.x * size + 1.5, tile.y * size + 1.5, size - 3, size - 3);
    if (o.path) {
      ctx.globalAlpha = strong ? 0.95 : 0.6;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.setLineDash([2, size * 0.2]);
      ctx.lineDashOffset = -t * 24;
      ctx.beginPath();
      ctx.moveTo((o.path[0].x + 0.5) * size, (o.path[0].y + 0.5) * size);
      ctx.lineTo((o.path[1].x + 0.5) * size, (o.path[1].y + 0.5) * size);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (strong && o.to) {
      const inset = 2 + pulse * 2;
      ctx.globalAlpha = 1;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(o.to.x * size + inset, o.to.y * size + inset, size - inset * 2, size - inset * 2, size * 0.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Over the figures: who goes where, who is hurt and who dies.
  function drawOutcomeMarks(o, strong, t) {
    const alpha = strong ? 1 : 0.8;
    for (const push of o.pushes) drawArrow(push.from, push.to, push.falls ? '#b9a4ff' : '#ffe08a', alpha);
    for (const { x, y, dies, damage } of o.marks) {
      const bob = Math.sin(t * 5) * size * 0.03;
      if (dies) art.item(ctx, 'doom', (x + 0.42) * size, (y - 0.3) * size + bob, size * 0.72, { t: 0 });
      else label(`-${damage}`, (x + 0.8) * size, (y + 0.12) * size + bob, size * 0.34, '#ffd23f', alpha);
    }
    if (o.hurt) label(`-${o.hurt}`, (state.hero.x + 0.5) * size, (state.hero.y - 0.1) * size, size * 0.42, '#ff5470');
  }

  // Dust in the crypt, spores in the cavern, cinders in the depths.
  function drawAir(t) {
    if (reducedMotion()) return;
    const [color, rise] = { crypt: ['220,210,255', 0.12], cavern: ['140,255,200', 0.2], ember: ['255,170,70', 0.6] }[state.biome];
    for (let i = 0; i < 16; i++) {
      const a = (hash(i, 11) % 997) / 997;
      const b = (hash(i, 23) % 991) / 991;
      const y = (((b - t * rise * (0.05 + a * 0.08)) % 1) + 1) % 1;
      const x = a + Math.sin(t * 0.5 + i) * 0.02;
      const alpha = 0.35 * Math.sin(y * Math.PI) * (0.6 + 0.4 * Math.sin(t * 2 + i));
      dot(x * state.w * size, y * state.h * size, size * (0.025 + b * 0.03), `rgba(${color},${alpha})`);
    }
  }

  function draw(dt) {
    const s = state;
    const t = clock / 1000;
    const hero = ents.get(0);
    const at = position(hero);
    fx.update(dt);

    ctx.clearRect(0, 0, width, height);
    const shake = fx.offset();
    ctx.save();
    ctx.translate(Math.round(left + shake.x), Math.round(top + shake.y));

    ctx.drawImage(floor, -RIM, -RIM, s.w * size + RIM * 2, s.h * size + RIM * 2);

    const each = (fn) => {
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) fn(x, y, y * s.w + x);
    };
    each((x, y) => drawTile(x, y, t));
    each((x, y, i) => {
      if (board.oil[i]) art.overlay(ctx, 'oil', x * size, y * size, size, hash(x, y) % 4);
    });

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, s.w * size, s.h * size);
    ctx.clip();
    drawDarkness(dt);
    ctx.restore();

    art.glow(ctx, (at.x + 0.5) * size, (at.y + 0.5) * size, size * Math.min(4.2, s.light + 0.6), t, '#ff9d3c', 0.9);
    each((x, y, i) => {
      if (board.tiles[i] === 'torch') art.glow(ctx, (x + 0.5) * size, (y + 0.9) * size, size * 1.9, t + x, '#ff8a2a', 0.9);
      else if (board.tiles[i] === 'stairs') art.glow(ctx, (x + 0.5) * size, (y + 0.5) * size, size * 1.5, t, '#ffb52e', board.cleared ? 1.6 : 0.7);
      else if (board.fire[i] && (x + y) % 2) art.glow(ctx, (x + 0.5) * size, (y + 0.5) * size, size * 1.7, t + x, '#ff7a1f', 0.7);
    });

    drawThreats(t);
    drawExits(t);
    const shown = aim ? aim.options : hints;
    const strong = (o) => Boolean(aim) && (!aim.dir || (o.dir?.dx === aim.dir.dx && o.dir?.dy === aim.dir.dy));
    for (const o of shown) drawOutcomeGround(o, aim?.color ?? '#ffcf5c', strong(o), t);
    if (marker) {
      ctx.strokeStyle = 'rgba(255,210,120,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc((marker.x + 0.5) * size, (marker.y + 0.5) * size, size * (0.26 + 0.05 * Math.sin(t * 8)), 0, Math.PI * 2);
      ctx.stroke();
    }
    // Time stands still for a free step: a ring of light says so.
    if (s.free && s.status === 'play') {
      ctx.strokeStyle = `rgba(127,240,192,${0.7 + 0.3 * Math.sin(t * 7)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse((at.x + 0.5) * size, (at.y + 0.86) * size, size * 0.5, size * 0.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ghosts = ghosts.filter((g) => clock - g.start < g.ms);
    for (const g of ghosts) if (g.type === 'fall') drawGhost(g, t);
    // Row by row from the top; the hero goes last within a row.
    const rows = Array.from({ length: s.h }, () => []);
    const figures = [...ents.values()].sort((a, b) => (a.id === 0) - (b.id === 0));
    for (const item of board.items.values()) rows[item.y].push(() => drawItem(item, t));
    each((x, y, i) => {
      if (board.fire[i]) rows[y].push(() => art.overlay(ctx, 'fire', x * size, y * size, size, Math.floor(t * 9 + x * 2 + y * 3) % 6));
    });
    for (const e of figures) rows[e.y].push(() => (e.id === 0 || within(e, hero) ? drawEntity(e, t) : drawEyes(e, t)));
    for (const g of ghosts) if (g.type === 'die' || g.type === 'open') rows[g.y].push(() => drawGhost(g, t));
    for (const row of rows) for (const fn of row) fn();
    for (const g of ghosts) if (g.type === 'beam') drawGhost(g, t);
    for (const e of figures) if (within(e, hero)) drawHealth(e);
    for (const o of shown) if (!aim?.dir || strong(o)) drawOutcomeMarks(o, strong(o), t);

    drawAir(t);
    shots = shots.filter((shot) => drawShot(shot, t));
    fx.draw(ctx, size);
    ctx.restore();

    const ruler = figures.find((e) => e.id !== 0 && FOES[e.kind].boss);
    if (ruler) drawRuler(ruler);

    // Red at the edges: a flash when struck, and a heartbeat on the last heart.
    const flash = Math.max(0, 1 - (clock - hurtAt) / 450) * 0.55;
    const low = s.status === 'play' && s.hero.hp === 1 ? 0.3 + 0.14 * Math.sin(t * 5.5) : 0;
    const red = Math.max(flash, low);
    if (red > 0) {
      const g = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.hypot(width, height) * 0.55);
      g.addColorStop(0, 'rgba(255,20,60,0)');
      g.addColorStop(1, `rgba(255,20,60,${red})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }
  }

  // Between moves only the torches flicker and the foes breathe.
  const lively = () => Boolean(turn || nudged || hold || slow || ghosts.length || shots.length || fx.busy() || clock - hurtAt < 450);

  function loop(now) {
    frame = requestAnimationFrame(loop);
    const busy = lively();
    if (busy) stirred = now;
    // Dimmed under a sheet, the board can hold still.
    if (covered() && now - stirred > 1000) {
      last = now;
      return;
    }
    if (!due(now, busy ? FULL : CALM)) return;
    const real = clamp(now - last, 0, 50);
    last = now;
    if (!state) return;
    let ms = real * (hurried ? 2.4 : 1);
    if (hold > 0) {
      hold = hurried ? 0 : Math.max(0, hold - real);
      ms = 0;
    } else if (slow > 0) {
      slow = Math.max(0, slow - real);
      ms *= 0.3;
    }
    clock += ms;
    step();
    draw(ms / 1000);
  }

  // ---------------------------------------------------------------- input

  let press = null;
  // Only touches in the edge strips are cancelled (to stop the back swipe): iOS does not count a
  // cancelled touch as the tap that may start audio.
  canvas.addEventListener('touchstart', (event) => {
    const x = event.touches[0].clientX;
    if (event.cancelable && (x < EDGE || x > window.innerWidth - EDGE)) event.preventDefault();
  }, { passive: false });
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button > 0) return;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, spent: onPress() === true };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!press || press.spent || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    press.spent = true;
    if (Math.abs(dx) > Math.abs(dy)) onSwipe(Math.sign(dx), 0);
    else onSwipe(0, Math.sign(dy));
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!press || event.pointerId !== press.id) return;
    const { spent, x, y } = press;
    press = null;
    if (spent || !state || Math.hypot(event.clientX - x, event.clientY - y) > 24) return;
    const rect = canvas.getBoundingClientRect();
    onTap(Math.floor((event.clientX - rect.left - left) / size), Math.floor((event.clientY - rect.top - top) / size));
  });
  canvas.addEventListener('pointercancel', () => { press = null; });

  new ResizeObserver(measure).observe(canvas);

  return {
    load,
    play,
    finish,
    nudge,
    /** Another action is waiting: get through this turn quickly. */
    hurry: () => { hurried = Boolean(turn); },
    setAim: (next) => { aim = next; },
    setHints: (next) => { hints = next; },
    setMarker: (next) => { marker = next; },
    /** Viewport position of the middle of a tile. */
    screenOf(x, y) {
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + left + (x + 0.5) * size, y: rect.top + top + (y + 0.5) * size };
    },
    start() {
      if (frame) return;
      last = performance.now();
      measure();
      frame = requestAnimationFrame(loop);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (turn) {
        queue = [];
        const { resolve } = turn;
        turn = null;
        resolve();
      }
      state = null;
    },
  };
}
