import { TAU } from '../core/math.js';
import { glowSprite, softCircle, blit } from './glow.js';
import { bake } from './atlas.js';
import { FX } from './fxBudget.js';

// Small baked shapes per colour (all in the shared atlas so draws batch).
const shapeCache = new Map();
function shape(kind, color) {
  const key = kind + color;
  let e = shapeCache.get(key);
  if (e) return e;
  e = bake(32, 32, (g) => {
    g.fillStyle = color; g.strokeStyle = color;
    if (kind === 'dot') { g.beginPath(); g.arc(16, 16, 14, 0, TAU); g.fill(); }
    else if (kind === 'ring') { g.lineWidth = 3; g.beginPath(); g.arc(16, 16, 13.5, 0, TAU); g.stroke(); }
    else if (kind === 'streak') { const gr = g.createLinearGradient(0, 0, 32, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.7, color); gr.addColorStop(1, color); g.fillStyle = gr; g.beginPath(); g.ellipse(16, 16, 16, 5, 0, 0, TAU); g.fill(); }
    else if (kind === 'star') { g.beginPath(); g.moveTo(16, 0); g.lineTo(19.5, 12.5); g.lineTo(32, 16); g.lineTo(19.5, 19.5); g.lineTo(16, 32); g.lineTo(12.5, 19.5); g.lineTo(0, 16); g.lineTo(12.5, 12.5); g.closePath(); g.fill(); }
    else if (kind === 'shard') { g.fillRect(2, 10, 28, 12); }
    else if (kind === 'chunk') { // irregular debris fragment with a lit and a shadowed face
      g.beginPath(); g.moveTo(6, 8); g.lineTo(20, 3); g.lineTo(29, 13); g.lineTo(25, 27); g.lineTo(9, 28); g.lineTo(3, 18); g.closePath(); g.fill();
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,245,230,0.22)'; g.fillRect(0, 0, 32, 13);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 20, 32, 12);
    }
    else if (kind === 'drop') { // elongated droplet along +x
      const gr = g.createLinearGradient(0, 0, 32, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.45, color); gr.addColorStop(1, color);
      g.fillStyle = gr; g.beginPath(); g.ellipse(18, 16, 13, 6, 0, 0, TAU); g.fill();
    }
    else if (kind === 'flash') { // sharp 4-point impact flare
      const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, color); gr.addColorStop(0.25, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(16, 0); g.lineTo(18, 14); g.lineTo(32, 16); g.lineTo(18, 18); g.lineTo(16, 32); g.lineTo(14, 18); g.lineTo(0, 16); g.lineTo(14, 14); g.closePath(); g.fill();
    }
  });
  shapeCache.set(key, e);
  return e;
}

// Pooled particle system. Particles are either "lit" (drawn before lighting: smoke, debris)
// or "emissive" (additive, drawn after lighting so they glow at night).
const TYPES = { glow: 0, spark: 1, dot: 2, smoke: 3, ring: 4, shard: 5, star: 6, chunk: 7, drop: 8, flash: 9 };
// Particles may also have height: z / vz with gravity gz (world units/s^2). They are drawn lifted
// by z, bounce when they land and then lie on the ground (debris, gore, bone chips).

export class ParticleSystem {
  constructor(max = 1600) {
    this.max = max;
    this.soft = 650;  // above this many live particles new ones are thinned out (see spawn)
    this.pool = [];
    this.active = [];
    this.quality = 1; // 0.5 on low quality
    this.load = 1;    // runtime governor (0.35..1): trimmed while the frame rate sags, see adapt()
    this.gzCount = 0; // live debris / gore particles (they linger on the ground), soft-capped
    this.gzCap = 420;
  }

  /** Called once per rendered frame with the smoothed fps and the frame rate to hold (the display's,
   *  capped at 60): fewer new particles while the game falls behind, recovering when it catches up. */
  adapt(fps, target = 60) {
    if (fps < target * 0.9) this.load = Math.max(0.35, this.load - 0.01);
    else if (fps > target * 0.965) this.load = Math.min(1, this.load + 0.004);
  }

  setQuality(q) { this.quality = q === 'low' ? 0.45 : q === 'medium' ? 0.75 : 1; }

  /** Spawns a particle. Returns it (or null when saturated). */
  spawn(o) {
    const q = this.quality * this.load, n = this.active.length, cap = this.max * q, soft = this.soft * q;
    if (n >= cap) return null;
    // past the soft cap, accept fewer and fewer: a crowded fight keeps a steady trickle of fresh effects
    // instead of filling the pool with long-lived debris and then dropping everything new
    if (n > soft && !o.keep && Math.random() * (cap - soft) > cap - n) return null;
    if (o.gz) { if (this.gzCount >= this.gzCap * q * (1 - 0.5 * FX.busy)) return null; this.gzCount++; }
    const p = this.pool.pop() || {};
    p.x = o.x; p.y = o.y;
    p.vx = o.vx || 0; p.vy = o.vy || 0;
    p.life = p.max = o.life || 0.5;
    p.size = o.size ?? 6; p.size2 = o.size2 ?? p.size * 0.2;
    p.color = o.color || '#ffffff';
    p.alpha = o.alpha ?? 1;
    p.drag = o.drag ?? 2;
    p.grav = o.grav || 0;
    p.type = TYPES[o.type || 'glow'];
    p.add = o.add ?? (p.type === 0 || p.type === 1 || p.type === 6);
    p.rot = o.rot ?? Math.random() * TAU;
    p.vr = o.vr ?? 0;
    p.width = o.width ?? 2;
    p.delay = o.delay || 0;
    p.z = o.z || 0; p.vz = o.vz || 0; p.gz = o.gz || 0; p.landed = false;
    this.active.push(p);
    return p;
  }

  /** Radial burst helper. */
  burst(x, y, n, o) {
    n = Math.max(1, Math.round(n * this.quality * this.load));
    const sMin = o.speedMin ?? 40, sMax = o.speedMax ?? 160;
    for (let i = 0; i < n; i++) {
      const a = o.angle !== undefined ? o.angle + (Math.random() - 0.5) * (o.spread ?? TAU) : Math.random() * TAU;
      const s = sMin + Math.random() * (sMax - sMin);
      const life = (o.life ?? 0.5) * (0.6 + Math.random() * 0.6);
      const size = (o.size ?? 6) * (0.6 + Math.random() * 0.7);
      this.spawn({
        ...o, x: x + (Math.random() - 0.5) * (o.jitter || 0), y: y + (Math.random() - 0.5) * (o.jitter || 0),
        vx: Math.cos(a) * s + (o.vx || 0), vy: Math.sin(a) * s + (o.vy || 0), life, size,
        size2: o.size2 !== undefined ? o.size2 * (size / (o.size ?? 6)) : undefined,
        color: Array.isArray(o.color) ? o.color[(Math.random() * o.color.length) | 0] : o.color,
        vr: o.vr ?? (Math.random() - 0.5) * 12,
        vz: o.vzMax !== undefined ? o.vzMin + Math.random() * (o.vzMax - o.vzMin) : o.vz,
      });
    }
  }

  clear() { for (const p of this.active) this.pool.push(p); this.active.length = 0; this.gzCount = 0; }

  update(dt) {
    const arr = this.active;
    let w = 0;
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (p.delay > 0) { p.delay -= dt; arr[w++] = p; continue; }
      p.life -= dt;
      if (p.life <= 0) { if (p.gz) this.gzCount--; this.pool.push(p); continue; }
      if (p.gz) {
        if (!p.landed) {
          p.vz -= p.gz * dt; p.z += p.vz * dt;
          if (p.z <= 0) {
            p.z = 0;
            if (p.vz < -60) { p.vz *= -0.32; p.vx *= 0.55; p.vy *= 0.55; p.vr *= 0.5; }
            else { p.vz = 0; p.landed = true; p.vx = 0; p.vy = 0; p.vr = 0; }
          }
          const d = Math.exp(-p.drag * 0.25 * dt);
          p.vx *= d; p.vy *= d;
        }
      } else {
        const d = Math.exp(-p.drag * dt);
        p.vx *= d; p.vy = p.vy * d + p.grav * dt;
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
      arr[w++] = p;
    }
    arr.length = w;
  }

  /** Draws particles of one layer: additive=false (lit) or true (emissive). */
  draw(ctx, cam, additive) {
    const arr = this.active;
    const l = cam.left - 60, r = cam.right + 60, t = cam.top - 60, b = cam.bottom + 60;
    ctx.globalCompositeOperation = additive ? 'lighter' : 'source-over';
    const dim = additive ? FX.alpha : 1;   // glowing sparks fade back when the fight gets busy
    const base = ctx.getTransform();
    let turned = false;   // the transform is left rotated after a rotated sprite; reset lazily
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (p.add !== additive || p.delay > 0) continue;
      if (p.x < l || p.x > r || p.y < t || p.y > b) continue;
      const k = 1 - p.life / p.max; // 0 -> 1 over lifetime
      const size = p.size + (p.size2 - p.size) * k;
      const fade = p.type === 3 ? Math.sin(Math.min(1, k * 1.2) * Math.PI) : p.gz ? Math.min(1, (p.life / p.max) * 4) : (k < 0.1 ? k * 10 : 1 - (k - 0.1) / 0.9);
      const py = p.y - p.z;
      const a = p.alpha * Math.max(0, fade) * dim;
      if (a <= 0.01 || size <= 0.1) continue;
      ctx.globalAlpha = a;
      const turns = p.type === 1 || p.type === 5 || p.type === 7 || p.type === 9 || (p.type === 8 && !p.landed);
      if (turned && !turns) { ctx.setTransform(base); turned = false; }
      switch (p.type) {
        case 0: { // glow
          const s = size * 2;
          blit(ctx, glowSprite(p.color), p.x - s, p.y - s, s * 2, s * 2);
          break;
        }
        case 1: { // spark: stretched streak aligned to velocity
          const sp = Math.hypot(p.vx, p.vy);
          const len = Math.min(40, sp * 0.06 + size);
          const c = sp > 0 ? p.vx / sp : 1, s = sp > 0 ? p.vy / sp : 0;
          const wdt = p.width * (1 - k * 0.5) * 1.6;
          ctx.setTransform(base.a * c, base.a * s, -base.a * s, base.a * c, base.a * p.x + base.e, base.d * p.y + base.f);
          blit(ctx, shape('streak', p.color), -len, -wdt / 2, len + wdt * 0.5, wdt);
          turned = true;
          break;
        }
        case 2: // dot
          blit(ctx, shape('dot', p.color), p.x - size, py - size, size * 2, size * 2);
          break;
        case 7: case 9: { // chunk (rotated debris) / flash (impact flare)
          const c = Math.cos(p.rot), s = Math.sin(p.rot);
          ctx.setTransform(base.a * c, base.a * s, -base.a * s, base.a * c, base.a * p.x + base.e, base.d * py + base.f);
          blit(ctx, shape(p.type === 7 ? 'chunk' : 'flash', p.color), -size, -size, size * 2, size * 2);
          turned = true;
          break;
        }
        case 8: { // drop: stretched along its motion while airborne, a round spot once landed
          if (p.landed) { blit(ctx, shape('dot', p.color), p.x - size, py - size * 0.6, size * 2, size * 1.2); break; }
          const vy2 = p.vy - p.vz, sp = Math.hypot(p.vx, vy2) || 1;
          const len = Math.min(size * 4, size + sp * 0.025);
          const c = p.vx / sp, s = vy2 / sp;
          ctx.setTransform(base.a * c, base.a * s, -base.a * s, base.a * c, base.a * p.x + base.e, base.d * py + base.f);
          blit(ctx, shape('drop', p.color), -len, -size * 0.6, len * 1.3, size * 1.2);
          turned = true;
          break;
        }
        case 3: { // smoke
          const s = size;
          blit(ctx, softCircle(p.color), p.x - s, p.y - s, s * 2, s * 2);
          break;
        }
        case 4: { // ring (line width scales with radius in the baked sprite; good enough for fx)
          const r = size * 1.07;
          blit(ctx, shape('ring', p.color), p.x - r, p.y - r, r * 2, r * 2);
          break;
        }
        case 5: { // shard
          const c = Math.cos(p.rot), s = Math.sin(p.rot);
          ctx.setTransform(base.a * c, base.a * s, -base.a * s, base.a * c, base.a * p.x + base.e, base.d * py + base.f);
          blit(ctx, shape('shard', p.color), -size, -size * 0.5, size * 2, size);
          turned = true;
          break;
        }
        case 6: // star sparkle
          blit(ctx, shape('star', p.color), p.x - size, p.y - size, size * 2, size * 2);
          break;
      }
    }
    if (turned) ctx.setTransform(base);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
