import { ENEMY_ART } from './enemyArt.js';
import { ITEM_ART } from './itemArt.js';
import { bake, bakeSilhouette, bakeOutlined, blit } from './atlas.js';

// Pre-renders procedural art into the shared atlas at high resolution with crisp comic ink
// contours and serves cached frames plus white "hit flash" silhouettes and colour tints.
const RES = 2.5;

// Subtle outer rim-tint for spectral / magical / golden creatures so they read unmistakably
const ENEMY_RIM = {
  swab: '#46ff7a', musketeer: '#46ff7a', drowned: '#42e8a8', ghost: '#6affd8',
  wisp: '#6affd8', admiral: '#58ffe0', siren: '#52f0d4', jelly: '#9a7cff',
  imp: '#ff7a2a', golem: '#ff7a2a', kraken: '#ff6a22', cultist: '#c87aff',
  goldcrab: '#ffe052', barnacle: '#ff8a48',
};
const PROP_IDS = new Set(['barrel', 'crate']);

/** Safe animation frame lookup (handles NaN / negative phases). */
export function frameOf(list, anim) {
  const n = list.length;
  const i = Number.isFinite(anim) ? ((Math.floor(anim) % n) + n) % n : 0;
  return list[i];
}

export class SpriteBank {
  constructor() {
    this.enemies = new Map();
    this.items = new Map();
    this.tints = new Map();
  }

  /** Creature frames: { size, frames[], white[] } (atlas entries). */
  enemy(id, scale = 1) {
    const key = scale > 1 ? id + '@' + scale.toFixed(2) : id;
    let s = this.enemies.get(key);
    if (s) return s;
    const art = ENEMY_ART[id];
    const baseSize = art ? art.size : 32;
    const n = art ? Math.max(1, art.frames || 1) : 1;
    // big scaled-up bosses get frames baked at a higher resolution (atlas pages are 1024 px)
    const R = Math.min(RES * Math.max(1, scale), 920 / baseSize);
    const px = Math.ceil(baseSize * R);
    const thickness = Math.max(2.2, Math.min(4.6, R * (PROP_IDS.has(id) ? 0.9 : 1.15)));
    const pad = Math.ceil(thickness) + 2;
    const outSize = baseSize * ((px + pad * 2) / px);
    const rim = ENEMY_RIM[id] || null;
    const frames = [], white = [];
    for (let f = 0; f < n; f++) {
      const raw = bake(px, px, (g) => {
        g.translate(px / 2, px / 2); g.scale(R, R);
        if (art) art.draw(g, f);
        else { g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.fillStyle = '#e04868'; g.fill(); }
      });
      const outlined = bakeOutlined(raw, '#0b0710', thickness, rim);
      frames.push(outlined);
      white.push(bakeSilhouette(outlined, '#ffffff'));
    }
    s = { size: outSize, frames, white };
    this.enemies.set(key, s);
    return s;
  }

  /** Solid-colour silhouettes of a creature's frames (elite outlines, freeze/burn tints). */
  enemyTint(id, color, scale = 1) {
    const key = id + '|' + color + '|' + scale;
    let t = this.tints.get(key);
    if (!t) { t = this.enemy(id, scale).frames.map((f) => bakeSilhouette(f, color)); this.tints.set(key, t); }
    return t;
  }

  /** Static item / projectile sprite: { size, e } with size in world units. */
  item(id) {
    let s = this.items.get(id);
    if (s) return s;
    const art = ITEM_ART[id];
    const baseSize = art ? art.size : 16;
    const px = Math.ceil(baseSize * RES);
    const thickness = Math.max(1.8, RES * 0.72);
    const pad = Math.ceil(thickness) + 2;
    const raw = bake(px, px, (g) => { g.translate(px / 2, px / 2); g.scale(RES, RES); art?.draw(g); });
    const e = bakeOutlined(raw, '#0b0710', thickness, null);
    s = { size: baseSize * ((px + pad * 2) / px), e };
    this.items.set(id, s);
    return s;
  }

  /** Draw an item sprite centred at x,y. */
  drawItem(ctx, id, x, y, scale = 1, rot = 0, alpha = 1) {
    const s = this.item(id);
    const w = s.size * scale;
    ctx.globalAlpha = alpha;
    if (rot) {
      const c = Math.cos(rot), sn = Math.sin(rot);
      const m = ctx.getTransform();
      ctx.transform(c, sn, -sn, c, x, y);
      blit(ctx, s.e, -w / 2, -w / 2, w, w);
      ctx.setTransform(m);
    } else {
      blit(ctx, s.e, x - w / 2, y - w / 2, w, w);
    }
    ctx.globalAlpha = 1;
  }

  /** Warm the cache to avoid hitches mid-run. */
  preload(enemyIds = [], itemIds = Object.keys(ITEM_ART)) {
    for (const id of enemyIds) this.enemy(id);
    for (const id of itemIds) this.item(id);
  }
}
