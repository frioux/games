// The board: canvas renderer, camera, turn animation and pointer gestures.
//
// The engine's state is already in its final shape when a turn is animated, so the view keeps its
// own picture of the board, moves it along as the events play, and copies the state again after.
import { createFx, reducedMotion } from './fx.js';

const EDGE = 28;
const VOID = '#05040c';
const SOLID = new Set(['wall', 'torch', 'cracked']);
const STEP_MS = 110;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const easeOut = (p) => 1 - (1 - p) ** 3;
const hash = (x, y) => Math.abs((x * 73856093) ^ (y * 19349663) ^ 0x5bd1) >> 3;

function poseOf(m) {
  if (m.kind === 'archer') return m.intent ? 'aiming' : 'idle';
  if (m.kind === 'ram') return m.stun > 0 ? 'stunned' : m.intent ? 'charging' : 'idle';
  if (m.kind === 'spark') return m.intent ? 'lit' : 'idle';
  if (m.kind === 'mimic') return m.hidden ? 'disguised' : m.intent ? 'attack' : 'idle';
  if (m.kind === 'king') return m.intent ? 'attack' : 'idle';
  return 'idle';
}

export function createView({ canvas, art, onSwipe, onTap, onPress }) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const greyCanvas = document.createElement('canvas');
  const fx = createFx();

  let state = null;
  let board = null; // the view's picture of the state
  let ents = new Map();
  let shots = [];
  let ghosts = [];
  let queue = [];
  let turn = null; // {start, end, resolve, hook}
  let light = null; // eased darkness and memory per tile
  let aim = null;
  let minimap = false;
  let marker = null;
  let cam = { x: 0, y: 0 };
  let width = 0;
  let height = 0;
  let size = 40;
  let fitted = true;
  let frame = 0;
  let last = 0;
  let nudged = null;
  let hurtAt = -1e9;

  // ---------------------------------------------------------------- model

  function entity(source, kind) {
    return { id: source.id, kind, x: source.x, y: source.y, facing: 'right', pose: 'idle', frozen: false, hidden: false, hp: source.hp, maxHp: source.maxHp };
  }

  function sync() {
    const s = state;
    board = {
      tiles: s.tiles.slice(),
      open: s.open.slice(),
      visible: s.visible,
      seen: s.seen,
      items: new Map(s.items.map((i) => [i.id, { ...i }])),
      threats: s.threats,
      spikes: s.spikesUp ? 'up' : s.spikesRise ? 'warn' : 'down',
    };
    const next = new Map();
    const hero = ents.get(0) ?? entity(s.hero, 'hero');
    Object.assign(hero, { x: s.hero.x, y: s.hero.y, hp: s.hero.hp, maxHp: s.hero.maxHp });
    next.set(0, hero);
    for (const m of s.mobs) {
      const e = ents.get(m.id) ?? entity(m, m.kind);
      Object.assign(e, { x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, pose: poseOf(m), frozen: m.frozen > 0, hidden: m.hidden });
      if (m.intent?.dx) e.facing = m.intent.dx < 0 ? 'left' : 'right';
      else if (!ents.has(m.id) && m.x > s.hero.x) e.facing = 'left';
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
    marker = null;
    hurtAt = -1e9;
    fx.clear();
    sync();
    light = { dark: new Float32Array(state.w * state.h).fill(1), grey: new Float32Array(state.w * state.h) };
    lightCanvas.width = greyCanvas.width = state.w + 2;
    lightCanvas.height = greyCanvas.height = state.h + 2;
    measure();
    cam = cameraTarget(state.hero.x, state.hero.y);
  }

  // ---------------------------------------------------------------- camera

  function measure() {
    const rect = canvas.getBoundingClientRect();
    width = Math.round(rect.width);
    height = Math.round(rect.height);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!state) return;
    fitted = state.w <= 9 && state.h <= 11;
    size = fitted
      ? Math.floor(Math.min(64, (width - 8) / state.w, (height - 8) / state.h))
      : Math.floor(Math.min(56, width / 9));
    size = Math.max(16, size);
  }

  function cameraTarget(hx, hy) {
    const axis = (hero, view, tiles, slack) => {
      const world = tiles * size;
      if (world <= view) return (world - view) / 2;
      // Past the edge is as black as the unexplored, so there is slack to keep the hero near the middle.
      return clamp((hero + 0.5) * size - view / 2, -view * slack, world - view + view * slack);
    };
    return { x: axis(hx, width, state.w, 0.12), y: axis(hy, height, state.h, 0.22) };
  }

  // ---------------------------------------------------------------- animation

  const centre = (p) => [p.x + 0.5, p.y + 0.5];
  const isSeenNow = (p) => board.visible[p.y * state.w + p.x];

  function apply(event, now) {
    const e = ents.get(event.id);
    switch (event.type) {
      case 'move': {
        if (!e) break;
        const { from, to, how } = event;
        if (to.x !== from.x) e.facing = to.x < from.x ? 'left' : 'right';
        e.x = to.x;
        e.y = to.y;
        if (how === 'blink') {
          fx.burst(...centre(from), '#c890ff', 14);
          fx.ring(...centre(to), '#c890ff', 0.9);
          e.appear = now;
        } else {
          e.tween = { from, start: now, ms: how === 'charge' ? 130 : STEP_MS, hop: how === 'step' };
          if (how === 'charge') for (let x = from.x, y = from.y; x !== to.x || y !== to.y; x += Math.sign(to.x - x), y += Math.sign(to.y - y)) fx.burst(x + 0.5, y + 0.8, '#d8c3b0', 4, 1);
        }
        break;
      }
      case 'attack':
        if (!e) break;
        if (event.dir.dx) e.facing = event.dir.dx < 0 ? 'left' : 'right';
        e.lunge = { ...event.dir, start: now };
        e.striking = now + 170;
        break;
      case 'hurt': {
        if (!e) break;
        e.flash = now + 110;
        e.hp = event.hp;
        if (event.id !== 0 && !isSeenNow(e)) break;
        fx.text(e.x + 0.5, e.y + 0.25, `-${event.amount}`, event.id === 0 ? '#ff5470' : '#fff2a8', event.id === 0 ? 0.56 : 0.46);
        fx.burst(...centre(e), event.id === 0 ? '#ff4f6d' : '#ffe9a8', 7);
        if (event.id === 0) {
          e.hurting = now + 260;
          hurtAt = now;
          fx.shake(7);
        }
        break;
      }
      case 'heal':
        fx.text(e.x + 0.5, e.y + 0.25, `+${event.amount}`, '#8dffb4');
        fx.burst(...centre(e), '#8dffb4', 9, 1.4);
        break;
      case 'block':
        fx.text(e.x + 0.5, e.y + 0.2, 'Blocked!', '#9fe6ff', 0.34);
        fx.ring(...centre(e), '#9fe6ff', 0.8);
        break;
      case 'revive':
        fx.text(e.x + 0.5, e.y, 'Reborn!', '#ffcf5c', 0.4);
        fx.ring(...centre(e), '#ff9a1f', 2);
        fx.burst(...centre(e), '#ffb02e', 24, 3.5);
        break;
      case 'die':
        if (isSeenNow(event.at)) {
          fx.burst(...centre(event.at), '#d9d2ff', 12, 2.2, 0.13);
          fx.burst(...centre(event.at), '#ffd27a', 7, 3);
          fx.ring(...centre(event.at), '#ffffff', 0.7);
        }
        ents.delete(event.id);
        break;
      case 'dead':
        ents.get(0).deadAt = now;
        fx.burst(...centre(ents.get(0)), '#ffb23c', 22, 3);
        fx.shake(12);
        break;
      case 'win':
        fx.shake(12);
        for (let i = 0; i < 5; i++) fx.ring(...centre(ents.get(0)), '#ffd23f', 1 + i);
        break;
      case 'floorDone':
        ents.get(0).sinkAt = now + 80;
        fx.burst(...centre(event.at), '#ffe27a', 16, 2);
        break;
      case 'pickup': {
        board.items.delete(event.item.id);
        fx.burst(...centre(event.at), event.item.kind === 'gem' ? '#8ef3ff' : '#ffe9a8', 7, 1.6, 0.06);
        break;
      }
      case 'open': {
        const i = event.at.y * state.w + event.at.x;
        if (event.tile === 'door' || event.tile === 'locked') {
          board.tiles[i] = 'door';
          board.open[i] = true;
          fx.burst(event.at.x + 0.5, event.at.y + 0.8, event.tile === 'locked' ? '#ffd23f' : '#d8c3b0', 8, 1.6);
          break;
        }
        for (const item of board.items.values()) {
          if (item.x === event.at.x && item.y === event.at.y) board.items.delete(item.id);
        }
        if (event.tile === 'chest') ghosts.push({ ...event.at, kind: 'chest', start: now, ms: 900 });
        else ghosts.push({ ...event.at, kind: 'shrine', start: now, ms: 1500 });
        fx.burst(...centre(event.at), '#ffd23f', 16, 2.6);
        break;
      }
      case 'throw': {
        const points = [event.from, ...event.path];
        shots.push({ kind: event.item, points, start: now, ms: event.path.length * 30 });
        break;
      }
      case 'shoot': {
        const from = ents.get(event.id);
        if (from && event.path.length) shots.push({ kind: 'arrow', points: [{ x: from.x, y: from.y }, ...event.path], start: now, ms: event.path.length * 24 });
        break;
      }
      case 'explode':
        for (const t of event.tiles) fx.bloom(t.x + 0.5, t.y + 0.5, '#ff7a1f', Math.hypot(t.x - event.at.x, t.y - event.at.y) * 0.04);
        fx.burst(...centre(event.at), '#ffd27a', 22, 4.5);
        fx.shake(10);
        break;
      case 'slam':
        for (const t of event.tiles) fx.bloom(t.x + 0.5, t.y + 0.5, '#ff3355');
        fx.shake(8);
        break;
      case 'destroy':
        board.tiles[event.at.y * state.w + event.at.x] = 'floor';
        fx.burst(...centre(event.at), '#c9b8a8', 14, 3, 0.14);
        break;
      case 'freeze':
        fx.ring(...centre(ents.get(0)), '#9fe6ff', 4);
        for (const id of event.ids) {
          const m = ents.get(id);
          if (!m) continue;
          m.frozen = true;
          fx.burst(...centre(m), '#d6f6ff', 10, 1.8);
        }
        break;
      case 'reveal':
        if (!e) break;
        e.hidden = false;
        e.pose = 'idle';
        fx.text(e.x + 0.5, e.y, 'Mimic!', '#ff8fa3', 0.34);
        fx.burst(...centre(e), '#ff5a7c', 12);
        break;
      case 'spawn':
        ents.set(event.id, { ...entity({ id: event.id, ...event.at, hp: 1, maxHp: 1 }, event.kind), appear: now });
        fx.burst(...centre(event.at), '#ff7a2f', 12);
        break;
      case 'wake':
        if (e && isSeenNow(e)) fx.text(e.x + 0.5, e.y + 0.1, '!', '#ffd23f', 0.5);
        break;
      case 'spikes':
        board.spikes = event.up ? 'up' : state.spikesRise ? 'warn' : 'down';
        break;
      case 'quick':
        fx.text(ents.get(0).x + 0.5, ents.get(0).y, 'Quickstep!', '#7ff0c0', 0.34);
        break;
      default:
    }
  }

  // Ends the running turn at once: everything left is applied and the board catches up.
  function finish() {
    if (!turn) return;
    const { resolve, hook } = turn;
    turn = null;
    const now = performance.now();
    for (const { event } of queue.splice(0)) {
      apply(event, now);
      hook(event);
    }
    sync();
    resolve();
  }

  /** Animates one turn's events, calling `hook(event)` as each happens. */
  function play(events, hook) {
    finish();
    const now = performance.now();
    let base = 0;
    let offset = 0;
    let phase = 0;
    let end = 0;
    let moved = false;
    for (const event of events) {
      if (event.phase !== phase) {
        phase = event.phase;
        base = Math.max(base + offset, base + (moved ? 60 : 0));
        offset = 0;
        moved = false;
      }
      const at = base + offset;
      queue.push({ at, event });
      let length = 0;
      if (event.type === 'move' || event.type === 'attack') {
        moved = true;
        length = STEP_MS;
        if (event.how === 'charge') offset += 120;
      } else if (event.type === 'throw') offset += event.path.length * 30;
      else if (event.type === 'shoot') offset += event.path.length * 24;
      else if (event.type === 'explode' || event.type === 'slam') length = 140;
      end = Math.max(end, at + length, base + offset);
    }
    // Sight and light follow the hero at once; old warnings stay up until the foes act.
    board.visible = state.visible;
    board.seen = state.seen;
    if (!events.some((e) => e.phase > 0)) board.threats = state.threats;
    marker = null;
    return new Promise((resolve) => {
      turn = { start: now, end: Math.max(end, 90), resolve, hook };
      step(now);
    });
  }

  function step(now) {
    if (!turn) return;
    const elapsed = now - turn.start;
    while (queue.length && queue[0].at <= elapsed) {
      const { event } = queue.shift();
      if (event.phase > 0) board.threats = state.threats;
      apply(event, now);
      turn.hook(event);
    }
    if (elapsed >= turn.end && !queue.length) finish();
  }

  // A refused move: a small shove towards the wall.
  function nudge(dx, dy) {
    nudged = { dx, dy, start: performance.now() };
  }

  // ---------------------------------------------------------------- drawing

  function updateLight(dt) {
    const s = state;
    const hero = ents.get(0);
    const k = 1 - Math.exp(-dt * 14);
    const reach = s.hero.light;
    for (let i = 0; i < s.w * s.h; i++) {
      let dark = 1;
      let grey = 0;
      if (board.visible[i]) {
        const d = Math.hypot((i % s.w) - hero.x, Math.floor(i / s.w) - hero.y);
        const start = Math.min(2.2, reach * 0.4);
        dark = clamp((d - start) * (fitted ? 0.055 : 0.11), 0, 0.46);
      } else if (board.seen[i]) {
        dark = 0.68;
        grey = 0.85;
      }
      light.dark[i] += (dark - light.dark[i]) * k;
      light.grey[i] += (grey - light.grey[i]) * k;
    }
  }

  // One pixel of darkness per tile, smoothly scaled up over the board.
  function shade(target, values, color) {
    const c = target.getContext('2d');
    const image = c.createImageData(target.width, target.height);
    for (let y = 0; y < target.height; y++) {
      for (let x = 0; x < target.width; x++) {
        const i = clamp(y - 1, 0, state.h - 1) * state.w + clamp(x - 1, 0, state.w - 1);
        image.data.set([color[0], color[1], color[2], Math.round(values[i] * 255)], (y * target.width + x) * 4);
      }
    }
    c.putImageData(image, 0, 0);
    ctx.drawImage(target, -size, -size, target.width * size, target.height * size);
  }

  function drawTile(x, y, t) {
    const i = y * state.w + x;
    const kind = board.tiles[i];
    const solid = (tx, ty) => tx < 0 || ty < 0 || tx >= state.w || ty >= state.h || SOLID.has(board.tiles[ty * state.w + tx]);
    const walls = { n: solid(x, y - 1), s: solid(x, y + 1), e: solid(x + 1, y), w: solid(x - 1, y) };
    const tileState = kind === 'door' ? (board.open[i] ? 'open' : 'closed') : kind === 'spikes' ? board.spikes : undefined;
    let variant = hash(x, y);
    // Keep the decorated floor looks rare enough to stay special.
    if (kind === 'floor' && variant % 16 >= 13 && hash(y + 7, x + 3) % 2) variant = hash(y, x) % 13;
    art.tile(ctx, kind, x * size, y * size, size, { biome: state.biome, variant, walls, state: tileState, t });
  }

  function position(e, now) {
    let { x, y } = e;
    let hop = 0;
    let sy = 1;
    if (e.tween) {
      const p = (now - e.tween.start) / e.tween.ms;
      if (p >= 1) e.tween = null;
      else {
        const q = easeOut(Math.max(0, p));
        x = e.tween.from.x + (e.x - e.tween.from.x) * q;
        y = e.tween.from.y + (e.y - e.tween.from.y) * q;
        if (e.tween.hop && !reducedMotion()) {
          hop = Math.sin(p * Math.PI) * 0.18;
          sy = p < 0.7 ? 1.08 : 0.9;
        }
      }
    }
    if (e.lunge) {
      const p = (now - e.lunge.start) / 150;
      if (p >= 1) e.lunge = null;
      else {
        const reach = Math.sin(p * Math.PI) * 0.38;
        x += Math.sign(e.lunge.dx) * reach;
        y += Math.sign(e.lunge.dy) * reach;
      }
    }
    if (e.id === 0 && nudged) {
      const p = (now - nudged.start) / 140;
      if (p >= 1) nudged = null;
      else {
        x += nudged.dx * Math.sin(p * Math.PI) * 0.12;
        y += nudged.dy * Math.sin(p * Math.PI) * 0.12;
      }
    }
    return { x, y, hop, sy };
  }

  function drawEntity(e, now, t) {
    const at = position(e, now);
    let alpha = 1;
    let { sy } = at;
    if (e.appear) {
      const p = (now - e.appear) / 180;
      if (p >= 1) e.appear = null;
      else {
        alpha = Math.max(0, p);
        sy *= 0.5 + 0.5 * easeOut(Math.max(0, p));
      }
    }
    if (e.id === 0) {
      if (e.deadAt) alpha = clamp(1 - (now - e.deadAt) / 500, 0, 1);
      if (e.sinkAt) {
        const p = clamp((now - e.sinkAt) / 300, 0, 1);
        alpha = 1 - p;
        sy *= 1 - 0.5 * p;
      }
      if (!alpha) return;
    }
    let pose = e.pose;
    if (e.id === 0) pose = e.hurting > now ? 'hurt' : e.striking > now ? 'attack' : 'idle';
    else if (e.striking > now && ['slime', 'bat', 'skeleton', 'king', 'mimic'].includes(e.kind)) pose = 'attack';
    const px = at.x * size;
    const py = (at.y - at.hop) * size;
    const feet = py + size * 0.92;
    ctx.save();
    ctx.translate(0, feet);
    ctx.scale(1, sy);
    ctx.translate(0, -feet);
    art.entity(ctx, e.kind, px, py, size, {
      t, facing: e.facing, pose, flash: e.flash > now, frozen: e.frozen, alpha, seed: e.id,
    });
    ctx.restore();
  }

  function drawHealth(e, now) {
    if (e.id === 0 || e.hidden || e.maxHp <= 1 || (e.hp >= e.maxHp && e.kind !== 'king')) return;
    const at = position(e, now);
    const king = e.kind === 'king';
    const w = size * (king ? 1.7 : 0.62);
    const x = (at.x + 0.5) * size - w / 2;
    const y = (at.y - (king ? 0.68 : 0.04)) * size;
    const gap = 1.5;
    const each = (w - gap * (e.maxHp + 1)) / e.maxHp;
    ctx.fillStyle = '#170c24';
    ctx.fillRect(x, y, w, king ? 8 : 6);
    for (let i = 0; i < e.maxHp; i++) {
      ctx.fillStyle = i < e.hp ? '#ff4f6d' : '#4a3350';
      ctx.fillRect(x + gap + i * (each + gap), y + gap, each, (king ? 8 : 6) - gap * 2);
    }
  }

  function drawShot(shot, now, t) {
    const p = clamp((now - shot.start) / Math.max(1, shot.ms), 0, 1);
    const f = p * (shot.points.length - 1);
    const i = Math.min(shot.points.length - 2, Math.floor(f));
    const [a, b] = [shot.points[i], shot.points[i + 1]];
    const x = (a.x + (b.x - a.x) * (f - i) + 0.5) * size;
    let y = (a.y + (b.y - a.y) * (f - i) + 0.5) * size;
    ctx.save();
    if (shot.kind === 'bomb') y -= Math.sin(p * Math.PI) * size * 0.7;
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
      // Turning the context would upset the art's sprite sizing, so only the bomb bobs.
      art.item(ctx, shot.kind, -size / 2, -size / 2, size, { t });
    }
    ctx.restore();
    return p < 1;
  }

  function drawAim(t) {
    const pulse = 0.6 + 0.4 * Math.sin(t * 6);
    const hero = ents.get(0);
    const color = aim.item === 'blink' ? '200,140,255' : aim.item === 'bomb' ? '255,170,60' : '190,230,255';
    for (const option of aim.options) {
      for (const tile of option.blast) {
        ctx.fillStyle = `rgba(${color},${0.1 + 0.06 * pulse})`;
        ctx.fillRect(tile.x * size + 1, tile.y * size + 1, size - 2, size - 2);
      }
      ctx.save();
      ctx.strokeStyle = `rgba(${color},0.9)`;
      ctx.lineWidth = 3;
      ctx.setLineDash([2, size * 0.22]);
      ctx.lineDashOffset = -t * 24;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo((hero.x + 0.5) * size, (hero.y + 0.5) * size);
      ctx.lineTo((option.to.x + 0.5) * size, (option.to.y + 0.5) * size);
      ctx.stroke();
      ctx.setLineDash([]);
      const inset = 3 + pulse * 2;
      ctx.fillStyle = `rgba(${color},0.26)`;
      ctx.strokeStyle = `rgba(${color},1)`;
      ctx.beginPath();
      ctx.roundRect(option.to.x * size + inset, option.to.y * size + inset, size - inset * 2, size - inset * 2, size * 0.22);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawMinimap(t) {
    const s = state;
    const cell = Math.max(3, Math.floor(88 / Math.max(s.w, s.h)));
    const w = s.w * cell;
    const x0 = width - w - 14;
    const y0 = 14;
    ctx.save();
    ctx.fillStyle = 'rgba(14,10,32,0.7)';
    ctx.strokeStyle = 'rgba(255,200,130,0.35)';
    ctx.beginPath();
    ctx.roundRect(x0 - 6, y0 - 6, w + 12, s.h * cell + 12, 10);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < s.w * s.h; i++) {
      if (!board.seen[i] || SOLID.has(board.tiles[i])) continue;
      ctx.fillStyle = board.tiles[i] === 'pit' ? '#2a2440' : board.tiles[i] === 'locked' ? '#d9a23a' : board.visible[i] ? '#c9bde8' : '#77709c';
      ctx.fillRect(x0 + (i % s.w) * cell, y0 + Math.floor(i / s.w) * cell, cell, cell);
    }
    const dot = (p, color, r) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x0 + (p.x + 0.5) * cell, y0 + (p.y + 0.5) * cell, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const item of board.items.values()) {
      if (board.seen[item.y * s.w + item.x] && item.kind === 'shrine') dot(item, '#7fe3ff', cell * 0.8);
    }
    const stairs = board.tiles.indexOf('stairs');
    if (stairs >= 0 && board.seen[stairs]) dot({ x: stairs % s.w, y: Math.floor(stairs / s.w) }, '#ffd23f', cell);
    dot(ents.get(0), '#ff6b4a', cell * (0.9 + 0.2 * Math.sin(t * 5)));
    ctx.restore();
  }

  function draw(now, dt) {
    const s = state;
    const t = now / 1000;
    const hero = ents.get(0);
    const at = position(hero, now);
    const target = cameraTarget(at.x, at.y);
    const follow = 1 - Math.exp(-dt * 9);
    cam.x += (target.x - cam.x) * follow;
    cam.y += (target.y - cam.y) * follow;
    updateLight(dt);
    fx.update(dt);

    ctx.clearRect(0, 0, width, height);
    if (!fitted) {
      ctx.fillStyle = VOID;
      ctx.fillRect(0, 0, width, height);
    }
    const shake = fx.offset();
    const ox = Math.round(-cam.x + shake.x);
    const oy = Math.round(-cam.y + shake.y);
    ctx.save();
    ctx.translate(ox, oy);

    if (fitted) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = VOID;
      ctx.fillRect(0, 0, s.w * size, s.h * size);
      ctx.restore();
    }

    const x0 = clamp(Math.floor(-ox / size) - 1, 0, s.w - 1);
    const x1 = clamp(Math.ceil((width - ox) / size) + 1, 0, s.w - 1);
    const y0 = clamp(Math.floor(-oy / size) - 1, 0, s.h - 1);
    const y1 = clamp(Math.ceil((height - oy) / size) + 1, 0, s.h - 1);
    const range = (fn) => {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) fn(x, y, y * s.w + x);
    };

    range((x, y, i) => { if (board.seen[i]) drawTile(x, y, board.visible[i] ? t : 0); });

    // Remembered things lie under the darkness; things in sight stand above it.
    const rows = new Map();
    const place = (y, fn) => {
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push(fn);
    };
    const itemDraw = (item) => () => art.item(ctx, item.kind, item.x * size, item.y * size, size, { t, seed: item.id });
    for (const item of board.items.values()) {
      const i = item.y * s.w + item.x;
      if (!board.seen[i]) continue;
      if (board.visible[i]) place(item.y, itemDraw(item));
      else itemDraw(item)();
    }
    for (const e of ents.values()) {
      if (e.hidden && !board.visible[e.y * s.w + e.x] && board.seen[e.y * s.w + e.x]) drawEntity(e, now, 0);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, s.w * size, s.h * size);
    ctx.clip();
    ctx.globalCompositeOperation = 'saturation';
    shade(greyCanvas, light.grey, [128, 128, 128]);
    ctx.globalCompositeOperation = 'source-over';
    shade(lightCanvas, light.dark, [7, 5, 22]);
    ctx.restore();

    art.glow(ctx, (at.x + 0.5) * size, (at.y + 0.5) * size, size * (fitted ? 4.2 : 3.8), t, '#ff9d3c', 0.9);
    range((x, y, i) => {
      if (!board.seen[i]) return;
      const seen = board.visible[i] ? 1 : 0.3;
      if (board.tiles[i] === 'torch') art.glow(ctx, (x + 0.5) * size, (y + 0.9) * size, size * 1.9, t + x, '#ff8a2a', 0.9 * seen);
      else if (board.tiles[i] === 'stairs') art.glow(ctx, (x + 0.5) * size, (y + 0.5) * size, size * 1.5, t, '#ffb52e', 1.3 * Math.max(0.6, seen));
    });

    for (const { x, y } of board.threats) {
      if (board.seen[y * s.w + x]) art.threat(ctx, x * size, y * size, size, t);
    }
    if (aim) drawAim(t);
    if (marker) {
      ctx.strokeStyle = 'rgba(255,210,120,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc((marker.x + 0.5) * size, (marker.y + 0.5) * size, size * (0.26 + 0.05 * Math.sin(t * 8)), 0, Math.PI * 2);
      ctx.stroke();
    }

    ghosts = ghosts.filter((g) => now - g.start < g.ms);
    for (const g of ghosts) {
      place(g.y, () => {
        ctx.globalAlpha = clamp((g.start + g.ms - now) / 300, 0, 1);
        art.item(ctx, g.kind, g.x * size, g.y * size, size, { t, state: g.kind === 'chest' ? 'open' : 'spent' });
        ctx.globalAlpha = 1;
      });
    }
    const living = [...ents.values()].filter((e) => {
      if (e.id === 0) return true;
      const here = board.visible[e.y * s.w + e.x];
      return here || (e.tween && board.visible[e.tween.from.y * s.w + e.tween.from.x]);
    });
    // The hero goes last within a row.
    for (const e of living.sort((a, b) => (a.id === 0) - (b.id === 0))) place(e.y, () => drawEntity(e, now, t));
    for (const y of [...rows.keys()].sort((a, b) => a - b)) for (const fn of rows.get(y)) fn();
    for (const e of living) drawHealth(e, now);

    shots = shots.filter((shot) => drawShot(shot, now, t));
    fx.draw(ctx, size);
    ctx.restore();

    if (minimap && !fitted) drawMinimap(t);

    // Red at the edges: a flash when struck, and a heartbeat on the last heart.
    const flash = Math.max(0, 1 - (now - hurtAt) / 450) * 0.55;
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

  function loop(now) {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!state) return;
    step(performance.now());
    draw(performance.now(), dt);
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
    const tx = Math.floor((event.clientX - rect.left + cam.x) / size);
    const ty = Math.floor((event.clientY - rect.top + cam.y) / size);
    onTap(tx, ty);
  });
  canvas.addEventListener('pointercancel', () => { press = null; });

  new ResizeObserver(() => {
    measure();
    if (state) cam = cameraTarget(state.hero.x, state.hero.y);
  }).observe(canvas);

  return {
    load,
    play,
    finish,
    nudge,
    setAim: (next) => { aim = next; },
    setMarker: (next) => { marker = next; },
    setMinimap: (on) => { minimap = on; },
    /** Viewport position of the middle of a tile. */
    screenOf(x, y) {
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + (x + 0.5) * size - cam.x, y: rect.top + (y + 0.5) * size - cam.y, size };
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
