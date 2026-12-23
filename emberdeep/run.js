// Emberdeep: a whole descent. Floors, the stops between them, and the score.
//
// A run is a state from engine.js with `state.run`:
//   { seed, hero, tier, pool, keepsake, depth, gems (all ever earned), kills, turns, tally, route: [gate] }
//   (gems, kills, turns and tally count the floors already left)
// play(state, action) is the only way forward. It returns {state, events}; the state may be a new object.
// On a floor it takes every action act() takes. Once `status` is 'floorDone', and at a stop, it also takes:
//   {type:'descend'}   go on: to the stop the exit promised, or from the stop to the next floor
//   {type:'take', i}   at a stop: option i of state.stop.options
// A stop is `status` 'stop' with state.stop = {gate, many, options: [{kind, id?, cost?: {gems?, hp?, maxHp?}, gain?, done, closed?}]}
//   kind: boon item heal heart wick skill temper gems chest.  many: more than one may be taken.
//   A chest hides {loot} until it is opened. Extra events: buy {kind,id}, bite {}.
import { BOONS, HEROES, ITEMS, KEEPSAKES, SKILLS } from './content.js';
import { act, carryOf, createState, dice, gainBoon, legalActions, makeRng, newHero, rollBoons } from './engine.js';
import { digFloor, FLOORS } from './gen.js';

const PRICE = { 1: 10, 2: 14, 3: 20 };
const DEARER = 0.12;
const MAX_SKILLS = 3;
const ALL_BOONS = Object.keys(BOONS);

function floorState(run, carry, elite) {
  const extra = carry.boons.includes('greedy') ? 2 : 0;
  const state = createState(digFloor({ seed: run.seed, depth: run.depth, tier: run.tier, pool: run.pool, elite, extra }), carry);
  state.run = run;
  return state;
}

/** A fresh run. `pool`: the boons that may turn up (all of them if left out). */
export function startRun({ seed, hero = 'keeper', tier = 0, pool = ALL_BOONS, keepsake = 'none' }) {
  const carry = newHero(hero);
  const extra = KEEPSAKES[keepsake];
  if (tier >= 5) carry.maxHp = carry.hp = Math.max(2, carry.maxHp - 1);
  carry.gems += extra.gems ?? 0;
  for (const [item, n] of Object.entries(extra.inv ?? {})) carry.inv[item] += n;
  if (extra.maxEmber) carry.ember = carry.maxEmber += extra.maxEmber;
  const run = { seed, hero, tier, pool, keepsake, depth: 1, gems: 0, kills: 0, turns: 0, tally: {}, route: [] };
  if (hero === 'hollow') {
    const gift = { hero: carry, pool, rng: makeRng(`${seed}:gift`).int(2 ** 32) };
    for (const id of [...rollBoons(gift, { rare: true, count: 1 }), ...rollBoons(gift, { cursed: true, count: 1 })]) gainBoon(gift, id);
  }
  const state = floorState(run, carry, false);
  if (extra.charm) state.reward = 'rare';
  return state;
}

function mergeTally(a, b) {
  const sum = { ...a };
  for (const [key, n] of Object.entries(b)) {
    sum[key] = ['purse', 'bestCombo', 'bestTurn'].includes(key) ? Math.max(sum[key] ?? 0, n) : (sum[key] ?? 0) + n;
  }
  return sum;
}

/** Everything counted so far, this floor included. */
export function totals(state) {
  const { run } = state;
  if (state.stop) return { gems: run.gems, kills: run.kills, turns: run.turns, tally: run.tally };
  return {
    gems: run.gems + state.earned, kills: run.kills + state.kills, turns: run.turns + state.turns, tally: mergeTally(run.tally, state.tally),
  };
}

export const floorsCleared = (state) => state.run.depth - (['floorDone', 'stop', 'won'].includes(state.status) ? 0 : 1);

/** Score of the run so far, or the final score once it is over. */
export function runScore(state) {
  const { gems, kills, turns, tally } = totals(state);
  const won = state.status === 'won' ? 500 + Math.max(0, 500 - turns) : 0;
  const base = floorsCleared(state) * 100 + kills * 5 + gems * 5 + (tally.bestCombo ?? 0) * 20 + won;
  return Math.round(base * (1 + 0.2 * state.run.tier));
}

/** Gems put by for the Shelf when a run ends. */
export const bankOf = (state) => Math.floor(totals(state).gems / 4) + floorsCleared(state) * 3 + (state.status === 'won' ? 25 : 0);

// ---------------------------------------------------------------- stops

function openStop(state, gate) {
  const { hero, run } = state;
  state.rng = makeRng(`${run.seed}:${run.depth}:${gate}`).int(2 ** 32);
  const { pick, shuffle } = dice(state);
  const lean = run.tier >= 3;
  // The deeper the market, the dearer: purses fatten on the way down.
  const price = (n) => Math.max(1, Math.round(n * (1 + DEARER * (run.depth - 1)) * (lean ? 1.5 : 1) * (hero.boons.includes('haggle') ? 2 / 3 : 1)));
  const boon = (id, cost) => ({ kind: 'boon', id, cost });
  let options;
  if (gate === 'market') {
    options = [
      ...rollBoons(state, { count: 3 }).map((id) => boon(id, { gems: price(PRICE[BOONS[id].rarity] ?? 8) })),
      ...shuffle(Object.keys(ITEMS)).slice(0, 2).map((id) => ({ kind: 'item', id, cost: { gems: price(ITEMS[id].price) } })),
      { kind: 'heal', gain: 2, cost: { gems: price(7) } },
    ];
  } else if (gate === 'hearth') {
    options = [{ kind: 'heal', gain: lean ? 3 : 4 }, { kind: 'heart', gain: 1 }, { kind: 'wick', gain: 1 }];
  } else if (gate === 'forge') {
    const fresh = Object.keys(SKILLS).filter((id) => !hero.skills.some((k) => k.id === id));
    options = [
      ...(hero.skills.length < MAX_SKILLS ? shuffle(fresh).slice(0, 2).map((id) => ({ kind: 'skill', id })) : []),
      ...hero.skills.filter((k) => !k.plus).map((k) => ({ kind: 'temper', id: k.id })),
    ];
    if (!options.length) options = [{ kind: 'wick', gain: 1 }];
  } else if (gate === 'altar') {
    options = [
      ...rollBoons(state, { rare: true, count: 2 }).map((id) => boon(id, { maxHp: 1 })),
      ...rollBoons(state, { cursed: true, count: 1 }).map((id) => ({ ...boon(id), gain: 15 })),
      { kind: 'gems', gain: 12, cost: { hp: 2 } },
    ];
  } else {
    const prize = rollBoons(state, { count: 3 }).find((id) => BOONS[id].rarity > 0) ?? 'crusher';
    const loot = [{ kind: 'gems', gain: 12 }, { kind: 'boon', id: prize }, { kind: 'item', id: pick(Object.keys(ITEMS)) }, { kind: 'bite', gain: 2 }];
    options = shuffle(loot).map((l) => ({ kind: 'chest', loot: l }));
  }
  state.stop = { gate, many: !['hearth', 'forge'].includes(gate), options: options.map((o) => ({ ...o, done: false })) };
  state.status = 'stop';
}

export function canTake(state, i) {
  const option = state.stop?.options[i];
  const { hero } = state;
  if (!option || option.done || option.closed) return false;
  const { gems = 0, hp = 0, maxHp = 0 } = option.cost ?? {};
  if (hero.gems < gems || hero.hp <= hp || (maxHp && hero.maxHp <= maxHp + 1)) return false;
  return option.kind !== 'heal' || (hero.hp < hero.maxHp && !hero.boons.includes('hunger'));
}

function grant(state, { kind, id, gain }, emit) {
  const { hero } = state;
  if (kind === 'boon') gainBoon(state, id, emit);
  else if (kind === 'item') hero.inv[id]++;
  else if (kind === 'heal') hero.hp = Math.min(hero.maxHp, hero.hp + gain);
  else if (kind === 'heart') {
    if (!hero.boons.includes('glass')) hero.maxHp += gain;
    if (!hero.boons.includes('hunger')) hero.hp = Math.min(hero.maxHp, hero.hp + gain);
  } else if (kind === 'wick') hero.ember = hero.maxEmber += gain;
  else if (kind === 'skill') hero.skills.push({ id, plus: false });
  else if (kind === 'temper') hero.skills.find((k) => k.id === id).plus = true;
  else if (kind === 'bite') hero.hp = Math.max(1, hero.hp - gain);
  if (gain && (kind === 'gems' || kind === 'boon')) {
    hero.gems += gain;
    state.run.gems += gain;
  }
}

function take(state, i) {
  const events = [];
  const emit = (type, data) => events.push({ type, phase: 0, ...data });
  if (!canTake(state, i)) return [];
  const { hero, stop } = state;
  const option = stop.options[i];
  const { gems = 0, hp = 0, maxHp = 0 } = option.cost ?? {};
  hero.gems -= gems;
  hero.hp -= hp;
  hero.maxHp -= maxHp;
  hero.hp = Math.min(hero.hp, hero.maxHp);
  option.done = true;
  if (option.kind === 'chest') {
    emit('open', { tile: 'chest' });
    grant(state, option.loot, emit);
    if (option.loot.kind === 'bite') {
      emit('bite', {});
      for (const other of stop.options) if (!other.done) other.closed = true;
    }
  } else {
    emit('buy', { kind: option.kind, id: option.id });
    grant(state, option, emit);
  }
  if (!stop.many) for (const other of stop.options) if (other !== option) other.closed = true;
  return events;
}

function descend(state) {
  const { run } = state;
  if (state.status === 'floorDone') {
    const { gems, kills, turns, tally } = totals(state);
    Object.assign(run, { gems, kills, turns, tally, route: [...run.route, state.exit] });
    if (state.exit !== 'skull') {
      openStop(state, state.exit);
      return state;
    }
  }
  const elite = run.route.at(-1) === 'skull';
  return floorState({ ...run, depth: run.depth + 1 }, carryOf(state), elite);
}

export function runActions(state) {
  if (state.status === 'floorDone') return [{ type: 'descend' }];
  if (state.status !== 'stop') return legalActions(state);
  return [{ type: 'descend' }, ...state.stop.options.flatMap((_, i) => (canTake(state, i) ? [{ type: 'take', i }] : []))];
}

export function play(state, action) {
  if (action.type === 'descend') {
    return ['floorDone', 'stop'].includes(state.status) ? { state: descend(state), events: [] } : { state, events: [] };
  }
  if (action.type === 'take') return { state, events: state.status === 'stop' ? take(state, action.i) : [] };
  return { state, events: act(state, action) };
}

// ---------------------------------------------------------------- logs

const LETTERS = { u: [0, -1], r: [1, 0], d: [0, 1], l: [-1, 0] };
const CODES = { P: 'potion', B: 'bomb', K: 'knife', J: 'blink', F: 'frost' };
const letterOf = (a) => (a.dx === undefined ? '' : Object.keys(LETTERS).find((k) => LETTERS[k][0] === a.dx && LETTERS[k][1] === a.dy));

/** An action as a word without spaces, and back again. A run is its options plus a list of these. */
export function tokenOf(a) {
  switch (a.type) {
    case 'boon': return `+${a.id}`;
    case 'reroll': return '*';
    case 'skip': return '-';
    case 'wait': return '.';
    case 'descend': return '>';
    case 'take': return `$${a.i}`;
    case 'leave': return `^${a.i}`;
    case 'skill': return `${a.slot}${letterOf(a)}`;
    case 'use': return `${Object.keys(CODES).find((k) => CODES[k] === a.item)}${letterOf(a)}`;
    default: return letterOf(a);
  }
}

export function actionOf(token) {
  const dir = (letter) => (LETTERS[letter] ? { dx: LETTERS[letter][0], dy: LETTERS[letter][1] } : {});
  const plain = { '*': 'reroll', '-': 'skip', '.': 'wait', '>': 'descend' }[token];
  if (plain) return { type: plain };
  if (token[0] === '+') return { type: 'boon', id: token.slice(1) };
  if (token[0] === '^') return { type: 'leave', i: Number(token.slice(1)) };
  if (token[0] === '$') return { type: 'take', i: Number(token.slice(1)) };
  if (LETTERS[token]) return { type: 'move', ...dir(token) };
  if (/\d/.test(token[0])) return { type: 'skill', slot: Number(token[0]), ...dir(token[1]) };
  return { type: 'use', item: CODES[token[0]], ...dir(token[1]) };
}

/** Rebuilds a run by playing its log again. Null if the log no longer fits the game, or the run is over. */
export function replay(options, log) {
  try {
    if (!HEROES[options.hero ?? 'keeper']) return null;
    let state = startRun(options);
    for (const token of log ? log.split(' ') : []) {
      if (!runActions(state).some((a) => tokenOf(a) === token)) return null;
      ({ state } = play(state, actionOf(token)));
    }
    return state.status === 'dead' || state.status === 'won' ? null : state;
  } catch {
    return null;
  }
}

export { FLOORS };

/** What a shared seed sets out with: the hero is part of the luck of the draw. */
export const seededRun = (seed) => ({ seed, hero: makeRng(`${seed}:hero`).pick(Object.keys(HEROES)) });
