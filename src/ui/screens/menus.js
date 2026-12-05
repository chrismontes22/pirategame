import { h, img, button, clear } from '../dom.js';
import { slider, toggle, cycle } from '../widgets.js';
import { heroCanvas } from '../portraits.js';
import { iconURL } from '../../render/icons.js';
import { formatNumber } from '../../core/math.js';
import { CHARACTERS, CHARACTER_ORDER } from '../../data/characters.js';
import { STAGES, STAGE_ORDER } from '../../data/stages.js';
import { WEAPONS } from '../../data/weapons.js';
import { ABILITIES } from '../../data/abilities.js';
import { ACHIEVEMENTS } from '../../data/achievements.js';
import { Background } from '../../render/background.js';

const goldBadge = (gold) => h('div', { class: 'gold-badge' }, img(iconURL('coin', 48), 'ico'), h('span', {}, formatNumber(gold)));

function controlsHint(device) {
  if (device === 'gamepad') return 'Left Stick: move · Right Stick: aim · A / LB: dash · RB / X: ability · Start: pause';
  if (device === 'mouse') return 'Hold Left Mouse: move · Mouse: aim · Right Mouse: dash · Space / Middle Mouse: ability · Esc: pause';
  return 'WASD / Arrows: move · Mouse: aim · Shift: dash · Space: ability · Tab: build · Esc: pause';
}

export function titleScreen(ui) {
  const g = ui.game, sd = g.save.data;
  const hint = h('div', { class: 'title-footer' }, controlsHint(g.input.device));
  const newAch = ACHIEVEMENTS.filter((a) => sd.achievements[a.id]).length;
  const el = h('div', { class: 'screen title-screen' },
    h('div', { class: 'title-logo' },
      h('div', { class: 'logo-top' }, 'Pirate'),
      h('div', { class: 'logo-main' }, 'Invasion'),
      h('div', { class: 'logo-sub' }, '~ Cursed Tides ~')),
    h('div', { class: 'menu-col' },
      button('Set Sail', () => ui.showCharacterSelect(), { class: 'primary big', autofocus: true }),
      button('The Armory', () => ui.showShop()),
      button("Captain's Log", () => ui.showCodex()),
      button(`Achievements  ${newAch}/${ACHIEVEMENTS.length}`, () => ui.showAchievements()),
      button('Settings', () => ui.showSettings(() => ui.showTitle()))),
    h('div', { class: 'corner-tr' }, goldBadge(sd.gold)),
    hint,
    h('div', { class: 'version' }, 'v1.0'));
  return { el, onDevice: (d) => (hint.textContent = controlsHint(d)) };
}

export function characterSelectScreen(ui) {
  const g = ui.game, save = g.save;
  let selected = save.isCharacterUnlocked(save.data.lastCharacter) ? save.data.lastCharacter : 'mara';
  const portraits = {};
  const detail = h('div', { class: 'panel hero-detail' });
  const grid = h('div', { class: 'hero-grid' });
  const gold = h('div', { class: 'corner-tr' }, goldBadge(save.data.gold));

  const isUnlocked = (id) => save.isCharacterUnlocked(id);

  const buildGrid = () => {
    clear(grid);
    for (const id of CHARACTER_ORDER) {
      const c = CHARACTERS[id];
      const pc = heroCanvas(c.look, 118, 124, 1.98, 0.63);
      portraits[id] = pc;
      const card = h('div', { class: 'hero-card focusable' + (isUnlocked(id) ? '' : ' locked') + (id === selected ? ' selected' : ''), 'data-autofocus': id === selected ? '1' : null, 'data-id': id, style: { '--accent': c.color } },
        pc.canvas,
        h('div', { class: 'hero-card-name' }, c.name),
        isUnlocked(id) ? null : h('div', { class: 'lock-badge' }, img(iconURL('lock', 32), 'ico'), c.cost ? formatNumber(c.cost) : '?'));
      card.addEventListener('nav-focus', () => { selected = id; refresh(); });
      card.addEventListener('click', () => activate(id));
      grid.append(card);
    }
  };

  const activate = (id) => {
    const c = CHARACTERS[id];
    if (isUnlocked(id)) { ui.showStageSelect(id); return; }
    if (c.cost && save.data.gold >= c.cost) {
      ui.confirm('Recruit ' + c.name + '?', `Spend ${c.cost} gold to add ${c.name} to your crew.`, () => {
        save.data.gold -= c.cost; save.unlockCharacter(id); save.save();
        g.audio.play('purchase'); g.achievements.check(null);
        buildGrid(); refresh(); gold.replaceChildren(goldBadge(save.data.gold));
      }, 'Recruit');
    } else g.audio.play('uiDeny');
  };

  const refresh = () => {
    for (const el of grid.children) el.classList.toggle('selected', el.dataset.id === selected);
    const c = CHARACTERS[selected], wpn = WEAPONS[c.weapon], ab = ABILITIES[c.ability];
    const unlocked = isUnlocked(selected);
    let action;
    if (unlocked) action = button('Choose ' + c.name.split(' ')[0], () => ui.showStageSelect(selected), { class: 'primary' });
    else if (c.cost) action = button(`Recruit for ${formatNumber(c.cost)} gold`, () => activate(selected), { class: save.data.gold >= c.cost ? 'primary' : '', disabled: save.data.gold < c.cost });
    else action = h('div', { class: 'locked-note' }, 'Unlock: ' + (ACHIEVEMENTS.find((a) => a.id === c.unlockAchievement)?.desc || 'Secret'));
    const big = heroCanvas(c.look, 210, 210, 3.25, 0.63);
    portraits._big = big;
    detail.replaceChildren(
      h('div', { class: 'hero-detail-top' }, big.canvas,
        h('div', {},
          h('div', { class: 'hero-title' }, c.title),
          h('h2', { class: 'hero-name', style: { color: c.color } }, c.name),
          h('p', { class: 'muted' }, c.desc),
          h('div', { class: 'perk' }, c.perk))),
      h('div', { class: 'info-row' }, img(iconURL(wpn.icon, 64), 'ico-lg'), h('div', {}, h('div', { class: 'label' }, 'Starting weapon'), h('b', {}, wpn.name), h('div', { class: 'muted small' }, wpn.desc))),
      h('div', { class: 'info-row' }, img(iconURL(ab.icon, 64), 'ico-lg'), h('div', {}, h('div', { class: 'label' }, 'Signature ability'), h('b', {}, ab.name), h('div', { class: 'muted small' }, ab.desc))),
      h('div', { class: 'row' }, action));
    ui.nav.items();
  };

  buildGrid(); refresh();
  const el = h('div', { class: 'screen select-screen' },
    h('div', { class: 'screen-header' }, button('‹ Back', () => ui.showTitle(), { class: 'ghost' }), h('h1', {}, 'Choose your Captain')),
    h('div', { class: 'select-body' }, grid, detail), gold);
  return {
    el,
    onBack: () => ui.showTitle(),
    update(dt) {
      for (const id of CHARACTER_ORDER) portraits[id]?.draw(dt, id === selected);
      portraits._big?.draw(dt, true);
    },
  };
}

export function stageSelectScreen(ui, characterId) {
  const g = ui.game, save = g.save, sd = save.data;
  let stageId = save.isStageUnlocked(sd.lastStage) ? sd.lastStage : 'shores';
  let endless = false, cursed = false;
  const cards = h('div', { class: 'stage-grid' });
  const options = h('div', { class: 'stage-options' });
  const thumbs = {};

  const requirement = { cove: 'Defeat Captain Barnacle on Shipwreck Shores', caldera: 'Defeat the Drowned Admiral in Fogbound Cove' };
  for (const id of STAGE_ORDER) {
    const st = STAGES[id];
    const unlocked = save.isStageUnlocked(id);
    if (!thumbs[id]) { try { thumbs[id] = new Background(st.terrain, 77).thumbnail(330, 165); } catch { thumbs[id] = h('div'); } }
    const card = h('div', { class: 'stage-card focusable' + (unlocked ? '' : ' locked'), 'data-id': id, 'data-autofocus': id === stageId ? '1' : null },
      h('div', { class: 'stage-thumb' }, thumbs[id], unlocked ? null : h('div', { class: 'stage-lock' }, img(iconURL('lock', 64), 'ico-lg'))),
      h('div', { class: 'stage-info' },
        h('h3', {}, st.name),
        h('div', { class: 'difficulty' }, Array.from({ length: 3 }, (_, i) => img(iconURL('skull', 32), i < st.difficulty ? 'ico on' : 'ico off'))),
        h('p', { class: 'muted small' }, unlocked ? st.desc : 'Locked — ' + requirement[id]),
        sd.clearedStages.includes(id) ? h('div', { class: 'cleared' }, 'Cleared' + (sd.cursedCleared.includes(id) ? ' · Cursed' : '')) : null));
    card.addEventListener('nav-focus', () => { if (unlocked) { stageId = id; refresh(); } });
    card.addEventListener('click', () => { if (unlocked) { stageId = id; refresh(); start(); } else g.audio.play('uiDeny'); });
    cards.append(card);
  }

  const start = () => g.startRun({ characterId, stageId, endless, cursed: cursed && sd.clearedStages.includes(stageId) });

  const refresh = () => {
    for (const el of cards.children) el.classList.toggle('selected', el.dataset.id === stageId);
    g.backdrop.setStage(stageId);
    const canCurse = sd.clearedStages.includes(stageId);
    if (!canCurse) cursed = false;
    options.replaceChildren(
      toggle('Endless Mode', endless, (v) => (endless = v), { labels: ['Off', 'On'] }),
      toggle('Cursed Tides  (+60% enemy HP, +50% gold)', cursed, (v) => (cursed = v), { disabled: !canCurse, labels: [canCurse ? 'Off' : 'Clear stage first', 'On'] }),
      button('Set Sail!', start, { class: 'primary big' }));
  };
  refresh();

  const el = h('div', { class: 'screen stage-screen' },
    h('div', { class: 'screen-header' }, button('‹ Back', () => ui.showCharacterSelect(), { class: 'ghost' }), h('h1', {}, 'Choose your Destination')),
    cards, options);
  return { el, onBack: () => ui.showCharacterSelect(), onStart: start };
}

export function settingsScreen(ui, onBack) {
  const g = ui.game, s = g.save.settings;
  const apply = () => { g.applySettings(); g.save.save(); };
  const fullscreen = () => { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {}); };
  const el = h('div', { class: 'screen settings-screen' },
    h('div', { class: 'screen-header' }, button('‹ Back', onBack, { class: 'ghost' }), h('h1', {}, 'Settings')),
    h('div', { class: 'settings-cols' },
      h('div', { class: 'panel settings-group' },
        h('h3', {}, 'Audio'),
        slider('Master Volume', s.master, (v) => { s.master = v; apply(); }),
        slider('Music', s.music, (v) => { s.music = v; apply(); }),
        slider('Sound Effects', s.sfx, (v) => { s.sfx = v; apply(); g.audio.play('gem'); }),
        h('h3', {}, 'Video'),
        slider('Screen Shake', s.shake, (v) => { s.shake = v; apply(); }),
        cycle('Particles', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], s.particles, (v) => { s.particles = v; apply(); }),
        toggle('Damage Numbers', s.damageNumbers, (v) => { s.damageNumbers = v; apply(); }),
        toggle('Screen Flashes', s.flashes, (v) => { s.flashes = v; apply(); }),
        // 'Lite': this browser can't feed the full chain fast enough, a CSS colour grade stands in (render/post.js)
        toggle('Cinematic Post-processing', s.postFx !== false, (v) => { s.postFx = v; apply(); }, g.renderer.post.slow ? { labels: ['Off', 'Lite'] } : {}),
        toggle('Hit-stop on Heavy Blows', s.hitstop !== false, (v) => { s.hitstop = v; apply(); }),
        toggle('Show FPS', s.showFps, (v) => { s.showFps = v; apply(); }),
        button('Toggle Fullscreen', fullscreen)),
      h('div', { class: 'panel settings-group' },
        h('h3', {}, 'Controls'),
        toggle('Aim with Mouse', s.mouseAim, (v) => { s.mouseAim = v; apply(); }),
        toggle('Hold Left Mouse to Move', s.mouseMove, (v) => { s.mouseMove = v; apply(); }),
        toggle('Controller Vibration', s.vibration, (v) => { s.vibration = v; apply(); }),
        h('table', { class: 'controls-table' },
          h('tr', {}, h('th', {}, 'Action'), h('th', {}, 'Keyboard'), h('th', {}, 'Mouse'), h('th', {}, 'Controller')),
          [['Move', 'WASD / Arrows', 'Hold Left', 'Left Stick'], ['Aim', '—', 'Cursor', 'Right Stick'], ['Dash', 'Shift', 'Right Click', 'A / LB'], ['Ability', 'Space / E', 'Middle Click', 'RB / RT / X'], ['Build & Stats', 'Tab', '—', 'Back / View'], ['Pause', 'Esc / P', '—', 'Start'], ['Reroll / Skip', 'R / F', 'Click', 'X / Y']]
            .map((r) => h('tr', {}, r.map((c) => h('td', {}, c))))),
        h('h3', {}, 'Data'),
        button('Reset All Progress', () => ui.confirm('Reset progress?', 'This erases gold, upgrades, unlocks and achievements. Settings are kept.', () => { g.save.reset(); ui.showTitle(); }, 'Erase'), { class: 'danger' }))));
  return { el, onBack };
}
