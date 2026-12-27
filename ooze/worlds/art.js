// The drawing half of every world. Only the page and the gallery import this.
import garden from './garden.art.js';
import kitchen from './kitchen.art.js';
import pond from './pond.art.js';
import forest from './forest.art.js';
import farm from './farm.art.js';
import town from './town.art.js';
import coast from './coast.art.js';
import sky from './sky.art.js';
import mosaic from './mosaic.art.js';

export const THEMES = { garden, kitchen, pond, forest, farm, town, coast, sky, mosaic };

// Kind ids are unique across worlds, so a level may borrow from an earlier world and find its art.
export const ART = Object.assign({}, ...Object.values(THEMES).map((theme) => theme.art));
