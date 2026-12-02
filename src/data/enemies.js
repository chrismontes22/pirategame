// Enemy definitions. hp/damage are base values, scaled by stage and time in game/Spawner.js.
// behavior: see game/behaviors.js. colors: [main, accent] used for particles.
export const ENEMIES = {
  crab:      { name: 'Sand Crab', sprite: 'crab', hp: 12, speed: 86, damage: 8, radius: 11, xp: 1, behavior: 'skitter', colors: ['#e04832', '#ffe0b0'] },
  rat:       { name: 'Bilge Rat', sprite: 'rat', hp: 8, speed: 124, damage: 6, radius: 8, xp: 1, behavior: 'chase', colors: ['#8a7462', '#ff6448'] },
  swab:      { name: 'Skeleton Swab', sprite: 'swab', hp: 24, speed: 74, damage: 11, radius: 13, xp: 2, behavior: 'chase', undead: true, colors: ['#f2ead2', '#4eff7a'] },
  gull:      { name: 'Cursed Gull', sprite: 'gull', hp: 15, speed: 114, damage: 8, radius: 11, xp: 1, behavior: 'zigzag', flying: true, undead: true, colors: ['#dce8ec', '#4eff7a'] },
  monkey:    { name: 'Powder Monkey', sprite: 'monkey', hp: 21, speed: 118, damage: 22, radius: 11, xp: 3, behavior: 'exploder', colors: ['#8a5a3c', '#ffaa38'] },
  musketeer: { name: 'Skeleton Musketeer', sprite: 'musketeer', hp: 36, speed: 58, damage: 12, radius: 13, xp: 4, behavior: 'ranged', aimed: true, undead: true, range: 300, fireRate: 4.8, shotSpeed: 190, colors: ['#3c72b8', '#4eff7a'] },
  brute:     { name: 'Brute Bosun', sprite: 'brute', hp: 185, speed: 51, damage: 22, radius: 22, xp: 12, behavior: 'slammer', slam: 82, heavy: true, undead: true, colors: ['#72b068', '#4eff7a'] },
  drowned:   { name: 'Drowned Sailor', sprite: 'drowned', hp: 62, speed: 57, damage: 16, radius: 15, xp: 4, behavior: 'chase', splits: { into: 'wisp', count: 2 }, undead: true, colors: ['#62d8b4', '#4eff7a'] },
  wisp:      { name: 'Drowned Wisp', sprite: 'wisp', hp: 12, speed: 102, damage: 7, radius: 8, xp: 1, behavior: 'zigzag', flying: true, ghostly: true, colors: ['#58ffd4', '#e4fff8'] },
  siren:     { name: 'Siren', sprite: 'siren', hp: 72, speed: 64, damage: 11, radius: 15, xp: 8, behavior: 'caster', range: 320, fireRate: 5.8, shotSpeed: 150, heals: true, colors: ['#2ed0be', '#7affea'] },
  swordfish: { name: 'Marlin Knight', sprite: 'swordfish', hp: 85, speed: 66, damage: 23, radius: 16, xp: 7, behavior: 'charger', colors: ['#4a8ad8', '#eef6ff'] },
  jelly:     { name: 'Storm Jelly', sprite: 'jelly', hp: 78, speed: 42, damage: 14, radius: 15, xp: 6, behavior: 'pulse', flying: true, colors: ['#9068e8', '#78f2ff'] },
  ghost:     { name: 'Phantom Buccaneer', sprite: 'ghost', hp: 52, speed: 86, damage: 14, radius: 14, xp: 4, behavior: 'chase', ghostly: true, flying: true, undead: true, colors: ['#7effd8', '#4eff7a'] },
  imp:       { name: 'Magma Imp', sprite: 'imp', hp: 48, speed: 100, damage: 14, radius: 11, xp: 3, behavior: 'skitter', colors: ['#58342e', '#ff8c28'] },
  golem:     { name: 'Obsidian Golem', sprite: 'golem', hp: 450, speed: 43, damage: 32, radius: 26, xp: 25, behavior: 'slammer', slam: 108, slamColor: '#ff7a2a', heavy: true, colors: ['#3a344a', '#ff902a'] },
  cultist:   { name: 'Kraken Cultist', sprite: 'cultist', hp: 105, speed: 56, damage: 16, radius: 14, xp: 8, behavior: 'caster', range: 340, fireRate: 5.4, shotSpeed: 170, homing: true, marks: true, colors: ['#78388a', '#e088ff'] },
  goldcrab:  { name: 'Gilded Crab', sprite: 'goldcrab', hp: 180, speed: 150, damage: 0, radius: 13, xp: 10, behavior: 'flee', colors: ['#f4c83c', '#fff4b0'] },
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
