import { blit } from '../render/atlas.js';
import { TAU, clamp, angleDiff, angleTo } from '../core/math.js';
import { glowSprite } from '../render/glow.js';
import { telegraphSprite, discSprite, poolSprite, softRing } from '../render/fxSprites.js';

// Telegraphed danger: warning shapes that fill up and then resolve into an effect, expanding
// shockwaves and lingering pools that hurt the player.
//
// Telegraph shapes (all red by default, so "red on the ground" always means "get out"):
//   circle  disc; may follow a creature, or track the captain for a while before locking in place
//   line    rectangle from an origin; may follow its caster and keep aiming at the captain before locking
//   cone    wedge in front of a caster (breath, cleave, broadside)
//   ring    annulus: the danger is the band, the middle is safe (or the outside)
// When a telegraph resolves it leaves a brief bright flash of its own shape so the hit reads.
export const DANGER = '#ff3a3a';
const SQ = 0.85;            // ground perspective: circles, rings and cones are drawn (and tested) squashed vertically
const MOB_TELEGRAPHS = 7;   // regular creatures share this many live warnings, so a crowd never paints the whole screen

/** True when a circle of radius pr at (px, py) overlaps a telegraph's shape. */
export function shapeHits(h, px, py, pr = 0) {
  const dx = px - h.x;
  switch (h.type) {
    case 'circle': { const dy = (py - h.y) / SQ; return dx * dx + dy * dy < (h.r + pr) ** 2; }
    case 'line': {
      const c = Math.cos(h.angle), s = Math.sin(h.angle), dy = py - h.y;
      const along = dx * c + dy * s, across = -dx * s + dy * c;
      return along > -pr && along < h.length + pr && Math.abs(across) < h.width / 2 + pr;
    }
    case 'cone': {
      const dy = (py - h.y) / SQ, d = Math.hypot(dx, dy);
      if (d > h.r + pr) return false;
      if (d < pr + 8) return true;
      return Math.abs(angleDiff(h.angle, Math.atan2(dy, dx))) < h.spread / 2 + Math.atan2(pr, d);
    }
    case 'ring': { const dy = (py - h.y) / SQ, d = Math.hypot(dx, dy); return d > h.inner - pr && d < h.outer + pr; }
  }
  return false;
}

/** Damage + effects along a resolved line telegraph (crossfire lanes, fissures, broadsides). */
export function lanePayload(w, h, damage, palette = ['#fff2b0', '#ffb04a', '#ff5a1a'], pools = false) {
  const c = Math.cos(h.angle), s = Math.sin(h.angle), n = Math.max(3, Math.round(h.length / 170));
  w.fx.beam(h.x, h.y, h.x + c * h.length, h.y + s * h.length, palette[1], h.width * 0.5, 0.25);
  for (let i = 0; i < n; i++) {
    const d = ((i + 0.5) / n) * h.length;
    if (!w.camera.inView(h.x + c * d, h.y + s * d, 60)) continue;
    w.fx.explosion(h.x + c * d, h.y + s * d, h.width * 0.75, palette, { noDecal: i % 2 === 1, noSmoke: true });
    if (pools && Math.random() < 0.35) w.hazards.pool(h.x + c * d, h.y + s * d, 36, 3.5, damage * 0.5);
  }
  w.shake(0.12); w.audio.play('explosion', { volume: 0.4 });
  if (w.hazards.playerIn(h)) {
    const p = w.player, along = (p.x - h.x) * c + (p.y - h.y) * s;
    w.damagePlayer(damage, { x: h.x + c * along, y: h.y + s * along, type: 'lane' });
  }
}

export class HazardSystem {
  constructor(world) {
    this.world = world;
    this.list = [];
  }

  clear() { this.list.length = 0; }

  _add(h, o) {
    h.t = 0; h.dead = false;
    h.color = o.color || DANGER;
    h.follow = o.follow || null;
    h.dy = o.dy || 0;
    h.mob = !!o.mob;               // cast by a regular creature: cancelled if it dies, counts toward the shared cap
    h.friendly = !!o.friendly;     // the captain's own (ability) markers
    this.list.push(h);
    return h;
  }

  /** o: color, follow (entity), track (entity the marker chases until lockAt of the delay), lockAt, mob, friendly. */
  telegraphCircle(x, y, r, delay, onTrigger, o = {}) {
    return this._add({ type: 'circle', x, y, r, delay, onTrigger, track: o.track || null, lockAt: o.lockAt ?? 0.6 }, o);
  }

  /** o: color, aim (entity to keep pointing at until lockAt), lockAt, thin (sniper sight), mob, dy (origin offset from follow). */
  telegraphLine(x, y, angle, length, width, delay, onTrigger, follow = null, o = {}) {
    return this._add({ type: 'line', x, y, angle, length, width, delay, onTrigger, aim: o.aim || null, lockAt: o.lockAt ?? 0.7, thin: !!o.thin }, { ...o, follow });
  }

  /** Wedge of half-angle spread/2 and radius r pointing along angle. */
  telegraphCone(x, y, angle, r, spread, delay, onTrigger, o = {}) {
    return this._add({ type: 'cone', x, y, angle, r, spread, delay, onTrigger }, o);
  }

  /** Band between inner and outer radius. */
  telegraphRing(x, y, inner, outer, delay, onTrigger, o = {}) {
    return this._add({ type: 'ring', x, y, inner, outer, r: outer, delay, onTrigger }, o);
  }

  /** Expanding ring that damages the player once when its edge passes over them. */
  shockwave(x, y, maxR, speed, damage, color = '#ffb060') {
    this.list.push({ type: 'wave', x, y, r: 10, maxR, speed, damage, color, hit: false, dead: false });
  }

  /** Lingering ground pool (lava, ink) that damages the player while inside. */
  pool(x, y, r, life, dps, color = '#ff6a1a') {
    this.list.push({ type: 'pool', x, y, r, life, max: life, dps, color, tick: 0, dead: false, t: 0 });
  }

  /** Does the captain stand in this telegraph? (Use inside onTrigger.) */
  playerIn(h) { const p = this.world.player; return shapeHits(h, p.x, p.y, p.radius * 0.8); }

  /** Is (x, y) inside any pending hostile telegraph or pool? (the test bot dodges with this) */
  dangerAt(x, y, r = 0) {
    for (const h of this.list) {
      if (h.dead || h.friendly || h.type === 'wave' || h.type === 'flash') continue;
      if (h.type === 'pool') { if (Math.hypot(x - h.x, y - h.y) < h.r + r) return true; continue; }
      if (shapeHits(h, x, y, r)) return true;
    }
    return false;
  }

  /** Regular creatures ask before starting a telegraphed attack. */
  mobCanAttack() {
    let n = 0;
    for (const h of this.list) if (h.mob && !h.dead && ++n >= MOB_TELEGRAPHS) return false;
    return true;
  }

  update(dt) {
    const w = this.world, p = w.player;
    const flashes = [];
    for (const h of this.list) {
      if (h.type === 'circle' || h.type === 'line' || h.type === 'cone' || h.type === 'ring') {
        h.t += dt;
        if (h.follow) {
          if (h.follow.dead) { if (h.mob) { h.dead = true; continue; } h.follow = null; }
          else { h.x = h.follow.x; h.y = h.follow.y + h.dy; }
        }
        const locked = h.t >= h.delay * h.lockAt;
        if (h.track && !locked) { const k = Math.min(1, dt * 7); h.x += (h.track.x - h.x) * k; h.y += (h.track.y - h.y) * k; }
        if (h.aim && !locked) h.angle = angleTo(h.x, h.y, h.aim.x, h.aim.y);
        if (h.t >= h.delay) {
          h.dead = true;
          if (!h.friendly) flashes.push({ ...h, type: 'flash', shape: h.type, life: 0.22, dead: false, follow: null, mob: false });
          h.onTrigger?.(h);
        }
      } else if (h.type === 'flash') {
        h.life -= dt;
        if (h.life <= 0) h.dead = true;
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
    for (const f of flashes) this.list.push(f);
  }

  /** Builds the path of a shape (in world space; the caller fills / strokes it). k scales the radial extent. */
  _path(ctx, h, type, k = 1) {
    ctx.beginPath();
    if (type === 'circle') ctx.ellipse(h.x, h.y, Math.max(0.1, h.r * k), Math.max(0.1, h.r * k * SQ), 0, 0, TAU);
    else if (type === 'line') {
      const c = Math.cos(h.angle), s = Math.sin(h.angle), L = h.length * k, hw = h.width / 2;
      ctx.moveTo(h.x - s * hw, h.y + c * hw); ctx.lineTo(h.x + c * L - s * hw, h.y + s * L + c * hw);
      ctx.lineTo(h.x + c * L + s * hw, h.y + s * L - c * hw); ctx.lineTo(h.x + s * hw, h.y - c * hw); ctx.closePath();
    } else if (type === 'cone') {
      const r = Math.max(0.1, h.r * k), a0 = h.angle - h.spread / 2, a1 = h.angle + h.spread / 2, n = 18;
      ctx.moveTo(h.x, h.y);
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); ctx.lineTo(h.x + Math.cos(a) * r, h.y + Math.sin(a) * r * SQ); }
      ctx.closePath();
    } else if (type === 'ring') {
      const outer = h.inner + (h.outer - h.inner) * k;
      ctx.ellipse(h.x, h.y, outer, outer * SQ, 0, 0, TAU);
      ctx.moveTo(h.x + h.inner, h.y);   // separate sub-path, wound the other way: the hole
      ctx.ellipse(h.x, h.y, h.inner, h.inner * SQ, 0, TAU, 0, true);
    }
  }

  drawGround(ctx, t) {
    const pulse = 0.75 + Math.sin(t * 18) * 0.2;
    ctx.lineJoin = 'round';
    for (const h of this.list) {
      const type = h.type;
      if (type === 'circle') {
        const k = clamp(h.t / h.delay, 0, 1);
        ctx.globalAlpha = pulse;
        blit(ctx, telegraphSprite(h.color), h.x - h.r, h.y - h.r * SQ, h.r * 2, h.r * 2 * SQ);
        ctx.globalAlpha = 0.3 + k * 0.3;
        blit(ctx, discSprite(h.color), h.x - h.r * k, h.y - h.r * k * SQ, h.r * k * 2, h.r * k * 2 * SQ);
        if (h.track) {   // a hunting marker: crosshair ticks, which stop turning once it locks
          const locked = h.t >= h.delay * h.lockAt, spin = locked ? 0 : t * 4;
          ctx.globalAlpha = locked ? 0.95 : 0.7;
          ctx.strokeStyle = h.color; ctx.lineWidth = 3;
          ctx.beginPath();
          for (let i = 0; i < 4; i++) {
            const a = spin + (i * TAU) / 4, c = Math.cos(a), s = Math.sin(a);
            ctx.moveTo(h.x + c * h.r * 0.55, h.y + s * h.r * 0.55 * SQ); ctx.lineTo(h.x + c * h.r * 1.18, h.y + s * h.r * 1.18 * SQ);
          }
          ctx.stroke();
        }
      } else if (type === 'line' || type === 'cone' || type === 'ring') {
        const k = clamp(h.t / h.delay, 0, 1);
        ctx.fillStyle = h.color; ctx.strokeStyle = h.color;
        if (type === 'line' && h.thin) {   // sniper sight: a faint lane with a hot centre line
          const c = Math.cos(h.angle), s = Math.sin(h.angle);
          ctx.globalAlpha = 0.14 + k * 0.12;
          this._path(ctx, h, 'line'); ctx.fill();
          ctx.globalAlpha = (0.45 + k * 0.5) * (h.t >= h.delay * h.lockAt ? 1 : pulse);
          ctx.lineWidth = 2 + k * 1.5;
          ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.x + c * h.length, h.y + s * h.length); ctx.stroke();
          continue;
        }
        ctx.globalAlpha = 0.16 + k * 0.1;
        this._path(ctx, h, type); ctx.fill();
        ctx.globalAlpha = 0.38 + k * 0.32;
        this._path(ctx, h, type, k); ctx.fill();
        ctx.globalAlpha = 0.55 * pulse + 0.25 * k;
        ctx.lineWidth = 2;
        this._path(ctx, h, type); ctx.stroke();
      } else if (type === 'pool') {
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
        blit(ctx, softRing(h.color), h.x - rr, h.y - rr * SQ, rr * 2, rr * 2 * SQ);
      } else if (h.type === 'pool') {
        const fade = Math.min(1, h.life / 0.6);
        ctx.globalAlpha = 0.45 * fade;
        blit(ctx, glowSprite(h.color), h.x - h.r * 1.3, h.y - h.r * 1.1, h.r * 2.6, h.r * 2.2);
      } else if (h.type === 'flash') {   // the telegraph snaps: a brief hot fill of its own shape
        ctx.globalAlpha = (h.life / 0.22) * 0.5;
        ctx.fillStyle = h.color === DANGER ? '#ff6a4a' : h.color;
        this._path(ctx, h, h.shape); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  addLights(lighting) {
    for (const h of this.list) {
      if (h.type === 'pool') lighting.add(h.x, h.y, h.r * 2.5, h.color, 0.7);
      else if (h.type === 'circle' || h.type === 'ring') lighting.add(h.x, h.y, h.r * 1.6, h.color, 0.35);
      else if (h.type === 'cone') lighting.add(h.x + Math.cos(h.angle) * h.r * 0.5, h.y + Math.sin(h.angle) * h.r * 0.5, h.r, h.color, 0.35);
      else if (h.type === 'line' && !h.thin) lighting.add(h.x + Math.cos(h.angle) * h.length * 0.5, h.y + Math.sin(h.angle) * h.length * 0.5, Math.min(260, h.length * 0.5), h.color, 0.25);
    }
  }
}
