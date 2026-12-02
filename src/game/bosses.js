import { TAU, angleTo, pick, rand } from '../core/math.js';
import { lanePayload } from './hazards.js';

// Boss AI. Each boss alternates between chasing and a set of telegraphed attack patterns.
// Patterns are small state machines driven by st.t (time inside the current attack).
function steer(e, tx, ty, speed) {
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1;
  e.vx = (dx / d) * speed; e.vy = (dy / d) * speed;
  return d;
}

function begin(st, name) { st.atk = name; st.t = 0; st.step = 0; }
function end(st, cd) { st.atk = null; st.cd = cd * (st.enraged ? 0.65 : 1); st.telegraphGlow = false; }

function checkEnrage(e, w) {
  const st = e.state;
  if (!st.enraged && e.hp < e.maxHp * 0.5) {
    st.enraged = true;
    e.speed *= 1.2;
    w.banner(e.def.name + ' is enraged!', '', 'danger');
    w.audio.play('bossRoar');
    w.shake(0.5);
    w.fx.ring(e.x, e.y, 200, '#ff3a3a', 6, 0.6);
  }
}

// --- shared attack patterns -----------------------------------------------------------------
const ATTACKS = {
  charge(e, w, st, dt, o = {}) {
    const windup = o.windup ?? 0.8, dur = o.dur ?? 0.7, mult = o.mult ?? 7;
    if (st.step === 0) {
      st.angle = angleTo(e.x, e.y, w.player.x, w.player.y);
      w.hazards.telegraphLine(e.x, e.y, st.angle, e.speed * mult * dur + 60, e.radius * 1.6, windup, null, e);
      st.telegraphGlow = true; st.step = 1;
      w.audio.play('warning', { volume: 0.4 });
    }
    if (st.t < windup) { e.vx = 0; e.vy = 0; e.facing = Math.cos(st.angle) > 0 ? 1 : -1; return false; }
    if (st.step === 1) { st.step = 2; st.telegraphGlow = false; w.audio.play('whoosh'); w.shake(0.2); }
    if (st.t < windup + dur) {
      e.vx = Math.cos(st.angle) * e.speed * mult; e.vy = Math.sin(st.angle) * e.speed * mult;
      if (Math.random() < 0.6) w.fx.dust(e.x + rand(-20, 20), e.y + e.radius * 0.6, 2);
      return false;
    }
    e.vx *= 0.5; e.vy *= 0.5;
    return st.t > windup + dur + 0.35;
  },

  slam(e, w, st, dt, o = {}) {
    const r = o.radius ?? 150;
    if (st.step === 0) {
      st.step = 1;
      w.hazards.telegraphCircle(e.x, e.y, r, 0.9, (h) => {
        w.fx.explosion(h.x, h.y, r * 0.8, o.palette || ['#ffe0a0', '#c8a070', '#6a4a30'], { noSmoke: false });
        w.hazards.shockwave(h.x, h.y, r * 2.6, 430, e.damage * 0.8, o.waveColor || '#ffb060');
        w.shake(0.55); w.audio.play('bigExplosion'); w.input?.rumble(0.8, 0.5, 250);
        if (w.hazards.playerIn(h)) w.damagePlayer(e.damage * 1.2, e);
        if (o.pools) for (let i = 0; i < o.pools; i++) { const a = rand(TAU), d = rand(r * 0.6, r * 1.8); w.hazards.pool(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, rand(40, 60), 5, e.damage * 0.6); }
      }, { follow: e });
      st.telegraphGlow = true;
    }
    e.vx = 0; e.vy = 0;
    return st.t > 1.3;
  },

  summon(e, w, st, dt, o) {
    const ring = o.around === 'player' ? w.player : e;
    for (let i = 0; i < o.count; i++) {
      const a = (i / o.count) * TAU + rand(0.2), d = o.dist ?? 120;
      w.spawnEnemy(o.id, ring.x + Math.cos(a) * d, ring.y + Math.sin(a) * d, { noChest: true });
    }
    w.fx.ring(e.x, e.y, 160, '#c8a0ff', 4, 0.5);
    w.audio.play('ghost', { volume: 0.6 });
    return true;
  },

  radial(e, w, st, dt, o) {
    const waves = o.waves ?? 3, interval = o.interval ?? 0.45;
    e.vx *= 0.9; e.vy *= 0.9;
    if (st.t >= st.step * interval && st.step < waves) {
      const off = st.step * (Math.PI / o.count);
      for (let i = 0; i < o.count; i++) w.enemyShot(e.x, e.y - e.radius * 0.3, off + (i / o.count) * TAU, o.speed ?? 170, e.damage * 0.55, o.sprite, { scale: o.scale ?? 1.2 });
      w.audio.play(o.sound || 'pistol', { volume: 0.4, pitch: 0.7 });
      st.step++;
    }
    return st.step >= waves && st.t > waves * interval;
  },

  spiral(e, w, st, dt, o) {
    const dur = o.duration ?? 2.4, rate = o.rate ?? 0.09;
    e.vx *= 0.9; e.vy *= 0.9;
    st.acc = (st.acc ?? 0) + dt;
    while (st.acc >= rate) {
      st.acc -= rate;
      st.spin = (st.spin ?? rand(TAU)) + (o.turn ?? 0.32);
      for (let k = 0; k < o.arms; k++) w.enemyShot(e.x, e.y - e.radius * 0.3, st.spin + (k * TAU) / o.arms, o.speed ?? 150, e.damage * 0.5, o.sprite, { scale: 1.1 });
    }
    if (st.t > dur) { st.acc = 0; return true; }
    return false;
  },

  fan(e, w, st, dt, o) {
    if (st.step === 0) {
      st.step = 1;
      const base = angleTo(e.x, e.y, w.player.x, w.player.y);
      for (let i = 0; i < o.count; i++) {
        const a = base + (i - (o.count - 1) / 2) * (o.spread ?? 0.16);
        w.enemyShot(e.x, e.y - e.radius * 0.3, a, o.speed ?? 240, e.damage * 0.6, o.sprite, { scale: o.scale ?? 1.3, homing: o.homing, turn: 1.2 });
      }
      w.audio.play(o.sound || 'slash', { volume: 0.6 });
    }
    e.vx *= 0.9; e.vy *= 0.9;
    return st.t > (o.hold ?? 0.5);
  },

  barrage(e, w, st, dt, o) {
    const n = o.count ?? 10;
    if (st.step === 0) {
      st.step = 1;
      w.banner(o.title || 'Incoming fire!', '', 'warn');
      for (let i = 0; i < n; i++) {
        const near = i < 3;
        const a = rand(TAU), d = near ? rand(0, 60) : rand(60, 320);
        const x = w.player.x + Math.cos(a) * d + w.player.vx * 0.6, y = w.player.y + Math.sin(a) * d + w.player.vy * 0.6;
        setTimeoutSafe(w, i * 0.12, () => w.hazards.telegraphCircle(x, y, 64, 1.1, (h) => {
          w.explode(h.x, h.y, 64, 120, null, { palette: o.palette, enemyDamage: 90, shake: 0.18 });
          if (w.hazards.playerIn(h)) w.damagePlayer(e.damage * 0.8, e);
          if (o.pools && Math.random() < 0.5) w.hazards.pool(h.x, h.y, 44, 4, e.damage * 0.5);
        }));
      }
    }
    e.vx *= 0.9; e.vy *= 0.9;
    return st.t > 1.6;
  },

  teleport(e, w, st) {
    if (st.step === 0) { st.step = 1; e.invulnerable = true; w.audio.play('ghost'); w.fx.ring(e.x, e.y, 90, '#7dffe0', 4, 0.4); }
    if (st.t < 0.45) { e.alpha = 1 - st.t / 0.45; e.vx = 0; e.vy = 0; return false; }
    if (st.step === 1) {
      st.step = 2;
      const a = rand(TAU);
      e.x = w.player.x + Math.cos(a) * 230; e.y = w.player.y + Math.sin(a) * 230;
      w.fx.ring(e.x, e.y, 90, '#7dffe0', 4, 0.4);
    }
    if (st.t < 0.9) { e.alpha = (st.t - 0.45) / 0.45; return false; }
    e.alpha = 1; e.invulnerable = false;
    return true;
  },

  tentacles(e, w, st, dt, o) {
    if (st.step === 0) {
      st.step = 1;
      for (let i = 0; i < o.count; i++) {
        const a = (i / o.count) * TAU + rand(0.4), d = rand(120, 220);
        const x = w.player.x + Math.cos(a) * d, y = w.player.y + Math.sin(a) * d;
        w.hazards.telegraphCircle(x, y, 40, 0.9, (h) => {
          w.spawnEnemy('tentacle', h.x, h.y, { noChest: true, hpScale: e.maxHp / 60000 * 0.8 + 0.5 });
          w.fx.dust(h.x, h.y + 10, 10); w.shake(0.12);
          if (w.hazards.playerIn(h)) w.damagePlayer(e.damage * 0.7, e);
        }, { color: '#c0405a' });
      }
      w.audio.play('bossRoar', { pitch: 1.3, volume: 0.6 });
    }
    e.vx *= 0.9; e.vy *= 0.9;
    return st.t > 1.2;
  },

  /** Breath / cleave / point-blank broadside: a wedge toward the captain. */
  cone(e, w, st, dt, o = {}) {
    const windup = o.windup ?? 0.9, R = o.radius ?? 250, spread = o.spread ?? 1.2;
    if (st.step === 0) {
      st.step = 1; st.telegraphGlow = true;
      const a = Math.atan2((w.player.y - e.y) / 0.85, w.player.x - e.x);   // in the cone's (ground-squashed) space
      e.facing = Math.cos(a) > 0 ? 1 : -1;
      w.hazards.telegraphCone(e.x, e.y, a, R, spread, windup, (h) => {
        const pal = o.palette || ['#fff2b0', '#ffb04a', '#ff5a1a'];
        for (let i = 0; i < 5; i++) {
          const aa = h.angle + (i - 2) * (h.spread / 5), d = R * (0.45 + (i % 2) * 0.3);
          w.fx.explosion(h.x + Math.cos(aa) * d, h.y + Math.sin(aa) * d * 0.85, R * 0.22, pal, { noDecal: i % 2 === 1, noSmoke: true });
        }
        w.shake(0.35); w.audio.play(o.sound || 'bigExplosion', { volume: 0.6 });
        if (w.hazards.playerIn(h)) w.damagePlayer(e.damage * 1.1, e);
      }, { follow: e });
      w.audio.play('warning', { volume: 0.35 });
    }
    e.vx = 0; e.vy = 0;
    return st.t > windup + 0.35;
  },

  /** A band of danger around the boss: hug the boss (inside the ring) or get well clear of it. */
  ring(e, w, st, dt, o = {}) {
    const windup = o.windup ?? 1.15, inner = o.inner ?? 120, outer = o.outer ?? 320;
    if (st.step === 0) {
      st.step = 1; st.telegraphGlow = true;
      w.hazards.telegraphRing(e.x, e.y, inner, outer, windup, (h) => {
        const mid = (inner + outer) / 2, n = 10, pal = o.palette || ['#e8fbff', '#6ad8ff', '#1a4a6a'];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + rand(0.2);
          w.fx.explosion(h.x + Math.cos(a) * mid, h.y + Math.sin(a) * mid * 0.85, (outer - inner) * 0.35, pal, { noDecal: true, noSmoke: true });
        }
        w.fx.shockwave(h.x, h.y, outer * 1.05, pal[1], 0.45);
        w.shake(0.4); w.audio.play(o.sound || 'splash', { volume: 0.7 }); w.audio.play('bigExplosion', { volume: 0.4 });
        if (w.hazards.playerIn(h)) w.damagePlayer(e.damage, e);
      }, { follow: e });
      w.banner(o.title || 'The tide crashes in!', 'Hug the boss or get well clear', 'warn');
      w.audio.play('warning', { volume: 0.4 });
    }
    e.vx = 0; e.vy = 0;
    return st.t > windup + 0.3;
  },

  /** Long lanes of fire crossing at the captain's position, one after another. */
  crossfire(e, w, st, dt, o = {}) {
    const n = o.lines ?? 3, L = o.length ?? 1000, gap = o.gap ?? 0.22, windup = o.windup ?? 1.05;
    if (st.step === 0) {
      st.step = 1;
      const p = w.player, base = rand(TAU);
      for (let i = 0; i < n; i++) {
        const a = base + (i * Math.PI) / n;
        w.schedule(i * gap, () => {
          const cx = p.x + rand(-20, 20), cy = p.y + rand(-20, 20);
          w.hazards.telegraphLine(cx - Math.cos(a) * L / 2, cy - Math.sin(a) * L / 2, a, L, o.width ?? 46, windup, (h) => lanePayload(w, h, e.damage * 0.8, o.palette));
        });
      }
      w.audio.play('warning', { volume: 0.4 });
    }
    e.vx *= 0.9; e.vy *= 0.9;
    return st.t > gap * n + 0.6;
  },

  /** Cracks race outward from the boss in a star, then erupt. */
  fissures(e, w, st, dt, o = {}) {
    const n = o.rays ?? 6, L = o.length ?? 460, windup = o.windup ?? 1.05;
    if (st.step === 0) {
      st.step = 1; st.telegraphGlow = true;
      const base = angleTo(e.x, e.y, w.player.x, w.player.y) + (o.offset ?? 0);
      for (let i = 0; i < n; i++) {
        const a = base + (i * TAU) / n;
        w.hazards.telegraphLine(e.x, e.y, a, L, o.width ?? 40, windup, (h) => lanePayload(w, h, e.damage * 0.85, o.palette || ['#ffd27a', '#ff6a1a', '#5a2a1a'], o.pools));
      }
      w.audio.play('bossRoar', { pitch: 1.2, volume: 0.5 });
    }
    e.vx = 0; e.vy = 0;
    return st.t > windup + 0.4;
  },

  /** Hunting marks: circles that chase the captain, lock in place and strike, one after another. */
  marks(e, w, st, dt, o = {}) {
    const n = o.count ?? 3, gap = o.gap ?? 0.5, R = o.radius ?? 62;
    if (st.step === 0) {
      st.step = 1;
      for (let i = 0; i < n; i++) w.schedule(i * gap, () => {
        if (e.dead) return;
        w.hazards.telegraphCircle(w.player.x, w.player.y, R, o.windup ?? 1.35, (h) => {
          w.fx.bolt(h.x + rand(-40, 40), h.y - 300, h.x, h.y, o.bolt || '#bfe6ff', 5);
          w.fx.explosion(h.x, h.y, R * 0.9, o.palette || ['#ffffff', '#9ad8ff', '#2a4a8a'], { noSmoke: true });
          w.shake(0.18); w.audio.play(o.sound || 'thunder', { volume: 0.45, pitch: 1.3 });
          if (w.hazards.playerIn(h)) w.damagePlayer(e.damage * 0.75, e);
        }, { track: w.player, lockAt: 0.55 });
      });
    }
    e.vx *= 0.9; e.vy *= 0.9;
    return st.t > gap * n + 0.4;
  },
};

function setTimeoutSafe(w, delay, fn) { w.schedule(delay, fn); }

function run(e, w, dt, table, chaseMult = 1) {
  const st = e.state;
  checkEnrage(e, w);
  st.cd = st.cd ?? 2.5;
  if (!st.atk) {
    steer(e, w.player.x, w.player.y, e.speed * chaseMult);
    st.cd -= dt;
    if (st.cd <= 0) {
      const options = table.filter((a) => !a.enraged || st.enraged);
      let choice = pick(options);
      if (options.length > 1 && choice.name === st.last) choice = pick(options);
      st.last = choice.name;
      st.current = choice;
      begin(st, choice.name);
    }
    return;
  }
  st.t += dt;
  const a = st.current;
  if (ATTACKS[a.kind](e, w, st, dt, a.o || {})) end(st, a.cd ?? 2.5);
}

export const BOSS_AI = {
  brute(e, w, dt) {
    run(e, w, dt, [
      { name: 'charge', kind: 'charge', o: { mult: 7 }, cd: 2 },
      { name: 'slam', kind: 'slam', o: { radius: 140 }, cd: 2.2 },
      { name: 'summon', kind: 'summon', o: { id: 'swab', count: 8, dist: 110 }, cd: 2.5 },
      { name: 'cleave', kind: 'cone', o: { radius: 230, spread: 1.5, palette: ['#fff0c0', '#d8b070', '#6a4a30'] }, cd: 1.8 },
      { name: 'grog', kind: 'crossfire', o: { lines: 2, palette: ['#fff2b0', '#ffb04a', '#a05a1a'] }, cd: 2, enraged: true },
    ]);
  },
  barnacle(e, w, dt) {
    run(e, w, dt, [
      { name: 'spray', kind: 'radial', o: { count: 16, waves: 3, sprite: 'barnacleShell', speed: 180 }, cd: 2 },
      { name: 'charge', kind: 'charge', o: { mult: 8, windup: 0.7 }, cd: 1.8 },
      { name: 'crabs', kind: 'summon', o: { id: 'crab', count: 18, around: 'player', dist: 320 }, cd: 2.4 },
      { name: 'slam', kind: 'slam', o: { radius: 160 }, cd: 2 },
      { name: 'broadside', kind: 'crossfire', o: { lines: 3 }, cd: 2 },
      { name: 'tide', kind: 'ring', o: { inner: 130, outer: 330 }, cd: 2 },
      { name: 'spiral', kind: 'spiral', o: { arms: 3, sprite: 'barnacleShell', speed: 160, duration: 2.6 }, cd: 2, enraged: true },
      { name: 'cannons', kind: 'cone', o: { radius: 300, spread: 0.9 }, cd: 1.6, enraged: true },
    ]);
  },
  siren(e, w, dt) {
    // the Matron prefers to keep her distance
    const d = Math.hypot(w.player.x - e.x, w.player.y - e.y);
    run(e, w, dt, [
      { name: 'spiral', kind: 'spiral', o: { arms: 2, sprite: 'seaOrb', speed: 140, duration: 2.6, turn: 0.28 }, cd: 1.8 },
      { name: 'homing', kind: 'fan', o: { count: 5, spread: 0.35, sprite: 'seaOrb', speed: 170, homing: true, sound: 'zap' }, cd: 1.8 },
      { name: 'drowned', kind: 'summon', o: { id: 'drowned', count: 6, dist: 100 }, cd: 2.5 },
      { name: 'burst', kind: 'radial', o: { count: 20, waves: 2, sprite: 'seaOrb', speed: 150, sound: 'zap' }, cd: 2 },
      { name: 'whirl', kind: 'ring', o: { inner: 110, outer: 300, title: 'The Matron calls the tide!' }, cd: 2 },
      { name: 'squall', kind: 'marks', o: { count: 3 }, cd: 1.8 },
    ], d < 260 ? -0.6 : 1);
  },
  admiral(e, w, dt) {
    run(e, w, dt, [
      { name: 'teleport', kind: 'teleport', cd: 0.2 },
      { name: 'slashes', kind: 'fan', o: { count: 7, spread: 0.14, sprite: 'seaOrb', speed: 280, scale: 1.4, sound: 'slash' }, cd: 1.4 },
      { name: 'barrage', kind: 'barrage', o: { count: 12, title: 'Ghost ship broadside!' }, cd: 2.5 },
      { name: 'ghosts', kind: 'summon', o: { id: 'ghost', count: 12, around: 'player', dist: 300 }, cd: 2.5 },
      { name: 'spiral', kind: 'spiral', o: { arms: 4, sprite: 'seaOrb', speed: 150, duration: 2.8, turn: 0.22 }, cd: 2 },
      { name: 'crossfire', kind: 'crossfire', o: { lines: 4, gap: 0.18 }, cd: 2 },
      { name: 'lightning', kind: 'marks', o: { count: 4, gap: 0.45 }, cd: 2 },
      { name: 'charge', kind: 'charge', o: { mult: 7.5, windup: 0.6 }, cd: 1.5, enraged: true },
      { name: 'grapeshot', kind: 'cone', o: { radius: 320, spread: 1.0, palette: ['#e8fff8', '#7dffe0', '#2a5a6a'] }, cd: 1.5, enraged: true },
    ], 1);
  },
  golem(e, w, dt) {
    run(e, w, dt, [
      { name: 'slam', kind: 'slam', o: { radius: 170, pools: 5, palette: ['#ffd27a', '#ff6a1a', '#3a2020'], waveColor: '#ff7a2a' }, cd: 2.2 },
      { name: 'rocks', kind: 'barrage', o: { count: 8, title: 'Molten rocks!', palette: ['#ffd27a', '#ff6a1a', '#5a2a1a'], pools: true }, cd: 2.4 },
      { name: 'charge', kind: 'charge', o: { mult: 6.5, windup: 0.9 }, cd: 2 },
      { name: 'imps', kind: 'summon', o: { id: 'imp', count: 10, around: 'player', dist: 300 }, cd: 2 },
      { name: 'fissures', kind: 'fissures', o: { rays: 6, length: 440, pools: true }, cd: 2.2 },
      { name: 'breath', kind: 'cone', o: { radius: 280, spread: 1.0, palette: ['#ffd27a', '#ff6a1a', '#5a2a1a'], sound: 'fire' }, cd: 1.8 },
    ]);
  },
  kraken(e, w, dt) {
    run(e, w, dt, [
      { name: 'tentacles', kind: 'tentacles', o: { count: 5 }, cd: 2.2 },
      { name: 'fire', kind: 'radial', o: { count: 22, waves: 3, sprite: 'fireball', speed: 170, sound: 'fire' }, cd: 2 },
      { name: 'eruption', kind: 'barrage', o: { count: 14, title: 'The caldera erupts!', palette: ['#ffd27a', '#ff6a1a', '#5a2a1a'], pools: true }, cd: 2.5 },
      { name: 'spiral', kind: 'spiral', o: { arms: 5, sprite: 'fireball', speed: 140, duration: 3, turn: 0.2 }, cd: 2 },
      { name: 'boil', kind: 'ring', o: { inner: 170, outer: 400, palette: ['#ffe0a0', '#ff6a1a', '#5a1a1a'], sound: 'fire', title: 'The sea boils!' }, cd: 2 },
      { name: 'rift', kind: 'fissures', o: { rays: 8, length: 520, pools: true }, cd: 2.2 },
      { name: 'cultists', kind: 'summon', o: { id: 'cultist', count: 8, around: 'player', dist: 320 }, cd: 2.5, enraged: true },
    ], 1);
  },
};
