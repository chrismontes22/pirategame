import { CONFIG } from '../config.js';
import { Camera } from './camera.js';
import { PostFX } from './post.js';

// Owns the canvas, device-pixel-ratio handling and the world/screen transforms.
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.camera = new Camera();
    this.dpr = 1;
    this.qualityScale = 1;
    this.listeners = new Set();
    this._vignette = null;
    this.post = new PostFX(canvas);
    this.postOn = !/[?&]nopost/.test(location.search);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  setQuality(scale) { this.qualityScale = scale; this.resize(); }

  resize() {
    const cssW = Math.max(320, window.innerWidth), cssH = Math.max(240, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_DPR) * this.qualityScale;
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.cssW = cssW; this.cssH = cssH;
    this.camera.setViewport(cssW, cssH);
    this._vignette = null;
    this.ctx.imageSmoothingEnabled = true;
    // 'low' = plain bilinear. 'medium'/'high' make Chrome build mipmaps for every downscaled
    // atlas draw and re-copy each 1024px atlas page every frame: ~3x slower on integrated GPUs.
    // Sprites are baked close to their on-screen size, so bilinear looks the same.
    this.ctx.imageSmoothingQuality = 'low';
    for (const fn of this.listeners) fn(cssW, cssH);
  }

  onResize(fn) { this.listeners.add(fn); }

  /** Shows the frame through the post-processing chain (or leaves the plain 2D canvas). */
  present(t) {
    const post = this.post, want = this.postOn && post.enabled;
    const on = want && !post.slow;
    if (on !== this._postShown) { post.setVisible(on); this._postShown = on; }
    if (on) post.render(t);
    // the browser can't feed the post chain fast enough (post.js): grade the plain canvas with a
    // CSS filter instead, which the compositor applies on the GPU for next to nothing
    const css = want && post.slow ? post.cssGrade() : '';
    if (css !== this._cssFilter) { this.canvas.style.filter = css; this._cssFilter = css; }
  }

  clear(color = '#0b1420') {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  worldTransform() {
    const c = this.camera, k = this.dpr * c.zoom;
    this.ctx.setTransform(k, 0, 0, k, this.dpr * c.cssW / 2 - (c.x + c.shakeX) * k, this.dpr * c.cssH / 2 - (c.y + c.shakeY) * k);
  }

  screenTransform() { this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); }

  /** Darkened edges; cached per screen size. */
  drawVignette(strength = 0.5) {
    if (strength <= 0) return;
    const w = this.cssW, h = this.cssH;
    if (!this._vignette) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(w / 2); c.height = Math.ceil(h / 2);
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.35, c.width / 2, c.height / 2, Math.hypot(c.width, c.height) * 0.6);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.6, 'rgba(5,5,15,0.35)');
      grad.addColorStop(1, 'rgba(5,5,15,0.95)');
      g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
      this._vignette = c;
    }
    const ctx = this.ctx;
    this.screenTransform();
    ctx.globalAlpha = strength;
    ctx.drawImage(this._vignette, 0, 0, w, h);
    ctx.globalAlpha = 1;
  }

  /** Red pulsing edges when hurt / low health. */
  drawHurtOverlay(alpha) {
    if (alpha <= 0.01) return;
    const ctx = this.ctx, w = this.cssW, h = this.cssH;
    this.screenTransform();
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.55);
    grad.addColorStop(0, 'rgba(160,0,20,0)');
    grad.addColorStop(1, `rgba(170,10,25,${Math.min(0.75, alpha)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  /** Full-screen colour flash (level up, bombs, lightning). */
  drawFlash(color, alpha) {
    if (alpha <= 0.01) return;
    const ctx = this.ctx;
    this.screenTransform();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
