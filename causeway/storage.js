// Everything persisted lives under one localStorage key. Missing, blocked or corrupt storage is ignored.
import { WEAPONS, WEAPON_IDS, META, FOES, BOSSES, MAX_DREAD, DREAD_STAGE, metaCost } from './content.js';

const KEY = 'causeway.v1';
const KINDS = [...Object.keys(FOES), ...BOSSES.map((boss) => boss.id)];

const data = {
  muted: false,
  pearls: 0,
  meta: Object.fromEntries(Object.keys(META).map((id) => [id, 0])),
  weapon: 'bow',
  dread: 0, // the level chosen
  dreadOpen: 0, // the highest level unlocked
  best: [], // by dread level: the furthest stage
  life: { bestStage: 0, bosses: 0, vaults: 0, peak: 0, kills: 0, runs: 0, pearls: 0 },
  seen: {},
};

const count = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  data.muted = saved?.muted === true;
  data.pearls = count(saved?.pearls);
  for (const id of Object.keys(META)) data.meta[id] = Math.min(META[id].max, count(saved?.meta?.[id]));
  for (const id of Object.keys(data.life)) data.life[id] = count(saved?.life?.[id]);
  data.dreadOpen = Math.min(MAX_DREAD, count(saved?.dreadOpen));
  data.dread = Math.min(data.dreadOpen, count(saved?.dread));
  if (Array.isArray(saved?.best)) data.best = saved.best.slice(0, MAX_DREAD + 1).map(count);
  for (const kind of KINDS) if (saved?.seen?.[kind] === true) data.seen[kind] = true;
  if (WEAPON_IDS.includes(saved?.weapon)) data.weapon = saved.weapon;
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

export const pearls = () => data.pearls;
export const meta = () => ({ ...data.meta });
export const life = () => ({ ...data.life });
export const seen = () => ({ ...data.seen });
export const bestStage = (dread) => data.best[dread] ?? 0;
export const dread = () => data.dread;
export const dreadOpen = () => data.dreadOpen;
export function setDread(level) {
  data.dread = Math.max(0, Math.min(data.dreadOpen, level));
  save();
}

export const isUnlocked = (id) => !WEAPONS[id].need || WEAPONS[id].need(data.life);
export const unlockedWeapons = () => WEAPON_IDS.filter(isUnlocked);
export const weapon = () => (isUnlocked(data.weapon) ? data.weapon : 'bow');
export function setWeapon(id) {
  if (!isUnlocked(id)) return;
  data.weapon = id;
  save();
}

/** Buys the next level of a lasting upgrade, if there are pearls enough. */
export function buy(id) {
  const level = data.meta[id];
  const cost = metaCost(id, level);
  if (level >= META[id].max || data.pearls < cost) return false;
  data.pearls -= cost;
  data.meta[id]++;
  save();
  return true;
}

/** Banks a finished run. Says what it opened up. */
export function recordRun(run) {
  const had = unlockedWeapons();
  const record = run.stage > bestStage(run.dread);
  if (record) data.best[run.dread] = run.stage;
  for (let i = 0; i <= MAX_DREAD; i++) data.best[i] ??= 0;
  data.pearls += run.pearls;
  const l = data.life;
  l.bestStage = Math.max(l.bestStage, run.stage);
  l.peak = Math.max(l.peak, run.peak);
  l.bosses += run.bosses;
  l.vaults += run.vaults;
  l.kills += run.kills;
  l.pearls += run.pearls;
  l.runs++;
  for (const kind of run.seen) if (KINDS.includes(kind)) data.seen[kind] = true;
  let dreadOpened = null;
  if (run.dread === data.dreadOpen && run.stage >= DREAD_STAGE && data.dreadOpen < MAX_DREAD) {
    dreadOpened = ++data.dreadOpen;
  }
  save();
  return { record, weapons: unlockedWeapons().filter((id) => !had.includes(id)), dreadOpened };
}
