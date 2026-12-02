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

/**
 * Ghost Lantern / Soul Furnace: damaging aura that pulses around the player.
 * It is painted on the ground beneath the creatures (a faint pool, a crisp rim and ripples on each pulse):
 * an additive glow over the whole radius used to wash out every creature standing in it.
 */
export class Lantern extends Weapon {
  constructor(world, def) {
    super(world, def);
    this.r = 0; this.t = 0; this.pulse = 0;
    this.ripples = [];
    this.healOnKill = def.evolved ? 0.6 : 0;
    this.groundLayer = true; // aura is drawn beneath actors
  }
  update(dt) {
    super.update(dt);
    this.t += dt;
    const s = this.computeStats();
    this.r = approach(this.r, 68 * s.area, dt * 200);
    this.pulse = Math.max(0, this.pulse - dt * 3);
    for (const rp of this.ripples) rp.t += dt;
    if (this.ripples.length && this.ripples[0].t > 0.5) this.ripples.shift();
  }
  fire(s) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    const r = 68 * s.area;
    let hit = 0;
    for (const e of w.queryEnemies(p.x, p.y, r)) {
      if (e.dead || e.invulnerable || e.spawnT < 0.15) continue;
      const dx = e.x - p.x, dy = e.y - p.y, l = Math.hypot(dx, dy) || 1;
      w.damageEnemy(e, s.damage, this, { kx: dx / l, ky: dy / l, knock: s.knockback * 0.6, quiet: true, tick: true });
      if (!e.dead) { e.applySlow(evo ? 0.4 : 0.25, 0.8); if (evo) e.applyBurn(s.damage * 0.5, 1.2, this); }
      hit++;
    }
    if (hit) { this.pulse = 1; if (this.ripples.length < 3) this.ripples.push({ t: 0 }); }
  }
  get colors() { return this.def.evolved ? ['#b06aff', '#ff6ad8'] : ['#5ef0d0', '#9ffff0']; }
  drawLit(ctx) {
    const p = this.player, r = this.r, [c1, c2] = this.colors;
    if (r < 4) return;
    const cx = p.x, cy = p.y + 6, ry = r * 0.82;
    // faint pool of ghost-light, strongest toward the edge
    ctx.globalAlpha = 0.55;
    blit(ctx, auraSprite(c1), cx - r, cy - ry, r * 2, ry * 2);
    // a ripple runs out to the rim on every pulse
    for (const rp of this.ripples) {
      const k = rp.t / 0.5, rr = r * (0.3 + 0.7 * k);
      ctx.globalAlpha = (1 - k) * 0.55;
      blit(ctx, ringSprite(c2, 3), cx - rr, cy - rr * 0.82, rr * 2, rr * 1.64);
    }
    // crisp rim: a dark edge outside a coloured line, so the boundary reads on sand and in the dark alike
    ctx.globalAlpha = 0.45;
    blit(ctx, ringSprite('#04100e', 8), cx - r - 2, cy - ry - 1.6, r * 2 + 4, ry * 2 + 3.2);
    ctx.globalAlpha = 0.9;
    blit(ctx, ringSprite(c1, 3.2), cx - r, cy - ry, r * 2, ry * 2);
    // slowly turning rune dashes just inside the rim
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = c2; ctx.lineWidth = 2;
    ctx.setLineDash([5, 13]); ctx.lineDashOffset = -this.t * 26;
    ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.9, ry * 0.9, 0, 0, TAU); ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    ctx.globalAlpha = 1;
  }
  drawEmissive(ctx) {
    // only small wisps riding the rim and a thin glow on the edge: nothing is drawn across the inside
    const p = this.player, r = this.r, [c1, c2] = this.colors;
    if (r < 4) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (0.12 + this.pulse * 0.12) * FX.alpha;
    blit(ctx, ringSprite(c1, 3), p.x - r, p.y + 6 - r * 0.82, r * 2, r * 1.64);
    const n = this.def.evolved ? 9 : 6;
    ctx.globalAlpha = 0.45 * FX.alpha;
    for (let i = 0; i < n; i++) {
      const a = this.t * 1.4 + (i * TAU) / n;
      const x = p.x + Math.cos(a) * r * 0.97, y = p.y + 6 + Math.sin(a) * r * 0.97 * 0.82;
      blit(ctx, glowSprite(i % 2 ? c2 : c1), x - 6, y - 6, 12, 12);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  addLights(lighting) { lighting.add(this.player.x, this.player.y, this.r * 1.5, this.colors[0], 0.28); }
}
