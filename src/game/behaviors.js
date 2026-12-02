import { TAU, rand, angleTo } from '../core/math.js';

// Regular enemy AI. Each behaviour sets the enemy's desired velocity (vx, vy) and may perform attacks.
function steer(e, tx, ty, speed) {
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1;
  e.vx = (dx / d) * speed; e.vy = (dy / d) * speed;
  return d;
}

export const BEHAVIORS = {
  chase(e, w) {
    steer(e, w.player.x, w.player.y, e.speed);
  },

  skitter(e, w) {
    const p = w.player;
    const d = steer(e, p.x, p.y, e.speed);
    const s = Math.sin(e.age * 7 + e.id) * 0.7;
    const nx = -(p.y - e.y) / d, ny = (p.x - e.x) / d;
    e.vx += nx * e.speed * s; e.vy += ny * e.speed * s;
  },

  zigzag(e, w) {
    const p = w.player;
    const d = steer(e, p.x, p.y, e.speed);
    const s = Math.sin(e.age * 3 + e.id * 1.7);
    const nx = -(p.y - e.y) / d, ny = (p.x - e.x) / d;
    e.vx += nx * e.speed * s * 0.9; e.vy += ny * e.speed * s * 0.9;
  },

  swarm(e) {
    const st = e.state;
    e.vx = st.dx * e.speed; e.vy = st.dy * e.speed;
  },

  exploder(e, w) {
    const p = w.player;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    e.state.armed = d < 150;
    steer(e, p.x, p.y, e.speed * (e.state.armed ? 1.5 : 1));
  },

  ranged(e, w) {
    const p = w.player, st = e.state, def = e.def;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    const range = def.range || 300;
    if (st.aiming > 0) {   // a marksman stands still while the red sight line settles on the captain
      st.aiming -= w.dt;
      e.vx *= 0.7; e.vy *= 0.7; e.facing = p.x > e.x ? 1 : -1;
      return;
    }
    if (d > range) steer(e, p.x, p.y, e.speed);
    else if (d < range * 0.6) steer(e, e.x * 2 - p.x, e.y * 2 - p.y, e.speed * 0.8);
    else { // strafe
      const nx = -(p.y - e.y) / d, ny = (p.x - e.x) / d, dir = e.id % 2 ? 1 : -1;
      e.vx = nx * e.speed * 0.5 * dir; e.vy = ny * e.speed * 0.5 * dir;
    }
    st.fire = (st.fire ?? rand(1, def.fireRate)) - w.dt;
    if (st.fire <= 0 && d < range * 1.25 && w.camera.inView(e.x, e.y, -10)) {
      if (!w.canMobShoot()) { st.fire = rand(0.45, 1.0); return; }
      st.fire = def.fireRate * rand(0.85, 1.15);
      if (def.aimed && w.hazards.mobCanAttack()) { aimedShot(e, w); return; }
      const a = angleTo(e.x, e.y, p.x + p.vx * 0.25, p.y + p.vy * 0.25);
      w.enemyShot(e.x, e.y - 8, a, def.shotSpeed || 190, e.damage, def.homing ? 'orb' : 'musketBall', { homing: def.homing, fromMob: true });
      if (!def.homing) w.particles.burst(e.x + Math.cos(a) * 16, e.y - 8 + Math.sin(a) * 16, 4, { type: 'smoke', add: false, color: 'rgba(220,220,220,0.5)', speedMin: 10, speedMax: 40, life: 0.5, size: 4, size2: 9 });
      w.audio.play(def.homing ? 'zap' : 'pistol', { volume: 0.25, pitch: 1.3 });
    }
  },

  caster(e, w) {
    BEHAVIORS.ranged(e, w);
    const st = e.state;
    if (e.def.marks) {   // calls a hunting mark down on the captain: it follows them, locks, then strikes
      st.mark = (st.mark ?? rand(3, 6)) - w.dt;
      if (st.mark <= 0 && w.camera.inView(e.x, e.y, -20) && w.hazards.mobCanAttack()) {
        st.mark = rand(7, 9.5);
        castMark(e, w);
      }
    }
    if (e.def.heals) {
      st.heal = (st.heal ?? rand(3, 6)) - w.dt;
      if (st.heal <= 0) {
        st.heal = 6;
        let healed = 0;
        for (const o of w.queryEnemies(e.x, e.y, 140)) {
          if (o === e || o.isProp || o.boss) continue;
          o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.3); healed++;
          w.particles.spawn({ x: o.x, y: o.y - 10, vy: -30, type: 'glow', color: '#7dffb0', size: 8, size2: 2, life: 0.6 });
        }
        if (healed) w.fx.ring(e.x, e.y, 140, '#7dffb0', 3, 0.5);
      }
    }
  },

  charger(e, w) {
    const p = w.player, st = e.state;
    st.mode = st.mode || 'approach';
    st.t = (st.t ?? 0) - w.dt;
    if (st.mode === 'approach') {
      const d = steer(e, p.x, p.y, e.speed);
      if (d < 280 && st.t <= 0 && w.camera.inView(e.x, e.y, 0) && w.hazards.mobCanAttack()) {
        st.mode = 'windup'; st.t = 0.7; st.angle = angleTo(e.x, e.y, p.x, p.y); st.telegraphGlow = true;
        w.hazards.telegraphLine(e.x, e.y, st.angle, 420, 26, 0.7, null, e, { mob: true });
      }
    } else if (st.mode === 'windup') {
      e.vx = 0; e.vy = 0;
      e.facing = Math.cos(st.angle) > 0 ? 1 : -1;
      if (st.t <= 0) { st.mode = 'dash'; st.t = 0.55; st.telegraphGlow = false; w.audio.play('whoosh', { volume: 0.4 }); }
    } else if (st.mode === 'dash') {
      e.vx = Math.cos(st.angle) * e.speed * 7; e.vy = Math.sin(st.angle) * e.speed * 7;
      if (Math.random() < 0.5) w.fx.dust(e.x, e.y + 10, 1);
      if (st.t <= 0) { st.mode = 'recover'; st.t = 0.7; }
    } else {
      e.vx *= 0.85; e.vy *= 0.85;
      if (st.t <= 0) { st.mode = 'approach'; st.t = rand(1.5, 3); }
    }
  },

  pulse(e, w) {
    const p = w.player, st = e.state;
    st.t = (st.t ?? rand(2, 4)) - w.dt;
    if (!st.charging) {
      steer(e, p.x, p.y, e.speed);
      if (st.t <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < 260 && w.hazards.mobCanAttack()) { st.charging = true; st.t = 0.9; w.hazards.telegraphCircle(e.x, e.y, 95, 0.9, (h) => {
        w.fx.ring(h.x, h.y, 95, '#9af0ff', 5, 0.35, 0.3);
        w.fx.bolt(h.x - 60, h.y - 20, h.x + 60, h.y + 20, '#c8a0ff', 2);
        w.audio.play('pulse', { volume: 0.5 });
        if (w.hazards.playerIn(h)) w.damagePlayer(e.damage * 1.2, e);
      }, { follow: e, mob: true }); }
    } else {
      e.vx *= 0.9; e.vy *= 0.9;
      if (st.t <= 0) { st.charging = false; st.t = rand(3.5, 5); }
    }
  },

  flee(e, w) {
    const p = w.player;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
    const wob = Math.sin(e.age * 2 + e.id) * 0.6;
    const ax = dx / d, ay = dy / d;
    const spd = d < 500 ? e.speed : e.speed * 0.4;
    e.vx = (ax - ay * wob) * spd; e.vy = (ay + ax * wob) * spd;
    if (Math.random() < 0.15) w.fx.sparkle(e.x, e.y - 6, '#ffe27a', 1, 10);
  },

  tentacle(e, w) {
    const p = w.player, st = e.state;
    e.vx = 0; e.vy = 0;
    st.t = (st.t ?? 1.2) - w.dt;
    st.life = (st.life ?? 9) - w.dt;
    e.facing = p.x > e.x ? 1 : -1;
    if (st.life <= 0) { e.dead = true; e.escaped = true; w.fx.dust(e.x, e.y + 10, 8); return; }
    if (st.t <= 0) {
      st.t = 2.6;
      const a = angleTo(e.x, e.y, p.x, p.y);
      const tx = e.x + Math.cos(a) * 70, ty = e.y + Math.sin(a) * 70;
      w.hazards.telegraphCircle(tx, ty, 70, 0.8, (h) => {
        w.fx.explosion(h.x, h.y, 60, ['#ff9a4a', '#c0405a', '#5a1a2a'], { noDecal: false });
        w.shake(0.25);
        w.audio.play('explosion', { volume: 0.5 });
        if (w.hazards.playerIn(h)) w.damagePlayer(e.damage, e);
      }, { color: '#ff5a3a' });
    }
  },

  /** Heavy brawler: lumbers after the captain and, when close, plants its feet for a telegraphed ground slam. */
  slammer(e, w) {
    const p = w.player, st = e.state;
    st.cd = (st.cd ?? rand(1.5, 3.5)) - w.dt;
    if (st.slam > 0) {
      st.slam -= w.dt;
      e.vx *= 0.75; e.vy *= 0.75;
      if (st.slam <= 0) { st.telegraphGlow = false; st.cd = rand(4.5, 6.5); }
      return;
    }
    const d = steer(e, p.x, p.y, e.speed);
    const R = (e.def.slam || 80) * (e.radius / e.def.radius);   // elites are bigger and slam wider
    if (st.cd <= 0 && d < R + 45 && w.camera.inView(e.x, e.y, 0) && w.hazards.mobCanAttack()) {
      st.slam = 1.3; st.telegraphGlow = true;
      w.hazards.telegraphCircle(e.x, e.y, R, 0.95, (h) => {
        w.fx.ring(h.x, h.y, R, e.def.slamColor || '#ffc890', 5, 0.3, 0.3);
        w.fx.dust(h.x, h.y + 8, 12);
        if (e.def.slamColor) w.fx.explosion(h.x, h.y, R * 0.55, ['#ffd27a', e.def.slamColor, '#3a2020'], { noDecal: true, noSmoke: true });
        w.shake(0.16); w.audio.play('explosion', { volume: 0.38, pitch: 0.65 });
        if (w.hazards.playerIn(h)) w.damagePlayer(e.damage * 1.15, e);
      }, { follow: e, mob: true });
    }
  },

  static(e) { e.vx = 0; e.vy = 0; },
};

/** Marksman: a thin red sight line tracks the captain, locks, then a fast ball flies down it. */
function aimedShot(e, w) {
  const p = w.player, def = e.def, st = e.state;
  const delay = 0.85, len = (def.range || 300) * 1.6;
  st.aiming = delay + 0.15;
  w.hazards.telegraphLine(e.x, e.y - 8, angleTo(e.x, e.y - 8, p.x, p.y), len, 16, delay, (h) => {
    if (e.dead || e.freeze > 0 || e.stun > 0 || w.freezeTime > 0) return;
    w.enemyShot(h.x, h.y, h.angle, (def.shotSpeed || 190) * 1.9, e.damage, 'musketBall', { fromMob: true, scale: 1.2 });
    w.particles.burst(h.x + Math.cos(h.angle) * 16, h.y + Math.sin(h.angle) * 16, 5, { type: 'smoke', add: false, color: 'rgba(220,220,220,0.5)', speedMin: 10, speedMax: 50, life: 0.5, size: 4, size2: 10 });
    w.audio.play('pistol', { volume: 0.35, pitch: 1.1 });
  }, e, { aim: p, lockAt: 0.72, thin: true, mob: true, dy: -8 });
  w.audio.play('warning', { volume: 0.12, pitch: 1.6 });
}

/** Cultist's mark: a circle hunts the captain for a moment, locks in place, then the strike falls. */
function castMark(e, w) {
  const p = w.player, R = 58;
  w.fx.ring(e.x, e.y - 10, 40, '#e088ff', 3, 0.35);
  w.hazards.telegraphCircle(p.x, p.y, R, 1.45, (h) => {
    w.fx.bolt(h.x + rand(-30, 30), h.y - 260, h.x, h.y, '#e8a8ff', 4);
    w.fx.explosion(h.x, h.y, R * 0.9, ['#ffe0ff', '#c060ff', '#401060'], { noSmoke: true });
    w.shake(0.14); w.audio.play('zap', { volume: 0.5, pitch: 0.7 });
    if (w.hazards.playerIn(h)) w.damagePlayer(e.damage * 1.1, e);
  }, { track: p, lockAt: 0.55, mob: true });
  w.audio.play('ghost', { volume: 0.3, pitch: 1.4 });
}
