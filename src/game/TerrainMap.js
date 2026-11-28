import { CONFIG } from '../config.js';
import { mulberry32, hash2, TAU } from '../core/math.js';
import { warped, fbm2 } from '../core/noise.js';
import { TERRAIN_DEFS } from './terrainDefs.js';

// The physical map of a run: a noise field that decides where liquid (deep water, bog, lava)
// is, plus solid props (rocks, wrecks, tombs, trees...) laid out per chunk. Everything is
// deterministic from (stage, seed), so the renderer paints exactly what gameplay collides with.
//
// Queries used by the simulation:
//   solid(x, y)          signed "land margin": < 0 means impassable liquid for walkers
//   depth(x, y)          0 on dry land, 0..1 across the shallows, > 1 in deep liquid
//   collide(ent, r, mode) pushes an entity out of liquid / props; returns the contact normal
//   validSpot(x, y, r, mode), findOpen(x, y, r, mode)  spawn helpers
const GRID = 8;                     // field cache spacing (world units)
const S = CONFIG.CHUNK_SIZE;
const CELLS = S / GRID;             // 64
const MAX_FIELD_CHUNKS = 400;
const MAX_LAYOUTS = 300;
const MAX_GRAD = 0.009;             // generous bound on |grad n| (per world unit)

export class TerrainMap {
  constructor(terrainId, seed) {
    this.id = TERRAIN_DEFS[terrainId] ? terrainId : 'shores';
    this.def = TERRAIN_DEFS[this.id];
    this.seed = seed | 0;
    this.fields = new Map();
    this.layouts = new Map();
    this.sign = this.def.block === 'above' ? -1 : 1;
    this.contact = { nx: 0, ny: 0, hit: false, prop: null };
  }

  // ------------------------------------------------------------------------------------------
  // Field
  /** Exact noise value (what the shader computes). */
  fieldExact(x, y) { const d = this.def; return warped(x, y, this.seed, d.scale, d.warp, d.oct); }

  _fieldChunk(cx, cy) {
    const key = (cx + 100000) * 200000 + (cy + 100000);   // exact, collision-free
    let f = this.fields.get(key);
    if (f && f.cx === cx && f.cy === cy) return f.v;
    const v = new Float32Array((CELLS + 1) * (CELLS + 1));
    const x0 = cx * S, y0 = cy * S;
    for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) v[j * (CELLS + 1) + i] = this.fieldExact(x0 + i * GRID, y0 + j * GRID);
    if (this.fields.size >= MAX_FIELD_CHUNKS) this.fields.delete(this.fields.keys().next().value);
    this.fields.set(key, { cx, cy, v });
    return v;
  }

  /** Cached, bilinearly interpolated field value. */
  field(x, y) {
    const cx = Math.floor(x / S), cy = Math.floor(y / S);
    const v = this._fieldChunk(cx, cy);
    const lx = (x - cx * S) / GRID, ly = (y - cy * S) / GRID;
    let i = Math.floor(lx), j = Math.floor(ly);
    if (i >= CELLS) i = CELLS - 1;
    if (j >= CELLS) j = CELLS - 1;
    const fx = lx - i, fy = ly - j, o = j * (CELLS + 1) + i;
    const a = v[o], b = v[o + 1], c = v[o + CELLS + 1], d = v[o + CELLS + 2];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }

  /** Signed land margin in field units: negative inside impassable liquid. */
  solid(x, y) { return (this.field(x, y) - this.def.blockAt) * this.sign; }

  /** 0 on dry land; 0..1 from the waterline to the edge of the deep; above 1 in the deep. */
  depth(x, y) {
    const d = this.def;
    if (!d.wade && d.block === 'below') return 0;
    const n = this.field(x, y);
    if (d.block === 'above') return n > d.blockAt ? 1 + (n - d.blockAt) / 0.04 : 0;
    if (n >= d.shore) return 0;
    return (d.shore - n) / (d.shore - d.blockAt);
  }

  /** Gradient of solid() (points toward land). */
  grad(x, y, out) {
    const e = 4;
    out.x = (this.solid(x + e, y) - this.solid(x - e, y)) / (2 * e);
    out.y = (this.solid(x, y + e) - this.solid(x, y - e)) / (2 * e);
    return out;
  }

  // ------------------------------------------------------------------------------------------
  // Props layout (solid obstacles and decorative standing objects), deterministic per chunk.
  layout(cx, cy) {
    const key = (cx + 100000) * 200000 + (cy + 100000);
    let L = this.layouts.get(key);
    if (L && L.cx === cx && L.cy === cy) return L;
    L = { cx, cy, props: [] };
    const rng = mulberry32(hash2(cx, cy, this.seed ^ 0x5eed));
    try { LAYOUT[this.id](this, L.props, cx * S, cy * S, rng); } catch (err) { console.warn('layout failed', err); }
    if (this.layouts.size >= MAX_LAYOUTS) this.layouts.delete(this.layouts.keys().next().value);
    this.layouts.set(key, L);
    return L;
  }

  /** Calls fn(prop) for solid props whose collider may touch the circle (x, y, r). */
  forPropsNear(x, y, r, fn) {
    const pad = r + 70;
    const cx0 = Math.floor((x - pad) / S), cx1 = Math.floor((x + pad) / S);
    const cy0 = Math.floor((y - pad) / S), cy1 = Math.floor((y + pad) / S);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const props = this.layout(cx, cy).props;
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (!p.cols) continue;
        if (Math.abs(p.x - x) > pad || Math.abs(p.y - y) > pad) continue;
        if (fn(p) === false) return;
      }
    }
  }

  // ------------------------------------------------------------------------------------------
  // Collision
  /**
   * Pushes ent ({x, y}) out of impassable liquid and solid props.
   * mode: 'walk' | 'swim' | 'lava' | 'fly' | 'free'. Returns this.contact ({hit, nx, ny}).
   */
  collide(ent, r, mode) {
    const c = this.contact;
    c.hit = false; c.nx = 0; c.ny = 0; c.prop = null;
    if (mode === 'fly' || mode === 'free') return c;
    const fluid = this.def.fluid;
    const liquidBlocks = mode === 'walk' || (mode === 'swim' && fluid === 'lava') || (mode === 'lava' && fluid !== 'lava');
    if (liquidBlocks) {
      const g = _g;
      for (let it = 0; it < 3; it++) {
        const s = this.solid(ent.x, ent.y);
        if (s > (r + 2) * MAX_GRAD) break;           // far from any boundary
        this.grad(ent.x, ent.y, g);
        const gl = Math.hypot(g.x, g.y);
        if (gl < 1e-7) break;
        const dist = s / gl;                          // ~signed distance to the boundary
        if (dist >= r) break;
        const push = Math.min(r - dist + 0.25, 40);
        ent.x += (g.x / gl) * push; ent.y += (g.y / gl) * push;
        c.hit = true; c.nx = g.x / gl; c.ny = g.y / gl;
      }
    }
    // solid props (circles)
    this.forPropsNear(ent.x, ent.y, r, (p) => {
      for (let k = 0; k < p.cols.length; k += 3) {
        const ox = p.x + p.cols[k], oy = p.y + p.cols[k + 1], rr = p.cols[k + 2] + r;
        const dx = ent.x - ox, dy = ent.y - oy, d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 0.01;
        ent.x = ox + (dx / d) * rr; ent.y = oy + (dy / d) * rr;
        c.hit = true; c.nx = dx / d; c.ny = dy / d; c.prop = p;
      }
    });
    return c;
  }

  /** True when a circle of radius r at (x, y) is clear for the movement mode. */
  validSpot(x, y, r, mode = 'walk') {
    if (mode === 'fly' || mode === 'free') return true;
    const fluid = this.def.fluid;
    const liquidBlocks = mode === 'walk' || (mode === 'swim' && fluid === 'lava') || (mode === 'lava' && fluid !== 'lava');
    if (liquidBlocks && this.solid(x, y) < (r + 4) * MAX_GRAD * 0.5) return false;
    let ok = true;
    this.forPropsNear(x, y, r, (p) => {
      for (let k = 0; k < p.cols.length; k += 3) {
        const dx = x - p.x - p.cols[k], dy = y - p.y - p.cols[k + 1], rr = p.cols[k + 2] + r + 4;
        if (dx * dx + dy * dy < rr * rr) { ok = false; return false; }
      }
    });
    return ok;
  }

  /** Nearest open spot around (x, y), searching outward in rings. */
  findOpen(x, y, r = 14, mode = 'walk', maxDist = 900) {
    if (this.validSpot(x, y, r, mode)) return { x, y };
    for (let d = 24; d <= maxDist; d += 24) {
      const n = Math.max(8, Math.round((d * TAU) / 40));
      const a0 = (x * 0.37 + y * 0.11 + d) % TAU;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * TAU;
        const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        if (this.validSpot(px, py, r, mode)) return { x: px, y: py };
      }
    }
    return { x, y };
  }

  /** A comfortable starting point near the origin: dry ground with room to move. */
  findStart() {
    const dryAt = (x, y) => this.depth(x, y) === 0 && this.solid(x, y) > 0.03 && (this.def.block !== 'above' || this.field(x, y) < this.def.hot - 0.01);
    const ok = (x, y) => {
      if (!dryAt(x, y)) return false;
      for (let a = 0; a < TAU; a += TAU / 8) if (!dryAt(x + Math.cos(a) * 110, y + Math.sin(a) * 110) || !this.validSpot(x + Math.cos(a) * 90, y + Math.sin(a) * 90, 16, 'walk')) return false;
      return this.validSpot(x, y, 30, 'walk');
    };
    for (let d = 0; d <= 4000; d += 60) {
      const n = d === 0 ? 1 : Math.round((d * TAU) / 90);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const x = Math.cos(a) * d, y = Math.sin(a) * d;
        if (ok(x, y)) return { x, y };
      }
    }
    return this.findOpen(0, 0, 16, 'walk', 4000);
  }

  /** Cove only: distance-like value to the cobbled path (small = on the path). */
  pathValue(x, y) {
    const d = this.def;
    if (!d.pathScale) return 1;
    return Math.abs(fbm2(x / d.pathScale, y / d.pathScale, this.seed + 9, 3) - 0.5);
  }
}
const _g = { x: 0, y: 0 };

// ----------------------------------------------------------------------------------------------
// Prop layout rules. Each prop: { kind, x, y, v (variant), s (scale), flip, cols: [dx, dy, r, ...] or null,
// canopy?: { kind, dx, dy, scale, rot }, light?: { dx, dy, r, color, i, flicker } }.
// Props are drawn y-sorted with the actors (render/props.js) and collide via cols.
function tryPlace(map, props, rng, x0, y0, margin, test, tries = 6) {
  for (let t = 0; t < tries; t++) {
    const x = x0 + margin + rng() * (S - margin * 2), y = y0 + margin + rng() * (S - margin * 2);
    if (test(x, y)) return { x, y };
  }
  return null;
}
function clearOf(props, x, y, d) {
  for (const p of props) { const dx = p.x - x, dy = p.y - y; if (dx * dx + dy * dy < d * d) return false; }
  return true;
}
const NEAR_ORIGIN = (x, y) => x * x + y * y < 160 * 160;

const LAYOUT = {
  shores(map, props, x0, y0, rng) {
    const n = (x, y) => map.fieldExact(x, y), D = map.def;
    // weathered boulders, often in small groups, more of them near the water
    const groups = rng() < 0.7 ? 1 + ((rng() * 2.2) | 0) : 0;
    for (let g = 0; g < groups; g++) {
      const p = tryPlace(map, props, rng, x0, y0, 50, (x, y) => n(x, y) > D.shore + 0.004 && clearOf(props, x, y, 90) && !NEAR_ORIGIN(x, y));
      if (!p) continue;
      const k = 1 + ((rng() * 3) | 0);
      for (let i = 0; i < k; i++) {
        const s = i === 0 ? 0.8 + rng() * 0.6 : 0.4 + rng() * 0.4;
        const x = p.x + (i ? (rng() - 0.5) * 60 : 0), y = p.y + (i ? (rng() - 0.5) * 34 : 0);
        if (n(x, y) < D.shore - 0.01) continue;
        props.push({ kind: 'rock', x, y, v: (rng() * 4) | 0, s, flip: rng() < 0.5, cols: [0, -4 * s, 17 * s] });
      }
    }
    // palms on dry sand and dunes
    const palms = (rng() * 3.2) | 0;
    for (let i = 0; i < palms; i++) {
      const p = tryPlace(map, props, rng, x0, y0, 60, (x, y) => n(x, y) > 0.47 && clearOf(props, x, y, 70) && !NEAR_ORIGIN(x, y));
      if (!p) continue;
      const lean = (rng() - 0.5) * 2, h = 74 + rng() * 26;
      props.push({ kind: 'palm', x: p.x, y: p.y, v: 0, s: 1, lean, h, flip: false, cols: [0, -2, 6],
        canopy: { kind: 'palm', dx: lean * 26, dy: -h, scale: 0.85 + rng() * 0.35, rot: rng() * TAU } });
    }
    // a broken hull on the beach
    if (rng() < 0.16) {
      const p = tryPlace(map, props, rng, x0, y0, 110, (x, y) => { const v = n(x, y); return v > D.shore + 0.01 && v < 0.55 && clearOf(props, x, y, 150) && !NEAR_ORIGIN(x, y); });
      if (p) {
        const flip = rng() < 0.5, f = flip ? -1 : 1;
        props.push({ kind: 'wreck', x: p.x, y: p.y, v: (rng() * 2) | 0, s: 1, flip, cols: [-40 * f, -6, 20, -8 * f, -10, 24, 26 * f, -8, 20, 50 * f, -2, 12] });
      }
    }
    // rotten pier posts in the shallows
    if (rng() < 0.3) {
      const p = tryPlace(map, props, rng, x0, y0, 60, (x, y) => { const v = n(x, y); return v < D.shore - 0.005 && v > D.blockAt + 0.006; }, 10);
      if (p) {
        const a = rng() * TAU, k = 2 + ((rng() * 4) | 0);
        for (let i = 0; i < k; i++) {
          const x = p.x + Math.cos(a) * i * 26, y = p.y + Math.sin(a) * i * 16;
          const v = n(x, y);
          if (v > D.shore + 0.02 || v < D.blockAt + 0.004) continue;
          props.push({ kind: 'post', x, y, v: (rng() * 3) | 0, s: 0.8 + rng() * 0.4, flip: rng() < 0.5, cols: [0, 0, 5] });
        }
      }
    }
    // a rusted anchor or whale ribs half buried in the sand
    if (rng() < 0.1) {
      const p = tryPlace(map, props, rng, x0, y0, 80, (x, y) => n(x, y) > D.shore + 0.01 && clearOf(props, x, y, 100) && !NEAR_ORIGIN(x, y));
      if (p) {
        if (rng() < 0.5) props.push({ kind: 'anchor', x: p.x, y: p.y, v: 0, s: 1, flip: rng() < 0.5, cols: [0, -3, 11] });
        else props.push({ kind: 'ribs', x: p.x, y: p.y, v: 0, s: 1, flip: rng() < 0.5, cols: [-30, 0, 6, -10, -4, 6, 10, -4, 6, 30, 0, 6] });
      }
    }
  },

  cove(map, props, x0, y0, rng) {
    const n = (x, y) => map.fieldExact(x, y), D = map.def;
    const dry = (x, y) => n(x, y) > D.shore + 0.02 && map.pathValue(x, y) > D.pathWidth * 1.6;
    // a graveyard plot: rows of headstones, sometimes a crypt and a fence line
    if (rng() < 0.55) {
      const p = tryPlace(map, props, rng, x0, y0, 130, (x, y) => dry(x, y) && clearOf(props, x, y, 160) && !NEAR_ORIGIN(x, y));
      if (p) {
        const rows = 1 + ((rng() * 2) | 0), cols = 2 + ((rng() * 3) | 0);
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          if (rng() < 0.18) continue;
          const x = p.x + (c - (cols - 1) / 2) * 44 + (rng() - 0.5) * 8, y = p.y + r * 54 + (rng() - 0.5) * 6;
          if (!dry(x, y)) continue;
          props.push({ kind: 'tomb', x, y, v: (rng() * 4) | 0, s: 0.85 + rng() * 0.3, flip: rng() < 0.5, tilt: (rng() - 0.5) * 0.22, cols: [0, -3, 8] });
        }
        if (rng() < 0.45) {
          const fy = p.y - 40, w = cols * 44 + 30;
          for (let x = p.x - w / 2; x <= p.x + w / 2; x += 24) {
            if (rng() < 0.2 || !dry(x, fy)) continue;
            props.push({ kind: 'fence', x, y: fy, v: (rng() * 3) | 0, s: 1, flip: false, cols: [0, 0, 5] });
          }
        }
      }
    }
    if (rng() < 0.12) {
      const p = tryPlace(map, props, rng, x0, y0, 110, (x, y) => dry(x, y) && clearOf(props, x, y, 150) && !NEAR_ORIGIN(x, y));
      if (p) props.push({ kind: 'crypt', x: p.x, y: p.y, v: 0, s: 1, flip: rng() < 0.5, cols: [-24, -14, 20, 0, -14, 22, 24, -14, 20],
        light: { dx: 0, dy: -30, r: 90, color: '#5ef0d0', i: 0.35 } });
    }
    // dead trees
    const trees = rng() < 0.6 ? 1 + ((rng() * 2) | 0) : 0;
    for (let i = 0; i < trees; i++) {
      const p = tryPlace(map, props, rng, x0, y0, 70, (x, y) => dry(x, y) && clearOf(props, x, y, 90) && !NEAR_ORIGIN(x, y));
      if (!p) continue;
      const h = 58 + rng() * 18;
      props.push({ kind: 'deadtree', x: p.x, y: p.y, v: (rng() * 2) | 0, s: 1, h, flip: rng() < 0.5, cols: [0, -2, 7],
        canopy: { kind: 'deadtree', dx: 2, dy: -h, scale: 0.9 + rng() * 0.3, rot: (rng() - 0.5) * 0.6 } });
    }
    // lantern posts, mostly along the path
    const lamps = rng() < 0.55 ? 1 + ((rng() * 2) | 0) : 0;
    for (let i = 0; i < lamps; i++) {
      const p = tryPlace(map, props, rng, x0, y0, 50, (x, y) => n(x, y) > D.shore + 0.01 && map.pathValue(x, y) < D.pathWidth * 2.6 && map.pathValue(x, y) > D.pathWidth * 1.15 && clearOf(props, x, y, 120), 14)
        || tryPlace(map, props, rng, x0, y0, 50, (x, y) => dry(x, y) && clearOf(props, x, y, 120), 4);
      if (!p) continue;
      props.push({ kind: 'lantern', x: p.x, y: p.y, v: 0, s: 1, flip: rng() < 0.5, cols: [0, 0, 4],
        light: { dx: 9, dy: -40, r: 200, color: '#ffb35a', i: 0.95, flicker: true }, flame: { dx: 9, dy: -40 } });
    }
    if (rng() < 0.4) {
      const p = tryPlace(map, props, rng, x0, y0, 50, (x, y) => dry(x, y) && clearOf(props, x, y, 80) && !NEAR_ORIGIN(x, y));
      if (p) { const s = 0.6 + rng() * 0.4; props.push({ kind: 'rock', x: p.x, y: p.y, v: (rng() * 4) | 0, s, flip: rng() < 0.5, tint: 'cove', cols: [0, -4 * s, 17 * s] }); }
    }
  },

  caldera(map, props, x0, y0, rng) {
    const n = (x, y) => map.fieldExact(x, y), D = map.def;
    const ground = (x, y) => n(x, y) < D.hot - 0.01;
    const clusters = rng() < 0.75 ? 1 + ((rng() * 2) | 0) : 0;
    for (let g = 0; g < clusters; g++) {
      const p = tryPlace(map, props, rng, x0, y0, 60, (x, y) => ground(x, y) && clearOf(props, x, y, 100) && !NEAR_ORIGIN(x, y));
      if (!p) continue;
      const kind = rng() < 0.45 ? 'basalt' : rng() < 0.6 ? 'spire' : 'rock';
      const k = kind === 'rock' ? 1 + ((rng() * 3) | 0) : 1;
      for (let i = 0; i < k; i++) {
        const s = kind === 'rock' ? (i ? 0.45 + rng() * 0.3 : 0.8 + rng() * 0.5) : 0.85 + rng() * 0.35;
        const x = p.x + (i ? (rng() - 0.5) * 56 : 0), y = p.y + (i ? (rng() - 0.5) * 30 : 0);
        if (!ground(x, y)) continue;
        const r = kind === 'basalt' ? 20 : kind === 'spire' ? 11 : 17;
        props.push({ kind, x, y, v: (rng() * 3) | 0, s, flip: rng() < 0.5, tint: 'caldera', cols: [0, -4 * s, r * s] });
      }
    }
    // cult braziers: ruined carved pillars with a fire bowl
    if (rng() < 0.14) {
      const p = tryPlace(map, props, rng, x0, y0, 70, (x, y) => ground(x, y) && clearOf(props, x, y, 120) && !NEAR_ORIGIN(x, y));
      if (p) props.push({ kind: 'brazier', x: p.x, y: p.y, v: 0, s: 1, flip: false, cols: [0, -2, 10],
        light: { dx: 0, dy: -44, r: 190, color: '#ff8a3a', i: 0.9, flicker: true }, flame: { dx: 0, dy: -46, big: true } });
    }
  },
};
