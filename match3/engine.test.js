import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMove, cloneState, createState, findHint, findRuns, finishBonus, frostLeft,
  isLegalMove, legalMoves, starCount, stateFromGrid, status,
} from './engine.js';
import { dailyLevel, journeyLevel, MASKS, randomLevel } from './levels.js';

const level = (seed, mask = MASKS[0], colours = 5) => ({
  seed, cols: 8, rows: 8, mask, colours, moves: 99, goal: { type: 'score', target: 1e9 }, stars: [1, 2, 3],
});

// ---------------------------------------------------------------- invariants

function assertInvariants(state) {
  const ids = new Set();
  state.cells.forEach((piece, i) => {
    assert.equal(Boolean(piece), state.playable[i], `cell ${i} filled iff playable`);
    if (!piece) return;
    assert.ok(!ids.has(piece.id), 'unique id');
    ids.add(piece.id);
    assert.equal(piece.colour === -1, piece.special === 'prism');
  });
  assert.equal(findRuns(state).length, 0, 'no unresolved matches');
  assert.ok(legalMoves(state).length > 0, 'a legal move exists');
}

// Every id a step refers to must be on the board at that moment.
function assertSteps(before, steps, after) {
  const live = new Set(before.cells.filter(Boolean).map((p) => p.id));
  for (const step of steps) {
    if (step.type === 'clear') {
      for (const item of step.cells) assert.ok(live.delete(item.id), 'cleared piece existed');
      for (const made of step.specialsCreated) {
        assert.ok(live.has(made.id));
        for (const id of made.merged) assert.ok(!live.has(id), 'merged pieces were cleared');
      }
    } else if (step.type === 'fall') {
      for (const move of step.moves) assert.ok(live.has(move.id), 'falling piece existed');
      for (const spawn of step.spawns) {
        assert.ok(!live.has(spawn.id), 'spawn is new');
        live.add(spawn.id);
      }
    } else if (step.type === 'convert' || step.type === 'shuffle') {
      for (const item of step.pieces) assert.ok(live.has(item.id));
    }
  }
  assert.deepEqual([...live].sort(), after.cells.filter(Boolean).map((p) => p.id).sort());
}

function playHints(state, moves) {
  for (let i = 0; i < moves && state.movesLeft > 0; i++) {
    const move = findHint(state);
    assert.ok(move && isLegalMove(state, move.a, move.b));
    const before = cloneState(state);
    const result = applyMove(state, move.a, move.b);
    assert.ok(result.ok);
    assert.ok(state.score >= before.score);
    assert.equal(state.movesLeft, before.movesLeft - 1);
    assertSteps(before, result.steps, state);
    assertInvariants(state);
  }
  return state;
}

// ---------------------------------------------------------------- determinism and soak

test('same seed and moves give identical state; different seeds differ', () => {
  for (const seed of ['a', 'b', 'journey-20']) {
    const one = playHints(createState(level(seed)), 25);
    const two = playHints(createState(level(seed)), 25);
    assert.deepEqual(one, two);
  }
  const boards = ['a', 'b', 'c'].map((s) => JSON.stringify(createState(level(s)).cells));
  assert.equal(new Set(boards).size, 3);
});

test('findHint does not advance the random generator', () => {
  const state = createState(level('pure'));
  const copy = cloneState(state);
  findHint(state);
  assert.deepEqual(state, copy);
});

test('initial boards have no matches and at least one move', () => {
  for (let i = 0; i < 200; i++) {
    const state = createState(level(`init-${i}`, MASKS[i % MASKS.length], 4 + (i % 3)));
    assertInvariants(state);
  }
});

test('soak: 100 seeds, 40 hinted moves each', () => {
  for (let i = 0; i < 100; i++) {
    playHints(createState(level(`soak-${i}`, MASKS[i % MASKS.length], 4 + (i % 3))), 40);
  }
});

test('illegal and non-adjacent swaps change nothing', () => {
  const state = stateFromGrid(background());
  const copy = cloneState(state);
  const result = applyMove(state, at(0, 0), at(1, 0));
  assert.equal(result.ok, false);
  assert.equal(result.steps[0].legal, false);
  assert.deepEqual(applyMove(state, at(0, 0), at(2, 0)), { ok: false, steps: [] });
  assert.deepEqual(state, copy);
});

test('a board with no moves is reshuffled', () => {
  // Three colours in diagonals have no move at all, apart from the one planted in the corner.
  const grid = Array.from({ length: 6 }, (_, y) => Array.from({ length: 6 }, (_, x) => String((x + y) % 3)).join(' '));
  let shuffled = 0;
  for (let i = 0; i < 40; i++) {
    const state = createState(level(`shuffle-${i}`, MASKS[0], 4));
    for (let m = 0; m < 80; m++) {
      const move = findHint(state);
      const { steps } = applyMove(state, move.a, move.b);
      shuffled += steps.filter((s) => s.type === 'shuffle').length;
      assertInvariants(state);
    }
  }
  assert.equal(legalMoves(stateFromGrid(grid)).length, 0);
  // A tiny board runs out of moves quickly.
  for (let i = 0; i < 100; i++) {
    const state = createState({ seed: `tiny-${i}`, cols: 4, rows: 4, colours: 6, moves: 99 });
    for (let m = 0; m < 20; m++) {
      const move = findHint(state);
      shuffled += applyMove(state, move.a, move.b).steps.filter((s) => s.type === 'shuffle').length;
      assertInvariants(state);
    }
  }
  assert.ok(shuffled > 0, 'the reshuffle path ran');
});

// ---------------------------------------------------------------- specials on hand-made boards

const at = (x, y) => y * 8 + x;

// (x + 2y) % 5 has no runs anywhere. `edits` maps "x,y" to a token.
function background(edits = {}) {
  return Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => edits[`${x},${y}`] ?? String((x + 2 * y) % 5)).join(' '),
  );
}

const cellsWhere = (test) => {
  const list = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (test(x, y)) list.push(at(x, y));
  return list;
};

function move(edits, a, b) {
  const state = stateFromGrid(background(edits));
  assert.equal(findRuns(state).length, 0, 'fixture starts stable');
  const result = applyMove(state, at(...a), at(...b));
  assert.ok(result.ok, 'move is legal');
  const clear = result.steps.find((s) => s.type === 'clear');
  return { state, result, clear, cleared: clear.cells.map((c) => c.cell).sort((p, q) => p - q) };
}

test('match 3 clears exactly three and scores 30', () => {
  // Swapping (2,0) with (2,1) makes 5 5 5 along the top.
  const { clear, cleared } = move({ '0,0': '5', '1,0': '5', '2,1': '5' }, [2, 1], [2, 0]);
  assert.deepEqual(cleared, [at(0, 0), at(1, 0), at(2, 0)]);
  assert.equal(clear.scoreGained, 30);
  assert.equal(clear.specialsCreated.length, 0);
});

test('a row of four makes a column line at the moved cell', () => {
  const { clear, cleared } = move({ '0,0': '5', '1,0': '5', '3,0': '5', '2,1': '5' }, [2, 1], [2, 0]);
  assert.equal(clear.specialsCreated[0].special, 'lineV');
  assert.equal(clear.specialsCreated[0].cell, at(2, 0));
  assert.equal(clear.specialsCreated[0].merged.length, 3);
  assert.deepEqual(cleared, [at(0, 0), at(1, 0), at(3, 0)]);
});

test('a column of four makes a row line', () => {
  const { clear } = move({ '7,0': '5', '7,1': '5', '7,3': '5', '6,2': '5' }, [6, 2], [7, 2]);
  assert.equal(clear.specialsCreated[0].special, 'lineH');
});

test('an L shape makes a burst and five in a row makes a prism', () => {
  const l = move({ '0,0': '5', '1,0': '5', '2,1': '5', '2,2': '5', '3,0': '5' }, [3, 0], [2, 0]);
  assert.equal(l.clear.specialsCreated[0].special, 'burst');
  assert.equal(l.clear.specialsCreated[0].cell, at(2, 0));
  assert.equal(l.cleared.length, 4);
  const five = move({ '0,0': '5', '1,0': '5', '3,0': '5', '4,0': '5', '2,1': '5' }, [2, 1], [2, 0]);
  assert.equal(five.clear.specialsCreated[0].special, 'prism');
  assert.equal(five.state.cells.filter((p) => p.special === 'prism').length, 1);
});

const single = (special) => move({ '0,3': '5', '1,3': `5${special}`, '2,4': '5' }, [2, 4], [2, 3]);
const trio = (x, y) => y === 3 && x <= 2;

test('line pieces clear their whole row or column when matched', () => {
  assert.deepEqual(single('-').cleared, cellsWhere((x, y) => y === 3));
  assert.deepEqual(single('|').cleared, cellsWhere((x, y) => trio(x, y) || x === 1));
});

test('a burst clears 3x3 when matched', () => {
  assert.deepEqual(single('*').cleared, cellsWhere((x, y) => trio(x, y) || (x <= 2 && y >= 2 && y <= 4)));
});

test('specials set each other off', () => {
  const { cleared } = move({ '0,3': '5', '1,3': '5|', '2,4': '5', '1,6': '0-' }, [2, 4], [2, 3]);
  assert.deepEqual(cleared, cellsWhere((x, y) => trio(x, y) || x === 1 || y === 6));
});

const pair = (first, second) => move({ '3,3': first, '4,3': second }, [3, 3], [4, 3]);

test('line + line clears a row and a column', () => {
  assert.deepEqual(pair('5-', '0|').cleared, cellsWhere((x, y) => x === 4 || y === 3));
});

test('line + burst clears three rows and three columns', () => {
  const expected = cellsWhere((x, y) => Math.abs(x - 4) <= 1 || Math.abs(y - 3) <= 1);
  assert.deepEqual(pair('5-', '0*').cleared, expected);
  assert.deepEqual(pair('5*', '0|').cleared, expected);
});

test('burst + burst clears 5x5', () => {
  assert.deepEqual(pair('5*', '0*').cleared, cellsWhere((x, y) => Math.abs(x - 4) <= 2 && Math.abs(y - 3) <= 2));
});

test('prism + piece clears that colour', () => {
  // (4,3) holds colour 0 and moves to (3,3).
  const { cleared, state } = pair('P', '0');
  const zeros = cellsWhere((x, y) => (x === 3 && y === 3) || (x === 4 && y === 3) || ((x + 2 * y) % 5 === 0 && !(y === 3 && (x === 3 || x === 4))));
  assert.deepEqual(cleared, zeros);
  assert.ok(state.collected[0] >= zeros.length - 1);
});

test('prism + prism clears the board', () => {
  assert.deepEqual(pair('P', 'P').cleared, cellsWhere(() => true));
});

for (const [name, token] of [['line', '0-'], ['burst', '0*']]) {
  test(`prism + ${name} converts that colour and detonates it`, () => {
    const { result, cleared } = pair('P', token);
    const convert = result.steps.find((s) => s.type === 'convert');
    // The line or burst moved to (3,3); every other 0 on the background converts too.
    const zeros = cellsWhere((x, y) => (x === 3 && y === 3) || ((x + 2 * y) % 5 === 0 && !(y === 3 && (x === 3 || x === 4))));
    assert.deepEqual(convert.pieces.map((p) => p.cell).sort((a, b) => a - b), zeros);
    const expected = new Set([at(4, 3)]);
    for (const piece of convert.pieces) {
      const x = piece.cell % 8;
      const y = Math.floor(piece.cell / 8);
      const hit = piece.special === 'lineH' ? (_, cy) => cy === y
        : piece.special === 'lineV' ? (cx) => cx === x
        : (cx, cy) => Math.abs(cx - x) <= 1 && Math.abs(cy - y) <= 1;
      assert.equal(piece.special.startsWith('line'), name === 'line');
      cellsWhere(hit).forEach((c) => expected.add(c));
    }
    assert.deepEqual(cleared, [...expected].sort((a, b) => a - b));
  });
}

test('holes are skipped by blasts and gravity', () => {
  const state = stateFromGrid(background({ '3,3': '5-', '4,3': '0|', '6,3': '#', '4,5': '#' }));
  const { steps } = applyMove(state, at(3, 3), at(4, 3));
  const clear = steps.find((s) => s.type === 'clear');
  assert.equal(clear.cells.length, 8 + 8 - 1 - 2);
  assertInvariants(state);
});

// ---------------------------------------------------------------- goals

test('frost loses one layer per clear and winning needs it all gone', () => {
  const frost = Array.from({ length: 8 }, (_, y) => (y === 0 ? '12000000' : '00000000'));
  const state = stateFromGrid(background({ '0,0': '5', '1,0': '5', '2,1': '5' }), { frost, goal: { type: 'frost' }, moves: 5 });
  assert.equal(frostLeft(state), 2);
  const { steps } = applyMove(state, at(2, 1), at(2, 0));
  const clear = steps.find((s) => s.type === 'clear');
  assert.deepEqual(clear.frostHits, [{ cell: at(0, 0), layers: 0 }, { cell: at(1, 0), layers: 1 }]);
  assert.equal(clear.frostLeft, 1);
  state.frost.fill(0);
  assert.equal(status(state), 'won');
});

test('collect goals count cleared pieces, including ones merged into a special', () => {
  const goal = { type: 'collect', items: [{ colour: 5, count: 4 }] };
  const state = stateFromGrid(background({ '0,0': '5', '1,0': '5', '3,0': '5', '2,1': '5' }), { goal, moves: 1 });
  assert.equal(status(state), 'playing');
  applyMove(state, at(2, 1), at(2, 0));
  assert.ok(state.collected[5] >= 4);
  assert.equal(status(state), 'won');
});

test('running out of moves loses, unless the level cannot be failed', () => {
  const lost = stateFromGrid(background(), { moves: 0 });
  assert.equal(status(lost), 'lost');
  const daily = stateFromGrid(background(), { moves: 0, noFail: true, stars: [10, 20, 30] });
  assert.equal(status(daily), 'won');
  assert.equal(starCount(daily), 0);
});

test('the finish bonus turns spare moves into points and detonations', () => {
  const state = createState({ ...level('bonus'), goal: { type: 'score', target: 0 }, moves: 12 });
  const before = cloneState(state);
  const steps = finishBonus(state);
  assert.equal(state.movesLeft, 0);
  assert.equal(steps[0].points, 1200);
  assert.equal(steps[1].pieces.length, 8);
  assert.ok(state.score > 1200);
  assertSteps(before, steps, state);
  assertInvariants(state);
});

// ---------------------------------------------------------------- level generation

function assertValidLevel(lv) {
  const playable = (x, y) => lv.mask[y]?.[x] === '#';
  assert.equal(lv.mask.length, lv.rows);
  assert.ok(lv.mask.every((row) => row.length === lv.cols));
  assert.ok(lv.cols <= 8 && lv.rows <= 8);
  assert.ok(lv.mask.join('').split('#').length - 1 >= 30, 'at least 30 cells');
  for (let y = 0; y < lv.rows; y++) {
    for (let x = 0; x < lv.cols; x++) {
      if (!playable(x, y)) continue;
      // Every cell can take part in some line of three.
      const through = (dx, dy) => {
        let n = 1;
        for (const s of [1, -1]) for (let k = 1; playable(x + dx * k * s, y + dy * k * s); k++) n++;
        return n;
      };
      assert.ok(through(1, 0) >= 3 || through(0, 1) >= 3, `${lv.seed} cell ${x},${y}`);
    }
  }
  assert.ok(lv.colours >= 4 && lv.colours <= 6);
  assert.ok(lv.moves >= 15 && lv.moves <= 60);
  assert.ok(lv.stars[0] < lv.stars[1] && lv.stars[1] < lv.stars[2]);
  if (lv.goal.type === 'collect') {
    assert.ok(lv.goal.items.length >= 1 && lv.goal.items.length <= 3);
    assert.equal(new Set(lv.goal.items.map((i) => i.colour)).size, lv.goal.items.length);
    for (const item of lv.goal.items) assert.ok(item.colour < lv.colours && item.count > 0 && item.count <= lv.moves * 4);
  } else if (lv.goal.type === 'frost') {
    let frosted = 0;
    lv.frost.forEach((row, y) => [...row].forEach((c, x) => {
      assert.ok('012'.includes(c));
      if (c !== '0') {
        assert.ok(playable(x, y), 'frost only on playable cells');
        frosted++;
      }
    }));
    assert.ok(frosted > 0);
  } else {
    assert.equal(lv.goal.type, 'score');
    assert.ok(lv.goal.target > 0 && lv.goal.target <= lv.moves * 250);
  }
}

test('journey 1-300, random and daily levels are valid and stable', () => {
  for (let n = 1; n <= 300; n++) {
    assertValidLevel(journeyLevel(n));
    assert.deepEqual(journeyLevel(n), journeyLevel(n));
  }
  for (let i = 0; i < 200; i++) assertValidLevel(randomLevel(`r${i}`));
  for (let d = 1; d <= 28; d++) {
    const daily = dailyLevel(`2027-02-${String(d).padStart(2, '0')}`);
    assertValidLevel(daily);
    assert.equal(daily.moves, 25);
    assert.ok(daily.noFail);
  }
  assert.notDeepEqual(createState(dailyLevel('2027-01-01')).cells, createState(dailyLevel('2027-01-02')).cells);
});

// ---------------------------------------------------------------- beatability

// Picks the move with the best immediate result. It replaces the generator so it cannot see future refills.
function greedy(state) {
  let best = null;
  let bestValue = -Infinity;
  const frost = (s) => s.frost.reduce((a, b) => a + b, 0);
  for (const candidate of legalMoves(state)) {
    const trial = cloneState(state);
    trial.rng = 12345;
    applyMove(trial, candidate.a, candidate.b);
    let value = trial.score - state.score + 80 * (frost(state) - frost(trial));
    if (state.goal.type === 'collect') {
      for (const { colour, count } of state.goal.items) {
        value += 40 * (Math.min(count, trial.collected[colour]) - Math.min(count, state.collected[colour]));
      }
    }
    if (value > bestValue) {
      best = candidate;
      bestValue = value;
    }
  }
  return best;
}

function winRate(n, attempts) {
  const lv = journeyLevel(n);
  let wins = 0;
  for (let i = 0; i < attempts; i++) {
    const state = createState({ ...lv, seed: `${lv.seed}#${i}` });
    while (status(state) === 'playing') {
      const m = greedy(state);
      applyMove(state, m.a, m.b);
    }
    if (status(state) === 'won') wins++;
  }
  return wins / attempts;
}

test('a greedy bot can beat the journey', () => {
  const average = (levels) => levels.reduce((sum, n) => sum + winRate(n, 20), 0) / levels.length;
  for (let n = 1; n <= 5; n++) assert.ok(winRate(n, 20) >= 0.9, `level ${n}`);
  for (let n = 6; n <= 12; n++) assert.ok(winRate(n, 20) >= 0.6, `level ${n}`);
  const later = Array.from({ length: 30 }, (_, i) => 13 + i * 7);
  const rate = average(later);
  assert.ok(rate >= 0.5 && rate <= 0.9, `later levels average ${rate}`);
});
