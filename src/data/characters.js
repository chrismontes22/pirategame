// Playable heroes. `stats` are additive modifiers on top of BASE_STATS (see game/stats.js).
export const CHARACTERS = {
  mara: {
    id: 'mara', name: 'Mara Flint', title: 'The Scarlet Captain',
    desc: 'A fearless captain who leads every boarding party from the front.',
    weapon: 'cutlass', ability: 'rallyingCry', cost: 0,
    stats: { might: 0.1 }, perk: '+10% Might',
    look: { coat: '#be242c', coatDark: '#621018', trim: '#f5c44c', shirt: '#fbf3e4', pants: '#27344a', boots: '#1f1918', skin: '#f2c5a6', hair: '#733118', hat: 'captain', hatColor: '#241d22', feather: '#fff7e8', build: 'slim', accessory: 'sash', sashColor: '#e0343a', weapon: 'cutlass', glow: '#ff6670', face: { style: 'feminine', beauty: true, mood: 'smirk', iris: '#38b552', brow: 'arched', lips: '#cc3b4c', nose: 'delicate', marks: 'hoop,blush' } },
    color: '#ff4a52',
  },
  bartley: {
    id: 'bartley', name: '"Boom" Bartley', title: 'Master Gunner',
    desc: 'Lost his eyebrows in three separate powder accidents. Regrets none of them.',
    weapon: 'cannon', ability: 'powderKeg', cost: 400,
    stats: { area: 0.15, maxHp: 10, moveSpeed: -0.05 }, perk: '+15% Area, +10 Max HP, -5% Move Speed',
    look: { coat: '#4f7a36', coatDark: '#28421a', trim: '#f2be46', shirt: '#efe2c4', pants: '#4d3a2c', boots: '#231b16', skin: '#d89a78', hair: '#4a2a16', hat: 'bandana', bandanaColor: '#cf2e26', goggles: true, build: 'stout', beard: true, beardColor: '#8c4218', accessory: 'powderBelt', weapon: 'blunderbuss', glow: '#ff9a38', face: { style: 'rugged', mood: 'grin', iris: '#5a3a22', brow: 'none', nose: 'bulb', goldTooth: true, marks: 'soot' } },
    color: '#ff963a',
  },
  ishi: {
    id: 'ishi', name: 'Ishi Kade', title: 'The Deadeye',
    desc: 'Never misses. Claims the eyepatch improves her focus.',
    weapon: 'flintlock', ability: 'deadeye', cost: 600,
    stats: { critChance: 0.1, speed: 0.1 }, perk: '+10% Crit Chance, +10% Projectile Speed',
    look: { coat: '#29589e', coatDark: '#142c54', trim: '#e8cf86', shirt: '#f6f2e8', pants: '#202636', boots: '#141720', skin: '#f3cbb0', hair: '#1d202c', hat: 'tricorn', hatColor: '#1f2c46', feather: '#d4e4f7', build: 'slim', eyepatch: true, accessory: 'longcoat', weapon: 'pistol', glow: '#66c2ff', face: { style: 'feminine', mood: 'smirk', iris: '#325a94', brow: 'sharp', lips: '#bd555c', nose: 'delicate', marks: 'mole' } },
    color: '#5cb0ff',
  },
  nerissa: {
    id: 'nerissa', name: 'Nerissa Brine', title: 'Tide Witch',
    desc: 'Speaks to the sea. Occasionally the sea answers back.',
    weapon: 'whirlpool', ability: 'tidalSurge', cost: 800,
    stats: { duration: 0.2, cooldown: -0.06, maxHp: -10 }, perk: '+20% Duration, -6% Cooldown, -10 Max HP',
    look: { coat: '#2e2248', coatDark: '#160f26', trim: '#72ffe8', shirt: '#4a356e', pants: '#1a142e', boots: '#120e20', skin: '#f4d6c8', hair: '#4c1c28', hat: 'hood', hatColor: '#251a3d', build: 'slim', accessory: 'shellNecklace', weapon: 'lantern', glow: '#46ffe0', face: { style: 'feminine', beauty: true, mood: 'serene', iris: '#2ae6d4', brow: 'arched', lips: '#c4324e', nose: 'delicate', marks: 'blush,mysticEyes' } },
    color: '#58f0e0',
  },
  kofi: {
    id: 'kofi', name: 'Kofi Ansah', title: 'The Bird Whisperer',
    desc: 'Travels with a flock of very loyal, very loud parrots.',
    weapon: 'parrot', ability: 'squawkStorm', cost: 700,
    stats: { moveSpeed: 0.1, magnet: 0.3 }, perk: '+10% Move Speed, +30% Magnet',
    look: { coat: '#da8a24', coatDark: '#7c4410', trim: '#ffe066', shirt: '#f8f0dc', pants: '#2b4a34', boots: '#241a12', skin: '#804c30', hair: '#181212', hat: 'bandana', bandanaColor: '#24924f', build: 'normal', accessory: 'parrot', weapon: 'sabre', glow: '#ffe066', face: { style: 'masculine', mood: 'beam', iris: '#382012', brow: 'soft', nose: 'broad', marks: 'stud' } },
    color: '#52e078',
  },
  jack: {
    id: 'jack', name: 'Iron Jack', title: 'The Unsinkable',
    desc: 'Survived seven shipwrecks by being heavier than the ship.',
    weapon: 'anchor', ability: 'anchorDrop', cost: 1000,
    stats: { armor: 2, maxHp: 30, moveSpeed: -0.08 }, perk: '+2 Armor, +30 Max HP, -8% Move Speed',
    look: { coat: '#5c6f84', coatDark: '#2f3b4a', trim: '#eab444', shirt: '#d6d2c8', pants: '#2c3442', boots: '#181c24', skin: '#d4a080', hair: '#cfd6de', hat: 'none', hatColor: '#5c6f84', build: 'big', beard: true, beardColor: '#dde3ea', armour: false, accessory: 'hookHand', weapon: 'hook', sashColor: '#b82c2c', glow: '#a8d0ff', face: { style: 'rugged', mood: 'scowl', iris: '#4a6275', brow: 'bushy', browColor: '#e2e8ee', nose: 'broad', marks: 'scar' } },
    color: '#b0c8e0',
  },
  vex: {
    id: 'vex', name: 'Captain Vex', title: 'The Phantom',
    desc: 'Died once. Found it dull. Came back for the treasure.',
    weapon: 'lantern', ability: 'spectralForm', cost: null, unlockAchievement: 'clearCaldera',
    stats: { revival: 1, might: 0.1, cooldown: -0.1, maxHp: -20 }, perk: '+1 Revival, +10% Might, -10% Cooldown, -20 Max HP',
    look: { coat: '#183d4c', coatDark: '#0c202a', trim: '#6effe2', shirt: '#b0f6ea', pants: '#132a36', boots: '#0a1820', skin: '#aef7e8', hair: '#dcfff6', hat: 'captain', hatColor: '#122630', feather: '#68ffe0', build: 'normal', ghost: true, glow: '#64ffe0', accessory: 'none', weapon: 'spectralCutlass', face: { style: 'spectral', mood: 'leer', brow: 'sharp', browColor: '#9fe8d8', marks: 'gaunt' } },
    color: '#64ffe0',
  },
};

export const CHARACTER_ORDER = ['mara', 'bartley', 'ishi', 'nerissa', 'kofi', 'jack', 'vex'];
