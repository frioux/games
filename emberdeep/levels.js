// Emberdeep: the hand-made Trials. Fixed loadouts, no boons, one new idea at a time.
//
// Legend: # wall  T torch  . floor  + door  L locked door  > stairs  ^ spikes  o pit  % cracked wall  @ start
// Mobs:   s slime  b bat  k skeleton  a archer  r ram  w wisp  p spark  m mimic
// Items:  * gem  h heart  $ key  c chest  P potion  B bomb  K knife  J blink  F frost

const TILES = { '#': 'wall', T: 'torch', '.': 'floor', '+': 'door', L: 'locked', '>': 'stairs', '^': 'spikes', o: 'pit', '%': 'cracked' };
const MOBS = { s: 'slime', b: 'bat', k: 'skeleton', a: 'archer', r: 'ram', w: 'wisp', p: 'spark', m: 'mimic' };
const ITEMS = { '*': 'gem', h: 'heart', $: 'key', c: 'chest', P: 'potion', B: 'bomb', K: 'knife', J: 'blink', F: 'frost' };

const TRIALS = [
  {
    name: 'First Light', par: 32, biome: 'crypt',
    tip: 'Step with your lantern. Gather every gem, then take the stairs.',
    map: [
      'TT#T#T#TT',
      '#*..#..>#',
      '#.#.#.#.#',
      '#.#...#.#',
      '#.#####.#',
      '#...*...#',
      '#.##.##.#',
      '#.#*..#.#',
      '#@..#..*#',
      '#########',
    ],
  },
  {
    name: 'Slime Alley', par: 48, biome: 'crypt',
    tip: 'Walk into a foe to strike it. Slimes only move every other turn.',
    map: [
      '#########',
      '#>..#..*#',
      '###.#.#s#',
      '#*s...#.#',
      '#.###.#.#',
      '#.#*..s.#',
      '#.#.###.#',
      '#..s..#.#',
      '#.###...#',
      '#@..#.#*#',
      '#########',
    ],
  },
  {
    name: 'Lock and Key', par: 59, biome: 'crypt',
    tip: 'Doors open as you walk in. Locked doors want a key.',
    map: [
      'TTTT#TTTT',
      '#>#*.*#*#',
      '#L#...#.#',
      '#.##+##.#',
      '#.......#',
      '###+#.###',
      '#*..#.+$#',
      '#...#.#.#',
      '#..k#.#*#',
      '#@..#...#',
      '#########',
    ],
  },
  {
    name: 'Teeth in the Floor', par: 46, biome: 'crypt',
    tip: 'Spikes rise every third turn. Count the beat, or wait it out.',
    map: [
      'TT#T#T#TT',
      '#*..#..>#',
      '#...#.###',
      '##^##.^.#',
      '#..^..#^#',
      '#.###.#.#',
      '#.^^^^..#',
      '###.###^#',
      '#*..#*..#',
      '#@..#####',
      '#########',
    ],
  },
  {
    name: 'Night Wings', par: 44, biome: 'cavern',
    tip: 'Bats flutter wherever they please, even over pits.',
    map: [
      '#########',
      '#*..b..>#',
      '#.#o#o#.#',
      '#..b....#',
      '#o#.#.#o#',
      '#*..o..*#',
      '#.#.b.#.#',
      '#...#...#',
      '##.###.##',
      '#*..@..*#',
      '#########',
    ],
  },
  {
    name: 'Line of Fire', par: 35, biome: 'crypt',
    tip: 'Archers aim, then shoot. Step off the red line — or let a friend stand in it.',
    map: [
      'TT#T#T#TT',
      '#*a...#>#',
      '#.###.#.#',
      '#.....#.#',
      '##.#.##.#',
      '#*.#...a#',
      '#.......#',
      '#.#.#.#.#',
      '#...s..*#',
      '#@..#...#',
      '#########',
    ],
  },
  {
    name: 'Thick Skull', par: 35, biome: 'crypt',
    tip: 'A ram charges in a straight line. Dodge, and let the wall do the work.',
    map: [
      'TT#T#T#TT',
      '#**...>.#',
      '####L####',
      '#...r...#',
      '#.#...#.#',
      '#.##.##.#',
      '#...#...#',
      '#$#...#.#',
      '#*..#..*#',
      '#...@...#',
      '#########',
    ],
  },
  {
    name: 'Short Fuse', par: 44, biome: 'cavern',
    tip: 'Only a blast breaks cracked stone. Sparks are very obliging.',
    map: [
      '#########',
      '#*..>..*#',
      '#.......#',
      '####%####',
      '#.......#',
      '#.#.p.#.#',
      '#.......#',
      '#p#...#p#',
      '#*.....*#',
      '#...@...#',
      '#########',
    ],
  },
  {
    name: 'Big Bang', par: 53, biome: 'cavern',
    tip: 'Bombs fly three tiles and burst wide. Stand well back.',
    loadout: { inv: { bomb: 4 } },
    map: [
      '#########',
      '#>..#..*#',
      '#...#...#',
      '##%###%##',
      '#.......#',
      '#.s.k.s.#',
      '#.......#',
      '###...###',
      '#*#...#*#',
      '#%..@..%#',
      '#########',
    ],
  },
  {
    name: 'Cutpurse', par: 44, biome: 'crypt',
    tip: 'A thrown knife strikes the first foe in its path.',
    loadout: { inv: { knife: 3 } },
    map: [
      'TT#T#T#TT',
      '#*a.#.>.#',
      '#oo.#..##',
      '#...#..a#',
      '#.#.#.oo#',
      '#.......#',
      '###.#.###',
      '#*..k..*#',
      '#.#.#.#.#',
      '#..*@...#',
      '#########',
    ],
  },
  {
    name: 'Leap of Faith', par: 18, biome: 'cavern',
    tip: 'A blink carries you up to four tiles, clean over pits.',
    loadout: { inv: { blink: 4 } },
    map: [
      '#########',
      '#*.oo.>.#',
      '#..oo...#',
      '#ooooooo#',
      '#...o..*#',
      '#.k.o...#',
      '#ooo.ooo#',
      '#*..o...#',
      '#..Jo.s.#',
      '#@..o..*#',
      '#########',
    ],
  },
  {
    name: 'Cold Snap', par: 53, biome: 'cavern',
    tip: 'Frost stops every foe you can see. Spend it when it counts.',
    loadout: { inv: { frost: 1 } },
    map: [
      'TT#T#T#TT',
      '#*.k>k.*#',
      '#..###..#',
      '#k.....k#',
      '###.#.###',
      '#...k...#',
      '#.##.##.#',
      '#.......#',
      '#*##F##*#',
      '#...@...#',
      '#########',
    ],
  },
  {
    name: 'Through the Walls', par: 76, biome: 'crypt',
    tip: 'Wisps drift through stone, but slowly. Strike them even inside a wall.',
    map: [
      'TTTT#TTTT',
      '#*.w#..>#',
      '###.#.###',
      '#w..#..*#',
      '#.#####.#',
      '#...*...#',
      '#.#####w#',
      '#*..#...#',
      '###.#.###',
      '#@..#..*#',
      '#########',
    ],
  },
  {
    name: 'Not a Chest', par: 40, biome: 'crypt',
    tip: 'Some chests bite. A mimic snaps where you stand, so step away.',
    loot: ['key', 'potion', 'bomb'],
    map: [
      'TT#T#T#TT',
      '#m..>..c#',
      '#.##L##.#',
      '#.##*##.#',
      '#.##.##.#',
      '#.......#',
      '#c##.##m#',
      '#..#.#..#',
      '#*.....*#',
      '#m..@..c#',
      '#########',
    ],
  },
  {
    name: 'Heart of the Deep', par: 68, biome: 'ember',
    tip: 'Everything you have learned, all at once. Good luck, little lantern.',
    loadout: { inv: { knife: 1 } },
    map: [
      'TT#T#T#TT',
      '#*.>#..*#',
      '#..###%.#',
      '#r......#',
      '##+###^##',
      '#a.#*#..#',
      '#..%.#p.#',
      '#.##$##o#',
      '#.k...#*#',
      '#@.B#...#',
      '#########',
    ],
  },
];

export const TRIAL_COUNT = TRIALS.length;

/** Trial `n` (1-based) as a level for createState. */
export function trialLevel(n) {
  const { map, loot = [], loadout, ...trial } = TRIALS[n - 1];
  const w = map[0].length;
  const level = { ...trial, seed: `trial${n}`, w, h: map.length, tiles: [], mobs: [], items: [], light: 12, loadout };
  let chests = 0;
  map.join('').split('').forEach((char, i) => {
    const at = { x: i % w, y: Math.floor(i / w) };
    if (char === '@') level.start = at;
    if (MOBS[char]) level.mobs.push({ kind: MOBS[char], ...at });
    if (ITEMS[char]) level.items.push({ kind: ITEMS[char], ...at, ...(char === 'c' && { loot: loot[chests++] }) });
    level.tiles.push(TILES[char] ?? 'floor');
  });
  return level;
}

/** Stars earned by a trial state: the stairs, every gem, and finishing within par. */
export function trialStars(state) {
  if (state.status !== 'floorDone') return 0;
  return 1 + (state.gemsGot === state.gemsTotal) + (state.turns <= state.par);
}
