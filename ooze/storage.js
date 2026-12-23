// Everything persisted lives under one localStorage key. Missing, blocked or corrupt storage is ignored.
const KEY = 'ooze.v2';
const RUN_KEY = 'ooze.run'; // the Long Ooze put away half way
const RUN_VERSION = 2; // raised whenever an older engine's state could not be carried on with

const data = {
  muted: false, played: false, lefty: false, lunged: false, levels: {}, seen: {}, tookMutations: {}, told: {},
  long: [], // by tier: { points, r, time }; time is null until the Moon has been reached
  daily: { date: null, points: 0, stars: 0, streak: 0, best: 0 }, // the last one played
};

const positive = (n) => Number.isFinite(n) && n > 0;
const entries = (value) => (value && typeof value === 'object' ? Object.entries(value) : []);

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  data.muted = saved?.muted === true;
  data.played = saved?.played === true;
  data.lefty = saved?.lefty === true;
  data.lunged = saved?.lunged === true;
  for (const [id, level] of entries(saved?.levels)) {
    data.levels[id] = {
      stars: [1, 2, 3].includes(level?.stars) ? level.stars : 0,
      best: positive(level?.best) ? level.best : null,
      passed: level?.passed === true,
    };
  }
  for (const [id, told] of entries(saved?.told)) if (told === true) data.told[id] = true;
  for (const [kind, count] of entries(saved?.seen)) if (positive(count)) data.seen[kind] = count;
  for (const [id, count] of entries(saved?.tookMutations)) if (positive(count)) data.tookMutations[id] = count;
  if (Array.isArray(saved?.long)) {
    data.long = saved.long.slice(0, 3).map((tier) => ({
      points: positive(tier?.points) ? tier.points : 0,
      r: positive(tier?.r) ? tier.r : 0,
      time: positive(tier?.time) ? tier.time : null,
    }));
  }
  const day = saved?.daily;
  if (/^\d{4}-\d{2}-\d{2}$/.test(day?.date)) {
    data.daily = {
      date: day.date,
      points: positive(day.points) ? day.points : 0,
      stars: [1, 2, 3].includes(day.stars) ? day.stars : 0,
      streak: positive(day.streak) ? Math.floor(day.streak) : 1,
      best: positive(day.best) ? day.best : 0,
    };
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

export const hasPlayed = () => data.played;
export function markPlayed() {
  data.played = true;
  save();
}

export const isLefty = () => data.lefty;
export function toggleLefty() {
  data.lefty = !data.lefty;
  save();
}

/** Whether the player has ever lunged, and so needs no more reminding. */
export const hasLunged = () => data.lunged;
export function markLunged() {
  if (data.lunged) return;
  data.lunged = true;
  save();
}

/** Whether something has been explained to the player already. */
export const wasTold = (id) => data.told[id] === true;
export function tell(id) {
  data.told[id] = true;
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

export const tookMutation = (id) => data.tookMutations[id] ?? 0;
export function addMutation(id) {
  data.tookMutations[id] = tookMutation(id) + 1;
  save();
}

// ---------------------------------------------------------------- the Long Ooze

/** { points, r, time } for a tier: the best of each so far; `time` is null until it is finished. */
export const longRecord = (tier) => data.long[tier] ?? { points: 0, r: 0, time: null };

/** Whether a tier may be played: the first always, the others once the one before is finished. */
export const longOpen = (tier) => tier === 0 || longRecord(tier - 1).time !== null;

/** Records a finished run; `time` is null unless the Moon was reached. Says whether the points are a new best. */
export function recordLong(tier, { points, r, time }) {
  const old = longRecord(tier);
  while (data.long.length < tier) data.long.push(longRecord(data.long.length));
  data.long[tier] = {
    points: Math.max(old.points, points),
    r: Math.max(old.r, r),
    time: time === null ? old.time : Math.min(old.time ?? Infinity, time),
  };
  save();
  return points > old.points && old.points > 0;
}

/** Puts a run of the Long Ooze away, or with null forgets it. */
export function keepRun(tier, state) {
  try {
    if (state) localStorage.setItem(RUN_KEY, JSON.stringify({ version: RUN_VERSION, tier, state: { ...state, events: [] } }));
    else localStorage.removeItem(RUN_KEY);
  } catch {
    // Storage full or blocked: the run cannot be put away.
  }
}

/** { tier, state } of the run put away, or null. One from an older version of the rules is dropped. */
export function keptRun() {
  try {
    const { version, tier, state } = JSON.parse(localStorage.getItem(RUN_KEY));
    const sound = version === RUN_VERSION && [0, 1, 2].includes(tier) && Array.isArray(state.things) &&
      positive(state.player.r) && positive(state.time) && state.result === null && state.level === `long-${tier}`;
    if (sound) return { tier, state };
    localStorage.removeItem(RUN_KEY);
  } catch {
    // Nothing kept, or nothing readable.
  }
  return null;
}

// ---------------------------------------------------------------- the daily

const DAY = 86400000;
const daysApart = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

/** Today's result, { points, stars }, or null if it has not been played. */
export const dailyResult = (date) => (data.daily.date === date ? data.daily : null);

/** Days in a row, up to today or yesterday. */
export function dailyStreak(date) {
  const gap = data.daily.date ? daysApart(data.daily.date, date) : Infinity;
  return gap === 0 || gap === 1 ? data.daily.streak : 0;
}

let unfinished = null; // the date of an attempt that has been filed but may yet be played on

/**
 * Only the first result of a day counts. Says whether it is the best of any day. With `playing`, files
 * how the attempt stands, in case the page is never seen again; until it is, a later result replaces it.
 */
export function recordDaily(date, { points, stars }, playing = false) {
  if (dailyResult(date) && unfinished !== date) return false;
  const { best } = data.daily;
  const streak = dailyStreak(date) + (data.daily.date === date ? 0 : 1);
  data.daily = { date, points, stars, streak, best: playing ? best : Math.max(best, points) };
  unfinished = playing ? date : null;
  save();
  return points > best && best > 0;
}
export const dailyBest = () => data.daily.best;
