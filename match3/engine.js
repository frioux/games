// Tumble: pure game logic. No DOM, no Math.random, no Date.
// All randomness flows from `state.rng`, so a seed plus a move list replays exactly.

const PRISM = -1;
const BONUS_PER_MOVE = 100;
const BONUS_PIECES = 8;
const SPECIAL_POINTS = { lineH: 40, lineV: 40, burst: 60, prism: 100 };

export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

// mulberry32 over `box.rng`, so the generator state is plain data.
function random(box) {
  box.rng = (box.rng + 0x6d2b79f5) >>> 0;
  let t = box.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const randInt = (box, n) => Math.floor(random(box) * n);

export function makeRng(seed) {
  const box = { rng: hashString(seed) };
  return {
    next: () => random(box),
    int: (n) => randInt(box, n),
    pick: (list) => list[randInt(box, list.length)],
  };
}

function makeState(level, cols, rows) {
  return {
    cols,
    rows,
    colours: level.colours,
    playable: new Array(cols * rows).fill(true),
    frost: new Array(cols * rows).fill(0),
    cells: new Array(cols * rows).fill(null),
    rng: hashString(String(level.seed ?? 'test')),
    nextId: 1,
    score: 0,
    collected: [0, 0, 0, 0, 0, 0],
    goal: level.goal ?? { type: 'score', target: Infinity },
    stars: level.stars ?? [1000, 2000, 3000],
    movesLeft: level.moves ?? 99,
    noFail: Boolean(level.noFail),
  };
}

const newPiece = (state, colour, special = null) => ({ id: state.nextId++, colour, special });

/** level.mask: rows of '#' (playable) and '.' (hole); level.frost: rows of '0'-'2' or '.'. */
export function createState(level) {
  const state = makeState(level, level.cols, level.rows);
  for (let i = 0; i < state.cells.length; i++) {
    const x = i % state.cols;
    const y = Math.floor(i / state.cols);
    if (level.mask && level.mask[y][x] === '.') state.playable[i] = false;
    if (state.playable[i] && level.frost) state.frost[i] = Number(level.frost[y][x]) || 0;
  }
  for (let attempt = 0; attempt < 100; attempt++) {
    fillWithoutMatches(state);
    if (hasLegalMove(state)) return state;
  }
  reshuffle(state);
  return state;
}

/**
 * Build a state from an explicit grid, for tests. Each row is space separated tokens:
 * '0'-'5' colour, with suffix '-' (row line), '|' (column line) or '*' (burst); 'P' prism; '#' hole.
 */
export function stateFromGrid(grid, options = {}) {
  const rows = grid.map((row) => row.trim().split(/\s+/));
  const state = makeState({ colours: 6, ...options }, rows[0].length, rows.length);
  const specials = { '-': 'lineH', '|': 'lineV', '*': 'burst' };
  rows.flat().forEach((token, i) => {
    if (token === '#') state.playable[i] = false;
    else if (token === 'P') state.cells[i] = newPiece(state, PRISM, 'prism');
    else state.cells[i] = newPiece(state, Number(token[0]), specials[token[1]] ?? null);
  });
  if (options.frost) state.frost = options.frost.join('').split('').map((c) => Number(c) || 0);
  return state;
}

export function cloneState(state) {
  return {
    ...state,
    frost: state.frost.slice(),
    cells: state.cells.map((p) => (p ? { ...p } : null)),
    collected: state.collected.slice(),
  };
}

function colourAt(state, x, y) {
  if (x < 0 || y < 0 || x >= state.cols || y >= state.rows) return PRISM;
  const piece = state.cells[y * state.cols + x];
  return piece ? piece.colour : PRISM;
}

function fillWithoutMatches(state) {
  state.cells.fill(null);
  for (let i = 0; i < state.cells.length; i++) {
    if (!state.playable[i]) continue;
    state.cells[i] = newPiece(state, safeColour(state, i));
  }
}

// A random colour that does not complete a run with the cells already filled around `i`.
function safeColour(state, i) {
  const x = i % state.cols;
  const y = Math.floor(i / state.cols);
  const allowed = [];
  for (let c = 0; c < state.colours; c++) {
    const at = (dx, dy) => colourAt(state, x + dx, y + dy) === c;
    const horizontal = (at(-1, 0) && at(-2, 0)) || (at(-1, 0) && at(1, 0)) || (at(1, 0) && at(2, 0));
    const vertical = (at(0, -1) && at(0, -2)) || (at(0, -1) && at(0, 1)) || (at(0, 1) && at(0, 2));
    if (!horizontal && !vertical) allowed.push(c);
  }
  return allowed.length ? allowed[randInt(state, allowed.length)] : randInt(state, state.colours);
}

// ---------------------------------------------------------------- matching

export function findRuns(state) {
  const { cols, rows } = state;
  const runs = [];
  const scan = (outer, inner, index, dir) => {
    for (let a = 0; a < outer; a++) {
      let start = 0;
      for (let b = 1; b <= inner; b++) {
        const first = state.cells[index(a, start)];
        const here = b < inner ? state.cells[index(a, b)] : null;
        if (first && here && first.colour !== PRISM && here.colour === first.colour) continue;
        if (b - start >= 3) {
          const cells = [];
          for (let k = start; k < b; k++) cells.push(index(a, k));
          runs.push({ dir, cells });
        }
        start = b;
      }
    }
  };
  scan(rows, cols, (y, x) => y * cols + x, 'h');
  scan(cols, rows, (x, y) => y * cols + x, 'v');
  return runs;
}

// Runs that share a cell belong to one cluster (L, T and plus shapes).
function findClusters(state) {
  let clusters = [];
  for (const run of findRuns(state)) {
    const touching = clusters.filter((c) => run.cells.some((i) => c.cells.has(i)));
    const merged = { runs: [run], cells: new Set(run.cells) };
    for (const other of touching) {
      merged.runs.push(...other.runs);
      other.cells.forEach((i) => merged.cells.add(i));
    }
    clusters = clusters.filter((c) => !touching.includes(c));
    clusters.push(merged);
  }
  return clusters;
}

function specialFor(cluster) {
  const longest = cluster.runs.reduce((a, b) => (b.cells.length > a.cells.length ? b : a));
  if (longest.cells.length >= 5) return 'prism';
  if (cluster.runs.some((r) => r.dir === 'h') && cluster.runs.some((r) => r.dir === 'v')) return 'burst';
  // A horizontal four makes a column clearer, a vertical four a row clearer.
  if (longest.cells.length === 4) return longest.dir === 'h' ? 'lineV' : 'lineH';
  return null;
}

function creationCell(state, cluster, preferred) {
  const free = (i) => cluster.cells.has(i) && !state.cells[i].special;
  const longest = cluster.runs.reduce((a, b) => (b.cells.length > a.cells.length ? b : a));
  const crossing = longest.cells.filter((i) => cluster.runs.some((r) => r.dir !== longest.dir && r.cells.includes(i)));
  const middle = longest.cells[Math.floor((longest.cells.length - 1) / 2)];
  return [...preferred, ...crossing, middle, ...cluster.cells].find(free);
}

// ---------------------------------------------------------------- legality

export function areAdjacent(state, a, b) {
  const dx = Math.abs((a % state.cols) - (b % state.cols));
  const dy = Math.abs(Math.floor(a / state.cols) - Math.floor(b / state.cols));
  return dx + dy === 1;
}

const isCombo = (p, q) => p.special === 'prism' || q.special === 'prism' || Boolean(p.special && q.special);

function swapCells(state, a, b) {
  [state.cells[a], state.cells[b]] = [state.cells[b], state.cells[a]];
}

function inRun(state, i) {
  const x = i % state.cols;
  const y = Math.floor(i / state.cols);
  const colour = colourAt(state, x, y);
  if (colour === PRISM) return false;
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    let length = 1;
    for (const sign of [1, -1]) {
      for (let k = 1; colourAt(state, x + dx * k * sign, y + dy * k * sign) === colour; k++) length++;
    }
    if (length >= 3) return true;
  }
  return false;
}

export function isLegalMove(state, a, b) {
  const p = state.cells[a];
  const q = state.cells[b];
  if (!p || !q || !areAdjacent(state, a, b)) return false;
  if (isCombo(p, q)) return true;
  if (p.colour === q.colour) return false;
  swapCells(state, a, b);
  const legal = inRun(state, a) || inRun(state, b);
  swapCells(state, a, b);
  return legal;
}

export function legalMoves(state) {
  const moves = [];
  for (let i = 0; i < state.cells.length; i++) {
    const right = (i % state.cols) < state.cols - 1 ? i + 1 : -1;
    const down = i + state.cols < state.cells.length ? i + state.cols : -1;
    for (const j of [right, down]) {
      if (j >= 0 && isLegalMove(state, i, j)) moves.push({ a: i, b: j });
    }
  }
  return moves;
}

function hasLegalMove(state) {
  return legalMoves(state).length > 0;
}

/** A sensible legal move {a, b}, or null. Never touches the random generator. */
export function findHint(state) {
  const wanted = new Set(
    state.goal.type === 'collect'
      ? state.goal.items.filter((it) => state.collected[it.colour] < it.count).map((it) => it.colour)
      : [],
  );
  let best = null;
  let bestValue = -1;
  for (const move of legalMoves(state)) {
    const p = state.cells[move.a];
    const q = state.cells[move.b];
    let value = 0;
    if (isCombo(p, q)) {
      value = p.special && q.special ? 100 : 20;
    } else {
      swapCells(state, move.a, move.b);
      for (const cluster of findClusters(state)) {
        value += cluster.cells.size;
        const special = specialFor(cluster);
        if (special) value += special === 'prism' ? 12 : 6;
        for (const i of cluster.cells) {
          if (wanted.has(state.cells[i].colour)) value += 2;
          if (state.frost[i] > 0) value += 3;
          if (state.cells[i].special) value += 5;
        }
      }
      swapCells(state, move.a, move.b);
    }
    // Lower rows cascade more.
    value += move.b / state.cells.length;
    if (value > bestValue) {
      best = move;
      bestValue = value;
    }
  }
  return best;
}

// ---------------------------------------------------------------- clearing

function cellsWhere(state, test) {
  const found = [];
  for (let i = 0; i < state.cells.length; i++) {
    if (state.cells[i] && test(i % state.cols, Math.floor(i / state.cols), state.cells[i])) found.push(i);
  }
  return found;
}

const rowTargets = (state, row) => cellsWhere(state, (x, y) => y === row);
const colTargets = (state, col) => cellsWhere(state, (x) => x === col);

function areaTargets(state, centre, radius) {
  const cx = centre % state.cols;
  const cy = Math.floor(centre / state.cols);
  return cellsWhere(state, (x, y) => Math.abs(x - cx) <= radius && Math.abs(y - cy) <= radius);
}

function activation(state, i, cleared) {
  const piece = state.cells[i];
  const effect = { origin: i, colour: piece.colour };
  if (piece.special === 'lineH') {
    return { ...effect, kind: 'row', targets: rowTargets(state, Math.floor(i / state.cols)) };
  }
  if (piece.special === 'lineV') return { ...effect, kind: 'col', targets: colTargets(state, i % state.cols) };
  if (piece.special === 'burst') return { ...effect, kind: 'burst', radius: 1, targets: areaTargets(state, i, 1) };
  // A prism caught in a blast picks one colour that is still standing.
  const present = [...new Set(state.cells.filter((p, j) => p && p.colour !== PRISM && !cleared.has(j)).map((p) => p.colour))];
  const colour = present.length ? present[randInt(state, present.length)] : PRISM;
  const targets = colour === PRISM ? [] : cellsWhere(state, (x, y, p) => p.colour === colour);
  return { ...effect, kind: 'prism', colour, targets };
}

// Removes `matched` plus everything set off by specials, and returns the animation step.
function clearStep(state, { matched = [], creations = [], effects = [], spent = [], cascade }) {
  const toClear = new Set(matched);
  for (const effect of effects) effect.targets.forEach((i) => toClear.add(i));
  const activated = new Set(spent);
  const queue = [...toClear];
  const allEffects = [...effects];
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    if (activated.has(i) || !state.cells[i]?.special) continue;
    activated.add(i);
    const effect = activation(state, i, toClear);
    allEffects.push(effect);
    for (const target of effect.targets) {
      if (!toClear.has(target)) {
        toClear.add(target);
        queue.push(target);
      }
    }
  }

  const frostHits = [];
  let points = 0;
  for (const i of toClear) {
    const { colour } = state.cells[i];
    points += 10;
    if (colour !== PRISM) state.collected[colour]++;
    if (state.frost[i] > 0) {
      state.frost[i]--;
      frostHits.push({ cell: i, layers: state.frost[i] });
    }
  }

  const specialsCreated = creations.map(({ cell, special, merged }) => {
    const piece = state.cells[cell];
    const mergedIds = merged.filter((i) => i !== cell).map((i) => state.cells[i].id);
    piece.special = special;
    if (special === 'prism') piece.colour = PRISM;
    points += SPECIAL_POINTS[special];
    return { cell, id: piece.id, colour: piece.colour, special, merged: mergedIds };
  });

  const created = new Set(creations.map((c) => c.cell));
  const cells = [];
  for (const i of toClear) {
    if (created.has(i)) continue;
    const piece = state.cells[i];
    cells.push({ cell: i, id: piece.id, colour: piece.colour, special: piece.special });
    state.cells[i] = null;
  }

  const scoreGained = points * cascade;
  state.score += scoreGained;
  return {
    type: 'clear',
    cascade,
    cells,
    specialsCreated,
    effects: allEffects,
    frostHits,
    scoreGained,
    score: state.score,
    collected: state.collected.slice(),
    frostLeft: frostLeft(state),
  };
}

function matchStep(state, clusters, preferred, cascade) {
  const matched = [];
  const creations = [];
  for (const cluster of clusters) {
    matched.push(...cluster.cells);
    const special = specialFor(cluster);
    if (!special) continue;
    const cell = creationCell(state, cluster, preferred);
    if (cell !== undefined) creations.push({ cell, special, merged: [...cluster.cells] });
  }
  return clearStep(state, { matched, creations, cascade });
}

// The swapped pieces now sit at `b` (the one the player moved) and `a`.
function comboSteps(state, a, b) {
  const p = state.cells[b];
  const q = state.cells[a];
  const x = b % state.cols;
  const y = Math.floor(b / state.cols);
  const spent = [a, b];
  const run = (effects, extra = {}) => [clearStep(state, { matched: [a, b], effects, spent, cascade: 1, ...extra })];

  if (p.special === 'prism' || q.special === 'prism') {
    const prismCell = p.special === 'prism' ? b : a;
    const other = p.special === 'prism' ? q : p;
    if (other.special === 'prism') {
      const all = cellsWhere(state, () => true);
      return run([{ kind: 'all', origin: b, colour: PRISM, targets: all }], { spent: all });
    }
    const targets = cellsWhere(state, (cx, cy, piece) => piece.colour === other.colour);
    const effect = { kind: 'prism', origin: prismCell, colour: other.colour, targets };
    if (!other.special) return run([effect]);

    const converted = targets.map((cell) => {
      const piece = state.cells[cell];
      piece.special = other.special === 'burst' ? 'burst' : random(state) < 0.5 ? 'lineH' : 'lineV';
      return { cell, id: piece.id, colour: piece.colour, special: piece.special };
    });
    return [
      { type: 'convert', origin: prismCell, pieces: converted },
      ...run([effect], { spent: [prismCell] }),
    ];
  }

  const bursts = [p, q].filter((piece) => piece.special === 'burst').length;
  const row = (r) => ({ kind: 'row', origin: r * state.cols + x, colour: p.colour, targets: rowTargets(state, r) });
  const col = (c) => ({ kind: 'col', origin: y * state.cols + c, colour: p.colour, targets: colTargets(state, c) });
  if (bursts === 2) {
    return run([{ kind: 'burst', origin: b, radius: 2, colour: p.colour, targets: areaTargets(state, b, 2) }]);
  }
  if (bursts === 0) return run([row(y), col(x)]);
  const effects = [];
  for (const d of [-1, 0, 1]) {
    if (y + d >= 0 && y + d < state.rows) effects.push(row(y + d));
    if (x + d >= 0 && x + d < state.cols) effects.push(col(x + d));
  }
  return run(effects);
}

// ---------------------------------------------------------------- gravity

// Each column is a list of playable cells; pieces compact downward through it, skipping holes.
function fallStep(state) {
  const moves = [];
  const spawns = [];
  for (let col = 0; col < state.cols; col++) {
    const slots = [];
    for (let row = 0; row < state.rows; row++) {
      const i = row * state.cols + col;
      if (state.playable[i]) slots.push(i);
    }
    let write = slots.length - 1;
    for (let read = slots.length - 1; read >= 0; read--) {
      const piece = state.cells[slots[read]];
      if (!piece) continue;
      if (read !== write) {
        state.cells[slots[write]] = piece;
        state.cells[slots[read]] = null;
        moves.push({ id: piece.id, from: slots[read], to: slots[write] });
      }
      write--;
    }
    for (; write >= 0; write--) {
      const piece = newPiece(state, randInt(state, state.colours));
      const cell = slots[write];
      state.cells[cell] = piece;
      spawns.push({ id: piece.id, col, toRow: Math.floor(cell / state.cols), cell, colour: piece.colour, special: null });
    }
  }
  return { type: 'fall', moves, spawns };
}

// Gravity and cascades until the board is stable.
function settle(state, steps, cascade) {
  for (;;) {
    steps.push(fallStep(state));
    const clusters = findClusters(state);
    if (!clusters.length) return cascade;
    steps.push(matchStep(state, clusters, [], ++cascade));
  }
}

// Rearranges the pieces until there is no match and at least one legal move.
function reshuffle(state) {
  const slots = cellsWhere(state, () => true);
  const pieces = slots.map((i) => state.cells[i]);
  const good = () => findRuns(state).length === 0 && hasLegalMove(state);
  const done = () => ({
    type: 'shuffle',
    pieces: slots.map((cell) => ({ ...state.cells[cell], cell })),
  });
  for (let attempt = 0; attempt < 200; attempt++) {
    for (let i = pieces.length - 1; i > 0; i--) {
      const j = randInt(state, i + 1);
      [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    }
    slots.forEach((cell, k) => { state.cells[cell] = pieces[k]; });
    if (good()) return done();
  }
  // The colour mix itself is hopeless: repaint the ordinary pieces.
  for (let attempt = 0; attempt < 200; attempt++) {
    for (const i of slots) {
      if (!state.cells[i].special) state.cells[i].colour = PRISM;
    }
    for (const i of slots) {
      if (!state.cells[i].special) state.cells[i].colour = safeColour(state, i);
    }
    if (good()) return done();
  }
  // A prism can always be swapped, so this guarantees a move.
  const plain = slots.filter((i) => !state.cells[i].special);
  Object.assign(state.cells[plain[randInt(state, plain.length)]], { colour: PRISM, special: 'prism' });
  return done();
}

// ---------------------------------------------------------------- moves and goals

/** Play a swap of cells `a` -> `b`. Mutates `state`; returns {ok, steps} for the UI to replay. */
export function applyMove(state, a, b) {
  const p = state.cells[a];
  const q = state.cells[b];
  if (state.movesLeft <= 0 || !p || !q || !areAdjacent(state, a, b)) return { ok: false, steps: [] };
  const legal = isLegalMove(state, a, b);
  const swap = { type: 'swap', a, b, aId: p.id, bId: q.id, legal };
  if (!legal) return { ok: false, steps: [swap] };

  const combo = isCombo(p, q);
  swapCells(state, a, b);
  state.movesLeft--;
  const steps = [swap];
  if (combo) steps.push(...comboSteps(state, a, b));
  else steps.push(matchStep(state, findClusters(state), [b, a], 1));
  settle(state, steps, 1);
  if (!hasLegalMove(state)) steps.push(reshuffle(state));
  return { ok: true, steps };
}

/**
 * Celebration after a win: leftover moves become bonus points and specials,
 * and every special on the board goes off.
 */
export function finishBonus(state) {
  const steps = [];
  const spare = state.movesLeft;
  if (spare > 0) {
    state.movesLeft = 0;
    const plain = cellsWhere(state, (x, y, p) => !p.special);
    const converted = [];
    for (let k = 0; k < Math.min(spare, BONUS_PIECES) && plain.length; k++) {
      const cell = plain.splice(randInt(state, plain.length), 1)[0];
      const piece = state.cells[cell];
      piece.special = ['lineH', 'lineV', 'burst'][randInt(state, 3)];
      converted.push({ cell, id: piece.id, colour: piece.colour, special: piece.special });
    }
    state.score += spare * BONUS_PER_MOVE;
    steps.push({ type: 'bonus', moves: spare, points: spare * BONUS_PER_MOVE, score: state.score });
    steps.push({ type: 'convert', origin: null, pieces: converted });
  }
  let cascade = 1;
  for (let round = 0; round < 3; round++) {
    const specials = cellsWhere(state, (x, y, p) => Boolean(p.special));
    if (!specials.length) break;
    steps.push(clearStep(state, { matched: specials, cascade }));
    cascade = settle(state, steps, cascade);
  }
  if (!hasLegalMove(state)) steps.push(reshuffle(state));
  return steps;
}

export function frostLeft(state) {
  return state.frost.reduce((sum, layers) => sum + (layers > 0 ? 1 : 0), 0);
}

function goalMet(state) {
  const { goal } = state;
  if (goal.type === 'collect') return goal.items.every((it) => state.collected[it.colour] >= it.count);
  if (goal.type === 'frost') return frostLeft(state) === 0;
  return state.score >= goal.target;
}

/** 'playing' | 'won' | 'lost'. Score-attack levels (noFail) end only when moves run out. */
export function status(state) {
  if (state.noFail) return state.movesLeft > 0 ? 'playing' : 'won';
  if (goalMet(state)) return 'won';
  return state.movesLeft > 0 ? 'playing' : 'lost';
}

export function starCount(state) {
  const reached = state.stars.filter((threshold) => state.score >= threshold).length;
  return state.noFail ? reached : Math.max(1, reached);
}
