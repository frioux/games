// The Town: a market town from above, where the mold has become a matter for the council.
import { food, hazard, hunter, placid, timid } from '../kinds.js';

const kinds = {
  townPacket: food(90, 230, 'crisp packet', 'crisp packets'),
  townPigeon: timid(170, 270, 'pigeon', 'pigeons'),
  townCone: food(210, 420, 'traffic cone', 'traffic cones'),
  townBin: food(360, 660, 'wheelie bin', 'wheelie bins'),
  townDog: hunter(580, 850, 'dog off its lead', 'dogs off their leads'),
  townBench: food(620, 1100, 'park bench', 'park benches'),
  townCyclist: timid(750, 1150, 'cyclist', 'cyclists'),
  townStall: food(1000, 2400, 'market stall', 'market stalls'),
  townSweeper: hunter(1600, 2300, 'street sweeper', 'street sweepers'),
  townCar: timid(2100, 3000, 'car', 'cars'),
  townIcecream: placid(2800, 3800, 'ice cream van', 'ice cream vans'),
  townTree: food(2300, 5500, 'plane tree', 'plane trees'),
  townGritter: hunter(4500, 6200, 'gritter', 'gritters'),
  townBus: timid(5800, 8000, 'double-decker', 'double-deckers'),
  townEngine: hunter(7500, 10500, 'fire engine', 'fire engines'),
  townBandstand: food(6500, 12500, 'bandstand', 'bandstands'),
  townHouse: food(10000, 18000, 'house', 'houses'),
  townCrane: hunter(14000, 20000, 'wrecking crane', 'wrecking cranes'),
  townHall: food(26000, 31000, 'town hall', 'town halls'),
  townSalt: hazard(450, 6000, 'salt heap', 'salt heaps'),
};

const STREET = ['townPacket', 'townPigeon', 'townCone', 'townBin', 'townDog', 'townBench', 'townCyclist', 'townStall', 'townSweeper', 'townCar'];
const TRAFFIC = ['townIcecream', 'townTree', 'townGritter', 'townBus', 'townEngine'];

export default {
  id: 'town',
  name: 'The Town',
  kinds,
  levels: [
    {
      id: 'town-hall',
      name: 'Motion Before Council',
      brief: 'The mold is item one. Grow until the town hall is item two.',
      start: 400,
      time: 285,
      lean: 2.8,
      hunters: [0.015, 0.08],
      roster: [...STREET, ...TRAFFIC, 'townBandstand', 'townHouse', 'townCrane', 'townHall', 'townSalt'],
      goal: { type: 'size', r: 3000, gold: 12000, apex: 'townHall' },
    },
    {
      id: 'town-cones',
      name: 'Cone Season',
      brief: 'Roadworks everywhere, and each cone delicious. Mind the salt.',
      start: 420,
      time: 120,
      hunters: [0.04, 0.12],
      roster: [...STREET, 'townSalt'],
      goal: { type: 'collect', kind: 'townCone', stars: [18, 36, 50] },
    },
    {
      id: 'town-market',
      name: 'No Witnesses',
      brief: 'The council can overlook missing furniture. Not missing voters.',
      start: 700,
      time: 150,
      hunters: [0.02, 0.08],
      roster: ['townPacket', 'townPigeon', 'townCone', 'townBin', 'townDog', 'townBench', 'townCyclist', 'townStall', 'townSweeper', 'townCar', 'townIcecream', 'townTree', 'townGritter', 'townBus', 'townBandstand', 'townHouse', 'townSalt'],
      forbidden: (k) => k.temper === 'timid',
      forbiddenText: 'No pigeons, cyclists, cars or buses. Everything else is fair game.',
      goal: { type: 'size', r: 1300, gold: 5000, top: 8000 },
    },
  ],
};
