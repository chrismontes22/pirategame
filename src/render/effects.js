import { blit, bake } from './atlas.js';
import { TAU, rand, pick } from '../core/math.js';
import { glowSprite, softCircle } from './glow.js';
import { softRing } from './fxSprites.js';
import { FX, fxCount } from './fxBudget.js';

// High-level visual effects on top of the particle system, plus effects with their own drawing:
// lightning, shockwaves, scorch decals, persistent ground stains (blood, ichor, soot) and
// toppling corpses. Combat feedback lives in impact() and kill(), driven by the creature's
// material (data/materials.js).
const STAIN_MAX = 150, STAIN_LIFE = 24;

const stainCache = new Map();
function stainSprite(color, v) {
  const key = color + v;
  let e = stainCache.get(key);
  if (e) return e;
  e = bake(64, 64, (g) => {
    let s = 9301 + v * 49297;
    const r = () => ((s = (s * 233280 + 49297) % 233280) / 233280);
    g.fillStyle = color;
    g.beginPath();
    const n = 22;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU, rr = (i % 2 ? 9 : 14) + r() * 11;
      const x = 32 + Math.cos(a) * rr, y = 32 + Math.sin(a) * rr * 0.8;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath(); g.fill();
    for (let i = 0; i < 16; i++) {
      const a = (r() - 0.5) * 1.6, d = 16 + r() * 15, rr = 0.8 + r() * 2.6;
      g.beginPath(); g.arc(32 + Math.cos(a) * d, 32 + Math.sin(a) * d * 0.8, rr, 0, TAU); g.fill();
    }
    g.globalCompositeOperation = 'destination-out';
    g.globalAlpha = 0.35;
    g.beginPath(); g.ellipse(28, 28, 8, 5, 0.4, 0, TAU); g.fill();   // thinner middle, darker rim
  });
  stainCache.set(key, e);
  return e;
}

export class Effects {
  constructor(particles) {
    this.p = particles;
    this.bolts = [];
    this.waves = [];
    this.decals = [];
    this.beams = [];
    this.stains = [];
    this.corpses = [];
  }

  clear() { this.bolts.length = this.waves.length = this.decals.length = this.beams.length = this.stains.length = this.corpses.length = 0; this.p.clear(); }

  /** Generic small impact (abilities, projectiles without a target material). */
  hit(x, y, color = '#ffffff', angle) {
    this.p.spawn({ x, y, type: 'flash', color: '#fff4dc', size: 7, size2: 4, life: 0.08, rot: rand(TAU), add: true });
    this.p.burst(x, y, 3, { type: 'spark', color: ['#fff2d8', color], speedMin: 140, speedMax: 320, life: 0.14, size: 3, width: 1.6, drag: 7, angle, spread: angle === undefined ? TAU : 1.4 });
  }

  /**
   * A weapon striking a creature. angle: direction of the blow; power ~0..2 (damage relative to
   * the creature); mat: material from data/materials.js; wet: standing in water.
   */
  impact(x, y, angle, mat, power = 0.5, crit = false, wet = false) {
    const P = this.p, k = Math.min(2.2, power) * (crit ? 1.85 : 1.15) * (1 - 0.5 * FX.busy);
    const dir = angle === undefined ? rand(TAU) : angle;
    // crisp comic impact star-flash + optional crit burst ring
    P.spawn({ x: x + Math.cos(dir) * 3, y: y + Math.sin(dir) * 3, type: 'flash', color: crit ? '#ffe858' : '#ffffff', alpha: 0.78, size: 8 + k * 4.5, size2: 2.5, life: crit ? 0.12 : 0.08, rot: rand(TAU), add: true });
    if (crit) {
      P.spawn({ x, y, type: 'ring', add: true, color: '#ffe048', size: 6, size2: 34 + k * 8, width: 3.5, life: 0.22, drag: 0 });
      P.burst(x, y, 7, { type: 'spark', color: ['#ffffff', '#ffe048', '#ff9a2e'], speedMin: 200, speedMax: 440, life: 0.22, size: 4, width: 2.2, drag: 5, angle: dir, spread: 2.4 });
    }
    if (mat.spark) P.burst(x, y, 3 + k * 3.5, { type: 'spark', color: ['#ffffff', mat.spark], speedMin: 170, speedMax: 410, life: 0.18, size: 3.5, width: 1.8, drag: 6, angle: dir, spread: 1.7 });
    if (mat.blood) {
      P.burst(x, y, 4 + k * 5.5, { type: 'drop', add: false, color: mat.blood, speedMin: 70, speedMax: 250 + k * 65, angle: dir, spread: 1.4, life: 1.1, size: 1.8, size2: 1.8, drag: 1.5, z: 8, vzMin: 45, vzMax: 165, gz: 620, vr: 0 });
      if (!wet && (crit || Math.random() < 0.32) && Math.random() >= FX.busy * 0.7) this.stain(x + Math.cos(dir) * rand(6, 16), y + 8 + Math.sin(dir) * rand(4, 10), rand(4, 8) + k * 2.5, mat.stain, 0.58, dir);
    }
    if (mat.chips) P.burst(x, y, 2 + k * 3.5, { type: 'chunk', add: false, color: mat.chips, speedMin: 60, speedMax: 220, angle: dir, spread: 1.9, life: 1.0, size: 2.0, size2: 1.8, drag: 1.4, z: 8, vzMin: 70, vzMax: 200, gz: 620 });
    if (mat.dust) P.burst(x, y, 2 + k * 1.4, { type: 'smoke', add: false, color: mat.dust, speedMin: 22, speedMax: 85, angle: dir, spread: 2.2, life: 0.55, size: 5.5, size2: 14, drag: 3.8 });
    if (mat.mist) P.burst(x, y, 3 + k * 2.5, { type: 'glow', color: mat.mist, alpha: 0.6, speedMin: 35, speedMax: 130, angle: dir, spread: 2.4, life: 0.38, size: 5, size2: 1, drag: 3.8 });
    if (mat.embers) P.burst(x, y, 3 + k * 3.5, { type: 'glow', color: mat.embers, alpha: 0.65, speedMin: 45, speedMax: 185, angle: dir, spread: 2.1, life: 0.52, size: 2.6, size2: 0.5, drag: 2.8, vy: -45 });
    if (mat.glow) P.spawn({ x, y, type: 'glow', color: mat.glow, alpha: 0.55, size: 10 + k * 5, size2: 2, life: 0.16 });
    if (wet) this.splash(x, y + 8, 'rgba(190,220,215,0.92)', 0.55);
  }

  /** A creature dying: gibs, bone-shatter dust clouds, pop ring, stain and toppling corpse. */
  kill(e, mat, big = false, angle, wet = false) {
    const P = this.p, r = e.radius * (big ? 1.5 : 1.12), x = e.x, y = e.y - 6;
    const dir = angle === undefined ? rand(TAU) : angle;
    const n = fxCount(big ? 2.6 : 1.25);
    // crisp comic kill pop-flash + expanding ring for tactile satisfaction
    P.spawn({ x, y, type: 'flash', color: big ? '#ffe878' : '#fff6de', alpha: 0.75, size: r * (big ? 1.2 : 0.8), size2: r * 0.25, life: big ? 0.14 : 0.08, rot: rand(TAU), add: true });
    P.spawn({ x, y: y + 4, type: 'ring', add: true, color: e.def.undead ? '#58ff8a' : (big ? '#ffd852' : '#ff9878'), size: r * 0.35, size2: r * (big ? 2.6 : 1.75), width: big ? 4 : 2.4, life: big ? 0.36 : 0.22, drag: 0 });
    if (mat.blood) {
      P.burst(x, y, 10 * n, { type: 'drop', add: false, color: mat.blood, speedMin: 55, speedMax: 270 * Math.sqrt(n), angle: dir, spread: 3.6, life: 1.4, size: 2.0, size2: 2.0, drag: 1.4, z: 10, vz: 0, gz: 620, vzMin: 65, vzMax: 210 });
      if (!wet && (big || Math.random() >= FX.busy * 0.6)) this.stain(x + Math.cos(dir) * r * 0.5, y + 12, r * (big ? 1.5 : 1.0), mat.stain, 0.62, dir);
    }
    if (mat.chips) {
      P.burst(x, y, 7 * n, { type: 'chunk', add: false, color: mat.chips, speedMin: 60, speedMax: 250, angle: dir, spread: 4.4, life: 1.6, size: 2.5, size2: 2.2, drag: 1.2, z: 10, gz: 620, vzMin: 95, vzMax: 260 });
    }
    if (mat.dust) P.burst(x, y + 6, 6 * n * (1 - 0.5 * FX.busy), { type: 'smoke', add: false, color: mat.dust, speedMin: 22, speedMax: 105, life: 0.95, size: r * 0.65, size2: r * 1.55, drag: 2.8 });
    if (e.def.undead) {
      // spectral emerald ectoplasm sparks bursting from shattered skeletons/undead
      P.burst(x, y, 6 * n, { type: 'glow', color: ['#52ff88', '#b8ffd0'], alpha: 0.65, speedMin: 35, speedMax: 145, life: 0.55, size: 4.5, size2: 1, drag: 2.5, vy: -35 });
    }
    if (mat.mist) {
      P.burst(x, y, 9 * n, { type: 'glow', color: mat.mist, alpha: 0.6, speedMin: 25, speedMax: 110, life: 0.8, size: 5.5, size2: 2, drag: 2, vy: -45 });
      P.spawn({ x, y, type: 'ring', add: true, color: mat.mist, size: r * 0.4, size2: r * 2.2, width: 2.5, life: 0.36, drag: 0 });
    }
    if (mat.embers) P.burst(x, y, 8 * n, { type: 'glow', color: mat.embers, alpha: 0.65, speedMin: 45, speedMax: 220, life: 0.85, size: 2.6, size2: 0.4, drag: 2.4, vy: -55 });
    if (mat.glow) P.spawn({ x, y, type: 'glow', color: mat.glow, alpha: 0.55, size: r * 1.6, size2: r * 0.3, life: 0.28 });
    if (mat.spark && big) P.burst(x, y, 12, { type: 'spark', color: ['#ffffff', mat.spark], speedMin: 140, speedMax: 420, life: 0.28, size: 3.8, width: 2.2, drag: 4.5 });
    if (big) {
      P.burst(x, y + 6, 10, { type: 'smoke', add: false, color: 'rgba(40,34,32,0.55)', speedMin: 24, speedMax: 105, life: 1.0, size: r * 0.65, size2: r * 1.6, drag: 2.8 });
    }
    if (wet) this.splash(x, y + 10, 'rgba(190,220,215,0.92)', big ? 1.45 : 0.95);
  }

  /** Legacy death effect (kept for callers that pass colours). */
  death(e, colors, big = false) {
    const [c1, c2] = colors;
    this.p.burst(e.x, e.y - 6, big ? 18 : 7, { type: 'chunk', add: false, color: [c1, c2], speedMin: 60, speedMax: big ? 300 : 200, life: 1.1, size: 2, size2: 2, drag: 1.2, z: 8, vzMin: 80, vzMax: 200, gz: 620 });
  }

  /** Persistent ground stain (blood, ichor, soot). */
  stain(x, y, r, color, alpha = 0.6, dir) {
    if (!color) return;
    if (this.stains.length >= STAIN_MAX) this.stains.shift();
    this.stains.push({ x, y, r, e: stainSprite(color, (Math.random() * 4) | 0), a: alpha, life: STAIN_LIFE, rot: dir === undefined ? rand(TAU) : dir, stretch: dir === undefined ? 1 : 1.5, grow: 0 });
  }

  /** A creature falling over: sprite entry e (atlas frame), drawn on the ground layer. */
  corpse(o) {
    if (this.corpses.length > 60) this.corpses.shift();
    o.t = 0; o.life = o.life || 0.9;
    this.corpses.push(o);
  }

  explosion(x, y, radius, palette = ['#ffd27a', '#ff7a2a', '#ff3a1a'], o = {}) {
    const n = fxCount(Math.min(40, 10 + radius * 0.25));
    this.p.spawn({ x, y, type: 'flash', color: palette[0], alpha: 0.72, size: radius * 0.52, size2: radius * 0.2, life: 0.09, rot: rand(TAU), add: true });
    this.p.spawn({ x, y, type: 'glow', color: palette[0], alpha: 0.42, size: radius * 0.72, size2: radius * 0.2, life: 0.18 });
    this.p.spawn({ x, y, type: 'ring', add: true, color: palette[1], size: radius * 0.3, size2: radius * 1.15, width: 4.5, life: 0.28, drag: 0 });
    this.p.burst(x, y, n * 0.65, { type: 'glow', color: palette, alpha: 0.50, speedMin: radius * 0.6, speedMax: radius * 3.0, life: 0.35, size: radius * 0.11, size2: 1, drag: 4 });
    this.p.burst(x, y, n * 0.5, { type: 'spark', color: ['#fff3c8', palette[0]], speedMin: radius * 2, speedMax: radius * 6, life: 0.3, size: 4, width: 2, drag: 3 });
    this.p.burst(x, y, n * 0.4, { type: 'chunk', add: false, color: ['#2e2622', '#4a3e36', '#1a1412'], speedMin: radius * 0.8, speedMax: radius * 3, life: 1.2, size: 2, size2: 2, drag: 1, z: 6, vzMin: 120, vzMax: 300, gz: 620 });
    // big soft smoke puffs are the costliest particles to draw (overdraw): thin them hardest when busy
    if (!o.noSmoke) this.p.burst(x, y, n * 0.5 * (1 - 0.6 * FX.busy), { type: 'smoke', add: false, color: 'rgba(38,32,30,0.6)', speedMin: 20, speedMax: radius * 1.2, life: 1.4 * (1 - 0.4 * FX.busy), size: radius * 0.25, size2: radius * 0.7, drag: 2.5 });
    if (!o.noDecal && Math.random() >= FX.busy * 0.6) { this.decal(x, y, radius * 0.6, o.decalColor || 'rgba(26,18,14,0.3)'); this.stain(x, y + 4, radius * 0.55, '#1a1310', 0.55); }
  }

  ring(x, y, radius, color, width = 4, life = 0.35, from = 0.2) {
    this.p.spawn({ x, y, type: 'ring', add: true, color, size: radius * from, size2: radius, width, life, drag: 0 });
  }

  shockwave(x, y, radius, color = '#ffffff', life = 0.45) {
    this.waves.push({ x, y, radius, color, life, max: life });
  }

  sparkle(x, y, color, n = 6, spread = 20) {
    this.p.burst(x, y, n, { type: 'glow', color, speedMin: 10, speedMax: 60, life: 0.6, size: 2.5, size2: 0, drag: 2, jitter: spread });
  }

  pickup(x, y, color) {
    this.p.burst(x, y, 3, { type: 'glow', color: ['#fff6e0', color], speedMin: 30, speedMax: 90, life: 0.3, size: 3, size2: 0, drag: 4 });
  }

  heal(x, y) {
    for (let i = 0; i < 10; i++) this.p.spawn({ x: x + rand(-16, 16), y: y + rand(-10, 14), vy: rand(-80, -40), type: 'glow', color: '#9ae8a0', size: rand(3, 5), size2: 1, life: rand(0.5, 0.9), drag: 1, delay: i * 0.03 });
  }

  levelUp(x, y) {
    this.p.spawn({ x, y, type: 'glow', color: '#ffe0a0', size: 150, size2: 10, life: 0.5, keep: true });
    this.p.spawn({ x, y, type: 'ring', add: true, color: '#ffd890', size: 40, size2: 200, width: 5, life: 0.6, drag: 0, keep: true });
    this.p.spawn({ x, y, type: 'ring', add: true, color: '#fff4e0', size: 28, size2: 140, width: 3, life: 0.45, drag: 0, keep: true });
    this.p.burst(x, y, 30, { type: 'glow', color: ['#ffe0a0', '#ffffff', '#ffc070'], speedMin: 100, speedMax: 380, life: 0.8, size: 3.5, size2: 0, drag: 2.5, keep: true });
  }

  dust(x, y, n = 3) {
    this.p.burst(x, y, n, { type: 'smoke', add: false, color: 'rgba(170,154,128,0.4)', speedMin: 10, speedMax: 50, life: 0.5, size: 5, size2: 12, drag: 3 });
  }

  splash(x, y, color = 'rgba(190,210,205,0.9)', scale = 1) {
    this.p.burst(x, y, 6 + 6 * scale, { type: 'drop', add: false, color, speedMin: 30, speedMax: 120 * scale + 40, life: 0.6, size: 1.5, size2: 1.5, drag: 1.5, z: 2, gz: 700, vzMin: 60 * scale, vzMax: 200 * scale });
    this.p.spawn({ x, y, type: 'ring', add: false, color: 'rgba(210,225,220,0.7)', size: 4, size2: 18 * scale + 8, width: 2, life: 0.5, drag: 0 });
  }

  /** Feet moving through water / bog: a ripple ring and a few droplets. */
  wade(x, y, depth, fluid) {
    const water = fluid === 'water';
    const col = water ? 'rgba(206,222,218,0.75)' : 'rgba(80,92,70,0.8)';
    this.p.spawn({ x, y, type: 'ring', add: false, color: col, size: 5, size2: 16 + depth * 10, width: 2, life: 0.6, drag: 0 });
    this.p.burst(x, y, 2 + depth * 3, { type: 'drop', add: false, color: water ? 'rgba(200,218,214,0.85)' : 'rgba(60,70,50,0.9)', speedMin: 20, speedMax: 70, life: 0.45, size: 1.2, size2: 1.2, drag: 2, z: 1, vzMin: 50, vzMax: 120, gz: 700 });
  }

  bolt(x1, y1, x2, y2, color = '#bfe6ff', width = 3, life = 0.22) {
    const pts = [];
    const segs = Math.max(4, Math.round(Math.hypot(x2 - x1, y2 - y1) / 22));
    const nx = -(y2 - y1), ny = x2 - x1, nl = Math.hypot(nx, ny) || 1;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const off = i === 0 || i === segs ? 0 : (Math.random() - 0.5) * 34;
      pts.push(x1 + (x2 - x1) * t + (nx / nl) * off, y1 + (y2 - y1) * t + (ny / nl) * off);
    }
    this.bolts.push({ pts, color, width, life, max: life });
  }

  beam(x1, y1, x2, y2, color, width, life) { this.beams.push({ x1, y1, x2, y2, color, width, life, max: life }); }

  decal(x, y, r, color) {
    if (this.decals.length > 40) this.decals.shift();
    this.decals.push({ x, y, r, color, life: 3.5, max: 3.5, rot: Math.random() * TAU });
  }

  update(dt) {
    for (const list of [this.bolts, this.waves, this.decals, this.beams, this.stains]) {
      let w = 0;
      for (const b of list) { b.life -= dt; if (b.life > 0) list[w++] = b; }
      list.length = w;
    }
    let w = 0;
    for (const c of this.corpses) { c.t += dt; if (c.t < c.life) this.corpses[w++] = c; }
    this.corpses.length = w;
    for (const s of this.stains) if (s.grow < 1) s.grow = Math.min(1, s.grow + dt * 6);
  }

  /** Ground layer (before entities): stains, scorch decals and corpses. */
  drawGround(ctx, cam) {
    // the world transform is a plain scale + translate, so each stain's matrix is composed by hand
    // (no getTransform() allocation per stain)
    const m = ctx.getTransform();
    for (const s of this.stains) {
      if (cam && !cam.inView(s.x, s.y, s.r * 2)) continue;
      ctx.globalAlpha = s.a * Math.min(1, s.life / 5);
      const r = s.r * (0.6 + 0.4 * s.grow) * 1.3;
      const c = Math.cos(s.rot), sn = Math.sin(s.rot);
      ctx.setTransform(m.a * c * s.stretch, m.d * sn * s.stretch * 0.7, -m.a * sn, m.d * c * 0.7, m.a * s.x + m.e, m.d * s.y + m.f);
      blit(ctx, s.e, -r, -r, r * 2, r * 2);
    }
    ctx.setTransform(m);
    for (const d of this.decals) {
      ctx.globalAlpha = Math.min(1, d.life / 1.2);
      blit(ctx, softCircle(d.color), d.x - d.r, d.y - d.r * 0.7, d.r * 2, d.r * 1.4);
    }
    ctx.globalAlpha = 1;
  }

  /** Toppling corpses, drawn on the ground before living actors. */
  drawCorpses(ctx, cam) {
    for (const c of this.corpses) {
      if (cam && !cam.inView(c.x, c.y, c.size)) continue;
      const k = c.t / c.life;
      const fall = Math.min(1, c.t / 0.22);
      const ease = fall * fall;
      const fade = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
      const m = ctx.getTransform();
      const footY = c.y + c.size * 0.4;
      if (c.rise) {        // spectral creatures drift upward and dissolve
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.translate(c.x, footY - k * 26);
        ctx.scale(c.facing * (1 + k * 0.3), 1 + k * 0.2);
        blit(ctx, c.e, -c.size / 2, -c.size * 0.9, c.size, c.size);
      } else {
        ctx.translate(c.x + c.hx * ease * 6, footY + c.hy * ease * 3);
        ctx.rotate(c.side * ease * 1.45);
        ctx.scale(c.facing, 1 - ease * 0.18);
        ctx.globalAlpha = fade;
        blit(ctx, c.e, -c.size / 2, -c.size * 0.9, c.size, c.size);
        if (c.dark) { ctx.globalAlpha = fade * Math.min(0.55, k * 1.2); blit(ctx, c.dark, -c.size / 2, -c.size * 0.9, c.size, c.size); }
        if (c.white && c.t < 0.08) { ctx.globalAlpha = 1 - c.t / 0.08; blit(ctx, c.white, -c.size / 2, -c.size * 0.9, c.size, c.size); }
      }
      ctx.setTransform(m);
    }
    ctx.globalAlpha = 1;
  }

  /** Emissive layer (after lighting). */
  drawEmissive(ctx) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const b of this.bolts) {
      const a = (b.life / b.max) * FX.alpha;
      for (const [w, alpha, col] of [[b.width * 2.8, 0.14, b.color], [b.width * 1.4, 0.52, b.color], [b.width * 0.55, 0.88, '#ffffff']]) {
        ctx.globalAlpha = alpha * a;
        ctx.strokeStyle = col; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(b.pts[0], b.pts[1]);
        for (let i = 2; i < b.pts.length; i += 2) ctx.lineTo(b.pts[i], b.pts[i + 1]);
        ctx.stroke();
      }
    }
    for (const b of this.beams) {
      const a = b.life / b.max;
      ctx.globalAlpha = a; ctx.strokeStyle = b.color; ctx.lineWidth = b.width * a;
      ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
      ctx.globalAlpha = a; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = b.width * a * 0.35;
      ctx.stroke();
    }
    for (const wv of this.waves) {
      const k = 1 - wv.life / wv.max;
      const r = wv.radius * (0.15 + 0.85 * Math.sqrt(k));
      ctx.globalAlpha = (1 - k) * 0.62;
      blit(ctx, softRing(wv.color), wv.x - r * 1.07, wv.y - r * 1.07, r * 2.14, r * 2.14);
      ctx.globalAlpha = (1 - k) * 0.09;
      blit(ctx, glowSprite(wv.color), wv.x - r, wv.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
