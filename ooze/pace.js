// How a level plays for the autopilot:  node ooze/pace.js <levelId> [seeds]
// The level may also be long-0, long-1 or long-2, or a date such as 2026-01-31 for that daily.
import { score } from './engine.js';
import { ALL_MUTATIONS } from './mutations.js';
import { play, ticksPer } from './pilot.js';
import { daily, longOoze } from './runs.js';
import { LEVELS } from './worlds/index.js';

const [id, seeds = 8] = process.argv.slice(2);
const isDaily = /^\d{4}-\d\d-\d\d$/.test(id);
const level = isDaily ? daily(id).level : /^long-[012]$/.test(id) ? longOoze(+id.at(-1)) : LEVELS[id];
const pool = isDaily ? ALL_MUTATIONS : undefined;
if (!level) {
  console.error(`usage: node ooze/pace.js <levelId> [seeds]\nlevels: long-0 long-1 long-2 yyyy-mm-dd ${Object.keys(LEVELS).join(' ')}`);
  process.exit(1);
}

const EVERY = 30; // seconds between readings
const counted = ['collect', 'frenzy', 'points'].includes(level.goal.type);
const reading = (s) => (counted ? score(s) : +s.player.r.toPrecision(3));
const started = performance.now();
const runs = [];

console.log(`${level.name}: ${JSON.stringify(level.goal)}, ${level.time ? `${level.time} s` : 'no limit'}, start r ${level.start}`);
console.log(`seed  result  why                    stars  time   ${counted ? 'count' : 'r'} every ${EVERY} s … at the end`);
for (let seed = 1; seed <= +seeds; seed++) {
  const curve = [];
  let tick = 0;
  const s = play(level, seed, (state) => {
    if (++tick % ticksPer(EVERY) === 0 && !state.result) curve.push(reading(state));
  }, { pool });
  runs.push(s);
  console.log(
    `${String(seed).padEnd(5)} ${s.result.padEnd(7)} ${`${s.reason}${s.culprit ? `:${s.culprit}` : ''}`.padEnd(22)} ${'★'.repeat(s.stars).padEnd(6)} ${s.time.toFixed(0).padStart(4)}   ${curve.join(' ')} … ${reading(s)}  ${Object.entries(s.mutations).map(([name, rank]) => name + (rank > 1 ? rank : '')).join(' ')}`,
  );
}

const passed = runs.filter((s) => s.result === 'won').length;
const three = runs.filter((s) => s.stars === 3).length;
const eaten = runs.filter((s) => s.reason === 'eaten').length;
const ms = (performance.now() - started) / runs.length;
console.log(`passed ${passed}/${runs.length}, three stars ${three}/${runs.length}, eaten ${eaten}, ${(ms / 1000).toFixed(2)} s per run`);
