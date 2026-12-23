// Everything persisted lives under one localStorage key. Missing, blocked or corrupt storage is ignored.
const KEY = 'glimmer.v1';

const data = { muted: false, best: 0 };

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  data.muted = saved?.muted === true;
  data.best = Number.isFinite(saved?.best) && saved.best > 0 ? Math.floor(saved.best) : 0;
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

export const best = () => data.best;

/** Records a finished run and says whether it beat the best. */
export function recordScore(score) {
  if (score <= data.best) return false;
  data.best = score;
  save();
  return true;
}
