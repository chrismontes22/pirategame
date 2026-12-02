import { blit } from '../render/atlas.js';
import { TAU, clamp, easeOutBack, rand } from '../core/math.js';
import { BEHAVIORS } from './behaviors.js';
import { BOSS_AI } from './bosses.js';
import { getShadowSprite, glowSprite } from '../render/glow.js';
import { ringSprite, groundRingSprite, telegraphSprite } from '../render/fxSprites.js';
import { DANGER } from './hazards.js';
import { moveModeOf } from './terrainDefs.js';

let NEXT_ID = 1;

export class Enemy {
  constructor(world, def, x, y, opts = {}) {
    this.id = NEXT_ID++;
    this.world = world;
    this.def = def;
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0; this.kx = 0; this.ky = 0;
    this.elite = !!opts.elite;
    this.boss = def.behavior === 'boss';
    this.isProp = !!def.prop;
    this.scale = (def.scale ?? 1) * (this.elite ? 1.45 : 1);
    this.radius = def.radius * (this.elite ? 1.4 : 1);
    this.maxHp = this.hp = Math.max(1, def.hp * (opts.hpScale ?? 1) * (this.elite ? 9.5 : 1));
    this.damage = def.damage * (opts.damageScale ?? 1) * (this.elite ? 1.4 : 1);
    this.speed = def.speed * (opts.speedScale ?? 1) * (this.boss ? 1 : rand(0.9, 1.1)) * (this.elite ? 1.05 : 1);
    this.xp = def.xp * (this.elite ? 25 : 1);
    this.mass = this.boss ? 40 : def.heavy ? 4 : 1;
    if (this.elite) this.mass *= 3;
    this.knockResist = Math.max(this.boss ? 0.97 : this.elite ? 0.75 : def.heavy ? 0.65 : 0, opts.knockResist || 0);
    this.flash = 0; this.facing = 1;
    this.hitT = 0; this.hitDx = 0; this.hitDy = 0;
    this.anim = Math.random() * 4;
    this.slow = 0; this.slowAmt = 0;
    this.burn = 0; this.burnDps = 0; this.burnTick = 0; this.burnSource = null;
    this.freeze = 0; this.stun = 0;
    this.hitTimers = null;
    this.state = opts.state || {};
    this.spawnT = opts.instant ? 1 : 0;
    this.age = 0;
    this.dead = false;
    this.ghostly = !!def.ghostly;
    this.flying = !!def.flying;
    this.dropsChest = opts.dropsChest ?? this.elite;
    this.behavior = this.boss ? BOSS_AI[def.boss] : BEHAVIORS[opts.behavior || def.behavior] || BEHAVIORS.chase;
    this.invulnerable = false;
    this.alpha = 1;
    this.noXp = !!opts.noXp;
    this.lifetime = opts.lifetime ?? null;
    this.move = moveModeOf(def);
    this.wade = 0;              // 0 dry .. 1 shallows .. >1 deep (for drawing and slowdown)
    this.slideT = 0; this.slideNx = 0; this.slideNy = 0; this.slideSign = 0; this.stuck = 0;
  }

  get targetable() { return !this.isProp && !this.dead && !this.invulnerable && this.spawnT > 0.15; }

  update(dt) {
    const w = this.world;
    this.age += dt;
    if (this.spawnT < 1) this.spawnT = Math.min(1, this.spawnT + dt * 3);
    if (this.flash > 0) this.flash -= dt;
    if (this.hitT > 0) this.hitT = Math.max(0, this.hitT - dt / 0.16);
    if (this.lifetime !== null) { this.lifetime -= dt; if (this.lifetime <= 0) { this.dead = true; this.escaped = true; return; } }

    // status effects
    if (this.slow > 0) this.slow -= dt;
    if (this.stun > 0) this.stun -= dt;
    if (this.freeze > 0) this.freeze -= dt;
    if (this.burn > 0) {
      this.burn -= dt; this.burnTick -= dt;
      if (this.burnTick <= 0) {
        this.burnTick = 0.5;
        w.damageEnemy(this, this.burnDps * 0.5, this.burnSource, { noKnock: true, color: '#ff9a3a', noCrit: true, quiet: true, tick: true });
        if (Math.random() < 0.8) w.particles.spawn({ x: this.x + rand(-6, 6), y: this.y - rand(0, 12), vy: -40, type: 'glow', color: '#ff7a2a', size: 5, size2: 1, life: 0.4 });
        if (this.dead) return;
      }
    }

    const frozen = this.freeze > 0 || w.freezeTime > 0 && !this.boss;
    if (!frozen && this.stun <= 0) this.behavior(this, w, dt);
    else { this.vx *= 0.8; this.vy *= 0.8; }

    // slide along shorelines and rocks instead of pushing into them
    if (this.slideT > 0) {
      this.slideT -= dt;
      const nx = this.slideNx, ny = this.slideNy, vn = this.vx * nx + this.vy * ny;
      if (vn < 0) {
        this.vx -= nx * vn; this.vy -= ny * vn;
        if (Math.hypot(this.vx, this.vy) < this.speed * 0.55) {
          if (!this.slideSign) { const p = w.player; this.slideSign = (-ny * (p.x - this.x) + nx * (p.y - this.y)) >= 0 ? 1 : -1; if (Math.random() < 0.2) this.slideSign *= -1; }
          this.vx += -ny * this.slideSign * this.speed * 0.9; this.vy += nx * this.slideSign * this.speed * 0.9;
        }
      }
      if (this.slideT <= 0) this.slideSign = 0;
    }
    let sf = (this.slow > 0 ? 1 - this.slowAmt : 1) * (frozen ? 0 : 1) * w.enemySpeedMult;
    if (this.wade > 0 && this.move === 'walk') sf *= 1 - (1 - w.terrain.def.slow) * Math.min(1, this.wade * 2);
    this.x += (this.vx * sf + this.kx) * dt;
    this.y += (this.vy * sf + this.ky) * dt;
    if (this.move !== 'fly' && this.move !== 'free' && !this.isProp) {
      const c = w.terrain.collide(this, this.radius * 0.8, this.move);
      if (c.hit) {
        this.slideNx = c.nx; this.slideNy = c.ny; this.slideT = 0.7;
        if (!w.camera.inView(this.x, this.y, 60)) this.stuck += dt * 2; else this.stuck = Math.max(0, this.stuck - dt);
        if (this.stuck > 6 && !this.boss && !this.noRelocate) { const pos = w.spawner.ringPosition(0, this); this.x = pos.x; this.y = pos.y; this.spawnT = 0.4; this.stuck = 0; this.bornAt = w.time; }
      } else this.stuck = Math.max(0, this.stuck - dt);
    }
    this.wade = this.flying ? 0 : w.terrain.depth(this.x, this.y);
    const kd = Math.exp(-9 * dt);
    this.kx *= kd; this.ky *= kd;
    if (Math.abs(this.vx) > 4 && !this.lockFacing) this.facing = this.vx > 0 ? 1 : -1;
    if (!frozen) this.anim += dt * (this.flying ? 9 : 2 + Math.hypot(this.vx, this.vy) * 0.06);
  }

  knockback(dx, dy, force) {
    const k = force * (1 - this.knockResist);
    if (k <= 0) return;
    this.kx += dx * k; this.ky += dy * k;
  }

  applySlow(amount, time) { if (amount >= this.slowAmt || this.slow <= 0) this.slowAmt = amount; this.slow = Math.max(this.slow, time); }
  applyBurn(dps, time, source) { this.burnDps = Math.max(this.burnDps * (this.burn > 0 ? 1 : 0), dps); this.burn = Math.max(this.burn, time); this.burnSource = source; if (this.burnTick <= 0) this.burnTick = 0.25; }

  /** Multi-hit gate for persistent damage sources. */
  canBeHitBy(uid, cooldown, now) {
    if (!this.hitTimers) this.hitTimers = {};
    const t = this.hitTimers[uid];
    if (t !== undefined && now < t) return false;
    this.hitTimers[uid] = now + cooldown;
    return true;
  }

  draw(ctx, sprites, t) {
    const hiRes = this.boss && this.scale > 1.2 ? Math.min(2.4, this.scale) : 1;
    const spr = sprites.enemy(this.def.sprite, hiRes);
    const n = spr.frames.length;
    const frame = Number.isFinite(this.anim) ? ((Math.floor(this.anim) % n) + n) % n : 0;
    // heroic visual scale boost for regular creatures so faces, hats and weapons read cleanly
    const visBoost = this.boss ? 1.08 : this.isProp ? 1.08 : 1.22;
    const size = spr.size * this.scale * visBoost;
    const spawnK = this.spawnT < 1 ? easeOutBack(this.spawnT) : 1;
    const bob = this.flying ? Math.sin(t * 3 + this.id) * 3 - 6 * this.scale : 0;
    // creatures standing in liquid sink in and are cut off at the waterline
    const sink = !this.flying && this.wade > 0 ? Math.min(0.5, this.wade * 0.22 + (this.wade > 1 ? 0.18 : 0)) * size * 0.9 : 0;
    const vis = (size * 0.9 - sink + size * 0.1 * (sink > 0 ? 0 : 1)) / size;   // visible fraction of the sprite box
    const footY = this.y + size * 0.36;
    // a lit powder monkey shows the reach of its blast (it also goes off if it is killed this close)
    if (this.def.behavior === 'exploder' && this.state.armed && spawnK > 0.5) {
      const R = 60, k = 0.75 + Math.sin(t * 16 + this.id) * 0.25;
      ctx.globalAlpha = this.alpha * k;
      blit(ctx, telegraphSprite(DANGER), this.x - R, this.y - R * 0.85, R * 2, R * 1.7);
    }
    // crisp tactical ground ring beneath hostile foes (just like Hades / reference art)
    if (!this.isProp && spawnK > 0.2) {
      const ringW = Math.max(24, this.radius * 2.55) * spawnK;
      const ringH = ringW * 0.44;
      const rCol = this.boss ? '#ff2a3e' : this.elite ? '#ffd448' : this.def.id === 'goldcrab' ? '#ffe052' : '#ff384c';
      const rCore = this.boss ? '#ffca92' : this.elite ? '#fff8cc' : '#ffffff';
      const pulse = this.boss || this.elite ? 1 + Math.sin(t * 6 + this.id) * 0.06 : 1;
      ctx.globalAlpha = this.alpha * (this.boss ? 0.95 : this.elite ? 0.88 : 0.78) * (1 - Math.min(0.55, sink / (size * 0.35)));
      blit(ctx, groundRingSprite(rCol, rCore), this.x - (ringW * pulse) / 2, footY - (ringH * pulse) / 2, ringW * pulse, ringH * pulse);
    }
    // rich ground shadow
    const sw = this.radius * 2.75 * spawnK;
    ctx.globalAlpha = this.alpha * (this.flying ? 0.65 : 1) * (1 - Math.min(1, sink / (size * 0.3)));
    if (ctx.globalAlpha > 0.02) blit(ctx, getShadowSprite(), this.x - sw / 2, footY - sw * 0.2, sw, sw * 0.42);
    // hit reaction: punchy directional recoil + squash-stretch pop
    const hk = this.hitT > 0 ? this.hitT * this.hitT : 0;
    const rx = this.hitDx * hk * 7 * (1 - this.knockResist * 0.65), ry = this.hitDy * hk * 4 * (1 - this.knockResist * 0.65);
    const moving = Math.hypot(this.vx, this.vy) > 5;
    const sq = moving && !this.flying ? 1 + Math.sin(this.anim * Math.PI) * 0.025 : 1 + Math.sin(t * 2.2 + this.id) * 0.015;
    const sx = this.facing * spawnK * (2 - sq) * (1 + hk * 0.2), sy = spawnK * sq * (1 - hk * 0.14);
    const m = ctx.getTransform();
    ctx.translate(this.x + rx, this.y + bob + size * 0.4 + ry);
    ctx.scale(sx, sy);
    const dx = -size / 2, dy = -size * 0.9 + sink;
    const part = (e, x, y, w) => {
      if (sink <= 0) { blit(ctx, e, x, y, w, w); return; }
      ctx.drawImage(e.c, e.x, e.y, e.w, e.h * vis, x, y, w, w * vis);
    };
    if ((this.elite || this.boss) && !this.ghostly) {
      const tint = sprites.enemyTint(this.def.sprite, this.boss ? '#ff3848' : '#ffd248', hiRes);
      ctx.globalAlpha = this.alpha * (0.6 + Math.sin(t * 6) * 0.2);
      const o = size * 0.055;
      part(tint[frame], dx - o, dy - o, size + o * 2);
    }
    ctx.globalAlpha = this.alpha * (this.ghostly ? 0.88 : 1);
    part(spr.frames[frame], dx, dy, size);
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash > 0.05 ? 1 : clamp(this.flash / 0.05, 0, 1);
      part(spr.white[frame], dx, dy, size);
    }
    if (this.freeze > 0 || this.world.freezeTime > 0 && !this.boss) {
      ctx.globalAlpha = 0.55;
      part(sprites.enemyTint(this.def.sprite, '#82dcff', hiRes)[frame], dx, dy, size);
    } else if (this.burn > 0) {
      ctx.globalAlpha = 0.22 + Math.sin(t * 22 + this.id) * 0.1;
      part(sprites.enemyTint(this.def.sprite, '#ff6e1a', hiRes)[frame], dx, dy, size);
    }
    ctx.setTransform(m);
    if (sink > 0) {   // waterline ripple
      const rw = Math.max(12, this.radius * 2.4);
      ctx.globalAlpha = 0.42 + Math.sin(t * 4 + this.id) * 0.1;
      blit(ctx, ringSprite(this.world.terrain.def.fluid === 'water' ? '#d0e4e0' : '#68765a', 6), this.x + rx - rw / 2, this.y + size * 0.4 + ry - rw * 0.18, rw, rw * 0.36);
    }
    ctx.globalAlpha = 1;
    // crisp health bar for ANY damaged non-prop enemy (elites/heavies get wider gold/crimson bars)
    if (!this.isProp && !this.boss && this.hp < this.maxHp) {
      const big = this.elite || this.def.heavy;
      const bw = big ? Math.max(30, this.radius * 2.1) : Math.max(20, this.radius * 1.6);
      const bh = big ? 4 : 3;
      const bx = this.x - bw / 2, by = this.y - size * 0.56 + bob;
      ctx.fillStyle = '#09070d'; ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, bh + 3);
      ctx.fillStyle = '#2a1216'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = this.elite ? '#ffd448' : '#ff3a3a'; ctx.fillRect(bx, by, bw * clamp(this.hp / this.maxHp, 0, 1), bh);
    }
  }

  drawEmissive(ctx, t) {
    if (this.elite || this.boss) {
      const r = this.radius * (this.boss ? 3.4 : 2.8);
      ctx.globalAlpha = (this.boss ? 0.36 : 0.32) + Math.sin(t * 4.5 + this.id) * 0.1;
      blit(ctx, glowSprite(this.boss ? '#ff3a4e' : '#ffd248'), this.x - r, this.y - r * 0.9, r * 2, r * 2);
      if (this.boss && this.def.undead) {
        const er = this.radius * 2.4;
        ctx.globalAlpha = 0.25 + Math.sin(t * 3 + 1.2) * 0.08;
        blit(ctx, glowSprite('#38ff8c'), this.x - er, this.y - er * 1.1, er * 2, er * 2);
      }
    }
    // (regular creatures get no glow over their bodies: an additive wash flattens them into the ground;
    // World.collectLights gives each one a little light of its own instead)
    if (this.state.telegraphGlow) {
      ctx.globalAlpha = 0.72;
      const r = this.radius * 2.4;
      blit(ctx, glowSprite('#ff3040'), this.x - r, this.y - r, r * 2, r * 2);
    }
    if (this.def.behavior === 'exploder' && this.state.armed) {
      const k = (Math.sin(t * 30) + 1) / 2;
      ctx.globalAlpha = 0.55 + k * 0.45;
      blit(ctx, glowSprite('#ffb830'), this.x - 22, this.y - 34, 44, 44);
    }
    ctx.globalAlpha = 1;
  }
}
