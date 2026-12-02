import { TAU, rand } from '../core/math.js';
import { WEAPONS } from '../data/weapons.js';
import { ParrotFlock } from './weapons/companions.js';

// Character signature abilities (activated with Space / RB / middle mouse when charged).
export const ABILITY_IMPL = {
  rallyingCry(w, p, src) {
    const m = p.stats.might;
    w.hazardFree = true;
    w.fx.shockwave(p.x, p.y, 300, '#ffd27a', 0.6);
    for (const e of w.queryEnemies(p.x, p.y, 300)) {
      const dx = e.x - p.x, dy = e.y - p.y, l = Math.hypot(dx, dy) || 1;
      w.damageEnemy(e, 70 * m, src, { kx: dx / l, ky: dy / l, knock: 6 });
    }
    p.addBuff('rally', { might: 0.4, moveSpeed: 0.3 }, 8, 'Rallying Cry', 'rallyingCry');
    w.audio.play('ability'); w.shake(0.45);
  },
  powderKeg(w, p, src) {
    const m = p.stats.might;
    w.explode(p.x, p.y, 340, 260 * m, src, { palette: ['#fff6d0', '#ffb04a', '#ff4a1a'], knock: 8, shake: 0.9, sound: 'bigExplosion', volume: 1 });
    for (let i = 0; i < 8; i++) w.schedule(0.08 * i, () => { const a = rand(TAU), d = rand(80, 300); w.explode(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 90, 60 * m, src, { palette: ['#fff6d0', '#ffb04a', '#ff4a1a'], shake: 0.1, quiet: true }); });
    w.flash('#ffb04a', 0.5);
  },
  deadeye(w, p, src) {
    const m = p.stats.might;
    w.setSlowmo(0.3, 1.8);
    const targets = w.enemies.filter((e) => e.targetable && w.camera.inView(e.x, e.y, 0)).sort((a, b) => b.hp - a.hp).slice(0, 16);
    targets.forEach((t, i) => w.schedule(0.06 + i * 0.07, () => {
      if (t.dead) return;
      w.fx.beam(p.x, p.y - 8, t.x, t.y, '#ffe27a', 5, 0.25);
      w.damageEnemy(t, 220 * m, src, { forceCrit: true, knock: 3, kx: Math.sign(t.x - p.x), ky: 0 });
      w.audio.play('pistol', { pitch: 1.4 });
      w.fx.hit(t.x, t.y, '#ffe27a');
    }));
    w.audio.play('ability');
  },
  tidalSurge(w, p, src) {
    const m = p.stats.might;
    w.fx.shockwave(p.x, p.y, 440, '#6ad8ff', 0.7);
    w.fx.splash(p.x, p.y, '#bff4ff');
    for (const e of w.queryEnemies(p.x, p.y, 440)) {
      const dx = e.x - p.x, dy = e.y - p.y, l = Math.hypot(dx, dy) || 1;
      w.damageEnemy(e, 60 * m, src, { kx: dx / l, ky: dy / l, knock: 12 });
      if (!e.dead) e.applySlow(0.5, 3);
    }
    w.audio.play('splash'); w.audio.play('ability'); w.shake(0.4);
  },
  squawkStorm(w, p, src) {
    const flock = new ParrotFlock(w, WEAPONS.parrot, { fixedAmount: 10, lifetime: 8, damage: 26 * p.stats.might });
    flock.trackDamage = (n) => src.trackDamage(n);
    w.tempWeapons.push(flock);
    w.audio.play('squawk'); w.audio.play('ability');
  },
  spectralForm(w, p, src) {
    p.invuln = 5;
    w.addAura({ time: 5, radius: 120, dps: 60 * p.stats.might, source: src, color: '#7dffd8' });
    w.audio.play('ghost'); w.audio.play('ability');
  },
  anchorDrop(w, p, src) {
    const m = p.stats.might;
    w.hazards.telegraphCircle(p.x, p.y, 250, 0.35, (h) => {
      w.explode(h.x, h.y, 250, 170 * m, src, { palette: ['#e8eef4', '#9aa8b8', '#4a5262'], knock: 4, shake: 0.8, sound: 'bigExplosion' });
      for (const e of w.queryEnemies(h.x, h.y, 250)) if (!e.dead) e.stun = Math.max(e.stun, 2);
      w.fx.shockwave(h.x, h.y, 320, '#bfe6ff', 0.5);
    }, { color: '#7ad8ff', follow: p, friendly: true });
    w.audio.play('ability');
  },
};
