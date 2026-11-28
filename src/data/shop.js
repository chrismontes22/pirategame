// Permanent upgrades bought with gold between runs ("The Armory").
// cost(rank) = base * (1 + rank * growth). `stat` maps to player stats; value is per rank.
export const SHOP_UPGRADES = [
  { id: 'might', name: 'Might', icon: 'might', stat: 'might', per: 0.05, max: 5, base: 120, desc: '+5% damage per rank.' },
  { id: 'armor', name: 'Armor', icon: 'shield', stat: 'armor', per: 1, max: 3, base: 160, desc: '-1 damage taken per hit per rank.' },
  { id: 'maxHp', name: 'Max Health', icon: 'heart', stat: 'maxHp', per: 10, max: 5, base: 100, desc: '+10 Max HP per rank.' },
  { id: 'recovery', name: 'Recovery', icon: 'regen', stat: 'recovery', per: 0.1, max: 5, base: 110, desc: '+0.1 HP regenerated per second per rank.' },
  { id: 'cooldown', name: 'Cooldown', icon: 'cooldown', stat: 'cooldown', per: -0.025, max: 4, base: 250, desc: '-2.5% weapon cooldown per rank.' },
  { id: 'area', name: 'Area', icon: 'area', stat: 'area', per: 0.05, max: 4, base: 200, desc: '+5% attack area per rank.' },
  { id: 'speed', name: 'Projectile Speed', icon: 'speed', stat: 'speed', per: 0.1, max: 2, base: 140, desc: '+10% projectile speed per rank.' },
  { id: 'duration', name: 'Duration', icon: 'duration', stat: 'duration', per: 0.1, max: 2, base: 160, desc: '+10% effect duration per rank.' },
  { id: 'amount', name: 'Amount', icon: 'amount', stat: 'amount', per: 1, max: 1, base: 2400, desc: '+1 projectile for every weapon.' },
  { id: 'moveSpeed', name: 'Move Speed', icon: 'boots', stat: 'moveSpeed', per: 0.05, max: 3, base: 150, desc: '+5% movement speed per rank.' },
  { id: 'magnet', name: 'Magnet', icon: 'magnet', stat: 'magnet', per: 0.25, max: 3, base: 100, desc: '+25% pickup range per rank.' },
  { id: 'luck', name: 'Luck', icon: 'clover', stat: 'luck', per: 0.1, max: 3, base: 200, desc: '+10% luck per rank.' },
  { id: 'growth', name: 'Growth', icon: 'growth', stat: 'growth', per: 0.04, max: 5, base: 180, desc: '+4% experience gained per rank.' },
  { id: 'greed', name: 'Greed', icon: 'greed', stat: 'greed', per: 0.1, max: 5, base: 120, desc: '+10% gold gained per rank.' },
  { id: 'critChance', name: 'Precision', icon: 'crit', stat: 'critChance', per: 0.02, max: 3, base: 220, desc: '+2% critical hit chance per rank.' },
  { id: 'dash', name: 'Sea Legs', icon: 'dash', stat: 'dashCooldown', per: -0.25, max: 3, base: 180, desc: '-0.25s dash cooldown per rank.' },
  { id: 'abilityCharge', name: 'Fervor', icon: 'ability', stat: 'abilityCharge', per: 0.1, max: 3, base: 220, desc: '+10% ability charge rate per rank.' },
  { id: 'revival', name: 'Second Wind', icon: 'revive', stat: 'revival', per: 1, max: 1, base: 1600, desc: 'Revive once per run with half health.' },
  { id: 'reroll', name: 'Reroll', icon: 'reroll', stat: 'rerolls', per: 2, max: 3, base: 150, desc: '+2 level-up rerolls per run per rank.' },
  { id: 'skip', name: 'Skip', icon: 'skip', stat: 'skips', per: 2, max: 2, base: 100, desc: '+2 level-up skips per run per rank (skipping grants XP).' },
  { id: 'banish', name: 'Banish', icon: 'banish', stat: 'banishes', per: 1, max: 3, base: 180, desc: '+1 banish per run per rank. Banished items never appear again that run.' },
];

export const SHOP_GROWTH = 0.75;
export function upgradeCost(up, rank) { return Math.round(up.base * (1 + rank * SHOP_GROWTH)); }
