// Everything persisted lives under one localStorage key. Missing, blocked or corrupt storage is ignored.
import { newProfile } from './progress.js';

const KEY = 'emberdeep.v1';
// Bumped whenever the rules change so much that a run half played could not go on.
const RULES = 2;

const data = {
  rules: RULES,
  muted: false,
  trials: {},
  best: 0,
  oldBest: 0, // the best score under the first rules, which counted differently
  wins: 0,
  runs: {},
  daily: { results: {}, lastDate: null, streak: 0 },
  profile: newProfile(),
  loadout: { hero: 'keeper', tier: 0, keepsake: 'none' },
  tips: [],
};

const object = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
const words = (value) => (Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []);
const counts = (value) => Object.fromEntries(Object.entries(object(value)).filter(([, n]) => Number.isFinite(n) && n >= 0));

function read(saved) {
  const old = saved.rules !== RULES;
  data.muted = saved.muted === true;
  data.trials = Object.fromEntries(Object.entries(object(saved.trials)).filter(([, best]) => count(object(best).stars)));
  data.best = old ? 0 : count(saved.best);
  data.oldBest = old ? count(saved.best) : count(saved.oldBest);
  data.wins = count(saved.wins);
  data.runs = old ? {} : object(saved.runs);
  const daily = object(saved.daily);
  data.daily = { results: object(daily.results), lastDate: typeof daily.lastDate === 'string' ? daily.lastDate : null, streak: count(daily.streak) };
  const profile = object(saved.profile);
  data.profile = {
    gems: count(profile.gems), feats: words(profile.feats), bought: words(profile.bought), won: counts(profile.won),
    life: counts(profile.life), met: words(profile.met), taken: counts(profile.taken),
  };
  data.loadout = { ...data.loadout, ...object(saved.loadout) };
  data.tips = words(saved.tips);
  // Whoever beat the King before keeps the credit: his feats, and the next tier.
  if (old && data.wins) {
    data.profile.feats = ['wick', 'hollow'];
    data.profile.won = { keeper: 0 };
  }
}

try {
  read(object(JSON.parse(localStorage.getItem(KEY))));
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

/** The profile of progress.js. Change it, then call saveProfile. */
export const profile = () => data.profile;
export const saveProfile = save;

/** What the last Descent set out with: {hero, tier, keepsake}. */
export const loadout = () => data.loadout;
export function setLoadout(next) {
  data.loadout = { ...data.loadout, ...next };
  save();
}

/** True the first time only. */
export function firstTime(tip) {
  if (data.tips.includes(tip)) return false;
  data.tips.push(tip);
  save();
  return true;
}

export const isMuted = () => data.muted;
export function toggleMuted() {
  data.muted = !data.muted;
  save();
}

export const trialBest = (n) => data.trials[n];
export function recordTrial(n, stars, turns) {
  const old = data.trials[n];
  data.trials[n] = { stars: Math.max(stars, old?.stars ?? 0), turns: Math.min(turns, old?.turns ?? Infinity) };
  save();
}

export const bestScore = () => data.best;
export const oldBestScore = () => data.oldBest;
export const wins = () => data.wins;
export function recordRun(score, won) {
  data.best = Math.max(data.best, score);
  if (won) data.wins++;
  save();
}

/** A saved run is {options (see startRun), date?, log, depth}, one per slot: 'descent', 'daily' and 'seed'. */
export function savedRun(slot) {
  const run = data.runs[slot];
  return run && typeof run.options?.seed === 'string' && typeof run.log === 'string' ? run : null;
}
export function saveRun(slot, run) {
  data.runs[slot] = run;
  save();
}
export function clearRun(slot) {
  delete data.runs[slot];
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
