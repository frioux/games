// How a level plays for the autopilot:  node ooze/pace.js <levelId> [seeds]
import { TICK } from './engine.js';
import { play, ticksPer } from './pilot.js';
import { LEVELS } from './worlds/index.js';

const [id, seeds = 8] = process.argv.slice(2);
const level = LEVELS[id];
if (!level) {
  console.error(`usage: node ooze/pace.js <levelId> [seeds]\nlevels: ${Object.keys(LEVELS).join(' ')}`);
  process.exit(1);
}

const EVERY = 30; // seconds between readings
const collect = level.goal.type === 'collect';
const reading = (s) => (collect ? s.eaten[level.goal.kind] ?? 0 : +s.player.r.toPrecision(3));
const started = performance.now();
const runs = [];

console.log(`${level.name}: ${JSON.stringify(level.goal)}, ${level.time} s, start r ${level.start}`);
console.log(`seed  result  why        stars  time   ${collect ? 'count' : 'r'} every ${EVERY} s … at the end`);
for (let seed = 1; seed <= +seeds; seed++) {
  const curve = [];
  let tick = 0;
  const s = play(level, seed, (state) => {
    if (++tick % ticksPer(EVERY) === 0 && !state.result) curve.push(reading(state));
  });
  runs.push(s);
  console.log(
    `${String(seed).padEnd(5)} ${s.result.padEnd(7)} ${`${s.reason}${s.culprit ? `:${s.culprit}` : ''}`.padEnd(10)} ${'★'.repeat(s.stars).padEnd(6)} ${s.time.toFixed(0).padStart(4)}   ${curve.join(' ')} … ${reading(s)}`,
  );
}

const passed = runs.filter((s) => s.result === 'won').length;
const three = runs.filter((s) => s.stars === 3).length;
const eaten = runs.filter((s) => s.reason === 'eaten').length;
const ms = (performance.now() - started) / runs.length;
console.log(`passed ${passed}/${runs.length}, three stars ${three}/${runs.length}, eaten ${eaten}, ${(ms / 1000).toFixed(2)} s per run`);
