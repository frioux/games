// Everything persisted lives under one localStorage key. Failures (private mode) are ignored.
const KEY = 'tumble.v1';

const data = { muted: false, journey: { unlocked: 1, best: {} }, daily: { best: {}, lastDate: null, streak: 0 } };

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) {
    data.muted = Boolean(saved.muted);
    Object.assign(data.journey, saved.journey);
    Object.assign(data.daily, saved.daily);
  }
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

export const unlockedLevel = () => data.journey.unlocked;
export const levelBest = (n) => data.journey.best[n];
export function recordLevel(n, stars, score) {
  const best = data.journey.best[n] ?? { stars: 0, score: 0 };
  data.journey.best[n] = { stars: Math.max(best.stars, stars), score: Math.max(best.score, score) };
  data.journey.unlocked = Math.max(data.journey.unlocked, n + 1);
  save();
}

export function localDate(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const pad = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const dailyBest = (date) => data.daily.best[date];

export function dailyStreak() {
  const { lastDate, streak } = data.daily;
  return lastDate === localDate() || lastDate === localDate(1) ? streak : 0;
}

export function recordDaily(date, stars, score) {
  const daily = data.daily;
  const best = daily.best[date];
  if (!best || score > best.score) daily.best[date] = { score, stars };
  if (daily.lastDate !== date && (!daily.lastDate || date > daily.lastDate)) {
    const [y, m, d] = date.split('-').map(Number);
    const before = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
    daily.streak = daily.lastDate === before ? daily.streak + 1 : 1;
    daily.lastDate = date;
  }
  save();
}
