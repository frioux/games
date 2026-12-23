// Windfall: data tables. Distances are in tiles, times in seconds, speeds in tiles per second.

export const HERO = {
  r: 0.35, hearts: 4, speed: 4.8, invuln: 1,
  dashTime: 0.18, dashSpeed: 3.2, dashRecharge: 1.9,
};

// Flow, 0 to 100, builds with kills, near misses and perfect dodges, and drains when the hero dawdles.
// Each tier reached (from: the flow it starts at) makes the hero quicker and every kill pay better.
export const FLOW = [
  { name: 'Calm', from: 0, haste: 0, speed: 0, motes: 1 },
  { name: 'Breeze', from: 20, haste: 0.08, speed: 0.03, motes: 1.15 },
  { name: 'Gust', from: 42, haste: 0.16, speed: 0.06, motes: 1.3 },
  { name: 'Gale', from: 66, haste: 0.26, speed: 0.1, motes: 1.5 },
  { name: 'Cyclone', from: 90, haste: 0.4, speed: 0.14, motes: 1.8 },
];

// Kills in a row without a pause or a hurt.
export const STREAKS = [
  { at: 5, text: 'On a roll' }, { at: 10, text: 'Flying' }, { at: 16, text: 'Unstoppable' },
  { at: 25, text: 'Force of nature' }, { at: 40, text: 'Living storm' }, { at: 60, text: 'The sky itself' },
];

// Each weapon has a row per level. The fourth row is its evolution, reached by holding `evolve.charm`
// with the weapon at level 3. `surge` is what the Surge button does with it, [plain, evolved].
export const WEAPONS = {
  sling: {
    name: 'Pebble Sling', text: 'Quick pebbles that skip from one foe to the next.',
    evolve: { charm: 'kindle', name: 'Meteor Sling' },
    surge: [{ name: 'Hailstorm', text: 'A spiral of pebbles in every direction.' }, { name: 'Meteor Shower', text: 'Burning rocks fall on every foe in sight.' }],
    levels: [
      { text: 'Quick pebbles that skip from one foe to the next.', cooldown: 0.36, damage: 4.2, range: 7.5, skips: 1, count: 1 },
      { text: 'Two pebbles at once.', cooldown: 0.36, damage: 3.4, range: 7.5, skips: 1, count: 2 },
      { text: 'Three pebbles, and each skips twice.', cooldown: 0.36, damage: 3.4, range: 8, skips: 2, count: 3 },
      { text: 'Every shot is a burning rock that blows up where it lands.', cooldown: 0.42, damage: 3.8, range: 8, skips: 0, count: 3, burst: 1.4 },
    ],
  },
  gullwing: {
    name: 'Gullwing', text: 'A boomerang that comes home, and hits harder for every foe it cuts on the way.',
    evolve: { charm: 'quickhands', name: 'Hunting Wings' },
    surge: [{ name: 'Flock', text: 'Eight wings fly out and sweep home.' }, { name: 'Great Migration', text: 'Two rings of great wings scour the island.' }],
    levels: [
      { text: 'A boomerang that comes home, and hits harder for every foe it cuts on the way.', cooldown: 0.15, damage: 5, range: 6, count: 1, speed: 11, r: 0.4, back: 1 },
      { text: 'Throw two at once.', cooldown: 0.15, damage: 5, range: 6, count: 2, speed: 11, r: 0.4, back: 1 },
      { text: 'Bigger, faster, and much harder on the way back.', cooldown: 0.15, damage: 5.75, range: 7, count: 2, speed: 14, r: 0.6, back: 1.8 },
      { text: 'Three wings that never come home. They hunt from foe to foe by themselves.', cooldown: 0.15, damage: 7.25, range: 9, count: 3, speed: 13, r: 0.6, back: 1 },
    ],
  },
  storm: {
    name: 'Storm Rod', text: 'Lightning that leaps from foe to foe. Short reach.',
    evolve: { charm: 'conductor', name: 'Thunder Court' },
    surge: [{ name: 'Skysplitter', text: 'A bolt for every foe in sight.' }, { name: 'Judgement', text: 'Three volleys of bolts that leave foes stunned.' }],
    levels: [
      { text: 'Lightning strikes a foe and leaps to 2 more.', cooldown: 0.65, damage: 4.6, range: 4.5, jumps: 2 },
      { text: 'The bolt leaps to 3 more foes.', cooldown: 0.65, damage: 5, range: 4.8, jumps: 3 },
      { text: 'The bolt leaps to 5 more foes.', cooldown: 0.6, damage: 5.4, range: 5.2, jumps: 5 },
      { text: 'The bolt grows as it leaps, and does not stop until everyone is struck.', cooldown: 0.55, damage: 5.6, range: 6, jumps: 20, grow: 0.12 },
    ],
  },
  blades: {
    name: 'Whirl Blades', text: 'Blades circle you. Get close. They also cut enemy shots.',
    evolve: { charm: 'momentum', name: 'Cyclone Blades' },
    surge: [{ name: 'Whirlwind', text: 'The ring swells and drags foes into it.' }, { name: 'Eye of the Storm', text: 'A vast ring of blades that ends in a blast.' }],
    levels: [
      { text: 'Two blades circle you. Get close. They also cut enemy shots.', damage: 4.7, count: 2, orbit: 1.7, spin: 4.6, rehit: 0.32 },
      { text: 'Three blades.', damage: 4.7, count: 3, orbit: 1.8, spin: 4.6, rehit: 0.32 },
      { text: 'Four blades in a wider, faster ring.', damage: 5, count: 4, orbit: 2, spin: 5, rehit: 0.3 },
      { text: 'Six blades. Keep moving and the ring spreads far and wide.', damage: 5.6, count: 6, orbit: 2.1, spin: 6, rehit: 0.28, spread: 1.5 },
    ],
  },
  gourd: {
    name: 'Boom Gourd', text: 'Lobs a heavy gourd. The burst throws foes, and anyone thrown off the edge is gone.',
    evolve: { charm: 'heavy', name: 'Harvest Moon' },
    surge: [{ name: 'Bumper Crop', text: 'Ten gourds rain down around you.' }, { name: 'Moonfall', text: 'One enormous gourd drags everyone in, then bursts.' }],
    levels: [
      { text: 'Lobs a heavy gourd. The burst throws foes, and anyone thrown off the edge is gone.', cooldown: 1.1, damage: 11, range: 7.5, radius: 1.7, flight: 0.6, split: 0 },
      { text: 'A much bigger burst.', cooldown: 1.1, damage: 13, range: 7.5, radius: 2.1, flight: 0.6, split: 0 },
      { text: 'The burst scatters into three more small bursts.', cooldown: 1.05, damage: 13.5, range: 8, radius: 2.1, flight: 0.6, split: 3 },
      { text: 'A giant gourd drags foes to it, bursts, and leaves the ground burning.', cooldown: 1.2, damage: 21, range: 8, radius: 2.8, flight: 0.7, split: 0, pull: true },
    ],
  },
  lance: {
    name: 'Sky Lance', text: 'Piercing bolts fly the way you face, and drive foes back over the edge.',
    evolve: { charm: 'tailwind', name: 'Skybreaker' },
    surge: [{ name: 'Skyline', text: 'A beam as wide as a house, the way you face.' }, { name: 'Starburst', text: 'Sixteen beams of light, all the way round.' }],
    levels: [
      { text: 'Piercing bolts fly the way you face, and drive foes back over the edge.', cooldown: 0.36, damage: 10, range: 10, width: 0.55, rank: 1 },
      { text: 'A much wider bolt.', cooldown: 0.36, damage: 11, range: 10, width: 0.8, rank: 1 },
      { text: 'Bolts fire forwards and backwards.', cooldown: 0.34, damage: 11.5, range: 11, width: 0.8, rank: 1 },
      { text: 'Three bolts side by side, and every dash looses a ring of them.', cooldown: 0.34, damage: 9, range: 11, width: 0.65, rank: 3 },
    ],
  },
  sickle: {
    name: 'Wind Sickle', text: 'A huge swing at arm’s length. Hits hard, throws foes back, and fills your Surge faster.',
    evolve: { charm: 'leech', name: 'Harvest Gale' },
    surge: [{ name: 'Reap', text: 'You flash from foe to foe, cutting down five.' }, { name: 'Grim Harvest', text: 'You flash through ten foes, one after another.' }],
    levels: [
      { text: 'A huge swing at arm’s length. Hits hard, throws foes back, and fills your Surge faster.', cooldown: 0.75, damage: 6.5, range: 1.9, arc: 1.2 },
      { text: 'A longer, wider swing.', cooldown: 0.72, damage: 7.2, range: 2.3, arc: 1.5 },
      { text: 'Every swing cuts twice, there and back.', cooldown: 0.7, damage: 6, range: 2.4, arc: 1.6, twice: true },
      { text: 'Swings cut all the way round and send out crescents of wind.', cooldown: 0.66, damage: 6.6, range: 2.6, arc: 3.2, twice: true, waves: 3 },
    ],
  },
  nettle: {
    name: 'Nettle Seeds', text: 'Plants blooms behind you. They creep up on foes that come near, and burst.',
    evolve: { charm: 'slipstream', name: 'Wild Garden' },
    surge: [{ name: 'Overgrowth', text: 'Three rings of thorns burst up around you.' }, { name: 'Wild Wood', text: 'Thorns burst up everywhere, and leave a garden behind.' }],
    levels: [
      { text: 'Plants blooms behind you. They creep up on foes that come near, and burst.', cooldown: 0.42, damage: 7.2, radius: 1.5, max: 9 },
      { text: 'Bigger bursts that knock foes about.', cooldown: 0.38, damage: 8, radius: 1.8, max: 13 },
      { text: 'Plants two at a time.', cooldown: 0.4, damage: 7.8, radius: 1.8, max: 20, pair: true },
      { text: 'Every bloom that bursts seeds two more, which seek out foes.', cooldown: 0.42, damage: 7.2, radius: 1.9, max: 26, pair: true, reseed: 2 },
    ],
  },
  lens: {
    name: 'Sun Lens', text: 'A burning beam. Stand still and it runs hot: it burns up shots, and foes it fells burst into light.',
    evolve: { charm: 'keeneye', name: 'Noonday' },
    surge: [{ name: 'Solar Flare', text: 'A great beam sweeps all the way round you.' }, { name: 'Second Dawn', text: 'Four great beams wheel about you.' }],
    levels: [
      { text: 'A burning beam. Stand still and it runs hot: it burns up shots, and foes it fells burst into light.', damage: 1.15, range: 6.5, heat: 2.6, beams: 1 },
      { text: 'Longer, and it heats up faster.', damage: 1.4, range: 7.5, heat: 2.9, beams: 1 },
      { text: 'A second beam finds a second foe.', damage: 1.4, range: 7.5, heat: 3, beams: 2 },
      { text: 'Three beams that burn through everything in line and keep their heat as you move.', damage: 1.75, range: 9, heat: 3.2, beams: 3, pierce: true },
    ],
  },
  comet: {
    name: 'Comet Flail', text: 'A heavy star on a chain. Swing it with your own movement: faster hits harder.',
    evolve: { charm: 'secondwind', name: 'Falling Star' },
    surge: [{ name: 'Wrecking Ball', text: 'The star swings wide and wild all round you.' }, { name: 'Extinction', text: 'A mountain of a star falls on the thickest crowd.' }],
    levels: [
      { text: 'A heavy star on a chain. Swing it with your own movement: faster hits harder.', damage: 9, chain: 2.1, r: 0.5, count: 1 },
      { text: 'A longer chain and a bigger star.', damage: 10.5, chain: 2.6, r: 0.62, count: 1 },
      { text: 'Hard hits throw foes across the island.', damage: 12, chain: 2.8, r: 0.7, count: 1, fling: true },
      { text: 'Two burning stars. Hard hits blow up.', damage: 12, chain: 3, r: 0.75, count: 2, fling: true, burst: 1.6 },
    ],
  },
};

// Charms belong to families. Three different charms of one family wake its bonus.
export const FAMILIES = {
  ember: { name: 'Ember', color: '#ff7a2e', set: 'Your fires burn three times as hot.' },
  frost: { name: 'Frost', color: '#6fcfff', set: 'Slowed and frozen foes take 40% more damage.' },
  spark: { name: 'Spark', color: '#ffe04a', set: 'Charm lightning strikes twice, and stuns.' },
  gale: { name: 'Gale', color: '#5fe0c0', set: 'Dashes come back twice as fast.' },
  sky: { name: 'Sky', color: '#a7c8ff', set: 'Kills and perfect dodges refill your air.' },
  heart: { name: 'Heart', color: '#ff7f9c', set: 'Clearing an island heals a heart.' },
  fang: { name: 'Fang', color: '#e0503c', set: 'Lucky strikes hit for triple.' },
  hoard: { name: 'Hoard', color: '#ffc22e', set: 'Every mote is worth two.' },
  friend: { name: 'Friend', color: '#8fdc62', set: 'Your friends attack twice as fast.' },
  song: { name: 'Song', color: '#c58bff', set: 'You start each island with Surge half full.' },
};

// rarity: 'common' | 'rare' | 'legendary'. Charms are mostly found, not chosen, and the better ones turn
// up less. needs: a charm that must be held first. pack: the unlock that adds it to the pool.
export const CHARMS = {
  kindle: { name: 'Kindle', family: 'ember', rarity: 'common', max: 2, text: 'Your hits set foes burning.' },
  powder: { name: 'Powder Keg', family: 'ember', rarity: 'rare', max: 2, text: 'Foes you fell blow up and hurt the ones beside them.' },
  wildfire: { name: 'Wildfire', family: 'ember', rarity: 'rare', max: 1, needs: 'kindle', text: 'Burning foes set fire to others near them, and spread it when they fall.' },
  emberwake: { name: 'Ember Wake', family: 'ember', rarity: 'rare', max: 1, text: 'Dashing leaves a wall of fire behind you.' },
  secondsun: { name: 'Second Sun', family: 'ember', rarity: 'legendary', max: 1, pack: 'legends', text: 'A small sun circles you and burns whatever it touches.' },

  frostbite: { name: 'Frostbite', family: 'frost', rarity: 'common', max: 2, text: 'Your hits slow foes down.' },
  rime: { name: 'Rime', family: 'frost', rarity: 'rare', max: 1, needs: 'frostbite', text: 'Keep hitting a slowed foe and it freezes solid.' },
  shatter: { name: 'Shatter', family: 'frost', rarity: 'rare', max: 1, needs: 'frostbite', text: 'Slowed or frozen foes burst into flying ice when they fall.' },
  coldsnap: { name: 'Cold Snap', family: 'frost', rarity: 'rare', max: 1, text: 'A perfect dodge freezes every foe around you.' },
  midwinter: { name: 'Midwinter', family: 'frost', rarity: 'legendary', max: 1, pack: 'legends', text: 'Foes near you are always slowed, and enemy shots crawl.' },

  static: { name: 'Static', family: 'spark', rarity: 'common', max: 2, text: 'When hurt, shock the foes around you.' },
  conductor: { name: 'Conductor', family: 'spark', rarity: 'common', max: 2, text: 'Every eighth hit calls down lightning that leaps between foes.' },
  stormstep: { name: 'Storm Step', family: 'spark', rarity: 'rare', max: 1, text: 'Lightning follows your dash and strikes everyone near it.' },
  tempest: { name: 'Tempest', family: 'spark', rarity: 'legendary', max: 1, text: 'Every few seconds, lightning strikes three foes near you.' },

  tailwind: { name: 'Tailwind', family: 'gale', rarity: 'common', max: 2, text: 'Move 15% faster.' },
  secondwind: { name: 'Second Wind', family: 'gale', rarity: 'common', max: 2, text: 'Hold one more dash.' },
  slipstream: { name: 'Slipstream', family: 'gale', rarity: 'common', max: 2, text: 'Moving leaves a gust behind you that hurts.' },
  galestep: { name: 'Gale Step', family: 'gale', rarity: 'rare', max: 1, text: 'Dashing through foes hurts them and throws them twice as far.' },
  momentum: { name: 'Momentum', family: 'gale', rarity: 'rare', max: 1, text: 'Keep moving to build up to 60% more damage.' },
  afterimage: { name: 'Afterimage', family: 'gale', rarity: 'rare', max: 1, text: 'Dashing leaves a double. Foes go for it, then it blows up.' },

  wings: { name: 'Wings', family: 'sky', rarity: 'rare', max: 3, levels: ['Push into open sky to fly for 1.6 seconds.', 'Fly for 3.5 seconds.', 'Fly for as long as you like.'] },
  divebomb: { name: 'Dive Bomb', family: 'sky', rarity: 'rare', max: 1, needs: 'wings', text: 'Landing sends out a great shockwave.' },
  skyborn: { name: 'Skyborn', family: 'sky', rarity: 'rare', max: 1, needs: 'wings', text: 'Deal 50% more damage while flying.' },
  featherfall: { name: 'Feather Rain', family: 'sky', rarity: 'rare', max: 1, needs: 'wings', text: 'While you fly, sharp feathers rain on the foes below.' },

  stoutheart: { name: 'Stout Heart', family: 'heart', rarity: 'common', max: 3, text: 'One more heart, and heal one.' },
  leech: { name: 'Leech', family: 'heart', rarity: 'rare', max: 1, text: 'Heal a heart for every 20 foes you fell.' },
  aegis: { name: 'Aegis', family: 'heart', rarity: 'rare', max: 1, text: 'A bubble soaks up one hit on each island.' },
  mirror: { name: 'Mirror Coat', family: 'heart', rarity: 'rare', max: 1, text: 'Dash through shots to send them back. Foes that strike you are struck in turn.' },
  grace: { name: 'Grace', family: 'heart', rarity: 'rare', max: 1, text: 'Every fourth perfect dodge heals a heart.' },
  phoenix: { name: 'Phoenix Feather', family: 'heart', rarity: 'legendary', max: 1, text: 'Once, when your last heart goes, rise again with three.' },

  quickhands: { name: 'Quick Hands', family: 'fang', rarity: 'common', max: 2, text: 'Attack 20% more often.' },
  heavy: { name: 'Heavy Hitter', family: 'fang', rarity: 'common', max: 3, text: 'Deal 25% more damage.' },
  keeneye: { name: 'Keen Eye', family: 'fang', rarity: 'common', max: 2, text: '15% more chance to strike for double.' },
  echo: { name: 'Echo', family: 'fang', rarity: 'rare', max: 2, text: '20% chance an attack repeats at once.' },
  ricochet: { name: 'Ricochet', family: 'fang', rarity: 'rare', max: 1, text: 'Hits throw off a splinter that seeks another foe.' },
  berserk: { name: 'Last Stand', family: 'fang', rarity: 'rare', max: 1, text: 'With two hearts or fewer, hit 50% harder and 30% faster.' },
  glass: { name: 'Glass Feather', family: 'fang', rarity: 'rare', max: 1, text: 'Deal 50% more damage, but lose a heart.' },
  sunforged: { name: 'Sunforged', family: 'fang', rarity: 'legendary', max: 1, text: 'Deal 50% more damage and attack 30% more often.' },

  magnet: { name: 'Magnet', family: 'hoard', rarity: 'common', max: 1, text: 'Motes rush to you from far away, and give a little Surge.' },
  halo: { name: 'Mote Halo', family: 'hoard', rarity: 'rare', max: 1, pack: 'hoard', text: 'Your motes circle you and strike foes. More motes, more stars.' },
  purse: { name: 'Heavy Purse', family: 'hoard', rarity: 'rare', max: 1, pack: 'hoard', text: 'Deal 1% more damage for every 3 motes you carry, up to 50%.' },
  leaf: { name: 'Lucky Leaf', family: 'hoard', rarity: 'common', max: 1, pack: 'hoard', text: 'Finds are rarer, and foes drop chests more often.' },

  sprite: { name: 'Thistle Sprite', family: 'friend', rarity: 'rare', max: 2, pack: 'friends', text: 'A small friend floats beside you and shoots.' },
  pup: { name: 'Cloud Pup', family: 'friend', rarity: 'rare', max: 1, pack: 'friends', text: 'A pup made of cloud runs at foes and knocks them flat.' },
  hive: { name: 'Hive', family: 'friend', rarity: 'rare', max: 2, pack: 'friends', text: 'Foes you fell let out a bee that hunts down another.' },

  overcharge: { name: 'Overcharge', family: 'song', rarity: 'common', max: 2, text: 'Surge fills 30% faster.' },
  unshaken: { name: 'Unshaken', family: 'song', rarity: 'common', max: 1, text: 'Being hurt costs you far less flow, and flow drains slower.' },
  encore: { name: 'Encore', family: 'song', rarity: 'rare', max: 1, text: 'After a Surge, attack twice as fast for four seconds.' },
  crescendo: { name: 'Crescendo', family: 'song', rarity: 'legendary', max: 1, pack: 'legends', text: 'In a Gale or better, every attack echoes.' },
};

// How often each rarity turns up next to a common charm. `lucky` is for elites, bosses and their chests.
// scrap: motes for breaking a found one up.
export const RARITIES = {
  common: { name: 'Common', weight: 1, lucky: 0.8, price: 30, scrap: 12 },
  rare: { name: 'Rare', weight: 0.45, lucky: 1, price: 45, scrap: 20 },
  legendary: { name: 'Legendary', weight: 0.13, lucky: 0.5, price: 75, scrap: 40 },
};

// A shrine's bargains: power now, for a price that lasts the whole run.
export const BARGAINS = {
  brittle: { name: 'Brittle Bones', boon: 'Deal 60% more damage.', bane: 'Every hit costs two hearts.' },
  hunger: { name: 'The Hunger', boon: 'Take a legendary charm.', bane: 'Flow drains twice as fast.' },
  swarm: { name: 'The Swarm', boon: 'Take two rare charms.', bane: 'Every camp and wave is bigger.' },
  fever: { name: 'Fever', boon: 'Attack 40% faster.', bane: 'Foes move and strike 20% faster.' },
  dryspell: { name: 'Dry Spell', boon: 'Two more hearts, and heal in full.', bane: 'Foes never drop hearts, and feasts are dust.' },
  debt: { name: 'Old Debt', boon: 'Take 150 motes.', bane: 'Peddlers charge you double.' },
  thunder: { name: 'Thunder’s Ear', boon: 'Surge fills twice as fast.', bane: 'Lightning hunts you wherever you go.' },
};

// cost: share of a camp's budget. from: first depth (0 to 14) the creature appears at. sky: only there.
export const CREATURES = {
  mite: { name: 'Mite', text: 'Weak alone. Never alone.', hp: 4, r: 0.3, speed: 2.9, cost: 1, from: 0, flying: false },
  spitter: { name: 'Spitter', text: 'Keeps away and spits slow seeds.', hp: 9, r: 0.4, speed: 2, cost: 2.5, from: 0, flying: false },
  puff: { name: 'Powder Puff', text: 'Runs up and blows itself to bits, along with anyone near.', hp: 7, r: 0.38, speed: 3.3, cost: 2, from: 0, flying: false },
  ram: { name: 'Ram', text: 'Lines you up, then charges. It does not look out for cliffs.', hp: 16, r: 0.55, speed: 2.1, cost: 3, from: 1, flying: false },
  gull: { name: 'Gale Gull', text: 'Circles, then swoops.', hp: 8, r: 0.4, speed: 3.4, cost: 2, from: 1, flying: true },
  splitter: { name: 'Splitter', text: 'Bursts into two small ones.', hp: 11, r: 0.5, speed: 2, cost: 2.5, from: 2, flying: false },
  mole: { name: 'Burrower', text: 'Digs, and comes up right under you.', hp: 14, r: 0.45, speed: 3.2, cost: 3, from: 2, flying: false },
  lobber: { name: 'Lobber', text: 'Lobs a blast at where you stand.', hp: 11, r: 0.45, speed: 1.7, cost: 3, from: 3, flying: false },
  wisp: { name: 'Wisp', text: 'Blinks about and rings you with shots.', hp: 9, r: 0.35, speed: 1.4, cost: 3, from: 4, flying: true },
  shellback: { name: 'Shellback', text: 'Armoured in front. Get behind it.', hp: 20, r: 0.55, speed: 1.6, cost: 3.5, from: 5, flying: false },
  coil: { name: 'Coil', text: 'Throws an arc of lightning to its nearest twin. Do not stand between them.', hp: 13, r: 0.42, speed: 1.8, cost: 3, from: 5, flying: false, sky: 1 },
  drum: { name: 'Storm Drum', text: 'Hides at the back and beats the others into a frenzy. Fell it first.', hp: 15, r: 0.5, speed: 1.9, cost: 3, from: 5, flying: false, sky: 1 },
  shade: { name: 'Shade', text: 'Melts into the dark, and is behind you when it comes out.', hp: 12, r: 0.42, speed: 3.6, cost: 3, from: 10, flying: false, sky: 2 },
  gazer: { name: 'Gazer', text: 'Sweeps the dark with a burning stare. Dash through it.', hp: 18, r: 0.5, speed: 1.2, cost: 4, from: 10, flying: true, sky: 2 },
  splitling: { name: 'Splitling', text: 'Half a Splitter, twice as keen.', hp: 3, r: 0.28, speed: 3.2, cost: 1, from: 99, flying: false },
};

// keeper: rules a sky, one of two per sky. Others guard a lair (sky: which one).
export const BOSSES = {
  roc: { name: 'The Roc', text: 'It owns the Dawn Reach.', hp: 680, r: 1.2, speed: 3.2, flying: true, sky: 0, keeper: true },
  stag: { name: 'The Stag of Winds', text: 'Make it charge the stones.', hp: 760, r: 1.1, speed: 2.4, flying: false, sky: 0, keeper: true },
  thunderhead: { name: 'Thunderhead', text: 'A storm with a grudge.', hp: 9000, r: 1.3, speed: 1.8, flying: true, sky: 1, keeper: true },
  twins: { name: 'The Twin Bells', text: 'Stay out from between them.', hp: 5600, r: 0.95, speed: 2.1, flying: true, sky: 1, keeper: true, count: 2 },
  crown: { name: 'The Eclipse Crown', text: 'The last light goes out under it.', hp: 42000, r: 1.1, speed: 2.2, flying: true, sky: 2, keeper: true },
  moth: { name: 'The Pale Moth', text: 'It has eaten the moon.', hp: 38000, r: 1.2, speed: 2.6, flying: true, sky: 2, keeper: true },
  queen: { name: 'Mite Queen', text: 'And all her children.', hp: 340, r: 0.95, speed: 1.9, flying: false, sky: 0 },
  anvil: { name: 'The Anvil', text: 'When it jumps, be elsewhere.', hp: 2800, r: 0.9, speed: 2, flying: false, sky: 1 },
  wraith: { name: 'Lamp Wraith', text: 'It carries a light that is not for you.', hp: 9500, r: 0.9, speed: 2.4, flying: true, sky: 2 },
};

export const TWISTS = {
  swift: { name: 'Swift', text: 'Moves and strikes faster.' },
  splitting: { name: 'Teeming', text: 'Breaks into three when it falls.' },
  shielded: { name: 'Shielded', text: 'Break the shield first.' },
  bursting: { name: 'Bursting', text: 'Leaves a ring of shots behind.' },
  raging: { name: 'Raging', text: 'Faster and faster as it is hurt.' },
  charged: { name: 'Charged', text: 'Calls lightning down on you.' },
  dragging: { name: 'Dragging', text: 'Pulls you toward it.' },
};

export const SKIES = [
  { name: 'Dawn Reach', text: 'Warm light, and gusts that push.' },
  { name: 'Storm Belt', text: 'Lightning strikes friend and foe.' },
  { name: 'Night Crown', text: 'Your flow is your light.' },
];

export const ISLANDS_PER_SKY = 5;

// What kind of island a gate leads to. danger: 0 to 3, shown at the gate. weight: how often it is offered.
// from: first depth it can appear at. luck: the prize is drawn from the lucky shelf. reward: false when
// the island is its own reward.
export const ISLES = {
  camps: { name: 'Camps', text: 'Foes wait in camps. Pull one, or pull them all.', danger: 1, weight: 3, from: 0, reward: true },
  elite: { name: 'Elite', text: 'A harder fight. The elite carries a lucky chest.', danger: 2, weight: 1.6, from: 1, reward: true },
  ambush: { name: 'Ambush', text: 'They pour in from everywhere. Last until the wind turns.', danger: 2, weight: 1.6, from: 1, reward: true, luck: true },
  crumble: { name: 'Crumbling', text: 'The island is falling apart behind you. Grab what you can and run.', danger: 2, weight: 1.5, from: 1, reward: true },
  gauntlet: { name: 'Gauntlet', text: 'Beat the clock and a lucky charm is yours too.', danger: 1, weight: 1.4, from: 1, reward: true },
  trial: { name: 'Trial', text: 'The rules are different here. So is the prize.', danger: 2, weight: 1.4, from: 2, reward: true, luck: true },
  lair: { name: 'Lair', text: 'Something big lives here. Fell it and choose from its hoard.', danger: 3, weight: 1.2, from: 2, reward: false },
  vault: { name: 'Vault', text: 'Three chests. Every one you open wakes more traps.', danger: 2, weight: 1, from: 2, reward: false },
  shrine: { name: 'Shrine', text: 'No fight. A bargain, if you dare.', danger: 0, weight: 1, from: 1, reward: false },
  peddler: { name: 'Peddler', text: 'No fight. Spend your motes.', danger: 0, weight: 1.3, from: 1, reward: false },
  boss: { name: 'Keeper', text: 'The keeper of this sky.', danger: 3, weight: 0, from: 0, reward: false },
};

// What a trial island changes.
export const TRIALS = {
  frenzy: { name: 'Frenzy', text: 'Everything is faster. You too.' },
  dark: { name: 'Lights Out', text: 'You can only see what is near.' },
  updraft: { name: 'Updraft', text: 'Everyone flies, and nobody comes down.' },
  swarm: { name: 'Swarm', text: 'Only mites. Oh, so many mites.' },
  toss: { name: 'Featherweight', text: 'Foes weigh nothing. Every hit sends them flying.' },
  powder: { name: 'Powder Day', text: 'Whoever falls blows up. Stand back.' },
};

// What a gate promises for clearing the island. A charm gate also names the family it draws from.
export const REWARDS = {
  charm: { name: 'Charm', text: 'A charm from this family, as the wind decides.', weight: 4 },
  pick: { name: 'Choice', text: 'Pick one of three charms.', weight: 0.9 },
  hone: { name: 'Hone', text: 'Sharpen a weapon.', weight: 2.2 },
  arms: { name: 'Arms', text: 'Pick a weapon for your other hand.', weight: 1.2 },
  feast: { name: 'Feast', text: 'Heal two hearts and gather motes.', weight: 1 },
};

export const SHOP = {
  heart: { name: 'Warm Loaf', text: 'Heal two hearts.', price: 15 },
  hone: { name: 'Whetstone', text: 'Sharpen a weapon.', price: 40 },
  restock: { name: 'Shake the Cart', text: 'The peddler lays out new charms.', price: 10 },
};

// Feathers are banked from every run and spent here, for good. adds: weapons or charm packs that join
// the pool. perk: something every run (but not the Daily) starts with.
export const UNLOCKS = {
  sickle: { name: 'Wind Sickle', kind: 'weapon', text: WEAPONS.sickle.text, price: 25 },
  nettle: { name: 'Nettle Seeds', kind: 'weapon', text: WEAPONS.nettle.text, price: 35 },
  comet: { name: 'Comet Flail', kind: 'weapon', text: WEAPONS.comet.text, price: 40 },
  lens: { name: 'Sun Lens', kind: 'weapon', text: WEAPONS.lens.text, price: 25 },
  friends: { name: 'Friend charms', kind: 'pack', text: 'Thistle Sprite, Cloud Pup and Hive can be found.', price: 30 },
  hoard: { name: 'Hoard charms', kind: 'pack', text: 'Mote Halo, Heavy Purse and Lucky Leaf can be found.', price: 30 },
  legends: { name: 'Three legends', kind: 'pack', text: 'Second Sun, Midwinter and Crescendo can be found.', price: 50 },
  lunch: { name: 'Packed Lunch', kind: 'perk', text: 'Start each run with 30 motes.', price: 15 },
  reroll: { name: 'Second Thoughts', kind: 'perk', text: 'Once a run, draw a find again.', price: 20 },
  pocket: { name: 'Spare Pocket', kind: 'perk', text: 'Choose from four weapons at the start.', price: 20 },
  headstart: { name: 'Head Start', kind: 'perk', text: 'Start each run with Surge full.', price: 25 },
  reroll2: { name: 'Third Thoughts', kind: 'perk', text: 'Draw again twice more each run.', price: 45, needs: 'reroll' },
  keepsake: { name: 'Keepsake', kind: 'perk', text: 'Start each run by picking a charm.', price: 50 },
  scarf: { name: 'Thick Scarf', kind: 'perk', text: 'Start each run with one more heart.', price: 60 },
};

// Chosen before a run after the first win. Each tier adds its rule to all the ones before it.
export const HEADWINDS = [
  { name: 'Thick Hides', text: 'Foes have 25% more health.' },
  { name: 'Full Camps', text: 'Every camp and wave is bigger.' },
  { name: 'Quick Claws', text: 'Foes strike sooner.' },
  { name: 'Hard Times', text: 'Peddlers charge half as much again.' },
  { name: 'Two-Faced', text: 'Elites carry two twists.' },
  { name: 'Old Grudges', text: 'Keepers are tougher and quicker.' },
  { name: 'Restless', text: 'Flow drains half as fast again.' },
  { name: 'Bare Bones', text: 'Start with one heart fewer.' },
];

// One-time feats, each worth feathers. `done` reads a run's stats (see the engine's state.stats).
export const FEATS = {
  keeper: { name: 'First Light', text: 'Fell the keeper of the Dawn Reach.', pay: 10, done: (r) => r.bosses >= 1 },
  night: { name: 'Night Flight', text: 'Reach the Night Crown.', pay: 15, done: (r) => r.bosses >= 2 },
  won: { name: 'The Sky Is Yours', text: 'Win a run.', pay: 30, done: (r) => r.won },
  upwind: { name: 'Upwind', text: 'Win with a headwind.', pay: 30, done: (r) => r.won && r.tier >= 1 },
  gale: { name: 'Into the Gale', text: 'Win with four headwinds.', pay: 50, done: (r) => r.won && r.tier >= 4 },
  cyclone: { name: 'Cyclone', text: 'Fill your flow to the top.', pay: 10, done: (r) => r.flowPeak >= 100 },
  streak25: { name: 'Force of Nature', text: 'Fell 25 foes in one streak.', pay: 10, done: (r) => r.streakBest >= 25 },
  streak60: { name: 'The Sky Itself', text: 'Fell 60 foes in one streak.', pay: 25, done: (r) => r.streakBest >= 60 },
  dancer: { name: 'Cloud Dancer', text: 'Make 20 perfect dodges in a run.', pay: 10, done: (r) => r.perfects >= 20 },
  cliff: { name: 'Mind the Gap', text: 'Send 12 foes over the edge in a run.', pay: 10, done: (r) => r.shoves >= 12 },
  evolve: { name: 'New Shape', text: 'Evolve a weapon.', pay: 15, done: (r) => r.evolved >= 1 },
  evolve2: { name: 'Both Barrels', text: 'Evolve two weapons in one run.', pay: 30, done: (r) => r.evolved >= 2 },
  family: { name: 'Family Reunion', text: 'Wake a family bonus.', pay: 10, done: (r) => r.sets >= 1 },
  untouched: { name: 'Not a Scratch', text: 'Fell a keeper without being hurt.', pay: 25, done: (r) => r.untouched >= 1 },
  greed: { name: 'Sticky Fingers', text: 'Open all three chests in a vault.', pay: 10, done: (r) => r.vaults >= 1 },
  deal: { name: 'Bad Company', text: 'Strike three bargains in one run.', pay: 15, done: (r) => r.bargains >= 3 },
};
