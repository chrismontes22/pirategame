import { TAU, rand } from '../../core/math.js';
import { Weapon } from './Weapon.js';
import { Bullet, ChainBall } from '../projectiles.js';
import { FX, fxCount } from '../../render/fxBudget.js';

function muzzle(w, x, y, a, color = '#ffd27a') {
  w.particles.burst(x + Math.cos(a) * 18, y + Math.sin(a) * 18, fxCount(4), { type: 'spark', color: ['#ffffff', color], angle: a, spread: 0.7, speedMin: 150, speedMax: 340, life: 0.14, size: 4, width: 2 });
  w.particles.spawn({ x: x + Math.cos(a) * 20, y: y + Math.sin(a) * 20, type: 'glow', color, alpha: 0.6, size: 8, size2: 2, life: 0.09 });
  w.particles.spawn({ x: x + Math.cos(a) * 22, y: y + Math.sin(a) * 22, vx: Math.cos(a) * 30, vy: Math.sin(a) * 30 - 10, type: 'smoke', add: false, color: 'rgba(220,220,230,0.4)', size: 5, size2: 11, life: 0.5, drag: 2 });
}

/** Flintlock Pistol / Dragon's Breath. */
export class Flintlock extends Weapon {
  fire(s) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    if (evo) {
      const base = this.targetAngle(560);
      const n = s.amount;
      for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * 0.12 + rand(-0.04, 0.04);
        const sp = 680 * s.speed * rand(0.88, 1.12);
        w.addProjectile(new Bullet(w, this, {
          x: p.x, y: p.y - 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, radius: 8, damage: s.damage, pierce: s.pierce,
          life: s.duration, knockback: s.knockback, sprite: 'fireShot', scale: 1.2, glow: '#ff7a2a', glowSize: 13, trail: '#ff9a3a',
          burn: { dps: s.damage * 0.45, time: 2 }, light: { r: 44, color: '#ff7a2a', i: 0.28 },
        }));
      }
      muzzle(w, p.x, p.y - 6, base, '#ff8a3a');
      w.audio.play('fire', { volume: 0.7 });
      w.audio.play('pistol', { pitch: 0.8 });
      w.camera.kick(-Math.cos(base) * 3 * (1 - FX.busy), -Math.sin(base) * 3 * (1 - FX.busy));
      return;
    }
    for (let i = 0; i < s.amount; i++) {
      this.schedule(i * 0.085, () => {
        const a = this.targetAngle(560) + rand(-0.05, 0.05);
        w.addProjectile(new Bullet(w, this, {
          x: p.x, y: p.y - 6, vx: Math.cos(a) * 660 * s.speed, vy: Math.sin(a) * 660 * s.speed, radius: 6, damage: s.damage,
          pierce: s.pierce, life: s.duration, knockback: s.knockback, sprite: 'bullet', glow: '#ffd27a', glowSize: 9,
          light: { r: 30, color: '#ffd27a', i: 0.22 },
        }));
        muzzle(w, p.x, p.y - 6, a);
        w.audio.play('pistol', { pitch: 1 + i * 0.04 });
      });
    }
  }
}

/** Harpoon Gun / Kraken Spear: piercing shots in the aim direction. */
export class Harpoon extends Weapon {
  fire(s) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    const base = this.aimAngle();
    const n = s.amount;
    for (let i = 0; i < n; i++) {
      this.schedule(i * (evo ? 0.05 : 0.09), () => {
        const a = base + (i - (n - 1) / 2) * (evo ? 0.22 : 0.1);
        const sp = 780 * s.speed;
        w.addProjectile(new Bullet(w, this, {
          x: p.x, y: p.y - 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, radius: 10, damage: s.damage, pierce: s.pierce,
          life: s.duration, knockback: s.knockback, sprite: evo ? 'krakenspear' : 'harpoon', glow: evo ? '#d88aff' : null, glowSize: 14,
          trail: evo ? '#b86af0' : null,
          onExpire: evo ? (b) => this.shatter(b, s) : null,
        }));
        w.audio.play('throw', { pitch: 1.2 });
      });
    }
  }
  shatter(b, s) {
    const w = this.world;
    for (let k = 0; k < 6; k++) {
      const a = (k * TAU) / 6 + rand(0.3);
      w.addProjectile(new Bullet(w, this, { x: b.x, y: b.y, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, radius: 7, damage: s.damage * 0.4, pierce: 2, life: 0.45, knockback: 0.5, sprite: 'shard', glow: '#d88aff', glowSize: 7 }));
    }
    w.fx.sparkle(b.x, b.y, '#e8b0ff', fxCount(6));
  }
}

/** Chain Shot / Chain Reaction: ricocheting shot. */
export class ChainShot extends Weapon {
  fire(s) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    for (let i = 0; i < s.amount; i++) {
      this.schedule(i * 0.13, () => {
        const t = i === 0 ? w.nearestEnemy(p.x, p.y, 480) : (w.randomEnemiesInView(1, 480)[0] || w.nearestEnemy(p.x, p.y, 480));
        if (!t) return;
        const a = Math.atan2(t.y - p.y, t.x - p.x);
        const sp = 580 * s.speed;
        w.addProjectile(new ChainBall(w, this, {
          x: p.x, y: p.y - 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, target: t, speed: sp, bounces: s.pierce,
          damage: s.damage, knockback: s.knockback, radius: 12, explode: evo ? 46 * s.area : 0, glow: evo ? '#ffb04a' : '#c8d0ff',
          scale: evo ? 1.2 : 1,
        }));
        w.audio.play('chain', { pitch: 1.1 });
      });
    }
  }
}
