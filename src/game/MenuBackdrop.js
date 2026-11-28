import { blit } from '../render/atlas.js';
import { TAU, rand, pick } from '../core/math.js';
import { Background } from '../render/background.js';
import { ParticleSystem } from '../render/particles.js';
import { Weather } from '../render/weather.js';
import { STAGES } from '../data/stages.js';
import { ENEMIES } from '../data/enemies.js';
import { getShadowSprite, glowSprite } from '../render/glow.js';
import { frameOf } from '../render/sprites.js';

// Animated scene behind the menus: a slow fly-over of an island with wandering creatures.
export class MenuBackdrop {
  constructor(game) {
    this.game = game;
    this.t = 0;
    this.setStage('shores');
  }

  setStage(id) {
    if (this.stageId === id) return;
    this.stageId = id;
    this.stage = STAGES[id];
    this.bg = new Background(this.stage.terrain, 4242 + id.length);
    this.particles = new ParticleSystem(500);
    this.weather = new Weather(this.stage.weather, this.particles);
    const pool = new Set();
    for (const w of this.stage.waves.slice(0, 6)) for (const k of Object.keys(w.pool)) pool.add(k);
    this.walkers = Array.from({ length: 16 }, () => this.makeWalker([...pool]));
    this.fireflies = Array.from({ length: 40 }, () => ({ x: rand(-900, 900), y: rand(-600, 600), p: rand(TAU) }));
  }

  makeWalker(pool) {
    const def = ENEMIES[pick(pool)];
    return { def, x: rand(-900, 900), y: rand(-600, 600), a: rand(TAU), anim: rand(4), turn: rand(2, 5) };
  }

  render(dt) {
    const g = this.game, r = g.renderer, ctx = r.ctx, cam = r.camera;
    this.t += dt;
    const cx = Math.sin(this.t * 0.05) * 600 + this.t * 14, cy = Math.cos(this.t * 0.04) * 300;
    cam.snap(cx, cy);
    cam.update(dt);
    r.clear(this.bg.clearColor);
    r.worldTransform();
    this.bg.update(cam, (this.t * 60) | 0);
    this.bg.drawFluid(ctx, cam, this.t);
    this.bg.draw(ctx);
    this.bg.drawAnimated(ctx, cam, this.t);
    this.bg.drawPropShadows(ctx, cam);
    for (const w of this.walkers) {
      w.turn -= dt;
      if (w.turn <= 0) { w.turn = rand(2, 5); w.a += rand(-1.5, 1.5); }
      w.x += Math.cos(w.a) * w.def.speed * 0.35 * dt; w.y += Math.sin(w.a) * w.def.speed * 0.35 * dt;
      w.anim += dt * 4;
      if (Math.abs(w.x - cam.x) > 900) w.x = cam.x - Math.sign(w.x - cam.x) * 880;
      if (Math.abs(w.y - cam.y) > 600) w.y = cam.y - Math.sign(w.y - cam.y) * 580;
    }
    const sorted = this.bg.collectProps(cam, [...this.walkers]).sort((a, b) => a.y - b.y);
    for (const w of sorted) {
      if (w.terrainProp) { this.bg.drawProp(ctx, w, null); continue; }
      const spr = g.sprites.enemy(w.def.sprite);
      const s = spr.size;
      ctx.globalAlpha = 0.8;
      blit(ctx, getShadowSprite(), w.x - w.def.radius * 1.3, w.y + s * 0.36 - w.def.radius * 0.5, w.def.radius * 2.6, w.def.radius);
      ctx.globalAlpha = 1;
      const m = ctx.getTransform();
      ctx.translate(w.x, w.y); ctx.scale(Math.cos(w.a) >= 0 ? 1 : -1, 1);
      blit(ctx, frameOf(spr.frames, w.anim), -s / 2, -s / 2, s, s);
      ctx.setTransform(m);
    }
    this.particles.update(dt);
    this.weather.update(dt, cam);
    this.particles.draw(ctx, cam, false);
    this.weather.drawWorld(ctx, cam);
    this.bg.drawCanopies(ctx, cam, this.t, 1e9, 1e9, dt);
    this.bg.addLights(g.lighting, cam, this.t);
    for (const f of this.fireflies) g.lighting.add(cam.x + f.x, cam.y + f.y, 50, '#ffe27a', 0.4);
    r.screenTransform();
    const amb = this.stage.ambientNight || this.stage.ambient;
    g.lighting.render(ctx, cam, amb);
    r.worldTransform();
    ctx.globalCompositeOperation = 'lighter';
    this.bg.drawEmissive(ctx, cam, this.t);
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.fireflies) {
      const k = (Math.sin(this.t * 2 + f.p) + 1) / 2;
      ctx.globalAlpha = 0.3 + k * 0.6;
      const x = cam.x + f.x + Math.sin(this.t * 0.7 + f.p) * 30, y = cam.y + f.y + Math.cos(this.t * 0.5 + f.p) * 20;
      blit(ctx, glowSprite('#ffe27a'), x - 6, y - 6, 12, 12);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    this.particles.draw(ctx, cam, true);
    this.weather.drawOverlay(ctx, cam, r);
    r.drawVignette(0.85);
    r.post.setGrade(this.stage.terrain);
    r.post.aberr = 0;
  }
}
