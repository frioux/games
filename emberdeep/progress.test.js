import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOONS, HEROES, TIERS } from './content.js';
import { boonPool, buy, canBuy, checkFeats, endRun, FEATS, featProgress, heroOpen, newProfile, SHELF, tiersOpen } from './progress.js';
import { startRun } from './run.js';

const KEY = 'emberdeep.v1';
// storage.js reads localStorage as it loads, so every case gets its own copy of the module.
let copies = 0;
async function open(saved) {
  const box = { [KEY]: saved };
  globalThis.localStorage = { getItem: (key) => box[key] ?? null, setItem: (key, value) => { box[key] = value; } };
  return { store: await import(`./storage.js?${copies++}`), box };
}

test('feats pay once and open heroes', () => {
  const profile = newProfile();
  const state = startRun({ seed: 'feats' });
  assert.deepEqual(checkFeats(profile, state), []);
  assert.ok(heroOpen(profile, 'keeper') && !heroOpen(profile, 'ash'));
  state.tally = { fire: 25, bestTurn: 3 };
  assert.deepEqual(checkFeats(profile, state), ['ash', 'turn']);
  assert.ok(heroOpen(profile, 'ash'));
  assert.equal(profile.gems, FEATS.turn.gems);
  assert.deepEqual(checkFeats(profile, state), []);
});

test('every locked hero has a feat that opens it', () => {
  for (const [id, hero] of Object.entries(HEROES)) {
    if (hero.how) assert.equal(FEATS[id]?.text, hero.how);
    else assert.ok(heroOpen(newProfile(), id));
  }
});

test('a finished run is banked, counted and may open a tier', () => {
  const profile = newProfile();
  const state = startRun({ seed: 'end' });
  state.tally = { fire: 10, purse: 12 };
  state.earned = 40;
  state.status = 'won';
  state.run.depth = 9;
  const first = endRun(profile, state);
  assert.equal(first.tier, 1);
  assert.ok(first.bank >= 10 + 27 + 25);
  assert.ok(first.feats.includes('hollow') && first.feats.includes('wick'));
  state.status = 'dead';
  assert.equal(endRun(profile, state).tier, null);
  assert.equal(profile.life.fire, 20, 'counts add up');
  assert.equal(profile.life.purse, 12, 'records do not');
  assert.deepEqual(featProgress(profile, 'ash'), [20, 25]);
  profile.won.keeper = 99;
  assert.equal(tiersOpen(profile), TIERS.length - 1);
});

test('the Shelf sells boons into the pool', () => {
  const profile = newProfile();
  const id = SHELF.find((thing) => BOONS[thing]);
  assert.ok(!boonPool(profile).includes(id) && !buy(profile, id));
  profile.gems = BOONS[id].price;
  assert.ok(buy(profile, id));
  assert.equal(profile.gems, 0);
  assert.ok(boonPool(profile).includes(id) && !canBuy(profile, id));
});

test('an old save keeps its records and drops its half-played run', async () => {
  const old = {
    muted: true, minimap: true, trials: { 1: { stars: 3, turns: 27 }, 2: { stars: 2, turns: 60 } }, best: 3120, wins: 1,
    runs: { descent: { seed: 'abc', log: 'u u r', depth: 3 } }, daily: { results: { '2026-07-01': { score: 900, floor: 4, won: false } }, lastDate: '2026-07-01', streak: 2 },
  };
  const { store } = await open(JSON.stringify(old));
  assert.ok(store.isMuted());
  assert.deepEqual(store.trialBest(1), { stars: 3, turns: 27 });
  assert.equal(store.oldBestScore(), 3120);
  assert.equal(store.bestScore(), 0);
  assert.equal(store.wins(), 1);
  assert.equal(store.savedRun('descent'), null);
  assert.equal(store.dailyResult('2026-07-01').score, 900);
  assert.ok(heroOpen(store.profile(), 'hollow'));
  assert.equal(tiersOpen(store.profile()), 1);
});

test('what is saved comes back', async () => {
  const { store, box } = await open(undefined);
  store.profile().gems = 33;
  store.saveRun('descent', { options: { seed: 'x' }, log: 'u', depth: 1 });
  store.recordRun(700, false);
  assert.ok(store.firstTime('pit') && !store.firstTime('pit'));
  store.setLoadout({ hero: 'ash' });
  const { store: again } = await open(box[KEY]);
  assert.equal(again.profile().gems, 33);
  assert.equal(again.savedRun('descent').log, 'u');
  assert.equal(again.bestScore(), 700);
  assert.equal(again.loadout().hero, 'ash');
  assert.ok(!again.firstTime('pit'));
});

test('broken storage starts fresh', async () => {
  for (const junk of ['{', '7', 'null', '[]', '{"trials":4,"profile":[1],"runs":"x","daily":null,"rules":2,"loadout":9}', '{"profile":{"gems":"lots","feats":{"a":1},"life":{"fire":"x"}}}']) {
    const { store } = await open(junk);
    assert.equal(store.profile().gems, 0);
    assert.deepEqual(store.profile().feats, []);
    assert.equal(store.savedRun('descent'), null);
    assert.equal(store.trialBest(1), undefined);
    store.recordTrial(1, 2, 30);
  }
});
