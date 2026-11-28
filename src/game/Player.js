import { blit } from '../render/atlas.js';
import { CONFIG, xpForLevel } from '../config.js';
import { TAU, clamp, damp, rand } from '../core/math.js';
import { BASE_STATS, addStats, clampStats } from './stats.js';
import { ABILITIES } from '../data/abilities.js';
import { drawCharacter } from '../render/characterArt.js';
import { getShadowSprite, glowSprite } from '../render/glow.js';
import { ringSprite } from '../render/fxSprites.js';

const DASH_SPEED = 680, DASH_TIME = 0.17;
// The hero is drawn live (lots of vector paths) into a small software canvas, then blitted as one image.
const BODY = 100, BODY_RES = 2, BODY_OY = 0.58;

export class Player {
  constructor(world, charDef, metaMods) {
    this.world = world;
    this.char = charDef;
    this.look = charDef.look;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.radius = 13;
    this.metaMods = metaMods;
    this.weapons = [];
    this.passives = [];      // { def, level }
    this.buffs = [];         // { id, mods, time, max, label, icon }
    this.stats = {};
    this.recompute(true);
    this.hp = this.stats.maxHp;
    this.level = 1; this.xp = 0; this.xpNext = xpForLevel(1);
    this.iframes = 1.0; this.hurtFlash = 0; this.invuln = 0;
    this.facing = 1;
    this.moveDir = { x: 1, y: 0 }; this.aimDir = { x: 1, y: 0 }; this.aiming = false;
    this.walk = 0; this.moving = false; this.t = 0;
    this.dash = { cd: 0, time: 0, dx: 1, dy: 0, trail: [] };
    this.ability = { def: ABILITIES[charDef.ability], charge: 0, ready: false };
    this.revivals = this.stats.revival;
    this.rerolls = this.stats.rerolls; this.skips = this.stats.skips; this.banishes = this.stats.banishes;
    this.dead = false;
    this.ghostAlpha = 1;
    this.wade = 0; this.splashT = 0;
    this.body = document.createElement('canvas');
    this.body.width = this.body.height = BODY * BODY_RES;
    this.bodyCtx = this.body.getContext('2d', { willReadFrequently: true });
  }

  recompute(initial = false) {
    const prevMax = this.stats.maxHp;
    const s = { ...BASE_STATS };
    addStats(s, this.char.stats);
    addStats(s, this.metaMods);
    for (const p of this.passives) addStats(s, p.def.per, p.level);
    for (const b of this.buffs) addStats(s, b.mods);
    clampStats(s);
    this.stats = s;
    if (!initial && prevMax && s.maxHp > prevMax) this.hp += s.maxHp - prevMax;
    if (this.hp > s.maxHp) this.hp = s.maxHp;
  }

  addBuff(id, mods, time, label, icon) {
    const existing = this.buffs.find((b) => b.id === id);
    if (existing) { existing.time = Math.max(existing.time, time); existing.max = existing.time; }
    else this.buffs.push({ id, mods, time, max: time, label, icon });
    this.recompute();
  }

  get magnetRadius() { return CONFIG.BASE_MAGNET * this.stats.magnet; }
  get isDashing() { return this.dash.time > 0; }
  get invulnerable() { return this.iframes > 0 || this.invuln > 0 || this.isDashing; }

  update(dt, input, screenPos) {
    const w = this.world;
    this.t += dt;
    // --- buffs
    let changed = false;
    for (const b of this.buffs) { b.time -= dt; if (b.time <= 0) changed = true; }
    if (changed) { this.buffs = this.buffs.filter((b) => b.time > 0); this.recompute(); }

    // --- input
    const mv = input.getMove(screenPos.x, screenPos.y);
    const mlen = Math.hypot(mv.x, mv.y);
    this.moving = mlen > 0.05;
    if (this.moving) { this.moveDir.x = mv.x / mlen; this.moveDir.y = mv.y / mlen; }
    const aim = input.getAim(screenPos.x, screenPos.y);
    this.aiming = !!aim;
    if (aim) { this.aimDir.x = aim.x; this.aimDir.y = aim.y; }
    else if (this.moving) { this.aimDir.x = this.moveDir.x; this.aimDir.y = this.moveDir.y; }

    // --- dash
    this.dash.cd = Math.max(0, this.dash.cd - dt);
    if (input.consume('dash') && this.dash.cd <= 0 && !this.dead) {
      const d = this.moving ? this.moveDir : this.aimDir;
      this.dash.dx = d.x; this.dash.dy = d.y;
      this.dash.time = DASH_TIME;
      this.dash.cd = this.stats.dashCooldown;
      this.iframes = Math.max(this.iframes, DASH_TIME + 0.12);
      w.audio.play('dash');
      w.fx.dust(this.x, this.y + 14, 6);
      w.fx.ring(this.x, this.y, 50, '#bfefff', 3, 0.25);
      w.stats.dashes++;
    }

    const T = w.terrain;
    const wadeSlow = this.wade > 0 ? 1 - (1 - T.def.slow) * Math.min(1, this.wade * 2) : 1;
    const speed = CONFIG.PLAYER_BASE_SPEED * this.stats.moveSpeed * wadeSlow;
    if (this.dash.time > 0) {
      this.dash.time -= dt;
      this.vx = this.dash.dx * DASH_SPEED; this.vy = this.dash.dy * DASH_SPEED;
      this.dash.trail.push({ x: this.x, y: this.y, life: 0.25, facing: this.facing, walk: this.walk });
      if (Math.random() < 0.6) w.particles.spawn({ x: this.x + rand(-6, 6), y: this.y + rand(-10, 14), vx: -this.vx * 0.1, vy: -this.vy * 0.1, type: 'glow', color: '#9fe8ff', size: 6, size2: 1, life: 0.3 });
    } else {
      const tx = mv.x * speed, ty = mv.y * speed;
      this.vx = damp(this.vx, tx, 16, dt);
      this.vy = damp(this.vy, ty, 16, dt);
    }
    for (const tr of this.dash.trail) tr.life -= dt;
    this.dash.trail = this.dash.trail.filter((tr) => tr.life > 0);

    this.x += this.vx * dt; this.y += this.vy * dt;
    const hit = T.collide(this, this.radius * 0.85, 'walk');
    if (hit.hit && this.isDashing) { const dn = this.dash.dx * hit.nx + this.dash.dy * hit.ny; if (dn < 0) { this.dash.dx -= hit.nx * dn; this.dash.dy -= hit.ny * dn; } }
    this.wade = T.depth(this.x, this.y);
    if (this.wade > 0.05 && (this.moving || this.isDashing)) {
      this.splashT -= dt * (this.isDashing ? 3 : 1);
      if (this.splashT <= 0) {
        this.splashT = 0.22;
        w.fx.wade(this.x, this.y + 14, Math.min(1, this.wade), T.def.fluid);
        w.audio.play('wade', { volume: 0.35 + Math.min(0.4, this.wade * 0.4) });
      }
    }
    if (this.moving || this.isDashing) this.walk += dt * (6 + Math.hypot(this.vx, this.vy) * 0.035);
    const fx = Math.abs(this.aimDir.x) > 0.15 ? this.aimDir.x : this.vx;
    if (Math.abs(fx) > 0.1) this.facing = fx > 0 ? 1 : -1;
    if (this.moving && this.wade <= 0 && Math.random() < dt * 6 && !this.char.look.ghost) w.fx.dust(this.x - this.facing * 4, this.y + 17, 1);

    // --- timers & regen
    this.iframes = Math.max(0, this.iframes - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 3);
    if (this.stats.recovery > 0 && this.hp < this.stats.maxHp) this.heal(this.stats.recovery * dt, true);

    // --- ability
    const ab = this.ability;
    ab.charge = Math.min(ab.def.charge, ab.charge + dt * 0.6 * this.stats.abilityCharge);
    const wasReady = ab.ready;
    ab.ready = ab.charge >= ab.def.charge;
    if (ab.ready && !wasReady) { w.audio.play('combo', { pitch: 1.4 }); w.fx.ring(this.x, this.y, 60, '#ffe27a', 3, 0.4); }
    if (input.consume('ability')) {
      if (ab.ready) { ab.charge = 0; ab.ready = false; w.activateAbility(); }
      else w.audio.play('uiDeny', { volume: 0.4 });
    }

    for (const wpn of this.weapons) wpn.update(dt);
  }

  gainCharge(n) { this.ability.charge = Math.min(this.ability.def.charge, this.ability.charge + n * this.stats.abilityCharge); }

  addXp(amount) {
    this.xp += amount;
    let n = 0;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level++;
      this.xpNext = xpForLevel(this.level);
      n++;
    }
    return n;
  }

  heal(amount, silent = false) {
    const before = this.hp;
    this.hp = Math.min(this.stats.maxHp, this.hp + amount);
    const healed = this.hp - before;
    if (!silent && healed >= 1) {
      this.world.texts.add(this.x, this.y - 30, '+' + Math.round(healed), { color: '#7dff8a', size: 16, always: true });
      this.world.fx.heal(this.x, this.y);
    }
    this.world.stats.healed += healed;
    return healed;
  }

  // --- rendering ----------------------------------------------------------------------------
  draw(ctx) {
    const anim = { t: this.t, walk: this.walk, moving: this.moving || this.isDashing, hurt: this.hurtFlash, dash: this.isDashing ? 1 : 0, aim: Math.atan2(this.aimDir.y, Math.abs(this.aimDir.x)) };
    this._renderBody(anim);
    // dash afterimages reuse the current body image
    for (const tr of this.dash.trail) {
      ctx.globalAlpha = (tr.life / 0.25) * 0.3;
      this._blitBody(ctx, tr.x, tr.y, tr.facing);
    }
    ctx.globalAlpha = 1;
    // standing in water: sink in and cut the body off at the waterline
    const sink = this.wade > 0 ? Math.min(0.5, this.wade * 0.22 + (this.wade > 1 ? 0.18 : 0)) * 36 : 0;
    this._sink = sink;
    // shadow
    const sh = getShadowSprite();
    ctx.globalAlpha = 1 - Math.min(1, sink / 10);
    if (ctx.globalAlpha > 0.02) blit(ctx, sh, this.x - 17, this.y + 12, 34, 12);
    ctx.globalAlpha = 1;
    // invulnerability blink
    let alpha = 1;
    if (this.iframes > 0 && !this.isDashing && this.hurtFlash > 0.05) alpha = Math.sin(this.t * 50) > 0 ? 0.55 : 1;
    if (this.invuln > 0) alpha = 0.55 + Math.sin(this.t * 10) * 0.15;
    ctx.globalAlpha = alpha;
    this._blitBody(ctx, this.x, this.y, this.facing);
    if (sink > 0) {
      const fluid = this.world.terrain.def.fluid;
      ctx.globalAlpha = 0.45 + Math.sin(this.t * 4) * 0.1;
      blit(ctx, ringSprite(fluid === 'water' ? '#d0dedb' : '#5e6a54', 6), this.x - 16, this.y + 18 - 5, 32, 10);
    }
    ctx.globalAlpha = 1;
  }

  _renderBody(anim) {
    const g = this.bodyCtx, px = BODY * BODY_RES;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, px, px);
    g.setTransform(BODY_RES, 0, 0, BODY_RES, px / 2, px * BODY_OY);
    try { drawCharacter(g, this.look, anim); } catch (err) { this._fallback(g); }
  }

  _blitBody(ctx, x, y, facing) {
    const m = ctx.getTransform();
    ctx.translate(x, y);
    if (facing < 0) ctx.scale(-1, 1);
    const sink = this._sink || 0;
    if (sink > 0) {
      const visH = BODY * BODY_OY + 18 - sink;            // from the top of the box down to the waterline
      ctx.drawImage(this.body, 0, 0, this.body.width, this.body.height * (visH / BODY), -BODY / 2, -BODY * BODY_OY + sink, BODY, visH);
    } else ctx.drawImage(this.body, -BODY / 2, -BODY * BODY_OY, BODY, BODY);
    ctx.setTransform(m);
  }

  _fallback(ctx) {
    ctx.fillStyle = this.char.color; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill();
  }

  drawEmissive(ctx) {
    if (this.look.glow) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + Math.sin(this.t * 3) * 0.06;
      blit(ctx, glowSprite(this.look.glow), this.x - 40, this.y - 46, 80, 80);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    if (this.invuln > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      blit(ctx, glowSprite('#7dffd8'), this.x - 60, this.y - 64, 120, 120);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }

  drawHealthBar(ctx) {
    const w = 38, h = 5, x = this.x - w / 2, y = this.y + 24;
    const k = clamp(this.hp / this.stats.maxHp, 0, 1);
    ctx.fillStyle = 'rgba(10,8,7,0.8)';
    ctx.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
    ctx.fillStyle = k > 0.5 ? '#9a3a30' : k > 0.25 ? '#b0582c' : '#d0402e';
    ctx.fillRect(x, y, w * k, h);
    if (this.dash.cd > 0) {
      const dk = 1 - this.dash.cd / this.stats.dashCooldown;
      ctx.fillStyle = 'rgba(160,200,190,0.8)';
      ctx.fillRect(x, y + h + 2.5, w * dk, 1.8);
    }
  }
}
