// Persistent profile (meta progression, settings, stats) stored in localStorage.
const KEY = 'pirate-invasion.save.v1';

export function defaultSave() {
  return {
    version: 1,
    gold: 0,
    upgrades: {},                       // shop upgrade id -> rank
    unlockedCharacters: ['mara'],
    unlockedStages: ['shores'],
    clearedStages: [],
    cursedCleared: [],
    achievements: {},                   // id -> timestamp
    stats: {
      totalKills: 0, runs: 0, deaths: 0, victories: 0, totalGold: 0, playTime: 0,
      bossKills: 0, eliteKills: 0, highestLevel: 0, highestCombo: 0, longestRun: 0,
      evolutions: 0, treasures: 0, shrines: 0, chests: 0, goldCrabs: 0,
    },
    codex: { weapons: {}, passives: {}, enemies: {} },   // id -> count seen / killed
    settings: {
      master: 0.8, music: 0.55, sfx: 0.8,
      shake: 1, damageNumbers: true, mouseAim: true, mouseMove: true,
      particles: 'high', showFps: false, vibration: true, flashes: true,
      postFx: true, hitstop: true,
    },
    tutorialSeen: false,
    lastCharacter: 'mara',
    lastStage: 'shores',
  };
}

function deepMerge(base, extra) {
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return extra ?? base;
  const out = { ...base };
  if (typeof extra !== 'object' || extra === null) return out;
  for (const k of Object.keys(extra)) {
    out[k] = (k in base && typeof base[k] === 'object' && base[k] !== null && !Array.isArray(base[k]))
      ? deepMerge(base[k], extra[k]) : extra[k];
  }
  return out;
}

export class SaveManager {
  constructor() {
    this.data = defaultSave();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = deepMerge(defaultSave(), JSON.parse(raw));
    } catch (err) {
      console.warn('Save data could not be read, starting fresh.', err);
    }
  }

  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (err) { console.warn('Could not save', err); }
  }

  reset() {
    const settings = this.data.settings;
    this.data = defaultSave();
    this.data.settings = settings;
    this.save();
  }

  get settings() { return this.data.settings; }
  upgradeRank(id) { return this.data.upgrades[id] || 0; }
  hasAchievement(id) { return !!this.data.achievements[id]; }
  isCharacterUnlocked(id) { return this.data.unlockedCharacters.includes(id); }
  isStageUnlocked(id) { return this.data.unlockedStages.includes(id); }

  unlockCharacter(id) { if (!this.isCharacterUnlocked(id)) this.data.unlockedCharacters.push(id); }
  unlockStage(id) { if (!this.isStageUnlocked(id)) this.data.unlockedStages.push(id); }

  discover(kind, id, amount = 1) {
    const book = this.data.codex[kind];
    if (book) book[id] = (book[id] || 0) + amount;
  }
}
