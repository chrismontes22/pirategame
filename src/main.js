import { Game } from './game/Game.js';

// Entry point. The game is a set of ES modules; see README.md for the architecture overview.
function boot() {
  try {
    const game = new Game();
    window.__game = game; // handy for debugging from the console
    game.start();
    const params = new URLSearchParams(location.search);
    if (params.has('autotest')) import('./debug/autotest.js').then((m) => m.runAutotest(game, params));
  } catch (err) {
    console.error(err);
    const el = document.getElementById('loading');
    if (el) el.innerHTML = '<div class="loading-title">Something went wrong</div><div class="loading-sub">' + String(err && err.message || err) + '</div>';
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
