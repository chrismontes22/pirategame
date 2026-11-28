import { blit } from '../render/atlas.js';
import { TAU, clamp } from '../core/math.js';
import { glowSprite } from '../render/glow.js';
import { telegraphSprite, discSprite, poolSprite, softRing } from '../render/fxSprites.js';

// Telegraphed danger: warning circles/lines that resolve into an effect, expanding shockwaves
// and lingering pools that hurt the player.
export class HazardSystem {
  constructor(world) {
    this.world = world;
    this.list = [];
  }

  clear() { this.list.length = 0; }

  telegraphCircle(x, y, r, delay, onTrigger, o = {}) {
    const h = { type: 'circle', x, y, r, delay, t: 0, onTrigger, color: o.color || '#ff3a3a', follow: o.follow || null, dead: false };
    this.list.push(h);
    return h;
  }

  telegraphLine(x, y, angle, length, width, delay, onTrigger, follow = null) {
    const h = { type: 'line', x, y, angle, length, width, delay, t: 0, onTrigger, color: '#ff3a3a', follow, dead: false };
    this.list.push(h);
    return h;
  }

  /** Expanding ring that damages the player once when its edge passes over them. */
  shockwave(x, y, maxR, speed, damage, color = '#ffb060') {
    this.list.push({ type: 'wave', x, y, r: 10, maxR, speed, damage, color, hit: false, dead: false });
  }

  /** Lingering ground pool (lava, ink) that damages the player while inside. */
  pool(x, y, r, life, dps, color = '#ff6a1a') {
    this.list.push({ type: 'pool', x, y, r, life, max: life, dps, color, tick: 0, dead: false, t: 0 });
  }

  update(dt) {
    const w = this.world, p = w.player;
    for (const h of this.list) {
      if (h.type === 'circle' || h.type === 'line') {
        h.t += dt;
        if (h.follow && !h.follow.dead && h.type === 'circle') { h.x = h.follow.x; h.y = h.follow.y; }
        if (h.follow && !h.follow.dead && h.type === 'line') { h.x = h.follow.x; h.y = h.follow.y; }
        if (h.t >= h.delay) { h.dead = true; h.onTrigger?.(h); }
      } else if (h.type === 'wave') {
        h.r += h.speed * dt;
        if (!h.hit) {
          const d = Math.hypot(p.x - h.x, p.y - h.y);
          if (Math.abs(d - h.r) < 16 + p.radius && !p.invulnerable) { h.hit = true; w.damagePlayer(h.damage, h); }
        }
        if (h.r >= h.maxR) h.dead = true;
      } else if (h.type === 'pool') {
        h.life -= dt; h.t += dt;
        if (h.life <= 0) h.dead = true;
        h.tick -= dt;
        if (h.tick <= 0 && Math.hypot(p.x - h.x, p.y - h.y) < h.r + p.radius * 0.5) { h.tick = 0.5; w.damagePlayer(h.dps * 0.5, h); }
      }
    }
    this.list = this.list.filter((h) => !h.dead);
  }

  drawGround(ctx, t) {
    for (const h of this.list) {
      if (h.type === 'circle') {
        const k = clamp(h.t / h.delay, 0, 1);
        const pulse = 0.75 + Math.sin(t * 18) * 0.2;
        ctx.globalAlpha = pulse;
        blit(ctx, telegraphSprite(h.color), h.x - h.r, h.y - h.r * 0.85, h.r * 2, h.r * 1.7);
        ctx.globalAlpha = 0.3 + k * 0.3;
        blit(ctx, discSprite(h.color), h.x - h.r * k, h.y - h.r * k * 0.85, h.r * k * 2, h.r * k * 1.7);
      } else if (h.type === 'line') {
        const k = clamp(h.t / h.delay, 0, 1);
        const m = ctx.getTransform();
        ctx.translate(h.x, h.y); ctx.rotate(h.angle);
        ctx.globalAlpha = 0.16 + k * 0.1;
        ctx.fillStyle = h.color;
        ctx.fillRect(0, -h.width / 2, h.length, h.width);
        ctx.globalAlpha = 0.4 + k * 0.3;
        ctx.fillRect(0, -h.width / 2, h.length * k, h.width);
        ctx.setTransform(m);
      } else if (h.type === 'pool') {
        const fade = Math.min(1, h.life / 0.6, h.t / 0.3);
        ctx.globalAlpha = 0.85 * fade;
        blit(ctx, poolSprite(h.color), h.x - h.r, h.y - h.r * 0.8, h.r * 2, h.r * 1.6);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawEmissive(ctx) {
    ctx.globalCompositeOperation = 'lighter';
    for (const h of this.list) {
      if (h.type === 'wave') {
        const k = h.r / h.maxR;
        ctx.globalAlpha = (1 - k) * 0.95;
        const rr = h.r * 1.07;
        blit(ctx, softRing(h.color), h.x - rr, h.y - rr * 0.85, rr * 2, rr * 1.7);
      } else if (h.type === 'pool') {
        const fade = Math.min(1, h.life / 0.6);
        ctx.globalAlpha = 0.45 * fade;
        blit(ctx, glowSprite(h.color), h.x - h.r * 1.3, h.y - h.r * 1.1, h.r * 2.6, h.r * 2.2);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  addLights(lighting) {
    for (const h of this.list) {
      if (h.type === 'pool') lighting.add(h.x, h.y, h.r * 2.5, h.color, 0.7);
      else if (h.type === 'circle') lighting.add(h.x, h.y, h.r * 1.6, '#ff3a3a', 0.35);
    }
  }
}
