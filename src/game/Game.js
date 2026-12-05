import { CONFIG } from '../config.js';
import { Input } from '../core/input.js';
import { AudioEngine } from '../core/audio.js';
import { SaveManager } from '../core/storage.js';
import { Renderer } from '../render/renderer.js';
import { Lighting } from '../render/lighting.js';
import { SpriteBank } from '../render/sprites.js';
import { STAGES } from '../data/stages.js';
import { World } from './World.js';
import { MenuBackdrop } from './MenuBackdrop.js';
import { AchievementTracker } from './achievements.js';
import { rollChoices, applyChoice, rollChest } from './upgrades.js';
import { UI } from '../ui/UI.js';
import { FX } from '../render/fxBudget.js';

// Top-level application: owns the systems, the main loop and the flow between menus and runs.
export class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.renderer = new Renderer(this.canvas);
    this.lighting = new Lighting(0.35);
    this.lighting.resize(this.renderer.cssW, this.renderer.cssH);
    this.renderer.onResize((w, h) => { this.lighting.resize(w, h); this._frozenDrawn = null; });
    this.input = new Input(this.canvas);
    this.audio = new AudioEngine();
    this.save = new SaveManager();
    this.sprites = new SpriteBank();
    this.achievements = new AchievementTracker(this);
    this.backdrop = new MenuBackdrop(this);
    this.ui = new UI(this);
    this.world = null;
    this.state = 'menu';       // menu | playing | paused | levelup | chest | results
    this.acc = 0;
    this.last = performance.now();
    this.fps = 60;
    this.input.onActivity = () => this.audio.unlock();
    this.input.onDeviceChange = (d) => this.ui.onDeviceChange(d);
    window.addEventListener('blur', () => { if (this.state === 'playing' && this.save.settings.autoPause !== false) this.pause(); });
    this.applySettings();
  }

  start() {
    document.getElementById('loading')?.classList.add('done');
    this.ui.showTitle();
    this.audio.playMusic('title');
    requestAnimationFrame((t) => this.loop(t));
  }

  applySettings() {
    const s = this.save.settings;
    this.audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    this.renderer.camera.shakeScale = s.shake;
    if (!/[?&]nopost/.test(location.search)) this.renderer.postOn = s.postFx !== false;
    this.input.settings.mouseAim = s.mouseAim;
    this.input.settings.mouseMove = s.mouseMove;
    this.input.settings.vibration = s.vibration;
    if (this.world) { this.world.texts.enabled = s.damageNumbers; this.world.particles.setQuality(s.particles); }
    this._frozenDrawn = null;   // a paused run is redrawn with the new settings
  }

  loop(now) {
    let dt = Math.min(0.1, (now - this.last) / 1000);
    // rAF timestamps jitter by a millisecond or two; snapping near-60 Hz frames to the fixed step
    // keeps one simulation step per displayed frame instead of an occasional 0 / 2 (visible stutter)
    if (Math.abs(dt - CONFIG.FIXED_DT) < 0.002) dt = CONFIG.FIXED_DT;
    this.last = now;
    if (dt > 0) this.fps = this.fps * 0.95 + (1 / dt) * 0.05;
    // the best sustained rate seen approximates the display refresh (60, 50, 144...); decays slowly
    this.fpsPeak = Math.max(this.fps, (this.fpsPeak || 60) * 0.99995);
    this.input.update(now);
    const w = this.world;
    try {
      if (w && this.state === 'playing') {
        if (this.input.consume('pause') && !w.over) this.pause();
        else if (this.input.consume('stats') && !w.over) this.pause('build');
        else {
          this.acc += dt;
          let steps = 0;
          while (this.acc >= CONFIG.FIXED_DT && steps < CONFIG.MAX_STEPS_PER_FRAME) {
            w.update(CONFIG.FIXED_DT);
            this.acc -= CONFIG.FIXED_DT;
            steps++;
            if (this.checkInterrupts()) { this.acc = 0; break; }
          }
          if (steps >= CONFIG.MAX_STEPS_PER_FRAME) this.acc = 0;
        }
      } else this.acc = 0;
      if (w && this.state === 'playing') w.particles.adapt(this.fps, Math.min(60, this.fpsPeak));
      if (this.world) {
        // While a menu is open over a run (pause, level-up, chest, results) the world is frozen. Redrawing it
        // every frame only burns GPU time, and the overlay's blurred backdrop (#ui.overlay) then has to be
        // recomputed every frame too (Firefox: 120 -> ~90 fps). Draw it once; resizes and settings redraw it.
        const frozen = this.state !== 'playing';
        if (!frozen || this._frozenDrawn !== this.world) {
          this.world.render(this.renderer);
          this.renderer.present(now / 1000);
          this._frozenDrawn = frozen ? this.world : null;
        }
      } else {
        this.backdrop.render(dt);
        this.renderer.present(now / 1000);
      }
      this.ui.update(dt);
    } catch (err) {
      console.error(err);
      this.ui.showError?.(err);
    }
    requestAnimationFrame((t) => this.loop(t));
  }

  /** Pauses the simulation for level-ups, chests, death and victory. Returns true if it did. */
  checkInterrupts() {
    const w = this.world;
    if (w.over) { if (w.deathTimer <= 0) { this.endRun(false); return true; } return false; }
    if (w.pendingChests.length) { this.openChest(w.pendingChests.shift()); return true; }
    if (w.pendingLevelUps > 0) { this.openLevelUp(); return true; }
    if (w.victoryPending) { w.victoryPending = false; this.ui.showVictoryPrompt(w); this.setState('results'); return true; }
    return false;
  }

  setState(s) {
    this.state = s;
    this.input.clearMenuEvents();
    this.input.clearActions();
    this.audio.setMuffled(s !== 'playing' && !!this.world);
  }

  // --- run flow ------------------------------------------------------------------------------
  startRun(opts) {
    this.runOpts = { ...opts };
    const sd = this.save.data;
    sd.lastCharacter = opts.characterId; sd.lastStage = opts.stageId;
    sd.stats.runs++;
    this.save.save();
    this.ui.showLoading();
    // let the loading veil paint before the heavy chunk generation
    setTimeout(() => {
      this.world = new World(this, opts);
      this.setState('playing');
      this.ui.showHUD(this.world);
      this.audio.playMusic(STAGES[opts.stageId].music);
      if (!sd.tutorialSeen) { this.ui.showTutorial(); sd.tutorialSeen = true; this.save.save(); }
      this.ui.banner(STAGES[opts.stageId].name, opts.cursed ? 'Cursed Tides — no mercy' : 'Survive the cursed horde', 'stage');
    }, 30);
  }

  pause(tab) {
    if (this.state !== 'playing') return;
    this.setState('paused');
    this.ui.showPause(this.world, tab);
  }

  resume() {
    if (!this.world) return;
    this.setState('playing');
    this.ui.closeOverlay();
  }

  openLevelUp() {
    const w = this.world;
    w.pendingLevelUps--;
    this.setState('levelup');
    this.ui.showLevelUp(w, rollChoices(w), {
      choose: (c) => { applyChoice(w, c); this.audio.play('chestItem'); this.afterOverlay(); },
      reroll: () => { if (w.player.rerolls <= 0) return null; w.player.rerolls--; this.audio.play('uiClick'); return rollChoices(w); },
      skip: () => { if (w.player.skips <= 0) return false; w.player.skips--; w.player.addXp(w.player.xpNext * 0.15); this.afterOverlay(); return true; },
      banish: (c) => { if (w.player.banishes <= 0) return null; w.player.banishes--; w.banished.add(c.id); this.audio.play('uiBack'); return rollChoices(w); },
    });
  }

  openChest(info) {
    const w = this.world;
    const contents = rollChest(w, info.tier);
    for (const it of contents.items) applyChoice(w, it);
    w.stats.gold += contents.gold; // already scaled by greed/stage in rollChest
    this.setState('chest');
    this.audio.play('chestOpen');
    this.ui.showChest(w, contents, () => this.afterOverlay());
  }

  afterOverlay() {
    if (!this.world) return;
    this.setState('playing');
    this.ui.closeOverlay();
    // chain further level-ups / chests without a gameplay frame in between
    this.checkInterrupts();
  }

  continueEndless() {
    const w = this.world;
    w.opts.endless = true;
    w.spawner.endless = true;
    this.setState('playing');
    this.ui.closeOverlay();
    w.banner('Endless Tide', 'The horde will never stop', 'danger');
  }

  recordStageClear(w) {
    const sd = this.save.data;
    if (!sd.clearedStages.includes(w.stage.id)) sd.clearedStages.push(w.stage.id);
    if (w.opts.cursed && !sd.cursedCleared.includes(w.stage.id)) sd.cursedCleared.push(w.stage.id);
    this.save.save();
    this.achievements.check(w.runSummary());
  }

  endRun(victory) {
    const w = this.world;
    if (!w || this.state === 'results') return;
    const sd = this.save.data, s = sd.stats, run = w.runSummary();
    const gold = Math.round(w.stats.gold);
    sd.gold += gold;
    s.totalKills += run.kills; s.totalGold += gold; s.playTime += w.time;
    s.eliteKills += run.elites; s.bossKills += run.bosses; s.evolutions += run.evolutions;
    s.treasures += run.treasures; s.shrines += run.shrines; s.goldCrabs += run.goldCrabs;
    s.highestLevel = Math.max(s.highestLevel, run.level);
    s.highestCombo = Math.max(s.highestCombo, run.maxCombo);
    s.longestRun = Math.max(s.longestRun, w.time);
    s.chests += w.stats.chests;
    if (victory || w.stageCleared) s.victories++; else s.deaths++;
    for (const [id, n] of Object.entries(w.stats.killsByEnemy)) this.save.discover('enemies', id, n);
    this.save.save();
    this.achievements.check(null);
    this.setState('results');
    this.audio.playMusic(null);
    this.audio.play(victory || w.stageCleared ? 'victory' : 'gameOver');
    this.ui.showResults(w, { victory: victory || w.stageCleared, gold });
  }

  retry() { const o = this.runOpts; this.world = null; this.startRun(o); }

  quitToMenu() {
    this.world = null;
    FX.busy = 0; FX.alpha = 1; FX.hitRate = 0;   // the menu backdrop's effects draw at full strength
    this.setState('menu');
    this.ui.showTitle();
    this.audio.playMusic('title');
  }
}
