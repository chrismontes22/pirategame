import { h, img, clear } from './dom.js';
import { iconURL } from '../render/icons.js';
import { heroCanvas } from './portraits.js';
import { formatTime, formatNumber, clamp } from '../core/math.js';
import { CONFIG } from '../config.js';

// In-run heads-up display (DOM). Only touches the DOM when values change.
export class HUD {
  constructor(ui) {
    this.ui = ui;
    this.root = document.getElementById('hud');
    this.cache = {};
    this.portrait = null;
  }

  build(world) {
    this.world = world;
    this.cache = {};
    this.hpLagV = undefined;
    const r = clear(this.root);
    this.xpFill = h('div', { class: 'xp-fill' });
    this.xpLevel = h('div', { class: 'xp-level' }, 'LV 1');
    r.append(h('div', { class: 'hud-xp' }, h('div', { class: 'xp-track' }, this.xpFill), this.xpLevel));

    // live animated hero portrait framed in tarnished brass: a head-and-shoulders close-up so the
    // hero's face and its expressions (blink, wince, shout) read in the HUD
    this.portrait = heroCanvas(world.player.look, 68, 68, 2.35, 1.04);
    this._portraitTick = 0;
    const portraitBox = h('div', { class: 'hud-portrait', title: world.player.char.name }, this.portrait.canvas);
    this.hpFill = h('div', { class: 'hp-fill' });
    this.hpLag = h('div', { class: 'hp-lag' });
    this.hpText = h('div', { class: 'hp-text' });
    this.kills = h('span', {}, '0');
    this.gold = h('span', {}, '0');
    this.weaponSlots = h('div', { class: 'slots' });
    this.passiveSlots = h('div', { class: 'slots passives' });
    this.buffs = h('div', { class: 'buffs' });
    const heroHeader = h('div', { class: 'hud-hero' },
      portraitBox,
      h('div', { class: 'hud-hero-bars' },
        h('div', { class: 'hud-hero-name' }, world.player.char.name),
        h('div', { class: 'hp-panel' }, h('div', { class: 'hp-track' }, this.hpLag, this.hpFill), this.hpText),
        h('div', { class: 'hud-mini-counters' },
          h('span', { class: 'counter gold' }, img(iconURL('coin', 32), 'ico'), this.gold),
          h('span', { class: 'counter' }, img(iconURL('skull', 32), 'ico'), this.kills))));
    r.append(h('div', { class: 'hud-left' }, heroHeader, this.weaponSlots, this.passiveSlots, this.buffs));

    this.timer = h('div', { class: 'hud-timer' }, '00:00');
    this.stageName = h('div', { class: 'hud-stage' }, world.stage.name);
    // the Tide (game/Tide.js): how much tougher the horde has grown to match the build
    this.tide = h('div', { class: 'hud-tide hidden', title: 'The Tide: enemies grow tougher when your build overpowers them' });
    r.append(h('div', { class: 'hud-center' }, this.stageName, this.timer, this.tide));

    this.bossName = h('div', { class: 'boss-name' });
    this.bossFill = h('div', { class: 'boss-fill' });
    this.bossBar = h('div', { class: 'hud-boss hidden' }, this.bossName, h('div', { class: 'boss-track' }, this.bossFill));
    r.append(this.bossBar);

    this.comboNum = h('div', { class: 'combo-num' }, '0');
    this.comboBar = h('div', { class: 'combo-bar' });
    this.comboBox = h('div', { class: 'hud-combo hidden' }, this.comboNum, h('div', { class: 'combo-label' }, 'COMBO'), h('div', { class: 'combo-track' }, this.comboBar), h('div', { class: 'combo-bonus' }));
    r.append(this.comboBox);

    // compact live combat log at bottom-left
    this.combatLog = h('div', { class: 'hud-log' });
    this._logLast = 0;
    r.append(this.combatLog);

    const ab = world.player.ability.def;
    this.abilityRing = h('div', { class: 'ability-ring' });
    this.abilityKey = h('div', { class: 'key' });
    this.abilityBox = h('div', { class: 'hud-ability' }, this.abilityRing, img(iconURL(ab.icon, 96), 'ability-icon'), this.abilityKey, h('div', { class: 'ability-name' }, ab.name));
    this.dashRing = h('div', { class: 'dash-ring' });
    this.dashKey = h('div', { class: 'key' });
    this.dashBox = h('div', { class: 'hud-dash' }, this.dashRing, img(iconURL('dash', 64), 'dash-icon'), this.dashKey);
    r.append(h('div', { class: 'hud-bottom' }, this.dashBox, this.abilityBox));

    this.fps = h('div', { class: 'hud-fps hidden' });
    r.append(this.fps);
    this.root.classList.remove('hidden');
    this.onDeviceChange();
  }

  log(msg, kind = 'info') {
    if (!this.combatLog) return;
    const now = performance.now();
    if (kind === 'crit' && now - this._logLast < 450) return;
    this._logLast = now;
    const el = h('div', { class: 'log-line ' + kind }, msg);
    this.combatLog.append(el);
    while (this.combatLog.children.length > 5) this.combatLog.firstChild.remove();
    setTimeout(() => { el.classList.add('fade'); setTimeout(() => el.remove(), 500); }, 3200);
  }

  hide() { this.root.classList.add('hidden'); }

  onDeviceChange() {
    if (!this.world) return;
    const inp = this.ui.game.input;
    this.abilityKey.textContent = inp.prompt('ability');
    this.dashKey.textContent = inp.prompt('dash');
  }

  set(key, value, fn) { if (this.cache[key] !== value) { this.cache[key] = value; fn(value); } }

  update() {
    const w = this.world;
    if (!w) return;
    const p = w.player;
    if (this.portrait && (++this._portraitTick % 4 === 0)) this.portrait.draw(4 / 60, p.moving, p.portraitAnim ? p.portraitAnim() : null);
    this.set('xp', Math.round((p.xp / p.xpNext) * 400), (v) => (this.xpFill.style.transform = `scaleX(${v / 400})`));
    this.set('lvl', p.level, (v) => { this.xpLevel.textContent = 'LV ' + v; this.xpLevel.classList.remove('pop'); void this.xpLevel.offsetWidth; this.xpLevel.classList.add('pop'); });
    const hpk = clamp(p.hp / p.stats.maxHp, 0, 1);
    this.set('hp', Math.round(hpk * 300), (v) => { this.hpFill.style.transform = `scaleX(${v / 300})`; this.hpFill.classList.toggle('low', v < 90); });
    this.hpLagV = this.hpLagV === undefined ? hpk : this.hpLagV + (hpk - this.hpLagV) * (hpk < this.hpLagV ? 0.04 : 1);
    this.set('hplag', Math.round(this.hpLagV * 300), (v) => (this.hpLag.style.transform = `scaleX(${v / 300})`));
    this.set('hpt', Math.ceil(p.hp) + ' / ' + Math.round(p.stats.maxHp), (v) => (this.hpText.textContent = v));
    const remaining = w.stageCleared ? w.time : w.time;
    this.set('time', Math.floor(remaining), () => {
      this.timer.textContent = formatTime(w.time);
      const toBoss = CONFIG.RUN_LENGTH - w.time;
      this.timer.classList.toggle('urgent', !w.stageCleared && toBoss > 0 && toBoss < 30);
    });
    this.set('tide', w.tide ? Math.round(w.tide.boost * 10) : 10, (v) => {
      this.tide.classList.toggle('hidden', v < 12);
      this.tide.textContent = 'Tide x' + (v / 10).toFixed(1);
      this.tide.classList.toggle('high', v >= 40);
    });
    this.set('kills', w.stats.kills, (v) => (this.kills.textContent = formatNumber(v)));
    this.set('gold', Math.round(w.stats.gold), (v) => (this.gold.textContent = formatNumber(v)));

    const sig = p.weapons.map((x) => x.id + x.level).join() + '|' + p.passives.map((x) => x.def.id + x.level).join();
    this.set('slots', sig, () => this.renderSlots(p));
    const bsig = p.buffs.map((b) => b.id).join();
    this.set('buffs', bsig, () => {
      clear(this.buffs);
      for (const b of p.buffs) this.buffs.append(h('div', { class: 'buff', 'data-id': b.id }, img(iconURL(b.icon, 48), 'ico'), h('span', {}, b.label), h('i', { class: 'buff-time' })));
    });
    for (const el of this.buffs.children) {
      const b = p.buffs.find((x) => x.id === el.dataset.id);
      if (b) el.querySelector('.buff-time').style.transform = `scaleX(${b.time / b.max})`;
    }

    // boss bar
    const boss = w.boss && !w.boss.dead ? w.boss : null;
    this.set('boss', boss ? boss.id : 0, () => {
      this.bossBar.classList.toggle('hidden', !boss);
      if (boss) this.bossName.textContent = boss.def.name;
    });
    if (boss) this.set('bosshp', Math.round((boss.hp / boss.maxHp) * 500), (v) => (this.bossFill.style.transform = `scaleX(${Math.max(0, v) / 500})`));

    // combo
    const c = w.combo.count;
    this.set('combo', c, (v) => {
      this.comboBox.classList.toggle('hidden', v < 5);
      this.comboNum.textContent = v;
      this.comboBox.dataset.tier = v >= 1000 ? 4 : v >= 250 ? 3 : v >= 100 ? 2 : v >= 25 ? 1 : 0;
      this.comboNum.classList.remove('bump'); void this.comboNum.offsetWidth; this.comboNum.classList.add('bump');
      this.comboBox.querySelector('.combo-bonus').textContent = '+' + Math.round(Math.min(50, (v / 400) * 100)) + '% XP';
    });
    if (c >= 5) this.comboBar.style.transform = `scaleX(${clamp(w.combo.timer / CONFIG.COMBO_WINDOW, 0, 1)})`;

    // ability & dash
    const ab = p.ability;
    const ak = ab.charge / ab.def.charge;
    this.set('ab', Math.round(ak * 100), (v) => { this.abilityRing.style.setProperty('--k', v / 100); this.abilityBox.classList.toggle('ready', v >= 100); });
    const dk = p.dash.cd > 0 ? 1 - p.dash.cd / p.stats.dashCooldown : 1;
    this.set('dash', Math.round(dk * 50), (v) => { this.dashRing.style.setProperty('--k', v / 50); this.dashBox.classList.toggle('ready', v >= 50); });

    const showFps = this.ui.game.save.settings.showFps;
    this.set('fpsOn', showFps, (v) => this.fps.classList.toggle('hidden', !v));
    if (showFps) this.set('fps', Math.round(this.ui.game.fps), (v) => (this.fps.textContent = v + ' FPS · ' + w.enemyCount + ' foes'));
  }

  renderSlots(p) {
    clear(this.weaponSlots); clear(this.passiveSlots);
    for (let i = 0; i < CONFIG.MAX_WEAPONS; i++) {
      const wpn = p.weapons[i];
      this.weaponSlots.append(wpn
        ? h('div', { class: 'slot' + (wpn.def.evolved ? ' evolved' : wpn.isMax ? ' max' : ''), title: wpn.name }, img(iconURL(wpn.icon, 64)), h('span', { class: 'lvl' }, wpn.def.evolved ? '★' : wpn.isMax ? 'MAX' : wpn.level))
        : h('div', { class: 'slot empty' }));
    }
    for (let i = 0; i < CONFIG.MAX_PASSIVES; i++) {
      const pa = p.passives[i];
      this.passiveSlots.append(pa
        ? h('div', { class: 'slot small' + (pa.level >= pa.def.maxLevel ? ' max' : ''), title: pa.def.name }, img(iconURL(pa.def.icon, 48)), h('span', { class: 'lvl' }, pa.level >= pa.def.maxLevel ? 'MAX' : pa.level))
        : h('div', { class: 'slot small empty' }));
    }
  }
}
