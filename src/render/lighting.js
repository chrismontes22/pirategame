import { glowSprite, blit } from './glow.js';
import { hexToRgb } from '../core/math.js';

// Darkness overlay with light "holes". A low-resolution canvas is filled with a tinted darkness
// derived from the stage's ambient colour; each light erases darkness around it (destination-out)
// and a faint additive tint warms the scene. Cheaper on GPUs than a full-screen multiply blend.
export class Lighting {
  constructor(scale = 0.35) {
    this.scale = scale;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.lights = [];
    this.enabled = true;
    this._ambientKey = '';
  }

  resize(cssW, cssH) {
    this.canvas.width = Math.max(8, Math.ceil(cssW * this.scale));
    this.canvas.height = Math.max(8, Math.ceil(cssH * this.scale));
  }

  /** Queue a light in world space. intensity 0..1+ */
  add(x, y, radius, color, intensity = 1) {
    if (this.lights.length < 400) this.lights.push({ x, y, radius, color, intensity });
  }

  _ambient(hex) {
    if (hex === this._ambientKey) return this._amb;
    const c = hexToRgb(hex);
    const lum = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
    const dark = Math.max(0, Math.min(0.85, 1 - lum * 1.05));
    this._ambientKey = hex;
    this._amb = { dark, fill: `rgba(${Math.round(c.r * 0.18)},${Math.round(c.g * 0.18)},${Math.round(c.b * 0.24)},${dark})` };
    return this._amb;
  }

  render(target, camera, ambient) {
    const lights = this.lights;
    const amb = this._ambient(ambient);
    if (!this.enabled || amb.dark < 0.02) { lights.length = 0; return; }
    const ctx = this.ctx, w = this.canvas.width, h = this.canvas.height;
    const k = camera.zoom * this.scale;
    ctx.globalCompositeOperation = 'copy';
    ctx.globalAlpha = 1;
    ctx.fillStyle = amb.fill;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    const ox = w / 2 - (camera.x + camera.shakeX) * k, oy = h / 2 - (camera.y + camera.shakeY) * k;
    const white = glowSprite('#ffffff', 64);
    for (const L of lights) {
      const r = L.radius * k;
      const sx = L.x * k + ox, sy = L.y * k + oy;
      if (sx + r < 0 || sy + r < 0 || sx - r > w || sy - r > h) continue;
      ctx.globalAlpha = Math.min(1, L.intensity);
      blit(ctx, white, sx - r, sy - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // composite darkness, then a faint coloured bloom from the strongest lights
    target.drawImage(this.canvas, 0, 0, camera.cssW, camera.cssH);
    target.globalCompositeOperation = 'lighter';
    const tint = amb.dark * 0.13;
    const z = camera.zoom, cx = camera.cssW / 2 - (camera.x + camera.shakeX) * z, cy = camera.cssH / 2 - (camera.y + camera.shakeY) * z;
    for (const L of lights) {
      if (L.intensity < 0.45 || L.radius < 60) continue;
      const r = L.radius * z * 0.65;
      const sx = L.x * z + cx, sy = L.y * z + cy;
      if (sx + r < 0 || sy + r < 0 || sx - r > camera.cssW || sy - r > camera.cssH) continue;
      target.globalAlpha = Math.min(0.20, tint * L.intensity);
      blit(target, glowSprite(L.color, 64), sx - r, sy - r, r * 2, r * 2);
    }
    target.globalAlpha = 1;
    target.globalCompositeOperation = 'source-over';
    lights.length = 0;
  }
}
