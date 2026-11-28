// Enemy definitions. hp/damage are base values, scaled by stage and time in game/Spawner.js.
// behavior: see game/behaviors.js. colors: [main, accent] used for particles.
export const ENEMIES = {
  crab:      { name: 'Sand Crab', sprite: 'crab', hp: 8, speed: 82, damage: 6, radius: 11, xp: 1, behavior: 'skitter', colors: ['#7c4a34', '#c8b08a'] },
  rat:       { name: 'Bilge Rat', sprite: 'rat', hp: 5, speed: 118, damage: 4, radius: 8, xp: 1, behavior: 'chase', colors: ['#4d443b', '#6e1a16'] },
  swab:      { name: 'Skeleton Swab', sprite: 'swab', hp: 16, speed: 68, damage: 8, radius: 13, xp: 2, behavior: 'chase', undead: true, colors: ['#b5a785', '#86f2c8'] },
  gull:      { name: 'Cursed Gull', sprite: 'gull', hp: 10, speed: 108, damage: 6, radius: 11, xp: 1, behavior: 'zigzag', flying: true, undead: true, colors: ['#a8a69c', '#86f2c8'] },
  monkey:    { name: 'Powder Monkey', sprite: 'monkey', hp: 14, speed: 112, damage: 18, radius: 11, xp: 3, behavior: 'exploder', colors: ['#4b3b2d', '#ffa64a'] },
  musketeer: { name: 'Skeleton Musketeer', sprite: 'musketeer', hp: 24, speed: 52, damage: 9, radius: 13, xp: 4, behavior: 'ranged', undead: true, range: 300, fireRate: 2.6, shotSpeed: 190, colors: ['#9c9076', '#86f2c8'] },
  brute:     { name: 'Brute Bosun', sprite: 'brute', hp: 130, speed: 46, damage: 16, radius: 22, xp: 12, behavior: 'chase', heavy: true, undead: true, colors: ['#646a58', '#3e4a2c'] },
  drowned:   { name: 'Drowned Sailor', sprite: 'drowned', hp: 42, speed: 52, damage: 12, radius: 15, xp: 4, behavior: 'chase', splits: { into: 'wisp', count: 2 }, undead: true, colors: ['#8b9d93', '#4a6a66'] },
  wisp:      { name: 'Drowned Wisp', sprite: 'wisp', hp: 8, speed: 96, damage: 5, radius: 8, xp: 1, behavior: 'zigzag', flying: true, ghostly: true, colors: ['#5cd0b0', '#d8fff0'] },
  siren:     { name: 'Siren', sprite: 'siren', hp: 48, speed: 58, damage: 8, radius: 15, xp: 8, behavior: 'caster', range: 320, fireRate: 3.2, shotSpeed: 150, heals: true, colors: ['#3d5856', '#8ff0d4'] },
  swordfish: { name: 'Marlin Knight', sprite: 'swordfish', hp: 58, speed: 60, damage: 18, radius: 16, xp: 7, behavior: 'charger', colors: ['#565c61', '#d8dcd8'] },
  jelly:     { name: 'Storm Jelly', sprite: 'jelly', hp: 52, speed: 36, damage: 10, radius: 15, xp: 6, behavior: 'pulse', flying: true, colors: ['#5d4e78', '#8af2ff'] },
  ghost:     { name: 'Phantom Buccaneer', sprite: 'ghost', hp: 36, speed: 80, damage: 10, radius: 14, xp: 4, behavior: 'chase', ghostly: true, flying: true, undead: true, colors: ['#9fb5ad', '#86f2c8'] },
  imp:       { name: 'Magma Imp', sprite: 'imp', hp: 32, speed: 94, damage: 10, radius: 11, xp: 3, behavior: 'skitter', colors: ['#3b2f2a', '#ff8a2a'] },
  golem:     { name: 'Obsidian Golem', sprite: 'golem', hp: 320, speed: 38, damage: 24, radius: 26, xp: 25, behavior: 'chase', heavy: true, colors: ['#2c2933', '#ff8a2a'] },
  cultist:   { name: 'Kraken Cultist', sprite: 'cultist', hp: 72, speed: 50, damage: 12, radius: 14, xp: 8, behavior: 'caster', range: 340, fireRate: 2.8, shotSpeed: 170, homing: true, colors: ['#46303e', '#c27ae8'] },
  goldcrab:  { name: 'Gilded Crab', sprite: 'goldcrab', hp: 180, speed: 150, damage: 0, radius: 13, xp: 10, behavior: 'flee', colors: ['#a8843a', '#f0dca0'] },
  tentacle:  { name: 'Kraken Tentacle', sprite: 'tentacle', hp: 420, speed: 0, damage: 22, radius: 22, xp: 5, behavior: 'tentacle', heavy: true, colors: ['#c0405a', '#ff9a4a'] },
  barrel:    { name: 'Barrel', sprite: 'barrel', hp: 1, speed: 0, damage: 0, radius: 13, xp: 0, behavior: 'static', prop: true, colors: ['#6b5038', '#a88a64'] },
  crate:     { name: 'Crate', sprite: 'crate', hp: 1, speed: 0, damage: 0, radius: 13, xp: 0, behavior: 'static', prop: true, colors: ['#7a5d40', '#b0946c'] },

  // --- Bosses -----------------------------------------------------------------
  grogmaw:    { name: 'Grogmaw the Bosun', sprite: 'brute', scale: 2.4, hp: 5000, speed: 54, damage: 24, radius: 44, xp: 150, behavior: 'boss', boss: 'brute', heavy: true, undead: true, colors: ['#6f8a6a', '#ffcc55'] },
  barnacle:   { name: 'Captain Barnacle', sprite: 'barnacle', scale: 1, hp: 24000, speed: 60, damage: 30, radius: 52, xp: 500, behavior: 'boss', boss: 'barnacle', heavy: true, final: true, colors: ['#e0623a', '#ffd27a'] },
  matron:     { name: 'The Brine Matron', sprite: 'siren', scale: 2.3, hp: 9000, speed: 62, damage: 22, radius: 36, xp: 250, behavior: 'boss', boss: 'siren', heavy: true, colors: ['#3fd6c0', '#c86ae0'] },
  admiral:    { name: 'The Drowned Admiral', sprite: 'admiral', scale: 1, hp: 38000, speed: 70, damage: 32, radius: 44, xp: 800, behavior: 'boss', boss: 'admiral', heavy: true, final: true, ghostly: true, colors: ['#7dffe0', '#3a5aa0'] },
  forgeheart: { name: 'Forgeheart', sprite: 'golem', scale: 2.2, hp: 14000, speed: 44, damage: 30, radius: 56, xp: 400, behavior: 'boss', boss: 'golem', heavy: true, colors: ['#3a3040', '#ff7a2a'] },
  kraken:     { name: 'The Molten Kraken', sprite: 'kraken', scale: 1, hp: 52000, speed: 34, damage: 36, radius: 70, xp: 1500, behavior: 'boss', boss: 'kraken', heavy: true, final: true, colors: ['#c0405a', '#ff9a4a'] },
};

for (const [id, def] of Object.entries(ENEMIES)) def.id = id;
