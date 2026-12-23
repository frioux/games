// Everything persisted lives under one localStorage key. Missing, blocked or corrupt storage is ignored.
import { FEATS, HEADWINDS, ISLANDS_PER_SKY, UNLOCKS } from './content.js';

const KEY = 'windfall.v1';

const data = {
  muted: false,
  hinted: false,
  bestDepth: 0,
  // How many islands a sky had, its keeper's included, when bestDepth was counted.
  skySize: ISLANDS_PER_SKY + 1,
  bestScore: 0,
  wins: 0,
  runs: 0,
  daily: { results: {}, lastDate: null, streak: 0 },
  codex: { weapons: [], charms: [], evolved: [], foes: [] },
  // Feathers to spend, what they have bought, feats done, and tips already shown.
  feathers: 0,
  unlocks: [],
  feats: [],
  tips: [],
  // The headwinds chosen for the next run, and the most ever won with.
  tier: 0,
  topTier: 0,
};

const object = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
const names = (value) => (Array.isArray(value) ? [...new Set(value.filter((id) => typeof id === 'string'))] : []);
// A result is shown on the home screen, so one with a missing number is dropped, not printed.
const results = (value) =>
  Object.fromEntries(Object.entries(object(value)).filter(([, result]) => Number.isFinite(object(result).score)));

try {
  const saved = object(JSON.parse(localStorage.getItem(KEY)));
  data.muted = saved.muted === true;
  data.hinted = saved.hinted === true;
  data.bestDepth = count(saved.bestDepth);
  data.bestScore = count(saved.bestScore);
  data.wins = count(saved.wins);
  data.runs = count(saved.runs);
  const daily = object(saved.daily);
  data.daily = {
    results: results(daily.results),
    lastDate: typeof daily.lastDate === 'string' ? daily.lastDate : null,
    streak: count(daily.streak),
  };
  const codex = object(saved.codex);
  data.codex = { weapons: names(codex.weapons), charms: names(codex.charms), evolved: names(codex.evolved), foes: names(codex.foes) };
  // Someone who played before there were feathers has earned some.
  data.feathers = saved.feathers === undefined && data.runs ? 15 + Math.min(15, data.bestDepth) * 4 + Math.min(3, data.wins) * 25 : count(saved.feathers);
  data.unlocks = names(saved.unlocks).filter((id) => UNLOCKS[id]);
  data.feats = names(saved.feats).filter((id) => FEATS[id]);
  data.tips = names(saved.tips);
  data.bestDepth = resized(data.bestDepth, count(saved.skySize) || 5);
  data.topTier = Math.min(HEADWINDS.length, count(saved.topTier));
  data.tier = Math.min(tiersOpen(), count(saved.tier));
} catch {
  // Unreadable storage: start fresh.
}

// Skies have grown since the first runs. The same place in a longer sky: a keeper is still its keeper.
function resized(depth, was) {
  const now = ISLANDS_PER_SKY + 1;
  if (!depth || was === now) return depth;
  const sky = Math.floor((depth - 1) / was);
  const island = ((depth - 1) % was) + 1;
  return Math.min(3, sky) * now + (island === was ? now : Math.min(island, now - 1));
}

// Headwinds open one at a time: the first after a win, the next after winning with that one.
export function tiersOpen() {
  return data.wins ? Math.min(HEADWINDS.length, data.topTier + 1) : 0;
}

export const tier = () => data.tier;
export function setTier(n) {
  data.tier = Math.max(0, Math.min(tiersOpen(), n));
  save();
}

export const feathers = () => data.feathers;
export const unlocks = () => data.unlocks;
export const feats = () => data.feats;

/** Spends feathers on an unlock. Returns false if it is owned, out of reach or not open yet. */
export function buy(id) {
  const { price, needs } = UNLOCKS[id];
  if (data.unlocks.includes(id) || data.feathers < price || (needs && !data.unlocks.includes(needs))) return false;
  data.feathers -= price;
  data.unlocks.push(id);
  save();
  return true;
}

/** True the first time it is asked about a tip, and never again. */
export function firstTime(tip) {
  if (data.tips.includes(tip)) return false;
  data.tips.push(tip);
  save();
  return true;
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked: progress lasts for this visit only.
  }
}

export const isMuted = () => data.muted;
export function toggleMuted() {
  data.muted = !data.muted;
  save();
}

export const hinted = () => data.hinted;
export function setHinted() {
  data.hinted = true;
  save();
}

export const records = () => ({ bestDepth: data.bestDepth, bestScore: data.bestScore, wins: data.wins, runs: data.runs });

/** Whether this player has yet to fell a keeper. */
export const fledgling = () => !data.feats.includes('keeper') && data.bestDepth <= ISLANDS_PER_SKY + 1;

export function countRun() {
  data.runs++;
  save();
}

/**
 * Records a finished run. `depth` counts islands from 1, `stats` are the engine's, `pay` the feathers it earned.
 * Says which bests it beat, which feats it did for the first time, and the feathers banked in all.
 */
export function recordRun({ score, depth, stats, pay }) {
  const { won, tier: ran } = stats;
  const best = { score: score > data.bestScore, depth: depth > data.bestDepth };
  const done = Object.keys(FEATS).filter((id) => !data.feats.includes(id) && FEATS[id].done(stats));
  const total = pay + done.reduce((sum, id) => sum + FEATS[id].pay, 0);
  data.feats.push(...done);
  data.feathers += total;
  if (won) data.topTier = Math.max(data.topTier, ran);
  data.bestScore = Math.max(data.bestScore, score);
  data.bestDepth = Math.max(data.bestDepth, depth);
  if (won) data.wins++;
  save();
  return { best, feats: done, feathers: total };
}

export const codex = () => data.codex;
/** `shelf` is 'weapons', 'charms', 'evolved' or 'foes'. */
export function discover(shelf, id) {
  if (data.codex[shelf].includes(id)) return;
  data.codex[shelf].push(id);
  save();
}

export function localDate(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const pad = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const dailyResult = (date) => data.daily.results[date];

export function dailyStreak() {
  const { lastDate, streak } = data.daily;
  return lastDate === localDate() || lastDate === localDate(1) ? streak : 0;
}

/** Only the first result of a day counts. */
export function recordDaily(date, result) {
  const daily = data.daily;
  if (daily.results[date]) return;
  daily.results[date] = result;
  if (!daily.lastDate || date > daily.lastDate) {
    const [y, m, d] = date.split('-').map(Number);
    const before = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
    daily.streak = daily.lastDate === before ? daily.streak + 1 : 1;
    daily.lastDate = date;
  }
  save();
}
