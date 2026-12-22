// Board rendering and animation: one DOM node per piece id, moved with transforms only.
import { pieceSvg } from './shapes.js';
import { reducedMotion } from './fx.js';

const CALLOUTS = ['Nice!', 'Sweet!', 'Wow!', 'Unreal!'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * `wrap` is the element the board is fitted into. `onSwap(a, b)` receives cell indexes.
 * `hooks.step(step)` is called as each step is shown so the HUD can follow along.
 */
export function createBoard({ wrap, state, fx, audio, onSwap, onTouch }) {
  const { cols, rows } = state;
  const board = document.createElement('div');
  board.className = 'board';
  const layer = (className) => {
    const el = document.createElement('div');
    el.className = className;
    board.append(el);
    return el;
  };
  const tiles = layer('tiles');
  const frostLayer = layer('frosts');
  const pieceLayer = layer('pieces');
  const floats = layer('floats');
  wrap.append(board);

  let size = 40;
  let locked = false;
  let dead = false;
  let selected = null;
  let press = null;
  const pieces = new Map();
  const frost = new Map();

  const col = (cell) => cell % cols;
  const row = (cell) => Math.floor(cell / cols);
  const place = (x, y) => `translate3d(${x * size}px, ${y * size}px, 0)`;
  const speed = () => (reducedMotion() ? 0.5 : 1);
  const wait = (ms) => sleep(ms * speed());
  const animate = (el, frames, duration, options = {}) =>
    el.animate(frames, {
      fill: 'backwards',
      easing: 'ease-out',
      ...options,
      duration: duration * speed(),
      delay: (options.delay ?? 0) * speed(),
    });

  function addPiece({ id, colour, special }, x, y) {
    const el = document.createElement('div');
    el.className = 'piece';
    el.innerHTML = '<div class="gem"></div>';
    const piece = { id, colour, special, x, y, el, gem: el.firstChild };
    paint(piece);
    el.style.transform = place(x, y);
    pieceLayer.append(el);
    pieces.set(id, piece);
    return piece;
  }

  function paint(piece) {
    piece.gem.innerHTML = pieceSvg(piece.colour, piece.special);
    piece.el.dataset.special = piece.special ?? '';
  }

  function moveTo(piece, x, y, duration, options) {
    const from = place(piece.x, piece.y);
    piece.x = x;
    piece.y = y;
    piece.el.style.transform = place(x, y);
    animate(piece.el, [{ transform: from }, { transform: place(x, y) }], duration, options);
  }

  function removePiece(piece, frames, duration, delay = 0) {
    pieces.delete(piece.id);
    const anim = animate(piece.gem, frames, duration, { delay, fill: 'forwards' });
    anim.onfinish = () => piece.el.remove();
    anim.oncancel = () => piece.el.remove();
  }

  // Centre of a cell in viewport coordinates, for the canvas effects.
  function point(cell) {
    const box = pieceLayer.getBoundingClientRect();
    return { x: box.left + (col(cell) + 0.5) * size, y: box.top + (row(cell) + 0.5) * size };
  }

  function buildTiles() {
    for (let i = 0; i < cols * rows; i++) {
      if (!state.playable[i]) continue;
      const tile = document.createElement('div');
      tile.className = (col(i) + row(i)) % 2 ? 'tile alt' : 'tile';
      tile.dataset.cell = i;
      tiles.append(tile);
      if (state.frost[i] > 0) {
        const ice = document.createElement('div');
        ice.className = 'frost';
        ice.dataset.layers = state.frost[i];
        ice.dataset.cell = i;
        frostLayer.append(ice);
        frost.set(i, ice);
      }
    }
  }

  function layout() {
    const availableWidth = wrap.clientWidth - 16;
    const availableHeight = wrap.clientHeight - 16;
    if (availableWidth <= 0 || availableHeight <= 0) return;
    size = Math.floor(Math.min(availableWidth, availableHeight * (cols / rows), 520) / cols);
    board.style.setProperty('--cell', `${size}px`);
    board.style.width = `${size * cols + 12}px`;
    board.style.height = `${size * rows + 12}px`;
    for (const el of [...tiles.children, ...frostLayer.children]) {
      const cell = Number(el.dataset.cell);
      el.style.transform = place(col(cell), row(cell));
    }
    for (const piece of pieces.values()) piece.el.style.transform = place(piece.x, piece.y);
  }

  // Make the view match the engine exactly.
  function sync() {
    const alive = new Set();
    state.cells.forEach((data, cell) => {
      if (!data) return;
      alive.add(data.id);
      const piece = pieces.get(data.id) ?? addPiece(data, col(cell), row(cell));
      if (piece.colour !== data.colour || piece.special !== data.special) {
        Object.assign(piece, { colour: data.colour, special: data.special });
        paint(piece);
      }
      piece.x = col(cell);
      piece.y = row(cell);
      piece.el.style.transform = place(piece.x, piece.y);
    });
    for (const piece of pieces.values()) {
      if (!alive.has(piece.id)) {
        piece.el.remove();
        pieces.delete(piece.id);
      }
    }
  }

  function dropIn() {
    sync();
    for (const piece of pieces.values()) {
      animate(
        piece.el,
        [
          { transform: place(piece.x, piece.y - rows), opacity: 0 },
          { transform: place(piece.x, piece.y), opacity: 1 },
        ],
        360,
        { delay: piece.x * 25 + (rows - piece.y) * 30, easing: 'cubic-bezier(.3,.7,.4,1.15)' },
      );
    }
  }

  function callout(text) {
    const el = document.createElement('div');
    el.className = 'callout';
    el.textContent = text;
    wrap.append(el);
    setTimeout(() => el.remove(), 1000);
  }

  function floatText(text, x, y) {
    const el = document.createElement('div');
    el.className = 'float';
    el.textContent = text;
    el.style.left = `${x * size}px`;
    el.style.top = `${y * size}px`;
    floats.append(el);
    setTimeout(() => el.remove(), 900);
  }

  function shake(strength) {
    if (reducedMotion()) return;
    const k = strength;
    animate(
      board,
      [[0, 0], [-k, k / 2], [k, -k / 2], [-k / 2, -k / 2], [k / 3, k / 3], [0, 0]].map(([x, y]) => ({
        transform: `translate(${x}px, ${y}px)`,
      })),
      300,
    );
  }

  function showEffect(effect) {
    const origin = point(effect.origin);
    const width = size * cols;
    const height = size * rows;
    const box = pieceLayer.getBoundingClientRect();
    if (effect.kind === 'row') {
      fx.streak(origin, { x: box.left, y: origin.y }, { x: box.left + width, y: origin.y }, effect.colour, size * 0.9);
    } else if (effect.kind === 'col') {
      fx.streak(origin, { x: origin.x, y: box.top }, { x: origin.x, y: box.top + height }, effect.colour, size * 0.9);
    } else if (effect.kind === 'burst') {
      fx.ring(origin.x, origin.y, size * (effect.radius + 1.1), effect.colour);
    } else if (effect.kind === 'all') {
      fx.ring(box.left + width / 2, box.top + height / 2, width, effect.colour);
    } else {
      effect.targets.forEach((target, i) => {
        const to = point(target);
        fx.zap(origin.x, origin.y, to.x, to.y, effect.colour, Math.min(i * 12, 120));
      });
    }
  }

  async function showSwap(step) {
    const first = pieces.get(step.aId);
    const second = pieces.get(step.bId);
    const [ax, ay, bx, by] = [col(step.a), row(step.a), col(step.b), row(step.b)];
    audio.play('swap');
    moveTo(first, bx, by, 150, { easing: 'ease-in-out' });
    moveTo(second, ax, ay, 150, { easing: 'ease-in-out' });
    await wait(150);
    if (step.legal || dead) return;
    audio.play('bad');
    audio.buzz(30);
    moveTo(first, ax, ay, 160, { easing: 'ease-in-out' });
    moveTo(second, bx, by, 160, { easing: 'ease-in-out' });
    await wait(160);
    for (const piece of [first, second]) {
      animate(piece.gem, [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), 220);
    }
    await wait(200);
  }

  async function showClear(step) {
    const big = step.effects.length > 0;
    if (step.cascade >= 2) callout(CALLOUTS[Math.min(step.cascade - 2, CALLOUTS.length - 1)]);
    audio.play('match', step.cascade);
    if (big) {
      audio.play('blast');
      audio.buzz([20, 30, 40]);
      step.effects.forEach(showEffect);
      shake(Math.min(4 + step.effects.length * 2 + step.cells.length / 8, 12));
    } else {
      audio.buzz(12);
    }

    const creationOf = new Map();
    for (const made of step.specialsCreated) made.merged.forEach((id) => creationOf.set(id, made.cell));

    const origin = step.effects[0]?.origin;
    for (const item of step.cells) {
      const piece = pieces.get(item.id);
      if (!piece) continue;
      const target = creationOf.get(item.id);
      if (target !== undefined) {
        moveTo(piece, col(target), row(target), 180, { easing: 'ease-in' });
        removePiece(piece, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.5)', opacity: 0 }], 190);
        continue;
      }
      // Blasts ripple outwards from where they started.
      const distance = origin === undefined ? 0 : Math.hypot(col(item.cell) - col(origin), row(item.cell) - row(origin));
      const delay = Math.min(distance * 28, 160);
      removePiece(
        piece,
        [
          { transform: 'scale(1)', opacity: 1 },
          { transform: 'scale(1.28)', opacity: 1, offset: 0.35 },
          { transform: 'scale(.1)', opacity: 0 },
        ],
        240,
        delay,
      );
      const { x, y } = point(item.cell);
      fx.burst(x, y, item.colour, size, (delay + 70) * speed());
    }

    for (const made of step.specialsCreated) {
      const piece = pieces.get(made.id);
      Object.assign(piece, { colour: made.colour, special: made.special });
      paint(piece);
      animate(piece.gem, [{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], 320, { delay: 130 });
      const { x, y } = point(made.cell);
      fx.ring(x, y, size, made.colour);
    }
    if (step.specialsCreated.length) audio.play('special');

    for (const { cell, layers } of step.frostHits) {
      const ice = frost.get(cell);
      if (!ice) continue;
      const { x, y } = point(cell);
      fx.burst(x, y, 5, size * 0.7);
      if (layers > 0) {
        ice.dataset.layers = layers;
        ice.classList.add('cracked');
      } else {
        frost.delete(cell);
        ice.classList.add('gone');
        setTimeout(() => ice.remove(), 350);
      }
    }

    const cleared = [...step.cells, ...step.specialsCreated];
    if (cleared.length) {
      const mean = (get) => cleared.reduce((sum, item) => sum + get(item.cell), 0) / cleared.length;
      floatText(`+${step.scoreGained}`, mean(col) + 0.5, mean(row) + 0.5);
    }
    await wait(big ? 400 : 250);
  }

  async function showFall(step) {
    let longest = 0;
    const drop = (piece, cell, options = {}) => {
      const distance = row(cell) - piece.y;
      const duration = 110 + 75 * Math.sqrt(distance);
      const delay = col(cell) * 14;
      moveTo(piece, col(cell), row(cell), duration, { delay, easing: 'cubic-bezier(.45,.05,.85,.6)', ...options });
      animate(
        piece.gem,
        [
          { transform: 'none' },
          { transform: 'translateY(8%) scale(1.12, .84)' },
          { transform: 'translateY(-5%) scale(.95, 1.06)' },
          { transform: 'none' },
        ],
        200,
        { delay: delay + duration, fill: 'none' },
      );
      longest = Math.max(longest, delay + duration);
    };
    for (const move of step.moves) drop(pieces.get(move.id), move.to);

    // New pieces queue up above the board in the order they will land.
    const lowest = new Map();
    for (const spawn of step.spawns) lowest.set(spawn.col, Math.max(lowest.get(spawn.col) ?? 0, spawn.toRow));
    for (const spawn of step.spawns) {
      const piece = addPiece(spawn, spawn.col, spawn.toRow - lowest.get(spawn.col) - 1);
      drop(piece, spawn.cell);
    }
    if (longest) await wait(longest + 110);
  }

  async function showConvert(step) {
    step.pieces.forEach((item, i) => {
      const delay = i * 45;
      if (step.origin !== null) {
        const from = point(step.origin);
        const to = point(item.cell);
        fx.zap(from.x, from.y, to.x, to.y, item.colour, delay * speed());
      }
      setTimeout(() => {
        const piece = pieces.get(item.id);
        if (!piece || dead) return;
        Object.assign(piece, { colour: item.colour, special: item.special });
        paint(piece);
        animate(piece.gem, [{ transform: 'scale(1.6) rotate(-25deg)' }, { transform: 'none' }], 260);
        const { x, y } = point(item.cell);
        fx.burst(x, y, item.colour, size);
      }, delay * speed());
    });
    audio.play('special');
    await wait(step.pieces.length * 45 + 320);
  }

  async function showShuffle(step) {
    callout('Shuffle!');
    await wait(350);
    for (const item of step.pieces) {
      const piece = pieces.get(item.id);
      Object.assign(piece, { colour: item.colour, special: item.special });
      paint(piece);
      moveTo(piece, col(item.cell), row(item.cell), 450, { easing: 'cubic-bezier(.6,-.2,.3,1.2)' });
      animate(piece.gem, [{ transform: 'none' }, { transform: 'scale(.55) rotate(180deg)' }, { transform: 'rotate(360deg)' }], 450);
    }
    await wait(500);
  }

  async function showBonus(step) {
    callout('Bonus!');
    audio.play('special');
    floatText(`+${step.points}`, cols / 2, rows / 2);
    await wait(550);
  }

  async function showBanner(step) {
    callout(step.text);
    await wait(700);
  }

  const players = {
    swap: showSwap,
    clear: showClear,
    fall: showFall,
    convert: showConvert,
    shuffle: showShuffle,
    bonus: showBonus,
    banner: showBanner,
  };

  async function play(steps, onStep) {
    for (const step of steps) {
      if (dead) return;
      onStep(step);
      await players[step.type](step);
    }
    if (!dead) sync();
  }

  // ---- input

  function select(cell) {
    if (selected !== null) pieces.get(state.cells[selected]?.id)?.el.classList.remove('selected');
    selected = cell;
    if (cell !== null) pieces.get(state.cells[cell].id)?.el.classList.add('selected');
  }

  function clearHint() {
    for (const el of pieceLayer.querySelectorAll('.hint')) el.classList.remove('hint');
  }

  function hint(move) {
    clearHint();
    if (locked || !move) return;
    for (const cell of [move.a, move.b]) pieces.get(state.cells[cell]?.id)?.el.classList.add('hint');
  }

  function cellAt(x, y) {
    const box = pieceLayer.getBoundingClientRect();
    const cx = Math.floor((x - box.left) / size);
    const cy = Math.floor((y - box.top) / size);
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return null;
    return state.playable[cy * cols + cx] ? cy * cols + cx : null;
  }

  function swap(a, b) {
    select(null);
    onSwap(a, b);
  }

  // Cancelling a touch keeps iOS from starting its edge-swipe back gesture on the outer columns.
  // Only touches in that edge strip are cancelled: iOS does not count a cancelled touch as the
  // tap that is allowed to start audio, so cancelling every touch left the game silent.
  const EDGE = 28;
  board.addEventListener('touchstart', (event) => {
    const x = event.touches[0].clientX;
    if (event.cancelable && (x < EDGE || x > window.innerWidth - EDGE)) event.preventDefault();
  }, { passive: false });
  board.addEventListener('pointerdown', (event) => {
    if (locked || !event.isPrimary) return;
    clearHint();
    onTouch();
    const cell = cellAt(event.clientX, event.clientY);
    if (cell === null) return;
    press = { cell, x: event.clientX, y: event.clientY, id: event.pointerId };
    board.setPointerCapture(event.pointerId);
  });

  board.addEventListener('pointermove', (event) => {
    if (!press || locked || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < size / 3) return;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const x = col(press.cell) + (horizontal ? Math.sign(dx) : 0);
    const y = row(press.cell) + (horizontal ? 0 : Math.sign(dy));
    const from = press.cell;
    press = null;
    if (x >= 0 && y >= 0 && x < cols && y < rows && state.playable[y * cols + x]) swap(from, y * cols + x);
  });

  board.addEventListener('pointerup', (event) => {
    if (!press || event.pointerId !== press.id) return;
    const { cell } = press;
    press = null;
    if (locked) return;
    if (selected === cell) select(null);
    else if (selected !== null && Math.abs(col(selected) - col(cell)) + Math.abs(row(selected) - row(cell)) === 1) swap(selected, cell);
    else {
      select(cell);
      audio.buzz(8);
    }
  });
  board.addEventListener('pointercancel', () => { press = null; });

  buildTiles();
  const observer = new ResizeObserver(layout);
  observer.observe(wrap);
  layout();
  dropIn();

  return {
    play,
    hint,
    clearHint,
    setLocked(value) {
      locked = value;
      if (value) {
        select(null);
        clearHint();
      }
    },
    destroy() {
      dead = true;
      observer.disconnect();
      board.remove();
      for (const el of wrap.querySelectorAll('.callout')) el.remove();
    },
  };
}
