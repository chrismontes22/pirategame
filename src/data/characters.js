// Playable heroes. `stats` are additive modifiers on top of BASE_STATS (see game/stats.js).
export const CHARACTERS = {
  mara: {
    id: 'mara', name: 'Mara Flint', title: 'The Scarlet Captain',
    desc: 'A fearless captain who leads every boarding party from the front.',
    weapon: 'cutlass', ability: 'rallyingCry', cost: 0,
    stats: { might: 0.1 }, perk: '+10% Might',
    look: { coat: '#c82b2e', coatDark: '#6e1218', trim: '#f5c44c', shirt: '#f8f2e2', pants: '#27344a', boots: '#1f1918', skin: '#e0ab89', hair: '#6b2c14', hat: 'captain', hatColor: '#1d2230', feather: '#fff4dc', build: 'slim', accessory: 'sash', sashColor: '#ff4242', glow: '#4ce6ff', face: { mood: 'smirk', iris: '#4f7f3a', brow: 'arched', lips: '#b4434a', marks: 'hoop,freckles' } },
    color: '#ff4a52',
  },
  bartley: {
    id: 'bartley', name: '"Boom" Bartley', title: 'Master Gunner',
    desc: 'Lost his eyebrows in three separate powder accidents. Regrets none of them.',
    weapon: 'cannon', ability: 'powderKeg', cost: 400,
    stats: { area: 0.15, maxHp: 10, moveSpeed: -0.05 }, perk: '+15% Area, +10 Max HP, -5% Move Speed',
    look: { coat: '#548238', coatDark: '#2c481c', trim: '#f2be46', shirt: '#efe2c4', pants: '#4d3a2c', boots: '#231b16', skin: '#d89a78', hair: '#4a2a16', hat: 'bandana', bandanaColor: '#d93228', build: 'stout', beard: true, beardColor: '#7a3e1c', accessory: 'powderBelt', glow: '#ff9a38', face: { mood: 'grin', iris: '#5a3a22', brow: 'none', nose: 'bulb', goldTooth: true, marks: 'soot' } },
    color: '#ff963a',
  },
  ishi: {
    id: 'ishi', name: 'Ishi Kade', title: 'The Deadeye',
    desc: 'Never misses. Claims the eyepatch improves her focus.',
    weapon: 'flintlock', ability: 'deadeye', cost: 600,
    stats: { critChance: 0.1, speed: 0.1 }, perk: '+10% Crit Chance, +10% Projectile Speed',
    look: { coat: '#26589c', coatDark: '#132e58', trim: '#e0ecfa', shirt: '#f6f2e8', pants: '#202636', boots: '#141720', skin: '#e8bc9e', hair: '#181822', hat: 'tricorn', hatColor: '#1a2338', feather: '#7ad8ff', build: 'slim', eyepatch: true, accessory: 'longcoat', glow: '#66c2ff', face: { mood: 'stern', iris: '#2f4466', brow: 'sharp', nose: 'small', marks: 'mole' } },
    color: '#5cb0ff',
  },
  nerissa: {
    id: 'nerissa', name: 'Nerissa Brine', title: 'Tide Witch',
    desc: 'Speaks to the sea. Occasionally the sea answers back.',
    weapon: 'whirlpool', ability: 'tidalSurge', cost: 800,
    stats: { duration: 0.2, cooldown: -0.06, maxHp: -10 }, perk: '+20% Duration, -6% Cooldown, -10 Max HP',
    look: { coat: '#1e7872', coatDark: '#0e4242', trim: '#70ffe2', shirt: '#d4f2ec', pants: '#18383a', boots: '#112628', skin: '#d4b29e', hair: '#16383a', hat: 'hood', hatColor: '#165a56', build: 'slim', accessory: 'shellNecklace', glow: '#46ffe0', face: { mood: 'serene', eyes: 'glow', brow: 'soft', lips: '#2f7d74', nose: 'small', marks: 'scales' } },
    color: '#46ffe0',
  },
  kofi: {
    id: 'kofi', name: 'Kofi Ansah', title: 'The Bird Whisperer',
    desc: 'Travels with a flock of very loyal, very loud parrots.',
    weapon: 'parrot', ability: 'squawkStorm', cost: 700,
    stats: { moveSpeed: 0.1, magnet: 0.3 }, perk: '+10% Move Speed, +30% Magnet',
    look: { coat: '#d4882a', coatDark: '#7a4412', trim: '#ffe066', shirt: '#f8f0dc', pants: '#2b4a34', boots: '#241a12', skin: '#865336', hair: '#151010', hat: 'bandana', bandanaColor: '#289452', build: 'normal', accessory: 'parrot', glow: '#ffe066', face: { mood: 'beam', iris: '#3b2414', brow: 'soft', nose: 'broad', marks: 'stud' } },
    color: '#52e078',
  },
  jack: {
    id: 'jack', name: 'Iron Jack', title: 'The Unsinkable',
    desc: 'Survived seven shipwrecks by being heavier than the ship.',
    weapon: 'anchor', ability: 'anchorDrop', cost: 1000,
    stats: { armor: 2, maxHp: 30, moveSpeed: -0.08 }, perk: '+2 Armor, +30 Max HP, -8% Move Speed',
    look: { coat: '#6a7888', coatDark: '#36404e', trim: '#eab444', shirt: '#d8d4cc', pants: '#2c3442', boots: '#181c24', skin: '#d4a080', hair: '#b8c0c8', hat: 'helm', hatColor: '#7a8898', build: 'big', beard: true, beardColor: '#c8d0d8', accessory: 'hookHand', sashColor: '#b82c2c', glow: '#a8d0ff', face: { mood: 'scowl', iris: '#4c6070', brow: 'bushy', browColor: '#d8dee4', nose: 'broad', marks: 'scar' } },
    color: '#b0c8e0',
  },
  vex: {
    id: 'vex', name: 'Captain Vex', title: 'The Phantom',
    desc: 'Died once. Found it dull. Came back for the treasure.',
    weapon: 'lantern', ability: 'spectralForm', cost: null, unlockAchievement: 'clearCaldera',
    stats: { revival: 1, might: 0.1, cooldown: -0.1, maxHp: -20 }, perk: '+1 Revival, +10% Might, -10% Cooldown, -20 Max HP',
    look: { coat: '#1e4a58', coatDark: '#0e2834', trim: '#6effe2', shirt: '#b0f6ea', pants: '#132a36', boots: '#0a1820', skin: '#b4f4e4', hair: '#dcfff6', hat: 'captain', hatColor: '#16303c', feather: '#68ffe0', build: 'normal', ghost: true, glow: '#64ffe0', accessory: 'none', face: { mood: 'leer', brow: 'sharp', browColor: '#9fe8d8', marks: 'gaunt' } },
    color: '#64ffe0',
  },
};

export const CHARACTER_ORDER = ['mara', 'bartley', 'ishi', 'nerissa', 'kofi', 'jack', 'vex'];
