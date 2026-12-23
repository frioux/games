// Windfall: small readings of the run that every part of the simulation shares.

import { CHARMS, FAMILIES, ISLANDS_PER_SKY } from './content.js';

export const DT = 1 / 60;

export const emit = (s, type, data) => s.events.push({ type, ...data });
export const level = (s, charm) => s.hero.charms[charm] ?? 0;
export const owes = (s, bargain) => s.hero.bargains.includes(bargain);
export const headwind = (s, n) => s.tier >= n;
// How hard an island is, 0 to 14: a keeper sits four above the first island of its sky, and the islands between
// climb evenly up to it.
export const depthAt = (sky, island) => sky * 5 + (island < 2 ? island : 1 + ((island - 1) * 3) / (ISLANDS_PER_SKY - 1));
export const depthOf = (s) => depthAt(s.progress.sky, s.progress.island);

// Creatures get tougher faster the further the run goes, to keep up with a stacked build.
export const toughness = (s) => (1 + depthOf(s) * 0.2 + depthOf(s) ** 2 * 0.14) * (headwind(s, 1) ? 1.25 : 1);
// Charm and Surge damage grows gently with depth, so an early find stays worth having.
export const grown = (s, base) => base * (1 + depthOf(s) * 0.09);

// The families with three different charms in hand.
export function familySets(charms) {
  return Object.keys(FAMILIES).filter((f) => Object.keys(charms).filter((id) => CHARMS[id].family === f).length >= 3);
}
export const hasSet = (s, family) => s.hero.sets.includes(family);
