// Automated smoke test / bot. Open index.html?autotest&t=120&char=mara&stage=shores&god&give=cannon,lightning&evo
// The bot moves around, picks the first upgrade, opens chests and reports errors and timings into #autotest-report.
import { CONFIG } from '../config.js';
import { WEAPONS } from '../data/weapons.js';
import { PASSIVES } from '../data/passives.js';
import { atlasStats } from '../render/atlas.js';
window.__atlasStats = atlasStats;

export function runAutotest(game, params) {
  const errors = [];
  const pushErr = errors.push.bind(errors);
  errors.push = (m) => { if (errors.length < 12 && !errors.includes(m)) pushErr(m); return errors.length; };
  window.addEventListener('error', (e) => errors.push(String(e.message) + ' @' + e.filename + ':' + e.lineno));
  window.addEventListener('unhandledrejection', (e) => errors.push('rejection: ' + (e.reason?.stack || e.reason)));
  const origErr = console.error.bind(console);
  console.error = (...a) => { errors.push(a.map((x) => (x && x.stack) || String(x)).join(' ')); origErr(...a); };

  const target = Number(params.get('t') || 90);
  window.__ctxLost = 0;
  document.getElementById('game').addEventListener('contextlost', () => window.__ctxLost++);
  document.getElementById('game').addEventListener('contextrestored', () => window.__ctxLost += 100);
  window.__dbg = Object.fromEntries((params.get('dbg') || '').split(',').filter(Boolean).map((k) => [k, true]));
  if (window.__dbg.nohud) document.getElementById('hud').style.display = 'none';
  if (params.has('rscale')) game.renderer.setQuality(Number(params.get('rscale')));
  const startAt = Number(params.get('start') || 0);
  const speed = Number(params.get('speed') || 8);
  const god = params.has('god');
  const report = { errors, levelups: 0, chests: 0, picks: [] };
  const timing = { upd: 0, updN: 0, ren: 0, renN: 0, fpsMin: 999, fpsSum: 0, fpsN: 0 };
  setInterval(() => { if (game.world && game.state === 'playing') { timing.fpsMin = Math.min(timing.fpsMin, game.fps); timing.fpsSum += game.fps; timing.fpsN++; } }, 500);

  if (params.has('menu')) {
    const scr = params.get('screen');
    if (params.has('rich')) { game.save.data.gold = 5000; game.save.data.upgrades = { might: 2, maxHp: 3, luck: 1 }; game.save.unlockStage('cove'); game.save.data.clearedStages = ['shores']; }
    const open = { chars: () => game.ui.showCharacterSelect(), stages: () => game.ui.showStageSelect('mara'), shop: () => game.ui.showShop(), codex: () => game.ui.showCodex(), ach: () => game.ui.showAchievements(), settings: () => game.ui.showSettings() };
    setTimeout(() => open[scr]?.(), 300);
    if (params.has('tab')) setTimeout(() => game.ui.screen?.onTab?.(Number(params.get('tab'))), 600);
    setTimeout(() => finish('menu'), Number(params.get('wait') || 1500));
    return;
  }

  game.save.data.tutorialSeen = true;
  game.startRun({ characterId: params.get('char') || 'mara', stageId: params.get('stage') || 'shores', endless: params.has('endless'), cursed: params.has('cursed') });

  const wait = setInterval(() => {
    const w = game.world;
    if (!w) return;
    clearInterval(wait);
    const origRender = w.render.bind(w);
    w.render = (r) => { if (params.has('norender')) return; const t0 = performance.now(); origRender(r); timing.ren += performance.now() - t0; timing.renN++; };
    if (startAt) {
      w.time = startAt;
      w.spawner.eventIdx = w.stage.events.findIndex((e) => e.t >= startAt - 1);
      if (w.spawner.eventIdx < 0) w.spawner.eventIdx = w.stage.events.length;
      w.player.addXp(4000);
    }
    for (const id of (params.get('give') || '').split(',').filter(Boolean)) if (WEAPONS[id]) w.addWeapon(id);
    // runtime-toggleable render skipping for performance bisection (window.__skip = new Set([...]))
    window.__skip = new Set();
    const skip = (obj, name, key) => { const f = obj[name]; obj[name] = function (...a) { if (window.__skip.has(key)) return; return f.apply(this, a); }; };
    skip(w.background, 'draw', 'bg'); skip(w.background, 'drawAnimated', 'bganim'); skip(w.background, 'drawCanopies', 'canopy'); skip(w.background, 'drawEmissive', 'bgemis');
    skip(w.lighting, 'render', 'light'); skip(w.particles, 'draw', 'particles'); skip(w.fx, 'drawGround', 'fxground'); skip(w.fx, 'drawEmissive', 'fxemis');
    skip(w.texts, 'draw', 'texts'); skip(w.weather, 'drawWorld', 'weather'); skip(w.weather, 'drawOverlay', 'weather2'); skip(w.renderer, 'drawVignette', 'vignette');
    skip(w.renderer, 'drawHurtOverlay', 'overlay'); skip(w, 'drawIndicators', 'indicators'); skip(w.player, 'draw', 'player'); skip(w.hazards, 'drawGround', 'hazards');
    skip(w.events, 'draw', 'events');
    const enemyProto = Object.getPrototypeOf(w.spawnEnemy('barrel', 99999, 99999)); skip(enemyProto, 'draw', 'enemies'); skip(enemyProto, 'drawEmissive', 'enemyemis');
    const pk = w.addPickup('coin', 99999, 99999); const pkProto = Object.getPrototypeOf(pk); skip(pkProto, 'draw', 'pickups'); skip(pkProto, 'drawEmissive', 'pickupemis');
    import('../game/projectiles.js').then((m) => { for (const C of [m.Projectile, m.Bullet, m.SlashArc, m.Lob, m.Boomerang, m.Zone, m.ChainBall]) { if (Object.hasOwn(C.prototype, 'drawLit')) skip(C.prototype, 'drawLit', 'proj'); if (Object.hasOwn(C.prototype, 'drawEmissive')) skip(C.prototype, 'drawEmissive', 'projemis'); } skip(m.EnemyShot.prototype, 'draw', 'shots'); skip(m.EnemyShot.prototype, 'drawEmissive', 'shots'); });
    const patchW = () => { for (const wp of w.player.weapons) if (!wp.__p) { wp.__p = 1; skip(wp, 'drawLit', 'weapons'); skip(wp, 'drawEmissive', 'weapons'); } };
    setInterval(patchW, 500);
    if (params.has('passives')) for (const id of Object.keys(PASSIVES).slice(0, 6)) w.player.passives.push({ def: PASSIVES[id], level: 2 });
    if (params.has('evo')) for (const wp of w.player.weapons) { wp.level = wp.maxLevel; const e = wp.def.evolution; if (e) w.evolveWeapon(wp.id, e.into); }
    if (params.has('boss')) {
      w.spawner.runEvent({ type: 'finalBoss', enemy: params.get('boss') });
      if (params.has('bosshp') && w.boss) { w.boss.maxHp *= Number(params.get('bosshp')); w.boss.hp = w.boss.maxHp; w.boss.x = w.player.x + 160; w.boss.y = w.player.y; }
    }
    if (params.has('noweather')) w.weather.kind = 'none';
    w.player.recompute();
    let dirT = 0, dir = 0;
    const tick = setInterval(() => {
      try {
        if (params.has('stopat') && w.time >= Number(params.get('stopat'))) {
          const what = params.get('show');
          if (what === 'levelup') { w.pendingLevelUps = 1; game.checkInterrupts(); }
          if (what === 'chest') { w.pendingChests.push({ tier: params.get('tier') || 'boss' }); game.checkInterrupts(); }
          if (what === 'pause') game.pause();
          if (what === 'results') game.endRun(params.has('win'));
          if (what === 'victory') { w.victoryPending = true; game.checkInterrupts(); }
          clearInterval(tick); finish('stopat'); return;
        }
        if (game.state === 'levelup') { const c = document.querySelector('.choice-card'); report.picks.push(c?.querySelector('.card-name')?.textContent); report.levelups++; c?.click(); }
        if (game.state === 'chest') { report.chests++; game.ui.screen?.onConfirm?.(); game.ui.screen?.onConfirm?.(); }
        if (game.state === 'paused') game.resume();
        if (game.state === 'results') { finish('results'); clearInterval(tick); return; }
        if (game.state !== 'playing') return;
        const keys = game.input.keys;
        dirT -= 1;
        if (dirT <= 0) { dirT = 40 + Math.random() * 60; dir = (dir + 1 + ((Math.random() * 3) | 0)) % 8; }
        keys.clear();
        const map = [['KeyD'], ['KeyD', 'KeyS'], ['KeyS'], ['KeyS', 'KeyA'], ['KeyA'], ['KeyA', 'KeyW'], ['KeyW'], ['KeyW', 'KeyD']];
        const chest = w.pickups.find((pk) => (pk.type === 'chest' || pk.type === 'chestGold') && !pk.dead) || w.events.objects[0];
        if (chest) { // head for treasure / shrines like a player would
          const a = Math.atan2(chest.y - w.player.y, chest.x - w.player.x);
          dir = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
          for (const k of map[dir]) keys.add(k);
        } else if (dirT % 100 < 55) for (const k of map[dir]) keys.add(k); // walk a bit, then stand and fight
        if (Math.random() < 0.01) game.input.press('dash');
        if (params.has('charged') && !w.__charged) { w.__charged = true; w.player.gainCharge(999); }
        if (w.player.ability.ready && Math.random() < 0.05) { game.input.press('ability'); w.__abilityUses = (w.__abilityUses || 0) + 1; }
        for (let i = 0; i < speed; i++) {
          if (god) { w.player.hp = w.player.stats.maxHp; }
          const t0 = performance.now();
          w.update(CONFIG.FIXED_DT);
          timing.upd += performance.now() - t0; timing.updN++;
          if (game.checkInterrupts()) break;
        }
        if (w.time >= target) { clearInterval(tick); finish('time'); }
      } catch (err) { errors.push('tick: ' + (err.stack || err)); clearInterval(tick); finish('crash'); }
    }, 16);
  }, 20);

  function finish(reason) {
    const w = game.world;
    Object.assign(report, {
      reason, state: game.state,
      time: w ? +w.time.toFixed(1) : 0, level: w?.player.level, kills: w?.stats.kills, enemies: w?.enemyCount, hp: w && Math.round(w.player.hp),
      weapons: w?.player.weapons.map((x) => x.id + ':' + x.level + ':' + Math.round(x.damageDealt)), passives: w?.player.passives.map((x) => x.def.id + ':' + x.level),
      gold: w && Math.round(w.stats.gold), boss: w?.boss?.def.name, bossesKilled: w?.stats.bosses, elites: w?.stats.elites, chestsOpened: w?.stats.chests, cleared: w?.stageCleared, abilityDamage: w && Math.round(w.abilitySource.damageDealt), abilityCharge: w && Math.round(w.player.ability.charge), abilityUses: w?.__abilityUses || 0, projectiles: w?.projectiles.length, particles: w?.particles.active.length, pickups: w?.pickups.length,
      fpsAvg: Math.round(timing.fpsSum / Math.max(1, timing.fpsN)), fpsMin: Math.round(timing.fpsMin),
      msPerUpdate: +(timing.upd / Math.max(1, timing.updN)).toFixed(3), msPerRender: +(timing.ren / Math.max(1, timing.renN)).toFixed(2), renders: timing.renN,
    });
    try {
      const R = game.renderer, c = R.canvas, g = c.getContext('2d'), d = g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data;
      report.postDbg = { src: [...d], srcSize: [c.width, c.height], post: R.post.enabled, postSize: R.post.canvas && [R.post.canvas.width, R.post.canvas.height], shown: R._postShown };
    } catch (err) { report.postDbg = String(err); }
    try {
      const T = w.terrain; let bad = 0, walkers = 0, swimmers = 0, worst = 0;
      for (const e of w.enemies) { if (e.dead || e.isProp) continue; if (e.move === 'walk') { walkers++; const s = T.solid(e.x, e.y); if (s < -0.002) { bad++; worst = Math.min(worst, s); } } else if (e.move === 'swim') swimmers++; }
      report.terrainCheck = { walkers, swimmers, walkersInLiquid: bad, worst: +worst.toFixed(4), playerSolid: +T.solid(w.player.x, w.player.y).toFixed(4), playerWade: +w.player.wade.toFixed(2), stuckRelocations: w.enemies.filter((e) => e.stuck > 3).length, stains: w.fx.stains.length };
    } catch (err) { report.terrainCheck = String(err); }
    let el = document.getElementById('autotest-report');
    if (!el) { el = document.createElement('pre'); el.id = 'autotest-report'; el.style.cssText = 'position:fixed;left:0;bottom:0;z-index:99;color:#0f0;background:rgba(0,0,0,.6);font:11px monospace;max-width:50vw;white-space:pre-wrap;pointer-events:none'; document.body.append(el); }
    el.textContent = 'AUTOTEST_REPORT ' + JSON.stringify(report);
    if (params.has('hidereport')) el.style.display = 'none';
  }
}
