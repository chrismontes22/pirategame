import { h, img, button, clear } from '../dom.js';
import { iconURL } from '../../render/icons.js';
import { formatNumber, formatTime } from '../../core/math.js';
import { STAT_LABELS } from '../../game/stats.js';
import { PASSIVES } from '../../data/passives.js';
import { WEAPONS } from '../../data/weapons.js';
import { CONFIG } from '../../config.js';
import { settingsScreen } from './menus.js';

function buildPanel(world) {
  const p = world.player;
  const weapons = h('div', { class: 'build-list' }, p.weapons.map((w) => h('div', { class: 'build-item' + (w.def.evolved ? ' evolved' : '') },
    img(iconURL(w.icon, 48), 'ico'), h('div', {}, h('b', {}, w.name), h('div', { class: 'muted small' }, (w.def.evolved ? 'Evolved' : 'Level ' + w.level + (w.isMax ? ' (MAX)' : '')) + ' · ' + formatNumber(w.damageDealt) + ' dmg')))));
  const passives = h('div', { class: 'build-list' }, p.passives.length ? p.passives.map((x) => h('div', { class: 'build-item' },
    img(iconURL(x.def.icon, 48), 'ico'), h('div', {}, h('b', {}, x.def.name), h('div', { class: 'muted small' }, 'Level ' + x.level + '/' + x.def.maxLevel))))
    : h('div', { class: 'muted small' }, 'No items yet'));
  const stats = h('div', { class: 'stat-grid' }, Object.entries(STAT_LABELS).map(([k, [label, fmt]]) => h('div', { class: 'stat' }, h('span', {}, label), h('b', {}, fmt(p.stats[k] ?? 0)))));
  return h('div', { class: 'build-panel' }, h('div', {}, h('h3', {}, 'Weapons'), weapons, h('h3', {}, 'Items'), passives), h('div', {}, h('h3', {}, 'Stats'), stats));
}

export function pauseScreen(ui, world, tab) {
  const g = ui.game;
  const quit = () => ui.confirm('Abandon this run?', 'You keep the gold you have collected so far.', () => g.endRun(false), 'Abandon');
  const el = h('div', { class: 'screen pause-screen' },
    h('div', { class: 'pause-col' },
      h('h1', {}, 'Paused'),
      h('div', { class: 'muted' }, world.stage.name + ' · ' + formatTime(world.time) + ' · Level ' + world.player.level),
      button('Resume', () => g.resume(), { class: 'primary', autofocus: true }),
      button('Settings', () => ui.show({ ...settingsScreen(ui, () => g.ui.showPause(world)), })),
      button('Abandon Run', quit, { class: 'danger' })),
    h('div', { class: 'panel pause-build' }, buildPanel(world)));
  return { el, onBack: () => g.resume(), onStart: () => g.resume(), onKey: (c) => { if (c === 'Tab') g.resume(); } };
}

const TYPE_CLASS = { Weapon: 'weapon', Item: 'item', Evolution: 'evolution', Bonus: 'bonus' };

function choiceCard(c, onPick, index) {
  const badge = c.kind === 'evolution' ? 'EVOLUTION' : c.isNew ? 'NEW!' : c.level ? 'LV ' + c.level : '';
  const extra = c.evolvesWith ? h('div', { class: 'card-evo' }, 'Evolves with ', img(iconURL(PASSIVES[c.evolvesWith].icon, 32), 'ico'), PASSIVES[c.evolvesWith].name) : null;
  return h('div', { class: 'choice-card focusable ' + (TYPE_CLASS[c.type] || ''), onClick: () => onPick(c), 'data-autofocus': index === 0 ? '1' : null },
    h('div', { class: 'card-key' }, String(index + 1)),
    h('div', { class: 'card-type' }, c.type),
    h('div', { class: 'card-icon' }, img(iconURL(c.icon, 128))),
    h('div', { class: 'card-name' }, c.name),
    badge ? h('div', { class: 'card-badge' }, badge) : null,
    h('div', { class: 'card-desc' }, c.desc),
    extra);
}

export function levelUpScreen(ui, world, choices, handlers) {
  const g = ui.game, p = world.player;
  let banishMode = false;
  const cards = h('div', { class: 'choice-row' });
  const controls = h('div', { class: 'row center levelup-controls' });
  const pick = (c) => {
    if (banishMode) { const next = handlers.banish(c); banishMode = false; if (next) { choices = next; render(); } return; }
    handlers.choose(c);
  };
  const render = () => {
    cards.replaceChildren(...choices.map((c, i) => choiceCard(c, pick, i)));
    cards.classList.toggle('banishing', banishMode);
    const inp = g.input;
    controls.replaceChildren(
      button(`Reroll (${p.rerolls})  [${inp.prompt('reroll')}]`, reroll, { disabled: p.rerolls <= 0, class: 'small' }),
      button(`Skip (${p.skips})  [${inp.prompt('skip')}]`, skip, { disabled: p.skips <= 0, class: 'small' }),
      button(banishMode ? 'Cancel Banish' : `Banish (${p.banishes})`, () => { banishMode = !banishMode; render(); }, { disabled: p.banishes <= 0 && !banishMode, class: 'small' + (banishMode ? ' danger' : '') }));
    ui.nav.setRoot(el);
  };
  const reroll = () => { const next = handlers.reroll(); if (next) { choices = next; render(); g.audio.play('chestItem', { pitch: 1.3 }); } else g.audio.play('uiDeny'); };
  const skip = () => { if (!handlers.skip()) g.audio.play('uiDeny'); };
  const owned = h('div', { class: 'owned-row' },
    p.weapons.map((w) => h('div', { class: 'mini-slot' }, img(iconURL(w.icon, 48)), h('span', {}, w.def.evolved ? '★' : w.level))),
    h('div', { class: 'sep' }),
    p.passives.map((x) => h('div', { class: 'mini-slot' }, img(iconURL(x.def.icon, 48)), h('span', {}, x.level))));
  const el = h('div', { class: 'screen levelup-screen' },
    h('div', { class: 'levelup-burst' }),
    h('h1', { class: 'levelup-title' }, 'Level Up!'),
    h('div', { class: 'levelup-sub' }, 'Level ' + p.level + ' — choose a reward'),
    cards, controls, owned);
  render();
  return {
    el,
    onKey: (code) => {
      const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 }[code];
      if (n !== undefined && choices[n]) pick(choices[n]);
      if (code === 'KeyR') reroll();
      if (code === 'KeyF') skip();
    },
    onAlt: (n) => (n === 1 ? reroll() : skip()),
  };
}

export function chestScreen(ui, world, contents, onDone) {
  const g = ui.game;
  const items = h('div', { class: 'chest-items' });
  const goldEl = h('div', { class: 'chest-gold' });
  const cont = button('Continue', () => finish(), { class: 'primary hidden', autofocus: true });
  const chestImg = img(iconURL(contents.tier === 'normal' ? 'chest' : 'chest', 256), 'chest-img');
  const el = h('div', { class: 'screen chest-screen tier-' + contents.tier },
    h('div', { class: 'chest-rays' }),
    h('h1', {}, contents.tier === 'final' ? 'Legendary Treasure!' : contents.tier === 'boss' ? 'Boss Treasure!' : 'Treasure Chest!'),
    h('div', { class: 'chest-stage' }, chestImg), items, goldEl, cont);
  let t = 0, revealed = 0, done = false, goldShown = 0;
  const reveal = () => {
    const it = contents.items[revealed++];
    const evo = it.kind === 'evolution';
    items.append(h('div', { class: 'chest-item' + (evo ? ' evolution' : '') }, img(iconURL(it.icon, 96)), h('b', {}, it.name), h('span', { class: 'small' }, evo ? 'EVOLVED!' : it.level ? 'Level ' + it.level : ''), h('div', { class: 'muted small' }, it.desc)));
    g.audio.play(evo ? 'evolve' : 'chestItem', { pitch: 1 + revealed * 0.08 });
  };
  const finishReveal = () => { while (revealed < contents.items.length) reveal(); goldShown = contents.gold; done = true; cont.classList.remove('hidden'); el.classList.add('open'); ui.nav.setRoot(el); };
  const finish = () => { if (!done) { finishReveal(); return; } onDone(); };
  return {
    el,
    update(dt) {
      t += dt;
      if (t > 0.9) el.classList.add('open');
      if (!done && t > 1.0 + revealed * 0.45 && revealed < contents.items.length) reveal();
      if (t > 1.0 && goldShown < contents.gold) { goldShown = Math.min(contents.gold, goldShown + Math.max(1, contents.gold * dt * 1.5)); }
      goldEl.replaceChildren(img(iconURL('coin', 32), 'ico'), '+' + Math.round(goldShown) + ' gold');
      if (!done && revealed >= contents.items.length && t > 1.2 + revealed * 0.45) { done = true; cont.classList.remove('hidden'); ui.nav.setRoot(el); }
    },
    onConfirm: () => { finish(); return true; },
    onBack: () => finish(),
  };
}

export function resultsScreen(ui, world, info) {
  const g = ui.game, p = world.player;
  const rows = [['Time survived', formatTime(world.time)], ['Level reached', p.level], ['Enemies defeated', formatNumber(world.stats.kills)], ['Best combo', formatNumber(world.stats.maxCombo)], ['Gold plundered', formatNumber(info.gold)], ['Damage taken', formatNumber(world.stats.damageTaken)], ['Elites & bosses', world.stats.elites + world.stats.bosses], ['Weapons evolved', world.stats.evolutions]];
  const sources = [...p.weapons, world.abilitySource].filter((w) => w.damageDealt > 0).sort((a, b) => b.damageDealt - a.damageDealt);
  const table = h('table', { class: 'dmg-table' },
    h('tr', {}, h('th', {}, ''), h('th', {}, 'Source'), h('th', {}, 'Damage'), h('th', {}, 'DPS'), h('th', {}, 'Kills')),
    sources.map((w) => h('tr', {}, h('td', {}, img(iconURL(w.icon, 48), 'ico')), h('td', {}, w.name + (w.level ? (w.def?.evolved ? ' ★' : ' Lv' + w.level) : '')), h('td', {}, formatNumber(w.damageDealt)), h('td', {}, formatNumber(w.damageDealt / Math.max(1, world.time - (w.acquiredAt || 0)))), h('td', {}, formatNumber(w.kills || 0)))));
  const el = h('div', { class: 'screen results-screen ' + (info.victory ? 'win' : 'lose') },
    h('h1', { class: 'results-title' }, info.victory ? 'Victory!' : 'You Have Fallen'),
    h('div', { class: 'muted' }, p.char.name + ' · ' + world.stage.name + (world.opts.cursed ? ' · Cursed' : '') + (world.opts.endless ? ' · Endless' : '')),
    h('div', { class: 'results-body' },
      h('div', { class: 'panel' }, h('h3', {}, 'Voyage Log'), h('div', { class: 'stat-grid' }, rows.map(([k, v]) => h('div', { class: 'stat' }, h('span', {}, k), h('b', {}, String(v)))))),
      h('div', { class: 'panel' }, h('h3', {}, 'Damage Report'), table)),
    h('div', { class: 'row center' },
      button('Sail Again', () => g.retry(), { class: 'primary', autofocus: true }),
      button('Change Captain', () => { g.world = null; g.setState('menu'); ui.showCharacterSelect(); g.audio.playMusic('title'); }),
      button('Main Menu', () => g.quitToMenu())));
  return { el, onBack: () => g.quitToMenu() };
}

export function victoryScreen(ui, world) {
  const g = ui.game;
  const el = h('div', { class: 'screen victory-screen' },
    h('h1', { class: 'results-title' }, 'Stage Cleared!'),
    h('p', {}, 'The master of ' + world.stage.name + ' has fallen. The tide is yours.'),
    h('div', { class: 'row center' },
      button('Return to Port', () => g.endRun(true), { class: 'primary', autofocus: true }),
      button('Keep Fighting (Endless)', () => g.continueEndless())));
  return { el };
}

export function tutorialScreen(ui) {
  const g = ui.game;
  const close = () => g.resume();
  const items = [
    ['boots', 'Move', 'WASD, arrow keys, left stick — or hold the left mouse button.'],
    ['cutlass', 'Attack automatically', 'Your weapons fire on their own. Aim with the mouse or right stick.'],
    ['dash', 'Dash', 'Shift, right mouse or A. You are invulnerable while dashing.'],
    ['ability', 'Signature ability', 'Kill to charge it, then unleash it with Space, middle mouse or RB.'],
    ['gem', 'Grow stronger', 'Collect gems to level up. Max a weapon and hold its item to evolve it.'],
    ['chest', 'Explore', 'Elites drop chests. Shrines, treasure and events appear across the island.'],
  ];
  const el = h('div', { class: 'screen tutorial-screen' },
    h('div', { class: 'panel tutorial' },
      h('h2', {}, 'How to survive'),
      h('div', { class: 'tut-grid' }, items.map(([icon, t, d]) => h('div', { class: 'tut-item' }, img(iconURL(icon, 64), 'ico-lg'), h('div', {}, h('b', {}, t), h('div', { class: 'muted small' }, d))))),
      h('p', { class: 'muted small center' }, 'Survive ' + Math.round(CONFIG.RUN_LENGTH / 60) + ' minutes and defeat the stage master to clear the stage.'),
      h('div', { class: 'row center' }, button("Let's go!", close, { class: 'primary', autofocus: true }))));
  return { el, onBack: close, onStart: close };
}
