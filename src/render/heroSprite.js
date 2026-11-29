import { drawHeroBody } from './characterArt.js';

// Sprite-frame cache for a hero's body. The body (legs, coat, torso, head, face, hat) is drawn
// with the vector art once per pose, wrapped in a bold comic ink contour, and kept as an
// ImageBitmap; afterwards a frame costs one drawImage instead of ~200 antialiased paths.
// Poses are quantized (12 run frames, 20 breathing frames, a few dash / flinch / cast poses,
// each with blink and grin variants); the weapon arm is drawn live on top (drawHeroArm).
export const RUN_FRAMES = 12, IDLE_FRAMES = 20;
const MAX_FRAMES = 120;
const INK = '#0b0710';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function release(f) {
  if (f.img && f.img.close) f.img.close();
  else if (f.img && f.img.width) f.img.width = 0;
}

export class HeroSprite {
  /** box: frame size in world units; oy: origin height in the box (0..1); scale: art units -> world; outline: ink width (world units) */
  constructor(look, { box, oy, scale, outline }) {
    this.look = look;
    this.box = box; this.oy = oy; this.scale = scale; this.outline = outline;
    this.res = 2;
    this.frames = new Map();
    this.budget = 0;
    this.last = null;
    this.bakes = 0;
    this._raw = null; this._sil = null;
  }

  /** Pixels per world unit; a big change (window resize, zoom) drops the cache. */
  setResolution(res) {
    res = Math.max(1.4, Math.min(3, res));
    if (Math.abs(res - this.res) / this.res < 0.12) return;
    this.res = res;
    this.clear();
  }

  clear() { for (const f of this.frames.values()) release(f); this.frames.clear(); this.last = null; }

  /** Call once per rendered frame: at most this many new poses get baked in it. */
  beginFrame(n = 1) { this.budget = n; }

  /** The frame for a pose key (anim describes the pose); bakes it if the budget allows, else reuses the last frame. */
  get(key, anim) {
    let f = this.frames.get(key);
    if (f) { this.frames.delete(key); this.frames.set(key, f); this.last = f; return f; }
    if (this.budget <= 0 && this.last) return this.last;
    this.budget--;
    f = this._bake(key, anim);
    return f;
  }

  prewarm(list) { for (const [key, anim] of list) if (!this.frames.has(key)) this._bake(key, anim); }

  _bake(key, anim) {
    const px = Math.ceil(this.box * this.res);
    if (!this._raw || this._raw.width !== px) {
      this._raw = canvas(px, px); this._sil = canvas(px, px);
      this._rawCtx = this._raw.getContext('2d'); this._silCtx = this._sil.getContext('2d');
    }
    const raw = this._rawCtx, sil = this._silCtx;
    raw.setTransform(1, 0, 0, 1, 0, 0);
    raw.clearRect(0, 0, px, px);
    const k = this.res * this.scale;
    raw.setTransform(k, 0, 0, k, px / 2, px * this.oy);
    try { drawHeroBody(raw, this.look, anim); } catch (err) { console.warn('hero art failed', err); }
    // solid ink silhouette, then the ink contour by offsetting it in a ring, then the art on top
    sil.setTransform(1, 0, 0, 1, 0, 0);
    sil.globalCompositeOperation = 'copy';
    sil.drawImage(this._raw, 0, 0);
    sil.globalCompositeOperation = 'source-in';
    sil.fillStyle = INK;
    sil.fillRect(0, 0, px, px);
    sil.globalCompositeOperation = 'source-over';
    const out = canvas(px, px), g = out.getContext('2d');
    const r = this.outline * this.res;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.drawImage(this._sil, Math.cos(a) * r, Math.sin(a) * r);
    }
    g.drawImage(this._raw, 0, 0);
    const f = { key, anim, img: out };
    this.frames.set(key, f);
    this.last = f;
    this.bakes++;
    // immutable bitmaps stay on the GPU and are never copied on write
    if (typeof createImageBitmap === 'function') {
      createImageBitmap(out).then((bmp) => {
        if (this.frames.get(key) === f) { f.img = bmp; out.width = 0; } else bmp.close();
      }).catch(() => {});
    }
    if (this.frames.size > MAX_FRAMES) {
      const oldest = this.frames.keys().next().value;
      const o = this.frames.get(oldest);
      this.frames.delete(oldest);
      if (o !== this.last) release(o);
    }
    return f;
  }
}
