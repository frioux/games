// A stand-in player, the yardstick for balance. The tests share it; run `node emberdeep/pilot.js [runs]` for a report.
// It looks one whole turn ahead and picks what leaves it best off. The careless one just swings at whatever is nearest.
import { fileURLToPath } from 'node:url';
import { BOONS, FOES, HEROES } from './content.js';
import { foresee, legalActions, makeRng } from './engine.js';
import { bankOf, canTake, FLOORS, play, runScore, startRun, totals } from './run.js';

const LIMIT = 2500; // actions in a run before the pilot is called stuck
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Steps from the hero to every tile, as a grid of numbers.
function walk(s, goal) {
  const dist = new Array(s.w * s.h).fill(99);
  const solid = new Set(s.items.filter((i) => ['chest', 'cursed', 'barrel', 'brazier'].includes(i.kind)).map((i) => i.y * s.w + i.x));
  dist[goal.y * s.w + goal.x] = 0;
  const queue = [goal.y * s.w + goal.x];
  for (const i of queue) {
    for (const d of [1, -1, s.w, -s.w]) {
      const j = i + d;
      if (dist[j] !== 99 || solid.has(j) || !['floor', 'spikes', 'stairs', 'door'].includes(s.tiles[j])) continue;
      dist[j] = dist[i] + 1;
      queue.push(j);
    }
  }
  return dist;
}

// How badly it wants a foe gone. The small fry a ruler sheds must not put it off hitting the ruler.
function menace(m) {
  if (FOES[m.kind].boss) return 16 + m.hp * 14;
  return FOES[m.kind].cost < 1 ? 7 : 16 + m.hp * 7;
}

function worth(before, action) {
  const { state: s, events } = foresee(before, action);
  if (s.status === 'dead') return -1e6;
  if (s.status === 'won') return 1e6;
  const { hero } = s;
  let value = hero.hp * 30 + Math.min(hero.gems, 60) * 1.2 + hero.ember * 4;
  for (const [item, price] of Object.entries({ potion: 28, bomb: 9, knife: 7, blink: 6, frost: 11 })) value += hero.inv[item] * price;
  if (s.status === 'choosing' && before.status === 'play') return value + 400;
  for (const m of s.mobs) value -= m.hidden ? 0 : menace(m) - (m.burn ? 6 : 0) - (m.stun || m.frozen ? 3 : 0);
  // Standing in the way of a blow is only worth it if there is a way out.
  const danger = s.threats.filter((t) => t.damage && !t.wait && t.x === hero.x && t.y === hero.y).reduce((sum, t) => sum + t.damage, 0);
  value -= danger * (hero.hp <= danger ? 14 : 5) + 3 * s.threats.filter((t) => t.wait && t.x === hero.x && t.y === hero.y).length;
  if (s.status === 'floorDone') return value - 60 + (before.cleared ? 1000 : hero.hp <= 1 ? 40 : -200);
  const live = s.mobs.filter((m) => !m.hidden);
  if (live.length) {
    const dist = walk(s, hero);
    const gaps = live.map((m) => Math.min(dist[m.y * s.w + m.x], distance(m, hero) + 6));
    const near = Math.min(...gaps);
    value -= near * 4;
  }
  if (action.type === 'wait') value -= 3;
  if (events.some((e) => e.type === 'clang')) value -= 1;
  return value;
}

const TASTE = { 3: 9, 2: 6, 1: 4, 0: 3 };

export function choosePilot(state, rng) {
  if (state.status === 'floorDone') return { type: 'descend' };
  if (state.status === 'choosing') {
    // Follows a family once begun, otherwise takes what is rarest, with a little whim.
    const held = state.hero.boons.map((id) => BOONS[id].fam);
    const score = (id) => TASTE[BOONS[id].rarity] + 2 * held.filter((f) => f === BOONS[id].fam).length + rng.next() * 4;
    return { type: 'boon', id: state.choices.map((id) => [score(id), id]).sort((a, b) => b[0] - a[0])[0][1] };
  }
  if (state.status === 'stop') {
    const { stop, hero } = state;
    const wants = (o) => {
      if (o.kind === 'heal') return hero.maxHp - hero.hp >= 2 ? 10 : 0;
      if (stop.gate === 'altar') return o.cost?.maxHp && hero.maxHp > 4 ? 5 : 0;
      if (o.kind === 'chest') return hero.hp > 3 ? 1 : 0;
      return { boon: 6, skill: 8, temper: 5, heart: 6, wick: 3, item: 2, gems: 0 }[o.kind];
    };
    const best = stop.options.map((o, i) => [canTake(state, i) ? wants(o) : 0, i]).sort((a, b) => b[0] - a[0])[0];
    return best[0] > 0 ? { type: 'take', i: best[1] } : { type: 'descend' };
  }
  let best = null;
  let top = -Infinity;
  for (const action of legalActions(state)) {
    const value = worth(state, action) + rng.next() * (state.turns > 80 ? 12 : 0.5);
    if (value > top) [best, top] = [action, value];
  }
  return best;
}

// Walks at the nearest foe and hits it, whatever the red tiles say.
export function chooseCareless(state, rng) {
  if (state.cleared && state.status === 'play') return { type: 'leave', i: rng.next() < 0.5 ? 0 : 1 };
  if (state.status !== 'play') return state.status === 'choosing' ? { type: 'boon', id: rng.pick(state.choices) } : { type: 'descend' };
  const foes = state.mobs.filter((m) => !m.hidden && !m.dug);
  const goals = foes.length ? foes : state.exits;
  const dist = goals.map((g) => walk(state, g));
  const moves = legalActions(state).filter((a) => a.type === 'move');
  const ahead = (a) => Math.min(...dist.map((d) => d[(state.hero.y + a.dy) * state.w + state.hero.x + a.dx]));
  if (!moves.length || rng.next() < 0.08) return rng.pick(legalActions(state));
  return moves.sort((a, b) => ahead(a) - ahead(b))[0];
}

// Mostly the pilot, but one turn in three it does not look before it swings.
export const chooseHuman = (state, rng) => (state.status === 'play' && !state.cleared && rng.next() < 1 / 3 ? chooseCareless : choosePilot)(state, rng);

/** Plays a run to its end. Returns {state, won, depth, turns, actions, stuck, log}. */
export function fly(options, choose = choosePilot, watch = () => {}) {
  const rng = makeRng(`pilot:${options.seed}`);
  let state = startRun(options);
  let actions = 0;
  while (!['dead', 'won'].includes(state.status) && actions < LIMIT) {
    const action = choose(state, rng);
    const result = play(state, action);
    watch(state, action, result.events);
    state = result.state;
    actions++;
  }
  return { state, won: state.status === 'won', depth: state.run.depth, turns: totals(state).turns, actions, stuck: actions >= LIMIT };
}

function report(runs) {
  for (const [name, choose] of [['pilot', choosePilot], ['human', chooseHuman], ['careless', chooseCareless]]) {
    for (const hero of name !== 'careless' ? Object.keys(HEROES) : ['keeper']) {
      const died = new Array(FLOORS + 1).fill(0);
      const sum = { wins: 0, turns: 0, gems: 0, score: 0, bank: 0, stuck: 0, env: 0, kills: 0 };
      for (let n = 0; n < runs; n++) {
        const r = fly({ seed: `report${n}`, hero }, choose);
        const t = totals(r.state);
        if (r.won) sum.wins++;
        else died[r.depth]++;
        sum.stuck += r.stuck;
        sum.turns += r.turns;
        sum.gems += t.gems;
        sum.kills += t.kills;
        for (const k of ['crash', 'spikes', 'pit', 'fire', 'blast', 'foe']) sum.env += t.tally[k] ?? 0;
        sum.score += runScore(r.state);
        sum.bank += bankOf(r.state);
      }
      const mean = (v) => Math.round((v / runs) * 10) / 10;
      console.log(name.padEnd(9), hero.padEnd(7), `wins ${sum.wins}/${runs} stuck ${sum.stuck}`, `died on ${died.slice(1).join(' ')}`,
        `turns ${mean(sum.turns)} kills ${mean(sum.kills)} env ${Math.round((100 * sum.env) / Math.max(1, sum.kills))}% gems ${mean(sum.gems)} score ${mean(sum.score)} bank ${mean(sum.bank)}`);
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) report(Number(process.argv[2]) || 40);
