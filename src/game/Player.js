import { blit } from '../render/atlas.js';
import { CONFIG, xpForLevel } from '../config.js';
import { TAU, clamp, damp, rand } from '../core/math.js';
import { BASE_STATS, addStats, clampStats } from './stats.js';
import { ABILITIES } from '../data/abilities.js';
import { drawHeroArm, IDLE_PERIOD } from '../render/characterArt.js';
import { HeroSprite, RUN_FRAMES, IDLE_FRAMES } from '../render/heroSprite.js';
import { getShadowSprite, glowSprite } from '../render/glow.js';
import { ringSprite, groundRingSprite } from '../render/fxSprites.js';

const DASH_SPEED = 680, DASH_TIME = 0.17;
// The hero's body comes from a cache of baked pose frames (render/heroSprite.js) wrapped in a bold
// comic ink contour; the weapon arm is drawn live on top so aiming, slashes and twirls stay smooth.
const BODY = 128, BODY_OY = 0.59, HERO_SCALE = 1.28, OUTLINE = 1.5;
// animation clip lengths (seconds)
const CAST_DUR = 0.7, FIDGET_DUR = 1.35, BLINK_DUR = 0.13, TURN_DUR = 0.12, LAND_DUR = 0.14;
const ATK_DUR = { pistol: 0.26, blunderbuss: 0.34, lantern: 0.38, orb: 0.4, hook: 0.34, cutlass: 0.34, sabre: 0.32, spectralCutlass: 0.34 };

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
    // animation state (advanced by the simulation, so it pauses with the game)
    this.anim = { idleT: Math.random() * IDLE_PERIOD, blinkT: 0, nextBlink: 1.5 + Math.random() * 2, atkT: 0, atkDur: 0.3,
      castT: 0, fidT: 0, idleFor: 0, nextFidget: 4 + Math.random() * 3, turnT: 0, landT: 0, wasDashing: false };
    this.sprite = new HeroSprite(this.look, { box: BODY, oy: BODY_OY, scale: HERO_SCALE, outline: OUTLINE });
    const r = world.renderer;
    if (r) this.sprite.setResolution(r.camera.baseZoom * r.dpr);
    // bake the common poses now (behind the loading veil) instead of during the first seconds of play
    const warm = [];
    for (let f = 0; f < IDLE_FRAMES; f++) warm.push(['i' + f, { idle: ((f + 0.5) / IDLE_FRAMES) * TAU, expr: '' }]);
    for (let f = 0; f < RUN_FRAMES; f++) warm.push(['r' + f, { moving: true, walk: ((f + 0.5) / RUN_FRAMES) * TAU, expr: '' }]);
    try { this.sprite.prewarm(warm); } catch (err) { console.warn(err); }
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
      this.anim.fidT = 0;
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
    if (Math.abs(fx) > 0.1) { const nf = fx > 0 ? 1 : -1; if (nf !== this.facing) this.anim.turnT = TURN_DUR; this.facing = nf; }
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
      if (ab.ready) { ab.charge = 0; ab.ready = false; w.activateAbility(); this.anim.castT = CAST_DUR; this.anim.fidT = 0; }
      else w.audio.play('uiDeny', { volume: 0.4 });
    }

    for (const wpn of this.weapons) wpn.update(dt);
    this._animate(dt);
  }

  /** Advances blinks, idle flourishes, turn and landing squash. */
  _animate(dt) {
    const A = this.anim, busy = this.moving || this.isDashing || A.atkT > 0 || A.castT > 0 || this.hurtFlash > 0.3;
    A.idleT += dt;
    A.nextBlink -= dt;
    if (A.nextBlink <= 0) { A.blinkT = BLINK_DUR; A.nextBlink = Math.random() < 0.2 ? 0.25 : 2.2 + Math.random() * 3.2; }   // sometimes a double blink
    A.blinkT = Math.max(0, A.blinkT - dt);
    A.atkT = Math.max(0, A.atkT - dt);
    A.castT = Math.max(0, A.castT - dt);
    A.turnT = Math.max(0, A.turnT - dt);
    A.landT = Math.max(0, A.landT - dt);
    if (A.wasDashing && !this.isDashing) A.landT = LAND_DUR;
    A.wasDashing = this.isDashing;
    if (A.fidT > 0) { A.fidT = busy ? 0 : Math.max(0, A.fidT - dt); }
    else if (busy) A.idleFor = 0;
    else if ((A.idleFor += dt) > A.nextFidget) { A.fidT = FIDGET_DUR; A.idleFor = 0; A.nextFidget = 5 + Math.random() * 5; }
  }

  /** Called by weapons when they fire: the signature weapon (slot 0) drives the attack animation. */
  onWeaponFire(wpn) {
    if (wpn !== this.weapons[0] || this.dead) return;
    const A = this.anim;
    if (A.atkT > 0 && A.atkT > A.atkDur * 0.45) return;    // let most of a swing play out
    A.atkDur = ATK_DUR[this.sprite && this._weaponKind()] || 0.32;
    A.atkT = A.atkDur; A.fidT = 0;
  }

  _weaponKind() {
    const L = this.look;
    if (L.weapon) return L.weapon;
    if (L.accessory === 'hookHand') return 'hook';
    if (L.hat === 'hood' && L.glow) return 'lantern';
    if (L.accessory === 'powderBelt') return 'blunderbuss';
    return L.accessory === 'longcoat' ? 'pistol' : 'cutlass';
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
  /** Pose key + body pose (cached sprite frame) + live weapon-arm motion for this frame. */
  _pose() {
    const A = this.anim, dash = this.isDashing, moving = this.moving || dash;
    let key, body;
    if (dash) {
      const f = this.dash.time > DASH_TIME * 0.5 ? 0 : 1;
      key = 'd' + f; body = { moving: true, dash: 1, walk: 1.25 + f * 0.55, expr: 'shout' };
    } else if (this.hurtFlash > 0.5) {
      const f = this.hurtFlash > 0.78 ? 0 : 1;
      key = 'h' + f; body = { idle: 0, flinch: f ? 0.55 : 1, hurt: f ? 0.3 : 0.6, expr: 'hurt' };
    } else if (A.castT > 0) {
      const f = A.castT > CAST_DUR * 0.82 ? 0 : 1;
      key = 'c' + f; body = { idle: 0, cast: f ? 1 : 0.5, expr: 'shout' };
    } else {
      const expr = A.blinkT > 0 ? 'blink' : A.fidT > 0 ? 'grin' : '';
      if (moving) {
        const f = Math.floor((((this.walk / TAU) % 1) + 1) % 1 * RUN_FRAMES) % RUN_FRAMES;
        key = 'r' + f + expr; body = { moving: true, walk: ((f + 0.5) / RUN_FRAMES) * TAU, expr };
      } else {
        const f = Math.floor(((A.idleT / IDLE_PERIOD) % 1) * IDLE_FRAMES) % IDLE_FRAMES;
        key = 'i' + f + expr; body = { idle: ((f + 0.5) / IDLE_FRAMES) * TAU, expr };
      }
    }
    const arm = {
      aim: Math.atan2(this.aimDir.y, Math.abs(this.aimDir.x)),
      atk: A.atkT > 0 ? 1 - A.atkT / A.atkDur : 0,
      fidget: A.fidT > 0 ? 1 - A.fidT / FIDGET_DUR : 0,
      castArm: A.castT > 0 ? 1 - A.castT / CAST_DUR : 0,
      ta: this.t,
    };
    return { key, body, arm };
  }

  /** Whole-sprite squash, stretch and nudges layered over the cached frames (smooth at any frame rate). */
  _motionFx() {
    const A = this.anim;
    let sx = 1, sy = 1, dx = 0;
    if (A.turnT > 0) { const k = A.turnT / TURN_DUR; sx *= 1 - 0.28 * k; sy *= 1 + 0.06 * k; }
    if (this.isDashing) { sx *= 1.1; sy *= 0.93; }
    if (A.landT > 0) { const k = Math.sin((A.landT / LAND_DUR) * Math.PI); sx *= 1 + 0.08 * k; sy *= 1 - 0.09 * k; }
    if (A.atkT > 0 && this._weaponKind() !== 'pistol' && this._weaponKind() !== 'blunderbuss') { const k = 1 - A.atkT / A.atkDur; if (k > 0.24 && k < 0.6) dx += Math.sin(((k - 0.24) / 0.36) * Math.PI) * 2.2; }
    if (this.hurtFlash > 0.4) dx += Math.sin(this.t * 70) * 1.6 * this.hurtFlash;
    if (A.castT > 0) { const k = 1 - A.castT / CAST_DUR; const e = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.6) / 0.4); sy *= 1 + 0.06 * e; sx *= 1 - 0.03 * e; }
    return { sx, sy, dx };
  }

  /** Expression and pose hints for the HUD portrait. */
  portraitAnim() {
    const A = this.anim;
    const expr = this.hurtFlash > 0.35 ? 'hurt' : this.isDashing || A.castT > 0 ? 'shout' : A.blinkT > 0 ? 'blink' : A.fidT > 0 ? 'grin' : '';
    return { expr, hurt: this.hurtFlash > 0.35 ? this.hurtFlash * 0.5 : 0, flinch: this.hurtFlash > 0.35 ? this.hurtFlash : 0, cast: A.castT > 0 ? 1 : 0 };
  }

  draw(ctx) {
    const r = this.world.renderer;
    if (r) this.sprite.setResolution(r.camera.baseZoom * r.dpr);
    const pose = this._pose();
    this.sprite.beginFrame(1);
    this._frame = this.sprite.get(pose.key, pose.body);
    // standing in water: sink in and cut the body off at the waterline
    const sink = this.wade > 0 ? Math.min(0.5, this.wade * 0.22 + (this.wade > 1 ? 0.18 : 0)) * 36 * HERO_SCALE : 0;
    this._sink = sink;
    const footY = this.y + 18 * HERO_SCALE;
    // heroic tactical ground ring + aim chevron so the captain is ALWAYS unmistakable in chaos
    const ringCol = this.isDashing ? '#62f2ff' : (this.look.glow || '#5ce6ff');
    const pulse = 1 + Math.sin(this.t * 4.5) * 0.04;
    const rw = 44 * pulse, rh = 20 * pulse;
    ctx.globalAlpha = 0.85 * (1 - Math.min(0.5, sink / 18));
    blit(ctx, groundRingSprite(ringCol, '#fff8d8'), this.x - rw / 2, footY - rh / 2 - 1, rw, rh);
    // crisp directional aim pip on the ground ring
    const aimA = Math.atan2(this.aimDir.y, this.aimDir.x);
    const px = this.x + Math.cos(aimA) * (rw * 0.56), py = footY - 1 + Math.sin(aimA) * (rh * 0.56);
    ctx.save();
    ctx.translate(px, py); ctx.rotate(aimA);
    ctx.fillStyle = '#fff8dc'; ctx.strokeStyle = '#0b0710'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-3, -4); ctx.lineTo(-1, 0); ctx.lineTo(-3, 4); ctx.closePath();
    ctx.stroke(); ctx.fill();
    ctx.restore();
    // dash spectral afterimages (luminous cyan ghost echoes)
    for (const tr of this.dash.trail) {
      const a = tr.life / 0.25;
      ctx.globalAlpha = a * 0.55;
      ctx.globalCompositeOperation = 'lighter';
      this._blitBody(ctx, tr.x, tr.y, tr.facing, null);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
    // rich dark ground shadow
    const sh = getShadowSprite();
    ctx.globalAlpha = 1 - Math.min(1, sink / 12);
    if (ctx.globalAlpha > 0.02) blit(ctx, sh, this.x - 22, footY - 8, 44, 15);
    ctx.globalAlpha = 1;
    // invulnerability blink
    let alpha = 1;
    if (this.iframes > 0 && !this.isDashing && this.hurtFlash > 0.05) alpha = Math.sin(this.t * 50) > 0 ? 0.55 : 1;
    if (this.invuln > 0) alpha = 0.65 + Math.sin(this.t * 10) * 0.15;
    ctx.globalAlpha = alpha;
    this._blitBody(ctx, this.x, this.y, this.facing, pose.arm);
    if (sink > 0) {
      const fluid = this.world.terrain.def.fluid;
      ctx.globalAlpha = 0.5 + Math.sin(this.t * 4) * 0.1;
      blit(ctx, ringSprite(fluid === 'water' ? '#d8ece8' : '#6c7c60', 6), this.x - 19, footY - 6, 38, 12);
    }
    ctx.globalAlpha = 1;
  }

  /** Draws the cached body frame (and, with arm motion given, the live weapon arm) at x, y. */
  _blitBody(ctx, x, y, facing, arm) {
    const frame = this._frame;
    if (!frame) return;
    const m = ctx.getTransform();
    const fx = arm ? this._motionFx() : null;
    const foot = 18 * HERO_SCALE;
    ctx.translate(x + (fx ? fx.dx * facing : 0), y + foot);
    ctx.scale(facing * (fx ? fx.sx : 1), fx ? fx.sy : 1);
    ctx.translate(0, -foot);
    const sink = this._sink || 0, img = frame.img;
    if (sink > 0) {
      const visH = BODY * BODY_OY + foot - sink;
      ctx.drawImage(img, 0, 0, img.width, img.height * (visH / BODY), -BODY / 2, -BODY * BODY_OY, BODY, visH);
    } else ctx.drawImage(img, -BODY / 2, -BODY * BODY_OY, BODY, BODY);
    if (arm) {
      ctx.save();
      if (sink > 0) { ctx.beginPath(); ctx.rect(-BODY, -BODY, BODY * 2, BODY + foot - sink); ctx.clip(); }
      ctx.scale(HERO_SCALE, HERO_SCALE);
      try { drawHeroArm(ctx, this.look, Object.assign({}, frame.anim, arm), OUTLINE / HERO_SCALE); } catch (err) { /* keep the body */ }
      ctx.restore();
    }
    ctx.setTransform(m);
  }

  drawEmissive(ctx) {
    const footY = this.y + 18 * HERO_SCALE;
    const gc = this.look.glow || '#5ce6ff';
    ctx.globalCompositeOperation = 'lighter';
    // warm lantern + heroic aura glow around captain so they pop in every biome
    ctx.globalAlpha = this.isDashing ? 0.42 : 0.18 + Math.sin(this.t * 3.5) * 0.04;
    blit(ctx, glowSprite(gc), this.x - 44, this.y - 44, 88, 88);
    // luminous spectral stride glow when dashing or moving fast
    if (this.isDashing) {
      ctx.globalAlpha = 0.52;
      blit(ctx, glowSprite('#54f0ff'), this.x - 34, footY - 26, 68, 52);
    }
    if (this.invuln > 0) {
      ctx.globalAlpha = 0.55;
      blit(ctx, glowSprite('#7dffd8'), this.x - 66, this.y - 66, 132, 132);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  drawHealthBar(ctx) {
    const w = 44, h = 6, x = this.x - w / 2, y = this.y + 30;
    const k = clamp(this.hp / this.stats.maxHp, 0, 1);
    ctx.fillStyle = '#09070d';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#241418';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = k > 0.55 ? '#52e068' : k > 0.28 ? '#f0a832' : '#ff3838';
    ctx.fillRect(x, y, w * k, h);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x, y, w * k, 2);
    if (this.dash.cd > 0) {
      const dk = 1 - this.dash.cd / this.stats.dashCooldown;
      ctx.fillStyle = '#09070d';
      ctx.fillRect(x - 1, y + h + 2, w + 2, 3.5);
      ctx.fillStyle = '#5eeeff';
      ctx.fillRect(x, y + h + 2.8, w * dk, 2);
    }
  }
}
