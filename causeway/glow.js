// The light each weapon gives. The Watch carries it, every shot takes some along, and it falls on whatever is
// near: the Murk, the lanterns, the lamps, the sea chest and its gate. Nothing here draws, and no rule depends on it.
//
// Places and lengths are the causeway's own units.
import { SQUAD_Y, WARDEN_Y, wardenX } from './engine.js';

const { sin, max, min, hypot } = Math;

/**
 *   rgb    its colour
 *   reach  how far the Watch's own light carries      power  how bright that is, close to
 *   flare  how much brighter a volley makes it
 *   shot   the same reach and power, for one shot in the air
 *   beat   how it wavers, about 1. It never flickers fast enough to be hard on the eyes
 */
export const GLOWS = {
  // A lantern flame: warm and nearly still.
  bow: { rgb: [255, 208, 110], reach: 74, power: 0.72, flare: 0.1, shot: { reach: 13, power: 0.3 }, beat: (t) => 1 + 0.05 * sin(t * 5) * sin(t * 3.1) },
  // Dim embers, thrown up bright and close by each blast.
  grape: { rgb: [255, 150, 70], reach: 62, power: 0.55, flare: 0.6, shot: { reach: 10, power: 0.24 }, beat: (t) => 1 + 0.08 * sin(t * 4.3) },
  // Cold steel: it hardly shows on the Watch, but each bolt lights a long way about it.
  harpoon: { rgb: [205, 232, 255], reach: 66, power: 0.52, flare: 0.25, shot: { reach: 22, power: 0.36 }, beat: () => 1 },
  // The widest, breathing slowly.
  rime: { rgb: [70, 190, 255], reach: 96, power: 0.85, flare: 0.05, shot: { reach: 15, power: 0.34 }, beat: (t) => 1 + 0.16 * sin(t * 1.6) },
  // A sputtering fuse, and a keg that lights its own way.
  keg: { rgb: [255, 112, 48], reach: 66, power: 0.66, flare: 0.35, shot: { reach: 20, power: 0.55 }, beat: (t) => 1 + 0.1 * sin(t * 7) * sin(t * 2.3) },
  // A charge that builds and lets go.
  storm: { rgb: [172, 108, 255], reach: 84, power: 0.8, flare: 0.45, shot: { reach: 16, power: 0.42 }, beat: (t) => 0.88 + 0.24 * ((t * 0.7) % 1) ** 2 * (1 - ((t * 0.7) % 1) ** 12) },
  // Low red fire, rolling. What it sets alight gives light too.
  pitch: { rgb: [255, 70, 36], reach: 72, power: 0.8, flare: 0.1, shot: { reach: 14, power: 0.38 }, beat: (t) => 1 + 0.13 * sin(t * 2.7) * sin(t * 1.9 + 1) },
};
/** What goes off gives this light, whatever set it off. */
export const BLAST = [255, 170, 90];
export const rgbOf = (id) => GLOWS[id]?.rgb ?? BLAST;

const MOST_FIRES = 24; // burning foes that give light, at once
const SIDEARM = 0.6; // of the brightness it would have as the Watch's first weapon

/** How brightly a weapon's light burns, from its last volley (flare, 1 falling to 0) and the time. Held still, it only burns. */
export function burning(id, time, flare = 0, still = false) {
  return still ? 1 : GLOWS[id].beat(time) + GLOWS[id].flare * flare;
}

/** The weapons the Watch carries, as [id, share of the light]. */
export const carried = (game) => (game.sidearm && game.sidearm.id !== game.weapon ? [[game.weapon, 1], [game.sidearm.id, SIDEARM]] : [[game.weapon, 1]]);

/**
 * Every light there is just now: [{ id, x, y, reach, power }].
 * flares says how lately each weapon fired; flashes are lights that came and will go.
 */
export function lightsIn(game, { time = 0, flares = {}, flashes = [], still = false } = {}) {
  const lights = flashes.map((flash) => ({ ...flash, power: flash.power * (flash.life / flash.max) }));
  if (game.squad.n > 0) {
    for (const [id, share] of carried(game)) {
      const { reach, power } = GLOWS[id];
      lights.push({ id, x: game.squad.x, y: SQUAD_Y, reach, power: power * share * burning(id, time, flares[id], still) });
    }
  }
  for (let i = 0; i < game.wardens; i++) lights.push({ id: game.weapon, x: wardenX(game, i), y: WARDEN_Y, reach: 26, power: 0.4 });
  for (const shot of game.shots) lights.push({ id: shot.w, x: shot.x, y: shot.y, ...GLOWS[shot.w].shot });
  let fires = 0;
  for (const foe of game.foes) {
    if (!(foe.burnT > 0)) continue;
    lights.push({ id: 'pitch', x: foe.x, y: foe.y, reach: 12, power: 0.35 * min(1, foe.burnT) });
    if (++fires === MOST_FIRES) break;
  }
  return lights;
}

/** What falls on a spot, colour by colour: [{ id, power, lean }], where lean is the side it comes from, -1 (left) to 1. */
export function falling(lights, x, y) {
  const found = [];
  for (const light of lights) {
    const dy = light.y - y;
    if (dy > light.reach || -dy > light.reach) continue;
    const dx = light.x - x;
    const far = hypot(dx, dy);
    if (far >= light.reach) continue;
    const power = light.power * (1 - far / light.reach) ** 1.2;
    let sum = found.find((each) => each.id === light.id);
    if (!sum) found.push((sum = { id: light.id, power: 0, lean: 0 }));
    sum.power += power;
    sum.lean += power * (dx / max(far, 4)); // something right on top of it lights it from the front
  }
  for (const sum of found) {
    if (sum.power > 0) sum.lean /= sum.power;
    sum.power = min(1, sum.power);
  }
  return found;
}
