// The Forest: an autumn woodland floor, where slime moulds come from.
import { food, hazard, hunter, placid, timid } from '../kinds.js';

const kinds = {
  forestBeechnut: food(4, 12, 'beech nut', 'beech nuts'),
  forestWoodlouse: timid(9, 15, 'woodlouse', 'woodlice'),
  forestAcorn: food(11, 23, 'acorn', 'acorns'),
  forestCentipede: hunter(23, 34, 'centipede', 'centipedes'),
  forestPinecone: food(29, 48, 'pine cone', 'pine cones'),
  forestToadstool: food(42, 72, 'toadstool', 'toadstools'),
  forestShrew: hunter(56, 82, 'shrew', 'shrews'),
  forestPuffball: food(80, 200, 'giant puffball', 'giant puffballs'),
  forestSquirrel: timid(130, 230, 'squirrel', 'squirrels'),
  forestOwl: hunter(220, 300, 'tawny owl', 'tawny owls'),
  forestRabbit: timid(260, 370, 'rabbit', 'rabbits'),
  forestLog: food(230, 520, 'fallen log', 'fallen logs'),
  forestFox: hunter(440, 580, 'fox', 'foxes'),
  forestBadger: placid(560, 720, 'badger', 'badgers'),
  forestBoar: hunter(760, 1000, 'wild boar', 'wild boars'),
  forestBear: hunter(1200, 1450, 'brown bear', 'brown bears'),
  forestHedgehog: hazard(60, 190, 'hedgehog', 'hedgehogs'),
};

export default {
  id: 'forest',
  name: 'The Forest',
  kinds,
  levels: [
    {
      id: 'forest-floor',
      lean: 3,
      hunters: [0.015, 0.055],
      name: 'The Forest Floor',
      brief: 'Home at last. Eat until even the bear thinks twice.',
      start: 20,
      time: 300,
      roster: Object.keys(kinds),
      goal: { type: 'size', r: 160, gold: 500, apex: 'forestBear' },
    },
    {
      id: 'forest-hoard',
      name: "The Squirrel's Hoard",
      brief: 'It buried every acorn it owns. It will not miss them. Much.',
      start: 20,
      time: 120,
      roster: ['forestBeechnut', 'forestWoodlouse', 'forestAcorn', 'forestCentipede', 'forestPinecone',
        'forestToadstool', 'forestShrew', 'forestSquirrel', 'forestHedgehog'],
      goal: { type: 'collect', kind: 'forestAcorn', stars: [20, 40, 70] },
    },
    {
      id: 'forest-vegetarian',
      name: 'Strictly Vegetarian',
      brief: 'A mould with principles. Nuts and fungi only, please.',
      start: 20,
      time: 100,
      lean: 6,
      roster: ['forestBeechnut', 'forestAcorn', 'forestCentipede', 'forestPinecone',
        'forestToadstool', 'forestShrew', 'forestPuffball', 'forestSquirrel', 'forestRabbit', 'forestHedgehog'],
      forbidden: (kind) => kind.type === 'creature',
      forbiddenText: 'Do not absorb anything with legs.',
      goal: { type: 'size', r: 150, gold: 300, top: 369 },
    },
  ],
};
