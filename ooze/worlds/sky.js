// The Sky: the last world. The mould has left the ground, and it is not stopping.
import { creature, food, hazard, hunter, placid, timid } from '../kinds.js';

const kinds = {
  skyBalloon: food(5000, 11000, 'party balloon', 'party balloons'),
  skyKite: food(9000, 17000, 'kite', 'kites'),
  skyGeese: creature('timid', 12000, 22000, 1.5, 0.2, 'skein of geese', 'skeins of geese'),
  skyLantern: food(13000, 28000, 'sky lantern', 'sky lanterns'),
  skyHotair: food(15000, 36000, 'hot-air balloon', 'hot-air balloons'),
  skyPlane: creature('timid', 28000, 46000, 1.5, 0.3, 'light aircraft', 'light aircraft'),
  skyEagle: hunter(38000, 62000, 'eagle', 'eagles'),
  skyCloud: food(32000, 90000, 'napping cloud', 'napping clouds'),
  skyBlimp: placid(75000, 125000, 'blimp', 'blimps'),
  skyJet: hunter(100000, 150000, 'fighter jet', 'fighter jets'),
  skyAirliner: creature('timid', 130000, 210000, 2, 0.3, 'airliner', 'airliners'),
  skyPeak: food(180000, 300000, 'mountain peak', 'mountain peaks'),
  skyThunderhead: hunter(270000, 430000, 'thunderhead', 'thunderheads'),
  skySaucer: creature('timid', 400000, 680000, 2.6, 0.35, 'flying saucer', 'flying saucers'),
  skyRainbow: food(450000, 900000, 'rainbow', 'rainbows'),
  skyHurricane: creature('hunter', 650000, 1300000, 1.7, 0.3, 'hurricane', 'hurricanes'),
  skyComet: creature('timid', 950000, 1550000, 2.4, 0.45, 'comet', 'comets'),
  skyStation: food(1150000, 2300000, 'space station', 'space stations'),
  skyMoon: food(2600000, 3600000, 'moon', 'moons'),
  skyHail: hazard(22000, 1100000, 'hailstorm', 'hailstorms'),
};

const all = Object.keys(kinds);

export default {
  id: 'sky',
  name: 'The Sky',
  kinds,
  levels: [
    {
      id: 'sky-moon',
      name: 'To the Moon',
      brief: 'Up past the geese, past the weather, past all reason.',
      start: 30000,
      time: 330,
      lean: 2.2,
      hunters: [0.012, 0.075],
      roster: all,
      goal: { type: 'size', r: 300000, gold: 900000, apex: 'skyMoon' },
    },
    {
      id: 'sky-manifest',
      name: 'Nobody Aboard',
      brief: 'Eat the weather, not the passengers. The paperwork is dreadful.',
      start: 24000,
      time: 150,
      lean: 2.5,
      hunters: [0.01, 0.08],
      roster: ['skyBalloon', 'skyKite', 'skyGeese', 'skyLantern', 'skyHotair', 'skyPlane', 'skyEagle', 'skyCloud', 'skyBlimp', 'skyJet', 'skyAirliner', 'skyPeak', 'skyThunderhead'],
      forbidden: ['skyHotair', 'skyPlane', 'skyBlimp', 'skyAirliner'],
      forbiddenText: 'Do not absorb anything with people aboard: hot-air balloons, light aircraft, blimps or airliners.',
      goal: { type: 'size', r: 60000, gold: 125000, top: 170000 },
    },
    {
      id: 'sky-geese',
      name: 'Wild Goose Chase',
      brief: 'They are flying south. You have other ideas.',
      start: 22000,
      time: 110,
      hunters: [0.04, 0.09],
      roster: ['skyBalloon', 'skyKite', 'skyGeese', 'skyLantern', 'skyHotair', 'skyPlane', 'skyEagle', 'skyCloud', 'skyHail'],
      goal: { type: 'collect', kind: 'skyGeese', stars: [18, 38, 60] },
    },
  ],
};
