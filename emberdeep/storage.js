// Everything persisted lives under one localStorage key. Missing, blocked or corrupt storage is ignored.
const KEY = 'emberdeep.v1';

const data = {
  muted: false,
  minimap: true,
  trials: {},
  best: 0,
  wins: 0,
  runs: {},
  daily: { results: {}, lastDate: null, streak: 0 },
};

const object = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

try {
  const saved = object(JSON.parse(localStorage.getItem(KEY)));
  data.muted = saved.muted === true;
  data.minimap = saved.minimap !== false;
  data.trials = object(saved.trials);
  data.best = count(saved.best);
  data.wins = count(saved.wins);
  data.runs = object(saved.runs);
  const daily = object(saved.daily);
  data.daily = { results: object(daily.results), lastDate: daily.lastDate ?? null, streak: count(daily.streak) };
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

export const isMuted = () => data.muted;
export function toggleMuted() {
  data.muted = !data.muted;
  save();
}

export const minimapOn = () => data.minimap;
export function toggleMinimap() {
  data.minimap = !data.minimap;
  save();
}

export const trialBest = (n) => data.trials[n];
export function recordTrial(n, stars, turns) {
  const old = data.trials[n];
  data.trials[n] = { stars: Math.max(stars, old?.stars ?? 0), turns: Math.min(turns, old?.turns ?? Infinity) };
  save();
}

export const bestScore = () => data.best;
export const wins = () => data.wins;
export function recordRun(score, won) {
  data.best = Math.max(data.best, score);
  if (won) data.wins++;
  save();
}

/** A saved run is {seed, date?, log, depth}, one per slot: 'descent', 'daily' and 'seed'. */
export function savedRun(slot) {
  const run = data.runs[slot];
  return run && typeof run.seed === 'string' && typeof run.log === 'string' ? run : null;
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
