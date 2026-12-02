import { CONFIG } from '../config.js';

// The Tide: adaptive difficulty for the regular waves.
//
// The stage timeline (data/stages.js) and Spawner.hpScale() set a baseline that grows roughly linearly,
// but a good build grows multiplicatively (weapon levels x evolutions x Might x Cooldown x Amount...).
// By mid-run it shreds every creature the moment it steps on screen or pins the horde back with
// knockback, nothing reaches the captain and the run plays itself until the boss (even AFK).
//
// The Tide watches how many hostile creatures actually get within reach of the captain. While fewer
// do than nearTarget, it hardens newly spawned regular enemies: more health, a little more damage and
// speed, and resistance to knockback, until the horde can reach the player again. When the fight gets
// crowded and long-lived it ebbs, and it slackens while a boss is on the field (the boss is the fight;
// the stage's own lull waves around it stay light). It never drops below the authored baseline, so a run
// whose build is not overpowering simply follows the normal curve. Bosses and the Gilded Crab are never
// affected themselves.
export const TIDE = {
  startAt: 150,                                              // seconds of pure authored curve first
  nearRadius: 140,                                           // "within reach of the captain" (world units)
  nearTarget: (min) => 0.6 + 0.06 * Math.max(0, min - 2.5),  // wanted average number of enemies within reach
  targetLife: (min) => 5 + 0.35 * Math.max(0, min - 2.5),    // typical enemy lifetime (s), a runaway guard
  window: 8,                                                 // seconds averaged
  rise: 0.03,                                                // max growth, log units/s (x1.35 per 10 s)
  fall: 0.05,
  cap: (min) => 1 + 2 * Math.max(0, min - 2),                // safety ceiling on the multiplier
  damageExp: 0.15, damageCap: 1.4,                           // damage x min(cap, boost^exp)
  speedExp: 0.07, speedCap: 1.15,                            // speed  x min(cap, boost^exp)
  knockExp: 0.35,                                            // knockback resistance 1 - boost^-exp
  banners: [2, 4, 8, 16],
};

export class Tide {
  constructor(world) {
    this.w = world;
    this.boost = 1;
    this.near = 0;                   // smoothed count of hostile enemies within nearRadius
    this.sumAge = 0; this.n = 0;     // time-decayed sums over killed regular enemies
    this.life = 0;                   // measured average lifetime (s)
    this.bannerIdx = 0;
    this._q = [];
  }

  /** Health multiplier for newly spawned regular enemies. */
  get hpMult() { return this.boost; }
  get dmgMult() { return Math.min(TIDE.damageCap, Math.pow(this.boost, TIDE.damageExp)); }
  get speedMult() { return Math.min(TIDE.speedCap, Math.pow(this.boost, TIDE.speedExp)); }
  get knockResist() { return 1 - Math.pow(this.boost, -TIDE.knockExp); }

  /** A regular enemy died `age` seconds after it spawned (or was last moved back to the spawn ring). */
  onKill(age) { this.sumAge += age; this.n += 1; }

  update(dt) {
    const w = this.w, p = w.player, R = TIDE.nearRadius;
    const k = 1 - Math.exp(-dt / TIDE.window);
    this.sumAge *= 1 - k; this.n *= 1 - k;
    let near = 0;
    for (const e of w.grid.query(p.x, p.y, R, this._q)) if (!e.isProp && e.damage > 0) near++;
    this.near += (near - this.near) * k;
    if (w.time < TIDE.startAt) return;
    const min = w.time / 60, nt = TIDE.nearTarget(min), lt = TIDE.targetLife(min);
    this.life = this.n >= 3 ? this.sumAge / this.n : lt;
    let rate = 0;
    if (this.near < nt && this.life < lt * 2.5) rate = TIDE.rise * Math.min(1, ((nt - this.near) / nt) * 1.5);
    else if (this.near > nt * 1.6 && this.life > lt) rate = -TIDE.fall * Math.min(1, (this.near - nt * 1.6) / nt);
    if (w.boss) rate = Math.min(rate, -TIDE.fall * 0.5);           // the boss is the fight: the horde slackens
    else if (rate > 0 && p.hp < p.stats.maxHp * 0.35) rate = 0;     // never push harder on a badly hurt captain
    const cap = TIDE.cap(min) * (w.time > CONFIG.RUN_LENGTH ? 1 + (w.time - CONFIG.RUN_LENGTH) / 300 : 1);
    this.boost = Math.min(cap, Math.max(1, this.boost * Math.exp(rate * dt)));
    const next = TIDE.banners[this.bannerIdx];
    if (next && this.boost >= next) {
      this.bannerIdx++;
      w.banner('The tide rises', `The horde hardens to match your strength (x${next} health)`, 'danger');
      w.audio.play('warning', { volume: 0.35, pitch: 0.8 });
    }
  }
}
