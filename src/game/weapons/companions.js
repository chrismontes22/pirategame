import { blit } from '../../render/atlas.js';
import { TAU, rand } from '../../core/math.js';
import { glowSprite, getShadowSprite } from '../../render/glow.js';
import { Weapon } from './Weapon.js';
import { Zone } from '../projectiles.js';
import { FX, fxCount } from '../../render/fxBudget.js';

/** Parrot Squadron / Phoenix Flock: companions that orbit the player and dive at enemies.
 *  Also used (with opts.fixedAmount / opts.lifetime) by the Squawk Storm ability. */
export class ParrotFlock extends Weapon {
  constructor(world, def, opts = {}) {
    super(world, def, opts);
    this.birds = [];
    this.lifetime = opts.lifetime ?? null;
    this.trailTimer = 0;
  }

  computeStats() {
    const s = super.computeStats();
    if (this.opts.fixedAmount) { s.amount = this.opts.fixedAmount; s.cooldown = 0.45; s.damage = this.opts.damage ?? s.damage; }
    return s;
  }

  update(dt) {
    const s = this.computeStats();
    if (this.lifetime !== null) { this.lifetime -= dt; if (this.lifetime <= 0) { this.dead = true; return; } }
    while (this.birds.length < s.amount) this.birds.push(this.makeBird());
    while (this.birds.length > s.amount) this.birds.pop();
    for (const b of this.birds) this.updateBird(b, s, dt);
  }

  makeBird() {
    const p = this.player;
    return { x: p.x, y: p.y - 30, vx: 0, vy: 0, state: 'orbit', cd: rand(0.2, 1), phase: rand(TAU), target: null, anim: rand(4), facing: 1, trail: 0 };
  }

  updateBird(b, s, dt) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    b.anim += dt * 12;
    if (b.state === 'orbit') {
      const a = b.phase + w.time * 1.7;
      const r = 54 + Math.sin(w.time * 2 + b.phase) * 10;
      const tx = p.x + Math.cos(a) * r, ty = p.y - 28 + Math.sin(a) * r * 0.55;
      b.vx = (tx - b.x) * 6; b.vy = (ty - b.y) * 6;
      b.cd -= dt;
      if (b.cd <= 0) {
        const t = w.nearestEnemy(p.x, p.y, 360, (e) => !e.isProp);
        if (t) { b.target = t; b.state = 'dive'; if (Math.random() < 0.35) w.audio.play('squawk', { volume: 0.35, pitch: rand(0.9, 1.25) }); }
        else b.cd = 0.25;
      }
    } else if (b.state === 'dive') {
      const t = b.target;
      if (!t || t.dead) { b.state = 'return'; }
      else {
        const dx = t.x - b.x, dy = t.y - 8 - b.y, d = Math.hypot(dx, dy) || 1;
        const sp = 540 * s.speed;
        b.vx = (dx / d) * sp; b.vy = (dy / d) * sp;
        if (evo) {
          b.trail -= dt;
          // fewer, slightly larger and hotter patches than before: same burn, a third of the pools/embers on screen
          if (b.trail <= 0) { b.trail = 0.18; w.addProjectile(new Zone(w, this, { x: b.x, y: b.y + 14, radius: 25 * s.area, life: 1.2, tick: 0.3, damage: s.damage * 0.3, kind: 'fire' })); }
        }
        if (d < 14 + t.radius * 0.6) {
          w.damageEnemy(t, s.damage, this, { kx: dx / d, ky: dy / d, knock: s.knockback });
          if (evo) w.explode(t.x, t.y, 48 * s.area, s.damage * 0.6, this, { palette: ['#fff2b0', '#ffb04a', '#ff5a1a'], shake: 0.04, quiet: true, noDecal: true });
          w.particles.burst(t.x, t.y - 6, fxCount(5), { type: 'shard', add: false, color: evo ? ['#ffd27a', '#ff7a2a'] : ['#e8402a', '#3a8aff', '#ffd23a'], speedMin: 40, speedMax: 160, life: 0.5, size: 2.4, drag: 4 });
          b.state = 'return'; b.cd = s.cooldown;
        }
      }
    } else {
      const a = b.phase + w.time * 1.7;
      const tx = p.x + Math.cos(a) * 54, ty = p.y - 28 + Math.sin(a) * 30;
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy) || 1;
      b.vx = (dx / d) * 430; b.vy = (dy / d) * 430;
      if (d < 20) b.state = 'orbit';
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (Math.abs(b.vx) > 10) b.facing = b.vx > 0 ? 1 : -1;
  }

  drawLit(ctx, sprites) {
    const spr = sprites.enemy(this.def.evolved ? 'phoenix' : 'parrot');
    for (const b of this.birds) {
      const f = ((Math.floor(b.anim) % spr.frames.length) + spr.frames.length) % spr.frames.length || 0;
      const size = spr.size * (this.def.evolved ? 1.15 : 1);
      ctx.globalAlpha = 0.45;
      blit(ctx, getShadowSprite(), b.x - 9, b.y + 30, 18, 6);
      ctx.globalAlpha = 1;
      const m = ctx.getTransform();
      ctx.translate(b.x, b.y); ctx.scale(b.facing, 1);
      blit(ctx, spr.frames[f], -size / 2, -size / 2, size, size);
      ctx.setTransform(m);
    }
  }

  drawEmissive(ctx) {
    if (!this.def.evolved) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.30 * FX.alpha;
    for (const b of this.birds) blit(ctx, glowSprite('#ff8a2a'), b.x - 15, b.y - 15, 30, 30);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  addLights(lighting) { if (this.def.evolved) for (const b of this.birds) lighting.add(b.x, b.y, 62, '#ff8a2a', 0.26); }
}
