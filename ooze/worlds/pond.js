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
      time: 285,
      lean: 2,
      hunters: [0.01, 0.08],
      roster: [...SMALL, ...MIDDLE, ...BIG, 'pondHook'],
      goal: { type: 'size', r: 150, gold: 300, apex: 'pondHeron' },
    },
    {
      id: 'pond-nursery',
      name: 'The Nursery',
      brief: 'Clear the fleas out of the nursery. The tadpoles live here.',
      start: 9,
      time: 120,
      roster: ['pondDuckweed', 'pondFlea', 'pondRaft', 'pondSkater', 'pondSpawn', 'pondTadpole', 'pondSnail', 'pondNymph', 'pondBloom'],
      forbidden: ['pondTadpole'],
      forbiddenText: 'Do not absorb a tadpole. Not even a little one.',
      goal: { type: 'collect', kind: 'pondFlea', stars: [35, 80, 115] },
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
      goal: { type: 'race', r: 160, stars: [120, 90, 65] },
    },
  ],
};
