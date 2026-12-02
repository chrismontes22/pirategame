import { blit, bake } from '../render/atlas.js';
import { TAU, angleDiff, clamp, lerp, rand } from '../core/math.js';
import { glowSprite, getShadowSprite, softCircle } from '../render/glow.js';
import { crescentSprite, swirlSprite } from '../render/fxSprites.js';
import { FX } from '../render/fxBudget.js';

// Player-owned projectiles and damage zones. Weapons (game/weapons/*) create these.
let UID = 1;
export const nextUid = () => UID++;

// Tempest Blade wind blade: a pale arc with a white core, baked once (the radius is 24 px in the sprite,
// drawn scaled). Stroking two live arcs per blade cost a lot once dozens of blades were in the air.
let windArc = null;
function windSprite() {
  if (windArc) return windArc;
  windArc = bake(64, 64, (g) => {
    g.lineCap = 'round';
    g.beginPath(); g.arc(32 - 24 * 0.6, 32, 24, -1.1, 1.1);
    g.strokeStyle = 'rgba(6,14,24,0.42)'; g.lineWidth = 6.5; g.stroke();   // dark edge: reads on bright sand too
    g.strokeStyle = '#c8f0ff'; g.lineWidth = 3.4; g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.45; g.stroke();
  });
  return windArc;
}

export class Projectile {
  constructor(world, source, o) {
    this.uid = UID++;
    this.world = world;
    this.source = source;
    this.x = o.x; this.y = o.y;
    this.vx = o.vx || 0; this.vy = o.vy || 0;
    this.radius = o.radius ?? 8;
    this.damage = o.damage ?? 10;
    this.pierce = o.pierce ?? 0;
    this.life = this.maxLife = o.life ?? 1;
    this.knockback = o.knockback ?? 1;
    this.hitCd = o.hitCd ?? null;
    this.hits = this.hitCd === null ? new Set() : null;
    this.layer = o.layer || 'air';
    this.light = o.light || null;
    this.crit = o.crit || 0;
    this.burn = o.burn || null;
    this.dead = false;
  }

  update(dt) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; this.expire(false); return; }
    this.move(dt);
    if (!this.dead) this.collide();
  }

  move(dt) { this.x += this.vx * dt; this.y += this.vy * dt; }

  collide() {
    const list = this.world.queryEnemies(this.x, this.y, this.radius);
    for (const e of list) {
      if (this.dead) break;
      if (!this.canTouch(e)) continue;
      if (this.hits) { if (this.hits.has(e.id)) continue; this.hits.add(e.id); }
      else if (!e.canBeHitBy(this.uid, this.hitCd, this.world.time)) continue;
      this.hit(e);
    }
  }

  canTouch(e) { return !e.dead && !e.invulnerable && e.spawnT > 0.15 && this.inShape(e); }
  inShape() { return true; }

  hit(e) {
    let dx = this.vx, dy = this.vy, l = Math.hypot(dx, dy);
    if (l < 1) { dx = e.x - this.x; dy = e.y - this.y; l = Math.hypot(dx, dy) || 1; }
    this.world.damageEnemy(e, this.damage, this.source, { kx: dx / l, ky: dy / l, knock: this.knockback, critBonus: this.crit });
    if (this.burn && !e.dead) e.applyBurn(this.burn.dps, this.burn.time, this.source);
    this.onHit(e);
    if (this.hits && !e.isProp && --this.pierce < 0) { this.dead = true; this.expire(true); }
  }

  onHit() {}
  expire() {}
  drawLit() {}
  drawEmissive() {}
}

/** Straight-flying sprite projectile (bullets, harpoons, shards, wind blades). */
export class Bullet extends Projectile {
  constructor(world, source, o) {
    super(world, source, o);
    this.sprite = o.sprite || 'bullet';
    this.scale = o.scale ?? 1;
    this.trail = o.trail || null;
    this.glow = o.glow || null;
    this.glowSize = o.glowSize ?? 18;
    this.spin = o.spin || 0;
    this.rot = Math.atan2(this.vy, this.vx);
    this.onExpire = o.onExpire || null;
    this.style = o.style || null;
  }
  move(dt) {
    super.move(dt);
    if (this.spin) this.rot += this.spin * dt; else this.rot = Math.atan2(this.vy, this.vx);
    if (this.trail && Math.random() < 0.38 * (1 - 0.7 * FX.busy)) this.world.particles.spawn({ x: this.x, y: this.y, vx: -this.vx * 0.05, vy: -this.vy * 0.05, type: 'glow', color: this.trail, alpha: 0.6, size: this.radius * 0.55, size2: 0.5, life: 0.22 });
  }
  expire(byHit) { this.onExpire?.(this, byHit); }
  drawLit(ctx, sprites) {
    if (this.style === 'wind') return;
    const fade = Math.min(1, this.life / 0.1);
    sprites.drawItem(ctx, this.sprite, this.x, this.y, this.scale, this.rot, fade);
  }
  drawEmissive(ctx) {
    if (this.style === 'wind') {
      const a = this.rot, k = (this.radius * 1.4) / 24, c = Math.cos(a) * k, s = Math.sin(a) * k;
      const m = ctx.getTransform();
      ctx.transform(c, s, -s, c, this.x, this.y);
      ctx.globalAlpha = Math.min(1, this.life / 0.15) * 0.62 * FX.alpha;
      blit(ctx, windSprite(), -32, -32, 64, 64);
      ctx.setTransform(m);
      ctx.globalAlpha = 1;
      return;
    }
    if (this.glow) {
      const s = this.glowSize * 0.8;
      ctx.globalAlpha = 0.36 * FX.alpha;
      blit(ctx, glowSprite(this.glow), this.x - s, this.y - s, s * 2, s * 2);
      ctx.globalAlpha = 1;
    }
  }
}

/** Sweeping melee arc that follows the player. */
export class SlashArc extends Projectile {
  constructor(world, source, o) {
    super(world, source, { ...o, life: o.duration });
    this.angle = o.angle; this.span = o.span; this.reach = o.reach;
    this.dir = o.dir || 1; this.color = o.color || '#ffffff'; this.edge = o.edge || '#bfe6ff';
    this.thickness = o.thickness ?? 0.45;
  }
  get progress() { return clamp(1 - this.life / this.maxLife, 0, 1); }
  move() { const p = this.world.player; this.x = p.x; this.y = p.y - 4; }
  collide() {
    const list = this.world.queryEnemies(this.x, this.y, this.reach);
    const sweep = this.span * Math.min(1, this.progress * 1.6 + 0.25);
    const start = this.angle - (this.span / 2) * this.dir;
    for (const e of list) {
      if (this.hits.has(e.id) || e.dead || e.invulnerable || e.spawnT < 0.15) continue;
      const a = Math.atan2(e.y - this.y, e.x - this.x);
      const d = angleDiff(start, a) * this.dir;
      const dist = Math.hypot(e.x - this.x, e.y - this.y);
      const tol = Math.atan2(e.radius, Math.max(1, dist));
      if (this.span >= TAU - 0.01 || (d >= -tol && d <= sweep + tol)) {
        this.hits.add(e.id);
        const l = dist || 1;
        this.world.damageEnemy(e, this.damage, this.source, { kx: (e.x - this.x) / l, ky: (e.y - this.y) / l, knock: this.knockback });
      }
    }
  }
  drawEmissive(ctx) {
    const k = this.progress;
    const alpha = (k < 0.15 ? k / 0.15 : k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35) * FX.alpha;
    const spr = crescentSprite(this.color, this.edge, this.thickness);
    const s = this.reach / 60;
    const full = this.span >= TAU - 0.01;
    // the evolved full-circle spin sits right on top of the captain and the creatures closest to them,
    // so it is drawn fainter (and with one piece fewer in a busy fight) than a single cutlass arc
    const pieces = full ? (FX.busy > 0.5 ? 2 : 3) : 1;
    const m = ctx.getTransform();
    // a faint dark smear under the bright arc: additive light alone vanishes on sand and bright grass
    if (!full) {
      ctx.globalAlpha = alpha * 0.3;
      const center = this.angle - (this.span / 2) * this.dir + this.dir * this.span * (0.2 + 0.6 * k);
      ctx.translate(this.x, this.y + 2); ctx.rotate(center); ctx.scale(s * 1.03, s * 1.03 * this.dir);
      blit(ctx, crescentSprite('#0a1018', '#0a1018', this.thickness), -64, -64, 128, 128);
      ctx.setTransform(m);
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * (full ? 0.27 : 0.50);
    for (let i = 0; i < pieces; i++) {
      const center = full ? this.angle + k * TAU * 1.2 * this.dir + (i * TAU) / 3 : this.angle - (this.span / 2) * this.dir + this.dir * this.span * (0.2 + 0.6 * k);
      ctx.setTransform(m);
      ctx.translate(this.x, this.y);
      ctx.rotate(center);
      ctx.scale(s, s * this.dir);
      blit(ctx, spr, -64, -64, 128, 128);
    }
    ctx.setTransform(m);
    const tipA = full ? this.angle + k * TAU * 1.2 * this.dir : this.angle - (this.span / 2) * this.dir + this.dir * this.span * (0.2 + 0.6 * k) + this.dir * 1.1;
    const tx = this.x + Math.cos(tipA) * this.reach * 0.85, ty = this.y + Math.sin(tipA) * this.reach * 0.85;
    ctx.globalAlpha = alpha * 0.26;
    blit(ctx, glowSprite(this.edge), tx - 10, ty - 10, 20, 20);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

/** Arcing thrown object that lands on a target point (cannonballs, rum bottles, shells). */
export class Lob extends Projectile {
  constructor(world, source, o) {
    super(world, source, { ...o, life: o.flight });
    this.sx = o.x; this.sy = o.y; this.tx = o.tx; this.ty = o.ty;
    this.height = o.height ?? 90;
    this.sprite = o.sprite; this.scale = o.scale ?? 1;
    this.onLand = o.onLand;
    this.z = 0; this.rot = 0; this.spin = o.spin ?? 8;
    this.smoke = o.smoke ?? true;
    this.trail = o.trail || null;
  }
  update(dt) {
    this.life -= dt;
    const k = clamp(1 - this.life / this.maxLife, 0, 1);
    this.x = lerp(this.sx, this.tx, k); this.y = lerp(this.sy, this.ty, k);
    this.z = Math.sin(k * Math.PI) * this.height;
    this.rot += this.spin * dt;
    const busy = FX.busy;
    if (this.trail && Math.random() < 0.6 * (1 - 0.7 * busy)) this.world.particles.spawn({ x: this.x, y: this.y - this.z, type: 'glow', color: this.trail, size: 6, size2: 1, life: 0.3 });
    else if (this.smoke && Math.random() < 0.35 * (1 - 0.7 * busy)) this.world.particles.spawn({ x: this.x, y: this.y - this.z, type: 'smoke', add: false, color: 'rgba(200,200,200,0.35)', size: 4, size2: 9, life: 0.5, drag: 1 });
    if (this.life <= 0) { this.dead = true; this.onLand?.(this.tx, this.ty, this); }
  }
  drawLit(ctx, sprites) {
    const s = 14 * this.scale * (1 - this.z / (this.height * 2.2));
    ctx.globalAlpha = 0.7;
    blit(ctx, getShadowSprite(), this.x - s, this.y - s * 0.3, s * 2, s * 0.6);
    sprites.drawItem(ctx, this.sprite, this.x, this.y - this.z, this.scale * (1 + this.z / 260), this.rot);
  }
}

/** Anchor: flies out, slows, then returns to the player (or spirals around them when evolved). */
export class Boomerang extends Projectile {
  constructor(world, source, o) {
    super(world, source, { ...o, life: 12 });
    this.angle = o.angle; this.v0 = o.speed; this.outTime = o.outTime;
    this.t = 0; this.returning = false;
    this.sprite = o.sprite; this.scale = o.scale ?? 1; this.rot = 0;
    this.spiral = !!o.spiral; this.orbitR = o.orbitR || 150; this.phase = o.phase || 0;
    this.chainFrom = true;
  }
  move(dt) {
    const p = this.world.player;
    this.t += dt;
    this.rot += dt * 14;
    if (this.spiral) {
      if (this.t < this.outTime) {
        const k = this.t / this.outTime;
        const r = 30 + (this.orbitR - 30) * Math.min(1, k * 2.2);
        const a = this.phase + this.t * 4.2;
        this.x = p.x + Math.cos(a) * r; this.y = p.y + Math.sin(a) * r;
        if (Math.random() < 0.3 * (1 - 0.7 * FX.busy)) this.world.particles.spawn({ x: this.x, y: this.y, type: 'glow', color: '#6ad8e0', size: 10, size2: 1, life: 0.35 });
        return;
      }
      if (!this.returning) { this.returning = true; }
    } else if (!this.returning) {
      const k = this.t / this.outTime;
      const sp = this.v0 * Math.max(0, 1 - k);
      this.vx = Math.cos(this.angle) * sp; this.vy = Math.sin(this.angle) * sp;
      if (k >= 1) { this.returning = true; this.hits?.clear(); }
    }
    if (this.returning) {
      const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
      const sp = Math.min(this.v0 * 1.4, (this.t - this.outTime) * this.v0 * 2.6 + 80);
      this.vx = (dx / d) * sp; this.vy = (dy / d) * sp;
      if (d < 22) { this.dead = true; return; }
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
  }
  drawLit(ctx, sprites) {
    const p = this.world.player;
    // chain back to the thrower
    ctx.strokeStyle = 'rgba(40,40,50,0.8)'; ctx.lineWidth = 2.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y - 4); ctx.quadraticCurveTo((p.x + this.x) / 2, (p.y + this.y) / 2 + 30, this.x, this.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,190,205,0.9)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.setLineDash([]);
    const s = 12 * this.scale;
    ctx.globalAlpha = 0.6; blit(ctx, getShadowSprite(), this.x - s, this.y + s * 0.6, s * 2, s * 0.6); ctx.globalAlpha = 1;
    sprites.drawItem(ctx, this.sprite, this.x, this.y, this.scale, this.rot);
  }
}

/** Ground area that damages enemies periodically (whirlpools, fire pools). */
export class Zone extends Projectile {
  constructor(world, source, o) {
    super(world, source, { ...o, layer: 'ground', hitCd: o.tick ?? 0.4 });
    this.kind = o.kind;
    this.slow = o.slow || 0;
    this.pull = o.pull || 0;
    this.wander = o.wander || 0;
    this.heal = o.heal || 0;
    this.t = 0;
    this.grow = 0;
    this.seed = Math.random() * TAU;
  }
  update(dt) {
    this.t += dt;
    this.grow = Math.min(1, this.grow + dt * 5);
    super.update(dt);
  }
  move(dt) {
    if (this.wander) {
      const tgt = this.world.nearestEnemy(this.x, this.y, 400);
      if (tgt) {
        const dx = tgt.x - this.x, dy = tgt.y - this.y, d = Math.hypot(dx, dy) || 1;
        this.vx = lerp(this.vx, (dx / d) * this.wander, dt * 2); this.vy = lerp(this.vy, (dy / d) * this.wander, dt * 2);
      }
      this.x += this.vx * dt; this.y += this.vy * dt;
    }
    const r = this.radius * this.grow;
    if (this.pull) {
      for (const e of this.world.queryEnemies(this.x, this.y, r * 1.15)) {
        if (e.boss || e.isProp) continue;
        const dx = this.x - e.x, dy = this.y - e.y, d = Math.hypot(dx, dy) || 1;
        const f = this.pull * (1 - e.knockResist) * dt;
        // pull inward + swirl
        e.x += (dx / d) * f + (-dy / d) * f * 0.6; e.y += (dy / d) * f + (dx / d) * f * 0.6;
      }
    }
    if (this.heal) {
      const p = this.world.player;
      if (Math.hypot(p.x - this.x, p.y - this.y) < r) p.heal(this.heal * dt, true);
    }
    if (this.kind === 'fire' || this.kind === 'greenfire') {
      if (Math.random() < 0.26 * (1 - 0.75 * FX.busy)) {
        const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * r;
        this.world.particles.spawn({ x: this.x + Math.cos(a) * rr, y: this.y + Math.sin(a) * rr * 0.7, vy: rand(-60, -30), type: 'glow', color: this.kind === 'fire' ? (Math.random() < 0.5 ? '#ff7a2a' : '#ffd27a') : (Math.random() < 0.5 ? '#5aff6a' : '#d8ff7a'), alpha: 0.62, size: rand(3.5, 6.5), size2: 1, life: rand(0.35, 0.6), drag: 1 });
      }
    }
  }
  collide() {
    // enemies can only be hit once per tick (0.3 s+) anyway: checking every other frame halves the cost of
    // dozens of fire pools and trails without changing the damage they deal
    if ((this.world.frame + this.uid) & 1) return;
    const r = this.radius * this.grow;
    for (const e of this.world.queryEnemies(this.x, this.y, r)) {
      if (e.dead || e.invulnerable || e.spawnT < 0.15) continue;
      if (!e.canBeHitBy(this.uid, this.hitCd, this.world.time)) continue;
      this.world.damageEnemy(e, this.damage, this.source, { noKnock: true, quiet: true, tick: true });
      if (this.slow) e.applySlow(this.slow, 0.5);
      if (this.burn && !e.dead) e.applyBurn(this.burn.dps, this.burn.time, this.source);
    }
  }
  drawLit(ctx) {
    const r = this.radius * this.grow;
    const fade = Math.min(1, this.life / 0.4);
    if (this.kind === 'whirlpool' || this.kind === 'maelstrom') {
      const deep = this.kind === 'maelstrom';
      const m = ctx.getTransform();
      ctx.translate(this.x, this.y); ctx.scale(r / 78, (r / 78) * 0.8); ctx.rotate(this.seed - this.t * (deep ? 4 : 5));
      ctx.globalAlpha = 0.85 * fade;
      blit(ctx, swirlSprite(deep), -80, -80, 160, 160);
      ctx.setTransform(m);
      ctx.globalAlpha = 1;
    } else {
      const green = this.kind === 'greenfire';
      ctx.globalAlpha = 0.55 * fade;
      blit(ctx, softCircle(green ? '#1a4a12' : '#3a1206'), this.x - r * 1.1, this.y - r * 0.85, r * 2.2, r * 1.7);
      ctx.globalAlpha = 1;
    }
  }
  drawEmissive(ctx) {
    const r = this.radius * this.grow;
    const fade = Math.min(1, this.life / 0.4);
    if (this.kind === 'fire' || this.kind === 'greenfire') {
      const green = this.kind === 'greenfire';
      const flick = (0.85 + Math.sin(this.t * 17 + this.seed) * 0.08) * FX.alpha;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.26 * fade * flick;
      blit(ctx, glowSprite(green ? '#4aff5a' : '#ff6a1a'), this.x - r * 1.05, this.y - r * 0.85, r * 2.1, r * 1.7);
      if (FX.busy < 0.5) {   // hot core: an extra glow per pool, skipped when dozens of pools are burning
        ctx.globalAlpha = 0.22 * fade * FX.alpha;
        blit(ctx, glowSprite(green ? '#e8ff9a' : '#ffd27a'), this.x - r * 0.55, this.y - r * 0.45, r * 1.1, r * 0.9);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    } else if (FX.busy < 0.5) {   // faint water sheen; the swirl itself is the readable part
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.14 * fade * FX.alpha;
      blit(ctx, glowSprite('#5ad8ff'), this.x - r, this.y - r * 0.8, r * 2, r * 1.6);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }
}

/** Ricocheting projectile that seeks a new enemy after each hit. */
export class ChainBall extends Projectile {
  constructor(world, source, o) {
    super(world, source, { ...o, hitCd: null, life: 3 });
    this.target = o.target;
    this.speed = o.speed;
    this.bounces = o.bounces;
    this.explode = o.explode || 0;
    this.rot = 0;
    this.sprite = o.sprite || 'chainball';
    this.scale = o.scale ?? 1;
    this.glow = o.glow || '#c8d0ff';
    this.pierce = 999;
  }
  move(dt) {
    this.rot += dt * 18;
    const t = this.target;
    if (t && !t.dead) {
      const dx = t.x - this.x, dy = t.y - this.y, d = Math.hypot(dx, dy) || 1;
      this.vx = (dx / d) * this.speed; this.vy = (dy / d) * this.speed;
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (Math.random() < 0.5 * (1 - 0.7 * FX.busy)) this.world.particles.spawn({ x: this.x, y: this.y, type: 'spark', color: this.glow, vx: -this.vx * 0.2, vy: -this.vy * 0.2, size: 3, width: 1.5, life: 0.15 });
  }
  onHit(e) {
    const w = this.world;
    if (this.explode) w.explode(e.x, e.y, this.explode, this.damage * 0.6, this.source, { palette: ['#ffffff', '#ffd27a', '#ff6a1a'], shake: 0.06, quiet: true });
    w.audio.play('chain', { volume: 0.35 });
    if (this.bounces-- <= 0) { this.dead = true; return; }
    const next = w.nearestEnemy(e.x, e.y, 280, (o) => !this.hits.has(o.id) && o !== e);
    if (next) { this.target = next; this.life = Math.max(this.life, 1.2); }
    else { this.target = null; this.life = Math.min(this.life, 0.5); }
  }
  drawLit(ctx, sprites) { sprites.drawItem(ctx, this.sprite, this.x, this.y, this.scale, this.rot); }
  drawEmissive(ctx) {
    ctx.globalAlpha = 0.28 * FX.alpha;
    blit(ctx, glowSprite(this.glow), this.x - 14, this.y - 14, 28, 28);
    ctx.globalAlpha = 1;
  }
}

/** Projectiles fired by enemies; they only collide with the player. */
export class EnemyShot {
  constructor(world, x, y, angle, speed, damage, sprite, o = {}) {
    this.world = world;
    this.x = x; this.y = y;
    this.vx = Math.cos(angle) * speed; this.vy = Math.sin(angle) * speed;
    this.speed = speed;
    this.damage = damage;
    this.sprite = sprite;
    this.radius = o.radius ?? 6;
    this.life = o.life ?? 5;
    this.homing = o.homing ? (o.homingTime ?? 2.2) : 0;
    this.turn = o.turn ?? 1.8;
    this.glow = o.glow || (sprite === 'orb' ? '#b878e0' : sprite === 'seaOrb' ? '#5ac8b4' : sprite === 'fireball' ? '#ff7a2a' : '#ff6a5a');
    this.scale = o.scale ?? 1;
    this.rot = angle;
    this.accel = o.accel || 0;
    this.fromMob = !!o.fromMob;
    this.dead = false;
  }
  update(dt) {
    const w = this.world, p = w.player;
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    if (this.homing > 0) {
      this.homing -= dt;
      const want = Math.atan2(p.y - this.y, p.x - this.x);
      const cur = Math.atan2(this.vy, this.vx);
      const na = cur + clamp(angleDiff(cur, want), -this.turn * dt, this.turn * dt);
      this.vx = Math.cos(na) * this.speed; this.vy = Math.sin(na) * this.speed;
    }
    if (this.accel) { this.speed += this.accel * dt; const a = Math.atan2(this.vy, this.vx); this.vx = Math.cos(a) * this.speed; this.vy = Math.sin(a) * this.speed; }
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.rot += dt * 6;
    const rr = this.radius + p.radius * 0.75;
    if ((p.x - this.x) ** 2 + (p.y - this.y) ** 2 < rr * rr && !p.invulnerable) {
      w.damagePlayer(this.damage, this);
      this.dead = true;
      w.fx.hit(this.x, this.y, this.glow);
    }
  }
  draw(ctx, sprites) { sprites.drawItem(ctx, this.sprite, this.x, this.y, this.scale, this.sprite === 'barnacleShell' || this.sprite === 'rock' ? this.rot : 0); }
  drawEmissive(ctx) {
    const s = 16 * this.scale;
    ctx.globalAlpha = 0.75;
    blit(ctx, glowSprite(this.glow), this.x - s, this.y - s, s * 2, s * 2);
    ctx.globalAlpha = 1;
  }
}
