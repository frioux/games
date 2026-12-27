// The worlds of Ooze, and the guide to writing one.
//
// =============================================================================================
// PACK AUTHOR'S GUIDE
// =============================================================================================
//
// A world is two files, and building one means overwriting just those two:
//
//   worlds/<id>.js       data: kinds of thing, and levels. The engine and the node tests import it,
//                        so it must not touch the DOM or any drawing code.
//   worlds/<id>.art.js   drawings: one per kind, the ground, and a little atmosphere. Only the page,
//                        the gallery and art.test.js import it.
//
// garden.js and garden.art.js are the worked example. index.js (this file) and art.js (beside it)
// already import every pack; a pack with `levels: []` is shown as "unexplored". A syntax error
// in any pack breaks the whole game, so keep your files parseable.
//
// ---------------------------------------------------------------------------------------------
// 1. <id>.js
//
//   import { food, timid, hunter, placid, hazard } from '../kinds.js';
//   export default { id: 'pond', name: 'The Pond', kinds: { ... }, levels: [ ... ] };
//
// SIZES. A radius r, in world units, is shown to the player as a diameter of r millimetres (so
// r 3000 reads "3.0 m"). Absorbing adds areas. The player can absorb what it is at least 1.15 times
// the radius of; a hunter that much bigger than the player can eat it. Everything (speeds, zoom,
// spawning) scales with radius, so a world at r 100000 plays like one at r 10. Your world's range
// of radii: start your first level near where the world before ends.
//
// KINDS. `{ kindId: food(...) }`. Ids must be unique across all worlds, and since packs are written
// apart, every id outside the garden is the world id followed by a capitalised name: pondNewt,
// skyCloud. (The id is never shown; `label` is.) The makers, all taking the radius range first and
// the words last (`label`, `plural`: lower case, as in "Eaten by a pike", "12 pond snails"):
//
//   food(minR, maxR, label, plural)     lies still
//   timid(minR, maxR, label, plural)    creature that flees a player able to absorb it
//   hunter(minR, maxR, label, plural)   creature that chases a player it can eat; absorbable once
//                                       the player outgrows it
//   placid(minR, maxR, label, plural)   creature that ambles, very slowly, and ignores everyone
//   hazard(minR, maxR, label, plural)   never moves and is never absorbed; knocking into it sprays
//                                       away 15% of the player's mass (at most once a second, never
//                                       below the starting size). Forgotten once the player is four
//                                       times its radius.
//   creature(temper, minR, maxR, speed, stroll, label, plural)   for other speeds. speed is flat out
//                                       in its own radii per second; stroll the share used idling.
//                                       timid is 3.45/0.2, hunter 2.2/0.25, placid 0.15/1. Faster
//                                       than these gets unfair quickly.
//
// A good ladder of kinds climbs without gaps: each about 1.3-1.8 times the size of the last, ranges
// touching or overlapping, maxR/minR about 1.3-2, with a mix of food and creatures, a hunter every
// two or three rungs, and hazards used sparingly. The garden has 17 plus one hazard; 10 to 18 suits.
// You may also put earlier worlds' kinds in a roster; only the garden's ids are safe to rely on,
// their sizes are the garden's, and they are drawn with the garden's art.
//
// LEVELS. The first is the world's main level: passing it opens the next world and this world's
// other levels. Three is the usual number.
//
//   {
//     id: 'pond-reeds',        // '<world id>-<slug>'; the key its records are saved under
//     name: 'Among the Reeds',
//     brief: 'One line, about a dozen words.',
//     start: 300,              // the player's radius at the start
//     time: 180,               // seconds; every level ends when this runs out, at the latest
//     roster: ['pondA', ...],  // every kind that may appear, each once
//     goal: { ... },           // one of those below
//     forbidden: ['pondB'],    // optional: these are spat out, at a price, and after three slips
//                              // absorbing another fails the level. Or a predicate
//                              // (kind, id) => boolean over the roster, e.g.
//                              // (k) => k.type === 'creature'. The view marks them. One that is
//                              // tiny beside the player slips by unharmed.
//     forbiddenText: '...',    // optional: replaces "Do not absorb: <plurals>." on the intro
//     rivals: [{ temper: 'greedy', size: 1, appetite: 0.7, name: 'Gob' }],
//                              // optional: other oozes. temper is greedy (goes for food), skittish
//                              // (keeps its distance) or bully (goes for the player); size is in
//                              // starting radii; appetite is the share of a meal it keeps; one
//                              // with no name is given one. All but temper may be left out.
//     boss: { kind, r },       // optional: one hunter, which arrives after a few seconds, never
//                              // loses the scent, and rests between hunts
//     manners: [5.5, 7],       // optional: seconds a boss hunts for, and rests for
//     spares: 1,               // optional: how many times the player grows back after being eaten
//     hunters: [0.03, 0.13],   // optional: share of new things that are hunters, at the start and
//                              // once the player has grown ten times (this is the default)
//     lean: 4,                 // optional: how strongly edible food leans small. Higher is slower
//                              // growth; this is the default
//     crowd: 1,                // optional: multiplies how many things there are
//     treats: 1,               // optional: multiplies how often golden treats turn up
//     mutations: false,        // optional: no mutations on this level
//   }
//
// GOALS. Being eaten with no spare left, or one forbidden thing too many, fails any level. For the first three the
// clock runs out and the count is taken; the rest end the moment they are met.
//
//   { type: 'size', r, gold, apex: 'kindId' }   or   { type: 'size', r, gold, top }
//     Passed if the radius at the end is at least r. Stars: r, gold, and third absorbing the apex
//     (which ends the level at once in triumph) or, with no apex, reaching radius top.
//     start < r < gold < top, or gold < 1.15 * the apex's minR (the radius needed to absorb the
//     smallest one). A few apexes are kept about once the player can absorb one. Make an apex a
//     hunter or food; it is usually the biggest thing in the roster.
//
//   { type: 'collect', kind: 'kindId', stars: [n1, n2, n3], stock: 24 }
//     Absorb as many of one kind as possible; n1 < n2 < n3, and n1 is the pass mark. The kind must
//     be absorbable at or soon after the start (start * 1.25 >= 1.15 * its minR). `stock`
//     (optional) is how many are kept about.
//
//   { type: 'frenzy', stars: [n1, n2, n3] }    Have that many frenzies.
//
//   In the next four, stars are seconds, s1 > s2 > s3: each one beaten is a star. `time` >= s1 is
//   the fail line; finishing between the two passes with no star.
//
//   { type: 'race', r, stars }        Reach radius r. With rivals, reach it before any of them.
//   { type: 'boss', stars }           Absorb the level's boss.
//   { type: 'rivals', stars }         Absorb every rival, or outlast the ones that are eaten.
//   { type: 'tidy', set: { kindId: n, ... }, stars }   Absorb so many of each; enough are kept about.
//
//   { type: 'thrift', r, stars: [n1, n2, n3] }
//     Reach radius r in at most n1 squirts; n1 > n2 > n3. There is no lunging. `time`
//     may be left out, for no limit.
//
// STARS are set from the autopilot, node ooze/pace.js <levelId> 16, and from the casual player in
// pilot.js, who is as clumsy as someone new. The first star is for the casual player; the third
// should be missed now and then even by the autopilot.
//
// HOW THE SPAWNER WORKS (all in player radii, from the roster only). About 235 things are kept
// within 43 radii. Of what appears: 18% specks (0.2-0.3), 20% things in the way (0.87-3.2),
// hunters 3% rising to 13% (1.15-3.2), hazards 4% if the roster has any (0.4-2.2), and the rest
// food worth having (0.3-0.65, leaning small). A kind appears where its own size range overlaps the
// band. If the player outgrows the roster, the largest kinds carry on appearing. All of that bends
// to how the player is doing: one who is growing fast finds smaller food and more hunters, one who
// is stuck the opposite, and now and then a whole patch of food.
//
// ---------------------------------------------------------------------------------------------
// 2. <id>.art.js
//
//   export default {
//     art: { kindId: { shape, colour, icon, lift, draw(c, o) }, ... },   // exactly the kinds of <id>.js
//     ground: { base, shadow, dust, mottle: [light, dark], layers: [[size, paint], ...] },
//     accent: '#54702f',                                   // optional: the heading on the contents page
//     ambience(c, { width, height, time, still }) {},      // optional
//     tiled: true,                                         // optional: the oozes are laid in tesserae
//   };
//
// Nothing in the file may touch the DOM, use Path2D or OffscreenCanvas, or draw at import: the tests
// run every drawing in node against a stand-in canvas (which also rejects NaN and negative radii).
//
// DRAWING A KIND. draw(c, o) paints around (0, 0) with radius 1, facing +x (heading 0). The canvas
// is already moved, turned and scaled, so draw in units of the radius; long tails, ears or legs may
// reach past 1. Seen from above. Leave the canvas as you found it (reset setLineDash; save/restore
// around transforms). The view draws shadows, rings, rims and badges: draw none yourself.
//
//   o.seed   the thing's id: choose its variation with pick(colours, o.seed) and hash(o.seed, n).
//            Never Math.random(), which would flicker.
//   o.t      seconds, for idle motion (blinking, swaying)
//   o.phase  gait in radians, advancing with the creature's speed: drive legs and wriggles with it
//   o.mood   'idle' | 'flee' | 'hunt': show a startled timid thing and a hunting hunter differently
//            (gape, raised wings, faster tail). Food and hazards are always 'idle'.
//   o.line   ink width in drawing units: use it for every outline, so ink stays even on screen
//   o.lx, o.ly   unit vector towards the light (high and to the left on screen), already corrected
//            for the thing's heading; shade() and shine() use it
//   o.look   the direction of the player relative to the heading; eye(c, x, y, r, prowl(o)) makes a
//            hunter's eyes follow while it hunts
//
//   shape    [centre x, half length, half width] of the body, in radii: the shadow, the rim of an
//            edible thing and the dot it becomes under about 9 px across are drawn from this
//   colour   '#rrggbb', the flat colour of that dot
//   icon     [fit, offset] for tallies and the field guide: the radius is drawn as size * fit pixels
//            (0.41 fills the square; less for long limbs) and the drawing is shifted offset radii
//            along +x (positive to make room for a tail)
//   lift     optional, default 1: multiplies the shadow's offset, for things that fly or stand tall
//
// THE PLATE STYLE: a hand-tinted natural history plate. Flat wash, one soft shade on the side away
// from the light, one small highlight, and a sepia ink line (INK, never black) that swells on one
// side (nib). Warm, slightly muted colours; two or three per kind, plus detail that reads at 30 px:
// a clear silhouette matters most, since the field guide shows unfound kinds as silhouettes. About
// 250 things may be on screen, so keep a drawing to some tens of paths: no gradients, shadowBlur,
// filters or text. Do not imitate the game's marks: red rings (danger), pale yellow rim (edible),
// dashed violet ring (forbidden), jagged amber collar (hazard), or slime-yellow blobs (the player).
//
// HELPERS, from '../paint.js' (read it, and garden.art.js for them in use):
//   TAU, INK, SHADE, SHINE, clamp(v, lo, hi), smooth(a, b, v), hash(seed, n), pick(list, seed)
//   oval(c, x, y, rx, ry, rot)          begin an ellipse path
//   dot(c, x, y, rx, ry, fill, rot)     filled ellipse, no ink
//   lumpy(c, x, y, rx, ry, wobble, seed, n)   begin an irregular round path
//   nib(c, width, colour)               ink the current path
//   inked(c, o, fill, weight, ink)      fill and ink the current path
//   wash(c, o, x, y, rx, ry, fill, rot, weight)   inked ellipse
//   shade(c, o, x, y, rx, ry, rot)      the soft crescent of shade over a round part
//   shine(c, o, x, y, rx, ry, fill)     the highlight on a round part
//   line(c, width, colour, x0, y0, x1, y1 [, x2, y2])   straight, or a curve with (x1, y1) as control
//   leg(c, width, colour, hx, hy, kx, ky, fx, fy)       hip, knee, foot
//   sixLegs(c, o, width, colour, spread, reach)         two walking tripods, driven by o.phase
//   eye(c, x, y, r, look, white), prowl(o)
//   cellRandom(ix, iy, layer, n), eachCell(box, size, spill, visit), blot, fillBlot   (ground)
//   fillCells(c, box, size, colour, visit)   (ground: for the finest layers, with thousands of grains)
//
// THE GROUND. `base` fills the screen; `shadow` (rgba) is the colour of things' shadows on it,
// `dust` the puff kicked up by knocks. `layers` are [cellSize, paint] in drawing order, largest
// first, and `mottle` two faint rgba washes added at each scale for you. paint(c, box, size) draws in
// world coordinates, cell by cell:
//     eachCell(box, size, spill, (ix, iy, x, y) => { const rand = (n) => cellRandom(ix, iy, 3, n); ... })
// where spill is how far, in cells, a drawing reaches beyond its own, and the layer number (0-9,
// one per layer) keeps the randomness of layers apart. Never use Math.random or time. The caller
// fades each layer with the zoom through globalAlpha, so do not set that yourself.
// The ground must read at every zoom your levels pass through. A layer of cell size L shows fully
// while the player's radius is between about L/40 and L/2, so: space sizes about 4 times apart, from
// about 4 times your smallest start radius up to at least 10 times your largest radius (the garden:
// 24, 96, 384, 1536, 6144 for radii 6 to 300). art.test.js checks that two layers always show.
// Keep it flat, pale and low in contrast, with no ink outlines or cast shadows, so that nothing in
// it looks like something to eat; give it recognisable features at each scale so growth is felt.
//
// AMBIENCE. Drawn over the world in screen pixels each frame (drifting pollen in the garden).
// Cheap and faint; with `still` true (reduced motion) do not move.
//
// ---------------------------------------------------------------------------------------------
// 3. CHECKING
//
//   node --test ooze/levels.test.js ooze/art.test.js        (from the repo root; npm test runs all)
//   node --test --test-name-pattern='[Pp]ond' ooze/levels.test.js ooze/art.test.js     one world
//   node ooze/pace.js pond-reeds 16       the autopilot plays a level: result, stars, and radius or
//                                         count every 30 s for each seed, then a summary
//   python3 -m http.server, then /ooze/gallery.html?world=pond   every kind at several sizes, moods,
//                                         marks and icons, and the ground at each zoom
//                                         (&only=kinds|moods|icons|ground, &kind=id, &still=1)
//   /ooze/?unlock                         play with every level open
//
// The tests require of a pack: ids as above; well-formed kinds; consistent goals; a roster with, at
// every radius from the start to the goal's furthest (top, or the apex; three times the start for
// collect), a meal between 0.3 and 0.87 radii and some kind bigger than the player; every level
// reachable; a drawing for every kind and none spare; the ground duty above; and that the autopilot
// (pilot.js), on seeds 1-8, earns at least one star on four or more and three stars on seven or fewer.
// The autopilot sees everything for 8 radii and never fumbles, so a person finds it harder than
// these numbers suggest. Growth snowballs once the player catches up with big food, and runs vary a
// great deal from seed to seed: set thresholds from pace.js, not by guesswork. To slow a level,
// raise lean or hunters or shorten time. Each run costs roughly a second of test time.

import garden from './garden.js';
import kitchen from './kitchen.js';
import pond from './pond.js';
import forest from './forest.js';
import farm from './farm.js';
import town from './town.js';
import coast from './coast.js';
import sky from './sky.js';
import mosaic from './mosaic.js';

// In the order they are played. A world marked `aside: true` stands apart from the rest: it opens
// with the first level of all, opens nothing itself, and the Long Ooze and the daily pass it by.
export const WORLDS = [garden, kitchen, pond, forest, farm, town, coast, sky, mosaic];
export const JOURNEY = WORLDS.filter((world) => !world.aside);

// Every level by its id, and the world each belongs to.
export const LEVELS = Object.fromEntries(WORLDS.flatMap((world) => world.levels.map((level) => [level.id, level])));
export const worldById = (id) => WORLDS.find((world) => world.id === id);
export const worldOf = (levelId) => WORLDS.find((world) => world.levels.some((level) => level.id === levelId));

// The radii a level is played across, from where it starts to the most its goal asks. `kinds` must
// hold the level's apex, if it has one.
export function sizeRange({ start, goal, boss }, kinds) {
  const most =
    goal.type === 'race' || goal.type === 'thrift' ? goal.r
    : goal.type === 'boss' ? boss.r * 1.15
    : goal.type === 'tidy' ? Math.max(...Object.keys(goal.set).map((kind) => kinds[kind].minR * 1.3))
    : goal.type !== 'size' ? start * 3
    : goal.apex ? kinds[goal.apex].minR * 1.15
    : goal.top;
  return [start, most];
}
