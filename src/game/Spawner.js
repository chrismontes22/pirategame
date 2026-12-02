import { CONFIG } from '../config.js';
import { TAU, rand, weightedPick, pick } from '../core/math.js';
import { ENEMIES } from '../data/enemies.js';
import { moveModeOf } from './terrainDefs.js';

// Wave director: turns the stage timeline into enemies around the player, runs scripted events
// (swarms, encirclements, elites, bosses) and keeps destructible props scattered nearby.
export class Spawner {
  constructor(world, stage, opts) {
    this.w = world;
    this.stage = stage;
    this.endless = !!opts.endless;
    this.cursed = !!opts.cursed;
    this.waveIdx = 0;
    this.credit = 0;
    this.eventIdx = 0;
    this.propTimer = 2;
    this.endlessBossTimer = 0;
    this.rateMult = 1;
  }

  get minutes() { return this.w.time / 60; }

  /** HP multiplier for regular enemies at the current time (the baseline; World.tide adapts on top). */
  hpScale() {
    const m = this.minutes;
    // linear early on (the first minutes are tuned by hand), steepening from minute 4 so the late waves
    // keep up with a maturing build
    let s = this.stage.hpMult * (1 + m * 0.11 + Math.pow(Math.max(0, m - 4), 1.6) * 0.05);
    if (m > CONFIG.RUN_LENGTH / 60) s *= 1 + (m - CONFIG.RUN_LENGTH / 60) * 0.25; // endless escalation
    if (this.cursed) s *= 1.6;
    return s;
  }

  /** Damage multiplier for enemies and hazards. 0.88: the whole curve was eased ~12% (it felt a touch too punishing). */
  damageScale() { const m = this.minutes; return 0.88 * this.stage.damageMult * (this.cursed ? 1.3 : 1) * (1 + m * 0.025 + Math.max(0, m - 12) * 0.05); }

  currentWave() {
    const waves = this.stage.waves;
    let t = this.w.time;
    if (t > CONFIG.RUN_LENGTH + 30) {
      // endless: cycle through the late waves
      const late = waves.slice(-6, -2);
      return late[Math.floor((t - CONFIG.RUN_LENGTH) / 45) % late.length];
    }
    while (this.waveIdx + 1 < waves.length && waves[this.waveIdx + 1].t <= t) this.waveIdx++;
    return waves[this.waveIdx];
  }

  update(dt) {
    const w = this.w;
    const wave = this.currentWave();
    const endlessBoost = w.time > CONFIG.RUN_LENGTH ? 1 + (w.time - CONFIG.RUN_LENGTH) / 300 : 1;
    const rate = wave.rate * (this.cursed ? 1.25 : 1) * this.rateMult * w.spawnRateMult * endlessBoost;
    const max = Math.min(CONFIG.MAX_ENEMIES, Math.round(wave.max * (this.cursed ? 1.2 : 1) * Math.min(1.5, endlessBoost)));
    this.credit += rate * dt;
    // keep a minimum crowd so the screen never feels empty
    if (w.enemyCount < max * 0.25) this.credit += dt * 4;
    let guard = 0;
    while (this.credit >= 1 && guard++ < 20) {
      this.credit -= 1;
      if (w.enemyCount >= max) { this.credit = 0; break; }
      const id = weightedPick(Object.entries(wave.pool), (e) => e[1])[0];
      const pos = this.ringPosition(0, ENEMIES[id]);
      w.spawnEnemy(id, pos.x, pos.y);
    }

    const events = this.stage.events;
    while (this.eventIdx < events.length && events[this.eventIdx].t <= w.time) this.runEvent(events[this.eventIdx++]);

    // endless: bosses keep coming
    if (this.endless && w.time > CONFIG.RUN_LENGTH + 60) {
      this.endlessBossTimer -= dt;
      if (this.endlessBossTimer <= 0) {
        this.endlessBossTimer = 150;
        const bossIds = events.filter((e) => e.type === 'boss' || e.type === 'finalBoss').map((e) => e.enemy);
        this.runEvent({ type: 'boss', enemy: pick(bossIds) });
      }
    }

    this.propTimer -= dt;
    if (this.propTimer <= 0) {
      this.propTimer = 5;
      if (w.propCount < 6) {
        const a = rand(TAU), d = rand(420, 900);
        w.spawnEnemy(pick(this.stage.props), w.player.x + Math.cos(a) * d, w.player.y + Math.sin(a) * d);
      }
    }
  }

  /** A spawn point just outside the visible area, biased toward where the player is heading. */
  ringPosition(extra = 0, who = null) {
    const def = who && who.def ? who.def : who;
    const mode = def ? (who.move || moveModeOf(def)) : 'walk', r = def ? def.radius : 14;
    let pos = null;
    for (let i = 0; i < 8; i++) {
      pos = this._ringPoint(extra);
      if (this.w.terrain.validSpot(pos.x, pos.y, r, mode)) return pos;
    }
    return pos;
  }

  _ringPoint(extra) {
    const w = this.w, p = w.player, cam = w.camera;
    let a = rand(TAU);
    if ((Math.abs(p.vx) + Math.abs(p.vy) > 20) && Math.random() < 0.45) a = Math.atan2(p.vy, p.vx) + rand(-1, 1);
    // project the direction onto the edge of the visible rectangle, then step just outside it
    const hw = cam.viewW / 2 + 40 + extra, hh = cam.viewH / 2 + 50 + extra;
    const c = Math.cos(a), s = Math.sin(a);
    const k = Math.min(hw / Math.max(1e-6, Math.abs(c)), hh / Math.max(1e-6, Math.abs(s)));
    const d = k + rand(0, 60);
    return { x: cam.x + c * d, y: cam.y + s * d };
  }

  runEvent(ev) {
    const w = this.w, p = w.player, cam = w.camera;
    switch (ev.type) {
      case 'swarm': {
        const a = rand(TAU);
        const dx = Math.cos(a), dy = Math.sin(a);
        const dist = Math.hypot(cam.viewW, cam.viewH) * 0.55;
        const cx = p.x - dx * dist, cy = p.y - dy * dist;
        for (let i = 0; i < ev.count; i++) {
          const off = (i - ev.count / 2) * 26 + rand(-8, 8);
          const back = rand(0, 120);
          const e = w.spawnEnemy(ev.enemy, cx - dy * off - dx * back, cy + dx * off - dy * back, { behavior: 'swarm', state: { dx, dy }, speedScale: 1.5, lifetime: 16 });
          if (e) e.noRelocate = true;
        }
        w.banner('A swarm approaches!', ENEMIES[ev.enemy].name + 's incoming', 'warn');
        w.audio.play('warning', { volume: 0.5 });
        break;
      }
      case 'ring': {
        const r = Math.hypot(cam.viewW / 2, cam.viewH / 2) * 0.85;
        for (let i = 0; i < ev.count; i++) {
          const a = (i / ev.count) * TAU;
          w.spawnEnemy(ev.enemy, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
        }
        w.banner('Surrounded!', 'Break through the ring', 'warn');
        w.audio.play('warning', { volume: 0.5 });
        break;
      }
      case 'elite': {
        const pos = this.ringPosition(0, ENEMIES[ev.enemy]);
        w.spawnEnemy(ev.enemy, pos.x, pos.y, { elite: true });
        w.banner('An elite appears!', 'Defeat it to claim a treasure chest', 'elite');
        w.audio.play('warning', { volume: 0.4, pitch: 1.2 });
        break;
      }
      case 'boss':
      case 'finalBoss': {
        const pos = this.ringPosition(-40);
        const def = ENEMIES[ev.enemy];
        const lvl = 1 + (p.level - 1) * 0.025;
        const boss = w.spawnEnemy(ev.enemy, pos.x, pos.y, { hpScale: lvl * (this.cursed ? 1.6 : 1) * (w.time > CONFIG.RUN_LENGTH + 30 ? 1 + (w.time - CONFIG.RUN_LENGTH) / 240 : 1), boss: true });
        if (boss) {
          boss.isFinal = ev.type === 'finalBoss' && !w.stageCleared;
          w.setBoss(boss);
          w.banner(def.name, ev.type === 'finalBoss' ? 'The master of these waters has come' : 'A fearsome foe approaches', 'boss');
          w.audio.play('bossRoar');
          w.audio.play('warning', { volume: 0.6 });
          w.shake(0.4);
        }
        break;
      }
    }
  }
}
