// Emberdeep: what outlives a run. Feats, unlocks, the Shelf and lifetime counts, as pure functions over a plain profile.
//
// Profile: { gems, feats: [id], bought: [id] (boons and keepsakes), won: {hero: highest tier won},
//            life: {tally key: n} (summed over every run), met: [foe], taken: {boon: times} }
import { BOONS, HEROES, KEEPSAKES, TIERS } from './content.js';
import { bankOf, floorsCleared, totals } from './run.js';

const RULERS = ['queen', 'gaoler', 'king', 'moth'];
const HIGHEST = ['purse', 'bestCombo', 'bestTurn'];

// `life`: lifetime counts, this run included. `now`: this run's own. `goal` feats show how far along they are.
export const FEATS = {
  wick: { name: 'Going down', text: 'Reach floor 4.', hero: 'wick', done: ({ depth }) => depth >= 4 },
  ash: { name: 'Firestarter', text: 'Burn 25 foes to death.', hero: 'ash', goal: 25, count: ({ life }) => life.fire },
  magpie: { name: 'Heavy pockets', text: 'Hold 40 gems at once.', hero: 'magpie', goal: 40, count: ({ life }) => life.purse },
  hollow: { name: 'Kingbreaker', text: 'Bring down a ruler of the deep on floor 9.', hero: 'hollow', done: ({ won }) => won },
  pits: { name: 'Mind the gap', text: 'Drop 20 foes down pits.', gems: 15, goal: 20, count: ({ life }) => life.pit },
  crash: { name: 'Interior design', text: 'Break 40 foes against walls and each other.', gems: 15, goal: 40, count: ({ life }) => life.crash },
  foe: { name: 'Crossfire', text: 'Have 15 foes felled by their own side.', gems: 20, goal: 15, count: ({ life }) => life.foe },
  blast: { name: 'Loud and clear', text: 'Blow up 25 foes.', gems: 15, goal: 25, count: ({ life }) => life.blast },
  chain: { name: 'Chain of seven', text: 'Fell 7 foes in one chain.', gems: 20, goal: 7, count: ({ life }) => life.bestCombo },
  turn: { name: 'Three at a stroke', text: 'Fell 3 foes in a single turn.', gems: 20, goal: 3, count: ({ life }) => life.bestTurn },
  clean: { name: 'Untouched', text: 'Clear 3 floors in a run without a scratch.', gems: 25, done: ({ cleared, now }) => cleared >= 3 && !now.hurt },
  rulers: { name: 'All the crowns', text: 'Bring down all four rulers.', gems: 30, goal: 4, count: ({ life }) => RULERS.filter((kind) => life[`foe:${kind}`]).length },
  everyone: { name: 'Everyone gets a turn', text: 'Win with every hero.', gems: 60, goal: 5, count: ({ winners }) => winners },
  tier: { name: 'Further down', text: 'Win on Lean or harder.', gems: 50, done: ({ won, tier }) => won && tier >= 3 },
};

export const newProfile = () => ({ gems: 0, feats: [], bought: [], won: {}, life: {}, met: [], taken: {} });

function addTally(life, tally) {
  const sum = { ...life };
  for (const [key, n] of Object.entries(tally)) sum[key] = HIGHEST.includes(key) ? Math.max(sum[key] ?? 0, n) : (sum[key] ?? 0) + n;
  return sum;
}

/** How far along a feat is, as [count, goal], or null if it is all or nothing. */
export function featProgress(profile, id) {
  const { goal, count } = FEATS[id];
  return goal ? [Math.min(goal, count({ life: profile.life, winners: Object.keys(profile.won).length }) ?? 0), goal] : null;
}

/** Marks the feats a run has just earned, pays for them, and returns their ids. */
export function checkFeats(profile, state) {
  const { run, status } = state;
  const now = totals(state).tally;
  const won = status === 'won';
  const winners = new Set([...Object.keys(profile.won), ...(won ? [run.hero] : [])]).size;
  const facts = { life: addTally(profile.life, now), now, won, winners, tier: run.tier, depth: run.depth, cleared: floorsCleared(state) };
  const fresh = Object.keys(FEATS).filter((id) => {
    const { goal, count, done } = FEATS[id];
    return !profile.feats.includes(id) && (goal ? (count(facts) ?? 0) >= goal : done(facts));
  });
  for (const id of fresh) {
    profile.feats.push(id);
    profile.gems += FEATS[id].gems ?? 0;
  }
  return fresh;
}

/** Closes the books on a finished run. Returns {bank, feats, tier} (tier: one just opened, or null). */
export function endRun(profile, state) {
  const { run } = state;
  const open = tiersOpen(profile);
  const feats = checkFeats(profile, state);
  const bank = bankOf(state);
  profile.gems += bank;
  profile.life = addTally(profile.life, totals(state).tally);
  if (state.status === 'won') profile.won[run.hero] = Math.max(run.tier, profile.won[run.hero] ?? 0);
  return { bank, feats, tier: tiersOpen(profile) > open ? tiersOpen(profile) : null };
}

export const heroOpen = (profile, id) => !HEROES[id].how || profile.feats.includes(id);

/** The hardest tier that may be played: one past the hardest win. */
export const tiersOpen = (profile) => Math.min(TIERS.length - 1, Math.max(-1, ...Object.values(profile.won)) + 1);

/** The boons that may turn up in a Descent. */
export const boonPool = (profile) => Object.keys(BOONS).filter((id) => !BOONS[id].price || profile.bought.includes(id));

export const keepsakeOpen = (profile, id) => !KEEPSAKES[id].price || profile.bought.includes(id);

/** What the Shelf sells, cheapest first. */
export const SHELF = [...Object.entries(KEEPSAKES), ...Object.entries(BOONS)]
  .filter(([, thing]) => thing.price)
  .sort((a, b) => a[1].price - b[1].price)
  .map(([id]) => id);

const priceOf = (id) => (BOONS[id] ?? KEEPSAKES[id]).price;
export const canBuy = (profile, id) => SHELF.includes(id) && !profile.bought.includes(id) && profile.gems >= priceOf(id);

export function buy(profile, id) {
  if (!canBuy(profile, id)) return false;
  profile.gems -= priceOf(id);
  profile.bought.push(id);
  return true;
}

