// Emberdeep: pure game rules. No DOM, no Math.random, no Date.
// All randomness flows from `state.rng`, so a level plus an action list replays exactly.
//
// Level (plain data, input to createState):
//   { seed, name, biome: 'crypt'|'cavern'|'ember', w, h, tiles: string[w*h], start: {x,y},
//     mobs: [{kind,x,y}], items: [{kind,x,y,loot?}], light?, spikePeriod?, loadout?: {hp?,maxHp?,inv?}, par?, tip? }
//
// State (read it, mutate it only through act):
//   w, h, name, biome, tip, par
//   tiles[i]  'floor'|'wall'|'door'|'locked'|'stairs'|'spikes'|'pit'|'cracked'|'torch'  (i = y*w+x)
//   open[i]   true once a 'door' has been opened (the tile id stays 'door')
//   visible[i], seen[i]
//   hero      {id:0, x, y, hp, maxHp, atk, keys, inv:{potion,bomb,knife,blink,frost},
//              boons:[id], light, shield, phoenixUsed, leech}
//   mobs      [{id, kind, x, y, hp, maxHp, awake, frozen, stun, rest, cool, hidden, intent}]
//             hidden: a mimic still posing as a chest (draw it as one).
//             frozen/stun: turns it will still miss. rest: a slime/wisp that skips the coming turn.
//             intent: null | {type:'arrow'|'charge'|'blast'|'bite'|'slam', dx?, dy?, tiles?}
//   items     [{id, kind, x, y, loot?}]
//   status    'play'|'choosing'|'floorDone'|'dead'|'won';  choices: boon ids while choosing
//   turns (hero turns), tick (world clock), kills, gems (incl. chest loot), gemsGot/gemsTotal, score
//   spikesUp, spikesRise (they rise at the end of the coming turn)
//   quickReady (the next action is free: mobs and spikes will not move)
//   threats   [{x, y, source:'arrow'|'charge'|'blast'|'bite'|'slam'|'spikes', damage, id?}]
//
// Actions: {type:'move',dx,dy} {type:'wait'} {type:'use',item,dx?,dy?} {type:'boon',id}
// act() returns ordered events {type, phase, ...}; phase 0 hero, 1 mobs, 2 hazards and aftermath.
// Positions are {x,y}. Hero id is 0.
//   move {id,from,to,how:'step'|'charge'|'blink'}   attack {id,target,dir:{dx,dy}}  (target is null if a bite misses)
//   hurt {id,amount,hp,by}   block {id:0}   heal {id:0,amount,hp}   revive {id:0,hp}
//   die {id,kind,at}   dead {by}   win {}   floorDone {at}
//   pickup {item:{id,kind},at}   open {at,tile:'door'|'locked'|'chest'|'shrine',loot?}
//   use {item}   throw {item,from,path}   shoot {id,path}   explode {at,tiles}   slam {id,tiles}
//   destroy {at}   telegraph {id,kind,tiles}   freeze {ids}   stun {id}   reveal {id,at}
//   wake {id}   spawn {id,kind,at}   spikes {up}   quick {}
//   boonOffer {choices}   boon {id}

export const BOONS = {
  hearty: { name: 'Stout Heart', text: '+1 max heart, and heal completely.' },
  edge: { name: 'Whetted Ember', text: '+1 attack.' },
  thorns: { name: 'Briar Cloak', text: 'Anything that strikes you up close is hurt.' },
  leech: { name: 'Moth Feast', text: 'Heal 1 for every 5 foes you fell.' },
  bright: { name: 'Bright Wick', text: 'Your lantern reaches 2 tiles further.' },
  aegis: { name: 'Glass Ward', text: 'Block the first hit on each floor.' },
  lunge: { name: 'Lunge', text: 'Step toward a foe 2 tiles ahead to strike it.' },
  cleave: { name: 'Wide Swing', text: 'Your attacks hit every foe beside you.' },
  bombbag: { name: 'Bomb Satchel', text: 'A free bomb now and on every new floor.' },
  magnet: { name: 'Lodestone', text: 'Gems within 2 tiles fly to you.' },
  phoenix: { name: 'Phoenix Ash', text: 'Rise once from death with 2 hearts.' },
  quick: { name: 'Quickstep', text: 'Every 6th turn, the world stands still.' },
};
const REPEATABLE = ['hearty', 'edge'];

const MOB_HP = { slime: 2, bat: 1, skeleton: 2, archer: 1, ram: 3, wisp: 1, spark: 1, mimic: 3, king: 12 };
const FLYERS = ['bat', 'wisp'];
const CARRIED = ['potion', 'bomb', 'knife', 'blink', 'frost'];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

// mulberry32 over `box.rng`, so the generator state is plain data.
function random(box) {
  box.rng = (box.rng + 0x6d2b79f5) >>> 0;
  let t = box.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const randInt = (box, n) => Math.floor(random(box) * n);

export function makeRng(seed) {
  const box = { rng: hashString(String(seed)) };
  return {
    next: () => random(box),
    int: (n) => randInt(box, n),
    pick: (list) => list[randInt(box, list.length)],
  };
}

// ---------------------------------------------------------------- board queries

const inside = (s, x, y) => x >= 0 && y >= 0 && x < s.w && y < s.h;
const tileAt = (s, x, y) => (inside(s, x, y) ? s.tiles[y * s.w + x] : 'wall');
const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const mobAt = (s, x, y) => s.mobs.find((m) => m.x === x && m.y === y);
const itemAt = (s, x, y) => s.items.find((i) => i.x === x && i.y === y);
const solidAt = (s, x, y) => s.items.some((i) => i.x === x && i.y === y && (i.kind === 'chest' || i.kind === 'shrine'));
const heroAt = (s, x, y) => s.hero.x === x && s.hero.y === y;
const has = (s, boon) => s.hero.boons.includes(boon);

function blocksSight(s, x, y) {
  const tile = tileAt(s, x, y);
  if (tile === 'door') return !s.open[y * s.w + x];
  return tile === 'wall' || tile === 'torch' || tile === 'cracked' || tile === 'locked';
}

function walkable(s, x, y) {
  const tile = tileAt(s, x, y);
  if (tile === 'door') return s.open[y * s.w + x];
  return tile === 'floor' || tile === 'stairs' || tile === 'spikes';
}

function mobCanEnter(s, mob, x, y) {
  if (heroAt(s, x, y) || mobAt(s, x, y) || solidAt(s, x, y)) return false;
  if (mob.kind === 'wisp') return x > 0 && y > 0 && x < s.w - 1 && y < s.h - 1;
  if (mob.kind === 'bat') return walkable(s, x, y) || tileAt(s, x, y) === 'pit';
  return walkable(s, x, y) && !(s.spikesUp && tileAt(s, x, y) === 'spikes');
}

/** Tiles from (x,y) stepping (dx,dy), excluding the origin, for as long as `open(x,y)` holds. */
function line(x, y, dx, dy, open, max = 99) {
  const tiles = [];
  for (let i = 1; i <= max && open(x + dx * i, y + dy * i); i++) tiles.push({ x: x + dx * i, y: y + dy * i });
  return tiles;
}

const arrowLine = (s, m, dx, dy) => line(m.x, m.y, dx, dy, (x, y) => !blocksSight(s, x, y));
const chargeLine = (s, m, dx, dy) => line(m.x, m.y, dx, dy, (x, y) => walkable(s, x, y) && !solidAt(s, x, y));

function square(s, cx, cy) {
  const tiles = [];
  for (let y = cy - 1; y <= cy + 1; y++) {
    for (let x = cx - 1; x <= cx + 1; x++) if (inside(s, x, y)) tiles.push({ x, y });
  }
  return tiles;
}

// ---------------------------------------------------------------- field of view

/** Symmetric shadowcasting (after Albert Ford). Returns a boolean per tile. */
export function computeFov(s, ox, oy, radius) {
  const visible = new Array(s.w * s.h).fill(false);
  visible[oy * s.w + ox] = true;
  const limit = (radius + 0.5) ** 2;
  for (const [ax, ay, bx, by] of [[1, 0, 0, -1], [1, 0, 0, 1], [0, 1, 1, 0], [0, 1, -1, 0]]) {
    // (ax,ay) runs along a row, (bx,by) points away from the origin.
    const scan = (depth, start, end) => {
      if (depth > radius) return;
      let prevWall = null;
      const last = Math.ceil(depth * end - 0.5);
      for (let col = Math.floor(depth * start + 0.5); col <= last; col++) {
        const x = ox + ax * col + bx * depth;
        const y = oy + ay * col + by * depth;
        const wall = !inside(s, x, y) || blocksSight(s, x, y);
        const symmetric = col >= depth * start && col <= depth * end;
        if ((wall || symmetric) && inside(s, x, y) && col * col + depth * depth <= limit) visible[y * s.w + x] = true;
        const slope = (2 * col - 1) / (2 * depth);
        if (prevWall === true && !wall) start = slope;
        if (prevWall === false && wall) scan(depth + 1, start, slope);
        prevWall = wall;
      }
      if (prevWall === false) scan(depth + 1, start, end);
    };
    scan(1, -1, 1);
  }
  return visible;
}

// ---------------------------------------------------------------- setup

function newMob(s, kind, x, y) {
  return {
    id: s.nextId++, kind, x, y, hp: MOB_HP[kind], maxHp: MOB_HP[kind], awake: false, frozen: 0, stun: 0,
    rest: false, cool: false, hidden: kind === 'mimic', intent: null, beat: 0, summons: 0,
  };
}

export function createState(level, carry) {
  const from = carry ?? level.loadout ?? {};
  const maxHp = from.maxHp ?? 5;
  const boons = [...(from.boons ?? [])];
  const hero = {
    id: 0, x: level.start.x, y: level.start.y,
    hp: from.hp ?? maxHp, maxHp, atk: from.atk ?? 1, keys: 0,
    inv: { potion: 0, bomb: 0, knife: 0, blink: 0, frost: 0, ...from.inv },
    boons, light: (level.light ?? 5) + (boons.includes('bright') ? 2 : 0),
    shield: boons.includes('aegis'), phoenixUsed: Boolean(from.phoenixUsed), leech: from.leech ?? 0,
  };
  if (boons.includes('bombbag')) hero.inv.bomb++;
  const s = {
    w: level.w, h: level.h, name: level.name ?? '', biome: level.biome ?? 'crypt', tip: level.tip ?? '',
    par: level.par ?? 0, rng: hashString(String(level.seed ?? 'emberdeep')), nextId: 1,
    tiles: level.tiles.slice(), open: new Array(level.tiles.length).fill(false),
    visible: [], seen: new Array(level.tiles.length).fill(false),
    hero, mobs: [], items: [], status: 'play', choices: [],
    turns: 0, tick: 0, kills: 0, gems: 0, gemsGot: 0, gemsTotal: 0, score: 0,
    spikePeriod: level.spikePeriod ?? 3, spikesUp: false, spikesRise: false, quickReady: false, threats: [],
  };
  s.mobs = level.mobs.map((m) => newMob(s, m.kind, m.x, m.y));
  s.items = level.items.map((i) => ({ ...i, id: s.nextId++ }));
  s.gemsTotal = s.items.filter((i) => i.kind === 'gem').length;
  refresh(s, []);
  return s;
}

/** What the hero takes to the next floor. */
export function carryOf(s) {
  const { hp, maxHp, atk, inv, boons, phoenixUsed, leech } = s.hero;
  return { hp, maxHp, atk, inv: { ...inv }, boons: [...boons], phoenixUsed, leech };
}

// Recomputes everything derived from the board: sight, waking and threats.
function refresh(s, events) {
  const { hero } = s;
  s.visible = computeFov(s, hero.x, hero.y, hero.light);
  s.visible.forEach((v, i) => { if (v) s.seen[i] = true; });
  for (const m of s.mobs) {
    if (m.awake || m.hidden || !s.visible[m.y * s.w + m.x]) continue;
    m.awake = true;
    events.push({ type: 'wake', phase: 2, id: m.id });
  }
  s.spikesUp = s.tick > 0 && s.tick % s.spikePeriod === 0;
  s.spikesRise = (s.tick + 1) % s.spikePeriod === 0;
  s.quickReady = has(s, 'quick') && (s.turns + 1) % 6 === 0;
  s.threats = [];
  if (s.status !== 'play' && s.status !== 'choosing') return;
  const add = (tiles, source, damage, id) => {
    for (const { x, y } of tiles) s.threats.push({ x, y, source, damage, id });
  };
  for (const m of s.mobs) {
    if (m.intent) add(intentTiles(s, m), m.intent.type, m.intent.type === 'arrow' ? 1 : 2, m.id);
  }
  if (s.spikesRise) {
    s.tiles.forEach((tile, i) => {
      if (tile === 'spikes') add([{ x: i % s.w, y: Math.floor(i / s.w) }], 'spikes', 1);
    });
  }
}

function intentTiles(s, m) {
  const { type, dx, dy, tiles } = m.intent;
  if (type === 'arrow') return arrowLine(s, m, dx, dy);
  if (type === 'charge') return chargeLine(s, m, dx, dy);
  if (type === 'blast') return square(s, m.x, m.y);
  return tiles;
}

// ---------------------------------------------------------------- legality

function blinkTarget(s, dx, dy) {
  const { x, y } = s.hero;
  const flight = line(x, y, dx, dy, (tx, ty) => walkable(s, tx, ty) || tileAt(s, tx, ty) === 'pit', 4);
  return flight.findLast((t) => walkable(s, t.x, t.y) && !mobAt(s, t.x, t.y) && !solidAt(s, t.x, t.y));
}

function thrownPath(s, dx, dy, range) {
  const path = [];
  for (const t of line(s.hero.x, s.hero.y, dx, dy, (x, y) => !blocksSight(s, x, y), range)) {
    path.push(t);
    if (mobAt(s, t.x, t.y)) break;
  }
  return path;
}

function canLunge(s, dx, dy) {
  const { x, y } = s.hero;
  const [nx, ny] = [x + dx, y + dy];
  const far = mobAt(s, x + 2 * dx, y + 2 * dy);
  return has(s, 'lunge') && far && !far.hidden && walkable(s, nx, ny) && !mobAt(s, nx, ny) && !solidAt(s, nx, ny);
}

const isUnit = (dx, dy) => DIRS.some(([x, y]) => x === dx && y === dy);

function isLegal(s, action) {
  if (action.type === 'boon') return s.status === 'choosing' && s.choices.includes(action.id);
  if (s.status !== 'play') return false;
  const { hero } = s;
  const { type, item, dx, dy } = action;
  if (type === 'wait') return true;
  if (type === 'move') {
    if (!isUnit(dx, dy)) return false;
    const [x, y] = [hero.x + dx, hero.y + dy];
    if (mobAt(s, x, y) || solidAt(s, x, y) || walkable(s, x, y)) return true;
    return tileAt(s, x, y) === 'door' || (tileAt(s, x, y) === 'locked' && hero.keys > 0);
  }
  if (type !== 'use' || !CARRIED.includes(item) || !hero.inv[item]) return false;
  if (item === 'potion') return hero.hp < hero.maxHp;
  if (item === 'frost') return s.mobs.some((m) => !m.hidden && s.visible[m.y * s.w + m.x]);
  if (!isUnit(dx, dy)) return false;
  if (item === 'blink') return Boolean(blinkTarget(s, dx, dy));
  return thrownPath(s, dx, dy, 1).length > 0;
}

export function legalActions(s) {
  if (s.status === 'choosing') return s.choices.map((id) => ({ type: 'boon', id }));
  const actions = [{ type: 'wait' }];
  for (const [dx, dy] of DIRS) {
    actions.push({ type: 'move', dx, dy });
    for (const item of ['bomb', 'knife', 'blink']) actions.push({ type: 'use', item, dx, dy });
  }
  actions.push({ type: 'use', item: 'potion' }, { type: 'use', item: 'frost' });
  return actions.filter((a) => isLegal(s, a));
}

// ---------------------------------------------------------------- damage

function hurtHero(c, amount, by) {
  const { s } = c;
  const { hero } = s;
  if (s.status !== 'play') return;
  if (hero.shield) {
    hero.shield = false;
    c.emit('block', { id: 0 });
    return;
  }
  hero.hp = Math.max(0, hero.hp - amount);
  c.emit('hurt', { id: 0, amount, hp: hero.hp, by });
  if (hero.hp > 0) return;
  if (has(s, 'phoenix') && !hero.phoenixUsed) {
    hero.phoenixUsed = true;
    hero.hp = Math.min(2, hero.maxHp);
    c.emit('revive', { id: 0, hp: hero.hp });
    return;
  }
  s.status = 'dead';
  c.emit('dead', { by });
}

function heal(c, amount) {
  const { hero } = c.s;
  const gained = Math.min(amount, hero.maxHp - hero.hp);
  if (gained <= 0) return;
  hero.hp += gained;
  c.emit('heal', { id: 0, amount: gained, hp: hero.hp });
}

function reveal(c, m) {
  m.hidden = false;
  m.awake = true;
  c.emit('reveal', { id: m.id, at: { x: m.x, y: m.y } });
}

function hurtMob(c, m, amount, by) {
  if (!c.s.mobs.includes(m)) return;
  if (m.hidden) reveal(c, m);
  m.awake = true;
  m.hp = Math.max(0, m.hp - amount);
  c.emit('hurt', { id: m.id, amount, hp: m.hp, by });
  if (m.hp === 0) killMob(c, m, by);
}

function killMob(c, m, by) {
  const { s } = c;
  s.mobs.splice(s.mobs.indexOf(m), 1);
  c.emit('die', { id: m.id, kind: m.kind, at: { x: m.x, y: m.y } });
  // A spark that burns itself out is not the hero's kill.
  if (by !== 'fuse') {
    s.kills++;
    s.score += 5;
    if (m.kind === 'mimic') s.gems += 3;
    if (has(s, 'leech') && ++s.hero.leech % 5 === 0) heal(c, 1);
  }
  if (m.kind === 'king' && s.status === 'play') {
    s.status = 'won';
    c.emit('win', {});
  }
  if (m.kind === 'spark' && (m.intent || by === 'blast' || by === 'fuse')) explode(c, m.x, m.y);
}

function explode(c, x, y) {
  const { s } = c;
  const tiles = square(s, x, y);
  c.emit('explode', { at: { x, y }, tiles });
  for (const t of tiles) {
    if (tileAt(s, t.x, t.y) !== 'cracked') continue;
    s.tiles[t.y * s.w + t.x] = 'floor';
    c.emit('destroy', { at: t });
  }
  const hit = (t) => tiles.some((u) => u.x === t.x && u.y === t.y);
  for (const m of s.mobs.filter(hit)) hurtMob(c, m, 2, 'blast');
  if (hit(s.hero)) hurtHero(c, 2, 'blast');
}

function strike(c, target) {
  const { s } = c;
  const { hero } = s;
  c.emit('attack', { id: 0, target: target.id, dir: { dx: Math.sign(target.x - hero.x), dy: Math.sign(target.y - hero.y) } });
  const beside = has(s, 'cleave') ? s.mobs.filter((m) => m !== target && !m.hidden && manhattan(m, hero) === 1) : [];
  for (const m of [target, ...beside]) hurtMob(c, m, hero.atk, 'hero');
}

// ---------------------------------------------------------------- hero

function collect(c, item, from) {
  const { s } = c;
  const { hero } = s;
  if (item.kind === 'chest' || item.kind === 'shrine' || (item.kind === 'heart' && hero.hp >= hero.maxHp)) return;
  s.items.splice(s.items.indexOf(item), 1);
  c.emit('pickup', { item: { id: item.id, kind: item.kind }, at: from });
  if (item.kind === 'gem') {
    s.gems++;
    s.gemsGot++;
    s.score += 10;
  } else if (item.kind === 'heart') heal(c, 1);
  else if (item.kind === 'key') hero.keys++;
  else hero.inv[item.kind]++;
}

function enter(c, x, y, how) {
  const { s } = c;
  const { hero } = s;
  c.emit('move', { id: 0, from: { x: hero.x, y: hero.y }, to: { x, y }, how });
  hero.x = x;
  hero.y = y;
  if (tileAt(s, x, y) === 'spikes' && s.spikesUp) hurtHero(c, 1, 'spikes');
  if (s.status !== 'play') return;
  const item = itemAt(s, x, y);
  if (item) collect(c, item, { x, y });
  if (has(s, 'magnet')) {
    const near = s.items.filter((i) => i.kind === 'gem' && manhattan(i, hero) <= 2 && s.visible[i.y * s.w + i.x]);
    for (const gem of near) collect(c, gem, { x: gem.x, y: gem.y });
  }
  if (tileAt(s, x, y) === 'stairs') {
    s.status = 'floorDone';
    c.emit('floorDone', { at: { x, y } });
  }
}

function openSolid(c, item) {
  const { s } = c;
  const at = { x: item.x, y: item.y };
  s.items.splice(s.items.indexOf(item), 1);
  if (item.kind === 'chest') {
    const loot = item.loot ?? (random(s) < 0.35 ? 'gems' : CARRIED[randInt(s, CARRIED.length)]);
    c.emit('open', { at, tile: 'chest', loot });
    if (loot === 'gems') {
      s.gems += 3;
      s.score += 30;
    } else if (loot === 'key') s.hero.keys++;
    else s.hero.inv[loot]++;
    return;
  }
  c.emit('open', { at, tile: 'shrine' });
  const pool = Object.keys(BOONS).filter((id) => REPEATABLE.includes(id) || !has(s, id));
  s.choices = [];
  while (s.choices.length < 3 && pool.length) s.choices.push(...pool.splice(randInt(s, pool.length), 1));
  s.status = 'choosing';
  c.emit('boonOffer', { choices: s.choices.slice() });
}

function takeBoon(c, id) {
  const { s } = c;
  const { hero } = s;
  hero.boons.push(id);
  s.choices = [];
  s.status = 'play';
  c.emit('boon', { id });
  if (id === 'hearty') {
    hero.maxHp++;
    heal(c, hero.maxHp);
  } else if (id === 'edge') hero.atk++;
  else if (id === 'bright') hero.light += 2;
  else if (id === 'aegis') hero.shield = true;
  else if (id === 'bombbag') hero.inv.bomb++;
}

function move(c, dx, dy) {
  const { s } = c;
  const { hero } = s;
  const [x, y] = [hero.x + dx, hero.y + dy];
  const i = y * s.w + x;
  const mob = mobAt(s, x, y);
  if (mob) return strike(c, mob);
  if (canLunge(s, dx, dy)) {
    const far = mobAt(s, x + dx, y + dy);
    enter(c, x, y, 'step');
    if (s.status === 'play') strike(c, far);
    return;
  }
  if (solidAt(s, x, y)) return openSolid(c, itemAt(s, x, y));
  if (s.tiles[i] === 'locked') {
    hero.keys--;
    s.tiles[i] = 'door';
    s.open[i] = true;
    c.emit('open', { at: { x, y }, tile: 'locked' });
    return;
  }
  if (s.tiles[i] === 'door' && !s.open[i]) {
    s.open[i] = true;
    c.emit('open', { at: { x, y }, tile: 'door' });
  }
  enter(c, x, y, 'step');
}

function use(c, item, dx, dy) {
  const { s } = c;
  const { hero } = s;
  c.emit('use', { item });
  const from = { x: hero.x, y: hero.y };
  if (item === 'potion') heal(c, 3);
  if (item === 'frost') {
    const seen = s.mobs.filter((m) => !m.hidden && s.visible[m.y * s.w + m.x]);
    for (const m of seen) {
      // One extra, since this same turn's mob phase uses one up.
      m.frozen = m.kind === 'king' ? 2 : 4;
      m.intent = null;
      m.awake = true;
    }
    c.emit('freeze', { ids: seen.map((m) => m.id) });
  }
  if (item === 'bomb' || item === 'knife') {
    const path = thrownPath(s, dx, dy, item === 'bomb' ? 3 : 99);
    const end = path.at(-1);
    c.emit('throw', { item, from, path });
    const mob = mobAt(s, end.x, end.y);
    if (item === 'bomb') explode(c, end.x, end.y);
    else if (mob) hurtMob(c, mob, 2, 'hero');
  }
  if (item === 'blink') {
    const to = blinkTarget(s, dx, dy);
    enter(c, to.x, to.y, 'blink');
  }
  hero.inv[item]--;
}

// ---------------------------------------------------------------- mobs

function moveMob(c, m, x, y, how = 'step') {
  c.emit('move', { id: m.id, from: { x: m.x, y: m.y }, to: { x, y }, how });
  m.x = x;
  m.y = y;
}

// Walking distance to the hero, ignoring other mobs so that crowds still queue up sensibly.
function distances(s, m) {
  const dist = new Array(s.w * s.h).fill(Infinity);
  const start = s.hero.y * s.w + s.hero.x;
  dist[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    if (dist[i] >= 16) continue;
    for (const [dx, dy] of DIRS) {
      const x = (i % s.w) + dx;
      const y = Math.floor(i / s.w) + dy;
      const j = y * s.w + x;
      if (!walkable(s, x, y) || solidAt(s, x, y) || dist[j] <= dist[i] + 1) continue;
      dist[j] = dist[i] + 1;
      queue.push(j);
    }
  }
  return dist;
}

const neighbours = (s, m) =>
  DIRS.map(([dx, dy]) => ({ x: m.x + dx, y: m.y + dy })).filter((t) => mobCanEnter(s, m, t.x, t.y));

// The neighbour with the lowest score, if it beats `current`.
function moveBest(c, m, score, current) {
  let best = null;
  let bestScore = current;
  for (const t of neighbours(c.s, m)) {
    const value = score(t);
    if (value < bestScore) [best, bestScore] = [t, value];
  }
  if (best) moveMob(c, m, best.x, best.y);
  return Boolean(best);
}

function chase(c, m) {
  const { s } = c;
  const { hero } = s;
  // Longer axis first: breaks ties toward a diagonal approach, which reads as deliberate.
  const straight = (t) => manhattan(t, hero) + Math.min(Math.abs(t.x - hero.x), Math.abs(t.y - hero.y)) / 100;
  if (!FLYERS.includes(m.kind)) {
    const dist = distances(s, m);
    const here = dist[m.y * s.w + m.x];
    if (here < Infinity) {
      moveBest(c, m, (t) => dist[t.y * s.w + t.x] + straight(t) / 1000, here);
      return;
    }
  }
  moveBest(c, m, straight, straight(m));
}

function melee(c, m) {
  const { s } = c;
  c.emit('attack', { id: m.id, target: 0, dir: { dx: s.hero.x - m.x, dy: s.hero.y - m.y } });
  hurtHero(c, 1, m.kind);
  if (has(s, 'thorns')) hurtMob(c, m, 1, 'thorns');
}

function telegraph(c, m, intent) {
  m.intent = intent;
  c.emit('telegraph', { id: m.id, kind: intent.type, tiles: intentTiles(c.s, m) });
}

// Direction toward the hero if they share a row or column with `open` tiles all the way.
function aim(s, m, open, range) {
  const { hero } = s;
  if (m.x !== hero.x && m.y !== hero.y) return null;
  const distance = manhattan(m, hero);
  if (distance > range) return null;
  const dx = Math.sign(hero.x - m.x);
  const dy = Math.sign(hero.y - m.y);
  return line(m.x, m.y, dx, dy, open, distance - 1).length === distance - 1 ? { dx, dy } : null;
}

function summon(c, king) {
  const { s } = c;
  const kind = king.summons++ % 2 ? 'skeleton' : 'spark';
  const spots = [];
  for (let y = king.y - 2; y <= king.y + 2; y++) {
    for (let x = king.x - 2; x <= king.x + 2; x++) {
      if (walkable(s, x, y) && !mobAt(s, x, y) && !solidAt(s, x, y) && manhattan({ x, y }, s.hero) > 2) spots.push({ x, y });
    }
  }
  for (let n = 0; n < 2 && spots.length && s.mobs.length < 5; n++) {
    const [spot] = spots.splice(randInt(s, spots.length), 1);
    const mob = newMob(s, kind, spot.x, spot.y);
    mob.awake = true;
    s.mobs.push(mob);
    c.emit('spawn', { id: mob.id, kind, at: spot });
  }
}

function kingTurn(c, king) {
  const { s } = c;
  const beat = ['step', 'cross', 'summon', 'step', 'ring'][king.beat];
  king.beat = (king.beat + 1) % 5;
  const clear = (x, y) => inside(s, x, y) && !blocksSight(s, x, y);
  if (beat === 'cross') {
    telegraph(c, king, { type: 'slam', tiles: DIRS.flatMap(([dx, dy]) => line(king.x, king.y, dx, dy, clear)) });
  } else if (beat === 'ring') {
    const tiles = [];
    for (let y = king.y - 2; y <= king.y + 2; y++) {
      for (let x = king.x - 2; x <= king.x + 2; x++) {
        if (Math.max(Math.abs(x - king.x), Math.abs(y - king.y)) === 2 && clear(x, y)) tiles.push({ x, y });
      }
    }
    telegraph(c, king, { type: 'slam', tiles });
  } else if (beat === 'summon') summon(c, king);
  else if (manhattan(king, s.hero) === 1) melee(c, king);
  else chase(c, king);
}

function think(c, m) {
  const { s } = c;
  const adjacent = manhattan(m, s.hero) === 1;
  switch (m.kind) {
    case 'slime':
    case 'wisp':
      m.rest = !m.rest;
      if (!m.rest) return;
      if (adjacent) melee(c, m);
      else chase(c, m);
      return;
    case 'bat':
      if (random(s) < 0.5) {
        const options = neighbours(s, m);
        if (options.length) {
          const t = options[randInt(s, options.length)];
          moveMob(c, m, t.x, t.y);
        }
      } else if (adjacent) melee(c, m);
      else chase(c, m);
      return;
    case 'archer': {
      const reloading = m.cool;
      m.cool = false;
      const dir = !reloading && aim(s, m, (x, y) => !blocksSight(s, x, y) && !mobAt(s, x, y), 6);
      if (dir) return telegraph(c, m, { type: 'arrow', ...dir });
      if (manhattan(m, s.hero) <= 2) moveBest(c, m, (t) => -manhattan(t, s.hero), -manhattan(m, s.hero));
      else {
        const offset = (t) => Math.min(Math.abs(t.x - s.hero.x), Math.abs(t.y - s.hero.y));
        if (!moveBest(c, m, offset, offset(m))) chase(c, m);
      }
      return;
    }
    case 'ram': {
      const dir = aim(s, m, (x, y) => walkable(s, x, y) && !solidAt(s, x, y), 8);
      if (dir) telegraph(c, m, { type: 'charge', ...dir });
      else chase(c, m);
      return;
    }
    case 'spark':
      if (adjacent) telegraph(c, m, { type: 'blast' });
      else chase(c, m);
      return;
    case 'mimic':
      if (adjacent) telegraph(c, m, { type: 'bite', tiles: [{ x: s.hero.x, y: s.hero.y }] });
      else chase(c, m);
      return;
    case 'king':
      kingTurn(c, m);
      return;
    case 'skeleton':
      if (adjacent) melee(c, m);
      else chase(c, m);
  }
}

// Carries out a telegraphed attack.
function resolve(c, m) {
  const { s } = c;
  const { type, dx, dy } = m.intent;
  if (type === 'blast') return killMob(c, m, 'fuse');
  const tiles = intentTiles(s, m);
  m.intent = null;
  if (type === 'arrow') {
    const stop = tiles.findIndex((t) => heroAt(s, t.x, t.y) || mobAt(s, t.x, t.y));
    const path = stop < 0 ? tiles : tiles.slice(0, stop + 1);
    c.emit('shoot', { id: m.id, path });
    m.cool = true;
    if (stop < 0) return;
    const end = path.at(-1);
    if (heroAt(s, end.x, end.y)) hurtHero(c, 1, 'archer');
    else hurtMob(c, mobAt(s, end.x, end.y), 1, 'arrow');
  } else if (type === 'charge') {
    const stop = tiles.findIndex((t) => heroAt(s, t.x, t.y) || mobAt(s, t.x, t.y));
    const run = stop < 0 ? tiles : tiles.slice(0, stop);
    if (run.length) moveMob(c, m, run.at(-1).x, run.at(-1).y, 'charge');
    if (stop < 0) {
      m.stun = 2;
      c.emit('stun', { id: m.id });
      return;
    }
    const t = tiles[stop];
    c.emit('attack', { id: m.id, target: heroAt(s, t.x, t.y) ? 0 : mobAt(s, t.x, t.y).id, dir: { dx, dy } });
    if (heroAt(s, t.x, t.y)) {
      hurtHero(c, 2, 'ram');
      if (has(s, 'thorns')) hurtMob(c, m, 1, 'thorns');
    } else hurtMob(c, mobAt(s, t.x, t.y), 2, 'charge');
  } else if (type === 'bite') {
    const [t] = tiles;
    c.emit('attack', { id: m.id, target: heroAt(s, t.x, t.y) ? 0 : null, dir: { dx: t.x - m.x, dy: t.y - m.y } });
    if (!heroAt(s, t.x, t.y)) return;
    hurtHero(c, 2, 'mimic');
    if (has(s, 'thorns')) hurtMob(c, m, 1, 'thorns');
  } else {
    c.emit('slam', { id: m.id, tiles });
    const hit = (u) => tiles.some((t) => t.x === u.x && t.y === u.y);
    for (const other of s.mobs.filter((o) => o !== m && hit(o))) hurtMob(c, other, 2, 'slam');
    if (hit(s.hero)) hurtHero(c, 2, 'slam');
  }
}

// Telegraphed attacks all land before anyone moves, so the threatened tiles never lie.
function mobPhase(c) {
  const { s } = c;
  const roster = s.mobs.slice();
  const acted = new Set();
  for (const m of roster) {
    if (s.status !== 'play') return;
    if (!m.intent || !s.mobs.includes(m)) continue;
    acted.add(m);
    resolve(c, m);
  }
  for (const m of roster) {
    if (s.status !== 'play') return;
    if (acted.has(m) || !s.mobs.includes(m)) continue;
    if (m.frozen > 0) m.frozen--;
    else if (m.stun > 0) m.stun--;
    else if (m.awake && !m.hidden) think(c, m);
  }
}

function spikes(c) {
  const { s } = c;
  s.spikesUp = s.tick % s.spikePeriod === 0;
  if (!s.tiles.includes('spikes')) return;
  if (!s.spikesUp) {
    if ((s.tick - 1) % s.spikePeriod === 0) c.emit('spikes', { up: false });
    return;
  }
  c.emit('spikes', { up: true });
  const spiked = (e) => tileAt(s, e.x, e.y) === 'spikes';
  for (const m of s.mobs.filter((o) => !FLYERS.includes(o.kind) && spiked(o))) hurtMob(c, m, 1, 'spikes');
  if (spiked(s.hero)) hurtHero(c, 1, 'spikes');
}

// ---------------------------------------------------------------- turn

export function act(s, action) {
  if (!isLegal(s, action)) return [];
  const events = [];
  const c = { s, phase: 0, emit: (type, data) => events.push({ type, phase: c.phase, ...data }) };
  if (action.type === 'boon') {
    takeBoon(c, action.id);
    refresh(s, events);
    return events;
  }
  if (action.type === 'move') move(c, action.dx, action.dy);
  else if (action.type === 'use') use(c, action.item, action.dx, action.dy);
  // Opening a shrine costs no time.
  if (s.status !== 'choosing') {
    s.turns++;
    for (const m of s.mobs) if (m.hidden && manhattan(m, s.hero) === 1) reveal(c, m);
    if (s.status === 'play') {
      if (has(s, 'quick') && s.turns % 6 === 0) c.emit('quick', {});
      else {
        s.tick++;
        c.phase = 1;
        mobPhase(c);
        c.phase = 2;
        if (s.status === 'play') spikes(c);
      }
    }
  }
  refresh(s, events);
  return events;
}

/** The first step of a shortest safe walk over seen tiles to (tx,ty), as {dx,dy}, or null. */
export function pathStep(s, tx, ty) {
  const { hero } = s;
  if (!inside(s, tx, ty) || !s.seen[ty * s.w + tx] || heroAt(s, tx, ty)) return null;
  const goal = ty * s.w + tx;
  const danger = new Set(s.threats.map((t) => t.y * s.w + t.x));
  const first = new Map([[hero.y * s.w + hero.x, null]]);
  const queue = [hero.y * s.w + hero.x];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    for (const [dx, dy] of DIRS) {
      const x = (i % s.w) + dx;
      const y = Math.floor(i / s.w) + dy;
      const j = y * s.w + x;
      if (!inside(s, x, y) || !s.seen[j] || first.has(j)) continue;
      const tile = s.tiles[j];
      const through = (walkable(s, x, y) && tile !== 'stairs' || tile === 'door')
        && !solidAt(s, x, y) && !(s.visible[j] && mobAt(s, x, y));
      const bumpable = j === goal && (walkable(s, x, y) || solidAt(s, x, y) || mobAt(s, x, y) || (tile === 'locked' && hero.keys > 0));
      if (!through && !bumpable) continue;
      if (first.get(i) === null && (danger.has(j) || (tile === 'spikes' && s.spikesUp))) continue;
      first.set(j, first.get(i) ?? { dx, dy });
      if (j === goal) return first.get(j);
      queue.push(j);
    }
  }
  return null;
}
