// The screens around a Descent: choosing who goes down, and the den, where the Shelf, the feats and the field notes are.
import { BOONS, FAMILIES, FOES, HEROES, ITEMS, KEEPSAKES, SKILLS, TIERS } from './content.js';
import { $, gems, number, paintPictures, picture } from './dom.js';
import { boonPool, buy, canBuy, FEATS, featProgress, heroOpen, keepsakeOpen, SHELF, tiersOpen } from './progress.js';
import * as store from './storage.js';

/** How a boon's rarity is called. */
export const RARITIES = ['cursed', 'common', 'uncommon', 'rare'];
const BIG_FOES = Object.keys(FOES).filter((kind) => FOES[kind].boss);

/** What the player last chose, as far as it is still allowed. */
export function chosen() {
  const profile = store.profile();
  const { hero, tier, keepsake } = store.loadout();
  return {
    hero: HEROES[hero] && heroOpen(profile, hero) ? hero : 'keeper',
    tier: Number.isInteger(tier) ? Math.max(0, Math.min(tier, tiersOpen(profile))) : 0,
    keepsake: KEEPSAKES[keepsake] && keepsakeOpen(profile, keepsake) ? keepsake : 'none',
  };
}

/** A boon as a card. */
export function boonCard(id, { tag = 'button', attributes = '', foot = '' } = {}) {
  const { name, text, fam, rarity } = BOONS[id];
  return `<${tag} class="card ${RARITIES[rarity]}" ${attributes}>${picture(id, 56)}
    <span><em>${RARITIES[rarity]}${rarity ? ` · ${FAMILIES[fam]}` : ''}</em><b>${name}</b><small>${text}</small>${foot}</span></${tag}>`;
}

// ---------------------------------------------------------------- setting out

const hearts = (n) => picture('heart', 20).repeat(n);

const PLURALS = { potion: 'potions', bomb: 'bombs', knife: 'knives', blink: 'blink scrolls', frost: 'frosts' };

function heroPanel(id, open) {
  const { name, hp, skill, inv, gems: purse, knack, how } = HEROES[id];
  const kit = Object.entries(inv).map(([item, n]) => `${n > 1 ? n : 'a'} ${n > 1 ? PLURALS[item] : ITEMS[item].name.toLowerCase()}`);
  if (purse) kit.push(`${purse} gems`);
  return `<h3>${name}</h3>${open ? `<div class="hearts-row">${hearts(hp)}</div>` : `<p>Locked. ${how}</p>`}
    <p class="knack">${knack}</p>
    <div class="line">${picture(skill, 40)}<span><b>${SKILLS[skill].name}</b><small>${SKILLS[skill].text}</small></span></div>
    <p><small>Carries ${kit.join(' and ')}.</small></p>`;
}

export function showSetup() {
  const profile = store.profile();
  const { hero, tier, keepsake } = chosen();
  const top = tiersOpen(profile);
  const root = $('#setup-body');
  root.innerHTML = `
    <div class="heroes">${Object.keys(HEROES).map((id) => {
      const open = heroOpen(profile, id);
      return `<button data-hero="${id}" class="${id === hero ? 'on' : ''} ${open ? '' : 'locked'}" aria-pressed="${id === hero}" aria-label="${HEROES[id].name}">${picture(id, 54)}</button>`;
    }).join('')}</div>
    <div class="panel" id="hero-panel">${heroPanel(hero, true)}</div>
    <div class="panel tier">
      <button class="round" data-tier="-1" aria-label="Easier" ${tier ? '' : 'disabled'}>−</button>
      <span><b>${TIERS[tier].name}</b><small>${TIERS[tier].text}${tier < top ? '' : top < TIERS.length - 1 ? '<br>Win here to go deeper.' : ''}</small></span>
      <button class="round" data-tier="1" aria-label="Harder" ${tier < top ? '' : 'disabled'}>+</button>
    </div>
    <div class="panel keepsakes"><b>Keepsake</b>
      <div class="row">${Object.keys(KEEPSAKES).filter((id) => keepsakeOpen(profile, id)).map((id) =>
        `<button data-keepsake="${id}" class="${id === keepsake ? 'on' : ''}" aria-pressed="${id === keepsake}" aria-label="${KEEPSAKES[id].name}">${id === 'none' ? '<span class="nothing"></span>' : picture(KEEPSAKES[id].icon, 34)}</button>`).join('')}</div>
      <small>${KEEPSAKES[keepsake].name}. ${KEEPSAKES[keepsake].text}${profile.bought.some((id) => KEEPSAKES[id]) ? '' : ' There are more on the Shelf.'}</small>
    </div>`;
  paintPictures(root);
}

$('#setup-body').addEventListener('click', (event) => {
  const el = event.target.closest('button');
  if (!el) return;
  const { hero, tier, keepsake } = el.dataset;
  if (hero && !heroOpen(store.profile(), hero)) {
    $('#hero-panel').innerHTML = heroPanel(hero, false);
    paintPictures($('#hero-panel'));
    return;
  }
  if (hero) store.setLoadout({ hero });
  if (tier) store.setLoadout({ tier: chosen().tier + Number(tier) });
  if (keepsake) store.setLoadout({ keepsake });
  showSetup();
});

// ---------------------------------------------------------------- the den

const TABS = { shelf: 'Shelf', feats: 'Feats', foes: 'Foes', boons: 'Boons' };
let tab = 'shelf';

const pages = {
  shelf(profile) {
    const row = (id) => {
      const owned = profile.bought.includes(id);
      const attributes = owned ? 'disabled' : `data-buy="${id}" ${canBuy(profile, id) ? '' : 'aria-disabled="true"'}`;
      const price = owned ? '<span class="owned">Yours</span>' : gems((BOONS[id] ?? KEEPSAKES[id]).price);
      if (BOONS[id]) return boonCard(id, { attributes, foot: price });
      const { name, text, icon } = KEEPSAKES[id];
      return `<button class="card keepsake" ${attributes}>${picture(icon, 56)}<span><em>keepsake</em><b>${name}</b><small>${text}</small>${price}</span></button>`;
    };
    return `<p>Every run brings home a share of its gems. Boons bought here can turn up in a Descent, and a keepsake goes down with you.</p>${SHELF.map(row).join('')}`;
  },
  feats: (profile) => Object.entries(FEATS).map(([id, { name, text, hero, gems: pay }]) => {
    const done = profile.feats.includes(id);
    const progress = featProgress(profile, id);
    const bar = progress && !done ? `<span class="bar-fill"><i style="width:${(100 * progress[0]) / progress[1]}%"></i></span><small>${progress[0]} of ${progress[1]}</small>` : '';
    return `<div class="card ${done ? 'done' : 'todo'}">${picture(hero ?? 'gem', 48)}<span><b>${name}</b><small>${text}</small>${bar}
      <span class="reward">${done ? 'Done' : hero ? `Opens ${HEROES[hero].name}` : gems(pay)}</span></span></div>`;
  }).join(''),
  foes: (profile) => [...Object.keys(FOES).filter((kind) => !BIG_FOES.includes(kind)), ...BIG_FOES].map((kind) => {
    if (!profile.met.includes(kind)) return `<div class="card todo"><i class="pic unknown">?</i><span><b>Not met yet</b></span></div>`;
    const felled = profile.life[`foe:${kind}`] ?? 0;
    return `<div class="card">${picture(kind, 56)}<span><b>${FOES[kind].name}</b><small>${FOES[kind].text}</small><small class="count">${FOES[kind].hp} health · felled ${felled}</small></span></div>`;
  }).join(''),
  boons(profile) {
    const pool = boonPool(profile);
    return Object.keys(FAMILIES).map((fam) => `<h3>${FAMILIES[fam]}</h3>${Object.keys(BOONS).filter((id) => BOONS[id].fam === fam).map((id) =>
      boonCard(id, { tag: 'div', foot: pool.includes(id) ? (profile.taken[id] ? `<small class="count">taken ${number(profile.taken[id])}</small>` : '') : '<small class="count">on the Shelf</small>' })).join('')}`).join('');
  },
};

export function showDen(open = tab) {
  tab = open;
  const profile = store.profile();
  $('#den-gems').innerHTML = gems(profile.gems);
  $('#den-tabs').innerHTML = Object.entries(TABS).map(([id, label]) => `<button data-tab="${id}" class="${id === tab ? 'on' : ''}" aria-pressed="${id === tab}">${label}</button>`).join('');
  $('#den-body').innerHTML = pages[tab](profile);
  paintPictures($('#den'));
}

export function listenDen(audio) {
  $('#den-tabs').addEventListener('click', (event) => {
    const el = event.target.closest('[data-tab]');
    if (!el) return;
    showDen(el.dataset.tab);
    $('#den-body').scrollTop = 0;
  });
  $('#den-body').addEventListener('click', (event) => {
    const el = event.target.closest('[data-buy]');
    if (!el) return;
    const bought = buy(store.profile(), el.dataset.buy);
    audio.play(bought ? 'unlock' : 'deny');
    if (!bought) return;
    store.saveProfile();
    const { scrollTop } = $('#den-body');
    showDen();
    $('#den-body').scrollTop = scrollTop;
  });
}

/** Something on the Shelf can be afforded. */
export const shelfCalls = () => SHELF.some((id) => canBuy(store.profile(), id));

