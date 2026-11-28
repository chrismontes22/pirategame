import { ACHIEVEMENTS } from '../data/achievements.js';

// Checks achievement conditions against career stats + the live run, grants rewards and notifies the UI.
export class AchievementTracker {
  constructor(game) { this.game = game; }

  check(run = null) {
    const save = this.game.save.data;
    const s = save.stats;
    const stats = run ? {
      ...s,
      totalKills: s.totalKills + run.kills, totalGold: s.totalGold + run.gold, evolutions: s.evolutions + run.evolutions,
      eliteKills: s.eliteKills + run.elites, bossKills: s.bossKills + run.bosses, treasures: s.treasures + run.treasures,
      shrines: s.shrines + run.shrines, goldCrabs: s.goldCrabs + run.goldCrabs,
    } : s;
    for (const a of ACHIEVEMENTS) {
      if (save.achievements[a.id]) continue;
      let ok = false;
      try { ok = a.check({ save, stats, run }); } catch { ok = false; }
      if (ok) this.unlock(a);
    }
  }

  unlock(a) {
    const g = this.game, save = g.save;
    save.data.achievements[a.id] = Date.now();
    const r = a.reward || {};
    const notes = [];
    if (r.gold) { save.data.gold += r.gold; notes.push(`+${r.gold} gold`); }
    if (r.unlockStage) { save.unlockStage(r.unlockStage); notes.push('New stage unlocked'); }
    if (r.unlockCharacter) { save.unlockCharacter(r.unlockCharacter); notes.push('New hero unlocked'); }
    save.save();
    g.audio.play('achievement');
    g.ui.toast({ icon: a.icon, title: 'Achievement: ' + a.name, text: a.desc + (notes.length ? ' — ' + notes.join(', ') : '') });
  }
}
