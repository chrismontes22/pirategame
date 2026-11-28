// Player stat model. Everything is additive on top of BASE_STATS; multipliers start at 1.
export const BASE_STATS = {
  maxHp: 100, recovery: 0, armor: 0, moveSpeed: 1, might: 1, area: 1, speed: 1, duration: 1,
  amount: 0, cooldown: 1, luck: 1, growth: 1, greed: 1, magnet: 1, revival: 0,
  critChance: 0.05, critDamage: 1.6, dashCooldown: 2.2, abilityCharge: 1,
  rerolls: 1, skips: 1, banishes: 0,
};

export const STAT_LABELS = {
  maxHp: ['Max Health', (v) => Math.round(v)],
  recovery: ['Recovery', (v) => v.toFixed(2) + '/s'],
  armor: ['Armor', (v) => Math.round(v)],
  moveSpeed: ['Move Speed', pct],
  might: ['Might', pct],
  area: ['Area', pct],
  speed: ['Proj. Speed', pct],
  duration: ['Duration', pct],
  amount: ['Amount', (v) => '+' + v],
  cooldown: ['Cooldown', (v) => (v <= 1 ? '-' : '+') + Math.round(Math.abs(1 - v) * 100) + '%'],
  luck: ['Luck', pct],
  growth: ['Growth', pct],
  greed: ['Greed', pct],
  magnet: ['Magnet', pct],
  critChance: ['Crit Chance', (v) => Math.round(v * 100) + '%'],
  critDamage: ['Crit Damage', (v) => Math.round(v * 100) + '%'],
  revival: ['Revival', (v) => Math.round(v)],
};

function pct(v) { return Math.round(v * 100) + '%'; }

export function addStats(target, mods, times = 1) {
  if (!mods) return target;
  for (const k in mods) target[k] = (target[k] ?? 0) + mods[k] * times;
  return target;
}

/** Sanity limits so stacked modifiers never break the game. */
export function clampStats(s) {
  s.cooldown = Math.max(0.35, s.cooldown);
  s.moveSpeed = Math.max(0.4, s.moveSpeed);
  s.maxHp = Math.max(10, s.maxHp);
  s.critChance = Math.min(0.9, s.critChance);
  s.dashCooldown = Math.max(0.6, s.dashCooldown);
  return s;
}
