import { blit } from '../../render/atlas.js';
import { TAU, approach, rand } from '../../core/math.js';
import { glowSprite } from '../../render/glow.js';
import { Weapon } from './Weapon.js';
import { Zone } from '../projectiles.js';
import { FX } from '../../render/fxBudget.js';

/** Storm Lantern / Wrath of the Storm: lightning strikes on random enemies. */
export class Lightning extends Weapon {
  fire(s) {
    const w = this.world, evo = this.def.evolved;
    const targets = w.randomEnemiesInView(s.amount, 620);
    targets.forEach((t, i) => this.schedule(i * 0.07, () => this.strike(t.x, t.y, s, evo ? s.pierce : 0, new Set([t.id]))));
  }
  strike(x, y, s, chains, hitSet) {
    const w = this.world;
    w.fx.bolt(x + rand(-50, 50), y - 460, x, y, '#bfe6ff', 3.2, 0.25);
    w.explode(x, y, 34 * s.area, s.damage, this, { palette: ['#ffffff', '#bfe6ff', '#6aa8ff'], shake: 0.04, noSmoke: true, sound: 'thunder', volume: 0.35, knock: s.knockback, decalColor: 'rgba(20,20,40,0.35)' });
    if (FX.busy < 0.5) w.flashLight(x, y, 130, '#bfe6ff', 0.10);
    let cur = { x, y };
    for (let c = 0; c < chains; c++) {
      const nxt = w.nearestEnemy(cur.x, cur.y, 180, (e) => !hitSet.has(e.id));
      if (!nxt) break;
      hitSet.add(nxt.id);
      w.fx.bolt(cur.x, cur.y - 6, nxt.x, nxt.y - 6, '#d8c8ff', 2, 0.2);
      w.damageEnemy(nxt, s.damage * 0.7, this, { noKnock: true });
      cur = nxt;
    }
  }
}

/** Whirlpool Charm / Maelstrom: damaging vortex zones. */
export class Whirlpool extends Weapon {
  fire(s) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    const targets = w.randomEnemiesInView(s.amount, 480);
    for (let i = 0; i < s.amount; i++) {
      const t = targets[i];
      const a = rand(TAU), d = rand(60, 220);
      const x = t ? t.x : p.x + Math.cos(a) * d, y = t ? t.y : p.y + Math.sin(a) * d;
      this.schedule(i * 0.2, () => {
        w.addProjectile(new Zone(w, this, {
          x, y, radius: (evo ? 72 : 52) * s.area, life: s.duration, tick: 0.35, damage: s.damage,
          slow: evo ? 0.5 : 0.35, pull: evo ? 150 : 65, kind: evo ? 'maelstrom' : 'whirlpool', wander: evo ? 55 : 0,
          light: { r: 85, color: '#5ad8ff', i: 0.28 },
        }));
        w.fx.splash(x, y);
        w.audio.play('splash', { volume: 0.6 });
      });
    }
  }
}

/** Cursed Doubloons / Midas Maelstrom: coins orbiting the player. */
export class Doubloons extends Weapon {
  constructor(world, def) {
    super(world, def);
    this.active = 0; this.off = 0.3; this.angle = 0; this.alpha = 0; this.coins = [];
    this.goldOnKill = def.evolved ? 0.25 : 0;
  }
  update(dt) {
    const w = this.world, p = this.player, evo = this.def.evolved;
    const s = this.computeStats();
    if (evo) this.active = 1;
    else if (this.active > 0) { this.active -= dt; if (this.active <= 0) this.off = s.cooldown; }
    else { this.off -= dt; if (this.off <= 0) { this.active = s.duration; w.audio.play('coin', { volume: 0.6 }); } }
    const on = this.active > 0;
    this.alpha = approach(this.alpha, on ? 1 : 0, dt * 5);
    this.angle += dt * 3.1 * s.speed;
    const R = 82 * s.area * (0.4 + 0.6 * this.alpha), n = s.amount;
    const rings = evo ? [[n, R, 1], [n, R * 1.65, -0.8]] : [[n, R, 1]];
    this.coins.length = 0;
    for (const [cnt, rad, dir] of rings) for (let i = 0; i < cnt; i++) {
      const a = this.angle * dir + (i * TAU) / cnt;
      this.coins.push({ x: p.x + Math.cos(a) * rad, y: p.y - 4 + Math.sin(a) * rad * 0.9, a });
    }
    if (this.alpha < 0.6) return;
    const hitR = 13 * Math.sqrt(s.area);
    for (const c of this.coins) {
      for (const e of w.queryEnemies(c.x, c.y, hitR)) {
        if (e.dead || e.invulnerable || e.spawnT < 0.15) continue;
        if (!e.canBeHitBy(this.uid, 0.45, w.time)) continue;
        const dx = e.x - p.x, dy = e.y - p.y, l = Math.hypot(dx, dy) || 1;
        w.damageEnemy(e, s.damage, this, { kx: dx / l, ky: dy / l, knock: s.knockback });
        w.audio.play('coin', { volume: 0.25, pitch: rand(1.1, 1.4) });
      }
    }
  }
  drawLit(ctx, sprites, t) {
    if (this.alpha <= 0.02) return;
    const spr = this.def.evolved ? 'doubloon' : 'doubloonCursed';
    const s = sprites.item(spr);
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      const flip = Math.cos(t * 7 + i * 1.3);
      const w = s.size * (this.def.evolved ? 1.15 : 1);
      const m = ctx.getTransform();
      ctx.translate(c.x, c.y); ctx.scale(Math.max(0.15, Math.abs(flip)), 1);
      ctx.globalAlpha = this.alpha;
      blit(ctx, s.e, -w / 2, -w / 2, w, w);
      ctx.setTransform(m);
    }
    ctx.globalAlpha = 1;
  }
  drawEmissive(ctx) {
    if (this.alpha <= 0.02) return;
    const col = this.def.evolved ? '#ffd24a' : '#6aff9a';
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.24 * this.alpha * FX.alpha;
    for (const c of this.coins) blit(ctx, glowSprite(col), c.x - 12, c.y - 12, 24, 24);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  addLights(lighting) { if (this.alpha > 0.1) for (let i = 0; i < this.coins.length; i += 2) lighting.add(this.coins[i].x, this.coins[i].y, 44, this.def.evolved ? '#ffd24a' : '#6aff9a', 0.20 * this.alpha); }
}
