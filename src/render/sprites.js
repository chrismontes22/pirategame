import { ENEMY_ART } from './enemyArt.js';
import { ITEM_ART } from './itemArt.js';
import { bake, bakeSilhouette, blit } from './atlas.js';

// Pre-renders procedural art into the shared atlas at high resolution and serves cached
// frames plus white "hit flash" silhouettes and colour tints.
const RES = 2.25;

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
    const size = art ? art.size : 32;
    const n = art ? Math.max(1, art.frames || 1) : 1;
    // big scaled-up bosses get frames baked at a higher resolution (atlas pages are 1024 px)
    const R = Math.min(RES * Math.max(1, scale), 1000 / size);
    const px = Math.ceil(size * R);
    const frames = [], white = [];
    for (let f = 0; f < n; f++) {
      const e = bake(px, px, (g) => {
        g.translate(px / 2, px / 2); g.scale(R, R);
        if (art) art.draw(g, f);
        else { g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.fillStyle = '#c04a6a'; g.fill(); }
      });
      frames.push(e);
      white.push(bakeSilhouette(e, '#ffffff'));
    }
    s = { size, frames, white };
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
    const size = art ? art.size : 16;
    const px = Math.ceil(size * RES);
    const e = bake(px, px, (g) => { g.translate(px / 2, px / 2); g.scale(RES, RES); art?.draw(g); });
    s = { size, e };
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
