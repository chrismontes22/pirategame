// Playable heroes. `stats` are additive modifiers on top of BASE_STATS (see game/stats.js).
export const CHARACTERS = {
  mara: {
    id: 'mara', name: 'Mara Flint', title: 'The Scarlet Captain',
    desc: 'A fearless captain who leads every boarding party from the front.',
    weapon: 'cutlass', ability: 'rallyingCry', cost: 0,
    stats: { might: 0.1 }, perk: '+10% Might',
    look: { coat: '#5f2422', coatDark: '#361614', trim: '#9a7d4a', shirt: '#cbbfa6', pants: '#3a2f28', boots: '#2b231d', skin: '#c3967a', hair: '#4e2717', hat: 'captain', hatColor: '#29231f', feather: '#a8a091', build: 'slim', accessory: 'sash' },
    color: '#e04a52',
  },
  bartley: {
    id: 'bartley', name: '"Boom" Bartley', title: 'Master Gunner',
    desc: 'Lost his eyebrows in three separate powder accidents. Regrets none of them.',
    weapon: 'cannon', ability: 'powderKeg', cost: 400,
    stats: { area: 0.15, maxHp: 10, moveSpeed: -0.05 }, perk: '+15% Area, +10 Max HP, -5% Move Speed',
    look: { coat: '#4c4f33', coatDark: '#2d2f1f', trim: '#866e45', shirt: '#ab9f86', pants: '#46392d', boots: '#2b231c', skin: '#b4836a', hair: '#36251a', hat: 'bandana', bandanaColor: '#6a2723', build: 'stout', beard: true, beardColor: '#4b3222', accessory: 'powderBelt' },
    color: '#e0873a',
  },
  ishi: {
    id: 'ishi', name: 'Ishi Kade', title: 'The Deadeye',
    desc: 'Never misses. Claims the eyepatch improves her focus.',
    weapon: 'flintlock', ability: 'deadeye', cost: 600,
    stats: { critChance: 0.1, speed: 0.1 }, perk: '+10% Crit Chance, +10% Projectile Speed',
    look: { coat: '#2b3646', coatDark: '#19202b', trim: '#878f95', shirt: '#c6c3b8', pants: '#26272c', boots: '#1c1c20', skin: '#cda68a', hair: '#18171a', hat: 'tricorn', hatColor: '#25262c', build: 'slim', eyepatch: true, accessory: 'longcoat' },
    color: '#5b9be0',
  },
  nerissa: {
    id: 'nerissa', name: 'Nerissa Brine', title: 'Tide Witch',
    desc: 'Speaks to the sea. Occasionally the sea answers back.',
    weapon: 'whirlpool', ability: 'tidalSurge', cost: 800,
    stats: { duration: 0.2, cooldown: -0.06, maxHp: -10 }, perk: '+20% Duration, -6% Cooldown, -10 Max HP',
    look: { coat: '#2e4644', coatDark: '#1a2b2a', trim: '#6a8a80', shirt: '#9fa89e', pants: '#24302e', boots: '#1b2321', skin: '#b79d8a', hair: '#1f2b2a', hat: 'hood', hatColor: '#26403d', build: 'slim', accessory: 'shellNecklace', glow: '#58e6c8' },
    color: '#3fd6d0',
  },
  kofi: {
    id: 'kofi', name: 'Kofi Ansah', title: 'The Bird Whisperer',
    desc: 'Travels with a flock of very loyal, very loud parrots.',
    weapon: 'parrot', ability: 'squawkStorm', cost: 700,
    stats: { moveSpeed: 0.1, magnet: 0.3 }, perk: '+10% Move Speed, +30% Magnet',
    look: { coat: '#6f5330', coatDark: '#43311c', trim: '#9d8657', shirt: '#c7bca3', pants: '#3c3e30', boots: '#2a221a', skin: '#6b4530', hair: '#161211', hat: 'bandana', bandanaColor: '#3b5139', build: 'normal', accessory: 'parrot' },
    color: '#4ec46e',
  },
  jack: {
    id: 'jack', name: 'Iron Jack', title: 'The Unsinkable',
    desc: 'Survived seven shipwrecks by being heavier than the ship.',
    weapon: 'anchor', ability: 'anchorDrop', cost: 1000,
    stats: { armor: 2, maxHp: 30, moveSpeed: -0.08 }, perk: '+2 Armor, +30 Max HP, -8% Move Speed',
    look: { coat: '#3f3a33', coatDark: '#27231e', trim: '#7a6242', shirt: '#8b8478', pants: '#34332f', boots: '#1f1e1c', skin: '#b58a6d', hair: '#75716b', hat: 'helm', hatColor: '#585c60', build: 'big', beard: true, beardColor: '#8a867e', accessory: 'hookHand' },
    color: '#9aa3ad',
  },
  vex: {
    id: 'vex', name: 'Captain Vex', title: 'The Phantom',
    desc: 'Died once. Found it dull. Came back for the treasure.',
    weapon: 'lantern', ability: 'spectralForm', cost: null, unlockAchievement: 'clearCaldera',
    stats: { revival: 1, might: 0.1, cooldown: -0.1, maxHp: -20 }, perk: '+1 Revival, +10% Might, -10% Cooldown, -20 Max HP',
    look: { coat: '#283039', coatDark: '#161b22', trim: '#5c8a80', shirt: '#75857f', pants: '#1d2028', boots: '#12141a', skin: '#8fa39d', hair: '#b4c9c2', hat: 'captain', hatColor: '#1e2128', feather: '#5d7f78', build: 'normal', ghost: true, glow: '#7dffd8', accessory: 'none' },
    color: '#7dffd8',
  },
};

export const CHARACTER_ORDER = ['mara', 'bartley', 'ishi', 'nerissa', 'kofi', 'jack', 'vex'];
