import { blit } from '../render/atlas.js';
import { drawCharacter } from '../render/characterArt.js';

const INK = '#0b0710';

// Live hero portraits and static creature thumbnails for menus.
export function heroCanvas(look, w = 120, h = 140, scale = 2.2, yOff = 0.62) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
  c.width = cw; c.height = ch;
  c.style.width = w + 'px'; c.style.height = h + 'px';
  const g = c.getContext('2d');
  const raw = document.createElement('canvas'); raw.width = cw; raw.height = ch;
  const sil = document.createElement('canvas'); sil.width = cw; sil.height = ch;
  const rg = raw.getContext('2d'), sg = sil.getContext('2d');
  const rOut = Math.max(1.2, Math.min(2.6, scale * 0.55)) * dpr;
  let t = Math.random() * 10;
  // extra: optional pose / expression hints (e.g. Player.portraitAnim()) merged into the anim
  const draw = (dt = 0, moving = false, extra = null) => {
    t += dt;
    rg.setTransform(1, 0, 0, 1, 0, 0);
    rg.clearRect(0, 0, cw, ch);
    rg.setTransform(dpr * scale, 0, 0, dpr * scale, cw / 2, ch * yOff);
    const anim = { t, walk: t * 8, moving, hurt: 0, dash: 0, aim: 0 };
    if (extra) Object.assign(anim, extra);
    else if (!moving && t % 9 > 7.6) { anim.fidget = (t % 9 - 7.6) / 1.4; anim.expr = 'grin'; }   // menus: an idle flourish now and then
    try { drawCharacter(rg, look, anim); } catch { /* art still loading */ }

    // solid ink silhouette for bold 8-way comic sticker contour
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.globalCompositeOperation = 'copy';
    sg.drawImage(raw, 0, 0);
    sg.globalCompositeOperation = 'source-in';
    sg.fillStyle = INK;
    sg.fillRect(0, 0, cw, ch);
    sg.globalCompositeOperation = 'source-over';

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cw, ch);
    if (yOff < 0.8) {
      g.save();
      g.setTransform(dpr * scale, 0, 0, dpr * scale, cw / 2, ch * yOff);
      g.fillStyle = 'rgba(10,6,20,0.42)';
      g.beginPath(); g.ellipse(0, 19, 15, 4.8, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.drawImage(sil, Math.cos(a) * rOut, Math.sin(a) * rOut);
    }
    g.drawImage(raw, 0, 0);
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
