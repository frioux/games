// Everything persisted lives under one localStorage key. Missing, blocked or corrupt storage is ignored.
const KEY = 'ooze.v2';

const data = { muted: false, played: false, levels: {}, seen: {} };

const positive = (n) => Number.isFinite(n) && n > 0;
const entries = (value) => (value && typeof value === 'object' ? Object.entries(value) : []);

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  data.muted = saved?.muted === true;
  data.played = saved?.played === true;
  for (const [id, level] of entries(saved?.levels)) {
    data.levels[id] = {
      stars: [1, 2, 3].includes(level?.stars) ? level.stars : 0,
      best: positive(level?.best) ? level.best : null,
      passed: level?.passed === true,
    };
  }
  for (const [kind, count] of entries(saved?.seen)) if (positive(count)) data.seen[kind] = count;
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

export const hasPlayed = () => data.played;
export function markPlayed() {
  data.played = true;
  save();
}

/** { stars, best, passed } for a level; `best` is null until there is one. */
export const record = (id) => data.levels[id] ?? { stars: 0, best: null, passed: false };

/** Records a finished run and says whether it set a new best. Only a passed run can set one. */
export function recordRun(id, { passed, stars, score, lowerIsBetter }) {
  const old = record(id);
  const counts = passed && positive(score);
  const better = counts && (old.best === null || (lowerIsBetter ? score < old.best : score > old.best));
  data.levels[id] = {
    stars: Math.max(old.stars, stars),
    best: better ? score : old.best,
    passed: old.passed || passed,
  };
  save();
  return better && old.best !== null;
}

export const absorbed = (kind) => data.seen[kind] ?? 0;

/** Adds to the lifetime counts of the field guide: { kind: how many }. */
export function addAbsorbed(counts) {
  const fresh = Object.entries(counts).filter(([, count]) => positive(count));
  // Nothing new is nothing to write, or leaving the page would overwrite what another tab saved.
  if (!fresh.length) return;
  for (const [kind, count] of fresh) data.seen[kind] = absorbed(kind) + count;
  save();
}
