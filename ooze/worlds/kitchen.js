// The Kitchen: the mould loose on the tiles and the worktop while the house sleeps (see index.js for
// the format).
import { food, hazard, hunter, timid } from '../kinds.js';

const kinds = {
  kitchenSugar: food(2.2, 3.5, 'sugar grain', 'sugar grains'),
  kitchenRice: food(3, 5, 'grain of rice', 'grains of rice'),
  kitchenFly: timid(4, 6.5, 'fruit fly', 'fruit flies'),
  kitchenPea: food(5.5, 9, 'pea', 'peas'),
  kitchenBean: food(8, 13, 'coffee bean', 'coffee beans'),
  kitchenRoach: hunter(11, 18, 'cockroach', 'cockroaches'),
  kitchenGrape: food(16, 26, 'grape', 'grapes'),
  kitchenSpider: hunter(24, 36, 'house spider', 'house spiders'),
  kitchenBiscuit: food(30, 50, 'biscuit', 'biscuits'),
  kitchenEgg: food(46, 68, 'egg', 'eggs'),
  kitchenMouse: timid(60, 86, 'house mouse', 'house mice'),
  kitchenRat: hunter(88, 125, 'rat', 'rats'),
  kitchenLoaf: food(120, 180, 'crusty loaf', 'crusty loaves'),
  kitchenKettle: food(170, 230, 'kettle', 'kettles'),
  kitchenHoover: hunter(220, 290, 'robot vacuum', 'robot vacuums'),
  kitchenTerrier: food(340, 420, 'terrier', 'terriers'),
  kitchenSalt: hazard(12, 40, 'salt spill', 'salt spills'),
};

export default {
  id: 'kitchen',
  name: 'The Kitchen',
  kinds,
  levels: [
    {
      id: 'kitchen-night',
      name: 'After Lights Out',
      brief: 'The house is asleep. So is the dog. Start small.',
      start: 4,
      time: 270,
      lean: 3,
      hunters: [0.02, 0.1],
      roster: Object.keys(kinds),
      goal: { type: 'size', r: 40, gold: 150, apex: 'kitchenTerrier' },
    },
    {
      id: 'kitchen-kettle',
      name: 'Before the Kettle Boils',
      brief: 'Somebody is up for a cup of tea. Be quick.',
      start: 9,
      time: 150,
      lean: 3.5,
      roster: [
        'kitchenRice', 'kitchenFly', 'kitchenPea', 'kitchenBean', 'kitchenRoach', 'kitchenGrape',
        'kitchenSpider', 'kitchenBiscuit', 'kitchenEgg', 'kitchenMouse', 'kitchenRat', 'kitchenSalt',
      ],
      goal: { type: 'race', r: 70, stars: [110, 70, 45] },
    },
    {
      id: 'kitchen-greens',
      name: 'Meat-Free Monday',
      brief: 'A new leaf, a new mould. Nothing with legs tonight.',
      start: 8,
      time: 100,
      lean: 6,
      roster: [
        'kitchenRice', 'kitchenFly', 'kitchenPea', 'kitchenBean', 'kitchenRoach', 'kitchenGrape',
        'kitchenSpider', 'kitchenBiscuit', 'kitchenEgg', 'kitchenMouse', 'kitchenRat', 'kitchenLoaf', 'kitchenKettle',
      ],
      forbidden: (kind) => kind.type === 'creature',
      forbiddenText: 'Do not absorb anything with legs: no flies, roaches, spiders or mice.',
      goal: { type: 'size', r: 60, gold: 100, top: 135 },
    },
  ],
};
