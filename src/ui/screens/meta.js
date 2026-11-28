import { h, img, button, clear } from '../dom.js';
import { pips } from '../widgets.js';
import { creatureCanvas, heroCanvas } from '../portraits.js';
import { iconURL } from '../../render/icons.js';
import { formatNumber, formatTime } from '../../core/math.js';
import { SHOP_UPGRADES, upgradeCost } from '../../data/shop.js';
import { WEAPONS, BASE_WEAPON_IDS } from '../../data/weapons.js';
import { PASSIVES } from '../../data/passives.js';
import { ENEMIES } from '../../data/enemies.js';
import { ACHIEVEMENTS } from '../../data/achievements.js';
import { CHARACTERS, CHARACTER_ORDER } from '../../data/characters.js';

const goldBadge = (gold) => h('div', { class: 'gold-badge' }, img(iconURL('coin', 48), 'ico'), h('span', {}, formatNumber(gold)));

export function shopScreen(ui) {
  const g = ui.game, save = g.save;
  const grid = h('div', { class: 'shop-grid' });
  const goldEl = h('div', { class: 'corner-tr' });
  let focusId = null;
  const render = () => {
    goldEl.replaceChildren(goldBadge(save.data.gold));
    clear(grid);
    for (const up of SHOP_UPGRADES) {
      const rank = save.upgradeRank(up.id), maxed = rank >= up.max, cost = upgradeCost(up, rank);
      const afford = save.data.gold >= cost;
      const card = h('div', { class: 'shop-card focusable' + (maxed ? ' maxed' : afford ? ' afford' : ''), 'data-id': up.id, 'data-autofocus': up.id === (focusId || SHOP_UPGRADES[0].id) ? '1' : null },
        img(iconURL(up.icon, 64), 'ico-lg'),
        h('div', { class: 'shop-info' }, h('b', {}, up.name), h('div', { class: 'muted small' }, up.desc), pips(rank, up.max)),
        h('div', { class: 'shop-cost' }, maxed ? 'MAX' : [img(iconURL('coin', 32), 'ico'), formatNumber(cost)]));
      card.addEventListener('click', () => {
        focusId = up.id;
        if (maxed || !afford) { g.audio.play('uiDeny'); return; }
        save.data.gold -= cost; save.data.upgrades[up.id] = rank + 1; save.save();
        g.audio.play('purchase');
        render();
        ui.nav.setRoot(el);
      });
      grid.append(card);
    }
  };
  const refund = () => {
    let total = 0;
    for (const up of SHOP_UPGRADES) for (let r = 0; r < save.upgradeRank(up.id); r++) total += upgradeCost(up, r);
    if (!total) { g.audio.play('uiDeny'); return; }
    ui.confirm('Refund all upgrades?', `You will get back ${formatNumber(total)} gold.`, () => { save.data.gold += total; save.data.upgrades = {}; save.save(); g.audio.play('gold'); render(); ui.nav.setRoot(el); }, 'Refund');
  };
  const el = h('div', { class: 'screen shop-screen' },
    h('div', { class: 'screen-header' }, button('‹ Back', () => ui.showTitle(), { class: 'ghost' }), h('h1', {}, 'The Armory'), button('Refund All', refund, { class: 'ghost small' })),
    h('p', { class: 'muted center' }, 'Permanent upgrades for every captain. Gold is earned in runs and kept even when you fall.'),
    grid, goldEl);
  render();
  return { el, onBack: () => ui.showTitle() };
}

export function codexScreen(ui) {
  const g = ui.game, sd = g.save.data;
  const tabs = ['Weapons', 'Items', 'Bestiary', 'Records'];
  let tab = 0;
  const body = h('div', { class: 'codex-body' });
  const tabBar = h('div', { class: 'tabs' });
  const seen = (kind, id) => (sd.codex[kind][id] || 0) > 0;

  const renderTab = () => {
    tabBar.replaceChildren(...tabs.map((t, i) => button(t, () => { tab = i; renderTab(); ui.nav.setRoot(el); }, { class: 'tab' + (i === tab ? ' active' : ''), autofocus: i === tab })));
    clear(body);
    if (tab === 0) {
      for (const id of BASE_WEAPON_IDS) {
        const w = WEAPONS[id], evo = WEAPONS[w.evolution.into], req = PASSIVES[w.evolution.requires];
        const known = seen('weapons', id), evoKnown = seen('weapons', evo.id);
        body.append(h('div', { class: 'codex-row focusable' },
          img(iconURL(w.icon, 64), 'ico-lg' + (known ? '' : ' unknown')),
          h('div', { class: 'codex-text' }, h('b', {}, known ? w.name : '???'), h('div', { class: 'muted small' }, known ? w.desc : 'Find this weapon during a run.')),
          h('div', { class: 'evo-recipe' },
            img(iconURL(w.icon, 48), 'ico' + (known ? '' : ' unknown')), h('span', {}, '+'),
            img(iconURL(req.icon, 48), 'ico'), h('span', {}, '='),
            img(iconURL(evo.icon, 48), 'ico' + (evoKnown ? '' : ' unknown')),
            h('div', { class: 'small' }, evoKnown ? evo.name : 'Max level + ' + req.name))));
      }
    } else if (tab === 1) {
      for (const p of Object.values(PASSIVES)) {
        const known = seen('passives', p.id);
        body.append(h('div', { class: 'codex-row focusable' }, img(iconURL(p.icon, 64), 'ico-lg' + (known ? '' : ' unknown')),
          h('div', { class: 'codex-text' }, h('b', {}, known ? p.name : '???'), h('div', { class: 'muted small' }, known ? p.desc + ' Max level ' + p.maxLevel + '.' : 'Pick up this item during a run.'))));
      }
    } else if (tab === 2) {
      const grid = h('div', { class: 'bestiary' });
      for (const [id, e] of Object.entries(ENEMIES)) {
        if (e.prop || id === 'tentacle') continue;
        const kills = sd.codex.enemies[id] || 0;
        grid.append(h('div', { class: 'beast focusable' + (kills ? '' : ' locked-beast') },
          creatureCanvas(g.sprites, e.sprite, e.behavior === 'boss' ? 84 : 64, 0, !kills),
          h('b', {}, kills ? e.name : '???'),
          h('div', { class: 'muted small' }, kills ? formatNumber(kills) + ' defeated' : 'Not yet encountered'),
          e.behavior === 'boss' ? h('div', { class: 'tag boss' }, 'Boss') : null));
      }
      body.append(grid);
    } else {
      const s = sd.stats;
      const rows = [['Runs', s.runs], ['Victories', s.victories], ['Deaths', s.deaths], ['Enemies defeated', formatNumber(s.totalKills)], ['Elites defeated', s.eliteKills], ['Bosses defeated', s.bossKills], ['Gold plundered', formatNumber(s.totalGold)], ['Weapons evolved', s.evolutions], ['Highest level', s.highestLevel], ['Best combo', formatNumber(s.highestCombo)], ['Longest voyage', formatTime(s.longestRun)], ['Time at sea', formatTime(s.playTime)], ['Treasures dug up', s.treasures], ['Shrines activated', s.shrines], ['Chests opened', s.chests]];
      body.append(h('div', { class: 'panel records' }, rows.map(([k, v]) => h('div', { class: 'record focusable' }, h('span', {}, k), h('b', {}, String(v))))));
    }
  };
  const el = h('div', { class: 'screen codex-screen' },
    h('div', { class: 'screen-header' }, button('‹ Back', () => ui.showTitle(), { class: 'ghost' }), h('h1', {}, "Captain's Log")),
    tabBar, body);
  renderTab();
  return { el, onBack: () => ui.showTitle(), onTab: (d) => { tab = (tab + d + tabs.length) % tabs.length; renderTab(); ui.nav.setRoot(el); } };
}

export function achievementsScreen(ui) {
  const sd = ui.game.save.data;
  const done = ACHIEVEMENTS.filter((a) => sd.achievements[a.id]).length;
  const list = h('div', { class: 'ach-grid' }, ACHIEVEMENTS.map((a) => {
    const got = !!sd.achievements[a.id];
    const r = a.reward || {};
    const reward = [r.gold ? r.gold + ' gold' : null, r.unlockStage ? 'New stage' : null, r.unlockCharacter ? 'New hero' : null].filter(Boolean).join(' · ');
    return h('div', { class: 'ach focusable' + (got ? ' got' : '') }, img(iconURL(a.icon, 64), 'ico-lg'),
      h('div', {}, h('b', {}, a.name), h('div', { class: 'muted small' }, a.desc), reward ? h('div', { class: 'reward small' }, 'Reward: ' + reward) : null),
      h('div', { class: 'ach-state' }, got ? '✔' : ''));
  }));
  const el = h('div', { class: 'screen ach-screen' },
    h('div', { class: 'screen-header' }, button('‹ Back', () => ui.showTitle(), { class: 'ghost' }), h('h1', {}, `Achievements ${done}/${ACHIEVEMENTS.length}`)),
    list);
  return { el, onBack: () => ui.showTitle() };
}
