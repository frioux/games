// Windfall: data tables. Distances are in tiles, times in seconds, speeds in tiles per second.

export const HERO = {
  r: 0.35, hearts: 4, speed: 4.6, invuln: 1,
  dashTime: 0.18, dashSpeed: 3.2, dashRecharge: 2.4,
};

// Each weapon has one row per level. `text` describes what that level does.
export const WEAPONS = {
  sling: {
    name: 'Pebble Sling', text: 'Quick shots at the nearest foe.',
    levels: [
      { text: 'Quick shots at the nearest foe.', cooldown: 0.4, damage: 3.2, range: 7.5, pierce: 0 },
      { text: 'Two shots at once, in a narrow spread.', cooldown: 0.4, damage: 2.7, range: 7.5, pierce: 0 },
      { text: 'Three shots that each pierce one foe.', cooldown: 0.4, damage: 2.7, range: 8, pierce: 1 },
    ],
  },
  gullwing: {
    name: 'Gullwing', text: 'A boomerang that cuts through everything and comes home.',
    levels: [
      { text: 'A boomerang that cuts through everything and comes home.', cooldown: 0.15, damage: 4.5, range: 6, count: 1, speed: 11, r: 0.4, back: 1 },
      { text: 'Throw two at once.', cooldown: 0.15, damage: 4.5, range: 6, count: 2, speed: 11, r: 0.4, back: 1 },
      { text: 'Bigger, faster, and much harder on the way back.', cooldown: 0.15, damage: 5, range: 7, count: 2, speed: 14, r: 0.6, back: 1.8 },
    ],
  },
  storm: {
    name: 'Storm Rod', text: 'Lightning that leaps from foe to foe. Short reach.',
    levels: [
      { text: 'Lightning strikes a foe and leaps to 2 more.', cooldown: 0.65, damage: 4.6, range: 4.5, jumps: 2 },
      { text: 'The bolt leaps to 3 more foes.', cooldown: 0.65, damage: 5, range: 4.8, jumps: 3 },
      { text: 'The bolt leaps to 5 more foes.', cooldown: 0.6, damage: 5.4, range: 5.2, jumps: 5 },
    ],
  },
  blades: {
    name: 'Whirl Blades', text: 'Blades circle you. Get close. They also cut enemy shots.',
    levels: [
      { text: 'Two blades circle you. Get close. They also cut enemy shots.', damage: 5, count: 2, orbit: 1.7, spin: 4.6, rehit: 0.32 },
      { text: 'Three blades.', damage: 5, count: 3, orbit: 1.8, spin: 4.6, rehit: 0.32 },
      { text: 'Four blades in a wider, faster ring.', damage: 5.5, count: 4, orbit: 2, spin: 5, rehit: 0.3 },
    ],
  },
  gourd: {
    name: 'Boom Gourd', text: 'Lobs a heavy gourd that bursts where it lands.',
    levels: [
      { text: 'Lobs a heavy gourd that bursts where it lands.', cooldown: 1.15, damage: 9, range: 7.5, radius: 1.6, flight: 0.6, split: 0 },
      { text: 'A much bigger burst.', cooldown: 1.15, damage: 10, range: 7.5, radius: 2.1, flight: 0.6, split: 0 },
      { text: 'The burst scatters into three more small bursts.', cooldown: 1.1, damage: 10, range: 8, radius: 2.1, flight: 0.6, split: 3 },
    ],
  },
  lance: {
    name: 'Sky Lance', text: 'Piercing bolts fly the way you are moving.',
    levels: [
      { text: 'Piercing bolts fly the way you are moving.', cooldown: 0.36, damage: 9, range: 10, width: 0.45 },
      { text: 'A much wider bolt.', cooldown: 0.36, damage: 9.5, range: 10, width: 0.75 },
      { text: 'Bolts fire forwards and backwards.', cooldown: 0.34, damage: 10, range: 11, width: 0.75 },
    ],
  },
};

// group: 'move' | 'attack' | 'flight' (needs Wings) | 'survival' | 'risk'
// rarity: 'common' | 'rare' | 'legendary'. Charms are mostly found, not chosen, and the better ones turn up less.
export const CHARMS = {
  wings: { name: 'Wings', group: 'move', rarity: 'rare', max: 3, levels: ['Push into open sky to fly for 1.6 seconds.', 'Fly for 3.5 seconds.', 'Fly for as long as you like.'] },
  tailwind: { name: 'Tailwind', group: 'move', rarity: 'common', max: 3, text: 'Move 15% faster.' },
  secondwind: { name: 'Second Wind', group: 'move', rarity: 'common', max: 2, text: 'Hold one more dash.' },
  galestep: { name: 'Gale Step', group: 'move', rarity: 'rare', max: 1, text: 'Dashing through foes hurts them and knocks them back.' },
  slipstream: { name: 'Slipstream', group: 'move', rarity: 'common', max: 2, text: 'Moving leaves a gust behind you that hurts.' },
  momentum: { name: 'Momentum', group: 'move', rarity: 'rare', max: 1, text: 'Keep moving to build up to 60% more damage.' },
  quickhands: { name: 'Quick Hands', group: 'attack', rarity: 'common', max: 3, text: 'Attack 20% more often.' },
  heavy: { name: 'Heavy Hitter', group: 'attack', rarity: 'common', max: 3, text: 'Deal 25% more damage.' },
  keeneye: { name: 'Keen Eye', group: 'attack', rarity: 'common', max: 2, text: '15% more chance to strike for double.' },
  echo: { name: 'Echo', group: 'attack', rarity: 'rare', max: 2, text: '20% chance an attack repeats at once.' },
  kindle: { name: 'Kindle', group: 'attack', rarity: 'common', max: 2, text: 'Your hits set foes burning.' },
  frostbite: { name: 'Frostbite', group: 'attack', rarity: 'common', max: 2, text: 'Your hits slow foes down.' },
  divebomb: { name: 'Dive Bomb', group: 'flight', rarity: 'rare', max: 1, text: 'Landing sends out a shockwave.' },
  skyborn: { name: 'Skyborn', group: 'flight', rarity: 'rare', max: 1, text: 'Deal 40% more damage while flying.' },
  stoutheart: { name: 'Stout Heart', group: 'survival', rarity: 'common', max: 3, text: 'One more heart, and heal one.' },
  leech: { name: 'Leech', group: 'survival', rarity: 'rare', max: 1, text: 'Heal a heart for every 15 foes you fell.' },
  static: { name: 'Static', group: 'survival', rarity: 'common', max: 2, text: 'When hurt, shock the foes around you.' },
  aegis: { name: 'Aegis', group: 'survival', rarity: 'rare', max: 1, text: 'A bubble soaks up one hit on each island.' },
  magnet: { name: 'Magnet', group: 'survival', rarity: 'common', max: 1, text: 'Motes rush to you from far away.' },
  phoenix: { name: 'Phoenix Feather', group: 'survival', rarity: 'legendary', max: 1, text: 'Once, when your last heart goes, rise again with three.' },
  tempest: { name: 'Tempest', group: 'attack', rarity: 'legendary', max: 1, text: 'Every few seconds, lightning strikes three foes near you.' },
  sunforged: { name: 'Sunforged', group: 'attack', rarity: 'legendary', max: 1, text: 'Deal 50% more damage and attack 30% more often.' },
  glass: { name: 'Glass Feather', group: 'risk', rarity: 'rare', max: 1, text: 'Deal 50% more damage, but lose a heart.' },
};

// How often each rarity turns up next to a common charm. `lucky` is for elites, bosses and their chests.
export const RARITIES = {
  common: { name: 'Common', weight: 1, lucky: 1, price: 30 },
  rare: { name: 'Rare', weight: 0.35, lucky: 0.8, price: 45 },
  legendary: { name: 'Legendary', weight: 0.12, lucky: 0.5, price: 70 },
};

// cost: share of a wave's budget. from: first depth (0 to 14) the creature appears at.
export const CREATURES = {
  mite: { name: 'Mite', text: 'Weak alone. Never alone.', hp: 4, r: 0.3, speed: 2.7, cost: 1, from: 0, flying: false },
  spitter: { name: 'Spitter', text: 'Keeps away and spits slow seeds.', hp: 9, r: 0.4, speed: 2, cost: 2.5, from: 0, flying: false },
  ram: { name: 'Ram', text: 'Lines you up, then charges.', hp: 16, r: 0.55, speed: 2.1, cost: 3, from: 2, flying: false },
  lobber: { name: 'Lobber', text: 'Lobs a blast at where you stand.', hp: 11, r: 0.45, speed: 1.7, cost: 3, from: 3, flying: false },
  shellback: { name: 'Shellback', text: 'Armoured in front. Get behind it.', hp: 20, r: 0.55, speed: 1.6, cost: 3.5, from: 5, flying: false },
  splitter: { name: 'Splitter', text: 'Bursts into two small ones.', hp: 11, r: 0.5, speed: 2, cost: 2.5, from: 2, flying: false },
  splitling: { name: 'Splitling', text: 'Half a Splitter, twice as keen.', hp: 3, r: 0.28, speed: 3.2, cost: 1, from: 99, flying: false },
  gull: { name: 'Gale Gull', text: 'Circles, then swoops.', hp: 8, r: 0.4, speed: 3.4, cost: 2, from: 1, flying: true },
  wisp: { name: 'Wisp', text: 'Blinks about and rings you with shots.', hp: 9, r: 0.35, speed: 1.4, cost: 3, from: 4, flying: true },
};

export const BOSSES = {
  roc: { name: 'The Roc', text: 'It owns the Dawn Reach.', hp: 170, r: 1.2, speed: 3, flying: true },
  thunderhead: { name: 'Thunderhead', text: 'A storm with a grudge.', hp: 900, r: 1.3, speed: 1.8, flying: true },
  crown: { name: 'The Eclipse Crown', text: 'The last light goes out under it.', hp: 1700, r: 1.1, speed: 2.2, flying: true },
};

export const TWISTS = {
  swift: { name: 'Swift', text: 'Moves and strikes faster.' },
  splitting: { name: 'Teeming', text: 'Breaks into three when it falls.' },
  shielded: { name: 'Shielded', text: 'Break the shield first.' },
  bursting: { name: 'Bursting', text: 'Leaves a ring of shots behind.' },
};

export const SKIES = [
  { name: 'Dawn Reach', text: 'Warm light and gentle winds.', boss: 'roc' },
  { name: 'Storm Belt', text: 'The clouds here bite.', boss: 'thunderhead' },
  { name: 'Night Crown', text: 'Above the last of the daylight.', boss: 'crown' },
];

export const ISLANDS_PER_SKY = 4;

// What a gate promises about the island behind it. weight: how often it is offered.
export const REWARDS = {
  charm: { name: 'Charm', text: 'A charm, as the wind decides.', weight: 3 },
  pick: { name: 'Choice', text: 'Pick one of three charms.', weight: 0.6 },
  hone: { name: 'Hone', text: 'Sharpen your weapon.', weight: 2 },
  feast: { name: 'Feast', text: 'Heal two hearts and gather motes.', weight: 1.5 },
  peddler: { name: 'Peddler', text: 'No fight. Spend your motes.', weight: 1.2 },
  elite: { name: 'Elite', text: 'A harder fight. The elite carries a chest.', weight: 1.5 },
  boss: { name: 'Boss', text: 'The keeper of this sky.', weight: 0 },
};

export const SHOP = {
  heart: { name: 'Warm Loaf', text: 'Heal two hearts.', price: 15 },
  hone: { name: 'Whetstone', text: 'Sharpen your weapon.', price: 40 },
};
