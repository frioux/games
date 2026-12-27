// The two runs that are not a level of any one world: the Long Ooze, from a speck to the Moon in one
// go, and the daily, the same for everybody on the same date.
import { worldById, JOURNEY } from './worlds/index.js';

// Each world hands over to the next at radius `until`. Its boss arrives when the player is about half
// the boss's size.
const CHAPTERS = [
  { world: 'garden', until: 36, boss: { kind: 'beetle', r: 26 } },
  { world: 'kitchen', until: 170, boss: { kind: 'kitchenRat', r: 105 } },
  { world: 'pond', until: 560, boss: { kind: 'pondDuck', r: 320 }, rivals: [{ temper: 'greedy', size: 0.9 }] },
  { world: 'forest', until: 1250, boss: { kind: 'forestBoar', r: 900 }, rivals: [{ temper: 'bully', size: 1 }] },
  { world: 'farm', until: 3200, boss: { kind: 'farmBull', r: 2000 } },
  { world: 'town', until: 18000, boss: { kind: 'townCrane', r: 14000 }, rivals: [{ temper: 'skittish', size: 0.8 }, { temper: 'greedy', size: 1 }] },
  { world: 'coast', until: 100000, boss: { kind: 'coastKraken', r: 60000 } },
  { world: 'sky', boss: { kind: 'skyHurricane', r: 900000 }, rivals: [{ temper: 'bully', size: 1.1 }] },
];

// Finishing one tier of the Long Ooze opens the next.
export const TIERS = [
  { name: 'Mild', about: 'Two spare lives. Absorbing a boss grows one back.', spares: 2, hunters: [0.015, 0.05], lean: 2, manners: [4.5, 10] },
  { name: 'Ripe', about: 'One spare life, and hungrier hunters.', spares: 1, hunters: [0.035, 0.1], lean: 2.2, manners: [6, 7] },
  { name: 'Rank', about: 'No spares. A bully follows you all the way.', spares: 0, hunters: [0.06, 0.18], lean: 2.4, manners: [7, 4], bully: true },
];

/** The Long Ooze as a level, at a tier from 0 to 2. */
export function longOoze(tier = 0) {
  const { spares, hunters, lean, manners, bully } = TIERS[tier];
  return {
    id: `long-${tier}`,
    name: 'The Long Ooze',
    brief: 'One speck, eight worlds, no stopping. The Moon is up there somewhere.',
    start: 6,
    spares,
    hunters,
    lean,
    manners,
    pickEvery: 4,
    tempo: 0.024,
    settles: 22, // slowly, so that every world is seen
    chapters: CHAPTERS.map((chapter) => ({
      ...chapter,
      roster: Object.keys(worldById(chapter.world).kinds),
      rivals: [...(chapter.rivals ?? []), ...(bully && !chapter.rivals ? [{ temper: 'bully', size: 1 }] : [])],
    })),
    goal: { type: 'long', apex: 'skyMoon' },
  };
}

const TWISTS = [
  { name: 'Company', about: 'Another ooze has the same idea.', rivals: [{ temper: 'greedy', size: 1 }] },
  { name: 'Crowded', about: 'Three other oozes, three tempers.', rivals: [{ temper: 'greedy' }, { temper: 'bully' }, { temper: 'skittish', size: 0.9 }] },
  { name: 'Followed', about: 'Something big has your scent, and it does not give up.', stalker: true, hunters: [0.01, 0.06] },
  { name: 'Gold rush', about: 'Golden treats are everywhere.', treats: 3 },
  { name: 'Bad neighbourhood', about: 'Twice the hunters.', hunters: [0.06, 0.2] },
  { name: 'Plenty', about: 'Food is big today. So is everything else.', lean: 2 },
];

const DAILY_TIME = 150;

/** The daily for a date written '2026-01-31': { level, seed }. */
export function daily(date) {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
  // Worlds and twists take turns, at different paces, so that neither repeats soon.
  const world = JOURNEY[((day * 3) % JOURNEY.length + JOURNEY.length) % JOURNEY.length];
  const twist = TWISTS[((day * 5 + Math.floor(day / TWISTS.length)) % TWISTS.length + TWISTS.length) % TWISTS.length];
  const [main] = world.levels;
  const start = main.start * 1.5;
  // The hunter nearest in size to what makes a good stalker.
  const girth = 3.5 * start;
  const miss = ([, k]) => Math.max(k.minR / girth, girth / k.maxR);
  const [kind, { minR, maxR }] = Object.entries(world.kinds).filter(([, k]) => k.temper === 'hunter').sort((a, b) => miss(a) - miss(b))[0];
  const { name, about, stalker, ...changes } = twist;
  return {
    seed: Math.imul(day, 0x9e3779b1) | 0,
    level: {
      id: 'daily',
      world: world.id,
      name,
      brief: about,
      start,
      time: DAILY_TIME,
      lean: 3,
      roster: main.roster,
      hunters: main.hunters,
      ...changes,
      ...(stalker && { boss: { kind, r: Math.min(maxR, Math.max(minR, girth)) } }),
      goal: { type: 'points', stars: [2000, 6500, 12000] },
    },
  };
}
