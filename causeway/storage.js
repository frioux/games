// Everything persisted lives under one localStorage key. Missing, blocked or corrupt storage is ignored.
import {
  WEAPONS, WEAPON_IDS, META, WORKS, FOES, BOSSES, NIGHT_SHARE, NIGHT_HOURS,
  metaCost, workCost, emberGain, flameOf,
} from './content.js';
import { marchTo, stagesWorth, unpick } from './engine.js';

const KEY = 'causeway.v2';
const KINDS = [...Object.keys(FOES), ...BOSSES.map((boss) => boss.id)];
const zeroes = (table) => Object.fromEntries(Object.keys(table).map((id) => [id, 0]));

const data = {
  muted: false,
  speed: 1, // how fast the game runs, as the player set it
  pearls: 0,
  tide: 0, // pearls gathered since the beacon was last rekindled, spent or not
  meta: zeroes(META), // the armoury, which a rekindling empties
  embers: 0, // to spend
  beacon: 0, // every ember ever won: this is what makes the Watch larger
  rekindled: 0, // how many times
  works: zeroes(WORKS),
  owned: ['bow'],
  weapon: 'bow',
  march: true, // whether to start past the stages that gave no trouble
  skip: 1, // the stage a march starts on
  pace: 0, // pearls a second on the last run
  left: 0, // when the game was last put down, in milliseconds
  life: { bestStage: 0, bosses: 0, vaults: 0, peak: 0, kills: 0, runs: 0, pearls: 0 },
  seen: {},
};

/** How fast the game can be made to run. */
export const SPEEDS = [0.25, 0.5, 1, 2, 4, 8, 16];

const amount = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
const count = (n) => Math.floor(amount(n));

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  // The game before the beacon kept its own save. Only the sound setting carries over.
  data.muted = (saved ?? JSON.parse(localStorage.getItem('causeway.v1')))?.muted === true;
  if (SPEEDS.includes(saved?.speed)) data.speed = saved.speed;
  for (const id of ['pearls', 'tide', 'embers', 'beacon', 'rekindled', 'left']) data[id] = count(saved?.[id]);
  data.pace = amount(saved?.pace);
  data.skip = Math.max(1, count(saved?.skip));
  data.march = saved?.march !== false;
  for (const id of Object.keys(META)) data.meta[id] = Math.min(META[id].max ?? Infinity, count(saved?.meta?.[id]));
  for (const id of Object.keys(WORKS)) data.works[id] = Math.min(WORKS[id].max ?? Infinity, count(saved?.works?.[id]));
  for (const id of Object.keys(data.life)) data.life[id] = count(saved?.life?.[id]);
  for (const kind of KINDS) if (saved?.seen?.[kind] === true) data.seen[kind] = true;
  for (const id of WEAPON_IDS) if (saved?.owned?.includes?.(id) && !data.owned.includes(id)) data.owned.push(id);
  if (data.owned.includes(saved?.weapon)) data.weapon = saved.weapon;
} catch {
  // Unreadable storage: start fresh.
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked: progress lasts for this visit only.
  }
}

// A run in progress is kept apart from the rest, so that a page the browser reloads or throws away
// (phones do both to a tab that is out of sight, or short of memory) picks up where it was.
const RUN_KEY = 'causeway.run.v1';

/** Keeps the run being played. */
export function keepRun(game) {
  try {
    // The boss is one of the foes: keep which, not a second copy.
    localStorage.setItem(RUN_KEY, JSON.stringify({ ...game, events: [], boss: game.boss ? game.boss.id : null }));
  } catch {
    // Storage full or blocked: the run lasts only as long as the page.
  }
}

export function dropRun() {
  try {
    localStorage.removeItem(RUN_KEY);
  } catch {
    // Nothing kept, then.
  }
}

/** The run that was being played when the page went away, or null. */
export function keptRun() {
  try {
    const game = JSON.parse(localStorage.getItem(RUN_KEY));
    const sound = game && WEAPONS[game.weapon] && Number.isFinite(game.squad?.n) && game.squad.n > 0
      && Number.isFinite(game.coins) && Number.isFinite(game.stage) && game.mods && game.taken
      && Array.isArray(game.foes) && Array.isArray(game.shots) && Array.isArray(game.tiles)
      && (game.phase === 'fight' || (game.phase === 'pick' && Array.isArray(game.cards)));
    if (!sound) return null;
    game.boss = game.foes.find((foe) => foe.id === game.boss) ?? null;
    game.events = [];
    if (game.phase === 'pick') unpick(game);
    return game;
  } catch {
    return null;
  }
}

export const isMuted = () => data.muted;
export function toggleMuted() {
  data.muted = !data.muted;
  save();
}

export const speed = () => data.speed;
/** Steps the speed up or down the list, stopping at either end. */
export function stepSpeed(by) {
  data.speed = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, SPEEDS.indexOf(data.speed) + by))];
  save();
}
export function setSpeed(value) {
  if (!SPEEDS.includes(value)) return;
  data.speed = value;
  save();
}

export const pearls = () => data.pearls;
export const tide = () => data.tide;
export const meta = () => ({ ...data.meta });
export const life = () => ({ ...data.life });
export const seen = () => ({ ...data.seen });

export const embers = () => data.embers;
export const beacon = () => data.beacon;
export const rekindled = () => data.rekindled;
export const flame = () => flameOf(data.beacon);
export const works = () => ({ ...data.works });
/** Embers a rekindling would win now. */
export const emberOffer = () => emberGain(data.tide);

export const isOwned = (id) => data.owned.includes(id);
export const ownedWeapons = () => WEAPON_IDS.filter(isOwned);
export const weapon = () => data.weapon;
export function setWeapon(id) {
  if (!isOwned(id)) return;
  data.weapon = id;
  save();
}

/** The stage the next run starts on. */
export const startStage = () => (data.march ? data.skip : 1);
export const skip = () => data.skip;
export const marching = () => data.march;
export function setMarching(on) {
  data.march = on;
  save();
}

/** Buys the next level of an armoury upgrade, if there are pearls enough. */
export function buy(id) {
  const level = data.meta[id];
  const cost = metaCost(id, level);
  if (level >= (META[id].max ?? Infinity) || data.pearls < cost) return false;
  data.pearls -= cost;
  data.meta[id]++;
  save();
  return true;
}

/** Whether one of the beacon's works is on show yet. */
export const workShown = (id) => data.beacon >= WORKS[id].from && (!WORKS[id].after || data.works[WORKS[id].after] > 0);

export function buyWork(id) {
  const level = data.works[id];
  const cost = workCost(id, level);
  if (!workShown(id) || level >= (WORKS[id].max ?? Infinity) || data.embers < cost) return false;
  data.embers -= cost;
  data.works[id]++;
  save();
  return true;
}

export function buyWeapon(id) {
  if (isOwned(id) || data.embers < WEAPONS[id].cost) return false;
  data.embers -= WEAPONS[id].cost;
  data.owned.push(id);
  save();
  return true;
}

/**
 * Burns the pearls and the armoury for embers. The Watch is larger from now on, but without the armoury
 * it may not get as far at first, so the march starts as much earlier as that is worth.
 */
export function rekindle() {
  const gain = emberOffer();
  if (gain < 1) return 0;
  const lost = 1.08 ** (data.meta.edge + data.meta.quarter) * (1 + 0.05 * data.meta.drill);
  const before = flame();
  data.embers += gain;
  data.beacon += gain;
  data.rekindled++;
  data.pearls = 0;
  data.tide = 0;
  data.meta = zeroes(META);
  // The armoury is worth rather more than its plain multipliers: a longer run also draws more cards.
  const back = Math.ceil(1.6 * stagesWorth(lost) - stagesWorth(flame() / before));
  data.skip = Math.max(1, data.skip - Math.max(0, back));
  save();
  return gain;
}

/** Banks a finished run. Says whether it went further than any before. */
export function recordRun(run) {
  const l = data.life;
  const record = run.stage > l.bestStage;
  data.pearls += run.pearls;
  data.tide += run.pearls;
  data.pace = run.pearls / Math.max(60, run.time);
  // A march that fell almost where it began started too far on: fall well back.
  data.skip = run.start > 1 && run.stage - run.start < 2 ? Math.max(1, Math.floor(run.start * 0.75)) : marchTo(run.breeze);
  l.bestStage = Math.max(l.bestStage, run.stage);
  l.peak = Math.max(l.peak, run.peak);
  l.bosses += run.bosses;
  l.vaults += run.vaults;
  l.kills += run.kills;
  l.pearls += run.pearls;
  l.runs++;
  for (const kind of run.seen) if (KINDS.includes(kind)) data.seen[kind] = true;
  save();
  return { record };
}

/** Notes that the game is being put down. */
export function leave(now = Date.now()) {
  data.left = now;
  save();
}

/** Picks the game back up: what the night watch gathered meanwhile, if there is one. */
export function comeBack(now = Date.now()) {
  const away = data.left ? Math.min((now - data.left) / 1000, NIGHT_HOURS * 3600) : 0;
  data.left = 0;
  const gathered = away > 60 ? Math.floor(data.pace * away * NIGHT_SHARE * data.works.night) : 0;
  if (gathered > 0) {
    data.pearls += gathered;
    data.tide += gathered;
  }
  save();
  return gathered;
}
