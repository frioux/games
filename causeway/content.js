// What the game is made of: weapons, the Murk, cards drawn between stages, and what pearls buy.
// Nothing here draws or keeps state.

/**
 * Weapons. Every keeper in the Watch carries the same one.
 *   rate    volleys a second            dmg     damage of one keeper's shot
 *   speed   causeway units a second     range   how far a shot flies (default: the whole causeway)
 *   pellets shots in a fan              spread  width of that fan, in radians
 *   pierce  foes a shot passes through  splash  radius hurt in full around the foe hit
 *   slow    share of speed taken off    chain   foes a hit leaps on to
 *   burn    extra damage over three seconds, as a multiple of dmg
 *   cost    embers to buy it at the beacon, for good
 */
export const WEAPONS = {
  bow: {
    name: 'Longbow', blurb: 'Quick, straight and honest.',
    rate: 3.2, dmg: 1, speed: 150, color: '#ffe27a',
  },
  grape: {
    name: 'Grapeshot', blurb: 'A fan of shot. Brutal up close, useless far off.',
    rate: 1.5, dmg: 0.62, speed: 130, pellets: 5, spread: 0.5, range: 62, streams: 5, color: '#ffb36b',
    cost: 2,
  },
  harpoon: {
    name: 'Harpoon', blurb: 'Slow to load. Goes through five of them.',
    rate: 1.1, dmg: 2.3, speed: 190, pierce: 5, color: '#c9f0ff',
    cost: 10,
  },
  rime: {
    name: 'Rime lantern', blurb: 'Weak, but whatever it touches crawls.',
    rate: 2.6, dmg: 0.75, speed: 140, slow: 0.45, color: '#8fe4ff',
    cost: 40,
  },
  keg: {
    name: 'Powder keg', blurb: 'Lobbed slowly. Everything near the bang is hurt.',
    rate: 0.7, dmg: 3, speed: 95, splash: 9, streams: 6, color: '#ff8a5c',
    cost: 200,
  },
  storm: {
    name: 'Storm rod', blurb: 'Each strike leaps to three more.',
    rate: 1.5, dmg: 1.25, speed: 210, chain: 3, color: '#d6b3ff',
    cost: 2000,
  },
  pitch: {
    name: 'Pitch pot', blurb: 'A small burn that keeps burning. For the big ones.',
    rate: 2.4, dmg: 0.5, speed: 120, burn: 3.4, color: '#ff6a3d',
    cost: 50000,
  },
};
export const WEAPON_IDS = Object.keys(WEAPONS);

/**
 * The Murk. hp is a multiple of the stage's base; bite is how many lantern tiles' worth of keepers
 * one of them costs; from is the first stage it can appear on and weight how common it is.
 */
export const FOES = {
  grunt: { name: 'Murkling', note: 'There are always more.', hp: 1, speed: 9, r: 2.2, bite: 1, coin: 0.06, from: 1, weight: 10, color: '#6b3fa8' },
  runner: { name: 'Skitter', note: 'Fast and weaving.', hp: 0.5, speed: 16, r: 1.8, bite: 1, coin: 0.06, from: 3, weight: 3, color: '#b04fc4' },
  brute: { name: 'Hulk', note: 'Slow. Takes a lot of killing.', hp: 7, speed: 6.5, r: 3.8, bite: 4, coin: 0.5, from: 5, weight: 1.3, color: '#473087' },
  shell: { name: 'Shellback', note: 'Shrugs off plain shots. Pierce it, burn it or blow it up.', hp: 2.5, speed: 8, r: 2.7, bite: 2, coin: 0.2, from: 7, weight: 2, armoured: true, color: '#3f6f8f' },
  raider: { name: 'Pilferer', note: 'Runs down the lantern rail eating your lanterns.', hp: 5, speed: 13, r: 2.6, bite: 2, coin: 0.4, from: 8, weight: 0.3, color: '#c78a2e' },
  clot: { name: 'Clot', note: 'Bursts into three Driblets.', hp: 3, speed: 8, r: 3.1, bite: 2, coin: 0.2, from: 9, weight: 1.5, color: '#8a2f6d' },
  mite: { name: 'Driblet', note: 'What a Clot leaves behind.', hp: 0.4, speed: 13, r: 1.4, bite: 1, coin: 0.02, from: 99, weight: 0, color: '#c0508f' },
  bloat: { name: 'Bloat', note: 'Explodes when it dies, and takes its neighbours along.', hp: 2, speed: 10, r: 2.8, bite: 6, coin: 0.2, from: 12, weight: 1.2, color: '#d9603b' },
  hexer: { name: 'Hexer', note: 'Halves the harm done to everything near it.', hp: 4, speed: 7, r: 2.8, bite: 2, coin: 0.6, from: 15, weight: 0.5, color: '#2f9c8a' },
  shade: { name: 'Shade', note: 'Fades out, and shots pass through it.', hp: 2, speed: 11, r: 2.3, bite: 2, coin: 0.2, from: 18, weight: 2, color: '#8e94c9' },
};

/** A boss ends every fifth stage, in this order, tougher each time round. */
export const BOSSES = [
  { id: 'wall', name: 'The Tidewall', note: 'Nothing clever. Just enormous.', hp: 70, speed: 5, r: 8, bite: 5, color: '#5a2d91' },
  { id: 'brood', name: 'Spawnmother', note: 'Drops Skitters as she comes.', hp: 65, speed: 4.5, r: 7.5, bite: 4, color: '#a0379a' },
  { id: 'sealed', name: 'The Sealed One', note: 'Closes up and cannot be hurt. Wait for it to open.', hp: 70, speed: 5, r: 7.5, bite: 5, color: '#2c6f96' },
  { id: 'undertow', name: 'Undertow', note: 'Drifts from side to side, then rushes.', hp: 80, speed: 4, r: 7, bite: 6, color: '#b3472f' },
];

/**
 * Cards offered after every stage. max is how many times one can be taken (none: without limit).
 * The engine reads the counts; the words are all that lives here.
 */
export const CARDS = {
  keen: { name: 'Keen edges', text: '+25% damage', icon: '🗡️' },
  swift: { name: 'Quick hands', text: '+12% rate of fire', icon: '💨' },
  recruits: { name: 'Fresh recruits', text: 'Eight lanterns’ worth of keepers, now', icon: '🏮' },
  pierce: { name: 'Barbed heads', text: 'Shots pass through one more foe', icon: '➶', max: 4 },
  sapper: { name: 'Crowbars', text: '+60% damage to sea chests', icon: '🧰' },
  bounty: { name: 'Bright lanterns', text: 'Lanterns are worth 25% more', icon: '✨' },
  guard: { name: 'Shield wall', text: 'Shrug off 6 more bites every stage', icon: '🛡️' },
  crit: { name: 'Sharp eyes', text: '+8% chance of a triple hit', icon: '🎯', max: 6 },
  blast: { name: 'Blast caps', text: 'Hits splash a quarter of their damage, wider each time', icon: '💥', max: 4 },
  chill: { name: 'Cold iron', text: 'Hits slow foes by 15% more', icon: '❄️', max: 3 },
  magnet: { name: 'Long poles', text: 'Reach lanterns from farther off', icon: '🧲', max: 3 },
  fleet: { name: 'Light boots', text: 'The Watch moves 20% faster', icon: '🥾', max: 3 },
  plunder: { name: 'Deep pockets', text: '+30% pearls', icon: '🦪' },
  reap: { name: 'Trophies', text: 'A lantern’s worth of keepers every 40 kills, faster each time', icon: '🏆', max: 4 },
  sidearm: { name: 'Sidearm', text: '', icon: '⚔️' }, // text is written when the card is dealt
};

/**
 * What pearls buy, until the beacon is next rekindled. The price of the next level is base * growth ** level.
 * max is how many levels there are (none: without limit).
 */
export const META = {
  edge: { name: 'Whetstone', text: '8% more damage', base: 12, growth: 1.8 },
  quarter: { name: 'Lamp oil', text: 'Lanterns are worth 8% more', base: 15, growth: 1.8 },
  bounty: { name: 'Diving bell', text: '10% more pearls', base: 20, growth: 2.2 },
  recruits: { name: 'Muster', text: 'Start with 2 more keepers', max: 10, base: 10, growth: 1.5 },
  drill: { name: 'Drill', text: '+5% rate of fire', max: 20, base: 30, growth: 1.7 },
  sapper: { name: 'Chisels', text: '+25% damage to sea chests', max: 10, base: 25, growth: 1.6 },
  vanguard: { name: 'Bucklers', text: 'Shrug off 3 bites every stage', max: 5, base: 60, growth: 2.5 },
  rally: { name: 'Last stand', text: 'Once a run, the fallen Watch rallies', max: 1, base: 400, growth: 1 },
};
export const metaCost = (id, level) => Math.round(META[id].base * META[id].growth ** level);

/** Pearls are worth this much more on every stage, about as fast as the Murk toughens. */
export const PEARL_GROWTH = 1.5;

/**
 * The beacon. Rekindling it burns every pearl gathered since it was last lit, and the armoury with them,
 * for embers. Every ember ever won makes the Watch that much larger, for good.
 */
export const EMBER_PEARLS = 40; // pearls for the first ember
const EMBER_POWER = 0.5;
export const emberGain = (pearls) => Math.floor((pearls / EMBER_PEARLS) ** EMBER_POWER + 1e-9);
/** Pearls it takes to win this many embers at once. */
export const emberNeed = (embers) => Math.ceil(EMBER_PEARLS * embers ** (1 / EMBER_POWER));
export const flameOf = (beacon) => 1 + beacon;

/**
 * What embers buy, for good. Spending them does not dim the beacon. Each is hidden until the beacon
 * has burned `from` embers in all (and, for some, until `after` has been bought).
 */
export const WORKS = {
  wardens: { name: 'Post a warden', text: 'Paces the causeway shooting, at a sliver of the Watch’s strength', max: 4, base: 8, growth: 6, from: 8 },
  drill: { name: 'Warden’s drill', text: 'Each warden shoots with 5% more of the Watch’s strength', base: 4, growth: 1.5, from: 8, after: 'wardens' },
  night: { name: 'Night watch', text: 'Wardens gather pearls while you are away, 5% of your pace each level', max: 10, base: 30, growth: 3, from: 60, after: 'wardens' },
};
export const workCost = (id, level) => Math.round(WORKS[id].base * WORKS[id].growth ** level);
/** The share of the Watch's strength one warden shoots with. */
export const wardenShare = (drill) => 0.05 * (1 + drill);
export const NIGHT_SHARE = 0.05;
export const NIGHT_HOURS = 8; // the wardens gather for no longer than this
