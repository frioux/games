// The Farm: a yard and its fields, and a mould now big enough to worry the livestock.
import { food, hazard, hunter, placid, timid } from '../kinds.js';

const kinds = {
  farmWheat: food(14, 24, 'ear of wheat', 'ears of wheat'),
  farmEgg: food(24, 38, 'egg', 'eggs'),
  farmChick: timid(30, 46, 'chick', 'chicks'),
  farmTurnip: food(40, 80, 'turnip', 'turnips'),
  farmHen: hunter(75, 105, 'hen', 'hens'),
  farmBucket: food(80, 150, 'bucket', 'buckets'),
  farmGoose: hunter(135, 190, 'goose', 'geese'),
  farmPiglet: timid(170, 240, 'piglet', 'piglets'),
  farmCabbage: food(120, 210, 'cabbage', 'cabbages'),
  farmChurn: food(180, 320, 'milk churn', 'milk churns'),
  farmDog: hunter(300, 420, 'sheepdog', 'sheepdogs'),
  farmSheep: timid(400, 560, 'sheep', 'sheep'),
  farmBale: food(340, 650, 'hay bale', 'hay bales'),
  farmScarecrow: food(620, 1000, 'scarecrow', 'scarecrows'),
  farmCow: placid(950, 1450, 'cow', 'cows'),
  farmBull: hunter(1500, 2100, 'bull', 'bulls'),
  farmTractor: hunter(3000, 3900, 'tractor', 'tractors'),
  farmNettles: hazard(60, 180, 'patch of nettles', 'patches of nettles'),
};

const YARD = ['farmWheat', 'farmEgg', 'farmChick', 'farmTurnip', 'farmHen', 'farmBucket', 'farmGoose', 'farmCabbage', 'farmPiglet', 'farmChurn'];
const FIELDS = ['farmDog', 'farmSheep', 'farmBale', 'farmScarecrow', 'farmCow', 'farmBull', 'farmTractor'];

export default {
  id: 'farm',
  name: 'The Farm',
  kinds,
  levels: [
    {
      id: 'farm-yard',
      name: 'Muck and Glory',
      brief: 'Start under the hen house. Finish by swallowing the tractor.',
      start: 60,
      time: 165,
      lean: 3,
      hunters: [0.015, 0.09],
      roster: [...YARD, ...FIELDS, 'farmNettles'],
      goal: { type: 'size', r: 360, gold: 1800, apex: 'farmTractor' },
    },
    {
      id: 'farm-eggs',
      name: 'Breakfast Run',
      brief: 'The hens laid everywhere. Collect before they object.',
      start: 40,
      time: 120,
      roster: ['farmWheat', 'farmEgg', 'farmChick', 'farmTurnip', 'farmHen', 'farmBucket', 'farmGoose', 'farmNettles'],
      goal: { type: 'collect', kind: 'farmEgg', stars: [18, 48, 73] },
    },
    {
      id: 'farm-babies',
      name: 'Not the Babies',
      brief: 'The farmer counts the young ones. Every night. Twice.',
      start: 130,
      time: 105,
      lean: 4,
      hunters: [0.02, 0.08],
      roster: ['farmEgg', 'farmChick', 'farmTurnip', 'farmHen', 'farmBucket', 'farmGoose', 'farmCabbage', 'farmPiglet', 'farmChurn', 'farmDog', 'farmSheep', 'farmBale', 'farmScarecrow', 'farmCow', 'farmBull', 'farmTractor'],
      forbidden: ['farmChick', 'farmPiglet'],
      goal: { type: 'size', r: 450, gold: 1400, top: 3000 },
    },
    {
      id: 'farm-table',
      name: 'Farm to Table',
      brief: 'The shopping list, in no particular order.',
      start: 50,
      time: 180,
      hunters: [0.015, 0.07],
      roster: [...YARD, 'farmDog', 'farmSheep', 'farmBale', 'farmNettles'],
      goal: { type: 'tidy', set: { farmEgg: 8, farmTurnip: 6, farmHen: 2, farmCabbage: 3, farmPiglet: 1 }, stars: [150, 95, 60] },
    },
  ],
};
