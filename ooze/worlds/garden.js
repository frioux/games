// The Garden: the first world, and the worked example of a pack (see index.js for the format).
import { food, hazard, hunter, placid, timid } from '../kinds.js';

const kinds = {
  spore: food(2, 3, 'spore', 'spores'),
  crumb: food(3, 5, 'crumb', 'crumbs'),
  aphid: timid(4, 6, 'aphid', 'aphids'),
  seed: food(5, 9, 'seed', 'seeds'),
  ant: hunter(7, 10, 'ant', 'ants'),
  berry: food(10, 18, 'berry', 'berries'),
  ladybird: timid(12, 16, 'ladybird', 'ladybirds'),
  beetle: hunter(18, 26, 'beetle', 'beetles'),
  mushroom: food(20, 40, 'mushroom', 'mushrooms'),
  snail: placid(30, 45, 'snail', 'snails'),
  strawberry: food(40, 70, 'strawberry', 'strawberries'),
  mouse: timid(55, 75, 'mouse', 'mice'),
  frog: hunter(80, 110, 'frog', 'frogs'),
  apple: food(90, 140, 'apple', 'apples'),
  robin: hunter(130, 170, 'robin', 'robins'),
  pumpkin: food(180, 260, 'pumpkin', 'pumpkins'),
  cat: hunter(260, 320, 'cat', 'cats'),
  thistle: hazard(12, 60, 'thistle head', 'thistle heads'),
};

const SMALL = ['spore', 'crumb', 'aphid', 'seed', 'ant', 'berry', 'ladybird', 'beetle', 'mushroom', 'snail', 'strawberry'];

export default {
  id: 'garden',
  name: 'The Garden',
  kinds,
  levels: [
    {
      id: 'garden-bed',
      name: 'The Flower Bed',
      brief: 'Start as a speck among the petals and see how big you can get.',
      start: 6,
      time: 180,
      lean: 5,
      roster: [...SMALL, 'mouse', 'frog'],
      goal: { type: 'size', r: 30, gold: 60, top: 95 },
    },
    {
      id: 'garden-ladybirds',
      name: 'Ladybird Summer',
      brief: 'They are everywhere this year. Help yourself.',
      start: 14,
      time: 120,
      roster: [...SMALL, 'thistle'],
      goal: { type: 'collect', kind: 'ladybird', stars: [15, 35, 66] },
    },
    {
      id: 'garden-cat',
      name: 'The Cat',
      brief: 'It has watched you all summer. Grow big enough to watch back.',
      start: 6,
      time: 300,
      roster: [...SMALL, 'mouse', 'frog', 'apple', 'robin', 'pumpkin', 'cat'],
      goal: { type: 'size', r: 120, gold: 250, apex: 'cat' },
    },
  ],
};
