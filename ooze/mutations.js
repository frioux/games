// The mutations a mould can pick up during a run: what they are called, what each rank does in
// words, and how many stars (over all levels) add one to the pool. The numbers behind the words are
// in engine.js. The order is the order of the unlock track.

export const MUTATIONS = {
  feelers: { name: 'Feelers', stars: 0, ranks: ['Small food nearby is drawn in to you.', 'Longer feelers, and they pull bigger food.'] },
  nozzle: { name: 'Tight nozzle', stars: 0, ranks: ['Squirts push harder and cost a third less.', 'Harder still, for less than half the slime.'] },
  hide: { name: 'Thick hide', stars: 0, ranks: ['Shrugs off one bite or prick, then regrows.', 'The hide grows back in half the time.'] },
  spring: { name: 'Coiled spring', stars: 0, ranks: ['Lunges cost half and come back sooner.', 'Lunges go further and come back at once if you catch something.'] },
  ferment: { name: 'Ferment', stars: 0, ranks: ['Every meal in a streak feeds you more than the last.', 'Streaks feed you twice as much again.'] },
  barbs: { name: 'Barbs', stars: 0, ranks: ['Lunge at anything too big, even a hunter: tear off a mouthful and leave it reeling.', 'Nearly twice the mouthful.'] },
  sticky: { name: 'Sticky slime', stars: 3, ranks: ['Whatever touches your droplets is gummed up for a while.', 'Gummed up for longer, and slower.'] },
  hotblood: { name: 'Hot blood', stars: 6, ranks: ['Shorter streaks start a frenzy.', 'Shorter still, and a frenzy lasts longer.'] },
  scent: { name: 'Moss scent', stars: 10, ranks: ['Creatures notice you later, prey and hunters alike.', 'They hardly notice you at all.'] },
  slipstream: { name: 'Slipstream', stars: 14, ranks: ['Every meal pushes you the way you are steering, for free.', 'A bigger push.'] },
  maw: { name: 'Second stomach', stars: 19, ranks: ['Absorb things as big as you are.', 'Absorb things a little bigger than you.'] },
  decoy: { name: 'Decoy', stars: 25, ranks: ['Your lunge leaves bait. A hunter that takes it falls asleep, and if near your size, is a meal.', 'Even one twice your size.'] },
  drops: { name: 'Daughter drops', stars: 32, ranks: ['Two droplets circle you and absorb small things for you.', 'A third droplet, and they reach further out.'] },
  bloom: { name: 'Spore burst', stars: 40, ranks: ['A big mouthful bursts into spores that stun creatures nearby.', 'A wider burst, from smaller mouthfuls.'] },
  homing: { name: 'Homesick slime', stars: 48, ranks: ['The droplets you squirt come back to you.'] },
  nose: { name: 'Golden nose', stars: 56, ranks: ['Golden treats turn up twice as often.', 'And each one also makes you a good deal bigger.'] },
};

export const ALL_MUTATIONS = Object.keys(MUTATIONS);

// What a player with this many stars can be offered.
export const poolFor = (stars) => ALL_MUTATIONS.filter((id) => MUTATIONS[id].stars <= stars);
