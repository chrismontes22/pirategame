// Passive items. `per` is added to the player's stats once per level.
export const PASSIVES = {
  captainsHat: { id: 'captainsHat', name: "Captain's Hat", icon: 'captainsHat', maxLevel: 5, per: { might: 0.1 }, desc: '+10% Might per level.' },
  spyglass:    { id: 'spyglass', name: 'Spyglass', icon: 'spyglass', maxLevel: 5, per: { area: 0.1 }, desc: '+10% Area per level.' },
  compass:     { id: 'compass', name: 'Compass', icon: 'compass', maxLevel: 5, per: { moveSpeed: 0.08 }, desc: '+8% Move Speed per level.' },
  hourglass:   { id: 'hourglass', name: 'Hourglass', icon: 'hourglass', maxLevel: 5, per: { cooldown: -0.07 }, desc: '-7% weapon Cooldown per level.' },
  powderHorn:  { id: 'powderHorn', name: 'Powder Horn', icon: 'powderHorn', maxLevel: 5, per: { speed: 0.1, duration: 0.1 }, desc: '+10% Projectile Speed and Duration per level.' },
  extraBarrel: { id: 'extraBarrel', name: 'Extra Barrel', icon: 'extraBarrel', maxLevel: 2, per: { amount: 1 }, desc: '+1 Projectile for every weapon per level.' },
  luckyCharm:  { id: 'luckyCharm', name: 'Lucky Charm', icon: 'luckyCharm', maxLevel: 5, per: { luck: 0.12 }, desc: '+12% Luck per level. Better drops, more choices.' },
  treasureMap: { id: 'treasureMap', name: 'Treasure Map', icon: 'treasureMap', maxLevel: 5, per: { greed: 0.15, growth: 0.06 }, desc: '+15% Gold and +6% XP gain per level.' },
  lodestone:   { id: 'lodestone', name: 'Lodestone', icon: 'lodestone', maxLevel: 5, per: { magnet: 0.3 }, desc: '+30% pickup range per level.' },
  ironHull:    { id: 'ironHull', name: 'Iron Hull', icon: 'ironHull', maxLevel: 5, per: { armor: 1, maxHp: 15 }, desc: '+1 Armor and +15 Max HP per level.' },
  grogFlask:   { id: 'grogFlask', name: 'Grog Flask', icon: 'grogFlask', maxLevel: 5, per: { recovery: 0.25 }, desc: 'Recover +0.25 HP per second per level.' },
  sharkTooth:  { id: 'sharkTooth', name: 'Shark Tooth', icon: 'sharkTooth', maxLevel: 5, per: { critChance: 0.05, critDamage: 0.15 }, desc: '+5% Crit Chance and +15% Crit Damage per level.' },
};
