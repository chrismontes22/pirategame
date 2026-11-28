// Weapon definitions. `base` are level-1 stats; `levels[i]` are the deltas applied when reaching level i+2.
// Evolved weapons (evolved: true) have a single level. `kind` selects the behaviour class in game/weapons.
// Stat meanings: damage (per hit), cooldown (s), area (radius multiplier), speed (projectile speed mult),
// duration (s or mult, weapon specific), amount (projectiles), pierce (extra enemies / bounces), knockback.

export const WEAPONS = {
  cutlass: {
    id: 'cutlass', name: 'Cutlass', icon: 'cutlass', kind: 'cutlass', amountName: 'Slash',
    desc: 'Slashes a wide arc in the direction you aim, then behind you.',
    base: { damage: 14, cooldown: 1.15, area: 1, duration: 0.22, amount: 1, knockback: 1.2 },
    levels: [{ amount: 1 }, { damage: 6 }, { area: 0.15, damage: 4 }, { damage: 6 }, { area: 0.15, cooldown: -0.12 }, { damage: 8 }, { amount: 1, damage: 6 }],
    evolution: { into: 'tempest', requires: 'captainsHat' },
  },
  tempest: {
    id: 'tempest', name: 'Tempest Blade', icon: 'tempest', kind: 'cutlass', evolved: true,
    desc: 'A storm-forged blade. Spinning slashes all around you that hurl razor gales outward.',
    base: { damage: 40, cooldown: 0.95, area: 1.55, duration: 0.3, amount: 2, knockback: 1.6, speed: 1 },
    levels: [],
  },

  flintlock: {
    id: 'flintlock', name: 'Flintlock Pistol', icon: 'flintlock', kind: 'flintlock', amountName: 'Shot',
    desc: 'Fires at the nearest enemy.',
    base: { damage: 11, cooldown: 0.95, speed: 1, duration: 1.1, amount: 1, pierce: 0, knockback: 0.6 },
    levels: [{ amount: 1 }, { damage: 5 }, { amount: 1 }, { pierce: 1 }, { damage: 5, cooldown: -0.12 }, { amount: 1 }, { damage: 8, pierce: 1 }],
    evolution: { into: 'dragonsbreath', requires: 'extraBarrel' },
  },
  dragonsbreath: {
    id: 'dragonsbreath', name: "Dragon's Breath", icon: 'dragonsbreath', kind: 'flintlock', evolved: true,
    desc: 'Roaring blasts of incendiary shot that pierce the crowd and set it ablaze.',
    base: { damage: 22, cooldown: 0.7, speed: 1.15, duration: 0.9, amount: 6, pierce: 4, knockback: 0.8 },
    levels: [],
  },

  cannon: {
    id: 'cannon', name: 'Deck Cannon', icon: 'cannon', kind: 'cannon', amountName: 'Cannonball',
    desc: 'Lobs cannonballs at enemies that explode on impact.',
    base: { damage: 24, cooldown: 1.75, area: 1, speed: 1, amount: 1, knockback: 1.5 },
    levels: [{ damage: 8 }, { amount: 1 }, { area: 0.2 }, { damage: 10 }, { cooldown: -0.3 }, { amount: 1 }, { area: 0.2, damage: 12 }],
    evolution: { into: 'broadside', requires: 'powderHorn' },
  },
  broadside: {
    id: 'broadside', name: 'Broadside Barrage', icon: 'broadside', kind: 'cannon', evolved: true,
    desc: 'A full broadside: a ring of cannonballs rains down around you, then a heavy shell at the strongest foe.',
    base: { damage: 48, cooldown: 2.0, area: 1.35, speed: 1.1, amount: 8, knockback: 2 },
    levels: [],
  },

  anchor: {
    id: 'anchor', name: 'Throwing Anchor', icon: 'anchor', kind: 'anchor', amountName: 'Anchor',
    desc: 'Hurls a heavy anchor that crushes everything in its path, then returns.',
    base: { damage: 20, cooldown: 2.2, area: 1, speed: 1, duration: 0.55, amount: 1, knockback: 2.2 },
    levels: [{ damage: 8 }, { amount: 1 }, { area: 0.25 }, { damage: 8, speed: 0.2 }, { amount: 1 }, { cooldown: -0.35 }, { damage: 12, area: 0.25 }],
    evolution: { into: 'leviathan', requires: 'ironHull' },
  },
  leviathan: {
    id: 'leviathan', name: "Leviathan's Anchor", icon: 'leviathan', kind: 'anchor', evolved: true,
    desc: 'Colossal anchors that spiral around you, pulverising the horde, before reeling back in.',
    base: { damage: 46, cooldown: 2.0, area: 1.7, speed: 1.2, duration: 1.6, amount: 3, knockback: 3 },
    levels: [],
  },

  parrot: {
    id: 'parrot', name: 'Parrot Squadron', icon: 'parrot', kind: 'parrot', amountName: 'Parrot',
    desc: 'Loyal parrots circle you and dive-bomb nearby enemies.',
    base: { damage: 10, cooldown: 1.0, speed: 1, area: 1, amount: 1, knockback: 0.8 },
    levels: [{ amount: 1 }, { damage: 4 }, { cooldown: -0.15 }, { amount: 1 }, { damage: 5 }, { speed: 0.3, cooldown: -0.15 }, { amount: 1, damage: 6 }],
    evolution: { into: 'phoenix', requires: 'compass' },
  },
  phoenix: {
    id: 'phoenix', name: 'Phoenix Flock', icon: 'phoenix', kind: 'parrot', evolved: true,
    desc: 'Firebirds that blaze through enemies, exploding on impact and leaving trails of flame.',
    base: { damage: 26, cooldown: 0.75, speed: 1.4, area: 1.3, amount: 5, knockback: 1 },
    levels: [],
  },

  doubloons: {
    id: 'doubloons', name: 'Cursed Doubloons', icon: 'doubloons', kind: 'doubloons', amountName: 'Coin',
    desc: 'Cursed coins orbit around you, battering anything they touch.',
    base: { damage: 10, cooldown: 3.0, duration: 3.0, area: 1, speed: 1, amount: 2, knockback: 1 },
    levels: [{ amount: 1 }, { speed: 0.3, damage: 3 }, { duration: 0.5, area: 0.2 }, { amount: 1 }, { damage: 6 }, { duration: 0.5, speed: 0.3 }, { amount: 1, damage: 6 }],
    evolution: { into: 'midas', requires: 'treasureMap' },
  },
  midas: {
    id: 'midas', name: 'Midas Maelstrom', icon: 'midas', kind: 'doubloons', evolved: true,
    desc: 'Twin rings of golden coins that never stop spinning. Victims sometimes drop gold.',
    base: { damage: 22, cooldown: 0, duration: 1, area: 1.35, speed: 1.4, amount: 5, knockback: 1.2 },
    levels: [],
  },

  whirlpool: {
    id: 'whirlpool', name: 'Whirlpool Charm', icon: 'whirlpool', kind: 'whirlpool', amountName: 'Whirlpool',
    desc: 'Summons whirlpools beneath enemies that drag them in and grind them down.',
    base: { damage: 8, cooldown: 3.4, area: 1, duration: 2.5, amount: 1, knockback: 0 },
    levels: [{ amount: 1 }, { area: 0.2, damage: 2 }, { duration: 0.5, damage: 3 }, { amount: 1 }, { area: 0.2, damage: 3 }, { duration: 0.5, cooldown: -0.5 }, { amount: 1, damage: 4 }],
    evolution: { into: 'maelstrom', requires: 'spyglass' },
  },
  maelstrom: {
    id: 'maelstrom', name: 'Maelstrom', icon: 'maelstrom', kind: 'whirlpool', evolved: true,
    desc: 'Vast roaming maelstroms that devour whole crews.',
    base: { damage: 16, cooldown: 3.0, area: 1.8, duration: 5, amount: 3, knockback: 0 },
    levels: [],
  },

  lightning: {
    id: 'lightning', name: 'Storm Lantern', icon: 'lightning', kind: 'lightning', amountName: 'Strike',
    desc: 'Calls lightning down on random enemies.',
    base: { damage: 18, cooldown: 2.0, area: 1, amount: 2, knockback: 0.5 },
    levels: [{ amount: 1 }, { damage: 8 }, { area: 0.25, amount: 1 }, { damage: 8 }, { amount: 1, cooldown: -0.2 }, { damage: 10 }, { area: 0.25, amount: 1 }],
    evolution: { into: 'stormwrath', requires: 'luckyCharm' },
  },
  stormwrath: {
    id: 'stormwrath', name: 'Wrath of the Storm', icon: 'stormwrath', kind: 'lightning', evolved: true,
    desc: 'The heavens themselves take your side. Every strike forks between enemies.',
    base: { damage: 34, cooldown: 1.4, area: 1.4, amount: 6, pierce: 4, knockback: 0.6 },
    levels: [],
  },

  harpoon: {
    id: 'harpoon', name: 'Harpoon Gun', icon: 'harpoon', kind: 'harpoon', amountName: 'Harpoon',
    desc: 'Fires piercing harpoons in the direction you aim or move.',
    base: { damage: 17, cooldown: 1.35, speed: 1, duration: 0.9, amount: 1, pierce: 2, knockback: 1 },
    levels: [{ amount: 1 }, { damage: 6 }, { pierce: 2 }, { amount: 1 }, { damage: 6, cooldown: -0.15 }, { pierce: 3 }, { amount: 1, damage: 8 }],
    evolution: { into: 'krakenspear', requires: 'hourglass' },
  },
  krakenspear: {
    id: 'krakenspear', name: 'Kraken Spear', icon: 'krakenspear', kind: 'harpoon', evolved: true,
    desc: 'Unstoppable spears that pass through everything and burst into barbed shards.',
    base: { damage: 34, cooldown: 0.9, speed: 1.2, duration: 0.85, amount: 3, pierce: 999, knockback: 1.2 },
    levels: [],
  },

  rumbomb: {
    id: 'rumbomb', name: 'Rum Bomb', icon: 'rumbomb', kind: 'rumbomb', amountName: 'Bottle',
    desc: 'Throws flaming bottles of rum that leave burning pools.',
    base: { damage: 6, cooldown: 3.1, area: 1, duration: 2.6, amount: 1, knockback: 0 },
    levels: [{ amount: 1 }, { damage: 2, area: 0.15 }, { duration: 0.6 }, { amount: 1 }, { damage: 3, area: 0.15 }, { cooldown: -0.5 }, { amount: 1, damage: 3 }],
    evolution: { into: 'infernogrog', requires: 'grogFlask' },
  },
  infernogrog: {
    id: 'infernogrog', name: 'Inferno Grog', icon: 'infernogrog', kind: 'rumbomb', evolved: true,
    desc: 'Cursed green fire that spreads in long burning trails. Standing in it mends your wounds.',
    base: { damage: 13, cooldown: 2.6, area: 1.5, duration: 4, amount: 4, knockback: 0 },
    levels: [],
  },

  lantern: {
    id: 'lantern', name: 'Ghost Lantern', icon: 'lantern', kind: 'lantern',
    desc: 'A spectral aura that sears and slows enemies near you.',
    base: { damage: 5, cooldown: 0.55, area: 1, knockback: 0.3 },
    levels: [{ area: 0.2 }, { damage: 2 }, { area: 0.15, cooldown: -0.05 }, { damage: 2 }, { area: 0.15 }, { damage: 3, cooldown: -0.05 }, { area: 0.2, damage: 3 }],
    evolution: { into: 'soulfurnace', requires: 'lodestone' },
  },
  soulfurnace: {
    id: 'soulfurnace', name: 'Soul Furnace', icon: 'soulfurnace', kind: 'lantern', evolved: true,
    desc: 'A blazing aura of soulfire. Enemies that perish within it restore your health.',
    base: { damage: 14, cooldown: 0.45, area: 1.6, knockback: 0.5 },
    levels: [],
  },

  chainshot: {
    id: 'chainshot', name: 'Chain Shot', icon: 'chainshot', kind: 'chainshot', amountName: 'Chain Shot', pierceName: 'Bounce',
    desc: 'A spinning chain-shot that ricochets between enemies.',
    base: { damage: 13, cooldown: 1.8, speed: 1, amount: 1, pierce: 3, knockback: 0.8 },
    levels: [{ pierce: 1 }, { damage: 5 }, { amount: 1 }, { pierce: 2 }, { damage: 6 }, { cooldown: -0.3, pierce: 1 }, { amount: 1, damage: 6 }],
    evolution: { into: 'chainreaction', requires: 'sharkTooth' },
  },
  chainreaction: {
    id: 'chainreaction', name: 'Chain Reaction', icon: 'chainreaction', kind: 'chainshot', evolved: true,
    desc: 'Volatile chain-shot that detonates on every ricochet.',
    base: { damage: 28, cooldown: 1.4, speed: 1.25, amount: 2, pierce: 10, knockback: 1, area: 1 },
    levels: [],
  },
};

export const BASE_WEAPON_IDS = Object.values(WEAPONS).filter((w) => !w.evolved).map((w) => w.id);
export const EVOLVED_WEAPON_IDS = Object.values(WEAPONS).filter((w) => w.evolved).map((w) => w.id);

/** Human readable description of a level delta. */
export function describeLevel(def, delta) {
  const parts = [];
  const amountName = def.amountName || 'Projectile';
  if (delta.amount) parts.push(`+${delta.amount} ${amountName}${delta.amount > 1 ? 's' : ''}`);
  if (delta.damage) parts.push(`+${delta.damage} Damage`);
  if (delta.area) parts.push(`+${Math.round(delta.area * 100)}% Area`);
  if (delta.cooldown) parts.push(`${delta.cooldown}s Cooldown`);
  if (delta.speed) parts.push(`+${Math.round(delta.speed * 100)}% Speed`);
  if (delta.duration) parts.push(`+${delta.duration}s Duration`);
  if (delta.pierce) parts.push(`+${delta.pierce} ${def.pierceName || 'Pierce'}`);
  if (delta.knockback) parts.push('+Knockback');
  return parts.join(', ');
}
