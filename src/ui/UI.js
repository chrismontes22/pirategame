import { h, img, clear, button } from './dom.js';
import { FocusNav } from './FocusNav.js';
import { HUD } from './hud.js';
import { iconURL } from '../render/icons.js';
import { titleScreen, characterSelectScreen, stageSelectScreen, settingsScreen } from './screens/menus.js';
import { shopScreen, codexScreen, achievementsScreen } from './screens/meta.js';
import { pauseScreen, levelUpScreen, chestScreen, resultsScreen, victoryScreen, tutorialScreen } from './screens/run.js';

// UI manager: screen stack in #ui, HUD, banners, toasts and confirm dialogs.
export class UI {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('ui');
    this.toastsEl = document.getElementById('toasts');
    this.bannersEl = h('div', { class: 'banners' });
    document.getElementById('app').append(this.bannersEl);
    this.hud = new HUD(this);
    this.nav = new FocusNav(this);
    this.screen = null;
    this.modalScreen = null;
    this.root.addEventListener('mousedown', (e) => { if (e.target.closest('.focusable') && !e.target.closest('.slider')) e.preventDefault(); });
    this.root.addEventListener('click', (e) => { if (e.target.closest('.btn') && game.input.device === 'mouse') game.audio.play('uiClick'); });
  }

  show(screen) {
    this.screen?.destroy?.();
    this.modalScreen = null;
    clear(this.root);
    this.screen = screen;
    if (screen) { this.root.append(screen.el); this.nav.setRoot(screen.el); }
    else this.nav.setRoot(null);
    this.root.classList.toggle('active', !!screen);
    this.root.classList.toggle('overlay', !!screen && !!this.game.world);
  }

  closeOverlay() { this.show(null); }

  update(dt) {
    const events = this.game.input.drainMenuEvents();
    const target = this.modalScreen || this.screen;
    if (target) for (const ev of events) this.nav.handle(ev, target);
    this.screen?.update?.(dt);
    if (this.game.world) this.hud.update();
  }

  onDeviceChange(d) {
    document.body.dataset.device = d;
    this.hud.onDeviceChange();
    this.screen?.onDevice?.(d);
  }

  // --- menus ----------------------------------------------------------------------------------
  showTitle() { this.hud.hide(); this.game.backdrop.setStage(this.game.save.data.lastStage || 'shores'); this.show(titleScreen(this)); }
  showCharacterSelect() { this.show(characterSelectScreen(this)); }
  showStageSelect(characterId) { this.show(stageSelectScreen(this, characterId)); }
  showSettings(onBack) { this.show(settingsScreen(this, onBack || (() => this.showTitle()))); }
  showShop() { this.show(shopScreen(this)); }
  showCodex() { this.show(codexScreen(this)); }
  showAchievements() { this.show(achievementsScreen(this)); }

  showLoading() {
    const el = document.getElementById('loading');
    el.querySelector('.loading-sub').textContent = 'Charting the cursed waters…';
    el.classList.remove('done');
    setTimeout(() => el.classList.add('done'), 120);
  }

  // --- run --------------------------------------------------------------------------------------
  showHUD(world) { this.show(null); this.hud.build(world); }
  showPause(world, tab) { this.show(pauseScreen(this, world, tab)); }
  showLevelUp(world, choices, handlers) { this.show(levelUpScreen(this, world, choices, handlers)); }
  showChest(world, contents, onDone) { this.show(chestScreen(this, world, contents, onDone)); }
  showResults(world, info) { this.hud.hide(); this.show(resultsScreen(this, world, info)); }
  showVictoryPrompt(world) { this.show(victoryScreen(this, world)); }
  showTutorial() { this.game.setState('paused'); this.show(tutorialScreen(this)); }

  // --- dialogs ------------------------------------------------------------------------------------
  confirm(title, text, onYes, yesLabel = 'Yes') {
    const prev = this.screen;
    const close = () => { layer.remove(); this.modalScreen = null; this.nav.setRoot(prev?.el || null); };
    const layer = h('div', { class: 'modal-layer' },
      h('div', { class: 'panel modal' },
        h('h2', {}, title), h('p', {}, text),
        h('div', { class: 'row center' },
          button(yesLabel, () => { close(); onYes(); }, { class: 'danger' }),
          button('Cancel', close, { autofocus: true }))));
    this.root.append(layer);
    this.modalScreen = { el: layer, onBack: close };
    this.nav.setRoot(layer);
  }

  // --- feedback ---------------------------------------------------------------------------------
  banner(title, sub = '', style = 'info') {
    if (this.bannersEl.children.length >= 3) this.bannersEl.firstChild.remove();
    const el = h('div', { class: 'banner banner-' + style }, h('div', { class: 'banner-title' }, title), sub ? h('div', { class: 'banner-sub' }, sub) : null);
    this.bannersEl.append(el);
    const life = style === 'boss' || style === 'stage' || style === 'victory' ? 3600 : 2800;
    setTimeout(() => el.classList.add('out'), life);
    setTimeout(() => el.remove(), life + 600);
  }

  comboMilestone(n) {
    const el = h('div', { class: 'combo-pop' }, h('b', {}, n), ' COMBO!');
    document.getElementById('app').append(el);
    setTimeout(() => el.remove(), 1400);
  }

  toast({ icon, title, text }) {
    const el = h('div', { class: 'toast' }, img(iconURL(icon || 'trophy', 64), 'toast-icon'), h('div', {}, h('div', { class: 'toast-title' }, title), h('div', { class: 'toast-text' }, text)));
    this.toastsEl.append(el);
    setTimeout(() => el.classList.add('out'), 4800);
    setTimeout(() => el.remove(), 5400);
  }

  showError(err) {
    if (this._errShown) return;
    this._errShown = true;
    this.toast({ icon: 'skull', title: 'Something went wrong', text: String(err?.message || err) });
    setTimeout(() => (this._errShown = false), 5000);
  }
}
