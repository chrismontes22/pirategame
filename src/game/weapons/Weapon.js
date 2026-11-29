// Base class for all weapons. Stats come from the weapon definition (data/weapons.js)
// combined with the player's stat multipliers.
let UID = 1_000_000;

export class Weapon {
  constructor(world, def, opts = {}) {
    this.world = world;
    this.def = def;
    this.id = def.id;
    this.level = 1;
    this.timer = 0.35;
    this.damageDealt = 0;
    this.kills = 0;
    this.uid = UID++;
    this.queue = [];
    this.acquiredAt = world.time;
    this.opts = opts;
  }

  get name() { return this.def.name; }
  get icon() { return this.def.icon; }
  get maxLevel() { return this.def.evolved ? 1 : this.def.levels.length + 1; }
  get isMax() { return this.level >= this.maxLevel; }
  get player() { return this.world.player; }

  raw(stat) {
    let v = this.def.base[stat] ?? 0;
    for (let i = 0; i < this.level - 1; i++) v += this.def.levels[i]?.[stat] ?? 0;
    return v;
  }

  computeStats() {
    const p = this.world.player.stats;
    return {
      damage: this.raw('damage') * p.might,
      cooldown: Math.max(0.08, this.raw('cooldown') * p.cooldown),
      area: (this.raw('area') || 1) * p.area,
      speed: (this.raw('speed') || 1) * p.speed,
      duration: (this.raw('duration') || 1) * p.duration,
      amount: Math.max(1, Math.round(this.raw('amount') || 1) + p.amount),
      pierce: this.raw('pierce'),
      knockback: this.raw('knockback') || 1,
    };
  }

  schedule(delay, fn) { this.queue.push({ t: delay, fn }); }

  runQueue(dt) {
    if (!this.queue.length) return;
    const ready = [];
    for (const q of this.queue) { q.t -= dt; if (q.t <= 0) ready.push(q); }
    if (ready.length) { this.queue = this.queue.filter((q) => q.t > 0); for (const q of ready) q.fn(); }
  }

  update(dt) {
    this.runQueue(dt);
    this.timer -= dt;
    if (this.timer <= 0) {
      const s = this.computeStats();
      this.fire(s);
      this.timer = s.cooldown;
      this.world.player?.onWeaponFire?.(this);
    }
  }

  fire() {}

  aimAngle() { const d = this.player.aimDir; return Math.atan2(d.y, d.x); }

  /** Aim direction when the player aims manually, otherwise toward the nearest enemy. */
  targetAngle(range = 520) {
    const p = this.player;
    if (p.aiming) return this.aimAngle();
    const e = this.world.nearestEnemy(p.x, p.y, range);
    return e ? Math.atan2(e.y - p.y, e.x - p.x) : this.aimAngle();
  }

  trackDamage(n) { this.damageDealt += n; }

  drawLit() {}
  drawEmissive() {}
  addLights() {}
}
