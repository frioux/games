// The Coast: the sea off a rocky shore, where the mould has become a slick you could see from the
// cliffs (see index.js for the format).
import { food, hazard, hunter, placid, timid } from '../kinds.js';

const kinds = {
  coastJelly: food(900, 1700, 'moon jelly', 'moon jellies'),
  coastGull: timid(1100, 1800, 'gull', 'gulls'),
  coastFlamingo: food(1600, 2500, 'pool flamingo', 'pool flamingos'),
  coastSeal: timid(2300, 3500, 'seal', 'seals'),
  coastDinghy: food(3100, 4800, 'rowing boat', 'rowing boats'),
  coastShark: hunter(4200, 6500, 'shark', 'sharks'),
  coastTrawler: food(6000, 9500, 'fishing boat', 'fishing boats'),
  coastLifeboat: hunter(8500, 12500, 'lifeboat', 'lifeboats'),
  coastYacht: food(11000, 17000, 'yacht', 'yachts'),
  coastOrca: hunter(14000, 21000, 'orca', 'orcas'),
  coastWhale: placid(19000, 30000, 'whale', 'whales'),
  coastLighthouse: food(27000, 42000, 'lighthouse', 'lighthouses'),
  coastKraken: hunter(36000, 60000, 'kraken', 'krakens'),
  coastShip: placid(52000, 80000, 'container ship', 'container ships'),
  coastRig: food(75000, 120000, 'oil rig', 'oil rigs'),
  coastIsland: food(240000, 290000, 'island', 'islands'),
  coastMine: hazard(2500, 16000, 'sea mine', 'sea mines'),
};

export default {
  id: 'coast',
  name: 'The Coast',
  kinds,
  levels: [
    {
      id: 'coast-slick',
      name: 'The Yellow Tide',
      brief: 'The harbour has noticed. Spread until you can swallow the island.',
      start: 3500,
      time: 175,
      // Sharks and lifeboats are rare at first: running from them costs more than a small slick has.
      hunters: [0.012, 0.09],
      lean: 4.5,
      roster: [
        'coastJelly', 'coastGull', 'coastFlamingo', 'coastSeal', 'coastDinghy', 'coastShark', 'coastTrawler',
        'coastLifeboat', 'coastYacht', 'coastOrca', 'coastWhale', 'coastLighthouse', 'coastKraken', 'coastShip',
        'coastRig', 'coastIsland', 'coastMine',
      ],
      goal: { type: 'size', r: 20000, gold: 100000, apex: 'coastIsland' },
    },
    {
      id: 'coast-flamingos',
      name: 'Flamingo Fugitives',
      brief: 'A beach shop lost its whole stock to an offshore wind.',
      start: 1900,
      time: 120,
      roster: ['coastJelly', 'coastGull', 'coastFlamingo', 'coastSeal', 'coastDinghy', 'coastShark', 'coastTrawler', 'coastMine'],
      goal: { type: 'collect', kind: 'coastFlamingo', stars: [20, 40, 65] },
    },
    {
      id: 'coast-reserve',
      name: 'Marine Reserve',
      brief: 'Eat the boats. The wildlife has lawyers.',
      start: 3000,
      time: 105,
      hunters: [0.02, 0.09],
      roster: [
        'coastJelly', 'coastGull', 'coastFlamingo', 'coastSeal', 'coastDinghy', 'coastShark', 'coastTrawler',
        'coastLifeboat', 'coastYacht', 'coastLighthouse', 'coastShip', 'coastRig', 'coastIsland',
      ],
      forbidden: ['coastGull', 'coastSeal', 'coastShark'],
      forbiddenText: 'Do not absorb gulls, seals or sharks. Jellies are fair game; nobody likes them.',
      goal: { type: 'size', r: 8000, gold: 30000, top: 240000 },
    },
    {
      id: 'coast-kraken',
      name: 'The Kraken Wakes',
      brief: 'You are in its bath. Grow until it is in yours.',
      start: 16000,
      time: 210,
      lean: 2.5,
      hunters: [0.01, 0.06],
      roster: ['coastSeal', 'coastDinghy', 'coastShark', 'coastTrawler', 'coastLifeboat', 'coastYacht', 'coastOrca', 'coastWhale', 'coastLighthouse', 'coastKraken', 'coastShip', 'coastRig', 'coastMine'],
      boss: { kind: 'coastKraken', r: 50000 },
      spares: 1,
      goal: { type: 'boss', stars: [190, 100, 50] },
    },
  ],
};
