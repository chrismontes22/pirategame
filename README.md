# Pirate Invasion: Cursed Tides

An original horde-survival action game in the "survivors-like" genre, set on a chain of cursed pirate islands.
You move; your weapons fire on their own. Collect gems to level up, build a loadout of up to six weapons and
six items, evolve weapons into stronger forms, and survive 12 minutes until the stage's master arrives.

Everything (art, music, sound) is generated procedurally in code. There are no asset files and no dependencies.

## Running the game

The game is plain JavaScript ES modules, which browsers only load over HTTP, so it comes with a tiny local server.

- **Windows:** double-click `Play.bat`
- **Any OS:** `npm start` (or `node server.js --open`), then open http://localhost:5173

Requires [Node.js](https://nodejs.org) 18+ and a modern Chromium or Firefox browser.

## Controls

| Action | Keyboard | Mouse | Controller |
|---|---|---|---|
| Move | WASD / Arrows | Hold left button | Left stick |
| Aim (optional) | — | Cursor | Right stick |
| Dash (invulnerable) | Shift | Right click | A / LB |
| Signature ability | Space / E | Middle click | RB / RT / X |
| Build & stats | Tab | — | Back / View |
| Pause | Esc / P | — | Start |
| Menus | Arrows + Enter, Esc to go back | Click | D-pad / stick + A, B to go back |
| Level-up reroll / skip | R / F (1–4 picks a card) | Click | X / Y |

When you're not aiming manually, aimed weapons swing or fire at the nearest enemy, so the game plays fine with only a keyboard or a controller.

## Features

- **7 heroes**, each with a starting weapon, stat perks and a unique charged **signature ability**
  (Rallying Cry, Powder Keg, Deadeye, Tidal Surge, Squawk Storm, Spectral Form, Anchor Drop).
- **12 weapons, each with 8 levels, plus 12 evolutions.** Max a weapon and hold its paired item to evolve it.
- **12 passive items**, and level-ups that offer 3–4 choices with reroll, skip and banish.
- **3 stages** (Shipwreck Shores, Fogbound Cove, Molten Caldera), each with its own enemies, mid-boss, final boss,
  terrain, weather and music. Shores goes from afternoon to dusk over the run.
- **19 enemy types** with distinct behaviours: chargers, ranged casters, exploders, splitters, healers, pulsing
  jellies and fleeing treasure crabs. Elites drop treasure chests. Many attacks are **telegraphed in red** on
  the ground first: marlin knights mark their charge lane, brutes and golems their ground slam, musketeers
  track you with a sight line before a fast shot, cultists call down a mark that hunts you and then locks,
  and a lit powder monkey shows the reach of its blast.
- **6 bosses** with telegraphed attack patterns (charges, slams with shockwaves, cleaves and breath cones,
  rings of danger you escape by hugging the boss, crossfire lanes, fissures, hunting lightning marks, bullet
  spirals, barrages, teleports, summons, kraken tentacles) and an enrage phase.
- **The Tide (adaptive difficulty):** when a build gets strong enough that nothing reaches the captain,
  newly spawned regular enemies harden (more health, a little more damage and speed, knockback
  resistance) until the horde can press you again; it ebbs when the fight gets crowded and never drops
  below the stage's authored curve. Shown as *Tide xN* under the timer. Bosses are not affected.
- **Random map events:** shrines with temporary blessings, buried treasure to dig up, cannon barrages, volcanic
  eruptions, the Gilded Crab and the Blood Moon. Between them come shorter **telegraphed hazards**, a little
  more often late in the run: volleys, broadsides (parallel lanes sweeping across the island), crossfire,
  lightning storms (Cove), meteors and fissures (Caldera).
- **Dash** with i-frames, **kill combo** with an XP bonus and milestone rewards, and **pickups** (magnet, bomb,
  freeze, food, ability charge, gold, chests).
- **Meta progression:** gold, a permanent upgrade shop (The Armory), hero unlocks, 27 achievements, a
  Captain's Log (weapons and evolution recipes, items, bestiary, records), Endless mode and Cursed difficulty.
- **A physical map:** every stage is a GPU-painted landscape (WebGL2 shader, deterministic noise) whose
  shorelines, bogs and lava are *real*: deep water, bog pools and lava block you, shallows slow you down and
  you wade through them, and rocks, wrecks, palms, tombs, crypts, basalt columns and braziers are solid props
  drawn in depth order with the creatures. Crabs, drowned sailors, sirens and marlin knights swim; magma imps
  wade through lava; spirits and gulls fly over everything. Walkers slide along shores and around obstacles.
- **Weighty combat feedback:** every creature has a material (flesh, rot, shell, bone, spirit, stone, magma,
  metal...) that decides its blood or ichor, debris, ground stains and hit/kill sounds. Blows make enemies
  recoil and flash, crits and heavy kills briefly freeze the action (hit-stop), debris arcs and bounces,
  stains linger on the ground and slain creatures topple over (spirits dissolve upward).
- **Presentation:** grounded, painterly art direction (realistic proportions, no ink outlines, muted palette),
  dynamic lighting with glowing emissives, a cinematic post-processing pass (bloom, filmic grade, film
  grain, hurt fringing), weather, and full controller and mouse support with rumble.
- **Living heroes:** each captain has a 3/4-view face with a signature look and mood (Mara's smirk, Bartley's
  singed brows and gold tooth, Ishi's eyepatch, Jack's scar...) plus blink, wince, shout and grin expressions,
  shown large in the HUD portrait. Procedural animation covers breathing, a run cycle with secondary motion,
  weapon swings / recoil timed to the signature weapon, idle weapon flourishes, dash lunges, hit flinches and
  an ability shout.
- **Score and sound:** a dark orchestral-folk score (strings, low brass, choir, taiko, fiddle and hurdy-gurdy)
  synthesised and rendered offline in the background at startup, with an intensity layer that rises with the
  fight; layered, physical sound effects (impact transient, body thump, material texture) for every hit and kill.
  The title music fades in a few seconds after the page loads, once its first render finishes.

## Code layout

```
index.html, styles.css      page shell and the UI skin
server.js, Play.bat         zero-dependency local server / launcher
src/
  main.js                   entry point
  config.js                 engine constants, XP curve
  core/                     platform layer: input (kb/mouse/gamepad), audio engine (audio.js; music.js, sfx.js,
                            instruments.js, audioKit.js), storage, math, noise, spatial hash, events
  data/                     pure game data: characters, weapons, passives, enemies, stages, shop, achievements, abilities,
                            materials (what each creature is made of)
  game/                     simulation
    Game.js                 app state machine, main loop, run flow
    World.js                one run: entities, combat, drops, rendering order
    Player.js, Enemy.js     actors; behaviors.js and bosses.js hold the AI
    TerrainMap.js           the physical map: liquid field, solid props, collision and spawn helpers
    terrainDefs.js          per-stage terrain numbers and creature movement modes (walk/swim/lava/fly)
    weapons/                weapon base class plus behaviour classes grouped by family
    projectiles.js          player projectiles, damage zones, enemy shots
    hazards.js              telegraphs, shockwaves, lava pools
    Spawner.js, MapEvents.js  wave director and random events
    Tide.js                 adaptive difficulty on top of the wave timeline (tuning table at the top)
    upgrades.js, abilities.js, stats.js, achievements.js, Pickup.js, MenuBackdrop.js
  render/                   renderer, camera, texture atlas, sprites and procedural art, lighting, particles, effects
    terrainGL.js            WebGL2 terrain baker (GLSL port of core/noise.js, so visuals match collisions)
    background.js           chunked ground, animated liquids, shoreline wash, props and canopies
    terrain.js, props.js    per-stage ground decor, canopy sprites and standing props
    post.js                 cinematic post-processing overlay (falls back to plain 2D if WebGL2 is missing)
    fxBudget.js             shared "how busy is the fight" level that combat effects scale down with
    characterArt.js         vector hero art: body, 3/4 faces and expressions, weapon arm, animation poses
    heroSprite.js           in-game cache of baked hero body poses (the weapon arm is drawn live on top)
  ui/                       DOM UI: UI manager, focus navigation (gamepad and keyboard), HUD, widgets, screens/
  debug/autotest.js         development bot and smoke tests (only loaded with ?autotest)
```

Balance lives in `src/data/`. Adding a weapon means a data entry plus, if it needs new behaviour, a class in
`src/game/weapons/` registered in `weapons/index.js`.

### Development smoke test

`index.html?autotest&t=120&god&speed=8` starts a run driven by a simple bot that fast-forwards the simulation and
prints a JSON report (errors, level, kills, damage per weapon) in the corner. Useful parameters:
`char=`, `stage=`, `give=cannon,lightning`, `evo`, `passives`, `start=<seconds>`, `boss=<id>`, `bosshp=<mult>`,
and `menu&screen=shop|codex|ach|settings|chars|stages`.

Balance testing: `bot=kite` (a kiting stand-in for a competent player; use `speed=6` or lower so it reacts often),
`afk` or `afkat=<seconds>` (stop moving), `pick=smart` (chase evolutions instead of taking the first card),
`meta=max` (every Armory upgrade, in memory only), `xp=<n>` (head-start XP with `start=`), `notide` and `norender`.
The report then carries a 30-second `timeline` (level, HP and lowest HP, damage taken, enemies alive and near
the captain, Tide multiplier) and the last `hits` taken, which explain a death.

Other development pages: `src/debug/gallery.html` renders every hero and creature large (`scale=`, `bg=`,
`only=`, `frame=`), and `src/debug/terrain.html?stage=shores&debug` previews a stage's terrain and checks that the
shader and the collision field agree. Add `nopost` to any game URL to bypass post-processing.

### Performance notes

The game targets 60 fps on integrated GPUs (measured on Intel Iris Xe at 1080p). Things that matter in Chrome/Edge:

- The main canvas uses `imageSmoothingQuality = 'low'` (bilinear). 'medium'/'high' make Chrome rebuild
  mipmaps of the 1024 px atlas pages every frame, which cost ~3x the frame time.
- Avoid redrawing complex vector art every frame: the hero body is baked per pose (`heroSprite.js`) and
  everything else is atlas sprites. Don't modify a canvas that was just drawn from (copy-on-write).
- The particle system trims spawns when the frame rate sags (`ParticleSystem.adapt`) and thins them past a soft cap.
- Late-game builds land hundreds of hits per second. `World.updateFxBudget` turns hits/s, player projectiles and
  live particles into a 0..1 busy level (`render/fxBudget.js`); per-hit sparks, damage numbers, stains, smoke,
  lights, screen shake and hit-stop scale down with it, and the player's own glowing effects dim so enemies,
  terrain and enemy shots (drawn last, unlit) stay readable. Balance code never reads it, since it depends on frame rate.
- The terrain shader is compiled per stage; one program with all three biomes took D3D11 10-25 s to compile
  on a cold shader cache.
- Post-processing copies the 2D canvas into a WebGL texture every frame. Chromium does that on the GPU (~0.5 ms),
  but Firefox reads the whole frame back to the CPU first: ~25 ms a frame at Retina size, which held the game at
  ~30 fps on an M3 Pro. `PostFX` times the copy for a few frames after startup and every resize; when it is slow,
  the plain canvas is shown with a CSS colour grade approximating the stage grade instead (Settings shows
  post-processing as *Lite*). The CSS filter costs nothing measurable in Firefox.
- While a menu is open over a run (pause, level-up, chest, results) the frozen world is drawn once instead of
  every frame (`Game.loop`); redrawing it also made the overlay's `backdrop-filter` blur recompute every frame.

The terrain shader needs WebGL2 (every current desktop browser); without it the game falls back to a simpler
CPU-painted ground and no post-processing. *Settings → Video* can turn off post-processing and hit-stop.

Save data is stored in `localStorage`. Use *Settings → Reset All Progress* to start over.
