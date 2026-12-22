// Everything persisted lives under one localStorage key. Missing, blocked or corrupt storage is ignored.
const KEY = 'windfall.v1';

const data = {
  muted: false,
  hinted: false,
  bestDepth: 0,
  bestScore: 0,
  wins: 0,
  runs: 0,
  daily: { results: {}, lastDate: null, streak: 0 },
  codex: { weapons: [], charms: [] },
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
  data.codex = { weapons: names(codex.weapons), charms: names(codex.charms) };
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

export const hinted = () => data.hinted;
export function setHinted() {
  data.hinted = true;
  save();
}

export const records = () => ({ bestDepth: data.bestDepth, bestScore: data.bestScore, wins: data.wins, runs: data.runs });

export function countRun() {
  data.runs++;
  save();
}

/** Records a finished run and says which bests it beat. `depth` counts islands from 1. */
export function recordRun({ score, depth, won }) {
  const best = { score: score > data.bestScore, depth: depth > data.bestDepth };
  data.bestScore = Math.max(data.bestScore, score);
  data.bestDepth = Math.max(data.bestDepth, depth);
  if (won) data.wins++;
  save();
  return best;
}

export const codex = () => data.codex;
/** `shelf` is 'weapons' or 'charms'. */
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
