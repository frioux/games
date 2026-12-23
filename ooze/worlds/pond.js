// The Pond: the water film and shallows of a garden pond, seen from above (see index.js for the format).
import { food, hazard, hunter, placid, timid } from '../kinds.js';

const kinds = {
  pondDuckweed: food(3, 8, 'duckweed', 'duckweed'),
  pondFlea: timid(4, 7, 'water flea', 'water fleas'),
  pondRaft: food(5, 10, 'gnat raft', 'gnat rafts'),
  pondSkater: hunter(9, 13, 'pond skater', 'pond skaters'),
  pondSpawn: food(9, 18, 'frogspawn', 'frogspawn'),
  pondTadpole: timid(14, 22, 'tadpole', 'tadpoles'),
  pondSnail: placid(20, 32, 'pond snail', 'pond snails'),
  pondNymph: hunter(24, 36, 'dragonfly nymph', 'nymphs'),
  pondBloom: food(28, 60, 'water lily', 'water lilies'),
  pondMinnow: timid(42, 60, 'minnow', 'minnows'),
  pondNewt: hunter(56, 80, 'newt', 'newts'),
  pondPad: food(64, 120, 'lily pad', 'lily pads'),
  pondFrog: hunter(90, 125, 'bullfrog', 'bullfrogs'),
  pondDuckling: timid(110, 150, 'duckling', 'ducklings'),
  pondBoat: food(140, 225, 'toy boat', 'toy boats'),
  pondKoi: timid(215, 290, 'koi', 'koi'),
  pondDuck: hunter(290, 390, 'mallard', 'mallards'),
  pondHeron: hunter(560, 680, 'heron', 'herons'),
  pondHook: hazard(22, 90, 'fishing hook', 'fishing hooks'),
};

const SMALL = ['pondDuckweed', 'pondFlea', 'pondRaft', 'pondSkater', 'pondSpawn', 'pondTadpole', 'pondSnail', 'pondNymph', 'pondBloom', 'pondMinnow'];
const MIDDLE = ['pondNewt', 'pondPad', 'pondFrog', 'pondDuckling', 'pondBoat'];
const BIG = ['pondKoi', 'pondDuck', 'pondHeron'];

export default {
  id: 'pond',
  name: 'The Pond',
  kinds,
  levels: [
    {
      id: 'pond-heron',
      name: 'The Heron',
      brief: 'It stands very still. Eat your way up, then eat it.',
      start: 8,
      time: 175,
      lean: 2,
      hunters: [0.007, 0.045],
      roster: [...SMALL, ...MIDDLE, ...BIG, 'pondHook'],
      goal: { type: 'size', r: 150, gold: 300, apex: 'pondHeron' },
    },
    {
      id: 'pond-nursery',
      name: 'The Nursery',
      brief: 'Clear the fleas out of the nursery. The tadpoles live here.',
      start: 9,
      time: 120,
      hunters: [0.02, 0.09],
      roster: ['pondDuckweed', 'pondFlea', 'pondRaft', 'pondSkater', 'pondSpawn', 'pondTadpole', 'pondSnail', 'pondNymph', 'pondBloom'],
      forbidden: ['pondTadpole'],
      forbiddenText: 'Do not absorb a tadpole. Not even a little one.',
      goal: { type: 'collect', kind: 'pondFlea', stars: [25, 85, 145] },
    },
    {
      id: 'pond-anglers',
      name: 'Anglers’ Day',
      brief: 'Every hook in the county is in. Grow fast, steer carefully.',
      start: 30,
      time: 150,
      lean: 2,
      hunters: [0.01, 0.08],
      roster: ['pondSpawn', 'pondTadpole', 'pondSnail', 'pondNymph', 'pondBloom', 'pondMinnow', 'pondNewt', 'pondPad', 'pondFrog', 'pondDuckling', 'pondBoat', 'pondHook'],
      goal: { type: 'race', r: 160, stars: [120, 85, 50] },
    },
    {
      id: 'pond-crowd',
      name: 'Small Pond',
      brief: 'Four slime molds. Room for one.',
      start: 16,
      time: 240,
      hunters: [0.015, 0.06],
      roster: [...SMALL, 'pondNewt', 'pondPad', 'pondFrog'],
      rivals: [{ temper: 'greedy', size: 0.9, appetite: 0.45 }, { temper: 'skittish', size: 0.8, appetite: 0.45 }, { temper: 'bully', size: 0.9, appetite: 0.45 }],
      goal: { type: 'rivals', stars: [230, 120, 65] },
    },
    {
      id: 'pond-drift',
      name: 'Barely a Ripple',
      brief: 'You are nearly spent. Make every squirt count, then drift.',
      start: 12,
      time: 180,
      hunters: [0, 0.02],
      lean: 2.5,
      roster: ['pondDuckweed', 'pondFlea', 'pondRaft', 'pondSpawn', 'pondTadpole', 'pondSnail', 'pondBloom', 'pondMinnow'],
      goal: { type: 'thrift', r: 21, stars: [130, 65, 26] },
    },
  ],
};
