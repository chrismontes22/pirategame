import { TAU, rand } from '../../core/math.js';
import { Weapon } from './Weapon.js';
import { Lob, Zone } from '../projectiles.js';
import { fxCount } from '../../render/fxBudget.js';

const FIRE = ['#fff2b0', '#ffb04a', '#ff5a1a'];

/** Deck Cannon / Broadside Barrage. */
export class Cannon extends Weapon {
  constructor(world, def) { super(world, def); this.spin = 0; }
  fire(s) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    if (evo) {
      const n = s.amount, R = 175 * s.area;
      for (let i = 0; i < n; i++) {
        this.schedule(i * 0.06, () => {
          const a = this.spin + (i * TAU) / n;
          this.lob(p.x + Math.cos(a) * R, p.y + Math.sin(a) * R, s, 'cannonball', 62 * s.area, s.damage, 0.55);
        });
      }
      this.spin += 0.45;
      const big = w.strongestEnemyInView();
      if (big) this.schedule(0.25, () => this.lob(big.x, big.y, s, 'shell', 100 * s.area, s.damage * 2.4, 0.8, 1.6));
      w.audio.play('cannon', { volume: 0.9 });
      w.weaponShake(0.12);
      return;
    }
    const targets = w.randomEnemiesInView(s.amount, 560);
    for (let i = 0; i < s.amount; i++) {
      const t = targets[i % Math.max(1, targets.length)];
      const a = rand(TAU), d = rand(100, 260);
      const tx = t ? t.x + rand(-10, 10) : p.x + Math.cos(a) * d, ty = t ? t.y + rand(-10, 10) : p.y + Math.sin(a) * d;
      this.schedule(i * 0.16, () => { this.lob(tx, ty, s, 'cannonball', 54 * s.area, s.damage, 0.62); w.audio.play('cannon', { volume: 0.7, pitch: rand(0.95, 1.1) }); });
    }
  }
  lob(tx, ty, s, sprite, radius, damage, flight, scale = 1) {
    const w = this.world, p = this.player;
    w.addProjectile(new Lob(w, this, {
      x: p.x, y: p.y - 10, tx, ty, flight: flight / Math.sqrt(s.speed), height: 110, sprite, scale, spin: 6,
      onLand: (x, y) => w.explode(x, y, radius, damage, this, { palette: FIRE, knock: s.knockback, shake: 0.08 + radius / 900, sound: 'explosion', volume: 0.55 }),
    }));
    w.particles.burst(p.x, p.y - 10, fxCount(4), { type: 'smoke', add: false, color: 'rgba(220,220,220,0.5)', speedMin: 20, speedMax: 70, life: 0.6, size: 6, size2: 14 });
  }
}

/** Rum Bomb / Inferno Grog: thrown bottles that leave burning pools. */
export class RumBomb extends Weapon {
  fire(s) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    const targets = w.randomEnemiesInView(s.amount, 420);
    for (let i = 0; i < s.amount; i++) {
      const t = targets[i];
      const a = rand(TAU), d = rand(80, 220);
      const tx = t ? t.x : p.x + Math.cos(a) * d, ty = t ? t.y : p.y + Math.sin(a) * d;
      this.schedule(i * 0.18, () => {
        const dirA = Math.atan2(ty - p.y, tx - p.x);
        w.addProjectile(new Lob(w, this, {
          x: p.x, y: p.y - 10, tx, ty, flight: 0.55, height: 80, sprite: evo ? 'bottleGreen' : 'bottle', spin: 10, smoke: false,
          trail: evo ? '#7dff6a' : '#ffb02a',
          onLand: (x, y) => this.land(x, y, dirA, s),
        }));
        w.audio.play('throw', { pitch: 1.3, volume: 0.6 });
      });
    }
  }
  land(x, y, dirA, s) {
    const w = this.world, evo = this.def.evolved;
    w.audio.play('fire', { volume: 0.7 });
    w.particles.burst(x, y, fxCount(10), { type: 'shard', add: false, color: evo ? ['#4aa85a', '#9affb0'] : ['#a8703a', '#ffd8a0'], speedMin: 60, speedMax: 200, life: 0.4, size: 2.5, drag: 5 });
    const pools = evo ? 3 : 1;
    for (let k = 0; k < pools; k++) {
      const off = evo ? (k - 1) * 58 * s.area : 0;
      w.addProjectile(new Zone(w, this, {
        x: x + Math.cos(dirA) * off, y: y + Math.sin(dirA) * off, radius: 44 * s.area, life: s.duration, tick: 0.33,
        damage: s.damage, kind: evo ? 'greenfire' : 'fire', burn: { dps: s.damage * 0.5, time: 1.5 }, heal: evo ? 2.5 : 0,
        light: { r: 80, color: evo ? '#5aff6a' : '#ff7a2a', i: 0.36 },
      }));
    }
  }
}
