// Tumble: level generation. Pure and deterministic: a seed always yields the same level.
import { makeRng } from './engine.js';

const FULL = Array(8).fill('########');

export const MASKS = [
  FULL,
  // rounded
  ['.######.', '########', '########', '########', '########', '########', '########', '.######.'],
  // diamond
  ['...##...', '..####..', '.######.', '########', '########', '.######.', '..####..', '...##...'],
  // cross
  ['..####..', '..####..', '########', '########', '########', '########', '..####..', '..####..'],
  // hourglass
  ['########', '########', '.######.', '..####..', '..####..', '.######.', '########', '########'],
  // window
  ['########', '########', '########', '###..###', '###..###', '########', '########', '########'],
  // portholes
  ['########', '########', '##.##.##', '########', '########', '##.##.##', '########', '########'],
  // butterfly
  ['##....##', '###..###', '########', '.######.', '.######.', '########', '###..###', '##....##'],
  // notches
  ['###..###', '########', '########', '.######.', '.######.', '########', '########', '###..###'],
  // shield
  ['########', '########', '########', '########', '########', '.######.', '..####..', '...##...'],
];

// How readily each mask (same order) produces matches, relative to the full board.
const EASE = [1.08, 1, 0.83, 0.86, 0.9, 0.8, 0.75, 0.68, 0.8, 0.95];

const [, ROUNDED, DIAMOND, CROSS, HOURGLASS, WINDOW, , , NOTCHES, SHIELD] = MASKS;

const FROST_PATTERNS = {
  centre: (x, y) => x >= 2 && x <= 5 && y >= 2 && y <= 5,
  floor: (x, y) => y >= 5,
  sides: (x, y) => (x <= 1 || x >= 6) && y >= 1 && y <= 6,
  checker: (x, y) => x >= 1 && x <= 6 && y >= 1 && y <= 6 && (x + y) % 2 === 0,
  cross: (x, y) => x === 3 || x === 4 || y === 3 || y === 4,
  ring: (x, y) => Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5)) === 2.5,
  saltire: (x, y) => (x === y || x + y === 7) && x >= 1 && x <= 6,
  bands: (x, y) => y === 2 || y === 5,
};

function frostGrid(mask, pattern, layers = 1) {
  return mask.map((row, y) =>
    [...row].map((cell, x) => (cell === '#' && FROST_PATTERNS[pattern](x, y) ? String(layers) : '0')).join(''),
  );
}

const round = (value, step) => Math.round(value / step) * step;

function buildLevel({ seed, mask = FULL, colours = 5, moves, goal, frost = null, stars, tip, noFail }) {
  const level = { seed, cols: mask[0].length, rows: mask.length, mask, colours, moves, goal, frost, stars };
  if (tip) level.tip = tip;
  if (noFail) level.noFail = true;
  return level;
}

const scoreGoal = (target) => ({ type: 'score', target });
const collectGoal = (...pairs) => ({ type: 'collect', items: pairs.map(([colour, count]) => ({ colour, count })) });
const frostGoal = () => ({ type: 'frost' });

// Star thresholds for goals that are not about score: winning early leaves bonus points.
const movesStars = (moves, perMove) => [0.5, 1, 1.4].map((k) => round(moves * perMove * k, 100));
const targetStars = (target) => [target, round(target * 1.3, 100), round(target * 1.65, 100)];

const SMALL = Array(7).fill('#######');

const HAND_MADE = [
  { mask: SMALL, moves: 20, goal: scoreGoal(1200), tip: 'Swipe a shape to swap it. Line up 3 or more!' },
  { mask: SMALL, moves: 20, goal: scoreGoal(2500), tip: 'Match 4 in a row to make a Line piece that clears a whole row or column.' },
  { moves: 22, goal: collectGoal([0, 20], [1, 20]), tip: 'Collect the shapes shown up top. An L or T match makes a Burst.' },
  { moves: 24, goal: collectGoal([2, 20], [3, 20], [4, 20]), tip: 'Match 5 in a row for a Prism, then swap it with any shape.' },
  { mask: ROUNDED, moves: 24, goal: collectGoal([4, 30], [0, 30]), tip: 'Swap two special pieces together for a huge blast.' },
  { moves: 25, goal: frostGoal(), frost: ['centre', 1], tip: 'Make matches on top of frost to crack it.' },
  { moves: 24, goal: frostGoal(), frost: ['floor', 1] },
  { moves: 26, goal: frostGoal(), frost: ['cross', 1] },
  { mask: WINDOW, moves: 24, goal: collectGoal([1, 32], [2, 32]), tip: 'Shapes tumble straight past gaps in the board.' },
  { mask: CROSS, moves: 26, goal: frostGoal(), frost: ['centre', 1] },
  { mask: DIAMOND, moves: 22, goal: scoreGoal(4000), tip: 'Chain reactions multiply your score.' },
  { mask: NOTCHES, moves: 28, goal: frostGoal(), frost: ['centre', 2], tip: 'Thick frost needs two matches.' },
];

// Base move budget per frost pattern; edges and corners are the hard places to reach.
const PROCEDURAL_FROST = { centre: 31, floor: 35, sides: 36, checker: 33, cross: 32, ring: 34, saltire: 34, bands: 32 };

// `difficulty` runs 0..1 and is capped, so late levels stay winnable.
function generate(seed, difficulty, type, rng, colours = 6) {
  const mask = rng.pick(MASKS);
  const ease = EASE[MASKS.indexOf(mask)];
  if (type === 'score') {
    const moves = 24 - Math.round(2 * difficulty);
    const perMove = (colours === 5 ? 190 : 105) * ease * (1 + 0.25 * difficulty);
    const target = round(moves * perMove, 100);
    return buildLevel({ seed, mask, colours, moves, goal: scoreGoal(target), stars: targetStars(target) });
  }
  if (type === 'collect') {
    const moves = 26 - Math.round(2 * difficulty);
    const wanted = rng.next() < 0.5 ? 2 : 3;
    const palette = Array.from({ length: colours }, (_, i) => i);
    const picks = Array.from({ length: wanted }, () => palette.splice(rng.int(palette.length), 1)[0]);
    const perColour = (colours === 5 ? 1.7 : 0.92) * ease * (1 + 0.2 * difficulty) * (wanted === 2 ? 1.1 : 1);
    const count = Math.round(moves * perColour);
    const goal = collectGoal(...picks.sort().map((c) => [c, count]));
    return buildLevel({ seed, mask, colours, moves, goal, stars: movesStars(moves, 180) });
  }
  const pattern = rng.pick(Object.keys(PROCEDURAL_FROST));
  // Two layers only in the middle, and only once the player has some practice.
  const thick = difficulty > 0.3 && pattern === 'centre' && rng.next() < 0.5;
  const moves = Math.round(PROCEDURAL_FROST[pattern] / ease - 3 * difficulty) + (thick ? 4 : 0);
  const frost = frostGrid(mask, pattern, thick ? 2 : 1);
  return buildLevel({ seed, mask, colours, moves, goal: frostGoal(), frost, stars: movesStars(moves, 180) });
}

export function journeyLevel(n) {
  const seed = `journey-${n}`;
  const hand = HAND_MADE[n - 1];
  if (hand) {
    const frost = hand.frost ? frostGrid(hand.mask ?? FULL, ...hand.frost) : null;
    const stars = hand.goal.type === 'score' ? targetStars(hand.goal.target) : movesStars(hand.moves, 280);
    return buildLevel({ ...hand, seed, frost, stars });
  }
  const step = n - HAND_MADE.length - 1;
  const type = ['collect', 'frost', 'score'][step % 3];
  return generate(seed, Math.min(1, step / 60), type, makeRng(`${seed}/shape`));
}

export function dailyLevel(date) {
  const seed = `daily-${date}`;
  const rng = makeRng(`${seed}/shape`);
  const mask = rng.pick([FULL, ROUNDED, WINDOW, CROSS, HOURGLASS, NOTCHES, SHIELD, DIAMOND]);
  const stars = [3000, 6000, 10000];
  return buildLevel({ seed, mask, moves: 25, goal: scoreGoal(stars[0]), stars, noFail: true });
}

export function randomLevel(seed) {
  const rng = makeRng(`random-${seed}`);
  const type = rng.pick(['score', 'collect', 'frost']);
  const colours = rng.next() < 0.5 ? 5 : 6;
  return generate(seed, 0.4, type, rng, colours);
}
