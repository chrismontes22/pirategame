// Shared combat-effects budget.
//
// Late in a run a strong build fires hundreds of hits per second; if every hit spawned its full set of
// sparks, damage numbers, lights, screen shake and hit-stop, the screen turned into a wall of light
// (enemies and terrain disappear) and particle drawing alone dropped the frame rate to ~40 fps.
// World.updateFxBudget() measures how busy the fight is and publishes it here; effect code scales itself
// down with it, so quiet moments keep their full punch and a crowded screen stays readable and fast.
export const FX = {
  busy: 0,      // 0 calm .. 1 saturated (hits per second, player projectiles, live particles)
  alpha: 1,     // opacity multiplier for the player's own glowing attack effects
  hitRate: 0,   // smoothed weapon hits per second (debug readout)
};

/** Scales an effect's particle count down as the fight gets busy (keeps at least 35%). */
export function fxCount(n) { return n * (1 - 0.65 * FX.busy); }

/** True with a probability that falls from 1 (calm) to 1 - drop (saturated): for optional extras. */
export function fxChance(drop = 0.7) { return Math.random() >= drop * FX.busy; }
