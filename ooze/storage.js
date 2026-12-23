// Everything persisted lives under one localStorage key. Missing, blocked or corrupt storage is ignored.
const KEY = 'ooze.v1';

const data = { muted: false, size: 0, time: null, played: false };

const positive = (n) => Number.isFinite(n) && n > 0;

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  data.muted = saved?.muted === true;
  data.size = positive(saved?.size) ? saved.size : 0;
  data.time = positive(saved?.time) ? saved.time : null;
  data.played = saved?.played === true;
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

export const bestSize = () => data.size;
export const bestTime = () => data.time;

/** Records a finished run and says which records it beat. Only a win can set a time. */
export function recordRun({ biggest, won, time }) {
  const beaten = {
    size: biggest > data.size,
    time: won === true && (data.time === null || time < data.time),
  };
  if (beaten.size) data.size = biggest;
  if (beaten.time) data.time = time;
  if (beaten.size || beaten.time) save();
  return beaten;
}

export const hasPlayed = () => data.played;
export function markPlayed() {
  data.played = true;
  save();
}
