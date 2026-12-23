// How a world pack describes its kinds of thing. Packs import these rather than the engine, which
// imports the packs.

export const food = (minR, maxR, label, plural) => ({ type: 'food', temper: null, minR, maxR, label, plural });

// speed is flat out, in the creature's own radii per second; stroll is the share of it used when idle.
export const creature = (temper, minR, maxR, speed, stroll, label, plural) =>
  ({ type: 'creature', temper, minR, maxR, speed, stroll, label, plural });

// 3.45 is half the top speed of a player only just big enough to absorb the creature.
export const timid = (minR, maxR, label, plural) => creature('timid', minR, maxR, 3.45, 0.2, label, plural);

// 2.2 is a little over 40% of the top speed of a player only just small enough to be eaten: faster
// than it cruises, so it has to spend some of itself to get away, but not all of itself.
export const hunter = (minR, maxR, label, plural) => creature('hunter', minR, maxR, 2.2, 0.25, label, plural);

// Neither flees nor bites; too big to absorb, it is just in the way.
export const placid = (minR, maxR, label, plural) => creature('placid', minR, maxR, 0.15, 1, label, plural);

// Never moves and is never absorbed: knocking into it costs the player some of itself.
export const hazard = (minR, maxR, label, plural) => ({ type: 'hazard', temper: null, minR, maxR, label, plural });

// The other slime moulds belong to no world. They live by the player's rules (see engine.js), each
// by its own temper.
const rival = (temper, label, plural) => ({ type: 'rival', temper, minR: 0, maxR: Infinity, label, plural });
export const RIVALS = {
  rivalGreedy: rival('greedy', 'greedy ooze', 'greedy oozes'),
  rivalSkittish: rival('skittish', 'skittish ooze', 'skittish oozes'),
  rivalBully: rival('bully', 'bully ooze', 'bully oozes'),
};
