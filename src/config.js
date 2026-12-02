// Global tunables. Gameplay balance lives in src/data/*; this file holds engine-level constants.
export const CONFIG = {
  FIXED_DT: 1 / 60,          // simulation step (seconds)
  MAX_STEPS_PER_FRAME: 5,    // avoid spiral-of-death after tab switches
  VIEW_HEIGHT: 600,          // world units visible vertically — tight heroic framing so characters & foes pop
  MAX_DPR: 2,
  RUN_LENGTH: 12 * 60,       // final boss arrives at this time (seconds)
  MAX_ENEMIES: 420,
  GEM_CAP: 240,              // beyond this, gems merge into a single big gem
  CHUNK_SIZE: 512,           // background chunk size (world units)
  MAX_WEAPONS: 6,
  MAX_PASSIVES: 6,
  WEAPON_MAX_LEVEL: 8,
  COMBO_WINDOW: 1.6,         // seconds between kills to keep a combo alive
  PLAYER_BASE_SPEED: 150,
  BASE_MAGNET: 85,
  DESPAWN_DISTANCE: 1500,    // enemies farther than this get relocated ahead of the player
};

/** XP required to go from `level` to `level + 1`. */
export function xpForLevel(level) {
  return Math.round(3 + level * 4.5 + Math.pow(level, 1.85) * 0.55);
}
