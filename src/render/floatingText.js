import { bake, blit } from './atlas.js';

// Damage numbers and other floating world-space text, pooled.
// Numeric text is drawn from pre-baked glyph sprites in the shared atlas (fast, batchable);
// anything else falls back to canvas text rendering.
const GLYPHS = '0123456789+-!';
const BASE = 32;
const FONT = `900 ${BASE}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
const fonts = new Map();

function glyphFont(color, outline) {
  const key = color + '|' + outline;
  let f = fonts.get(key);
  if (f) return f;
  const meas = document.createElement('canvas').getContext('2d');
  meas.font = FONT;
  f = {};
  for (const ch of GLYPHS) {
    const adv = Math.ceil(meas.measureText(ch).width);
    const w = adv + 14, h = BASE + 16;
    const e = bake(w, h, (g) => {
      g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 7; g.strokeStyle = outline; g.strokeText(ch, w / 2, h / 2 + 1);
      g.fillStyle = color; g.fillText(ch, w / 2, h / 2 + 1);
    });
    f[ch] = { e, adv, w, h };
  }
  fonts.set(key, f);
  return f;
}

const NUMERIC = /^[0-9+\-!]+$/;

export class FloatingText {
  constructor() { this.items = []; this.pool = []; this.enabled = true; }

  add(x, y, text, o = {}) {
    if (!this.enabled && !o.always) return;
    if (this.items.length > 140) { if (!o.important) return; this.items.shift(); }
    const it = this.pool.pop() || {};
    it.x = x + (Math.random() - 0.5) * 10; it.y = y;
    it.text = String(text);
    it.numeric = NUMERIC.test(it.text);
    it.color = o.color || '#ffffff';
    it.size = o.size || 15;
    it.life = it.max = o.life || 0.75;
    it.vy = o.vy ?? -55;
    it.vx = (Math.random() - 0.5) * 30;
    it.pop = o.pop ?? 1;
    it.outline = o.outline || 'rgba(12,9,8,0.9)';
    this.items.push(it);
  }

  update(dt) {
    let w = 0;
    for (const it of this.items) {
      it.life -= dt;
      if (it.life <= 0) { this.pool.push(it); continue; }
      it.y += it.vy * dt; it.x += it.vx * dt;
      it.vy *= Math.exp(-3.5 * dt);
      this.items[w++] = it;
    }
    this.items.length = w;
  }

  draw(ctx, cam) {
    let textMode = false;
    for (const it of this.items) {
      if (!cam.inView(it.x, it.y, 40)) continue;
      const k = 1 - it.life / it.max;
      const pop = k < 0.14 ? 1 + it.pop * 0.65 * Math.sin((k / 0.14) * Math.PI * 0.65) : 1;
      ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      const size = it.size * pop;
      if (it.numeric) {
        const f = glyphFont(it.color, it.outline);
        const s = size / BASE;
        let total = 0;
        for (const ch of it.text) total += f[ch].adv;
        let x = it.x - (total * s) / 2;
        for (const ch of it.text) {
          const gl = f[ch];
          blit(ctx, gl.e, x - 7 * s, it.y - (gl.h / 2) * s, gl.w * s, gl.h * s);
          x += gl.adv * s;
        }
      } else {
        if (!textMode) { ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; textMode = true; }
        ctx.font = `900 ${Math.round(size)}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
        ctx.lineWidth = Math.max(3, size * 0.24);
        ctx.strokeStyle = it.outline;
        ctx.strokeText(it.text, it.x, it.y);
        ctx.fillStyle = it.color;
        ctx.fillText(it.text, it.x, it.y);
      }
    }
    ctx.globalAlpha = 1;
  }

  clear() { for (const it of this.items) this.pool.push(it); this.items.length = 0; }
}
