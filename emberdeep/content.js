// Emberdeep: what there is in the deep. Names, words and numbers only; the rules live in engine.js.

export const ITEMS = {
  potion: { name: 'Potion', text: 'Heal 3 hearts.', price: 7 },
  bomb: { name: 'Bomb', text: 'Throw it 3 tiles. The blast hurts for 2 and shoves outward.', price: 6 },
  knife: { name: 'Knife', text: 'Hits the first foe in a line for 2.', price: 4 },
  blink: { name: 'Blink scroll', text: 'Jump up to 4 tiles, over pits and foes.', price: 5 },
  frost: { name: 'Frost', text: 'Freeze every foe in sight for 3 turns. Frozen foes slide when hit.', price: 6 },
};

// Skills cost ember. `aim` skills want a direction. `plus` is the tempered version.
export const SKILLS = {
  heave: { name: 'Heave', cost: 1, aim: true, text: 'Hurl the foe in front of you up to 4 tiles.', plus: 'Hits for 1 more, and crashes hurt for 1 more.' },
  dash: { name: 'Dash', cost: 2, aim: true, text: 'Rush 3 tiles, through foes and over pits, striking each foe for 2.', plus: 'Rushes 5 tiles and strikes for 3.' },
  bolt: { name: 'Cinder Bolt', cost: 2, aim: true, text: 'A line of flame 4 tiles long. Hits for 1, and everything in it burns.', plus: 'Reaches 7 tiles and hits for 2.' },
  flare: { name: 'Flare', cost: 2, aim: false, text: 'Stun every foe within 2 tiles for 2 turns.', plus: 'Reaches 3 tiles and hits for 1.' },
  hook: { name: 'Hook', cost: 2, aim: true, text: 'Drag the first foe in a line right up to you and stun it for a turn.', plus: 'Also hits for 1.' },
  swap: { name: 'Swap', cost: 1, aim: true, text: 'Trade places with the first foe in a line. It takes what was meant for you.', plus: 'It also lands stunned for 2 turns.' },
  whirl: { name: 'Whirl', cost: 2, aim: false, text: 'Hit all 8 tiles around you for 2 and shove everyone 2 tiles.', plus: 'Hits for 3 and shoves 4 tiles.' },
  lure: { name: 'Lure', cost: 2, aim: true, text: 'Set down a false lantern. Foes go for it for 4 turns.', plus: 'It blows up when it breaks or burns out.' },
};

// Heroes differ from the first turn: a skill, a kit and a knack.
export const HEROES = {
  keeper: { name: 'The Keeper', skill: 'heave', hp: 6, inv: { potion: 1 }, gems: 0, knack: 'Foes you drive into something are hurt for 1 more.', how: '' },
  wick: { name: 'Wick', skill: 'dash', hp: 5, inv: { knife: 2 }, gems: 0, knack: 'Every kill by your own hand is a free step, with no limit.', how: 'Reach floor 4.' },
  ash: { name: 'Ash', skill: 'bolt', hp: 4, inv: { bomb: 1 }, gems: 0, knack: 'Fire cannot hurt you, and burning foes burn for 1 more.', how: 'Burn 25 foes to death.' },
  magpie: { name: 'Magpie', skill: 'swap', hp: 5, inv: { blink: 1 }, gems: 12, knack: 'Every kill pays 1 more gem.', how: 'Hold 40 gems at once.' },
  hollow: { name: 'The Hollow', skill: 'lure', hp: 4, inv: { frost: 2 }, gems: 0, knack: 'Starts with a rare boon and a curse.', how: 'Bring down a ruler of the deep on floor 9.' },
};

// Families say what a boon plays well with. rarity: 1 common, 2 uncommon, 3 rare, 0 cursed.
// `price`: must first be bought on the Shelf before it can turn up in a Descent. `max`: how many can stack.
export const FAMILIES = {
  shove: 'Shove', fire: 'Fire', bomb: 'Bombs', knife: 'Knives', ember: 'Ember', speed: 'Speed', greed: 'Greed', guard: 'Guard', curse: 'Cursed',
};
export const BOONS = {
  boots: { name: 'Heavy Boots', fam: 'shove', rarity: 1, text: 'Your blows shove foes 2 tiles.' },
  crusher: { name: 'Crusher', fam: 'shove', rarity: 1, max: 2, text: 'Foes that crash into something take 1 more.' },
  aftershock: { name: 'Aftershock', fam: 'shove', rarity: 1, text: 'Foes that crash are stunned for a turn.' },
  longfall: { name: 'Long Fall', fam: 'shove', rarity: 1, text: 'Dropping a foe down a pit pays 2 more gems and 1 more ember.' },
  hothands: { name: 'Hot Hands', fam: 'shove', rarity: 2, text: 'Foes you shove catch fire.' },
  domino: { name: 'Dominoes', fam: 'shove', rarity: 2, price: 30, text: 'A foe crashed into is shoved along too.' },
  spread: { name: 'Wildfire', fam: 'fire', rarity: 2, text: 'Burning foes set light to foes beside them.' },
  bellows: { name: 'Bellows', fam: 'fire', rarity: 2, text: 'Burning hurts for 1 more.' },
  salamander: { name: 'Salamander Skin', fam: 'fire', rarity: 1, text: 'Fire cannot hurt you. Stepping into it gives 1 ember.' },
  tinder: { name: 'Tinder Touch', fam: 'fire', rarity: 1, text: 'Every third blow you land sets the foe alight.' },
  pyre: { name: 'Funeral Pyre', fam: 'fire', rarity: 3, price: 40, text: 'Foes that die burning burst into flame all around, but never under you.' },
  bombbag: { name: 'Bomb Satchel', fam: 'bomb', rarity: 1, text: 'A free bomb now and on every new floor.' },
  slowburn: { name: 'Slow Burn', fam: 'bomb', rarity: 2, text: 'Blasts light every foe they hit and leave fire behind, but never under you.' },
  blastcoat: { name: 'Blast Coat', fam: 'bomb', rarity: 2, text: 'Blasts cannot hurt you, and hurt foes for 1 more.' },
  powder: { name: 'Powder Heart', fam: 'bomb', rarity: 3, price: 50, text: 'Every third foe you fell blows up.' },
  belt: { name: 'Knife Belt', fam: 'knife', rarity: 1, text: '2 free knives now and on every new floor.' },
  homing: { name: 'Homing Knives', fam: 'knife', rarity: 2, text: 'A knife that kills comes back.' },
  skewer: { name: 'Skewer', fam: 'knife', rarity: 2, price: 25, text: 'Knives fly through every foe in the line.' },
  hardthrow: { name: 'Hard Throw', fam: 'knife', rarity: 1, text: 'Knives shove what they hit 2 tiles.' },
  deepwick: { name: 'Deep Wick', fam: 'ember', rarity: 1, max: 2, text: 'Hold 2 more ember, and fill up now.' },
  slowmatch: { name: 'Slow Match', fam: 'ember', rarity: 2, text: 'Hold 1 more ember, and start every floor with a full lantern.' },
  thrift: { name: 'Thrift', fam: 'ember', rarity: 3, text: 'Every other skill is free.' },
  brand: { name: 'Branding Light', fam: 'ember', rarity: 2, text: 'Your skills hurt for 1 more.' },
  showman: { name: 'Showman', fam: 'ember', rarity: 2, price: 30, text: 'Every kill in a chain of 3 or more gives 1 more ember.' },
  quick: { name: 'Quickstep', fam: 'speed', rarity: 2, text: 'Every 5th turn, the world stands still.' },
  unbroken: { name: 'Unbroken', fam: 'speed', rarity: 3, price: 40, text: 'The free step after a kill has no limit.' },
  lunge: { name: 'Lunge', fam: 'speed', rarity: 1, text: 'Step toward a foe 2 tiles ahead to strike it too.' },
  cleave: { name: 'Wide Swing', fam: 'speed', rarity: 2, text: 'Your blows hit and shove every foe beside you.' },
  trail: { name: 'Burning Trail', fam: 'speed', rarity: 2, price: 25, text: 'Free steps and dashes leave fire behind you.' },
  gilded: { name: 'Gilded', fam: 'greed', rarity: 1, text: 'Kills in a chain of 2 or more pay 1 more gem.' },
  goldedge: { name: 'Golden Edge', fam: 'greed', rarity: 2, text: 'Your blows hurt for 1 more while you hold 20 gems.' },
  blood: { name: 'Blood Money', fam: 'greed', rarity: 3, price: 40, text: 'A blow that would hurt you costs 15 gems instead, if you have them.' },
  haggle: { name: 'Haggler', fam: 'greed', rarity: 1, text: 'Everything for sale costs a third less.' },
  hearty: { name: 'Stout Heart', fam: 'guard', rarity: 1, max: 3, text: '1 more heart, and heal 2.' },
  edge: { name: 'Whetted Ember', fam: 'guard', rarity: 3, max: 2, text: 'Your blows hurt for 1 more.' },
  thorns: { name: 'Briar Cloak', fam: 'guard', rarity: 1, text: 'Anything that strikes you up close takes 2.' },
  aegis: { name: 'Glass Ward', fam: 'guard', rarity: 2, text: 'Block the first hit on every floor.' },
  leech: { name: 'Moth Feast', fam: 'guard', rarity: 3, text: 'Heal 1 for every 6 foes you fell.' },
  phoenix: { name: 'Phoenix Ash', fam: 'guard', rarity: 3, text: 'Rise once from death with 3 hearts, in a ring of fire.' },
  glass: { name: 'Glass Flame', fam: 'curse', rarity: 0, text: 'Your blows hurt for 2 more. You can never have more than 3 hearts.' },
  hunger: { name: 'Red Hunger', fam: 'curse', rarity: 0, text: 'Heal 1 for every 3 foes you fell. Nothing else heals you.' },
  greedy: { name: 'Greedy Fire', fam: 'curse', rarity: 0, text: 'Kills pay double. Two more foes on every floor but the rulers’.' },
  pact: { name: 'Dark Pact', fam: 'curse', rarity: 0, text: 'Gain 1 ember every turn until the floor is clear. Lose 1 heart at the start of every floor, unless it is your last.' },
};

// hp; `heavy`: only shoved while stunned; `fly`: crosses pits, fire and spikes; `cost`: weight in a floor's budget.
export const FOES = {
  slime: { name: 'Slime', hp: 2, cost: 1, text: 'Slow and simple. Good for throwing at others.' },
  bat: { name: 'Bat', hp: 1, cost: 1, fly: true, text: 'Flutters where it likes, even over pits, then bites.' },
  skeleton: { name: 'Skeleton', hp: 2, cost: 1.5, text: 'Marches up and strikes the tile in front of it.' },
  archer: { name: 'Archer', hp: 2, cost: 2, text: 'Aims down a line, then fires. The arrow hits whoever comes first.' },
  ram: { name: 'Ram', hp: 3, cost: 2, text: 'Charges in a straight line and bowls over anyone in the way. A wall stuns it.' },
  wisp: { name: 'Wisp', hp: 2, cost: 1.5, fly: true, text: 'Drifts through walls. Its touch also snuffs an ember.' },
  spark: { name: 'Spark', hp: 2, cost: 1.5, text: 'Lights its own fuse beside you. Shove it back at its friends.' },
  mimic: { name: 'Mimic', hp: 4, cost: 2, text: 'Not a chest. Bites hard, pays well.' },
  shield: { name: 'Shieldbearer', hp: 2, cost: 2, text: 'Blows from the front only shove it. Get behind it, or drive it into something.' },
  mole: { name: 'Burrower', hp: 3, cost: 2, text: 'Digs, then bursts up under your feet. Be somewhere else, and let a foe stand there.' },
  beetle: { name: 'Oil Beetle', hp: 3, cost: 1.5, text: 'Dribbles oil wherever it walks. Oil and fire do the rest.' },
  imp: { name: 'Cinder Imp', hp: 2, cost: 2, text: 'Lobs fire at where you stand. The flames stay a while.' },
  hexer: { name: 'Hexer', hp: 2, cost: 2, text: 'Wards its friends against the next blow. Deal with it first.' },
  bonecaller: { name: 'Bonecaller', hp: 3, cost: 2.5, text: 'Raises bones from a marked tile. Stand on the mark and nothing comes.' },
  bones: { name: 'Bones', hp: 1, cost: 0.5, text: 'Raised in a hurry. Falls apart just as fast.' },
  brute: { name: 'Cave Brute', hp: 5, cost: 3, heavy: true, text: 'Too heavy to shove unless stunned. Its wide swing sends foes flying too.' },
  queen: { name: 'Mother Slime', hp: 13, cost: 0, heavy: true, boss: true, text: 'Leaps and lands on her own children. Every wound sheds another.' },
  slimelet: { name: 'Slimelet', hp: 1, cost: 0.5, text: 'Small, sticky and in the way.' },
  gaoler: { name: 'The Gaoler', hp: 10, cost: 0, heavy: true, boss: true, text: 'His chain drags in whoever it catches. A chain in a pillar holds him fast.' },
  king: { name: 'The Cinder King', hp: 36, cost: 0, heavy: true, boss: true, text: 'Slams in patterns, then has to catch his breath. That is when he can be shoved.' },
  moth: { name: 'The Dusk Moth', hp: 40, cost: 0, heavy: true, boss: true, fly: true, text: 'Her wings blow everyone about, her own brood included. A dive into a pillar stuns her.' },
};

export const AFFIXES = {
  swift: { name: 'Swift', text: 'Moves twice.' },
  burning: { name: 'Burning', text: 'Fire cannot hurt it, and it leaves flames as it walks.' },
  warded: { name: 'Warded', text: 'Shrugs off a blow every 3 turns.' },
  volatile: { name: 'Volatile', text: 'Blows up when it dies.' },
  stout: { name: 'Stout', text: '3 more health and too heavy to shove.' },
};

// What waits behind an exit, before the next floor.
export const GATES = {
  market: { name: 'Market', text: 'Spend your gems.' },
  hearth: { name: 'Hearth', text: 'Rest, or build up the fire.' },
  forge: { name: 'Forge', text: 'Learn a skill or temper one.' },
  altar: { name: 'Altar', text: 'Pay in blood.' },
  vault: { name: 'Vault', text: 'Four chests. One bites.' },
  skull: { name: 'Champions', text: 'A harder fight for a rare boon.' },
};

export const TWISTS = {
  dark: { name: 'Pitch dark', text: 'Your lantern only reaches 3 tiles.' },
  powder: { name: 'Powder store', text: 'Barrels everywhere.' },
  slick: { name: 'Slick', text: 'Oil everywhere.' },
  gilded: { name: 'Gilded', text: 'Every kill pays 1 more gem.' },
  swarm: { name: 'Swarm', text: 'Small foes, and lots of them.' },
};

// Harder tiers, opened one by one by winning. Each keeps the ones before it.
export const TIERS = [
  { name: 'The Deep', text: 'The way it was dug.' },
  { name: 'Crowded', text: 'Two more foes on every floor but the rulers’.' },
  { name: 'Champions', text: 'An elite on every floor from the third, but for the rulers’.' },
  { name: 'Lean', text: 'Prices are half as high again, and hearths heal 1 less.' },
  { name: 'Hard Rulers', text: 'Bosses have half as much health again.' },
  { name: 'Last Light', text: 'One heart fewer, and every foe is awake from the start.' },
];

// What to carry down on top of the hero's kit. The first is free; the rest are bought on the Shelf.
export const KEEPSAKES = {
  none: { name: 'Nothing', text: 'Travel light.', price: 0, icon: 'hero' },
  purse: { name: 'Coin Purse', text: 'Start with 10 gems.', price: 15, icon: 'gem', gems: 10 },
  flask: { name: 'Spare Flask', text: 'Start with 1 more potion.', price: 20, icon: 'potion', inv: { potion: 1 } },
  pouch: { name: 'Powder Pouch', text: 'Start with 2 more bombs.', price: 25, icon: 'bomb', inv: { bomb: 2 } },
  roll: { name: 'Knife Roll', text: 'Start with 3 more knives.', price: 25, icon: 'knife', inv: { knife: 3 } },
  coal: { name: 'Live Coal', text: 'Start with a full lantern that holds 1 more ember.', price: 35, icon: 'ember', maxEmber: 1 },
  charm: { name: 'Old Charm', text: 'Your first boon choice is rare.', price: 50, icon: 'shrine', charm: true },
};
