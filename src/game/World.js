import { blit } from '../render/atlas.js';
import { CONFIG } from '../config.js';
import { TAU, rand, chance, clamp, mixColor } from '../core/math.js';
import { SpatialHash } from '../core/spatialHash.js';
import { ENEMIES } from '../data/enemies.js';
import { STAGES } from '../data/stages.js';
import { CHARACTERS } from '../data/characters.js';
import { ABILITIES } from '../data/abilities.js';
import { SHOP_UPGRADES } from '../data/shop.js';
import { Player } from './Player.js';
import { Enemy } from './Enemy.js';
import { Pickup } from './Pickup.js';
import { EnemyShot } from './projectiles.js';
import { HazardSystem, shapeHits } from './hazards.js';
import { Spawner } from './Spawner.js';
import { MapEvents } from './MapEvents.js';
import { createWeapon } from './weapons/index.js';
import { ABILITY_IMPL } from './abilities.js';
import { ParticleSystem } from '../render/particles.js';
import { Effects } from '../render/effects.js';
import { FloatingText } from '../render/floatingText.js';
import { Background } from '../render/background.js';
import { Weather } from '../render/weather.js';
import { glowSprite } from '../render/glow.js';
import { TerrainMap } from './TerrainMap.js';
import { moveModeOf } from './terrainDefs.js';
import { materialOf, MATERIALS } from '../data/materials.js';
import { Tide } from './Tide.js';
import { FX } from '../render/fxBudget.js';

const COMBO_MILESTONES = [25, 50, 100, 250, 500, 1000, 2000, 5000, 10000];

/** Sum of permanent shop upgrades as stat modifiers. */
export function metaModifiers(save) {
  const mods = {};
  for (const up of SHOP_UPGRADES) {
    const rank = save.upgradeRank(up.id);
    if (rank) mods[up.stat] = (mods[up.stat] || 0) + up.per * rank;
  }
  return mods;
}

/** One run: owns every entity and system of the action game. */
export class World {
  constructor(game, opts) {
    this.game = game;
    this.audio = game.audio;
    this.input = game.input;
    this.sprites = game.sprites;
    this.renderer = game.renderer;
    this.camera = game.renderer.camera;
    this.lighting = game.lighting;
    this.settings = game.save.settings;
    this.opts = opts;
    this.stage = STAGES[opts.stageId];
    this.time = 0; this.dt = CONFIG.FIXED_DT; this.frame = 0; this.realTime = 0;

    this.player = new Player(this, CHARACTERS[opts.characterId], metaModifiers(game.save));
    this.enemies = []; this.projectiles = []; this.enemyShots = []; this.pickups = [];
    this.tempWeapons = []; this.auras = []; this.timers = []; this.tempLights = [];
    this.grid = new SpatialHash(80);
    this._sep = [];

    this.particles = new ParticleSystem();
    this.particles.setQuality(this.settings.particles);
    this.fx = new Effects(this.particles);
    this.texts = new FloatingText();
    this.texts.enabled = this.settings.damageNumbers;
    this.hazards = new HazardSystem(this);
    this.spawner = new Spawner(this, this.stage, opts);
    this.tide = new Tide(this);
    this._hitCount = 0;
    FX.busy = 0; FX.alpha = 1; FX.hitRate = 0;
    this.events = new MapEvents(this, this.stage);
    const seed = (Math.random() * 1e9) | 0;
    this.terrain = new TerrainMap(this.stage.terrain, seed);
    this.background = new Background(this.stage.terrain, seed, this.terrain);
    this.weather = new Weather(this.stage.weather, this.particles);
    this.weather.onThunder = () => this.audio.play('thunder', { volume: 0.7, pitch: 0.7 });

    this.stats = { kills: 0, gold: 0, damageTaken: 0, healed: 0, maxCombo: 0, elites: 0, bosses: 0, chests: 0, evolutions: 0, dashes: 0, shrines: 0, treasures: 0, goldCrabs: 0, firstHitTime: null, killsByEnemy: {} };
    this.combo = { count: 0, timer: 0, milestone: 0 };
    this.pendingLevelUps = 0; this.pendingChests = [];
    this.banished = new Set();
    this.boss = null; this.stageCleared = false;
    this.over = false; this.deathTimer = 0; this.victoryPending = false;
    this.enemySpeedMult = 1; this.spawnRateMult = 1; this.xpEventMult = 1;
    this.freezeTime = 0; this.timeScale = 1; this.slowmo = { scale: 1, time: 0 };
    this.flashState = { color: '#ffffff', alpha: 0 };
    this.hurtOverlay = 0;
    this.enemyCount = 0; this.propCount = 0;
    this.overflowGem = null;
    this.soulHealBudget = 0;
    this.achievementTimer = 1;
    this.hitstopT = 0; this.hitstopCd = 0;
    this.mobShotCd = 0;
    this._sounds = new Set(this.audio.constructor.soundNames || []);

    this.abilitySource = { id: 'ability', name: ABILITIES[this.player.char.ability].name, icon: ABILITIES[this.player.char.ability].icon, damageDealt: 0, kills: 0, trackDamage(n) { this.damageDealt += n; } };

    const start = this.terrain.findStart();
    this.player.x = start.x; this.player.y = start.y;
    this.camera.snap(start.x, start.y);
    this.background.prewarm(start.x, start.y);
    const ids = new Set(['barrel', 'crate', 'goldcrab']);
    for (const wv of this.stage.waves) for (const id of Object.keys(wv.pool)) ids.add(id);
    this.sprites.preload([...ids].map((id) => ENEMIES[id].sprite));
    this.addWeapon(this.player.char.weapon);
  }

  // =========================================================================================
  // Simulation
  update(dt) {
    this.realTime += dt;
    // hit-stop: freeze the action for a few frames on heavy blows (the camera keeps shaking)
    if (this.hitstopT > 0) { this.hitstopT -= dt; this.camera.update(dt); return; }
    if (this.hitstopCd > 0) this.hitstopCd -= dt;
    if (this.slowmo.time > 0) { this.slowmo.time -= dt; this.timeScale = this.slowmo.time > 0 ? this.slowmo.scale : 1; }
    const sdt = dt * this.timeScale;
    this.dt = sdt;
    this.time += sdt;
    this.frame++;
    this.freezeTime = Math.max(0, this.freezeTime - sdt);
    this.mobShotCd = Math.max(0, this.mobShotCd - sdt);
    this.flashState.alpha = Math.max(0, this.flashState.alpha - dt * 2.5);
    this.hurtOverlay = Math.max(0, this.hurtOverlay - dt * 1.5);
    this.soulHealBudget = Math.min(8, this.soulHealBudget + dt * 8);

    if (this.timers.length) {
      const ready = [];
      for (const t of this.timers) { t.t -= sdt; if (t.t <= 0) ready.push(t); }
      if (ready.length) { this.timers = this.timers.filter((t) => t.t > 0); for (const t of ready) t.fn(); }
    }

    const p = this.player;
    if (!p.dead) {
      const sp = this.camera.worldToScreen(p.x, p.y);
      p.update(sdt, this.input, sp);
    } else {
      this.deathTimer -= dt;
      p.vx *= 0.9; p.vy *= 0.9;
    }
    this.camera.follow(p.x, p.y, dt, p.vx * 0.12, p.vy * 0.12);
    this.camera.update(dt);

    if (!p.dead) { this.spawner.update(sdt); this.events.update(sdt); this.tide.update(sdt); }
    this.updateFxBudget(sdt);

    this.grid.clear();
    for (const e of this.enemies) if (!e.dead) this.grid.insert(e);

    for (const w of this.tempWeapons) w.update(sdt);
    this.updateAuras(sdt);
    for (const pr of this.projectiles) if (!pr.dead) pr.update(sdt);
    this.updateEnemies(sdt);
    for (const s of this.enemyShots) s.update(sdt);
    this.hazards.update(sdt);
    for (const pk of this.pickups) if (!pk.dead) pk.update(sdt, this);
    this.particles.update(sdt);
    this.fx.update(sdt);
    this.texts.update(sdt);
    this.weather.update(sdt, this.camera);
    for (const l of this.tempLights) l.life -= dt;

    if (this.combo.timer > 0) { this.combo.timer -= sdt; if (this.combo.timer <= 0) { this.combo.count = 0; this.combo.milestone = 0; } }

    // compaction
    if (this.frame % 2 === 0) {
      this.enemies = this.enemies.filter((e) => !e.dead);
      this.projectiles = this.projectiles.filter((x) => !x.dead);
      this.pickups = this.pickups.filter((x) => !x.dead);
      this.tempWeapons = this.tempWeapons.filter((x) => !x.dead);
      this.tempLights = this.tempLights.filter((l) => l.life > 0);
    }
    this.enemyShots = this.enemyShots.filter((x) => !x.dead);
    let ec = 0, pc = 0;
    for (const e of this.enemies) if (!e.dead) { if (e.isProp) pc++; else ec++; }
    this.enemyCount = ec; this.propCount = pc;
    this.audio.setMusicIntensity(Math.min(1, ec / 90 + (this.boss ? 0.4 : 0)));
    if (this.boss && this.boss.dead) this.boss = null;

    // low health: a slow heartbeat under the action
    if (!p.dead && p.hp / p.stats.maxHp < 0.3) {
      this.heartT = (this.heartT || 0) - sdt;
      if (this.heartT <= 0) { this.heartT = 0.85; if (this._sounds.has('heartbeat')) this.audio.play('heartbeat', { volume: 0.6 }); }
    }
    this.achievementTimer -= dt;
    if (this.achievementTimer <= 0) { this.achievementTimer = 1; this.game.achievements.check(this.runSummary()); }
  }

  updateEnemies(dt) {
    const p = this.player, sep = this._sep;
    const despawn2 = CONFIG.DESPAWN_DISTANCE ** 2;
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.update(dt);
      if (e.dead) { if (e.escaped && e.goldCrab) this.banner('The Gilded Crab escaped!', '', 'info'); continue; }
      if (!e.ghostly && !e.isProp) {
        this.grid.query(e.x, e.y, e.radius, sep);
        let n = 0;
        for (const o of sep) {
          if (o === e || o.ghostly || o.dead) continue;
          const dx = e.x - o.x, dy = e.y - o.y, rr = e.radius + o.radius;
          const d2 = dx * dx + dy * dy;
          if (d2 >= rr * rr) continue;
          const d = Math.sqrt(d2) || 0.01, overlap = (rr - d) * 0.5;
          const share = o.mass / (e.mass + o.mass);
          e.x += (dx / d) * overlap * share; e.y += (dy / d) * overlap * share;
          if (++n >= 6) break;
        }
      }
      const dx = p.x - e.x, dy = p.y - e.y, d2 = dx * dx + dy * dy;
      if (e.damage > 0 && !e.isProp && !p.dead && e.spawnT > 0.5) {
        const rr = e.radius + p.radius * 0.8;
        if (d2 < rr * rr) {
          if (e.def.behavior === 'exploder') this.killEnemy(e, null);
          else if (!p.invulnerable) this.damagePlayer(e.damage, e);
        }
      }
      if (d2 > despawn2) {
        if (e.isProp) { if (d2 > despawn2 * 2) e.dead = true; }
        else if (!e.boss && !e.noRelocate) { const pos = this.spawner.ringPosition(0, e); e.x = pos.x; e.y = pos.y; e.spawnT = 0.4; e.bornAt = this.time; }
        else if (e.noRelocate && d2 > despawn2 * 1.6) e.dead = true;
      }
    }
  }

  updateAuras(dt) {
    for (const a of this.auras) {
      a.time -= dt; a.tick -= dt; a.t += dt;
      if (a.tick <= 0) {
        a.tick = 0.25;
        for (const e of this.queryEnemies(this.player.x, this.player.y, a.radius)) this.damageEnemy(e, a.dps * 0.25, a.source, { noKnock: true, quiet: true, tick: true });
      }
    }
    this.auras = this.auras.filter((a) => a.time > 0);
  }

  // =========================================================================================
  // Queries
  queryEnemies(x, y, r) { return this.grid.query(x, y, r, []); }

  nearestEnemy(x, y, r, filter) {
    return this.grid.nearest(x, y, r, (e) => e.targetable && (!filter || filter(e)));
  }

  randomEnemiesInView(n, maxDist = 600) {
    const p = this.player, cam = this.camera, md2 = maxDist * maxDist;
    const out = [];
    let seen = 0;
    for (const e of this.enemies) {
      if (!e.targetable || !cam.inView(e.x, e.y, -10)) continue;
      if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 > md2) continue;
      seen++;
      if (out.length < n) out.push(e);
      else { const j = (Math.random() * seen) | 0; if (j < n) out[j] = e; }
    }
    return out;
  }

  strongestEnemyInView() {
    let best = null;
    for (const e of this.enemies) if (e.targetable && this.camera.inView(e.x, e.y, 0) && (!best || e.hp > best.hp)) best = e;
    return best;
  }

  // =========================================================================================
  // Spawning
  spawnEnemy(id, x, y, opts = {}) {
    const def = ENEMIES[id];
    if (!def) return null;
    if (!def.prop && !opts.boss && !opts.elite && this.enemyCount >= CONFIG.MAX_ENEMIES + 40) return null;
    // never drop a creature into water, lava or a rock it cannot stand in
    const mode = def.prop ? 'walk' : moveModeOf(def);
    if (!opts.anywhere && mode !== 'fly' && mode !== 'free' && !this.terrain.validSpot(x, y, def.radius, mode)) {
      const q = this.terrain.findOpen(x, y, def.radius * (def.prop ? 1.4 : 1), mode, 420);
      x = q.x; y = q.y;
    }
    const regular = !def.prop && !opts.boss, tide = this.tide;
    const e = new Enemy(this, def, x, y, {
      hpScale: opts.hpScale ?? (def.prop ? 1 : this.spawner.hpScale() * tide.hpMult),
      damageScale: this.spawner.damageScale() * (regular ? tide.dmgMult : 1),
      ...opts,
      speedScale: (opts.speedScale ?? 1) * (regular ? tide.speedMult : 1),
      knockResist: regular ? tide.knockResist : 0,
    });
    e.bornAt = this.time;
    // the Tide reads how long ordinary wave enemies survive (not swarms, splits, elites, crabs or bosses)
    e.tideSample = regular && !opts.elite && !opts.instant && !opts.lifetime && opts.hpScale === undefined && def.behavior !== 'flee';
    if (opts.noChest) e.dropsChest = false;
    if (def.prop) e.mass = 1000;
    this.enemies.push(e);
    if (!def.prop) this.enemyCount++;
    return e;
  }

  addProjectile(p) { this.projectiles.push(p); return p; }

  canMobShoot() {
    if (this.mobShotCd > 0) return false;
    let count = 0;
    for (const s of this.enemyShots) if (!s.dead && s.fromMob && ++count >= 8) return false;
    return true;
  }

  enemyShot(x, y, angle, speed, damage, sprite, o) {
    if (this.enemyShots.length > 500) return;
    if (o?.fromMob) this.mobShotCd = 0.35;
    this.enemyShots.push(new EnemyShot(this, x, y, angle, speed, damage, sprite, o));
  }

  addPickup(type, x, y, value = 1, o) {
    const pk = new Pickup(type, x, y, value, o);
    this.pickups.push(pk);
    return pk;
  }

  dropGem(x, y, value) {
    let gems = 0;
    for (const pk of this.pickups) if (pk.type === 'gem' && !pk.dead) gems++;
    if (gems >= CONFIG.GEM_CAP) {
      if (!this.overflowGem || this.overflowGem.dead) this.overflowGem = this.addPickup('gem', x, y, 0);
      this.overflowGem.setValue(this.overflowGem.value + value);
      return;
    }
    this.addPickup('gem', x, y, value, { burst: rand(10, 50) });
  }

  addWeapon(id) {
    const w = createWeapon(this, id);
    this.player.weapons.push(w);
    this.game.save.discover('weapons', id);
    return w;
  }

  evolveWeapon(fromId, intoId) {
    const p = this.player;
    const idx = p.weapons.findIndex((w) => w.id === fromId);
    if (idx < 0) return;
    const old = p.weapons[idx];
    const nw = createWeapon(this, intoId);
    nw.damageDealt = old.damageDealt; nw.kills = old.kills; nw.acquiredAt = old.acquiredAt;
    p.weapons[idx] = nw;
    this.stats.evolutions++;
    this.game.save.discover('weapons', intoId);
    this.audio.play('evolve');
    this.fx.levelUp(p.x, p.y);
    this.fx.shockwave(p.x, p.y, 260, '#ffd24a', 0.7);
    this.banner('Evolution!', nw.name, 'evolve');
  }

  setBoss(e) { this.boss = e; this.audio.playMusic('boss'); }

  // =========================================================================================
  // Combat
  damageEnemy(e, amount, source, o = {}) {
    if (e.dead || e.invulnerable) return 0;
    const p = this.player;
    let crit = false;
    if (!o.noCrit && !e.isProp && (o.forceCrit || Math.random() < p.stats.critChance + (o.critBonus || 0))) { crit = true; amount *= p.stats.critDamage; }
    amount = Math.max(1, amount);
    if (e.isProp) amount = e.hp;
    const dealt = Math.min(amount, e.hp);
    e.hp -= amount;
    e.flash = 0.12;
    const ang = o.kx || o.ky ? Math.atan2(o.ky, o.kx) : Math.atan2(e.y - p.y, e.x - p.x);
    e.hitT = 1; e.hitDx = Math.cos(ang); e.hitDy = Math.sin(ang);
    if (source && source.trackDamage) source.trackDamage(dealt);
    if (!o.noKnock && o.knock && (o.kx || o.ky)) e.knockback(o.kx, o.ky, o.knock * 140);
    this._hitCount++;
    // a busy fight thins out the per-hit feedback (numbers, sparks, kicks) so the screen stays readable
    const busy = FX.busy;
    if (this.texts.enabled && !e.isProp && this.camera.inView(e.x, e.y, 20)) {
      if (crit) {
        if (Math.random() >= busy * 0.6) this.texts.add(e.x, e.y - e.radius - 10, Math.round(amount) + '!', { color: '#ffe248', size: 24, pop: 1.0, life: 0.9, outline: 'rgba(10,6,14,0.96)' });
        if (busy < 0.35) this.texts.add(e.x + rand(-10, 10), e.y - e.radius - 30, 'CRIT!', { color: '#ff8a2a', size: 14, pop: 0.8, life: 0.65, vy: -70, outline: 'rgba(10,6,14,0.96)' });
        this.game.ui.hud.log?.(`Dealt ${Math.round(amount)} Damage — Critical Hit!`, 'crit');
      } else if (Math.random() >= busy * 0.85 && (!o.tick || Math.random() < 0.3)) {
        // steady ticks (auras, pools, burning) only show a few small numbers: they were most of the clutter
        this.texts.add(e.x, e.y - e.radius - 6, Math.round(amount), { color: o.color || '#fffaf0', size: o.tick ? 13 : 16, pop: o.tick ? 0.25 : 0.45, outline: 'rgba(10,6,14,0.95)' });
      }
    }
    const mat = materialOf(e.def), wet = e.wade > 0.3 && !e.flying;
    const power = 0.45 + Math.min(1.4, amount / 40);
    if (!o.quiet) {
      if (busy < 0.5 || Math.random() < 1.25 - busy) this.fx.impact(e.x, e.y - e.radius * 0.6, ang, mat, power, crit, wet);
      this.sound(crit ? 'hitCrit' : mat.hit, 'hit', { volume: crit ? 0.85 : 0.68, pan: this.panOf(e.x) });
      const kick = 1 - busy;
      if (crit && !e.isProp) {
        if (busy < 0.25) {
          this.hitstop(e.boss ? 0.048 : 0.032);
          this.camera.punchZoom(0.015);
          this.flashLight(e.x, e.y, 85, '#ffe058', 0.10);
        }
        this.camera.kick(e.hitDx * 3.5 * kick, e.hitDy * 3.5 * kick);
      } else if (!e.isProp) {
        this.camera.kick(e.hitDx * 1.1 * kick, e.hitDy * 1.1 * kick);
      }
    } else {
      if (Math.random() < 0.45 * (1 - 0.8 * busy)) this.fx.impact(e.x, e.y - e.radius * 0.6, ang, mat, power * 0.75, crit, wet);
      // still give tactile hit audio on AOE weapons (rate-limited inside AudioEngine)
      if (!e.isProp) this.sound(crit ? 'hitCrit' : mat.hit, 'hit', { volume: crit ? 0.62 : 0.38, pan: this.panOf(e.x) });
    }
    if (e.hp <= 0) this.killEnemy(e, source);
    return dealt;
  }

  killEnemy(e, source) {
    if (e.dead) return;
    e.dead = true;
    const def = e.def, p = this.player;
    if (e.isProp) {
      this.fx.kill(e, MATERIALS.wood, false, e.hitT > 0 ? Math.atan2(e.hitDy, e.hitDx) : undefined);
      this.fx.dust(e.x, e.y + 6, 5);
      this.sound('killBone', 'chain', { volume: 0.5, pitch: 0.8 });
      this.dropPropLoot(e.x, e.y);
      return;
    }
    this.stats.kills++;
    this.stats.killsByEnemy[def.id] = (this.stats.killsByEnemy[def.id] || 0) + 1;
    if (e.tideSample) this.tide.onKill(this.time - e.bornAt);
    if (source) source.kills = (source.kills || 0) + 1;

    // combo
    this.combo.count++; this.combo.timer = CONFIG.COMBO_WINDOW;
    if (this.combo.count > this.stats.maxCombo) this.stats.maxCombo = this.combo.count;
    const ms = COMBO_MILESTONES[this.combo.milestone];
    if (ms && this.combo.count >= ms) {
      this.combo.milestone++;
      this.game.ui.comboMilestone(ms);
      this.audio.play('combo');
      if (ms >= 100) this.addGold(Math.round(ms / 25));
    }

    p.gainCharge(e.boss ? 40 : e.elite ? 15 : 1);
    const big = e.elite || e.boss || def.heavy;
    const mat = materialOf(def), ang = e.hitT > 0 ? Math.atan2(e.hitDy, e.hitDx) : undefined, wet = e.wade > 0.3 && !e.flying;
    this.fx.kill(e, mat, big, ang, wet);
    this.addCorpse(e, mat, big);
    this.sound(mat.kill, 'enemyDie', { volume: big ? 0.88 : 0.58, pan: this.panOf(e.x) });
    if (e.elite || e.boss) {
      this.audio.play('eliteDie', { volume: 0.88 });
      this.shake(e.boss ? 0.65 : 0.22);
      this.camera.punchZoom(e.boss ? 0.05 : 0.022);
      this.hitstop(e.boss ? 0.12 : 0.07);
      this.game.ui.hud.log?.(`Slain ${e.def.name}!`, 'elite');
    } else if (def.heavy) {
      // brutes and golems are common in late waves: a thud, not a full elite-kill freeze every second
      this.audio.play('eliteDie', { volume: 0.55 });
      this.weaponShake(0.14);
      this.hitstop(0.03);
    }

    if (e.xp > 0 && !e.noXp) this.dropGem(e.x, e.y, e.xp * this.stage.xpMult);
    if (!e.boss && !e.elite) this.rollDrop(e.x, e.y);
    if (def.behavior === 'exploder') this.monkeyBlast(e);
    if (def.splits) for (let i = 0; i < def.splits.count; i++) this.spawnEnemy(def.splits.into, e.x + rand(-12, 12), e.y + rand(-12, 12), { instant: true });
    if (source?.goldOnKill && Math.random() < source.goldOnKill) this.addPickup('coin', e.x, e.y, 1);
    if (source?.healOnKill && this.soulHealBudget >= source.healOnKill) { this.soulHealBudget -= source.healOnKill; p.heal(source.healOnKill, true); }
    if (e.goldCrab) {
      this.stats.goldCrabs++;
      for (let i = 0; i < 6; i++) this.addPickup('bigCoin', e.x, e.y, 10, { burst: rand(100, 240) });
      for (let i = 0; i < 16; i++) this.addPickup('coin', e.x, e.y, 2, { burst: rand(80, 260) });
      this.banner('Gilded Crab caught!', 'A fortune in doubloons', 'shrine');
      this.audio.play('purchase');
    }
    if (e.elite) {
      this.stats.elites++;
      for (let i = 0; i < 5; i++) this.addPickup('coin', e.x, e.y, 2, { burst: rand(60, 180) });
    }
    if (e.dropsChest && !e.isFinal) this.addPickup(e.boss ? 'chestGold' : 'chest', e.x, e.y, 1, { burst: 0, data: { tier: e.boss ? 'boss' : 'normal' } });
    if (e.boss) this.onBossKilled(e);
  }

  rollDrop(x, y) {
    const luck = this.player.stats.luck;
    if (chance(0.022 * luck)) this.addPickup('coin', x, y, chance(0.2) ? 3 : 1);
    else if (chance(0.0035 * luck)) this.addPickup('food', x, y);
    else if (chance(0.0028 * luck)) this.addPickup('charge', x, y);
    else if (chance(0.0011 * luck)) this.addPickup('magnet', x, y);
    else if (chance(0.0008 * luck)) this.addPickup('bomb', x, y);
    else if (chance(0.0008 * luck)) this.addPickup('freeze', x, y);
  }

  dropPropLoot(x, y) {
    const r = Math.random();
    if (r < 0.32) this.addPickup('coin', x, y, 3);
    else if (r < 0.38) this.addPickup('bigCoin', x, y, 12);
    else if (r < 0.62) this.addPickup('food', x, y);
    else if (r < 0.7) this.addPickup('magnet', x, y);
    else if (r < 0.76) this.addPickup('bomb', x, y);
    else if (r < 0.82) this.addPickup('freeze', x, y);
    else this.addPickup('charge', x, y);
  }

  monkeyBlast(e) {
    this.fx.explosion(e.x, e.y, 60, ['#fff2b0', '#ffb04a', '#ff5a1a']);
    this.audio.play('explosion', { volume: 0.5 });
    this.shake(0.12);
    const p = this.player;
    if (shapeHits({ type: 'circle', x: e.x, y: e.y, r: 60 }, p.x, p.y, p.radius * 0.8)) this.damagePlayer(e.damage, e);   // matches its red marker
    for (const o of this.queryEnemies(e.x, e.y, 60)) if (o !== e && !o.boss) this.damageEnemy(o, 25, null, { noCrit: true, quiet: true });
  }

  onBossKilled(e) {
    this.stats.bosses++;
    this.setSlowmo(0.25, 1.4);
    this.flash('#ffffff', 0.6);
    this.camera.punchZoom(0.08);
    this.audio.play('bossDie');
    for (let i = 0; i < 7; i++) this.schedule(0.12 * i, () => this.fx.explosion(e.x + rand(-60, 60), e.y + rand(-60, 40), rand(50, 90), ['#ffffff', '#ffd27a', e.def.colors[0]], { noDecal: i % 2 === 1 }));
    for (let i = 0; i < 14; i++) this.addPickup('coin', e.x, e.y, 3, { burst: rand(80, 260) });
    for (let i = 0; i < 10; i++) this.dropGem(e.x + rand(-40, 40), e.y + rand(-40, 40), e.xp / 10);
    this.audio.playMusic(this.stage.music);
    this.game.save.discover('enemies', e.def.id);
    if (e.isFinal) {
      this.stageCleared = true;
      this.game.recordStageClear(this);
      this.banner('Stage Cleared!', this.stage.name + ' is safe — for now', 'victory');
      this.audio.play('victory');
      // the stage master's hoard opens on its own, then the victory prompt appears
      this.schedule(1.6, () => { this.pendingChests.push({ tier: 'final' }); this.stats.chests++; });
      if (!this.opts.endless) this.schedule(1.7, () => { this.victoryPending = true; });
    } else this.banner(e.def.name + ' defeated!', 'Claim the treasure it guarded', 'victory');
  }

  /** Area damage + explosion visuals. source may be null for environmental damage. */
  explode(x, y, radius, damage, source, o = {}) {
    const pal = o.palette || ['#fff2b0', '#ffb04a', '#ff5a1a'];
    const weapon = !!(source && source.def && source !== this.abilitySource);
    this.fx.explosion(x, y, radius, pal, o);
    if (!o.quiet) this.audio.play(o.sound || 'explosion', { volume: o.volume ?? 0.55 });
    if (weapon) this.weaponShake(o.shake ?? 0.1); else this.shake(o.shake ?? 0.1);
    if (!weapon || Math.random() >= FX.busy * 0.6) this.flashLight(x, y, radius * 1.55, pal[1], 0.18);
    const dmg = o.enemyDamage ?? damage;
    for (const e of this.queryEnemies(x, y, radius)) {
      if (e.dead || e.invulnerable) continue;
      const dx = e.x - x, dy = e.y - y, l = Math.hypot(dx, dy) || 1;
      this.damageEnemy(e, dmg, source, { kx: dx / l, ky: dy / l, knock: o.knock ?? 1, quiet: true });
    }
  }

  damagePlayer(amount, src) {
    const p = this.player;
    if (p.invulnerable || p.dead || this.over) return;
    const dmg = Math.max(1, Math.round(amount - p.stats.armor));
    p.hp -= dmg; p.iframes = 0.65; p.hurtFlash = 1;   // a short grace after each blow, so a crowd can't shred the captain in a blink
    this.stats.damageTaken += dmg;
    if (this.stats.firstHitTime === null) this.stats.firstHitTime = this.time;
    this.texts.add(p.x, p.y - 34, '-' + dmg, { color: '#ff5a5a', size: 18, always: true, important: true });
    this.audio.play('playerHurt');
    this.shake(0.28);
    this.hitstop(0.05, true);
    if (src && src.x !== undefined) { const l = Math.hypot(p.x - src.x, p.y - src.y) || 1; this.camera.kick((p.x - src.x) / l * 4, (p.y - src.y) / l * 4); }
    this.hurtOverlay = Math.min(1, this.hurtOverlay + 0.5);
    this.input.rumble(0.55, 0.35, 140);
    this.fx.impact(p.x, p.y - 10, src && src.x !== undefined ? Math.atan2(p.y - src.y, p.x - src.x) : undefined, MATERIALS.flesh, 0.8, false, p.wade > 0.3);
    if (p.hp <= 0) {
      if (p.revivals > 0) {
        p.revivals--;
        p.hp = p.stats.maxHp * 0.5; p.iframes = 2.5;
        this.banner('Second Wind!', 'You refuse to sink', 'victory');
        this.audio.play('ability');
        this.fx.levelUp(p.x, p.y);
        this.fx.shockwave(p.x, p.y, 400, '#ffe27a', 0.6);
        for (const e of this.queryEnemies(p.x, p.y, 400)) { const dx = e.x - p.x, dy = e.y - p.y, l = Math.hypot(dx, dy) || 1; this.damageEnemy(e, 100 * p.stats.might, null, { kx: dx / l, ky: dy / l, knock: 10, quiet: true }); }
      } else {
        p.hp = 0; p.dead = true; this.over = true; this.deathTimer = 2;
        this.audio.play('playerDie');
        this.setSlowmo(0.3, 1.5);
        this.audio.stopMusic();
        this.fx.explosion(p.x, p.y, 80, ['#ffffff', '#ff8a8a', '#a02030'], { noDecal: true });
      }
    }
  }

  collect(pk) {
    const p = this.player;
    switch (pk.type) {
      case 'gem': {
        const bonus = 1 + Math.min(0.5, this.combo.count / 400);
        const n = p.addXp(pk.value * p.stats.growth * this.xpEventMult * bonus);
        this.audio.play('gem', { volume: 0.4 });
        if (Math.random() < 0.5) this.fx.pickup(pk.x, pk.y, pk.glowColor);
        if (n > 0) {
          this.pendingLevelUps += n;
          this.fx.levelUp(p.x, p.y);
          this.texts.add(p.x, p.y - 46, 'LEVEL UP!', { color: '#ffe458', size: 22, pop: 1.0, life: 1.2, always: true, important: true });
          this.game.ui.hud.log?.(`Level Up! Reached LV ${p.level}`, 'gold');
          this.audio.play('levelUp');
        }
        break;
      }
      case 'coin': case 'bigCoin':
        this.addGold(pk.value);
        this.audio.play('gold', { volume: 0.5 });
        this.fx.pickup(pk.x, pk.y, '#ffd24a');
        break;
      case 'food': p.heal(30); this.audio.play('heal'); break;
      case 'magnet': this.magnetAll(); this.audio.play('magnet'); this.banner('Lodestone!', 'Every gem flies to you', 'info'); break;
      case 'bomb': this.nuke(); break;
      case 'freeze':
        this.freezeTime = 6;
        this.audio.play('freeze');
        this.flash('#8ae4ff', 0.4);
        this.banner('Time stands still', 'Enemies are frozen for 6 seconds', 'info');
        break;
      case 'charge': p.gainCharge(p.ability.def.charge * 0.5); this.audio.play('combo', { pitch: 1.2 }); this.fx.ring(p.x, p.y, 50, '#ffe27a', 3, 0.3); break;
      case 'chest': case 'chestGold':
        this.pendingChests.push({ tier: pk.data?.tier || 'normal' });
        this.stats.chests++;
        break;
    }
  }

  addGold(amount) {
    const g = amount * this.player.stats.greed * this.stage.goldMult * (this.opts.cursed ? 1.5 : 1);
    this.stats.gold += g;
    if (g >= 3) {
      this.texts.add(this.player.x, this.player.y - 42, '+' + Math.round(g) + 'G', { color: '#ffe048', size: 16, always: true });
      this.game.ui.hud.log?.(`You gained ${Math.round(g)} Gold`, 'gold');
    }
  }

  magnetAll() { for (const pk of this.pickups) if (pk.type === 'gem' || pk.type === 'coin') pk.magnetize(250); }

  nuke() {
    const p = this.player;
    this.audio.play('bigExplosion');
    this.flash('#fff2c0', 0.8);
    this.shake(0.7);
    this.fx.shockwave(p.x, p.y, Math.max(this.camera.viewW, this.camera.viewH) * 0.7, '#ffd27a', 0.6);
    for (const e of this.enemies) {
      if (e.dead || e.isProp || !this.camera.inView(e.x, e.y, 30)) continue;
      if (e.boss || e.elite) this.damageEnemy(e, e.maxHp * 0.1, null, { noCrit: true, quiet: true });
      else this.damageEnemy(e, e.hp + 1, null, { noCrit: true, quiet: true });
    }
  }

  activateAbility() {
    const p = this.player;
    const impl = ABILITY_IMPL[p.char.ability];
    impl?.(this, p, this.abilitySource);
    this.camera.punchZoom(0.06);
    this.fx.ring(p.x, p.y, 120, '#ffe27a', 5, 0.4);
    this.texts.add(p.x, p.y - 50, this.abilitySource.name + '!', { color: '#ffe27a', size: 20, always: true, important: true, life: 1.1 });
    this.input.rumble(0.8, 0.6, 220);
  }

  addAura(a) { this.auras.push({ ...a, tick: 0, t: 0 }); }

  // =========================================================================================
  // Utilities
  schedule(delay, fn) { this.timers.push({ t: delay, fn }); }
  /** Freezes the action briefly so heavy blows land with weight. Small requests (crits, heavy kills)
   *  only happen in calm moments and are rate-limited: in a busy fight a stream of them reads as stutter. */
  hitstop(t, important = false) {
    if (this.settings.hitstop === false) return;
    if (t < 0.06 && !important) {
      if (this.hitstopCd > 0 || FX.busy > 0.25) return;
      this.hitstopCd = 0.3;
    }
    this.hitstopT = Math.max(this.hitstopT, t);
    this.hitstopCd = Math.max(this.hitstopCd, 0.14);
  }
  /** Screen shake from the player's own weapons: softened when the fight is busy and capped, so a
   *  constant stream of explosions doesn't keep the camera trembling. */
  weaponShake(amount) {
    const cam = this.camera, cap = 0.3 * cam.shakeScale;
    if (cam.trauma < cap) cam.trauma = Math.min(cap, cam.trauma + amount * (1 - 0.75 * FX.busy) * cam.shakeScale);
  }
  /** Measures how busy the fight is and publishes it (render/fxBudget.js) for effects to scale with. */
  updateFxBudget(dt) {
    FX.hitRate += (this._hitCount / dt - FX.hitRate) * (1 - Math.exp(-dt / 0.4));
    this._hitCount = 0;
    const load = Math.max((FX.hitRate - 30) / 140, (this.projectiles.length - 50) / 130, (this.particles.active.length - 450) / 650);
    const target = clamp(load, 0, 1);
    FX.busy += (target - FX.busy) * (1 - Math.exp(-dt / (target > FX.busy ? 0.25 : 1.5)));
    FX.alpha = 1 - 0.25 * FX.busy;
  }
  /** Plays name, or fallback when the audio engine doesn't know name. */
  sound(name, fallback, opts) { this.audio.play(this._sounds.has(name) ? name : fallback, opts); }
  panOf(x) { return Math.max(-0.7, Math.min(0.7, (x - this.camera.x) / (this.camera.viewW * 0.6))); }
  /** The creature topples over (or drifts away, for spirits) and darkens before vanishing. */
  addCorpse(e, mat, big) {
    if (e.isProp || !this.camera.inView(e.x, e.y, 60)) return;
    const spr = this.sprites.enemy(e.def.sprite), n = spr.frames.length;
    const f = Number.isFinite(e.anim) ? ((Math.floor(e.anim) % n) + n) % n : 0;
    const rise = mat === MATERIALS.ether || e.def.ghostly;
    this.fx.corpse({
      e: spr.frames[f], white: spr.white[f], dark: rise ? null : this.sprites.enemyTint(e.def.sprite, '#0b0807')[f],
      x: e.x, y: e.y, size: spr.size * e.scale, facing: e.facing,
      side: e.hitDx ? Math.sign(e.hitDx) : (Math.random() < 0.5 ? -1 : 1), hx: e.hitDx, hy: e.hitDy,
      rise, life: big ? 1.5 : rise ? 0.6 : 0.95,
    });
  }
  setSlowmo(scale, time) { this.slowmo.scale = scale; this.slowmo.time = time; this.timeScale = scale; }
  flash(color, alpha) { if (!this.settings.flashes) alpha *= 0.3; this.flashState.color = color; this.flashState.alpha = Math.max(this.flashState.alpha, alpha); }
  flashLight(x, y, r, color, life) { if (this.tempLights.length < 30) this.tempLights.push({ x, y, r, color, life, max: life }); }
  shake(amount) { this.camera.shake(amount); }
  banner(title, sub = '', style = 'info') { this.game.ui.banner(title, sub, style); }

  runSummary() {
    const p = this.player;
    return {
      time: this.time, level: p.level, kills: this.stats.kills, gold: Math.round(this.stats.gold), maxCombo: this.stats.maxCombo,
      evolutions: this.stats.evolutions, weapons: p.weapons.length, firstHitTime: this.stats.firstHitTime,
      elites: this.stats.elites, bosses: this.stats.bosses, treasures: this.stats.treasures, shrines: this.stats.shrines, goldCrabs: this.stats.goldCrabs,
    };
  }

  ambientColor() {
    const st = this.stage;
    let c = st.ambient;
    if (st.ambientNight) c = mixColor(st.ambient, st.ambientNight, clamp(this.time / CONFIG.RUN_LENGTH, 0, 1));
    if (this.events.bloodMoon > 0) c = mixColor(c, '#d02a2a', 0.45 * Math.min(1, this.events.bloodMoon / 2));
    if (this.freezeTime > 0) c = mixColor(c, '#a8e0ff', 0.35);
    return c;
  }

  // =========================================================================================
  // Rendering
  render(r) {
    const ctx = r.ctx, cam = this.camera, t = this.time, p = this.player;
    r.clear(this.background.clearColor);
    r.worldTransform();
    this.background.update(cam, this.frame);
    this.background.drawFluid(ctx, cam, t);
    this.background.draw(ctx);
    this.background.drawAnimated(ctx, cam, t);
    this.background.drawPropShadows(ctx, cam);
    this.fx.drawGround(ctx, cam);
    this.hazards.drawGround(ctx, t);
    for (const pr of this.projectiles) if (pr.layer === 'ground') pr.drawLit(ctx, this.sprites, t);
    for (const w of p.weapons) if (w.groundLayer) w.drawLit(ctx, this.sprites, t);
    this.events.draw(ctx);
    for (const pk of this.pickups) if (!pk.dead && cam.inView(pk.x, pk.y, 30)) pk.draw(ctx, this.sprites);
    this.fx.drawCorpses(ctx, cam);

    // actors, y-sorted
    const actors = [];
    for (const e of this.enemies) if (!e.dead && cam.inView(e.x, e.y, 90 * e.scale)) actors.push(e);
    actors.push(p);
    const drawList = this._drawList || (this._drawList = []);
    drawList.length = 0;
    for (const a of actors) drawList.push(a);
    this.background.collectProps(cam, drawList);
    drawList.sort((a, b) => a.y - b.y);
    for (const a of drawList) {
      if (a === p) { if (!p.dead || this.deathTimer > 1.6) p.draw(ctx); }
      else if (a.terrainProp) this.background.drawProp(ctx, a, p);
      else a.draw(ctx, this.sprites, t);
    }
    drawList.length = 0;

    for (const pr of this.projectiles) if (pr.layer !== 'ground') pr.drawLit(ctx, this.sprites, t);
    for (const w of p.weapons) if (!w.groundLayer) w.drawLit(ctx, this.sprites, t);
    for (const w of this.tempWeapons) w.drawLit(ctx, this.sprites, t);
    this.particles.draw(ctx, cam, false);
    if (!p.dead) p.drawHealthBar(ctx);
    this.weather.drawWorld(ctx, cam);
    this.background.drawCanopies(ctx, cam, t, p.x, p.y, 1 / 60);

    // lighting pass
    this.collectLights(t);
    r.screenTransform();
    this.lighting.render(ctx, cam, this.ambientColor());

    // emissive pass
    r.worldTransform();
    ctx.globalCompositeOperation = 'lighter';
    this.background.drawEmissive(ctx, cam, t);
    ctx.globalCompositeOperation = 'lighter';
    for (const e of actors) if (e !== p && (e.elite || e.boss || e.state.telegraphGlow || e.state.armed)) e.drawEmissive(ctx, t);
    for (const pk of this.pickups) if (!pk.dead && cam.inView(pk.x, pk.y, 40)) pk.drawEmissive(ctx);
    this.events.drawEmissive(ctx);
    ctx.globalCompositeOperation = 'source-over';
    for (const pr of this.projectiles) pr.drawEmissive(ctx, this.sprites, t);
    for (const w of p.weapons) w.drawEmissive(ctx, this.sprites, t);
    for (const w of this.tempWeapons) w.drawEmissive(ctx, this.sprites, t);
    this.drawAuras(ctx);
    p.drawEmissive(ctx);
    this.particles.draw(ctx, cam, true);
    this.fx.drawEmissive(ctx);
    // threats last, so shockwaves and enemy shots stay readable through the player's own effects
    // (shots are drawn after lighting on purpose: unlit, they pop at night too)
    this.hazards.drawEmissive(ctx);
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.enemyShots) if (cam.inView(s.x, s.y, 20)) s.drawEmissive(ctx);
    ctx.globalCompositeOperation = 'source-over';
    for (const s of this.enemyShots) if (cam.inView(s.x, s.y, 20)) s.draw(ctx, this.sprites);
    this.texts.draw(ctx, cam);

    // screen space
    this.weather.drawOverlay(ctx, cam, r);
    r.screenTransform();
    this.drawIndicators(ctx, r);
    r.drawVignette(this.stage.vignette);
    const lowHp = p.hp / p.stats.maxHp < 0.3 && !p.dead ? 0.25 + Math.sin(this.realTime * 5) * 0.12 : 0;
    r.drawHurtOverlay(Math.max(this.hurtOverlay * 0.6, lowHp));
    r.drawFlash(this.flashState.color, this.flashState.alpha);
    r.post.setGrade(this.stage.terrain);
    r.post.aberr = Math.min(1, this.hurtOverlay * 1.4);
  }

  collectLights(t) {
    const L = this.lighting, p = this.player, cam = this.camera;
    // rich warm lantern pool around the captain so they always command focus
    L.add(p.x, p.y - 10, 380, '#ffca78', 0.95);
    L.add(p.x, p.y - 10, 175, '#fff4dc', 0.72);
    this.background.addLights(L, cam, t);
    for (const w of p.weapons) w.addLights(L);
    for (const w of this.tempWeapons) w.addLights(L);
    // the player's attacks light the scene, but a capped number of them: dozens of overlapping lights
    // wash out the night and the creatures in it
    let projLights = 0;
    for (const pr of this.projectiles) {
      if (!pr.light || !cam.inView(pr.x, pr.y, 100)) continue;
      if (++projLights > 22) break;
      L.add(pr.x, pr.y, pr.light.r, pr.light.color, pr.light.i * 0.75 * FX.alpha);
    }
    let gems = 0;
    const gemLights = FX.busy > 0.5 ? 36 : 70;
    for (const pk of this.pickups) {
      if (pk.dead || !cam.inView(pk.x, pk.y, 40)) continue;
      if (pk.type === 'chest' || pk.type === 'chestGold') L.add(pk.x, pk.y, 160, '#ffd24a', 0.8);
      else if (gems++ < gemLights) L.add(pk.x, pk.y, 34, pk.glowColor || '#ffffff', 0.5);
    }
    for (const s of this.enemyShots) if (cam.inView(s.x, s.y, 30)) L.add(s.x, s.y, 50, s.glow, 0.6);
    for (const e of this.enemies) if ((e.elite || e.boss) && !e.dead && cam.inView(e.x, e.y, 100)) L.add(e.x, e.y, e.radius * 5, e.boss ? '#ff6a6a' : '#ffd24a', 0.6);
    for (const l of this.tempLights) L.add(l.x, l.y, l.r, l.color, (l.life / l.max) * 0.72 * (1 - 0.4 * FX.busy));
    for (const a of this.auras) L.add(p.x, p.y, a.radius * 2, a.color, 0.7);
    this.events.addLights(L);
    this.hazards.addLights(L);
    // every creature carries a little light of its own, so it reads in the dark and at the edge of the screen
    // (instead of a glow over its body, which washed it into the ground)
    let mobLights = 0;
    for (const e of this.enemies) {
      if (e.dead || e.isProp || e.boss || e.elite || !cam.inView(e.x, e.y, 30)) continue;
      if (++mobLights > 150) break;
      L.add(e.x, e.y - e.radius * 0.5, e.radius * 2.6 + 18, '#ffffff', 0.4);
    }
  }

  drawAuras(ctx) {
    const p = this.player;
    for (const a of this.auras) {
      const f = 0.85 + Math.sin(a.t * 8) * 0.1;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.09 * Math.min(1, a.time);
      blit(ctx, glowSprite(a.color), p.x - a.radius * f, p.y - a.radius * f, a.radius * 2 * f, a.radius * 2 * f);
      ctx.globalAlpha = 0.65 * Math.min(1, a.time);
      ctx.strokeStyle = a.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, a.radius * f, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }

  /** Arrows at the screen edge pointing to shrines, treasure, chests and bosses. */
  drawIndicators(ctx, r) {
    const cam = this.camera;
    const targets = [];
    for (const o of this.events.objects) targets.push({ x: o.x, y: o.y, color: o.kind ? o.kind.color : '#ffd24a', label: o.kind ? 'Shrine' : 'Treasure' });
    for (const pk of this.pickups) if ((pk.type === 'chest' || pk.type === 'chestGold') && !pk.dead) targets.push({ x: pk.x, y: pk.y, color: '#ffd24a', label: 'Chest' });
    if (this.boss && !this.boss.dead) targets.push({ x: this.boss.x, y: this.boss.y, color: '#ff4a5a', label: 'Boss' });
    for (const e of this.enemies) if (e.goldCrab && !e.dead) targets.push({ x: e.x, y: e.y, color: '#ffe27a', label: 'Gilded Crab' });
    const W = r.cssW, H = r.cssH, m = 34;
    for (const tg of targets) {
      if (cam.inView(tg.x, tg.y, -20)) continue;
      const s = cam.worldToScreen(tg.x, tg.y);
      const cx = W / 2, cy = H / 2, dx = s.x - cx, dy = s.y - cy;
      const k = Math.min((W / 2 - m) / Math.abs(dx || 1e-6), (H / 2 - m) / Math.abs(dy || 1e-6));
      const x = cx + dx * k, y = cy + dy * k, a = Math.atan2(dy, dx);
      const pulse = 1 + Math.sin(this.realTime * 6) * 0.12;
      ctx.save();
      ctx.translate(x, y); ctx.rotate(a); ctx.scale(pulse, pulse);
      ctx.fillStyle = tg.color; ctx.strokeStyle = 'rgba(10,8,7,0.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11); ctx.closePath();
      ctx.stroke(); ctx.fill();
      ctx.restore();
      ctx.font = '700 11px "Palatino Linotype", "Book Antiqua", Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lx = x - Math.cos(a) * 26, ly = y - Math.sin(a) * 22;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,8,7,0.85)'; ctx.strokeText(tg.label, lx, ly);
      ctx.fillStyle = '#ece4d2'; ctx.fillText(tg.label, lx, ly);
    }
  }
}
