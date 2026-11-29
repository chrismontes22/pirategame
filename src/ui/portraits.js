import { blit } from '../render/atlas.js';
import { drawCharacter } from '../render/characterArt.js';

// Live hero portraits and static creature thumbnails for menus.
export function heroCanvas(look, w = 120, h = 140, scale = 2.2, yOff = 0.62) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = w * dpr; c.height = h * dpr;
  c.style.width = w + 'px'; c.style.height = h + 'px';
  const g = c.getContext('2d');
  let t = Math.random() * 10;
  // extra: optional pose / expression hints (e.g. Player.portraitAnim()) merged into the anim
  const draw = (dt = 0, moving = false, extra = null) => {
    t += dt;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(dpr * scale, 0, 0, dpr * scale, (w * dpr) / 2, h * dpr * yOff);
    if (yOff < 0.8) {
      g.fillStyle = 'rgba(10,6,20,0.4)';
      g.beginPath(); g.ellipse(0, 19, 16, 5, 0, 0, Math.PI * 2); g.fill();
    }
    const anim = { t, walk: t * 8, moving, hurt: 0, dash: 0, aim: 0 };
    if (extra) Object.assign(anim, extra);
    else if (!moving && t % 9 > 7.6) { anim.fidget = (t % 9 - 7.6) / 1.4; anim.expr = 'grin'; }   // menus: an idle flourish now and then
    try { drawCharacter(g, look, anim); } catch { /* art still loading */ }
  };
  draw();
  return { canvas: c, draw };
}

export function creatureCanvas(sprites, spriteId, size = 72, frame = 0, silhouette = false) {
  const spr = sprites.enemy(spriteId);
  const c = document.createElement('canvas');
  c.width = c.height = size * 2;
  c.style.width = c.style.height = size + 'px';
  const g = c.getContext('2d');
  blit(g, silhouette ? sprites.enemyTint(spriteId, '#0d1520')[frame] : spr.frames[frame % spr.frames.length], 0, 0, size * 2, size * 2);
  return c;
}
