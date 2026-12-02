// Automated smoke test / bot. Open index.html?autotest&t=120&char=mara&stage=shores&god&give=cannon,lightning&evo
// The bot moves around, picks the first upgrade, opens chests and reports errors and timings into #autotest-report.
import { CONFIG } from '../config.js';
import { WEAPONS } from '../data/weapons.js';
import { PASSIVES } from '../data/passives.js';
import { atlasStats } from '../render/atlas.js';
import { SHOP_UPGRADES } from '../data/shop.js';
import { rollChoices, applyChoice } from '../game/upgrades.js';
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
  const report = { errors, levelups: 0, chests: 0, picks: [], timeline: [] };
  // per-30s difficulty telemetry: damage taken, how many enemies were near the player, level...
  const tl = { next: 30, dmg: 0, kills: 0, nearSum: 0, nearN: 0, minHp: 1 };
  const sample = (w) => {
    const p = w.player;
    let near = 0;
    for (const e of w.enemies) if (!e.dead && !e.isProp && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < 120 * 120) near++;
    tl.nearSum += near; tl.nearN++;
    tl.minHp = Math.min(tl.minHp, p.hp / p.stats.maxHp);
    if (w.time >= tl.next) {
      tl.next += 30;
      report.timeline.push({ t: Math.round(w.time), lvl: p.level, hp: Math.round(p.hp), maxHp: Math.round(p.stats.maxHp), minHp: +tl.minHp.toFixed(2),
        dmg: Math.round(w.stats.damageTaken - tl.dmg), kills: w.stats.kills - tl.kills, en: w.enemyCount, near: +(tl.nearSum / Math.max(1, tl.nearN)).toFixed(2),
        tide: w.tide ? +w.tide.boost.toFixed(2) : undefined, life: w.tide ? +w.tide.life.toFixed(1) : undefined, tnear: w.tide ? +w.tide.near.toFixed(2) : undefined, pr: w.projectiles.length, pa: w.particles.active.length });
      tl.dmg = w.stats.damageTaken; tl.kills = w.stats.kills; tl.nearSum = 0; tl.nearN = 0; tl.minHp = 1;
    }
  };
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
  // meta=max: every Armory upgrade at max rank (in memory only, the save is not touched)
  if (params.get('meta') === 'max') game.save.upgradeRank = (id) => SHOP_UPGRADES.find((u) => u.id === id)?.max || 0;
  // pick=smart: take evolutions, then weapon levels and evolution items, like a player chasing a build
  if (params.get('pick') === 'smart') {
    game.openLevelUp = function () {
      const w = this.world, p = w.player;
      w.pendingLevelUps--;
      const enables = (c) => p.weapons.some((x) => x.def.evolution?.requires === c.id);
      const strong = new Set(['captainsHat', 'hourglass', 'spyglass', 'extraBarrel', 'ironHull', 'grogFlask']);
      const score = (c) => c.kind === 'evolution' ? 100 : c.kind === 'weapon' ? (c.isNew ? 40 : 60 + c.level)
        : c.kind === 'passive' ? (enables(c) ? 55 : strong.has(c.id) ? 45 : 25) : 0;
      const cs = rollChoices(w).sort((a, b) => score(b) - score(a));
      applyChoice(w, cs[0]);
      report.levelups++; report.picks.push(cs[0].name);
    };
  }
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
      w.pendingLevelUps += w.player.addXp(Number(params.get('xp') || 4000));
    }
    for (const id of (params.get('give') || '').split(',').filter(Boolean)) if (WEAPONS[id]) w.addWeapon(id);
    tl.next = Math.floor(w.time / 30) * 30 + 30;
    // remember the last blows the captain took (who / how much), to explain deaths
    report.hits = [];
    const origDmg = w.damagePlayer.bind(w);
    w.damagePlayer = (amount, src) => {
      const before = w.player.hp;
      origDmg(amount, src);
      if (w.player.hp < before) { report.hits.push([+w.time.toFixed(1), Math.round(before - w.player.hp), src?.def?.id || src?.sprite || src?.type || '?']); if (report.hits.length > 12) report.hits.shift(); }
    };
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
    if (params.has('notide')) w.tide.update = () => {};
    w.player.recompute();
    let dirT = 0, dir = 0, driftA = Math.random() * 6.28, stuckT = 0;
    // bot=kite: a competent-player stand-in. Steers away from nearby enemies and shots, drifts toward
    // gems and chests, dashes out of contact. Decides once per tick (speed sim steps), so keep speed low.
    const KEYS8 = [['KeyD'], ['KeyD', 'KeyS'], ['KeyS'], ['KeyS', 'KeyA'], ['KeyA'], ['KeyA', 'KeyW'], ['KeyW'], ['KeyW', 'KeyD']];
    const kiteBot = (w, keys) => {
      const p = w.player;
      let fx = 0, fy = 0, close = Infinity;
      const push = (x, y, r, k) => {
        const dx = p.x - x, dy = p.y - y, d2 = dx * dx + dy * dy;
        if (d2 > 280 * 280) return;
        const d = Math.sqrt(d2) || 1, f = k * 2600 / Math.max(400, d2);
        fx += (dx / d) * f; fy += (dy / d) * f;
        close = Math.min(close, d - r - p.radius);
      };
      for (const e of w.enemies) if (!e.dead && !e.isProp && e.damage > 0) push(e.x, e.y, e.radius, 1 + e.radius / 16);
      for (const s of w.enemyShots) if (!s.dead) push(s.x, s.y, s.radius, 1.6);
      for (const h of w.hazards.list) if (h.type === 'pool') push(h.x, h.y, h.r, 2.5);
      const goal = close > 120 ? w.pickups.find((pk) => (pk.type === 'chest' || pk.type === 'chestGold') && !pk.dead) || w.events.objects[0] : null;
      let tgt = goal, best = 380 * 380;
      if (!tgt && close > 120) for (const pk of w.pickups) { if (pk.dead || pk.type !== 'gem') continue; const d2 = (pk.x - p.x) ** 2 + (pk.y - p.y) ** 2; if (d2 < best) { best = d2; tgt = pk; } }
      if (tgt) { const dx = tgt.x - p.x, dy = tgt.y - p.y, d = Math.hypot(dx, dy) || 1, k = goal ? 1.1 : 0.55; fx += (dx / d) * k; fy += (dy / d) * k; }
      driftA += (Math.random() - 0.5) * 0.3;
      fx += Math.cos(driftA) * 0.3; fy += Math.sin(driftA) * 0.3;
      // blocked by water or rocks: turn the drift
      if (Math.hypot(p.vx, p.vy) < 25 && Math.hypot(fx, fy) > 0.2) { if ((stuckT += 1) > 6) { driftA += 2.2; stuckT = 0; } } else stuckT = 0;
      // standing in a red telegraph: step out the shortest safe way (roughly the way it wanted to go)
      const H = w.hazards;
      if (H.dangerAt(p.x, p.y, p.radius)) {
        const want = Math.atan2(fy, fx);
        let best = null, bestScore = -Infinity;
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          for (const d of [45, 90, 150]) {
            if (H.dangerAt(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, p.radius)) continue;
            const s = Math.cos(a - want) * 0.5 - d / 60;
            if (s > bestScore) { bestScore = s; best = a; }
            break;
          }
        }
        if (best !== null) { fx = Math.cos(best); fy = Math.sin(best); }
      }
      if (Math.hypot(fx, fy) > 0.12) { const a = Math.atan2(fy, fx); for (const k of KEYS8[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]) keys.add(k); }
      if (close < 18 && p.dash.cd <= 0) game.input.press('dash');
      if (p.ability.ready && close < 60) { game.input.press('ability'); w.__abilityUses = (w.__abilityUses || 0) + 1; }
    };
    const runSteps = (w) => {
      for (let i = 0; i < speed; i++) {
        if (god) w.player.hp = w.player.stats.maxHp;
        const t0 = performance.now();
        w.update(CONFIG.FIXED_DT);
        timing.upd += performance.now() - t0; timing.updN++;
        sample(w);
        if (game.checkInterrupts()) break;
      }
      if (w.time >= target) { clearInterval(tick); finish('time'); }
    };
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
        const afkNow = params.has('afk') || (params.has('afkat') && w.time >= Number(params.get('afkat')));
        if (params.get('bot') === 'kite' && !afkNow) { kiteBot(w, keys); return runSteps(w); }
        if (afkNow) return runSteps(w); // stand still and let the build do the work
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
          sample(w);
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
