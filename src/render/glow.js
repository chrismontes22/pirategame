import { bake } from './atlas.js';
export { blit } from './atlas.js';

// Cached soft sprites (glows, soft circles, shadows) tinted per colour, baked into the shared atlas.
const glowCache = new Map();
const softCache = new Map();

/** Radial glow: bright core fading to transparent. Draw with 'lighter' for bloom. */
export function glowSprite(color, size = 64) {
  const key = color + '|' + size;
  let e = glowCache.get(key);
  if (e) return e;
  e = bake(size, size, (g) => {
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, color);
    grad.addColorStop(0.25, withAlpha(color, 0.55));
    grad.addColorStop(0.6, withAlpha(color, 0.14));
    grad.addColorStop(1, withAlpha(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  });
  glowCache.set(key, e);
  return e;
}

/** Soft-edged solid circle (smoke, dust). */
export function softCircle(color, size = 64) {
  const key = color + '|' + size;
  let e = softCache.get(key);
  if (e) return e;
  e = bake(size, size, (g) => {
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, r * 0.2, r, r, r);
    grad.addColorStop(0, withAlpha(color, 1));
    grad.addColorStop(0.7, withAlpha(color, 0.6));
    grad.addColorStop(1, withAlpha(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  });
  softCache.set(key, e);
  return e;
}

let shadowSprite = null;
/** Elliptical ground shadow. */
export function getShadowSprite() {
  if (shadowSprite) return shadowSprite;
  shadowSprite = bake(64, 32, (g) => {
    g.scale(1, 0.5);
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    grad.addColorStop(0, 'rgba(10,6,20,0.55)');
    grad.addColorStop(0.65, 'rgba(10,6,20,0.32)');
    grad.addColorStop(1, 'rgba(10,6,20,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
  return shadowSprite;
}

export function withAlpha(color, a) {
  if (color.startsWith('#')) {
    let h = color.slice(1);
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    const v = parseInt(h, 16);
    return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
  }
  if (color.startsWith('rgba')) return color.replace(/,\s*[\d.]+\)$/, `,${a})`);
  if (color.startsWith('rgb')) return color.replace('rgb(', 'rgba(').replace(')', `,${a})`);
  return color;
}
