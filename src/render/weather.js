import { blit } from './atlas.js';
import { TAU, rand } from '../core/math.js';
import { softCircle } from './glow.js';

// Ambient weather layers: drifting cloud shadows (shores), rain + lightning + fog (cove),
// embers + ash (caldera).
export class Weather {
  constructor(kind, particles) {
    this.kind = kind;
    this.p = particles;
    this.t = 0;
    this.drops = [];
    this.flash = 0;
    this.nextThunder = rand(14, 26);
    this.onThunder = null;
    this.clouds = Array.from({ length: 7 }, () => ({ x: rand(-1500, 1500), y: rand(-1000, 1000), r: rand(220, 420) }));
    this.fog = Array.from({ length: 10 }, () => ({ x: rand(-1400, 1400), y: rand(-900, 900), r: rand(260, 480), v: rand(8, 22) }));
    if (kind === 'rain') for (let i = 0; i < 220; i++) this.drops.push({ x: Math.random(), y: Math.random(), s: rand(0.7, 1.3) });
  }

  update(dt, cam) {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt * 2.2);
    if (this.kind === 'rain') {
      for (const d of this.drops) { d.y += dt * 1.6 * d.s; d.x -= dt * 0.25 * d.s; if (d.y > 1) { d.y -= 1; d.x = Math.random() * 1.2; } if (d.x < -0.1) d.x += 1.2; }
      if (Math.random() < dt * 14) {
        const x = rand(cam.left, cam.right), y = rand(cam.top, cam.bottom);
        this.p.spawn({ x, y, type: 'ring', add: false, color: 'rgba(170,200,235,0.55)', size: 1, size2: 7, width: 1.2, life: 0.4, drag: 0 });
      }
      this.nextThunder -= dt;
      if (this.nextThunder <= 0) { this.flash = 1; this.nextThunder = rand(16, 32); this.onThunder?.(); }
    } else if (this.kind === 'embers') {
      if (Math.random() < dt * 22) {
        this.p.spawn({ x: rand(cam.left, cam.right), y: cam.bottom + 10 - rand(0, cam.viewH * 0.6), vx: rand(-15, 25), vy: rand(-70, -30), type: 'glow', color: Math.random() < 0.7 ? '#ff8a3a' : '#ffd27a', size: rand(1.5, 3.2), size2: 0.5, life: rand(2, 4), drag: 0.2 });
      }
      if (Math.random() < dt * 10) {
        this.p.spawn({ x: rand(cam.left, cam.right), y: cam.top - 10 + rand(0, cam.viewH * 0.3), vx: rand(5, 25), vy: rand(15, 40), type: 'dot', add: false, color: 'rgba(160,150,150,0.7)', size: rand(1, 2), size2: 0.8, life: rand(3, 5), drag: 0.1 });
      }
    }
  }

  /** Drawn in world space above actors, below lighting. */
  drawWorld(ctx, cam) {
    if (this.kind === 'clouds') {
      const ox = this.t * 18, oy = this.t * 6;
      ctx.globalAlpha = 0.16;
      for (const c of this.clouds) {
        const span = 3400;
        let x = ((c.x + ox - cam.x) % span + span * 1.5) % span - span / 2 + cam.x;
        let y = ((c.y + oy - cam.y) % 2400 + 3600) % 2400 - 1200 + cam.y;
        blit(ctx, softCircle('#1a1830'), x - c.r, y - c.r * 0.7, c.r * 2, c.r * 1.4);
      }
      ctx.globalAlpha = 1;
    }
  }

  /** Drawn after lighting (screen-ish overlays in world space or screen space). */
  drawOverlay(ctx, cam, renderer) {
    if (this.kind === 'rain') {
      // fog banks
      ctx.globalAlpha = 0.09;
      for (const f of this.fog) {
        const span = 3000;
        const x = ((f.x + this.t * f.v - cam.x) % span + span * 1.5) % span - span / 2 + cam.x;
        const y = ((f.y - cam.y) % 2000 + 3000) % 2000 - 1000 + cam.y;
        blit(ctx, softCircle('#b8c8e0'), x - f.r, y - f.r * 0.6, f.r * 2, f.r * 1.2);
      }
      ctx.globalAlpha = 1;
      // rain streaks in screen space
      renderer.screenTransform();
      const w = renderer.cssW, h = renderer.cssH;
      ctx.strokeStyle = 'rgba(190,210,240,0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const d of this.drops) {
        const x = d.x * w, y = d.y * h, len = 16 * d.s;
        ctx.moveTo(x, y); ctx.lineTo(x - len * 0.25, y + len);
      }
      ctx.stroke();
      renderer.drawFlash('#c8d8ff', this.flash * 0.35);
    }
  }
}
