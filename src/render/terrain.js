import { TAU } from '../core/math.js';

// Per-stage ground looks that complement the GPU-baked terrain (terrainGL.js):
//   fluid   - the animated liquid drawn under the ground chunks (shows through water/bog/lava)
//   paint() - small ground-level decor painted into each chunk (chunk-local coordinates)
//   canopy sprites (palm fronds, dead branches) drawn above actors
// Art direction: weathered and matte, no ink outlines, light from the upper left.

function soft(ctx, x, y, rx, ry, a = 0.3) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, 'rgba(10,8,6,' + a + ')'); g.addColorStop(1, 'rgba(10,8,6,0)');
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rx, 0, TAU); ctx.fill(); ctx.restore();
}
function strand(ctx, x, y, len, a, wob, rng, w, col) {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  for (let i = 1; i <= 6; i++) { const t = i / 6; ctx.lineTo(x + Math.cos(a) * len * t + Math.sin(i * 1.7 + rng() * 2) * wob, y + Math.sin(a) * len * t + Math.cos(i * 1.3) * wob); }
  ctx.stroke();
}
function bone(ctx, x, y, s, rot, col) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  soft(ctx, 1, 2, s * 2.4, s * 0.9, 0.25);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.roundRect(-s * 1.5, -s * 0.18, s * 3, s * 0.36, s * 0.18); ctx.fill();
  for (const ex of [-1.5, 1.5]) { ctx.beginPath(); ctx.arc(ex * s, -s * 0.18, s * 0.26, 0, TAU); ctx.arc(ex * s, s * 0.18, s * 0.26, 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(-s * 1.4, s * 0.02, s * 2.8, s * 0.16);
  ctx.restore();
}
function skull(ctx, x, y, s, col) {
  soft(ctx, x + 1, y + s * 0.6, s * 1.6, s * 0.6, 0.3);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.85, 0, 0, TAU); ctx.fill();
  ctx.fillRect(x - s * 0.55, y + s * 0.4, s * 1.1, s * 0.55);
  ctx.fillStyle = 'rgba(20,16,14,0.75)';
  ctx.beginPath(); ctx.ellipse(x - s * 0.36, y + s * 0.1, s * 0.25, s * 0.2, 0, 0, TAU); ctx.ellipse(x + s * 0.36, y + s * 0.1, s * 0.25, s * 0.2, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(x + s * 0.3, y + s * 0.2, s * 0.7, s * 0.6, 0, 0, TAU); ctx.fill();
}
function pebble(ctx, x, y, r, c1, c2) {
  soft(ctx, x + r * 0.4, y + r * 0.5, r * 1.6, r * 0.8, 0.3);
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.75, 0, 0, TAU); ctx.fill();
}

// ----------------------------------------------------------------------------------------------
const shores = {
  clear: '#162a2d',
  fluid: { base: '#142629', tile: 0, layers: [{ k: 0.5, vx: 6, vy: 2.5, rot: 0, a: 1 }, { k: 0.85, vx: -4, vy: 5, rot: 0.7, a: 0.45 }] },
  foam: true,
  paint(ctx, x0, y0, S, rng, map, info) {
    const D = map.def, n = (lx, ly) => map.field(x0 + lx, y0 + ly);
    // wrack line: kelp and weed stranded just above the waterline
    for (let i = 0; i < 160; i++) {
      const lx = 10 + rng() * (S - 20), ly = 10 + rng() * (S - 20), v = n(lx, ly);
      if (v < D.shore + 0.002 || v > D.shore + 0.016) continue;
      strand(ctx, lx, ly, 6 + rng() * 10, rng() * TAU, 1.4, rng, 1.3 + rng(), rng() < 0.6 ? 'rgba(46,52,30,0.85)' : 'rgba(64,50,32,0.8)');
    }
    // shells, shell fragments and small stones on the sand
    for (let i = 0; i < 30; i++) {
      const lx = 8 + rng() * (S - 16), ly = 8 + rng() * (S - 16), v = n(lx, ly);
      if (v < D.shore + 0.003 || v > 0.58) continue;
      if (rng() < 0.55) {
        ctx.save(); ctx.translate(lx, ly); ctx.rotate(rng() * TAU);
        soft(ctx, 0.6, 1, 4, 2, 0.25);
        const col = ['#c9bfa9', '#b8a991', '#d2c7b2', '#a99a86'][(rng() * 4) | 0];
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.arc(0, 2, 3.2, Math.PI * 1.12, Math.PI * 1.88); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(90,75,60,0.45)'; ctx.lineWidth = 0.35;
        for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(k * 1.2, -0.9); ctx.stroke(); }
        ctx.restore();
      } else pebble(ctx, lx, ly, 1.4 + rng() * 2.4, '#8a8478', '#4d4943');
    }
    // driftwood
    for (let i = 0; i < 3; i++) {
      if (rng() > 0.5) continue;
      const lx = 30 + rng() * (S - 60), ly = 30 + rng() * (S - 60), v = n(lx, ly);
      if (v < D.shore + 0.004) continue;
      const a = rng() * TAU, len = 14 + rng() * 22;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(a);
      soft(ctx, 2, 3, len * 0.6, 4, 0.3);
      const g = ctx.createLinearGradient(0, -3, 0, 3); g.addColorStop(0, '#9b917f'); g.addColorStop(1, '#5d5548');
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-len / 2, -2.2, len, 4.4, 2); ctx.fill();
      ctx.strokeStyle = 'rgba(60,52,42,0.6)'; ctx.lineWidth = 0.4;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-len / 2 + 2, -1 + k); ctx.lineTo(len / 2 - 2, -1.2 + k * 1.1); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(len * 0.2, -1.5); ctx.lineTo(len * 0.32, -6); ctx.lineWidth = 1.4; ctx.strokeStyle = '#776d5d'; ctx.stroke();
      ctx.restore();
    }
    // bleached remains
    if (rng() < 0.3) {
      const lx = 30 + rng() * (S - 60), ly = 30 + rng() * (S - 60);
      if (n(lx, ly) > D.shore + 0.01) { bone(ctx, lx, ly, 3.5, rng() * TAU, '#bdb39d'); if (rng() < 0.5) skull(ctx, lx + 9, ly - 3, 3.6, '#c4baa4'); }
    }
    // glints on open water
    for (let i = 0; i < 26; i++) {
      const lx = rng() * S, ly = rng() * S;
      if (n(lx, ly) < D.blockAt) info.anim.push({ x: x0 + lx, y: y0 + ly, kind: 'glint', p: rng() * TAU });
    }
  },
  fallback(n, D) { return n < D.blockAt ? [22, 42, 45, 40] : n < D.shore ? [70, 84, 78, 170] : n > 0.6 ? [104, 106, 72, 255] : [176, 162, 136, 255]; },
};

const cove = {
  clear: '#0e120f',
  fluid: { base: '#0a0d0a', tile: 1, layers: [{ k: 0.6, vx: 2, vy: 1, rot: 0, a: 1 }, { k: 0.95, vx: -1.5, vy: 2, rot: 1.1, a: 0.4 }] },
  foam: false,
  paint(ctx, x0, y0, S, rng, map, info) {
    const D = map.def, n = (lx, ly) => map.field(x0 + lx, y0 + ly);
    const dry = (lx, ly) => n(lx, ly) > D.shore + 0.015;
    // scattered bones and broken grave slabs
    for (let i = 0; i < 4; i++) {
      if (rng() > 0.45) continue;
      const lx = 20 + rng() * (S - 40), ly = 20 + rng() * (S - 40);
      if (!dry(lx, ly)) continue;
      if (rng() < 0.6) { bone(ctx, lx, ly, 3.2, rng() * TAU, '#a49c88'); if (rng() < 0.4) skull(ctx, lx - 8, ly + 2, 3.4, '#aaa18c'); }
      else {
        ctx.save(); ctx.translate(lx, ly); ctx.rotate(rng() * TAU);
        soft(ctx, 1, 2, 12, 6, 0.35);
        ctx.fillStyle = '#4b4d4a'; ctx.beginPath(); ctx.moveTo(-9, -5); ctx.lineTo(8, -6); ctx.lineTo(10, 1); ctx.lineTo(2, 3); ctx.lineTo(-1, 6); ctx.lineTo(-10, 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(60,80,45,0.6)'; ctx.beginPath(); ctx.ellipse(-4, 2, 5, 2.5, 0.2, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
    // pale toadstools that glow faintly in the dark
    for (let i = 0; i < 4; i++) {
      if (rng() > 0.4) continue;
      const lx = 20 + rng() * (S - 40), ly = 20 + rng() * (S - 40);
      if (!dry(lx, ly) || map.pathValue(x0 + lx, y0 + ly) < D.pathWidth * 1.3) continue;
      for (let k = 0; k < 4; k++) {
        const mx = lx + (rng() - 0.5) * 14, my = ly + (rng() - 0.5) * 8, ms = 1.6 + rng() * 1.8;
        soft(ctx, mx + 1, my + 0.5, ms * 1.4, ms * 0.5, 0.35);
        ctx.fillStyle = '#b8beb2'; ctx.fillRect(mx - 0.45, my - ms, 0.9, ms);
        ctx.beginPath(); ctx.ellipse(mx, my - ms, ms, ms * 0.5, 0, Math.PI, 0); ctx.fillStyle = '#7fb3a3'; ctx.fill();
      }
      info.lights.push({ x: x0 + lx, y: y0 + ly, r: 55, color: '#5ee0c4', i: 0.4 });
      info.anim.push({ x: x0 + lx, y: y0 + ly - 4, kind: 'spores', p: rng() * TAU });
    }
    // rain rings on the bog
    for (let i = 0; i < 18; i++) {
      const lx = rng() * S, ly = rng() * S;
      if (n(lx, ly) < D.shore) info.anim.push({ x: x0 + lx, y: y0 + ly, kind: 'ripple', p: rng() * 3 });
    }
  },
  fallback(n, D) { return n < D.blockAt ? [10, 13, 10, 60] : n < D.shore ? [24, 26, 20, 200] : [46, 54, 38, 255]; },
};

const caldera = {
  clear: '#160f0d',
  fluid: { base: '#4a1606', tile: 2, tile2: 3, layers: [{ k: 0.7, vx: 3, vy: 1.4, rot: 0, a: 1 }, { k: 0.8, vx: 5.5, vy: 2.6, rot: 0.4, a: 1, tile: 3 }] },
  foam: false,
  emissive: true,
  paint(ctx, x0, y0, S, rng, map, info) {
    const D = map.def, n = (lx, ly) => map.field(x0 + lx, y0 + ly);
    // pumice and scoria
    for (let i = 0; i < 26; i++) {
      const lx = 8 + rng() * (S - 16), ly = 8 + rng() * (S - 16);
      if (n(lx, ly) > D.hot) continue;
      pebble(ctx, lx, ly, 1.2 + rng() * 2.6, rng() < 0.3 ? '#6a5f58' : '#3c3532', '#141110');
    }
    if (rng() < 0.3) {
      const lx = 30 + rng() * (S - 60), ly = 30 + rng() * (S - 60);
      if (n(lx, ly) < D.hot - 0.02) { bone(ctx, lx, ly, 3.4, rng() * TAU, '#7d7466'); skull(ctx, lx + 8, ly - 4, 3.4, '#857c6c'); }
    }
    // lava glow sources and bubbling spots
    for (let gy = 32; gy < S; gy += 64) for (let gx = 32; gx < S; gx += 64) {
      const v = n(gx, gy);
      if (v > D.blockAt + 0.004) {
        info.lights.push({ x: x0 + gx, y: y0 + gy, r: 170, color: '#ff7a2a', i: 0.8, flicker: true });
        for (let k = 0; k < 2; k++) if (rng() < 0.6) info.anim.push({ x: x0 + gx + (rng() - 0.5) * 50, y: y0 + gy + (rng() - 0.5) * 50, kind: 'bubble', p: rng() * 4 });
      } else if (v > D.hot) info.lights.push({ x: x0 + gx, y: y0 + gy, r: 90, color: '#ff6a1a', i: 0.45, flicker: true });
    }
  },
  fallback(n, D) { return n > D.blockAt ? [200, 70, 20, 40] : n > D.hot ? [40, 28, 24, 255] : [44, 40, 38, 255]; },
};

export const TERRAIN_LOOKS = { shores, cove, caldera };

// ----------------------------------------------------------------------------------------------
// Canopy sprites (drawn above actors, fade when the player stands beneath).
const canopyCache = new Map();
function prng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function paintPalmCanopy(g, R) {
  const fronds = 11;
  const order = [];
  for (let i = 0; i < fronds; i++) order.push({ a: (i / fronds) * TAU + (R() - 0.5) * 0.35, len: 52 + R() * 22, droop: 0.25 + R() * 0.35, dead: R() < 0.14, shade: R() });
  order.sort((a, b) => Math.sin(a.a) - Math.sin(b.a));   // back (up-screen) fronds first
  for (const f of order) {
    const pts = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const r = f.len * t;
      const bend = f.droop * t * t;
      pts.push([Math.cos(f.a) * r, Math.sin(f.a) * r * 0.82 + bend * 22]);
    }
    const base = f.dead ? [110, 88, 58] : [70 + f.shade * 18, 84 + f.shade * 18, 48 + f.shade * 10];
    // leaflets: many thin blades along the rachis, angled forward
    for (let k = 1; k < pts.length; k++) {
      const [x, y] = pts[k], [px, py] = pts[k - 1];
      const dx = x - px, dy = y - py, l = Math.hypot(dx, dy) || 1, tx = dx / l, ty = dy / l;
      const t = k / 12, bl = (1 - Math.abs(t - 0.45) * 1.3) * 15 + 3;
      for (const side of [-1, 1]) {
        for (let j = 0; j < 2; j++) {
          const sx = x - tx * j * 2, sy = y - ty * j * 2;
          const ex = sx + (-ty * side * 0.9 + tx * 0.55) * bl, ey = sy + (tx * side * 0.9 + ty * 0.55) * bl + bl * 0.25;
          const lightK = side < 0 ? 1.1 : 0.82;
          g.strokeStyle = 'rgb(' + (base[0] * lightK | 0) + ',' + (base[1] * lightK | 0) + ',' + (base[2] * lightK | 0) + ')';
          g.lineWidth = 1.5 - t * 0.6;
          g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo((sx + ex) / 2 + tx * 2, (sy + ey) / 2 + 1.5, ex, ey); g.stroke();
        }
      }
    }
    g.strokeStyle = 'rgba(' + (base[0] * 0.7 | 0) + ',' + (base[1] * 0.7 | 0) + ',' + (base[2] * 0.6 | 0) + ',0.9)';
    g.lineWidth = 1.6; g.lineCap = 'round';
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  }
  // crown and coconuts
  g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fillStyle = '#4b3c2a'; g.fill();
  for (const [x, y] of [[-3.5, 2], [3, -1.5], [2, 4]]) {
    const cg = g.createRadialGradient(x - 1.2, y - 1.2, 0, x, y, 3.6);
    cg.addColorStop(0, '#6e5a3e'); cg.addColorStop(1, '#2c2217');
    g.beginPath(); g.arc(x, y, 3.4, 0, TAU); g.fillStyle = cg; g.fill();
  }
}

function paintDeadCanopy(g, R) {
  g.lineCap = 'round';
  const branch = (x, y, a, len, w, depth) => {
    const mx = x + Math.cos(a) * len * 0.5 + (R() - 0.5) * len * 0.25, my = y + Math.sin(a) * len * 0.5 + (R() - 0.5) * len * 0.25;
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    g.strokeStyle = 'rgba(12,10,10,0.55)'; g.lineWidth = w + 1.2;
    g.beginPath(); g.moveTo(x + 0.8, y + 1.2); g.quadraticCurveTo(mx + 0.8, my + 1.2, x2 + 0.8, y2 + 1.2); g.stroke();
    g.strokeStyle = depth > 1 ? '#3a322d' : '#4a413a'; g.lineWidth = w;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, x2, y2); g.stroke();
    if (depth > 0) {
      branch(x2, y2, a - 0.35 - R() * 0.4, len * (0.6 + R() * 0.15), w * 0.62, depth - 1);
      branch(x2, y2, a + 0.3 + R() * 0.4, len * (0.55 + R() * 0.15), w * 0.6, depth - 1);
      if (R() < 0.4) branch(mx, my, a + (R() - 0.5) * 1.6, len * 0.45, w * 0.5, depth - 1);
    } else if (R() < 0.35) {   // hanging moss
      g.strokeStyle = 'rgba(105,118,92,0.55)'; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(x2, y2); g.quadraticCurveTo(x2 + 2, y2 + 8, x2 - 1, y2 + 16 + R() * 8); g.stroke();
    }
  };
  for (const a of [-2.5, -1.75, -0.95, -0.2, 0.5]) branch(0, 0, a + (R() - 0.5) * 0.3, 28 + R() * 10, 5, 3);
}

/** { image, shadow } canvases, 180 x 180 world units at 1.5 px per unit. */
export function canopySprite(kind) {
  if (canopyCache.has(kind)) return canopyCache.get(kind);
  const size = 180, RES = 1.5;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size * RES; return c; };
  const c = mk(), g = c.getContext('2d');
  g.scale(RES, RES); g.translate(size / 2, size / 2);
  const R = prng(kind === 'palm' ? 77 : 91);
  if (kind === 'palm') paintPalmCanopy(g, R); else paintDeadCanopy(g, R);
  const sh = mk(), sg = sh.getContext('2d');
  sg.drawImage(c, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = 'rgba(8,10,6,1)'; sg.fillRect(0, 0, sh.width, sh.height);
  const out = { image: c, shadow: sh };
  canopyCache.set(kind, out);
  return out;
}
