// A simple player: it plays behind the title screen, and the tests use it to judge the balance.
import { WIDTH, RAIL, SQUAD_Y } from './engine.js';

const ORDER = ['keen', 'swift', 'sidearm', 'recruits', 'pierce', 'crit', 'bounty', 'guard', 'blast', 'sapper', 'reap', 'chill', 'magnet', 'fleet', 'plunder'];

/** Where the Watch should head this tick. */
export function aim(game) {
  const rail = (side) => (side < 0 ? RAIL / 2 : WIDTH - RAIL / 2);
  let lowest = null;
  for (const foe of game.foes) if (!foe.faded && (!lowest || foe.y > lowest.y)) lowest = foe;
  if (lowest && lowest.y > 78) return lowest.x;
  if (game.tiles.some((tile) => tile.vault && tile.y > SQUAD_Y - 60)) return rail(game.vaultSide);
  if (game.vault && (!lowest || lowest.y < 55)) return rail(game.vault.side);
  return rail(-game.vaultSide);
}

/** Which of the cards on offer to take. */
export function pick(game) {
  let best = 0;
  game.cards.forEach((card, i) => {
    if (ORDER.indexOf(card.id) < ORDER.indexOf(game.cards[best].id)) best = i;
  });
  return best;
}
