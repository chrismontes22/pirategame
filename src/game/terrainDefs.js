// Gameplay description of each stage's ground. The same numbers drive the terrain shader
// (render/terrainGL.js), so what you see is exactly what blocks you.
//   field: domain-warped noise n(x, y) in ~[0, 1] (see core/noise.js warped())
//   block: 'below' -> n < blockAt is impassable liquid (deep water / bog); 'above' -> n > blockAt (lava)
//   shore: where the liquid begins (wading starts) ; slow: speed multiplier for walkers in shallow liquid
export const TERRAIN_DEFS = {
  shores: {
    scale: 900, warp: 1.1, oct: 4,
    block: 'below', blockAt: 0.40, shore: 0.43, slow: 0.72,
    fluid: 'water', wade: true,
  },
  cove: {
    scale: 650, warp: 1.2, oct: 4,
    block: 'below', blockAt: 0.37, shore: 0.40, slow: 0.7,
    fluid: 'bog', wade: true,
    pathScale: 1100, pathWidth: 0.013,
  },
  caldera: {
    scale: 600, warp: 1.25, oct: 4,
    block: 'above', blockAt: 0.62, shore: 0.62, hot: 0.585, slow: 1,
    fluid: 'lava', wade: false,
  },
};

export const STAGE_INDEX = { shores: 0, cove: 1, caldera: 2 };

// How each creature moves over terrain: walk (blocked by liquid and obstacles), swim (enters
// water/bog freely), lava (wades through lava), fly (ignores the ground), free (bosses etc.).
export const MOVE_MODE = {
  crab: 'swim', goldcrab: 'swim', drowned: 'swim', siren: 'swim', swordfish: 'swim',
  imp: 'lava', tentacle: 'free', barrel: 'free', crate: 'free',
};

/** Movement mode of an enemy definition. */
export function moveModeOf(def) {
  if (def.behavior === 'boss') return 'free';
  if (def.flying || def.ghostly) return 'fly';
  return MOVE_MODE[def.id] || 'walk';
}
