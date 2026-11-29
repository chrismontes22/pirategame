import { blit } from '../render/atlas.js';
import { TAU, rand } from '../core/math.js';
import { glowSprite, getShadowSprite } from '../render/glow.js';

// Things lying on the ground: XP gems, gold, food, power-ups and treasure chests.
export const gemSprite = (v) => (v < 3 ? 'gem1' : v < 10 ? 'gem2' : v < 40 ? 'gem3' : 'gem4');
const GLOW = {
  gem1: '#42f5dc', gem2: '#62ff7a', gem3: '#ff4858', gem4: '#ffd848', coin: '#ffd848', bigCoin: '#ffe458',
  food: '#ff5268', magnet: '#ff5864', bomb: '#ffa834', freeze: '#7ce8ff', charge: '#ffd848', chest: '#ffd848', chestGold: '#d296ff',
};
const NO_MAGNET = new Set(['chest', 'chestGold']);
const _g = { x: 0, y: 0 };

export class Pickup {
  constructor(type, x, y, value = 1, o = {}) {
    this.type = type;
    this.x = x; this.y = y;
    this.value = value;
    const a = rand(TAU), s = o.burst ?? rand(20, 90);
    this.vx = Math.cos(a) * s; this.vy = Math.sin(a) * s;
    this.attract = false; this.speed = 0;
    this.t = rand(TAU); this.age = 0;
    this.dead = false;
    this.data = o.data || null;
    this.sprite = type === 'gem' ? gemSprite(value) : type;
  }

  setValue(v) { this.value = v; if (this.type === 'gem') this.sprite = gemSprite(v); }

  magnetize(speed = 150) { if (!NO_MAGNET.has(this.type)) { this.attract = true; this.speed = Math.max(this.speed, speed); } }

  update(dt, w) {
    this.age += dt; this.t += dt;
    const p = w.player;
    const dx = p.x - this.x, dy = p.y - (this.y), d = Math.hypot(dx, dy) || 1;
    if (!this.attract && !NO_MAGNET.has(this.type)) {
      const range = this.type === 'gem' || this.type === 'coin' ? p.magnetRadius : Math.max(40, p.magnetRadius * 0.5);
      if (d < range) { this.attract = true; this.speed = -140; }
    }
    if (this.attract) {
      this.speed = Math.min(1200, this.speed + 1700 * dt);
      const s = this.speed;
      this.vx = (dx / d) * s; this.vy = (dy / d) * s;
    } else {
      const k = Math.exp(-5 * dt);
      this.vx *= k; this.vy *= k;
      const T = w.terrain;
      if (T && T.solid(this.x, this.y) < 0.006) {
        const g = T.grad(this.x, this.y, _g), l = Math.hypot(g.x, g.y) || 1;
        this.x += (g.x / l) * 70 * dt; this.y += (g.y / l) * 70 * dt;
      }
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (d < p.radius + (NO_MAGNET.has(this.type) ? 16 : 9)) { this.dead = true; w.collect(this); }
  }

  draw(ctx, sprites) {
    const bob = Math.sin(this.t * 3) * 2.2;
    const spr = sprites.item(this.sprite);
    const scale = this.type === 'gem' && this.value >= 100 ? 1.5 : 1;
    const pop = this.age < 0.2 ? 0.6 + this.age * 2 : 1;
    const s = spr.size * scale * pop * 0.5;
    ctx.globalAlpha = 0.6;
    blit(ctx, getShadowSprite(), this.x - s * 0.6, this.y + s * 0.45, s * 1.2, s * 0.4);
    ctx.globalAlpha = 1;
    const wob = this.type === 'chest' || this.type === 'chestGold' ? Math.sin(this.t * 6) * 0.05 : 0;
    sprites.drawItem(ctx, this.sprite, this.x, this.y - 4 + bob, scale * pop, wob);
  }

  drawEmissive(ctx) {
    const col = GLOW[this.sprite];
    if (!col) return;
    const big = this.type === 'chest' || this.type === 'chestGold';
    const r = big ? 40 : this.type === 'gem' ? 9 + Math.min(10, this.value * 0.4) : 12;
    ctx.globalAlpha = (big ? 0.55 : 0.4) + Math.sin(this.t * 4) * 0.12;
    blit(ctx, glowSprite(col), this.x - r, this.y - 4 - r, r * 2, r * 2);
    if (big) {
      // rising light rays
      ctx.globalAlpha = 0.1 + Math.sin(this.t * 2) * 0.04;
      ctx.fillStyle = col;
      for (let i = 0; i < 3; i++) {
        const a = this.t * 0.8 + i * 2.1;
        ctx.save(); ctx.translate(this.x, this.y - 8); ctx.rotate(Math.sin(a) * 0.4);
        ctx.fillRect(-3, -90, 6, 90);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  get glowColor() { return GLOW[this.sprite]; }
}
