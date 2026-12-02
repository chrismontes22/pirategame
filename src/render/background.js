import { blit } from './atlas.js';
import { CONFIG } from '../config.js';
import { TAU, hash2, mulberry32 } from '../core/math.js';
import { TerrainMap } from '../game/TerrainMap.js';
import { STAGE_INDEX } from '../game/terrainDefs.js';
import * as TGL from './terrainGL.js';
import { TERRAIN_LOOKS, canopySprite } from './terrain.js';
import { drawProp, drawPropShadow, propHeight } from './props.js';
import { glowSprite, softCircle } from './glow.js';
import { glintSprite, ringSprite } from './fxSprites.js';

// The ground of a run. Layers, bottom to top:
//   1. drawFluid()     animated liquid (water / bog / lava) scrolling under everything
//   2. draw()          cached chunks baked on the GPU (terrainGL.js); liquid areas are partly
//                      transparent so the animated layer shows through with depth tint
//   3. drawAnimated()  shoreline wash, glints, rain rings
//   4. props           standing objects, drawn y-sorted with actors by World (collectProps)
//   5. canopies        palm fronds / dead branches above actors
//   6. drawEmissive()  lava and crack glow, flames, spores (after the lighting pass)
const RES = 1.25;
const MAX_CHUNKS = 34;
// The baked ground is pushed back a little (less saturation and local contrast, slightly darker) so the
// creatures and the attacks on top of it read first. Applied once per chunk when it is baked.
const MUTE = {
  shores: 'saturate(0.8) contrast(0.88) brightness(0.94)',
  cove: 'saturate(0.82) contrast(0.92) brightness(0.94)',
  caldera: 'saturate(0.85) contrast(0.92) brightness(0.95)',
};
let muteScratch = null;
function mute(canvas, filter) {
  const px = canvas.width;
  if (!muteScratch || muteScratch.width !== px) { muteScratch = document.createElement('canvas'); muteScratch.width = muteScratch.height = px; }
  const s = muteScratch.getContext('2d');
  s.globalCompositeOperation = 'copy'; s.filter = 'none';
  s.drawImage(canvas, 0, 0);
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'copy'; ctx.filter = filter;
  ctx.drawImage(muteScratch, 0, 0);
  ctx.restore();
}

export class Background {
  constructor(terrainId, seed = 1337, map = null) {
    this.map = map || new TerrainMap(terrainId, seed);
    this.id = this.map.id;
    this.def = this.map.def;
    this.look = TERRAIN_LOOKS[this.id];
    this.seed = this.map.seed;
    this.chunks = new Map();
    this.size = CONFIG.CHUNK_SIZE;
    this.visible = [];
    this.gl = TGL.available();
    this.tiles = null;
    this.th = this.id === 'caldera' ? [this.def.blockAt, this.def.shore, this.def.hot, 0]
      : this.id === 'cove' ? [this.def.blockAt, this.def.shore, this.def.pathWidth, 0] : [this.def.blockAt, this.def.shore, 0, 0];
  }

  _key(cx, cy) { return cx + ',' + cy; }

  _build(cx, cy) {
    const S = this.size, x0 = cx * S, y0 = cy * S, px = Math.round(S * RES);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext('2d');
    let emissive = null;
    const stage = STAGE_INDEX[this.id];
    const r = this.gl ? TGL.renderChunk({ stage, x0, y0, size: S, px, seed: this.seed, pass: 0, th: this.th }) : null;
    if (r) {
      ctx.drawImage(r.canvas, r.sx, r.sy, r.w, r.h, 0, 0, px, px);
      if (this.look.emissive) {
        const ep = px >> 1;
        const e = TGL.renderChunk({ stage, x0, y0, size: S, px: ep, seed: this.seed, pass: 1, th: this.th });
        if (e) {
          emissive = document.createElement('canvas');
          emissive.width = emissive.height = ep;
          emissive.getContext('2d').drawImage(e.canvas, e.sx, e.sy, e.w, e.h, 0, 0, ep, ep);
        }
      }
    } else this._cpuGround(ctx, x0, y0, S, px);
    const info = { lights: [], anim: [] };
    ctx.save(); ctx.scale(RES, RES);
    try { this.look.paint(ctx, x0, y0, S, mulberry32(hash2(cx, cy, this.seed)), this.map, info); } catch (err) { console.warn('terrain decor failed', err); }
    ctx.restore();
    if (MUTE[this.id]) mute(canvas, MUTE[this.id]);
    const layout = this.map.layout(cx, cy);
    const chunk = { cx, cy, canvas, image: canvas, emissive, emisImage: emissive, lights: info.lights, anim: info.anim,
      foam: this.look.foam ? this._shoreline(x0, y0) : null, props: layout.props, used: 0 };
    for (const p of layout.props) if (p.light) chunk.lights.push({ x: p.x + p.light.dx, y: p.y + p.light.dy, r: p.light.r, color: p.light.color, i: p.light.i, flicker: p.light.flicker });
    // immutable bitmaps stay resident on the GPU instead of re-uploading canvases
    if (typeof createImageBitmap === 'function') {
      const key = this._key(cx, cy);
      createImageBitmap(canvas).then((bmp) => { if (this.chunks.get(key) === chunk) { chunk.image = bmp; } else bmp.close?.(); }).catch(() => {});
      if (emissive) createImageBitmap(emissive).then((bmp) => { if (this.chunks.get(key) === chunk) chunk.emisImage = bmp; else bmp.close?.(); }).catch(() => {});
    }
    this.chunks.set(this._key(cx, cy), chunk);
    if (this.chunks.size > MAX_CHUNKS) this._evict();
    return chunk;
  }

  /** Low-detail ground when WebGL2 is unavailable. */
  _cpuGround(ctx, x0, y0, S, px) {
    const STEP = 8, n = S / STEP + 1;
    const base = document.createElement('canvas'); base.width = base.height = n;
    const bctx = base.getContext('2d'), img = bctx.createImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const c = this.look.fallback(this.map.field(x0 + i * STEP, y0 + j * STEP), this.def), o = (j * n + i) * 4;
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = c[3];
    }
    bctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(base, -px / (n - 1) / 2, -px / (n - 1) / 2, px + px / (n - 1), px + px / (n - 1));
  }

  /** Points along the waterline (with the normal pointing to land) for the animated wash. */
  _shoreline(x0, y0) {
    const out = [], STEP = 11, S = this.size, shore = this.def.shore, m = this.map, g = { x: 0, y: 0 };
    for (let y = 0; y < S; y += STEP) for (let x = 0; x < S; x += STEP) {
      const a = m.field(x0 + x, y0 + y) - shore, b = m.field(x0 + x + STEP, y0 + y) - shore, c = m.field(x0 + x, y0 + y + STEP) - shore;
      let px = null, py = null;
      if ((a < 0) !== (b < 0)) { px = x0 + x + STEP * (a / (a - b)); py = y0 + y; }
      else if ((a < 0) !== (c < 0)) { px = x0 + x; py = y0 + y + STEP * (a / (a - c)); }
      if (px === null) continue;
      m.grad(px, py, g);
      const l = Math.hypot(g.x, g.y) || 1;
      out.push({ x: px, y: py, nx: g.x / l, ny: g.y / l, p: ((px * 0.013 + py * 0.007) % 1 + 1) % 1, s: 0.8 + ((px * 7.3 + py * 3.1) % 1 + 1) % 1 * 0.6 });
    }
    return out;
  }

  _evict() {
    const arr = [...this.chunks.values()].sort((a, b) => a.used - b.used);
    for (let i = 0; i < arr.length - MAX_CHUNKS + 6; i++) {
      const ch = arr[i];
      if (ch.image && ch.image !== ch.canvas) ch.image.close?.();
      if (ch.emisImage && ch.emisImage !== ch.emissive) ch.emisImage.close?.();
      this.chunks.delete(this._key(ch.cx, ch.cy));
    }
  }

  prewarm(x, y, radius = 1000) {
    const S = this.size;
    for (let cy = Math.floor((y - radius) / S); cy <= Math.floor((y + radius) / S); cy++)
      for (let cx = Math.floor((x - radius) / S); cx <= Math.floor((x + radius) / S); cx++)
        if (!this.chunks.has(this._key(cx, cy))) this._build(cx, cy);
  }

  update(cam, frame) {
    const S = this.size;
    this.visible.length = 0;
    const x0 = Math.floor((cam.left - 4) / S), x1 = Math.floor((cam.right + 4) / S);
    const y0 = Math.floor((cam.top - 4) / S), y1 = Math.floor((cam.bottom + 120) / S);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      let ch = this.chunks.get(this._key(cx, cy));
      if (!ch) ch = this._build(cx, cy);
      ch.used = frame;
      this.visible.push(ch);
    }
    let budget = 1;
    for (let cy = y0 - 1; cy <= y1 + 1 && budget > 0; cy++) for (let cx = x0 - 1; cx <= x1 + 1 && budget > 0; cx++) {
      if (!this.chunks.has(this._key(cx, cy))) { this._build(cx, cy).used = frame; budget--; }
    }
  }

  // --- layer 1: animated liquid ---------------------------------------------------------------
  _tiles() {
    if (this.tiles !== null) return this.tiles;
    const f = this.look.fluid;
    this.tiles = {};
    if (this.gl) {
      this.tiles[f.tile] = TGL.makeTile(f.tile, 512, this.seed & 0xffff);
      if (f.tile2 !== undefined) this.tiles[f.tile2] = TGL.makeTile(f.tile2, 512, (this.seed >> 3) & 0xffff);
    }
    return this.tiles;
  }

  drawFluid(ctx, cam, t) {
    const f = this.look.fluid;
    const L = cam.left - 8, T = cam.top - 8, W = cam.viewW + 16, H = cam.viewH + 16;
    ctx.fillStyle = f.base;
    ctx.fillRect(L, T, W, H);
    const tiles = this._tiles();
    if (!this._pats) this._pats = {};
    for (const ly of f.layers) {
      const id = ly.tile ?? f.tile, tile = tiles[id];
      if (!tile) continue;
      let pat = this._pats[id];
      if (!pat) pat = this._pats[id] = ctx.createPattern(tile, 'repeat');
      pat.setTransform(new DOMMatrix().rotate(ly.rot * 57.2958).translate(t * ly.vx, t * ly.vy).scale(ly.k));
      ctx.globalAlpha = ly.a;
      ctx.fillStyle = pat;
      ctx.fillRect(L, T, W, H);
    }
    ctx.globalAlpha = 1;
  }

  // --- layer 2: ground chunks -----------------------------------------------------------------
  draw(ctx) {
    const S = this.size;
    for (const ch of this.visible) ctx.drawImage(ch.image, ch.cx * S, ch.cy * S, S + 0.5, S + 0.5);
  }

  // --- layer 3: shoreline wash, glints, rain rings --------------------------------------------
  drawAnimated(ctx, cam, t) {
    const base = ctx.getTransform();
    const foam = foamSprite();
    for (const ch of this.visible) {
      if (ch.foam) for (const f of ch.foam) {
        if (!cam.inView(f.x, f.y, 30)) continue;
        const k = (t * 0.22 + f.p) % 1;                 // a wave runs up the beach, then drains back
        const run = Math.sin(k * Math.PI);
        const off = -7 + run * 9;
        const a = run * (1 - k) * 0.75;
        if (a < 0.03) continue;
        const x = f.x + f.nx * off, y = f.y + f.ny * off;
        const c = -f.ny, s = f.nx;                      // tangent
        ctx.setTransform(base.a * c, base.a * s, -base.a * s, base.a * c, base.a * x + base.e, base.d * y + base.f);
        ctx.globalAlpha = a;
        blit(ctx, foam, -9 * f.s, -2.2, 18 * f.s, 4.4);
      }
      for (const a of ch.anim) {
        if (!cam.inView(a.x, a.y, 30)) continue;
        if (a.kind === 'glint') {
          const k = (Math.sin(t * 1.7 + a.p) + 1) / 2;
          if (k < 0.7) continue;
          ctx.setTransform(base);
          ctx.globalAlpha = (k - 0.7) * 1.6;
          blit(ctx, glintSprite(), a.x - 6, a.y - 2, 14, 6);
        } else if (a.kind === 'ripple') {
          const k = ((t * 0.8 + a.p) % 2) / 2;
          ctx.setTransform(base);
          ctx.globalAlpha = (1 - k) * 0.35;
          const rr = 2 + k * 11;
          blit(ctx, ringSprite('#8a9aa0', 4), a.x - rr, a.y - rr * 0.5, rr * 2, rr);
        }
      }
    }
    ctx.setTransform(base);
    ctx.globalAlpha = 1;
  }

  // --- layer 4: props (y-sorted with actors by the world) -------------------------------------
  /** Pushes props that may be visible into out (each has terrainProp = true). */
  collectProps(cam, out) {
    for (const ch of this.visible) for (const p of ch.props) {
      if (p.x < cam.left - 100 || p.x > cam.right + 100 || p.y < cam.top - 20 || p.y - propHeight(p) > cam.bottom + 20) continue;
      p.terrainProp = true;
      out.push(p);
    }
    return out;
  }

  drawPropShadows(ctx, cam) {
    for (const ch of this.visible) for (const p of ch.props) if (cam.inView(p.x, p.y, 120)) drawPropShadow(ctx, p);
  }

  drawProp(ctx, p, player) { drawProp(ctx, p, player); }

  // --- layer 5: canopies ---------------------------------------------------------------------
  drawCanopies(ctx, cam, t, px, py, dt) {
    for (const ch of this.visible) for (const p of ch.props) {
      const c = p.canopy;
      if (!c) continue;
      const x = p.x + c.dx, y = p.y + c.dy;
      if (!cam.inView(x, y, 120)) continue;
      const near = Math.hypot(px - x, py - y - 20) < 80 * c.scale;
      p.fade = p.fade === undefined ? 1 : p.fade + ((near ? 0.3 : 1) - p.fade) * Math.min(1, dt * 6);
      const spr = canopySprite(c.kind), size = 180 * c.scale;
      const sway = Math.sin(t * 0.8 + p.x * 0.01) * 0.035;
      const m = ctx.getTransform();
      ctx.translate(x, y); ctx.rotate(c.rot + sway);
      ctx.globalAlpha = 0.32 * p.fade;
      ctx.drawImage(spr.shadow, -size / 2 + 26, -size / 2 + 34, size, size);
      ctx.globalAlpha = p.fade;
      ctx.drawImage(spr.image, -size / 2, -size / 2, size, size);
      ctx.setTransform(m);
    }
    ctx.globalAlpha = 1;
  }

  // --- layer 6: emissive ----------------------------------------------------------------------
  drawEmissive(ctx, cam, t) {
    const S = this.size;
    ctx.globalCompositeOperation = 'lighter';
    for (const ch of this.visible) {
      if (ch.emisImage) {
        ctx.globalAlpha = 0.85 + Math.sin(t * 1.3 + ch.cx * 1.7 + ch.cy) * 0.1;
        ctx.drawImage(ch.emisImage, ch.cx * S, ch.cy * S, S + 0.5, S + 0.5);
      }
      for (const a of ch.anim) {
        if (!cam.inView(a.x, a.y, 40)) continue;
        if (a.kind === 'bubble') {
          const k = ((t * 0.5 + a.p) % 1.8) / 1.8;
          ctx.globalAlpha = Math.sin(k * Math.PI) * 0.7;
          const r = 2.5 + k * 5;
          blit(ctx, glowSprite('#ffc36a'), a.x - r * 2, a.y - r * 2, r * 4, r * 4);
        } else if (a.kind === 'spores') {
          for (let i = 0; i < 3; i++) {
            const k = ((t * 0.2 + a.p + i * 0.33) % 1);
            ctx.globalAlpha = Math.sin(k * Math.PI) * 0.55;
            const sx = a.x + Math.sin(t * 0.8 + i * 2 + a.p) * 8, sy = a.y - k * 26;
            blit(ctx, glowSprite('#7ee8cc'), sx - 2.5, sy - 2.5, 5, 5);
          }
        }
      }
      for (const p of ch.props) {
        if (!p.flame || !cam.inView(p.x, p.y, 60)) continue;
        const fx = p.x + (p.flip ? -p.flame.dx : p.flame.dx), fy = p.y + p.flame.dy;
        const f = 0.85 + Math.sin(t * 11 + p.x) * 0.1 + Math.sin(t * 6.7 + p.y) * 0.06;
        const big = p.flame.big ? 2.2 : 1;
        ctx.globalAlpha = 0.75;
        blit(ctx, glowSprite('#ff9a40'), fx - 14 * f * big, fy - 16 * f * big, 28 * f * big, 28 * f * big);
        ctx.globalAlpha = 0.9;
        blit(ctx, glowSprite('#ffe2a8'), fx - 3.5 * big, fy - 5 * big, 7 * big, 9 * big);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  addLights(lighting, cam, t) {
    for (const ch of this.visible) for (const L of ch.lights) {
      if (!cam.inView(L.x, L.y, L.r)) continue;
      const f = L.flicker ? 0.88 + Math.sin(t * 9 + L.x * 0.1) * 0.06 + Math.sin(t * 23 + L.y) * 0.05 : 1;
      lighting.add(L.x, L.y, L.r * f, L.color, L.i * f);
    }
  }

  get clearColor() { return this.look.clear; }

  /** Small preview of this terrain for the stage select screen. */
  thumbnail(w = 320, h = 160) {
    const S = this.size, st = this.map.findStart();
    const cx = Math.floor(st.x / S), cy = Math.floor(st.y / S);
    const a = this._build(cx, cy), b = this._build(cx + 1, cy);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const k = w / (S * 2);
    g.setTransform(k, 0, 0, k, -cx * S * k, -cy * S * k);
    const cam = { left: cx * S, top: cy * S, viewW: S * 2, viewH: S, right: cx * S + S * 2, bottom: cy * S + S, inView: () => true };
    this.drawFluid(g, cam, 0);
    for (const ch of [a, b]) g.drawImage(ch.canvas, ch.cx * S, ch.cy * S, S + 0.5, S + 0.5);
    const props = [...a.props, ...b.props].sort((p, q) => p.y - q.y);
    for (const p of props) drawPropShadow(g, p);
    for (const p of props) drawProp(g, p, null);
    for (const p of props) if (p.canopy) {
      const spr = canopySprite(p.canopy.kind), s = 180 * p.canopy.scale;
      g.drawImage(spr.image, p.x + p.canopy.dx - s / 2, p.y + p.canopy.dy - s / 2, s, s);
    }
    if (this.look.emissive) { g.globalCompositeOperation = 'lighter'; for (const ch of [a, b]) if (ch.emissive) g.drawImage(ch.emissive, ch.cx * S, ch.cy * S, S, S); g.globalCompositeOperation = 'source-over'; }
    return c;
  }
}

let _foam = null;
function foamSprite() {
  if (_foam) return _foam;
  _foam = softCircle('rgba(226,230,222,0.9)');
  return _foam;
}
