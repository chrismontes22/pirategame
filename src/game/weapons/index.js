import { WEAPONS } from '../../data/weapons.js';
import { Cutlass, Anchor, Lantern } from './melee.js';
import { Flintlock, Harpoon, ChainShot } from './ranged.js';
import { Lightning, Whirlpool, Doubloons } from './arcane.js';
import { Cannon, RumBomb } from './explosive.js';
import { ParrotFlock } from './companions.js';

// Maps a weapon definition's `kind` to its behaviour class.
const KINDS = {
  cutlass: Cutlass, anchor: Anchor, lantern: Lantern,
  flintlock: Flintlock, harpoon: Harpoon, chainshot: ChainShot,
  lightning: Lightning, whirlpool: Whirlpool, doubloons: Doubloons,
  cannon: Cannon, rumbomb: RumBomb,
  parrot: ParrotFlock,
};

export function createWeapon(world, id, opts) {
  const def = WEAPONS[id];
  if (!def) throw new Error('Unknown weapon ' + id);
  const Cls = KINDS[def.kind];
  return new Cls(world, def, opts);
}

export { ParrotFlock };
