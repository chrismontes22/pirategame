import { blit } from '../../render/atlas.js';
import { TAU, approach, rand } from '../../core/math.js';
import { glowSprite } from '../../render/glow.js';
import { auraSprite, ringSprite } from '../../render/fxSprites.js';
import { Weapon } from './Weapon.js';
import { Boomerang, Bullet, SlashArc } from '../projectiles.js';
import { FX } from '../../render/fxBudget.js';

const SLASH_ANGLES = [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, (-3 * Math.PI) / 4, (3 * Math.PI) / 4, -Math.PI / 4];

/** Cutlass / Tempest Blade: sweeping arcs around the player. */
export class Cutlass extends Weapon {
  fire(s) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    const reach = 76 * s.area;
    // manual aim wins; otherwise swing at the closest threat nearby
    const base = this.targetAngle(reach * 2.2);
    for (let i = 0; i < s.amount; i++) {
      this.schedule(i * 0.12, () => {
        const ang = evo ? base + i * 1.3 : base + SLASH_ANGLES[i % SLASH_ANGLES.length];
        w.addProjectile(new SlashArc(w, this, {
          x: p.x, y: p.y, angle: ang, span: evo ? TAU : 2.55, reach, duration: s.duration, damage: s.damage,
          knockback: s.knockback, dir: i % 2 ? -1 : 1,
          color: evo ? '#50f2ff' : '#2ebeff', edge: evo ? '#ffffff' : '#c0f8ff', thickness: evo ? 0.56 : 0.48,
        }));
        w.sound('slashSwing', 'slash', { pitch: 0.95 + i * 0.06 });
        if (evo) {
          const blades = 5 + s.amount;
          for (let k = 0; k < blades; k++) {
            const a = ang + (k * TAU) / blades;
            w.addProjectile(new Bullet(w, this, {
              x: p.x, y: p.y, vx: Math.cos(a) * 470 * s.speed, vy: Math.sin(a) * 470 * s.speed,
              radius: 15 * s.area, damage: s.damage * 0.55, pierce: 5, life: 0.5 * s.duration / 0.3, knockback: s.knockback * 0.5, style: 'wind',
            }));
          }
        }
      });
    }
  }
}

/** Throwing Anchor / Leviathan's Anchor: returning heavy projectile. */
export class Anchor extends Weapon {
  fire(s) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    const base = this.targetAngle(480);
    const n = s.amount;
    for (let i = 0; i < n; i++) {
      this.schedule(i * 0.15, () => {
        const a = base + (i - (n - 1) / 2) * 0.5;
        w.addProjectile(new Boomerang(w, this, {
          x: p.x, y: p.y, angle: a, speed: 540 * s.speed, outTime: s.duration,
          radius: (evo ? 26 : 17) * s.area, damage: s.damage, knockback: s.knockback,
          sprite: evo ? 'anchorBig' : 'anchor', scale: Math.min(2.2, 0.9 + (s.area - 1) * 0.8),
          spiral: evo, orbitR: 175 * s.area, phase: (i * TAU) / n, hitCd: evo ? 0.35 : null,
        }));
        w.audio.play('throw', { pitch: 0.8 });
      });
    }
  }
}

/** Ghost Lantern / Soul Furnace: damaging aura that pulses around the player. */
export class Lantern extends Weapon {
  constructor(world, def) {
    super(world, def);
    this.r = 0; this.t = 0; this.pulse = 0;
    this.healOnKill = def.evolved ? 0.6 : 0;
    this.groundLayer = true; // aura is drawn beneath actors
  }
  update(dt) {
    super.update(dt);
    this.t += dt;
    const s = this.computeStats();
    this.r = approach(this.r, 68 * s.area, dt * 200);
    this.pulse = Math.max(0, this.pulse - dt * 3);
  }
  fire(s) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    const r = 68 * s.area;
    let hit = 0;
    for (const e of w.queryEnemies(p.x, p.y, r)) {
      if (e.dead || e.invulnerable || e.spawnT < 0.15) continue;
      const dx = e.x - p.x, dy = e.y - p.y, l = Math.hypot(dx, dy) || 1;
      w.damageEnemy(e, s.damage, this, { kx: dx / l, ky: dy / l, knock: s.knockback * 0.6, quiet: true });
      if (!e.dead) { e.applySlow(evo ? 0.4 : 0.25, 0.8); if (evo) e.applyBurn(s.damage * 0.5, 1.2, this); }
      hit++;
    }
    if (hit) this.pulse = 1;
  }
  get colors() { return this.def.evolved ? ['#b06aff', '#ff6ad8'] : ['#5ef0d0', '#9ffff0']; }
  drawLit(ctx) {
    const p = this.player, r = this.r, [c1] = this.colors;
    blit(ctx, auraSprite(c1), p.x - r, p.y + 6 - r * 0.82, r * 2, r * 1.64);
  }
  drawEmissive(ctx) {
    const p = this.player, r = this.r, [c1, c2] = this.colors;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (0.24 + this.pulse * 0.24) * FX.alpha;
    blit(ctx, ringSprite(c1, 4), p.x - r, p.y + 6 - r * 0.82, r * 2, r * 1.64);
    const n = this.def.evolved ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const a = this.t * 1.4 + (i * TAU) / n;
      const rr = r * (0.75 + Math.sin(this.t * 3 + i) * 0.12);
      const x = p.x + Math.cos(a) * rr, y = p.y + 6 + Math.sin(a) * rr * 0.82;
      ctx.globalAlpha = 0.48 * FX.alpha;
      blit(ctx, glowSprite(i % 2 ? c2 : c1), x - 7, y - 7, 14, 14);
    }
    if (this.pulse > 0) {
      ctx.globalAlpha = this.pulse * 0.11 * FX.alpha;
      blit(ctx, glowSprite(c1), p.x - r, p.y + 6 - r * 0.82, r * 2, r * 1.64);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  addLights(lighting) { lighting.add(this.player.x, this.player.y, this.r * 1.7, this.colors[0], 0.32); }
}
