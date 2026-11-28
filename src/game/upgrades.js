import { CONFIG } from '../config.js';
import { weightedPick, rand } from '../core/math.js';
import { WEAPONS, BASE_WEAPON_IDS, describeLevel } from '../data/weapons.js';
import { PASSIVES } from '../data/passives.js';

// Level-up choice generation, evolutions and treasure chest contents.

/** Evolutions whose requirements are met: [{ weapon, into }] */
export function availableEvolutions(player) {
  const out = [];
  for (const w of player.weapons) {
    const evo = w.def.evolution;
    if (!evo || !w.isMax) continue;
    if (player.passives.some((p) => p.def.id === evo.requires)) out.push({ weapon: w, into: WEAPONS[evo.into] });
  }
  return out;
}

function weaponChoice(player, def) {
  const owned = player.weapons.find((w) => w.id === def.id);
  if (owned) {
    const delta = def.levels[owned.level - 1];
    return { kind: 'weapon', id: def.id, icon: def.icon, name: def.name, level: owned.level + 1, isNew: false, desc: describeLevel(def, delta), type: 'Weapon' };
  }
  return { kind: 'weapon', id: def.id, icon: def.icon, name: def.name, level: 1, isNew: true, desc: def.desc, type: 'Weapon', evolvesWith: def.evolution?.requires };
}

function passiveChoice(player, def) {
  const owned = player.passives.find((p) => p.def.id === def.id);
  return { kind: 'passive', id: def.id, icon: def.icon, name: def.name, level: owned ? owned.level + 1 : 1, isNew: !owned, desc: def.desc, type: 'Item' };
}

/** All candidate upgrades with weights. */
function candidates(world, { ownedOnly = false } = {}) {
  const p = world.player, banned = world.banished;
  const list = [];
  for (const ev of availableEvolutions(p)) list.push({ w: 40, c: { kind: 'evolution', id: ev.into.id, from: ev.weapon.id, icon: ev.into.icon, name: ev.into.name, level: 1, isNew: true, desc: ev.into.desc, type: 'Evolution' } });
  for (const w of p.weapons) if (!w.isMax && !w.def.evolved) list.push({ w: 10, c: weaponChoice(p, w.def) });
  for (const pa of p.passives) if (pa.level < pa.def.maxLevel) list.push({ w: 8, c: passiveChoice(p, pa.def) });
  if (!ownedOnly) {
    if (p.weapons.length < CONFIG.MAX_WEAPONS) {
      for (const id of BASE_WEAPON_IDS) {
        if (banned.has(id) || p.weapons.some((w) => w.id === id || w.def.id === WEAPONS[id].evolution?.into)) continue;
        list.push({ w: 6, c: weaponChoice(p, WEAPONS[id]) });
      }
    }
    if (p.passives.length < CONFIG.MAX_PASSIVES) {
      for (const def of Object.values(PASSIVES)) {
        if (banned.has(def.id) || p.passives.some((x) => x.def.id === def.id)) continue;
        // gently favour passives that would enable an evolution for a held weapon
        const synergy = p.weapons.some((w) => w.def.evolution?.requires === def.id) ? 4 : 0;
        list.push({ w: 5 + synergy, c: passiveChoice(p, def) });
      }
    }
  }
  return list.filter((x) => !banned.has(x.c.id));
}

export function rollChoices(world) {
  const p = world.player;
  const count = Math.random() < Math.min(0.9, 0.08 + (p.stats.luck - 1) * 0.6) ? 4 : 3;
  const pool = candidates(world);
  const picks = [];
  while (picks.length < count && pool.length) {
    const chosen = weightedPick(pool, (x) => x.w);
    picks.push(chosen.c);
    pool.splice(pool.indexOf(chosen), 1);
  }
  if (!picks.length) {
    picks.push({ kind: 'gold', id: 'gold', icon: 'coin', name: 'Bag of Doubloons', desc: 'Gain 30 gold.', type: 'Bonus', value: 30 });
    picks.push({ kind: 'food', id: 'food', icon: 'food', name: 'Hearty Stew', desc: 'Restore 40 health.', type: 'Bonus', value: 40 });
  }
  return picks;
}

/** Applies a choice to the run. Returns a short result string for UI feedback. */
export function applyChoice(world, c) {
  const p = world.player;
  switch (c.kind) {
    case 'weapon': {
      const owned = p.weapons.find((w) => w.id === c.id);
      if (owned) owned.level++;
      else world.addWeapon(c.id);
      break;
    }
    case 'passive': {
      const owned = p.passives.find((x) => x.def.id === c.id);
      if (owned) owned.level++;
      else { p.passives.push({ def: PASSIVES[c.id], level: 1 }); world.game.save.discover('passives', c.id); }
      p.recompute();
      break;
    }
    case 'evolution': world.evolveWeapon(c.from, c.id); break;
    case 'gold': world.addGold(c.value * p.stats.greed); break;
    case 'food': p.heal(c.value); break;
  }
}

/** Contents of a treasure chest: evolutions first, then upgrades to owned items, plus gold. */
export function rollChest(world, tier = 'normal') {
  const p = world.player;
  let count = 1;
  const luck = p.stats.luck;
  if (tier === 'final') count = 5;
  else if (tier === 'boss') count = 3;
  else if (Math.random() < 0.06 * luck) count = 5;
  else if (Math.random() < 0.22 * luck) count = 3;
  const items = [];
  // simulate sequential application so a chest can't offer the same upgrade beyond max
  const levels = new Map();
  for (let i = 0; i < count; i++) {
    const evos = availableEvolutions(p).filter((e) => !items.some((it) => it.from === e.weapon.id));
    if (evos.length) {
      const ev = evos[0];
      items.push({ kind: 'evolution', id: ev.into.id, from: ev.weapon.id, icon: ev.into.icon, name: ev.into.name, desc: ev.into.desc, type: 'Evolution' });
      continue;
    }
    const pool = candidates(world, { ownedOnly: true }).filter((x) => x.c.kind !== 'evolution').filter((x) => {
      const owned = x.c.kind === 'weapon' ? p.weapons.find((w) => w.id === x.c.id) : p.passives.find((q) => q.def.id === x.c.id);
      const max = x.c.kind === 'weapon' ? owned.maxLevel : owned.def.maxLevel;
      const cur = (levels.get(x.c.id) ?? owned.level);
      return cur < max;
    });
    if (!pool.length) break;
    const chosen = weightedPick(pool, (x) => x.w).c;
    const owned = chosen.kind === 'weapon' ? p.weapons.find((w) => w.id === chosen.id) : p.passives.find((q) => q.def.id === chosen.id);
    const cur = levels.get(chosen.id) ?? owned.level;
    levels.set(chosen.id, cur + 1);
    const def = chosen.kind === 'weapon' ? owned.def : owned.def;
    items.push({ ...chosen, level: cur + 1, desc: chosen.kind === 'weapon' ? describeLevel(def, def.levels[cur - 1]) : def.desc });
  }
  const gold = Math.round((tier === 'final' ? rand(250, 350) : tier === 'boss' ? rand(100, 160) : rand(25, 60)) * p.stats.greed * world.stage.goldMult * (world.opts.cursed ? 1.5 : 1));
  return { items, gold, tier };
}
